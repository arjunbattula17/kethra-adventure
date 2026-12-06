// What opening a puzzle panel costs on the main thread (the freeze the perf suite found when a
// Bypass box or the Relink board opens): a CDP CPU profile around the open, by function and by
// category, plus the frame gap the player sees.
//
//   node tools/perf-panel-open.mjs [base] [--panel=bypassA|bypassB|relink] [--cpu=4] [--tier=low]
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const BASE = args.find((a) => a.startsWith('http')) || 'http://127.0.0.1:4194/kethra-adventure/';
const panel = opt('panel', 'bypassA');
const cpu = Number(opt('cpu', 4));
const beat = panel === 'relink' ? 'console' : panel === 'bypassA' ? 'doorA' : 'doorB';

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
const cdp = await page.context().newCDPSession(page);
await page.goto(`${BASE}?beat=${beat}&tier=${opt('tier', 'low')}&seed=7`);
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free, undefined, { timeout: 300000, polling: 250 });
await page.waitForFunction(() => window.__DEBUG__.engine.preparing === 0, undefined, { timeout: 600000, polling: 500 }).catch(() => {});
await page.waitForTimeout(1500);
if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
await page.evaluate(() => {
  window.__gaps = [];
  let last = performance.now();
  const f = (t) => {
    window.__gaps.push(t - last);
    last = t;
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
await page.waitForTimeout(500);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
await cdp.send('Profiler.start');
const STRIP = opt('strip', '');
const CSS = opt('css', '');
if (args.includes('--twice')) {
  // Open and close once first: what is left warm for the second open (Skia's shaders, caches).
  await page.evaluate((p) => {
    const d = window.__DEBUG__.flow.director;
    (p === 'relink' ? d.relink : d.bypass[p === 'bypassA' ? 'A' : 'B']).open();
  }, panel);
  await page.waitForTimeout(3000);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(2000);
}
if (CSS) await page.addStyleTag({ content: CSS });
if (STRIP) await page.evaluate((re) => {
  // Experiment: drop fills whose url() matches, to see what the drawing's raster cost is made of.
  const set = Element.prototype.setAttribute;
  const rx = new RegExp(re);
  Element.prototype.setAttribute = function (k, v) {
    if ((k === 'fill' || k === 'stroke') && rx.test(String(v))) v = 'none';
    return set.call(this, k, v);
  };
}, STRIP);
await page.evaluate((p) => {
  window.__gaps.length = 0;
  const d = window.__DEBUG__.flow.director;
  if (p === 'relink') d.relink.open();
  else d.bypass[p === 'bypassA' ? 'A' : 'B'].open();
}, panel);
await page.waitForTimeout(2500);
const { profile } = await cdp.send('Profiler.stop');
const gaps = await page.evaluate(() => window.__gaps.slice(0, 40).map((g) => Math.round(g)));
await browser.close();

const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const fn = new Map();
let total = 0;
for (let i = 0; i < profile.samples.length; i++) {
  const n = byId.get(profile.samples[i]);
  const c = n.callFrame;
  if (c.functionName === '(idle)') continue;
  const ms = (profile.timeDeltas[i] || 0) / 1000;
  total += ms;
  const key = `${c.functionName || '(anon)'} ${c.url ? c.url.split('/').pop() : ''}:${c.lineNumber + 1}`;
  fn.set(key, (fn.get(key) || 0) + ms);
}
console.log(`${panel} at ${cpu}x: frame gaps after open (ms): ${gaps.join(' ')}`);
console.log(`busy ${total.toFixed(0)} ms in 2.5 s; by function (self):`);
for (const [k, v] of [...fn].sort((a, b) => b[1] - a[1]).slice(0, 22)) console.log(`${v.toFixed(0).padStart(6)} ms  ${k}`);
