// Where the ship's build time goes (the cold open's long frames): a CDP CPU profile from page load
// to the ship being ready at `?beat=`, summed by function (self time), and by the file each sample's
// nearest game frame is in.
//
//   node tools/perf-build-profile.mjs [base] [--beat=console] [--tier=low]
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const BASE = args.find((a) => a.startsWith('http')) || 'http://127.0.0.1:4195/kethra-adventure/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
await cdp.send('Profiler.start');
await page.goto(`${BASE}?beat=${opt('beat', 'console')}&tier=${opt('tier', 'low')}&seed=7`);
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 300000, polling: 250 });
const { profile } = await cdp.send('Profiler.stop');
const spans = await page.evaluate(() => performance.getEntriesByType('measure').filter((m) => m.name.startsWith('ship:')).map((m) => `${m.name} ${Math.round(m.duration)}`));
await browser.close();
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const self = new Map();
const builder = new Map();
for (let i = 0; i < profile.samples.length; i++) {
  const ms = (profile.timeDeltas[i] || 0) / 1000;
  let n = byId.get(profile.samples[i]);
  const c = n.callFrame;
  if (c.functionName === '(idle)' || c.functionName === '(program)') continue;
  const key = `${c.functionName || '(anon)'} ${c.url ? c.url.split('/').pop() : ''}`;
  self.set(key, (self.get(key) || 0) + ms);
  // The outermost build* function on the stack.
  let b = null;
  for (let id = n.id; id; id = parent.get(id)) {
    const f = byId.get(id).callFrame.functionName;
    if (/^(build|paint|batchStaticGeometry|merge)/.test(f)) b = f;
  }
  if (b) builder.set(b, (builder.get(b) || 0) + ms);
}
const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([n, v]) => `${v.toFixed(0).padStart(6)} ms  ${n}`).join('\n');
console.log('spans:', spans.join(', '));
console.log('\noutermost build/paint function:\n' + top(builder, 15));
console.log('\nself time:\n' + top(self, 25));
