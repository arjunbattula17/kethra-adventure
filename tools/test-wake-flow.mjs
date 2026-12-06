// The whole game, end to end, as a player meets it (DECISIONS D-44): the title, New game's black
// hole, the cinematic, waking on the deck, and every beat aboard to the end card and back to the
// title. Real key presses walk the route, turn the view and press E; only the three puzzles'
// insides are finished through their debug solvers (window.__kethra.solve), since their rules have
// unit tests of their own (tools/test-relink.mjs, test-bypass.mjs, test-clearance.mjs).
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-wake-flow.mjs [baseUrl] [--timing] [--tier low|medium|high] [--headed]
//
// It fails on: a beat out of order, an objective that does not match the brief's list, an arrow
// that is not on the objective, a file the game asked for and did not get, and any console error
// or warning from the first frame to the last.
//
// --timing plays as a median first-time player would (no cinematic skipped, a few seconds' reading
// at each new objective, each puzzle held open for as long as §5 of the brief expects it to take)
// and prints the time per beat; the run after the title must land between 3:00 and 4:30.
//
// Measuring (tools/perf-suite.mjs, `npm run perf`, passes these):
//   --perf=<file.json>   record every frame with tools/lib/perf-probe.mjs and write it out
//   --cpu=<n>            Chrome's processor throttle, from before the page loads
//   --size=<w>x<h>       window size (device pixel ratio 1)
//   --novsync            frames as fast as they can be drawn (their real cost)
//   --gpu=<angle>        d3d11 (default with --perf), swiftshader, or default
//   --loops=<n>          play the whole game n times in one page (memory across playthroughs)
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { installProbe } from './lib/perf-probe.mjs';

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

/** What a first-time player spends inside each puzzle, from §5 (seconds), and reading a new objective. */
const PLAYER = { read: 3.5, relink: 42, bypassA: 25, clearance: 40, bypassB: 30 };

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
if (PERF) await page.addInitScript(installProbe);
if (CPU > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: CPU });
/** Names the moment for the probe (no-op when not measuring). */
const tag = (name) => (PERF ? page.evaluate((n) => (n ? window.__perf?.tag(n) : window.__perf?.untag()), name).catch(() => {}) : Promise.resolve());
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

/** Turns with the arrow keys until the view faces (x, z). */
async function face(x, z, tolerance = 0.07) {
  for (let i = 0; i < 80; i++) {
    const s = await state();
    const want = Math.atan2(-(x - s.x), -(z - s.z));
    const off = wrap(want - s.yaw);
    if (Math.abs(off) < tolerance) return;
    const key = off > 0 ? 'ArrowLeft' : 'ArrowRight';
    await page.keyboard.down(key);
    // The keys turn at 2.2 rad/s: hold for about the time the turn needs, then look again.
    await page.waitForTimeout(Math.max(25, Math.min(600, (Math.abs(off) / 2.2) * 1000 * 0.85)));
    await page.keyboard.up(key);
    await page.waitForTimeout(40);
  }
  throw new Error(`could not turn to face ${x}, ${z}`);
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
const loopMemory = [];
// "Back to title" reloads the page, and the probe with it: each page's recording is collected first.
const dumps = [];
const collect = async () => {
  if (PERF) dumps.push(await page.evaluate(() => window.__perf.dump()));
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
  if (!TIMING) {
    await page.waitForSelector('.hold-skip', { timeout: 30000 });
    await page.keyboard.down('Space');
    await until('the ship after a held skip', (s) => s.kind === 'ShipInteriorScene', 120);
    await page.keyboard.up('Space');
  } else await until('the ship', (s) => s.kind === 'ShipInteriorScene', 180);
  lap('S1 the ship in unknown space');
  check('S1 → S2: the cinematic hands over to the Wren, at the wake', (await state()).beat === 'wake' || (await state()).beat === 'console');

  // S2: waking on the floor, and S3: the walk to the console.
  let s = await atBeat('console', 30);
  lap('S2 waking on the floor');
  check('S2 ends standing, facing the console', Math.abs(wrap(s.yaw)) < 0.3 && Math.abs(s.z - 0.6) < 0.2, `yaw ${s.yaw.toFixed(2)}, z ${s.z.toFixed(2)}`);
  check('S3: the arrow is over the navigation console', s.target !== null && s.target[2] < -4.5);
  const only = await page.evaluate(() => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    return { doors: scene.aft.doors.A.door.openness + scene.aft.doors.B.door.openness, rooms: scene.rooms.gunner.group.visible || scene.rooms.pilot.group.visible };
  });
  check('S3: both doors shut and neither room drawn', only.doors === 0 && !only.rooms);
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
  if (TIMING) await hold(PLAYER.relink);
  else await hold(1.2);
  check('S4: the board can be solved', await page.evaluate(() => window.__kethra.solve('wiring')));
  await until('the lights returning', (v) => v.beat === 'lights' || v.beat === 'doorA', 10);
  lap('S4 Relink');

  // S5: the lights come back and the view turns to the doors.
  s = await atBeat('doorA', 20);
  lap('S5 the lights return');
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
  if (TIMING) await hold(PLAYER.bypassA);
  else await hold(0.8);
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

  // S10: Clearance.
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
  if (TIMING) await hold(PLAYER.bypassB);
  else await hold(0.8);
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

  // S15: the pull-out, and S16: the end card.
  await until('the last shot', (v) => v.kind === 'WakeOutroScene', 30);
  check('S15: the view leaves the ship for the outside', true);
  await page.waitForSelector('.end-card', { timeout: 30000 });
  lap('S15 the pull-out');
  // The card arrives in turn: the dark, the name, the line, the buttons.
  await page.waitForFunction(() => document.querySelector('.end-wordmark')?.getAttribute('aria-label') === 'KETHRA', undefined, { timeout: 10000 }).catch(() => {});
  check('S16: the end card names the game', (await page.locator('.end-wordmark').getAttribute('aria-label')) === 'KETHRA');
  await page.waitForTimeout(2200);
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
  if (TIMING) check('the run lands between 3:00 and 4:30 (§3)', total >= 180 && total <= 270, `${total.toFixed(0)} s`);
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
const unique = [...new Set(problems)];
check('no console error or warning, and no missing file, through the run', unique.length === 0, unique.slice(0, 6).join(' | '));
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
