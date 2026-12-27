// The last shot, for each ending: stills along the pull-out, the brightness of every frame drawn
// round the cut (a one-frame flash hides from stills), and what building the exterior costs while
// the player is still aboard.
//
//   npx vite preview --port 4180 --strictPort     (in another terminal; or BASE_URL for a dev server)
//   node tools/capture-outro.mjs <outDir> [--tier high] [--reduced] [--build] [1 2 3 4]
//
// The numbers are the endings to play (?ending=, boot.ts): 1 rough, 2 smooth, 3 no hints left,
// 4 stranded. --build measures the frames drawn aboard while the exterior is prepared.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const outDir = args[0];
const tier = flag('tier', 'high');
const reduced = args.includes('--reduced');
const endings = args.filter((a) => /^[1-4]$/.test(a)).map(Number);
const NAMES = ['', 'rough', 'smooth', 'noHints', 'stranded'];
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
/** Seconds into the shot: the cut, the turn back to the hull, the arc, the wide shot, a beacon lit, the ship leaving. */
const STILLS = [0, 0.7, 1.5, 2.8, 4.2, 5.6, 6.05, 7.5, 9.5];

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
let failed = false;

async function open(query) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${BASE}?${query}&tier=${tier}&coach=off`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__DEBUG__?.engine.getCurrentScene(), undefined, { timeout: 180000, polling: 100 });
  return { page, errors };
}

/** Records every frame from now on: when it was drawn, by which scene, and (with `luma`) how bright the picture is. */
function watchFrames(page, luma) {
  return page.evaluate((luma) => {
    const small = document.createElement('canvas');
    small.width = 64;
    small.height = 36;
    const g = small.getContext('2d', { willReadFrequently: true });
    const frames = (window.__frames = []);
    const gl = document.querySelector('canvas');
    const tick = (now) => {
      requestAnimationFrame(tick);
      const scene = window.__DEBUG__.engine.getCurrentScene();
      const frame = { at: now, kind: scene?.kind ?? '', shot: scene?.kind === 'WakeOutroScene' ? scene.elapsed : -1 };
      if (luma) {
        g.drawImage(gl, 0, 0, small.width, small.height);
        const px = g.getImageData(0, 0, small.width, small.height).data;
        let sum = 0;
        let bright = 0;
        for (let i = 0; i < px.length; i += 4) {
          const y = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
          sum += y;
          if (y > 0.8) bright++;
        }
        frame.mean = sum / (px.length / 4);
        frame.bright = bright / (px.length / 4);
      }
      frames.push(frame);
    };
    requestAnimationFrame(tick);
  }, luma);
}

const gaps = (frames) => frames.slice(1).map((f, i) => f.at - frames[i].at);
const worst = (list) => (list.length ? Math.max(...list) : 0);
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

if (args.includes('--build')) {
  // Aboard a beat before the last, once the ship has settled: the exterior is then prepared the way
  // GameFlow prepares it when the last beat starts, with nothing else loading.
  const { page, errors } = await open('beat=doorB');
  await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 180000, polling: 250 });
  await page.waitForTimeout(4000);
  await watchFrames(page, false);
  await page.waitForTimeout(2000);
  const done = await page.evaluate(async () => {
    const prep = await window.__DEBUG__.flow.prepareOutro();
    await prep.done;
    return performance.now();
  });
  await page.waitForTimeout(3000);
  const report = await page.evaluate((done) => {
    const init = performance.getEntriesByName('WakeOutroScene:init')[0];
    return { init: init ? { start: init.startTime, duration: init.duration } : null, done, frames: window.__frames };
  }, done);
  const during = report.frames.filter((f) => report.init && f.at >= report.init.start && f.at <= report.done);
  const before = report.frames.filter((f) => report.init && f.at < report.init.start);
  const after = report.frames.filter((f) => f.at > report.done + 500);
  console.log(`build  frames before it:       ${before.length}, median gap ${median(gaps(before)).toFixed(1)} ms, worst ${worst(gaps(before)).toFixed(1)} ms`);
  console.log(`build  init ${report.init?.duration.toFixed(0)} ms, ready ${(report.done - (report.init?.start ?? 0)).toFixed(0)} ms after it started`);
  console.log(`build  frames while preparing: ${during.length}, median gap ${median(gaps(during)).toFixed(1)} ms, worst ${worst(gaps(during)).toFixed(1)} ms`);
  console.log(`build  frames afterwards:      ${after.length}, median gap ${median(gaps(after)).toFixed(1)} ms, worst ${worst(gaps(after)).toFixed(1)} ms`);
  if (errors.length) {
    failed = true;
    console.log('build  errors:', errors);
  }
  await page.close();
}

for (const n of endings) {
  const name = NAMES[n];
  const { page, errors } = await open(`ending=${n}`);
  await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'ShipInteriorScene', undefined, { timeout: 180000, polling: 100 });
  await watchFrames(page, true);
  await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'WakeOutroScene', undefined, { timeout: 180000, polling: 16 });
  for (const at of STILLS) {
    await page.waitForFunction((at) => window.__DEBUG__.engine.getCurrentScene().elapsed >= at, at, { timeout: 60000, polling: 16 });
    const shot = await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().elapsed);
    await page.screenshot({ path: join(outDir, `${n}-${name}-${at.toFixed(1)}s${reduced ? '-reduced' : ''}.png`) });
    console.log(`${name}  still at ${shot.toFixed(2)} s`);
  }
  const info = await page.evaluate(() => {
    const r = window.__DEBUG__.engine.renderer.info;
    const init = performance.getEntriesByName('WakeOutroScene:init')[0];
    return { calls: r.render.calls, triangles: r.render.triangles, init: init?.duration ?? -1, frames: window.__frames };
  });
  const cut = info.frames.findIndex((f) => f.kind === 'WakeOutroScene');
  const round = info.frames.slice(Math.max(0, cut - 8), cut + 20);
  console.log(`${name}  init ${info.init.toFixed(0)} ms; last pass ${info.calls} calls, ${info.triangles} triangles`);
  console.log(`${name}  frames round the cut (mean brightness, share of bright pixels, gap ms; * is the outside):`);
  console.log('  ' + round.map((f, i) => `${f.kind === 'WakeOutroScene' ? '*' : ''}${f.mean.toFixed(3)}/${f.bright.toFixed(3)}/${i ? (f.at - round[i - 1].at).toFixed(0) : '-'}`).join('  '));
  const shotFrames = info.frames.slice(cut);
  // A frame much brighter or darker than both its neighbours is a flash.
  const flashes = shotFrames.filter((f, i) => i > 0 && i < shotFrames.length - 1 && Math.abs(f.mean - shotFrames[i - 1].mean) > 0.08 && Math.abs(f.mean - shotFrames[i + 1].mean) > 0.08);
  console.log(`${name}  ${shotFrames.length} frames of the shot: brightness ${Math.min(...shotFrames.map((f) => f.mean)).toFixed(3)} to ${Math.max(...shotFrames.map((f) => f.mean)).toFixed(3)}, worst gap ${worst(gaps(shotFrames)).toFixed(0)} ms, one-frame jumps ${flashes.length}`);
  if (flashes.length || errors.length) {
    failed = true;
    if (errors.length) console.log(`${name}  errors:`, errors);
  }
  await page.close();
}

await browser.close();
process.exit(failed ? 1 : 0);
