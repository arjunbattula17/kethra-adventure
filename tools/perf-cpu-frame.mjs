// Where a frame's main-thread time goes in one view of the game: a CDP CPU profile of a few seconds
// of play at `?beat=<beat>`, summed by function (self time) and by file. For the per-frame JavaScript
// cost the perf suite (tools/perf-suite.mjs) finds in the cabin.
//
//   node tools/perf-cpu-frame.mjs [base] [--beat=console] [--tier=low] [--cpu=4] [--seconds=5] [--x=0 --z=1.5 --yaw=180]
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const BASE = args.find((a) => a.startsWith('http')) || 'http://127.0.0.1:4194/kethra-adventure/';
const beat = opt('beat', 'console');
const tier = opt('tier', 'low');
const cpu = Number(opt('cpu', 4));
const seconds = Number(opt('seconds', 5));

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
const cdp = await page.context().newCDPSession(page);
await page.goto(`${BASE}?beat=${beat}&tier=${tier}&seed=7`);
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free, undefined, { timeout: 300000, polling: 250 });
// The background lighting upgrade first, so the profile is of steady play.
await page.waitForFunction(() => window.__DEBUG__.engine.preparing === 0, undefined, { timeout: 600000, polling: 500 }).catch(() => {});
if (opt('x')) await page.evaluate(({ x, z, yaw }) => {
  const p = window.__DEBUG__.engine.getCurrentScene().player;
  p.rig.position.set(x, 0, z);
  p.yaw = (yaw * Math.PI) / 180;
}, { x: Number(opt('x')), z: Number(opt('z', 0)), yaw: Number(opt('yaw', 0)) });
await page.waitForTimeout(1500);
if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
const frames = await page.evaluate(() => new Promise((res) => {
  let n = 0;
  const t0 = performance.now();
  const f = () => (++n, performance.now() - t0 < 2000 ? requestAnimationFrame(f) : res(n / 2));
  requestAnimationFrame(f);
}));
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
await cdp.send('Profiler.start');
await page.waitForTimeout(seconds * 1000);
const { profile } = await cdp.send('Profiler.stop');
await browser.close();

const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const self = new Map();
const dt = profile.timeDeltas;
for (let i = 0; i < profile.samples.length; i++) {
  const n = byId.get(profile.samples[i]);
  self.set(n.id, (self.get(n.id) || 0) + (dt[i] || 0) / 1000);
}
const total = [...self.values()].reduce((a, b) => a + b, 0);
const fn = new Map();
const file = new Map();
for (const [id, ms] of self) {
  const c = byId.get(id).callFrame;
  const where = c.url ? c.url.split('/').pop() : '(native)';
  const key = `${c.functionName || '(anon)'} ${where}:${c.lineNumber + 1}`;
  fn.set(key, (fn.get(key) || 0) + ms);
  file.set(where, (file.get(where) || 0) + ms);
}
console.log(`beat ${beat}, tier ${tier}, ${cpu}x: ${frames.toFixed(1)} fps before profiling; ${total.toFixed(0)} ms sampled over ${seconds} s`);
const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${((v / total) * 100).toFixed(1).padStart(5)}%  ${v.toFixed(0).padStart(6)} ms  ${k}`).join('\n');
console.log('\nby file:\n' + top(file, 8));
console.log('\nby function (self):\n' + top(fn, 30));
