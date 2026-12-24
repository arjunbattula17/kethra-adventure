// The whole game, end to end, as a player meets it (DECISIONS D-44, D-50): the title, New game's
// black hole, the cinematic, waking on the deck, and the three levels aboard (Blackout, Flight,
// Bridge) to the end card and back to the title. Real key presses walk the route and press E, the
// mouse turns the view (it is the only way to look), and the arrow keys are checked to move and not
// to look. The way from one objective to the next is found over the player's own colliders, as the
// rooms stand in the build, so furniture can move without this file changing. The controls panel's tab is clicked
// and H pressed. Each puzzle's coach marks are read through as a player would (and the puzzle's
// clocks checked to wait while they are up); the feed in the first Bypass box is dragged onto the
// lock's wire with the mouse. Past that the three puzzles' insides are finished through their debug
// solvers (window.__kethra.solve), since their rules have unit tests of their own
// (tools/test-relink.mjs, test-bypass.mjs, test-approach.mjs).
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
// and prints the time per beat; the run after the title must land between 3:30 and 4:30, and each
// walk between objectives must take 15 s or less. Reading a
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
import { APPROACH } from '../src/content/tuning.ts';
import { BOX, LOCKED_IDS, RELINK_TERMINAL, SEATS, WAKE_SPOT, boxPoint, portal, portalApproach, zoneAt } from '../src/ship/interior/shipLayout.ts';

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

/** What a first-time player spends inside each puzzle, from §5 (seconds), reading a new objective, and reading one coach mark. The flight is as long as its own numbers make it. */
const PLAYER = { read: 3.5, relink: 38, bypassA: 25, approach: APPROACH.INTRO_SECONDS + APPROACH.SECONDS, bypassB: 30, coach: 2.5 };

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
      pitch: p?.pitch ?? 0,
      eye: scene?.camera?.getWorldPosition(scene.camera.position.clone()).y ?? 0,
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

/** Turns to (x, z) and tips the view up or down until the crosshair is on height `y` there. */
async function aim(x, y, z) {
  await face(x, z, 0.04);
  for (let i = 0; i < 40; i++) {
    const s = await state();
    const off = Math.atan2(y - s.eye, Math.hypot(x - s.x, z - s.z)) - s.pitch;
    if (Math.abs(off) < 0.03) return;
    const px = Math.max(-300, Math.min(300, Math.round((-off / 0.0022) * 0.85)));
    await page.evaluate((dy) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: 0, movementY: dy, bubbles: true })), px || Math.sign(-off));
    await page.waitForTimeout(60);
  }
  throw new Error(`could not look at ${x}, ${y}, ${z}`);
}

/**
 * The way a player would walk from where they stand to (x, z): corners to turn at, found over the
 * deck with the player's own colliders (a door that is open has none) and a little more room than
 * the player needs, then straightened wherever the straight line is clear.
 */
function wayTo(x, z) {
  return page.evaluate(({ x, z }) => {
    const player = window.__DEBUG__.engine.getCurrentScene().player;
    const STEP = 0.25;
    const CELL = 4;
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const boxes = player.colliders.map((c) => c.box).filter((b) => b.min.x <= b.max.x && b.max.y > 0.25 && b.min.y < 1.8);
    const grid = new Map();
    for (const b of boxes)
      for (let gx = Math.floor((b.min.x - 1) / CELL); gx <= Math.floor((b.max.x + 1) / CELL); gx++)
        for (let gz = Math.floor((b.min.z - 1) / CELL); gz <= Math.floor((b.max.z + 1) / CELL); gz++) {
          const key = `${gx},${gz}`;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(b);
        }
    const plan = (R) => {
      const blocked = (px, pz) => {
        for (const b of grid.get(`${Math.floor(px / CELL)},${Math.floor(pz / CELL)}`) ?? []) {
          const dx = px - clamp(px, b.min.x, b.max.x);
          const dz = pz - clamp(pz, b.min.z, b.max.z);
          if (dx * dx + dz * dz < R * R) return true;
        }
        return false;
      };
      const clear = (a, b) => {
        const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
        for (let i = 0; i <= n; i++) if (blocked(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false;
        return true;
      };
      const start = [Math.round(player.rig.position.x / STEP), Math.round(player.rig.position.z / STEP)];
      const goal = [Math.round(x / STEP), Math.round(z / STEP)];
      const key = (c) => `${c[0]},${c[1]}`;
      const from = new Map([[key(start), null]]);
      const dist = new Map([[key(start), 0]]);
      const open = [[0, start]];
      while (open.length) {
        let best = 0;
        for (let i = 1; i < open.length; i++) if (open[i][0] < open[best][0]) best = i;
        const [, at] = open.splice(best, 1)[0];
        if (at[0] === goal[0] && at[1] === goal[1]) {
          const cells = [];
          for (let c = at; c; c = from.get(key(c))) cells.unshift([c[0] * STEP, c[1] * STEP]);
          cells[0] = [player.rig.position.x, player.rig.position.z];
          cells[cells.length - 1] = [x, z];
          const corners = [];
          for (let i = 0; i < cells.length - 1; ) {
            let j = cells.length - 1;
            while (j > i + 1 && !clear(cells[i], cells[j])) j--;
            corners.push(cells[j]);
            i = j;
          }
          return corners;
        }
        const d = dist.get(key(at));
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const next = [at[0] + dx, at[1] + dz];
          const isGoal = next[0] === goal[0] && next[1] === goal[1];
          if (Math.abs(next[0] * STEP) > 60 || Math.abs(next[1] * STEP) > 100) continue;
          if (!isGoal && blocked(next[0] * STEP, next[1] * STEP)) continue;
          if (dx && dz && (blocked((at[0] + dx) * STEP, at[1] * STEP) || blocked(at[0] * STEP, (at[1] + dz) * STEP))) continue;
          const nd = d + (dx && dz ? Math.SQRT2 : 1) * STEP;
          if (nd >= (dist.get(key(next)) ?? Infinity)) continue;
          dist.set(key(next), nd);
          from.set(key(next), at);
          open.push([nd + Math.hypot(goal[0] - next[0], goal[1] - next[1]) * STEP, next]);
        }
      }
      return null;
    };
    // With elbow room first; through a 2 m doorway there is less to spare.
    return plan(0.6) ?? plan(0.45) ?? plan(0.37);
  }, { x, z });
}

/** Walks to (x, z) by the way found for it, corner by corner. */
async function goTo(x, z, near = 0.4) {
  const corners = await wayTo(x, z);
  if (!corners) throw new Error(`no way to ${x}, ${z} from where the player stands`);
  for (let i = 0; i < corners.length; i++) await walkTo(corners[i][0], corners[i][1], i === corners.length - 1 ? near : 0.35, 40);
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
/**
 * DECISIONS D-53: with a Bypass box open, whether the controls panel lies across the box's wiring
 * diagram, and whether ORION's caption lies across the controls panel, its tab or the sound button.
 */
const laidOver = () =>
  page.evaluate(() => {
    const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const controls = rect('.controls-panel');
    const words = document.createRange();
    words.selectNodeContents(document.querySelector('#cinematic-caption span'));
    const caption = words.getBoundingClientRect();
    return {
      diagram: hit(controls, rect('.bx-diagram')),
      caption: hit(caption, controls) || hit(caption, rect('.controls-panel-tab')) || hit(caption, rect('.sound-button')),
      controls: [controls.left, controls.top, controls.right, controls.bottom].map(Math.round),
      words: [caption.left, caption.top, caption.right, caption.bottom].map(Math.round),
    };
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
  // Off its line by less than it turns back for, it can walk into the end of a table: it aims again before it gives up.
  let stops = 0;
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
        if (++stops < 3) break;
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

/** The objective strip, by the beat that shows each line (the whole-ship brief, §1 and §5). */
const OBJECTIVES = {
  console: ['Route power at Electrical.', 'Restore the power.'],
  doorA: ['Reach the flight bay.'],
  bypassA: ['Bypass the door lock.'],
  flightSeat: ['Take the flight seat.'],
  approach: ['Fly to Kethra. Dodge the asteroids.'],
  doorB: ['Reach the bridge.'],
  bypassB: ['Bypass the door lock.'],
  pilot: ['Take the pilot’s seat.'],
};
/** Seconds on foot between objectives (--timing). */
const walks = [];
const times = [];
let clock = 0;
const lap = (name) => {
  const now = Date.now();
  times.push([name, (now - clock) / 1000]);
  clock = now;
};
async function atBeat(beat, seconds = 60) {
  const s = await until(`beat ${beat}`, (v) => v.beat === beat && v.free === (beat !== 'approach') && (beat === 'approach' || v.enabled), seconds);
  check(`beat "${beat}" shows its objective (§6.4)`, OBJECTIVES[beat].includes(s.objective), `"${s.objective}"`);
  return s;
}

// ---------------------------------------------------------------------------------- the run
/**
 * The gated tutorial (the playtest brief, B; DECISIONS D-49): two prompts in the middle of the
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
  await turn(360);
  await page.waitForTimeout(150);
  g = await gate();
  check('tutorial 2: "Use W A S D to move" comes once the view has turned, in the middle of the screen', g?.title === 'Use W A S D to move' && centred(g), JSON.stringify(g));
  const walked = await moved('KeyW', 900);
  check('tutorial 2: W walks now', walked > 0.5, `${walked.toFixed(2)} m`);
  await page.waitForFunction(() => !window.__DEBUG__.flow.director.teaching, undefined, { timeout: 1500 }).catch(() => moved('KeyS', 900));
  await page.waitForFunction(() => !window.__DEBUG__.flow.director.teaching, undefined, { timeout: 3000 * SLOW }).catch(() => {});
  check('tutorial 2: walking ends the tutorial, with no card about the arrow', (await page.evaluate(() => window.__DEBUG__.flow.director.teaching)) === false);
  check('tutorial: the card goes as it ends', (await gate()) === null);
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

/**
 * The title's level select (the brief's §1): the three levels listed, and only those reached in an
 * earlier run on. Picking one is tools/test-levels.mjs's; this looks and closes it.
 */
async function levelSelect(played) {
  await page.locator('.title-btn[data-action="levels"]').click();
  await page.waitForSelector('.title-levels .level-pick', { timeout: 5000 });
  const picks = await page.$$eval('.title-levels .level-pick', (bs) => bs.map((b) => ({ text: b.textContent, off: b.disabled })));
  const named = ['Blackout', 'Flight', 'Bridge'].every((n, i) => picks[i]?.text.includes(n));
  if (played) check('S0: after a whole run the level select offers all three levels', named && picks.every((p) => !p.off), JSON.stringify(picks));
  else check('S0: before any run the level select lists the three levels, none reached yet', named && picks.every((p) => p.off && /Not reached yet/.test(p.text)), JSON.stringify(picks));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.panel-overlay.visible'), undefined, { timeout: 5000 });
}

/** A level's card has been on screen (ui/LevelCard.ts), now or since the ship was boarded. */
async function cardShown(text, seconds = 8) {
  const seen = await page.waitForFunction((t) => window.__shown?.includes(t), text, { timeout: seconds * 1000 * SLOW, polling: 100 }).then(() => true, () => false);
  check(`the card "${text}" is shown`, seen, await page.evaluate(() => (window.__shown ?? []).join(' | ')));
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
  check('S0: Continue is off with no save from this game', await page.getByRole('button', { name: /Continue/ }).isDisabled());
  if (loop === 0) await levelSelect(false);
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
  // Every level card the director asks for, in order, for the end of the run.
  await page.evaluate(() => {
    window.__cards = [];
    window.__DEBUG__.bus.on('level:card', (e) => window.__cards.push(`${e.kind} ${e.level}`));
    // And every card as it comes on screen: one is up for two seconds, and a check may come later.
    window.__shown = [];
    const watch = () => {
      const now = window.__DEBUG__.flow.levelCard?.showing ?? null;
      if (now && window.__shown[window.__shown.length - 1] !== now) window.__shown.push(now);
      requestAnimationFrame(watch);
    };
    watch();
  });
  // The wake starts once the ship's loading cover lifts: its eyelids are the first thing it puts up.
  await page.waitForSelector('.wake-eyes', { state: 'attached', timeout: 60000 * SLOW }).catch(() => {});
  const gameClock = () => page.evaluate(() => window.__DEBUG__.motion.gameTime);
  const wakeStarted = { wall: Date.now(), game: await gameClock() };

  // ------------------------------------------------------------------ LEVEL 1 · BLACKOUT
  // S2: waking on the floor of the Watch Room.
  let s = await atBeat('console', 30);
  lap('L1 waking on the floor');
  // On the game's clock, which the wake runs on (slow frames in a software-drawn test stretch the wall clock).
  const woke = (await gameClock()) - wakeStarted.game;
  check('L1: the wake plays out, about 8.5 s of game time (D-52), before control is given', woke >= 8 && woke < 9.5, `${woke.toFixed(1)} s game time, ${((Date.now() - wakeStarted.wall) / 1000).toFixed(1)} s on the wall`);
  check('L1: it ends standing, facing the console', Math.abs(wrap(s.yaw)) < 0.3 && Math.abs(s.z - WAKE_SPOT.z) < 0.2, `yaw ${s.yaw.toFixed(2)}, z ${s.z.toFixed(2)}`);
  check('L1: the objective is the power board in Electrical', s.target !== null && zoneAt(s.target[0] + 0.5, s.target[2]) === 'electrical', JSON.stringify(s.target));
  const dark = await page.evaluate((ids) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    return { stage: scene.power.stage, doors: ids.reduce((n, id) => n + scene.ship.doors[id].door.openness, 0) };
  }, LOCKED_IDS);
  check('L1: the ship is on emergency power, and all three locked doors are shut', dark.stage === 'emergency' && dark.doors === 0, JSON.stringify(dark));

  await tutorial();
  // Level 1's card waits for the tutorial's prompts, which stand where it does.
  await cardShown('LEVEL 1 · BLACKOUT');
  if (!TIMING) await arrowKeys();
  check('L1: with the objective out of sight, a chevron at the screen’s edge points the way', (await page.locator('.edge-chevron.on').count()) === 1);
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

  // S3: the dark walk, out through the Watch Room's doorway and across the Commons to Electrical.
  await tag('dark walk');
  const walkStart = Date.now();
  if (!TIMING) {
    // The brief's §5: before the power is back nothing but the power board answers. A door that opens by
    // itself, on the way: it runs on the ship's power, so it stays shut.
    const survey = portal('survey');
    await goTo(survey.at - 1.7, survey.centre);
    await aim(survey.at, 1.4, survey.centre);
    await page.waitForTimeout(500);
    const prompt = await page.locator('#interact-prompt.visible').count();
    await press('KeyE');
    const slide = await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().ship.autos.openness('survey'));
    check('L1: in the blackout a door that opens by itself has no prompt and stays shut', prompt === 0 && slide === 0 && (await state()).beat === 'console', `prompt ${prompt}, open ${slide}`);
  }
  await goTo(RELINK_TERMINAL.approachX, RELINK_TERMINAL.z, 0.5);
  s = await state();
  check('L1: in Electrical the objective becomes "Restore the power."', s.objective === 'Restore the power.', `"${s.objective}"`);
  if (TIMING) walks.push(['L1 the Watch Room to the power board', (Date.now() - walkStart) / 1000]);
  await aim(RELINK_TERMINAL.x, RELINK_TERMINAL.y, RELINK_TERMINAL.z);
  lap('L1 the walk to Electrical');

  // S4: Relink.
  await press('KeyE');
  await until('the power board', (v) => v.panel, 5);
  check('L1: E at the terminal opens the power board', await page.locator('.panel-overlay.visible').isVisible());
  await musicIs('a puzzle', 'puzzle');
  // Its one coach mark, once the tangle has cleared.
  let c = await coachUp('1 / 1');
  check('L1: one coach mark points at a breaker port', c.body === 'Drag from a port on the junction to the port that looks the same.' && c.button === 'Got it', JSON.stringify(c));
  const ladder = () => page.evaluate(() => window.__DEBUG__.flow.director.relink.ladder?.elapsed ?? -1);
  const l0 = await ladder();
  // Reading the mark, a second of it here (the rest of a reader's time is in coachNext).
  await hold(1);
  if (TIMING) {
    reading += 1;
    readingAll += 1;
  }
  const l1 = await ladder();
  check('L1: the hint ladder waits while the coach mark is up', Math.abs(l1 - l0) < 0.02, `${l0.toFixed(2)} → ${l1.toFixed(2)}`);
  await page.keyboard.press('KeyR');
  check('L1: and the board takes no key under it', (await coach()) !== null);
  await coachNext('Enter');
  check('L1: Got it (Enter) puts it away', (await coach()) === null);
  await hold(0.6);
  check('L1: the hint ladder runs again after it', (await ladder()) > l1 + 0.3);
  if (TIMING) reading += 0.6;
  await puzzleTime(PLAYER.relink, 0);
  check('L1: the board can be solved', await page.evaluate(() => window.__kethra.solve('wiring')));
  await until('the lights returning', (v) => v.beat === 'lights' || v.beat === 'doorA', 10);
  lap('L1 Relink');

  // S5: every light comes back at once, and the view turns to the doorway.
  await cardShown('LEVEL 1 · COMPLETE', 12);
  s = await atBeat('doorA', 20);
  lap('L1 the lights return');
  await musicIs('the ship after a puzzle', 'ship');
  const lit = await page.evaluate(() => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    return { stage: scene.power.stage, lamps: scene.power.lamps };
  });
  check('L1: the whole ship is on full power', lit.stage === 'full' && lit.lamps === 1, JSON.stringify(lit));
  check('L1 ends facing Electrical’s doorway', Math.abs(wrap(s.yaw + Math.PI / 2)) < 0.2, `yaw ${s.yaw.toFixed(2)}`);
  check('L1: Engineering went up (the theme layer, §8)', (await page.evaluate(() => window.__DEBUG__.gameState.data.attributes.engineering)) === 2);

  // ------------------------------------------------------------------ LEVEL 2 · FLIGHT
  const port = portal('turretPort');
  const fore = portal('turretFore');
  const side = (p) => (p.box.side === 'high' ? 1 : -1);
  check('L2: the arrow is at a Flight Bay door', s.target !== null && Math.hypot(s.target[0] - port.centre, s.target[2] - port.at) < 1.5, JSON.stringify(s.target));
  await cardShown('LEVEL 2 · FLIGHT');
  await read();
  await tag('walk to the flight bay');
  let walked = Date.now();
  if (!TIMING) {
    // With the power back a door off the way opens as the player comes up to it, and changes nothing else.
    const life = portal('lifeSupport');
    await goTo(life.at + 1.7, life.centre);
    await aim(life.at, 1.4, life.centre);
    await page.waitForTimeout(800);
    const slide = await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().ship.autos.openness('lifeSupport'));
    check('L2: with the power back a door that opens by itself is open for the player, and the beat is the same', slide === 1 && (await state()).beat === 'doorA', `open ${slide}`);
  }
  const atPort = portalApproach(port, side(port), 1.6);
  await goTo(atPort.x, atPort.z);
  if (TIMING) walks.push(['L2 the power board to the Flight Bay door', (Date.now() - walked) / 1000]);
  await aim(port.centre, 1.4, port.at);
  await press('KeyE');
  s = await atBeat('bypassA', 5);
  const boxA = boxPoint(port);
  check('L2: the arrow moves to the box beside the door', s.target !== null && Math.abs(s.target[0] - boxA.x) < 0.4, JSON.stringify(s.target));
  check('L2: both Flight Bay doors stay shut', (await page.evaluate(() => {
    const d = window.__DEBUG__.engine.getCurrentScene().ship.doors;
    return d.turretPort.door.openness + d.turretFore.door.openness;
  })) === 0);
  lap('L2 the Flight Bay is locked');
  await read();

  // S7: Bypass, door A's version.
  await goTo(boxA.x + boxA.nx * 1.7, boxA.z + boxA.nz * 1.7, 0.3);
  await aim(boxA.x, BOX.y, boxA.z);
  await press('KeyE');
  await until('the bypass panel', (v) => v.panel, 5);
  // The playtest brief, A: ORION's line before a puzzle follows how the one before it went.
  const said = await page.evaluate(() => {
    const r = window.__DEBUG__.gameState.data.performance.relink;
    return { caption: document.querySelector('#cinematic-caption')?.textContent ?? '', went: r.hintsUsed.length > 0 ? 'hints' : r.mistakes > 0 ? 'mistakes' : 'clean' };
  });
  const LINE = { clean: 'This lock should be a breeze.', mistakes: 'Take this lock slowly.', hints: 'Read the labels on this one.' };
  check('L2: ORION’s line at the box follows how the power board went', said.caption.endsWith(LINE[said.went]), JSON.stringify(said));
  let laid = await laidOver();
  check('L2: the controls panel covers none of the box’s wiring diagram', !laid.diagram, JSON.stringify(laid));
  check('L2: ORION’s line lies clear of the controls panel, its tab and the sound button', !laid.caption, JSON.stringify(laid));
  // Its coach marks: three as it opens.
  const boxState = () => page.evaluate(() => {
    const p = window.__DEBUG__.flow.director.bypass.A;
    return { phase: p.game?.phase ?? -1, selected: p.game?.selected ?? null, live: p.game?.onLiveWire ?? false, how: document.querySelector('.bypass-how')?.textContent ?? '' };
  });
  c = await coachUp('1 / 5');
  check('L2: coach mark 1 / 5 points at the feed: YOUR POWER', c.title === 'Your power' && /Drag this copper end/.test(c.body), JSON.stringify(c));
  const n0 = (await boxState()).phase;
  await inPuzzle(0.8);
  check('L2: the needle waits while a coach mark is up', (await boxState()).phase === n0);
  await coachNext('Enter');
  c = await coach();
  check('L2: 2 / 5 points at the door’s parts', c?.count === '2 / 5' && c.title === 'The door’s parts', JSON.stringify(c));
  await coachNext('Space');
  c = await coach();
  check('L2: 3 / 5 points at the red tag (Space is Next too)', c?.count === '3 / 5' && c.title === 'Why it’s locked' && c.button === 'Got it', JSON.stringify(c));
  await coachNext('Enter');
  check('L2: step 2’s marks wait for step 2', (await coach()) === null);
  check('L2: the instruction line shows step 1', (await boxState()).how === 'Step 1: connect the feed to the lock’s wire');
  await inPuzzle(0.4);
  check('L2: the needle runs again', (await boxState()).phase !== n0);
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
  check('L2: dragging the feed lights every wire end, the one under it brightest', dragging.lit && dragging.hot.filter(Boolean).length === 1 && dragging.hot[0], JSON.stringify(dragging));
  await page.mouse.up();
  await inPuzzle(0.2);
  let box = await boxState();
  check('L2: dropped on the lock’s wire, the feed connects to it', box.selected === 0 && box.live, JSON.stringify(box));
  check('L2: the instruction line shows step 2', box.how === 'Step 2: pulse when the needle is green');
  c = await coachUp('4 / 5');
  check('L2: step 2 begins with 4 / 5 at the gauge: TIMING', c.title === 'Timing' && /Space when the needle is in the green/.test(c.body), JSON.stringify(c));
  await coachNext('Enter');
  c = await coach();
  check('L2: 5 / 5 at the bolt’s lights, then Got it', c?.count === '5 / 5' && c.title === 'The bolt' && c.button === 'Got it', JSON.stringify(c));
  await coachNext('Enter');
  check('L2: the marks are done', (await coach()) === null);
  check('L2: they are remembered in the save', await page.evaluate(() => ['coach_relink', 'coach_bypass_a1', 'coach_bypass_a2'].every((f) => window.__DEBUG__.gameState.hasFlag(f))));
  await puzzleTime(PLAYER.bypassA, 0.5);
  check('L2: the lock can be opened', await page.evaluate(() => window.__kethra.solve('bypass')));
  await tag('flight bay doors opening');
  s = await atBeat('flightSeat', 10);
  lap('L2 Bypass, the Flight Bay');
  check('L2: Perception went up (§8)', (await page.evaluate(() => window.__DEBUG__.gameState.data.attributes.perception)) === 2);

  // S8: one lock opens both doors (the brief's §2), and ORION says so.
  await page.waitForFunction(() => {
    const d = window.__DEBUG__.engine.getCurrentScene().ship.doors;
    return d.turretPort.door.isOpen && d.turretFore.door.isOpen;
  }, undefined, { timeout: 8000 * SLOW });
  check('L2: hotwiring one Flight Bay door opens both', true);
  const both = await page.waitForFunction(() => (document.querySelector('#cinematic-caption')?.textContent ?? '').endsWith('Flight bay locks share a circuit. Both open.'), undefined, { timeout: 8000 * SLOW }).then(() => true, () => false);
  check('L2: ORION: "Flight bay locks share a circuit. Both open."', both);
  if (!TIMING) {
    // The Bridge before Kethra is reached: its door answers, and the level does not skip ahead.
    const bridge = portal('bridge');
    const atBridge = portalApproach(bridge, side(bridge), 1.6);
    await goTo(atBridge.x, atBridge.z);
    await aim(bridge.centre, 1.4, bridge.at);
    await page.waitForTimeout(250);
    await press('KeyE');
    await page.waitForTimeout(400);
    const line = await page.evaluate(() => document.querySelector('#cinematic-caption')?.textContent ?? '');
    check('L2: the Bridge door cannot be bypassed yet, and ORION says why', (await state()).beat === 'flightSeat' && line.endsWith('Helm stays locked for now. It is not safe to leave.'), `"${line}"`);
  }
  lap('L2 the doors open');
  await read();

  // S9: into the bay and the seat.
  await tag('flight bay walk');
  await goTo(SEATS.turret.stand.x, SEATS.turret.stand.z, 0.5);
  await aim(SEATS.turret.x, 1.0, SEATS.turret.z);
  await tag('sit glide');
  await press('KeyE');
  await atBeat('approach', 10);
  await until('the flight', (v) => v.flow === 'flight' && v.kind === 'ApproachScene' && !v.busy, 60);
  await tag('Approach');
  lap('L2 the flight seat');
  await musicIs('the flight', 'asteroids');

  // S10: the flight to Kethra. Its rules are tools/test-approach.mjs's.
  check('L2: what to do is on screen before the first rock: dodge them, and reach the planet Kethra', await page.evaluate(() => /dodge the rocks[^]*planet Kethra/i.test(document.querySelector('.approach-brief.visible')?.textContent ?? '')));
  check('L2: the guidance switch is on screen', await page.locator('.approach-guide').isVisible());
  check('L2: so is what is left to Kethra', await page.evaluate(() => /Kethra/.test(document.querySelector('.approach-top')?.textContent ?? '') && document.querySelector('.approach-track') !== null));
  if (TIMING) {
    // Nobody steers here, and a ship nobody steers is lost some 20 s out: its hull is kept whole, so what is
    // timed (and measured) is a flight all the way.
    await page.evaluate(() => {
      const { sim } = window.__DEBUG__.engine.getCurrentScene();
      window.__whole = setInterval(() => (sim.hull = sim.cfg.HITS), 200);
    });
    await hold(PLAYER.approach);
    await page.evaluate(() => clearInterval(window.__whole));
  } else await hold(3);
  check('L2: Kethra can be reached', await page.evaluate(() => window.__kethra.solve('approach')));
  await until('the ship again', (v) => v.flow === 'ship' && v.kind === 'ShipInteriorScene' && !v.busy, 60);
  await tag('stand up');
  await cardShown('LEVEL 2 · COMPLETE', 12);
  s = await atBeat('doorB', 20);
  await tag(null);
  lap('L2 the flight to Kethra');

  // ------------------------------------------------------------------ LEVEL 3 · BRIDGE
  const bridge = portal('bridge');
  check('L3: the arrow is at the Bridge door', s.target !== null && Math.hypot(s.target[0] - bridge.centre, s.target[2] - bridge.at) < 1.5, JSON.stringify(s.target));
  await cardShown('LEVEL 3 · BRIDGE');
  await read();
  walked = Date.now();
  const atBridge = portalApproach(bridge, side(bridge), 1.6);
  await goTo(atBridge.x, atBridge.z);
  if (TIMING) walks.push(['L3 the Flight Bay to the Bridge door', (Date.now() - walked) / 1000]);
  check('L3: back from the flight the ship is drawn again', await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName('zone-foreCorridor').visible));
  await aim(bridge.centre, 1.4, bridge.at);
  await press('KeyE');
  s = await atBeat('bypassB', 5);
  const boxB = boxPoint(bridge);
  check('L3: the arrow moves to the burned box beside the door', s.target !== null && Math.abs(s.target[0] - boxB.x) < 0.4, JSON.stringify(s.target));
  lap('L3 the Bridge is locked');
  await read();

  // S12: Bypass, the burned version.
  await goTo(boxB.x + boxB.nx * 1.7, boxB.z + boxB.nz * 1.7, 0.3);
  await aim(boxB.x, BOX.y, boxB.z);
  await press('KeyE');
  await until('the bypass panel', (v) => v.panel, 5);
  laid = await laidOver();
  check('L3: the controls panel covers none of the burned box’s wiring diagram', !laid.diagram, JSON.stringify(laid));
  check('L3: ORION’s line lies clear of the controls panel, its tab and the sound button', !laid.caption, JSON.stringify(laid));
  c = await coachUp('1 / 1');
  check('L3: the burned box shows one new coach mark: SCORCHED LABELS', c.title === 'Scorched labels', JSON.stringify(c));
  if (TIMING) {
    await hold(PLAYER.coach);
    reading += PLAYER.coach;
    readingAll += PLAYER.coach;
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('L3: Esc skips it, and leaves the box open', (await coach()) === null && (await state()).panel);
  if (!TIMING) {
    await page.locator('.bypass-panel .coach-replay').click();
    c = await coachUp('1 / 6');
    check('L3: ? replays the first box’s marks too, then this one’s (6 in all)', c.title === 'Your power', JSON.stringify(c));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check('L3: and Esc skips the replay', (await coach()) === null && (await state()).panel);
  }
  await puzzleTime(PLAYER.bypassB, 0.5);
  check('L3: the lock can be opened', await page.evaluate(() => window.__kethra.solve('bypass')));
  await tag('bridge door opening');
  await atBeat('pilot', 10);
  lap('L3 Bypass, the Bridge');

  // S13, S14: the Bridge and the helm.
  await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene().ship.doors.bridge.door.isOpen, undefined, { timeout: 8000 * SLOW });
  lap('L3 the Bridge door opens');
  await tag('bridge');
  await read();
  walked = Date.now();
  await goTo(SEATS.helm.stand.x, SEATS.helm.stand.z, 0.5);
  if (TIMING) walks.push(['L3 the Bridge door to the helm', (Date.now() - walked) / 1000]);
  await aim(SEATS.helm.x, 1.0, SEATS.helm.z);
  await tag('log and helm');
  await press('KeyE');
  lap('L3 the pilot’s seat');
  const seated = await musicIs('the pilot’s seat', 'finale');
  if (MUSIC) check('music: the finale comes in under full volume', seated.level < 0.75, `${seated.level.toFixed(2)}`);
  // Level 3 closes once the player is in the seat, a glide after the key.
  await page.waitForFunction(() => window.__cards.length >= 6, undefined, { timeout: 6000 * SLOW, polling: 100 }).catch(() => {});
  const cards = await page.evaluate(() => window.__cards.join(', '));
  check('the three levels’ cards came in order, each level opened and closed', cards === 'start 1, complete 1, start 2, complete 2, start 3, complete 3', cards);

  // S15: the pull-out, and S16: the end card.
  await until('the last shot', (v) => v.kind === 'WakeOutroScene', 30);
  check('L3: the view leaves the ship for the outside', true);
  await page.waitForSelector('.end-card', { timeout: 30000 });
  lap('L3 the pull-out');
  // The card arrives in turn: the dark, the name, the line, the buttons.
  await page.waitForFunction(() => document.querySelector('.end-wordmark')?.getAttribute('aria-label') === 'KETHRA', undefined, { timeout: 10000 }).catch(() => {});
  check('end: the end card names the game', (await page.locator('.end-wordmark').getAttribute('aria-label')) === 'KETHRA');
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
  check('end: the end screen names the ending the run earned and its number of 3', ended.name === want[0] && ended.unlocked === `Ending #${want[1]} of 3 unlocked`, JSON.stringify(ended));
  check('end: it offers Play again', await page.getByRole('button', { name: 'Play again' }).isVisible());
  check('end: the save is gone (Continue will not reopen a finished game)', await page.evaluate(() => localStorage.getItem('kethra_save_v3_ship') === null));
  await page.getByRole('button', { name: 'Credits' }).click();
  check('end: Credits shows the CC BY attribution', await page.getByText('CC BY 4.0').isVisible());
  await page.keyboard.press('Escape');
  await collect();
  await page.getByRole('button', { name: 'Back to title' }).click();
  await page.waitForSelector('.title-btn', { timeout: 60000 });
  lap('the end card');
  check('end → S0: back on the title', true);
  if (loop === 0) await levelSelect(true);

  const total = (Date.now() - started) / 1000;
  console.log('\n  beat                               seconds');
  for (const [name, seconds] of times) console.log(`  ${name.padEnd(34)} ${seconds.toFixed(1).padStart(6)}`);
  console.log(`  ${'total after the title'.padEnd(34)} ${total.toFixed(1).padStart(6)}  (${Math.floor(total / 60)}:${String(Math.round(total % 60)).padStart(2, '0')})`);
  if (TIMING) {
    const onTop = total + readingAll;
    console.log(`  ${'(with the tips read on top)'.padEnd(34)} ${onTop.toFixed(1).padStart(6)}  (${Math.floor(onTop / 60)}:${String(Math.round(onTop % 60)).padStart(2, '0')})`);
    check('the run lands between 3:30 and 4:30 (the brief’s §1)', total >= 210 && total <= 270, `${total.toFixed(0)} s`);
    console.log('\n  walk between objectives              seconds');
    for (const [name, seconds] of walks) {
      console.log(`  ${name.padEnd(40)} ${seconds.toFixed(1).padStart(6)}`);
      check(`${name}: at most 15 s on foot (the brief’s §1)`, seconds <= 15, `${seconds.toFixed(1)} s`);
    }
  }
  if (PERF) await page.evaluate(() => window.__perf.loopDone());
}

try {
  for (let loop = 0; loop < LOOPS; loop++) {
    times.length = 0;
    walks.length = 0;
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
