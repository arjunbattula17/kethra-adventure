// Do the first frames after a pause stall? Boots aboard at a beat, lets the room settle (the
// background lighting upgrade included), then pauses the engine as an open panel does, for each of
// a few lengths, and times the frames after the resume, with what the main thread ran in them.
//
//   node tools/perf-resume.mjs [base] [--beat=doorA] [--tier=high] [--pauses=2,10,30] [--size=1920x1080]
//                              [--redraw=<ms>]
//
// --redraw draws the frozen frame every <ms> while paused (--redraw=1 for every display frame; 0, the
// default, leaves it undrawn as the game does). On the team's RTX 4060 (docs/PERF_LOG.md, 2026-12-07) a pause of 10 s or more is
// followed by three to five frames of 35-70 ms with the main thread idle: the graphics card has idled
// down. Only a redraw on every display frame prevents it; ten a second does not.
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const BASE = args.find((a) => a.startsWith('http')) || 'http://127.0.0.1:4194/kethra-adventure/';
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const pauses = opt('pauses', '2,10,30').split(',').map(Number);

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const REDRAW = Number(opt('redraw', 0));
await page.goto(`${BASE}?beat=${opt('beat', 'doorA')}&tier=${opt('tier', 'high')}&seed=7`);
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free, undefined, { timeout: 300000, polling: 250 });
await page.waitForFunction(() => window.__DEBUG__.engine.preparing === 0, undefined, { timeout: 600000, polling: 500 }).catch(() => {});
await page.waitForTimeout(3000);

/** Frame intervals over `ms`, as the browser presents them. */
const frames = (ms) => page.evaluate((ms) => new Promise((resolve) => {
  const out = [];
  let last = performance.now();
  const end = last + ms;
  const f = (t) => {
    out.push(+(t - last).toFixed(1));
    last = t;
    if (t < end) requestAnimationFrame(f);
    else resolve(out.slice(1));
  };
  requestAnimationFrame(f);
}), ms);
const worst = (a) => `${a.length} frames, worst ${Math.max(...a)} ms, over 25 ms: [${a.filter((x) => x > 25).join(', ')}]`;

const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
await page.evaluate(() => {
  window.__long = [];
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]);
  }).observe({ type: 'longtask' });
});
console.log(`steady: ${worst(await frames(2000))}`);
for (const seconds of pauses) {
  await page.evaluate((every) => {
    const engine = window.__DEBUG__.engine;
    engine.setPaused(true);
    window.__redraw = every;
    let last = 0;
    const draw = (now) => {
      if (!window.__redraw) return;
      if (now - last >= window.__redraw) {
        last = now;
        engine.postFx.render();
      }
      requestAnimationFrame(draw);
    };
    if (every) requestAnimationFrame(draw);
  }, REDRAW);
  await page.waitForTimeout(seconds * 1000);
  await cdp.send('Profiler.start');
  const after = frames(1500);
  await page.evaluate(() => {
    window.__redraw = 0;
    window.__DEBUG__.engine.setPaused(false);
  });
  console.log(`after a ${seconds} s pause: ${worst(await after)}`);
  const { profile } = await cdp.send('Profiler.stop');
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  let busy = 0;
  profile.samples.forEach((id, i) => {
    const c = byId.get(id).callFrame;
    if (c.functionName === '(idle)') return;
    const ms = (profile.timeDeltas[i] || 0) / 1000;
    busy += ms;
    const key = `${c.functionName || '(anon)'} ${c.url.split('/').pop()}:${c.lineNumber + 1}`;
    self.set(key, (self.get(key) || 0) + ms);
  });
  console.log(`   main thread busy ${busy.toFixed(0)} ms of 1500; long tasks: ${JSON.stringify(await page.evaluate(() => window.__long.splice(0)))}`);
  console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `      ${v.toFixed(0).padStart(4)} ms  ${k}`).join('\n'));
  await page.waitForTimeout(1500);
}
await browser.close();
