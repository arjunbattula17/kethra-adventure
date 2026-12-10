// The whole game, end to end, as a player meets it (DECISIONS D-44): the title, New game's black
// hole, the cinematic, waking on the deck, and every beat aboard to the end card and back to the
// title. Real key presses walk the route and press E, the mouse turns the view (it is the only way to
// look), and the arrow keys are checked to move and not to look. The controls panel's tab is clicked
// and H pressed. Each puzzle's coach marks are read through as a player would (and the puzzle's
// clocks checked to wait while they are up); the feed in the first Bypass box is dragged onto the
// lock's wire with the mouse. Past that the three puzzles' insides are finished through their debug
// solvers (window.__kethra.solve), since their rules have unit tests of their own
// (tools/test-relink.mjs, test-bypass.mjs, test-clearance.mjs).
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-wake-flow.mjs [baseUrl] [--timing] [--music] [--tier low|medium|high] [--headed]
//
// The music (DECISIONS D-49) is checked both ways. The plain run is the game as it ships until the
// team's tracks arrive: no track listed in public/music/tracks.json, so every section must fall back
// to the built-in bed and no audio file may be asked for. --music serves a stand-in track for each of
// the five sections and checks that each plays, looping, in its section, and that the finale rises to
// full as the end screen's wordmark lights.
//
// It fails on: a beat out of order, an objective that does not match the brief's list, an arrow
// that is not on the objective, a file the game asked for and did not get, and any console error
// or warning from the first frame to the last.
//
// --timing plays as a median first-time player would (no cinematic skipped, a few seconds' reading
// at each new objective, each puzzle held open for as long as §5 of the brief expects it to take)
// and prints the time per beat; the run after the title must land between 3:00 and 4:30. Reading a
// puzzle's coach marks (PLAYER.coach each) is counted inside that puzzle's time, not on top of it:
// the brief's puzzle times are a first-time player's whole visit, and the tips are there to shorten
// the working-out. The total with the tips on top is printed too.
//
// Measuring (tools/perf-suite.mjs, `npm run perf`, passes these):
//   --perf=<file.json>   record every frame with tools/lib/perf-probe.mjs and write it out
//   --cpu=<n>            Chrome's processor throttle, from before the page loads
//   --size=<w>x<h>       window size (device pixel ratio 1)
//   --novsync            frames as fast as they can be drawn (their real cost)
//   --gpu=<angle>        d3d11 (default with --perf), swiftshader, or default
//   --loops=<n>          play the whole game n times in one page (memory across playthroughs)
//   --cpuprofile=<file>  a CPU profile of the first page (to the end card), for tools/perf-longtasks.mjs
//   --trace=<file>       a Chrome trace of the first page with the GPU process in it, for tools/perf-gpu-stalls.mjs
//   --tracefrom=<tag>    start that trace at a tagged beat (a whole run overflows the trace buffer)
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { installProbe, installUiLog } from './lib/perf-probe.mjs';

const args = process.argv.slice(2);
const BASE = args.find((a) => !a.startsWith('--') && a.startsWith('http')) || 'http://localhost:4180/kethra-adventure/';
const TIMING = args.includes('--timing');
const tier = args.includes('--tier') ? args[args.indexOf('--tier') + 1] : null;
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const PERF = opt('perf', null);
const CPU = Number(opt('cpu', 1));
const [W, H] = opt('size', '1280x720').split('x').map(Number);
const LOOPS = Number(opt('loops', 1));
const GPU = opt('gpu', PERF ? 'd3d11' : 'default');
const CPUPROFILE = opt('cpuprofile', null);
const TRACE = opt('trace', null);
const TRACE_FROM = opt('tracefrom', null);
const MUSIC = args.includes('--music');

/** What a first-time player spends inside each puzzle, from §5 (seconds), reading a new objective, and reading one coach mark. */
const PLAYER = { read: 3.5, relink: 42, bypassA: 25, clearance: 40, bypassB: 30, coach: 2.5 };

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || (PERF ? 'chrome' : undefined),
  headless: !args.includes('--headed'),
  args: [
    ...(GPU === 'd3d11' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : GPU === 'swiftshader' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-gl=angle', '--enable-unsafe-swiftshader']),
    ...(args.includes('--novsync') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
    ...(PERF ? ['--enable-precise-memory-info', '--js-flags=--expose-gc'] : []),
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required',
  ],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const audioAsked = [];
page.on('request', (r) => {
  if (/\.(ogg|wav|mp3|m4a)(\?|$)/.test(r.url())) audioAsked.push(r.url());
});
if (MUSIC) {
  // One second of a quiet tone, 16-bit mono WAV, for every section.
  const samples = 44100;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(44100, 24);
  wav.writeUInt32LE(88200, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(Math.sin((i / 44100) * 2 * Math.PI * 220) * 2000), 44 + i * 2);
  const listed = Object.fromEntries(['opening', 'ship', 'puzzle', 'asteroids', 'finale'].map((s) => [s, `${s}.wav`]));
  await page.route('**/music/tracks.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(listed) }));
  await page.route('**/music/*.wav', (r) => r.fulfill({ contentType: 'audio/wav', body: wav }));
}
if (PERF) await page.addInitScript(installProbe);
let tracing = false;
const startTrace = async () => {
  tracing = true;
  await browser.startTracing(page, { categories: ['gpu', 'gpu.angle', 'skia', 'skia.gpu', 'skia.shaders', 'disabled-by-default-skia.shaders', 'blink.user_timing'] });
  // A mark the report reads to put the trace's clock on the page's.
  await page.evaluate(() => performance.mark('trace:start')).catch(() => {});
};
if (TRACE) await page.addInitScript(installUiLog);
if (TRACE && !TRACE_FROM) await startTrace();
const cdp = CPU > 1 || CPUPROFILE ? await page.context().newCDPSession(page) : null;
if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
if (CPUPROFILE) {
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await cdp.send('Profiler.start');
}
/** Names the moment for the probe (no-op when not measuring). */
const tag = async (name) => {
  if (TRACE && !tracing && name === TRACE_FROM) await startTrace();
  if (PERF) await page.evaluate((n) => (n ? window.__perf?.tag(n) : window.__perf?.untag()), name).catch(() => {});
};
const problems = [];
page.on('pageerror', (e) => problems.push(`error: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`);
});
page.on('response', (r) => {
  if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
});
page.on('requestfailed', (r) => problems.push(`request failed: ${r.url()}`));

// ---------------------------------------------------------------------------------- helpers
const state = () =>
  page.evaluate(() => {
    const d = window.__DEBUG__;
    const scene = d?.engine.getCurrentScene();
    const p = scene?.player;
    return {
      flow: d?.flow.state ?? null,
      busy: d?.flow.isTransitioning() ?? true,
      kind: scene?.kind ?? null,
      beat: d?.flow.director?.beat ?? null,
      free: d?.flow.director?.free ?? false,
      objective: d?.gameState.data.objective ?? '',
      x: p?.rig.position.x ?? 0,
      z: p?.rig.position.z ?? 0,
      yaw: p?.yaw ?? 0,
      enabled: p?.enabled ?? false,
      target: (() => {
        const t = d?.flow.director?.objective();
        return t ? [t.x, t.y, t.z] : null;
      })(),
      panel: document.querySelector('.panel-overlay.visible') !== null,
    };
  });

// Measured runs wait longer: a cold, throttled machine is what they are there to find.
const SLOW = Math.max(PERF ? 3 : 1, CPU / 2);
async function until(what, test, seconds = 60) {
  const end = Date.now() + seconds * 1000 * SLOW;
  for (;;) {
    const s = await state();
    if (test(s)) return s;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what} (beat ${s.beat}, flow ${s.flow}, at ${s.x.toFixed(1)}, ${s.z.toFixed(1)})`);
    await page.waitForTimeout(80);
  }
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Captures the mouse as a player does, with a click on the game, if it is not captured already. */
async function capture() {
  if (await page.evaluate(() => !!document.pointerLockElement)) return;
  await page.mouse.click(W / 2, H / 2);
  await page.waitForFunction(() => !!document.pointerLockElement, undefined, { timeout: 5000 });
}

/**
 * Turns with the mouse until the view faces (x, z). The mouse is captured, so each move is felt as
 * its movement alone; a move is sent as the browser sends one under pointer lock (a mousemove with
 * movementX), since a real cursor would run into the window's edge on a long turn.
 */
async function face(x, z, tolerance = 0.07) {
  await capture();
  for (let i = 0; i < 60; i++) {
    const s = await state();
    const want = Math.atan2(-(x - s.x), -(z - s.z));
    const off = wrap(want - s.yaw);
    if (Math.abs(off) < tolerance) return;
    // 0.0022 rad a pixel at the default sensitivity: move by most of the turn, then look again.
    const px = Math.max(-500, Math.min(500, Math.round((-off / 0.0022) * 0.85)));
    await page.evaluate((dx) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: 0, bubbles: true })), px || Math.sign(-off));
    await page.waitForTimeout(60);
  }
  throw new Error(`could not turn to face ${x}, ${z}`);
}

/** The built-in bed a section falls back to while it has no composed track (null: the scene's own ambience). */
const BED = { opening: null, ship: 'wren', puzzle: 'wren', asteroids: 'wren', finale: null };
/** The music in `where` is `section`'s: its track, looping (--music), or its built-in bed (the plain run). */
async function musicIs(where, section) {
  const right = (m) => m.section === section && (MUSIC ? m.track === section && m.loops : m.track === null && m.bed === BED[section]);
  let m;
  for (let i = 0; i < 50; i++) {
    m = await page.evaluate(() => window.__DEBUG__.music.state());
    if (right(m)) break;
    await page.waitForTimeout(100);
  }
  check(MUSIC ? `music: ${where} plays the ${section} track, looping` : `music: with no track listed, ${where} keeps the built-in sound`, right(m), JSON.stringify(m));
  return m;
}

/** The coach mark on screen: its title, text, counter and button, or null. */
const coach = () =>
  page.evaluate(() => {
    const card = document.querySelector('.coach-layer.shown .coach-card');
    if (!card) return null;
    const q = (sel) => card.querySelector(sel)?.textContent ?? '';
    return { title: q('.coach-title'), body: q('.coach-body'), count: q('.coach-count'), button: q('.coach-next') };
  });
async function coachUp(count, seconds = 6) {
  await page.waitForFunction((c) => document.querySelector('.coach-layer.shown .coach-count')?.textContent === c, count, { timeout: seconds * 1000 * SLOW });
  return coach();
}
/** Seconds spent reading coach marks in the puzzle now open (--timing), and in all. */
let reading = 0;
let readingAll = 0;
/** Reads the coach mark (a player's moment with --timing) and presses `key` for Next. */
async function coachNext(key = 'Enter') {
  if (TIMING) {
    await hold(PLAYER.coach);
    reading += PLAYER.coach;
    readingAll += PLAYER.coach;
  }
  await page.keyboard.press(key);
  await page.waitForTimeout(260);
}
/** A pause inside a puzzle for a check to look at something; with --timing it is part of the puzzle's time. */
async function inPuzzle(seconds) {
  const t = Date.now();
  await hold(seconds);
  if (TIMING) reading += (Date.now() - t) / 1000;
}
/** The rest of a puzzle's time once its tips have been read (--timing), or `quick` seconds. */
async function puzzleTime(seconds, quick) {
  if (TIMING) await hold(Math.max(0, seconds - reading));
  else await hold(quick);
  reading = 0;
}

/** Walks to within `near` of (x, z) with W, turning to it first and again whenever it drifts off line. */
async function walkTo(x, z, near = 0.4, seconds = 30) {
  const end = Date.now() + seconds * 1000 * SLOW;
  for (;;) {
    let s = await state();
    if (Math.hypot(x - s.x, z - s.z) <= near) return;
    await face(x, z, 0.1);
    await page.keyboard.down('KeyW');
    let stuckAt = null;
    for (;;) {
      await page.waitForTimeout(70);
      s = await state();
      const d = Math.hypot(x - s.x, z - s.z);
      const off = Math.abs(wrap(Math.atan2(-(x - s.x), -(z - s.z)) - s.yaw));
      if (d <= near || off > 0.3) break;
      if (Date.now() > end) {
        await page.keyboard.up('KeyW');
        throw new Error(`could not walk to ${x}, ${z}: stopped at ${s.x.toFixed(2)}, ${s.z.toFixed(2)}`);
      }
      // Not moving: something solid is in the way.
      if (stuckAt && Math.hypot(s.x - stuckAt.x, s.z - stuckAt.z) < 0.01 && Date.now() - stuckAt.t > 1500) {
        await page.keyboard.up('KeyW');
        throw new Error(`stuck at ${s.x.toFixed(2)}, ${s.z.toFixed(2)} on the way to ${x}, ${z}`);
      }
      if (!stuckAt || Math.hypot(s.x - stuckAt.x, s.z - stuckAt.z) >= 0.01) stuckAt = { x: s.x, z: s.z, t: Date.now() };
    }
    await page.keyboard.up('KeyW');
  }
}

const press = async (code) => {
  await page.keyboard.press(code);
  await page.waitForTimeout(120);
};
const hold = (seconds) => page.waitForTimeout(seconds * 1000);
const read = () => (TIMING ? hold(PLAYER.read) : Promise.resolve());

/** The brief's objective strip, §6.4, by the beat that shows each line. */
const OBJECTIVES = {
  console: ['Reach the navigation console.', 'Restore the lights.'],
  doorA: ['Open the door.'],
  bypassA: ['Bypass the door lock.'],
  gunner: ['Take the gunner’s seat.'],
  clearance: ['Clear the asteroids.'],
  doorB: ['Open the other door.'],
  bypassB: ['Bypass the door lock.'],
  pilot: ['Take the pilot’s seat.'],
};
const times = [];
let clock = 0;
const lap = (name) => {
  const now = Date.now();
  times.push([name, (now - clock) / 1000]);
  clock = now;
};
async function atBeat(beat, seconds = 60) {
  const s = await until(`beat ${beat}`, (v) => v.beat === beat && v.free === (beat !== 'clearance') && (beat === 'clearance' || v.enabled), seconds);
  check(`beat "${beat}" shows its objective (§6.4)`, OBJECTIVES[beat].includes(s.objective), `"${s.objective}"`);
  return s;
}

// ---------------------------------------------------------------------------------- the run
/**
 * The gated tutorial (the playtest brief, B; DECISIONS D-49): three prompts in the middle of the
 * screen, one at a time, each staying until the player has done what it says.
 */
async function tutorial() {
  const gate = () =>
    page.evaluate(() => {
      const card = document.querySelector('.gate .gate-card');
      if (!card) return null;
      const r = card.getBoundingClientRect();
      return {
        title: card.querySelector('.gate-title').textContent,
        cx: (r.left + r.right) / 2 / innerWidth,
        cy: (r.top + r.bottom) / 2 / innerHeight,
        teaching: window.__DEBUG__.flow.director.teaching,
      };
    });
  const turn = async (px) => {
    for (let i = 0; i < 4; i++) {
      await page.evaluate((dx) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: 0, bubbles: true })), px / 4);
      await page.waitForTimeout(60);
    }
  };
  const moved = async (code, ms) => {
    const a = await state();
    await page.keyboard.down(code);
    await page.waitForTimeout(ms);
    await page.keyboard.up(code);
    const b = await state();
    return Math.hypot(b.x - a.x, b.z - a.z);
  };
  const centred = (g) => Math.abs(g.cx - 0.5) < 0.02 && Math.abs(g.cy - 0.5) < 0.06;

  let g = await gate();
  check('tutorial 1: "Click to look around", in the middle of the screen', g?.title === 'Click to look around' && centred(g) && g.teaching, JSON.stringify(g));
  const early = await moved('KeyW', 500);
  check('tutorial 1: walking waits until the player has looked around', early < 0.01, `${early.toFixed(2)} m`);
  // The controls panel's tab, while the mouse is still free: checked in the plain run (a timed player leaves it alone).
  if (!TIMING) await controlsPanel();
  await capture();
  await page.waitForTimeout(200);
  g = await gate();
  check('tutorial 1: after the click it asks for the mouse to be moved', g?.title === 'Now move the mouse to look around', JSON.stringify(g));
  // Away from the console and its arrow, so the third prompt has something to ask for.
  await turn(360);
  await page.waitForTimeout(150);
  g = await gate();
  check('tutorial 2: "Use W A S D to move" comes once the view has turned, in the middle of the screen', g?.title === 'Use W A S D to move' && centred(g), JSON.stringify(g));
  const walked = await moved('KeyW', 900);
  check('tutorial 2: W walks now', walked > 0.5, `${walked.toFixed(2)} m`);
  await page.waitForFunction(() => document.querySelector('.gate .gate-title')?.textContent !== 'Use W A S D to move', undefined, { timeout: 1500 }).catch(() => moved('KeyS', 900));
  await page.waitForTimeout(150);
  g = await gate();
  check('tutorial 3: "The yellow arrow marks your objective" comes once the player has walked', g?.title === 'The yellow arrow marks your objective' && Math.abs(g.cx - 0.5) < 0.02, JSON.stringify(g));
  await hold(1.5);
  check('tutorial 3: it stays while the player is turned away from the arrow', (await gate())?.teaching === true);
  const s = await state();
  await face(s.target[0], s.target[2]);
  await page.waitForFunction(() => !window.__DEBUG__.flow.director.teaching, undefined, { timeout: 6000 * SLOW }).catch(() => {});
  check('tutorial 3: facing the arrow ends the tutorial', (await page.evaluate(() => window.__DEBUG__.flow.director.teaching)) === false);
  check('tutorial: the card goes as it ends, with no closing "Follow the arrow" line', (await gate()) === null);
}

/** The controls panel's tab (with the mouse free, then captured) and H. */
async function controlsPanel() {
  const dock = () =>
    page.evaluate(() => {
      const el = document.querySelector('#controls-panel');
      const tab = el.querySelector('.controls-panel-tab').getBoundingClientRect();
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem('kethra_settings_v2') ?? '{}').controlsCollapsed ?? null;
      } catch {}
      return { folded: el.classList.contains('collapsed'), right: el.getBoundingClientRect().right, tabLeft: tab.left, tabRight: tab.right, chevron: getComputedStyle(el.querySelector('.cp-chevron')).transform, key: getComputedStyle(el.querySelector('.cp-key')).display, saved };
    });
  check('controls: the panel starts open, its tab on its edge', !(await dock()).folded);
  await page.locator('.controls-panel-tab').click();
  await page.waitForTimeout(350);
  let d = await dock();
  check('controls: the tab folds it to a slim tab at the screen’s left edge, and that is remembered', d.folded && d.right <= 1 && d.tabLeft >= -1 && d.tabLeft < 4 && d.saved === true, JSON.stringify(d));
  check('controls: folded, the chevron points the other way', d.chevron !== 'none');
  await page.locator('.controls-panel-tab').click();
  await page.waitForTimeout(350);
  d = await dock();
  check('controls: the tab opens it again', !d.folded && d.right > 200 && d.saved === false, JSON.stringify(d));
  await capture();
  // The panel hears the capture from the browser's pointerlockchange event, a moment after the lock.
  await page.waitForFunction(() => document.querySelector('#controls-panel.mouse-captured') !== null, undefined, { timeout: 2000 }).catch(() => {});
  check('controls: with the mouse captured the tab shows an H key cap', (await dock()).key !== 'none');
  await press('KeyH');
  await page.waitForTimeout(300);
  check('controls: H folds it with the mouse captured', (await dock()).folded);
  await press('KeyH');
  await page.waitForTimeout(300);
  check('controls: and H opens it', !(await dock()).folded);
}

/** The arrow keys move as W, A, S, D do, and do not look. */
async function arrowKeys() {
  const before = await state();
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(450);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('ArrowUp');
  const after = await state();
  check('keys: the arrow keys move the player', Math.hypot(after.x - before.x, after.z - before.z) > 0.5, `${Math.hypot(after.x - before.x, after.z - before.z).toFixed(2)} m`);
  check('keys: and never turn the view (looking is the mouse’s)', Math.abs(after.yaw - before.yaw) < 1e-6);
}

const loopMemory = [];
// "Back to title" reloads the page, and the probe with it: each page's recording is collected first.
const dumps = [];
let profiled = false;
let traced = false;
const collect = async () => {
  if (PERF) dumps.push(await page.evaluate(() => window.__perf.dump()));
  if (TRACE && tracing && !traced) {
    traced = true;
    writeFileSync(TRACE, await browser.stopTracing());
    writeFileSync(TRACE + '.ui.json', JSON.stringify(await page.evaluate(() => window.__uiLog ?? [])));
  }
  if (CPUPROFILE && !profiled) {
    profiled = true;
    // A busy function at a known page time: where the profile's clock and performance.now() meet.
    const syncAt = await page.evaluate(() => {
      const t = performance.now();
      (function __profSync() {
        const end = performance.now() + 12;
        while (performance.now() < end);
      })();
      return t;
    });
    const { profile } = await cdp.send('Profiler.stop');
    writeFileSync(CPUPROFILE, JSON.stringify({ syncAt, profile }));
  }
};
async function playthrough(loop) {
  if (loop === 0) await page.goto(BASE + (tier ? `?tier=${tier}` : ''), { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('.title-btn', { timeout: 60000 * SLOW });
  if (PERF) {
    // The title idles 10 s (its own beat), then the heap is read after a full collection.
    await hold(10);
    loopMemory.push(await page.evaluate(() => {
      window.gc?.();
      return window.__perf.memory();
    }));
    await page.evaluate(() => window.__perf.newGame(true));
  }
  check('S0: the title has no Chapters button (the hidden levels are unreachable)', (await page.getByRole('button', { name: 'Chapters' }).count()) === 0);
  check('S0: Continue is off with no save from this game', await page.getByRole('button', { name: /Continue/ }).isDisabled());
  await page.getByRole('button', { name: 'New game' }).click();

  // S1: the cinematic after the black hole.
  await until('the intro', (s) => s.kind === 'IntroScene', 120);
  clock = Date.now();
  const started = clock;
  await musicIs('the opening cutscene', 'opening');
  if (!TIMING) {
    await page.waitForSelector('.hold-skip', { timeout: 30000 });
    await page.keyboard.down('Space');
    await until('the ship after a held skip', (s) => s.kind === 'ShipInteriorScene', 120);
    await page.keyboard.up('Space');
  } else await until('the ship', (s) => s.kind === 'ShipInteriorScene', 180);
  lap('S1 the ship in unknown space');
  check('S1 → S2: the cinematic hands over to the Wren, at the wake', (await state()).beat === 'wake' || (await state()).beat === 'console');
  // The wake starts once the ship's loading cover lifts: its eyelids are the first thing it puts up.
  await page.waitForSelector('.wake-eyes', { state: 'attached', timeout: 60000 * SLOW }).catch(() => {});
  const gameClock = () => page.evaluate(() => window.__DEBUG__.motion.gameTime);
  const wakeStarted = { wall: Date.now(), game: await gameClock() };

  // S2: waking on the floor, and S3: the walk to the console.
  let s = await atBeat('console', 30);
  lap('S2 waking on the floor');
  // On the game's clock, which the wake runs on (slow frames in a software-drawn test stretch the wall clock).
  const woke = (await gameClock()) - wakeStarted.game;
  check('S2: the wake plays out, about 10 s of game time, before control is given', woke >= 9.5 && woke < 11, `${woke.toFixed(1)} s game time, ${((Date.now() - wakeStarted.wall) / 1000).toFixed(1)} s on the wall`);
  check('S2 ends standing, facing the console', Math.abs(wrap(s.yaw)) < 0.3 && Math.abs(s.z - 0.6) < 0.2, `yaw ${s.yaw.toFixed(2)}, z ${s.z.toFixed(2)}`);
  check('S3: the arrow is over the navigation console', s.target !== null && s.target[2] < -4.5);
  const only = await page.evaluate(() => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    return { doors: scene.aft.doors.A.door.openness + scene.aft.doors.B.door.openness, rooms: scene.rooms.gunner.group.visible || scene.rooms.pilot.group.visible };
  });
  check('S3: both doors shut and neither room drawn', only.doors === 0 && !only.rooms);

  await tutorial();
  if (!TIMING) await arrowKeys();
  await musicIs('the ship', 'ship');
  // The sound button (the playtest brief, P4): on screen, and it or N turns everything off and on.
  const sound = () => page.evaluate(() => ({ muted: document.querySelector('.sound-button').classList.contains('muted'), level: window.__DEBUG__.audio.outputLevel() }));
  check('sound: the speaker button is on screen, sound on', (await page.locator('.sound-button').isVisible()) && (await sound()).level > 0);
  await press('KeyN');
  let heard = await sound();
  check('sound: N turns all sound off, and the button shows it', heard.muted && heard.level === 0, JSON.stringify(heard));
  await press('KeyN');
  heard = await sound();
  check('sound: N turns it back on', !heard.muted && heard.level > 0, JSON.stringify(heard));
  await read();
  await walkTo(0, -2.9);
  s = await state();
  check('S3: near the console the objective becomes "Restore the lights."', s.objective === 'Restore the lights.', `"${s.objective}"`);
  await face(0, -5.3);
  lap('S3 the walk to the console');

  // S4: Relink.
  await press('KeyE');
  await until('the lighting board', (v) => v.panel, 5);
  check('S4: E at the console opens the lighting board', await page.locator('.panel-overlay.visible').isVisible());
  await musicIs('a puzzle', 'puzzle');
  // Its one coach mark, once the tangle has cleared.
  let c = await coachUp('1 / 1');
  check('S4: one coach mark points at a breaker port', c.body === 'Drag from a port on the junction to the port that looks the same.' && c.button === 'Got it', JSON.stringify(c));
  const ladder = () => page.evaluate(() => window.__DEBUG__.flow.director.relink.ladder?.elapsed ?? -1);
  const l0 = await ladder();
  // Reading the mark, a second of it here (the rest of a reader's time is in coachNext).
  await hold(1);
  if (TIMING) {
    reading += 1;
    readingAll += 1;
  }
  const l1 = await ladder();
  check('S4: the hint ladder waits while the coach mark is up', Math.abs(l1 - l0) < 0.02, `${l0.toFixed(2)} → ${l1.toFixed(2)}`);
  await page.keyboard.press('KeyR');
  check('S4: and the board takes no key under it', (await coach()) !== null);
  await coachNext('Enter');
  check('S4: Got it (Enter) puts it away', (await coach()) === null);
  await hold(0.6);
  check('S4: the hint ladder runs again after it', (await ladder()) > l1 + 0.3);
  if (TIMING) reading += 0.6;
  await puzzleTime(PLAYER.relink, 0);
  check('S4: the board can be solved', await page.evaluate(() => window.__kethra.solve('wiring')));
  await until('the lights returning', (v) => v.beat === 'lights' || v.beat === 'doorA', 10);
  lap('S4 Relink');

  // S5: the lights come back and the view turns to the doors.
  s = await atBeat('doorA', 20);
  lap('S5 the lights return');
  await musicIs('the ship after a puzzle', 'ship');
  check('S5 ends facing the two doors', Math.abs(Math.abs(wrap(s.yaw)) - Math.PI) < 0.2, `yaw ${s.yaw.toFixed(2)}`);
  check('S5: the arrow is over door A, on the right', s.target !== null && s.target[0] < -2 && s.target[2] > 7);
  check('S5: Engineering went up (the theme layer, §8)', (await page.evaluate(() => window.__DEBUG__.gameState.data.attributes.engineering)) === 2);
  await read();

  // S6: door A is sealed.
  await walkTo(-3, 5.9);
  await face(-3, 8);
  await press('KeyE');
  s = await atBeat('bypassA', 5);
  check('S6: the arrow moves to the box on door A’s outer side', s.target !== null && s.target[0] < -4.2);
  check('S6: door A stays shut', (await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().aft.doors.A.door.openness)) === 0);
  lap('S6 door A is sealed');
  await read();

  // S7: Bypass on door A.
  await walkTo(-4.3, 6.4);
  await face(-4.62, 7.6);
  await press('KeyE');
  await until('the bypass panel', (v) => v.panel, 5);
  // The playtest brief, A: ORION's line before a puzzle follows how the one before it went.
  const said = await page.evaluate(() => {
    const r = window.__DEBUG__.gameState.data.performance.relink;
    return { caption: document.querySelector('#cinematic-caption')?.textContent ?? '', went: r.hintsUsed.length > 0 ? 'hints' : r.mistakes > 0 ? 'mistakes' : 'clean' };
  });
  const LINE = { clean: 'This lock should be a breeze.', mistakes: 'Take this lock slowly.', hints: 'Read the labels on this one.' };
  check('S7: ORION’s line at the box follows how the lights went', said.caption.endsWith(LINE[said.went]), JSON.stringify(said));
  // Its coach marks: three as it opens.
  const boxA = () => page.evaluate(() => {
    const p = window.__DEBUG__.flow.director.bypass.A;
    return { phase: p.game?.phase ?? -1, selected: p.game?.selected ?? null, live: p.game?.onLiveWire ?? false, how: document.querySelector('.bypass-how')?.textContent ?? '' };
  });
  c = await coachUp('1 / 5');
  check('S7: coach mark 1 / 5 points at the feed: YOUR POWER', c.title === 'Your power' && /Drag this copper end/.test(c.body), JSON.stringify(c));
  const n0 = (await boxA()).phase;
  await inPuzzle(0.8);
  check('S7: the needle waits while a coach mark is up', (await boxA()).phase === n0);
  await coachNext('Enter');
  c = await coach();
  check('S7: 2 / 5 points at the door’s parts', c?.count === '2 / 5' && c.title === 'The door’s parts', JSON.stringify(c));
  await coachNext('Space');
  c = await coach();
  check('S7: 3 / 5 points at the red tag (Space is Next too)', c?.count === '3 / 5' && c.title === 'Why it’s locked' && c.button === 'Got it', JSON.stringify(c));
  await coachNext('Enter');
  check('S7: step 2’s marks wait for step 2', (await coach()) === null);
  check('S7: the instruction line shows step 1', (await boxA()).how === 'Step 1: connect the feed to the lock’s wire');
  await inPuzzle(0.4);
  check('S7: the needle runs again', (await boxA()).phase !== n0);
  // Drag the feed's copper end onto the lock solenoid's wire, the first end.
  const where = await page.evaluate(() => {
    const mid = (el) => {
      const r = el.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    };
    return { feed: mid(document.querySelector('.bx-feed-hit')), end: mid(document.querySelectorAll('.bx-end .bx-end-hit')[0]) };
  });
  await page.mouse.move(...where.feed);
  await page.mouse.down();
  for (let k = 1; k <= 12; k++) await page.mouse.move(where.feed[0] + ((where.end[0] - where.feed[0]) * k) / 12, where.feed[1] + ((where.end[1] - where.feed[1]) * k) / 12);
  const dragging = await page.evaluate(() => ({ lit: document.querySelector('.bypass-panel.dragging-feed') !== null, hot: [...document.querySelectorAll('.bx-end')].map((g) => g.classList.contains('drop-hot')) }));
  check('S7: dragging the feed lights every wire end, the one under it brightest', dragging.lit && dragging.hot.filter(Boolean).length === 1 && dragging.hot[0], JSON.stringify(dragging));
  await page.mouse.up();
  await inPuzzle(0.2);
  let box = await boxA();
  check('S7: dropped on the lock’s wire, the feed connects to it', box.selected === 0 && box.live, JSON.stringify(box));
  check('S7: the instruction line shows step 2', box.how === 'Step 2: pulse when the needle is green');
  c = await coachUp('4 / 5');
  check('S7: step 2 begins with 4 / 5 at the gauge: TIMING', c.title === 'Timing' && /Space when the needle is in the green/.test(c.body), JSON.stringify(c));
  await coachNext('Enter');
  c = await coach();
  check('S7: 5 / 5 at the bolt’s lights, then Got it', c?.count === '5 / 5' && c.title === 'The bolt' && c.button === 'Got it', JSON.stringify(c));
  await coachNext('Enter');
  check('S7: the marks are done', (await coach()) === null);
  check('S7: they are remembered in the save', await page.evaluate(() => ['coach_relink', 'coach_bypass_a1', 'coach_bypass_a2'].every((f) => window.__DEBUG__.gameState.hasFlag(f))));
  await puzzleTime(PLAYER.bypassA, 0.5);
  check('S7: the lock can be opened', await page.evaluate(() => window.__kethra.solve('bypass')));
  await tag('door A opening');
  s = await atBeat('gunner', 10);
  lap('S7 Bypass, door A');
  check('S7: Perception went up (§8)', (await page.evaluate(() => window.__DEBUG__.gameState.data.attributes.perception)) === 2);

  // S8: the door opens on the gunner room.
  await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene().aft.doors.A.door.isOpen, undefined, { timeout: 8000 });
  check('S8: the gunner room is drawn, the pilot room is not', await page.evaluate(() => {
    const r = window.__DEBUG__.engine.getCurrentScene().rooms;
    return r.gunner.group.visible && !r.pilot.group.visible;
  }));
  check('S8: door B cannot be tried yet (no prompt there)', await (async () => {
    await walkTo(-2.6, 5.4);
    await walkTo(2.6, 5.4);
    await walkTo(3, 5.9);
    await face(3, 8);
    await page.waitForTimeout(250);
    const prompt = await page.locator('#interact-prompt.visible').count();
    await press('KeyE');
    return prompt === 0 && (await state()).beat === 'gunner';
  })());
  lap('S8 door A opens');
  await read();

  // S9: into the room and the seat.
  await tag('turret room walk');
  await walkTo(2.6, 5.4);
  await walkTo(-2.6, 5.4);
  await walkTo(-3, 6.6);
  await walkTo(-3, 10.2);
  await walkTo(-3, 12.6, 0.5);
  await face(-3, 14);
  await tag('sit glide');
  await press('KeyE');
  await atBeat('clearance', 10);
  await tag('Clearance');
  lap('S9 the gunner’s seat');
  await musicIs('the asteroid game', 'asteroids');

  // S10: Clearance.
  check('S10: the reason for it is on screen before the first rock: clear them so it is safe to leave', await page.evaluate(() => /safe to leave/.test(document.querySelector('.clearance-brief')?.textContent ?? '')));
  check('S10: the aim assist switch is on screen', await page.locator('.clearance-assist').isVisible());
  check('S10: the cabin is not drawn from the turret', !(await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName('cabin').visible)));
  if (TIMING) await hold(PLAYER.clearance);
  else await hold(3);
  check('S10: the hull can be cleared', await page.evaluate(() => window.__kethra.solve('clearance')));
  await tag('stand up');
  s = await atBeat('doorB', 20);
  await tag(null);
  lap('S10 Clearance');
  check('S10: the cabin is drawn again', await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName('cabin').visible));
  check('S11: the arrow is over door B', s.target !== null && s.target[0] > 2 && s.target[2] > 7);
  await read();

  // S11: out, across, and door B is sealed.
  await walkTo(-3, 10);
  await walkTo(-3, 6.6);
  // Round the cargo stacked against the bay between the doors, as a player would.
  await walkTo(-2.6, 5.4);
  await walkTo(2.6, 5.4);
  await walkTo(3, 5.9);
  await face(3, 8);
  await press('KeyE');
  s = await atBeat('bypassB', 5);
  check('S11: the arrow moves to the box on door B’s left', s.target !== null && s.target[0] > 4.2);
  lap('S11 door B is sealed');
  await read();

  // S12: Bypass on door B.
  await walkTo(4.3, 6.4);
  await face(4.62, 7.6);
  await press('KeyE');
  await until('the bypass panel', (v) => v.panel, 5);
  c = await coachUp('1 / 1');
  check('S12: door B shows one new coach mark: SCORCHED LABELS', c.title === 'Scorched labels', JSON.stringify(c));
  if (TIMING) {
    await hold(PLAYER.coach);
    reading += PLAYER.coach;
    readingAll += PLAYER.coach;
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('S12: Esc skips it, and leaves the box open', (await coach()) === null && (await state()).panel);
  if (!TIMING) {
    await page.locator('.bypass-panel .coach-replay').click();
    c = await coachUp('1 / 6');
    check('S12: ? replays door A’s marks too, then door B’s (6 in all)', c.title === 'Your power', JSON.stringify(c));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check('S12: and Esc skips the replay', (await coach()) === null && (await state()).panel);
  }
  await puzzleTime(PLAYER.bypassB, 0.5);
  check('S12: the lock can be opened', await page.evaluate(() => window.__kethra.solve('bypass')));
  await tag('door B opening');
  await atBeat('pilot', 10);
  lap('S12 Bypass, door B');

  // S13, S14: the pilot room and the seat.
  await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene().aft.doors.B.door.isOpen, undefined, { timeout: 8000 });
  lap('S13 door B opens');
  await tag('pilot room');
  await read();
  await walkTo(3, 6.6);
  await walkTo(3, 10.2);
  await walkTo(3, 11.4, 0.5);
  await face(3, 14);
  await tag('log and helm');
  await press('KeyE');
  lap('S14 the pilot’s seat');
  const seated = await musicIs('the pilot’s seat', 'finale');
  if (MUSIC) check('music: the finale comes in under full volume', seated.level < 0.75, `${seated.level.toFixed(2)}`);

  // S15: the pull-out, and S16: the end card.
  await until('the last shot', (v) => v.kind === 'WakeOutroScene', 30);
  check('S15: the view leaves the ship for the outside', true);
  await page.waitForSelector('.end-card', { timeout: 30000 });
  lap('S15 the pull-out');
  // The card arrives in turn: the dark, the name, the line, the buttons.
  await page.waitForFunction(() => document.querySelector('.end-wordmark')?.getAttribute('aria-label') === 'KETHRA', undefined, { timeout: 10000 }).catch(() => {});
  check('S16: the end card names the game', (await page.locator('.end-wordmark').getAttribute('aria-label')) === 'KETHRA');
  if (MUSIC) {
    await page.waitForFunction(() => window.__DEBUG__.music.state().level > 0.98, undefined, { timeout: 8000 }).catch(() => {});
    const m = await musicIs('the end screen', 'finale');
    check('music: the finale is at full volume once KETHRA is lit', m.level > 0.98, `${m.level.toFixed(2)}`);
  }
  await page.waitForTimeout(2200);
  // The run's mistakes and hints decide the ending (the playtest brief, A): none of either is Smooth Ride, number 2.
  const ended = await page.evaluate(() => {
    const p = window.__DEBUG__.gameState.data.performance;
    return {
      name: document.querySelector('.end-name')?.textContent ?? '',
      unlocked: document.querySelector('.end-unlocked')?.textContent ?? '',
      mistakes: Object.values(p).reduce((n, r) => n + r.mistakes, 0),
      everyHint: Object.values(p).every((r) => r.hintsUsed.length >= r.hintsOffered),
    };
  });
  const want = ended.everyHint ? ['No Hints Left', 3] : ended.mistakes === 0 ? ['Smooth Ride', 2] : ['Rough Trip', 1];
  check('S16: the end screen names the ending the run earned and its number of 3', ended.name === want[0] && ended.unlocked === `Ending #${want[1]} of 3 unlocked`, JSON.stringify(ended));
  check('S16: it offers Play again', await page.getByRole('button', { name: 'Play again' }).isVisible());
  check('S16: the save is gone (Continue will not reopen a finished game)', await page.evaluate(() => localStorage.getItem('kethra_save_v3_ship') === null));
  await page.getByRole('button', { name: 'Credits' }).click();
  check('S16: Credits shows the CC BY attribution', await page.getByText('CC BY 4.0').isVisible());
  await page.keyboard.press('Escape');
  await collect();
  await page.getByRole('button', { name: 'Back to title' }).click();
  await page.waitForSelector('.title-btn', { timeout: 60000 });
  lap('S16 the end card');
  check('S16 → S0: back on the title', true);

  const total = (Date.now() - started) / 1000;
  console.log('\n  beat                               seconds');
  for (const [name, seconds] of times) console.log(`  ${name.padEnd(34)} ${seconds.toFixed(1).padStart(6)}`);
  console.log(`  ${'total after the title'.padEnd(34)} ${total.toFixed(1).padStart(6)}  (${Math.floor(total / 60)}:${String(Math.round(total % 60)).padStart(2, '0')})`);
  if (TIMING) {
    const onTop = total + readingAll;
    console.log(`  ${'(with the tips read on top)'.padEnd(34)} ${onTop.toFixed(1).padStart(6)}  (${Math.floor(onTop / 60)}:${String(Math.round(onTop % 60)).padStart(2, '0')})`);
    check('the run lands between 3:00 and 4:30 (§3)', total >= 180 && total <= 270, `${total.toFixed(0)} s`);
  }
  if (PERF) await page.evaluate(() => window.__perf.loopDone());
}

try {
  for (let loop = 0; loop < LOOPS; loop++) {
    times.length = 0;
    await playthrough(loop);
  }
  if (PERF) {
    await hold(10);
    loopMemory.push(await page.evaluate(() => {
      window.gc?.();
      return window.__perf.memory();
    }));
  }
} catch (err) {
  // What is on top in the middle of the screen says most about a click that never landed.
  const top = await page
    .evaluate(() => {
      const el = document.elementFromPoint(innerWidth / 2, innerHeight * 0.62);
      return el ? `${el.tagName.toLowerCase()}.${el.className}` : 'nothing';
    })
    .catch(() => 'unknown');
  check('the run completed', false, `${err.message.split('\n')[0]} (on top at the middle of the screen: ${top})`);
}

if (PERF) {
  await collect().catch(() => {});
  const engine = await page.evaluate(() => window.__DEBUG__?.engine.getPacingState?.()).catch(() => null);
  writeFileSync(PERF, JSON.stringify({ args, failed, problems: [...new Set(problems)], loopMemory, engine, times, dumps }));
  console.log(`perf data written to ${PERF}`);
}
if (!MUSIC) check('music: with no track listed, no audio file is asked for', audioAsked.length === 0, audioAsked.slice(0, 3).join(' | '));
const unique = [...new Set(problems)];
check('no console error or warning, and no missing file, through the run', unique.length === 0, unique.slice(0, 6).join(' | '));
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
