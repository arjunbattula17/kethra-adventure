// Every cutscene in the game, frame by frame, on a clock of its own: stills, bursts of neighbouring
// frames round a move or an impact, and for each frame drawn how bright the picture is and how the
// camera moved. The page's clock is taken over (performance.now and requestAnimationFrame), so a
// machine with no graphics card, which draws a frame or two a second, still sees every scene at an
// exact 60 frames a second of game time, and two builds can be compared at the same instant.
// What it measures is the picture and the motion, never the frame rate: for that, tools/perf-cutscenes.mjs.
//
//   npx vite preview --port 4180 --strictPort     (in another terminal; or BASE_URL)
//   node tools/capture-cutscenes.mjs <outDir> [scene ...] [--tier=high] [--reduced] [--size=1280x720]
//        [--at=1.2,3.4] [--burst=from:to:every] [--no-stills]
//
// Scenes: blackhole opening strike collapse adrift wake lights seat graveyard crossing return dock jump relay.
// Writes <outDir>/<scene>/<seconds>.png, burst-<seconds>.jpg and frames.json.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { takeClock } from './lib/clock.mjs';
import { SCENES } from './lib/scenes.mjs';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? d;
const [outDir, ...wanted] = args.filter((a) => !a.startsWith('--'));
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const tier = opt('tier', 'high');
const reduced = args.includes('--reduced');
const [W, H] = opt('size', '1280x720').split('x').map(Number);
const DT = 1000 / 60;

const names = wanted.length ? wanted : Object.keys(SCENES);
const browser = process.env.CDP ? await chromium.connectOverCDP(process.env.CDP) : await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
let failed = false;
for (const name of names) {
  const S = SCENES[name];
  if (!S) throw new Error(`no such scene: ${name}`);
  const dir = join(outDir, name + (reduced ? '-reduced' : ''));
  mkdirSync(dir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: W, height: H }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(takeClock, { until: S.settle ? null : S.ready.toString(), only: S.only ?? null });
  const t0 = Date.now();
  await page.goto(`${BASE}?${S.query}${S.query ? '&' : ''}tier=${tier}&seed=7&coach=off`, { waitUntil: 'domcontentloaded' });
  if (S.settle) {
    await page.waitForFunction(S.ready, undefined, { timeout: 400000, polling: 200 });
    if (S.before) await page.evaluate(S.before);
    await page.waitForTimeout(S.settle);
    await page.evaluate(() => window.__clock.hold());
  } else await page.waitForFunction(() => window.__clock.held, undefined, { timeout: 400000, polling: 100 });
  // Not `page.evaluate(S.start, ...)`: some of them step the clock themselves.
  await page.evaluate(`(${S.start.toString()})((n) => window.__clock.step(n, ${DT}, false))`);
  console.log(`${name}  ready after ${((Date.now() - t0) / 1000).toFixed(0)} s`);

  const bursts = args.filter((a) => a.startsWith('--burst=')).map((a) => a.slice(8).split(':').map(Number));
  const stills = args.includes('--no-stills') ? [] : (opt('at') ?? '').split(',').filter(Boolean).map(Number);
  const wantStills = args.includes('--no-stills') ? [] : stills.length ? stills : S.at;
  const jobs = [
    ...wantStills.map((at) => ({ frame: Math.round((at * 1000) / DT), still: true })),
    ...bursts.flatMap(([from, to, every = 2]) => {
      const list = [];
      for (let f = Math.round((from * 1000) / DT); f <= Math.round((to * 1000) / DT); f += every) list.push({ frame: f, still: false });
      return list;
    }),
  ].sort((a, b) => a.frame - b.frame);
  let frame = 0;
  for (const job of jobs) {
    const n = job.frame - frame;
    // Everything up to the frame wanted runs undrawn; the last two are drawn (a pass may read the one before).
    if (n > 1) await page.evaluate(([n, dt]) => window.__clock.step(n, dt, false), [n - 1, DT]);
    const shot = await page.evaluate(([dt, grab]) => window.__clock.step(1, dt, true, grab), [DT, !job.still]);
    frame = Math.max(job.frame, frame);
    const label = (job.frame * DT / 1000).toFixed(2).padStart(5, '0');
    if (job.still) {
      // The captions and the letterbox move by CSS, on the browser's own clock: let them arrive.
      await page.waitForTimeout(700);
      await page.screenshot({ path: join(dir, `${label}.png`), timeout: 120000 });
    } else if (shot) writeFileSync(join(dir, `burst-${label}.jpg`), Buffer.from(shot.split(',')[1], 'base64'));
  }
  const log = await page.evaluate(() => window.__clock.log);
  writeFileSync(join(dir, 'frames.json'), JSON.stringify(log));
  console.log(`${name}  ${jobs.length} pictures, ${frame} frames of game time, ${((Date.now() - t0) / 1000).toFixed(0)} s here${errors.length ? `; ERRORS: ${[...new Set(errors)].slice(0, 5).join(' | ')}` : ''}`);
  if (errors.length) failed = true;
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
