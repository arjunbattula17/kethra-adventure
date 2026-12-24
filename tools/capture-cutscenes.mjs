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
// Scenes: blackhole intro wake lights seat setoff arrival landed helm strike rough smooth noHints stranded.
// Writes <outDir>/<scene>/<seconds>.png, burst-<seconds>.jpg and frames.json.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { takeClock } from './lib/clock.mjs';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? d;
const [outDir, ...wanted] = args.filter((a) => !a.startsWith('--'));
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const tier = opt('tier', 'high');
const reduced = args.includes('--reduced');
const [W, H] = opt('size', '1280x720').split('x').map(Number);
const DT = 1000 / 60;

/** In the flight: the seat is taken once the ship is there to take it in. */
const FLYING = () => {
  const d = window.__DEBUG__;
  if (d?.engine.getCurrentScene()?.kind === 'ApproachScene') return d.flow.state === 'flight';
  if (d?.flow.state === 'ship' && !d.flow.isTransitioning() && !window.__seated) {
    window.__seated = true;
    void d.flow.director.takeFlightSeat();
  }
  return false;
};
/** Each scene: the address it starts from, when to stop the clock, what starts it (and what has to be ready before), and its stills. */
const SCENES = {
  blackhole: {
    query: '',
    ready: () => !!document.querySelector('.title-screen.backdrop-live'),
    start: async () => {
      const s = window.__DEBUG__.engine.getCurrentScene();
      s.prelink?.();
      await s.singularity?.linking;
      [...document.querySelectorAll('.title-btn')].find((b) => /New game/.test(b.textContent)).click();
    },
    at: [0.3, 1.0, 1.25, 1.7, 2.65, 3.3, 4.1, 4.9, 5.5, 5.95],
    clock: () => window.__DEBUG__.engine.getCurrentScene()?.singularity?.t,
  },
  intro: {
    query: 'newGame=1',
    ready: () => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'IntroScene' && window.__DEBUG__.flow.state === 'intro',
    start: () => {
      const s = window.__DEBUG__.engine.getCurrentScene();
      // The scene waits at 5 s for the ship built behind it: not here, where the clock is ours.
      s.openingHeld = () => false;
    },
    at: [0.2, 2, 4.5, 6.2, 6.6, 6.9, 7.4, 8.4, 10, 11.1, 12.2, 13.4, 14.6, 15.4, 15.8, 17, 19, 20.3],
    clock: () => window.__DEBUG__.engine.getCurrentScene()?.elapsed,
  },
  wake: {
    query: 'beat=wake',
    ready: () => !!window.__DEBUG__?.flow.director?.eyes,
    start: () => {},
    at: [0.15, 0.5, 0.9, 1.3, 2, 2.55, 3.2, 3.8, 4.7, 5.4, 6.4, 7, 7.65, 8.4],
  },
  lights: {
    query: 'beat=console',
    ready: () => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(),
    settle: 1500,
    start: () => {
      const { director } = window.__DEBUG__.flow;
      director.tutorial?.dispose();
      director.tutorial = null;
      const at = director.resumePose('doorA');
      director.standAt({ ...at, yaw: Math.PI / 2, pitch: -0.12 });
      void director.lightsReturn();
    },
    at: [0.02, 0.45, 0.6, 0.85, 1.1, 1.3, 1.5, 1.8, 2.2, 2.6, 3.0, 3.4],
  },
  seat: {
    query: 'beat=flightSeat',
    ready: () => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(),
    settle: 1500,
    start: () => void window.__DEBUG__.flow.director.takeFlightSeat(),
    at: [0.02, 0.5, 0.9, 1.2, 1.5],
  },
  setoff: {
    query: 'beat=flightSeat',
    only: 'ApproachScene',
    ready: FLYING,
    start: () => {},
    at: [0.05, 0.6, 1.0, 1.15, 1.3, 1.6, 2.2, 3.0, 4.0],
  },
  arrival: {
    query: 'beat=flightSeat',
    only: 'ApproachScene',
    ready: FLYING,
    start: async (step) => {
      await step(200);
      window.__kethra.solve('approach');
    },
    at: [0.05, 0.6, 1.2, 1.8, 2.4, 3.0, 3.6, 4.1],
  },
  landed: {
    query: 'beat=flightSeat',
    ready: () => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(),
    settle: 1500,
    start: () => {
      const { director } = window.__DEBUG__.flow;
      const { ship } = window.__DEBUG__.engine.getCurrentScene();
      const eye = ship.turret.seat.anchor;
      director.standAt({ x: eye.x, z: eye.z, eye: 1.32, yaw: Math.PI / 2, pitch: 0 });
      director.kethraReached();
      void director.landed();
    },
    at: [0.02, 0.4, 0.8, 1.2, 1.5],
  },
  helm: {
    query: 'beat=pilot',
    ready: () => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(),
    settle: 1500,
    // The last shot is ready before the seat is taken, as it is for a player who walks there.
    before: async () => void (await (await window.__DEBUG__.flow.prepareOutro()).done),
    start: () => {
      const d = window.__DEBUG__.flow.director;
      d.standAt({ ...d.resumePose('pilot'), z: d.resumePose('pilot').z - 7 });
      void d.takePilotSeat();
    },
    at: [0.05, 0.6, 1.2, 1.5, 1.9, 2.3, 2.8, 3.2, 3.6, 3.95, 4.05],
  },
  strike: {
    query: 'ending=4',
    ready: () => !!window.__DEBUG__?.flow.director?.atHelm,
    start: () => {},
    at: [0.02, 0.1, 0.2, 0.35, 0.6, 0.9, 1.5, 2.5, 3.5, 4.3],
  },
  ...Object.fromEntries(
    ['rough', 'smooth', 'noHints', 'stranded'].map((name, i) => [
      name,
      {
        query: `ending=${i + 1}`,
        only: 'WakeOutroScene',
        ready: () => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'WakeOutroScene',
        start: () => {},
        at: [0, 0.5, 1.2, 2, 3, 4, 4.8, 5.4, 6.2, 7.1, 8.5, 10],
        clock: () => window.__DEBUG__.engine.getCurrentScene()?.elapsed,
      },
    ]),
  ),
};

const names = wanted.length ? wanted : Object.keys(SCENES);
const browser = await chromium.launch({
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
