// The whole story, end to end, as a player meets it (DECISIONS D-64): the title, New game's black hole, the
// opening, the last quiet night and the strike, waking on the deck, the seven levels, and home, to the end
// card and back to the title. Real key presses walk the route and press E, and the mouse turns the view. The
// way from one objective to the next is found over the player's own colliders as the rooms stand in the build,
// to where the game itself says the objective is used from (the place ORION leads to): so that every one
// of them can be walked to, and E works from there, is what this checks. The puzzles' insides are finished
// through their debug solvers (window.__kethra.solve): their rules have unit tests of their own.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-story-flow.mjs [baseUrl] [--part=<name>] [--timing] [--tier low|medium|high] [--headed]
//
// Without --part it is one run from the title to the end card. The parts are night, turret, bridge, quill,
// carrow, mbeki, run and home: each by itself starts from the checkpoint it follows, so that they can be run
// side by side. Cutscenes are skipped (Space held) unless --timing is given,
// which plays them, and puzzles are then held open as long as a first-time player takes; the time for each
// beat is printed, and the whole must come to between 18 and 27 minutes (the story bible's 20 to 25). It is the
// game's own time, not the wall's: a machine that cannot keep up does not make the story longer.
//
// SLOW=3 waits three times as long for everything, for a machine that draws without a graphics card.
//
// It fails on: a beat out of order, an objective with no words or nowhere to walk to, a prompt that is not
// there, ORION not being about when it should, and any console error or warning or missing file.
//
// CDP=... uses a browser already running. Measuring (tools/perf-suite.mjs, `npm run perf`, passes these):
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
import { player } from './lib/player.mjs';

const args = process.argv.slice(2);
const BASE = args.find((a) => !a.startsWith('--') && a.startsWith('http')) || process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const TIMING = args.includes('--timing');
const tier = args.includes('--tier') ? args[args.indexOf('--tier') + 1] : null;
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const PART = opt('part', null);
const PERF = opt('perf', null);
const CPU = Number(opt('cpu', 1));
const [W, H] = opt('size', '1280x720').split('x').map(Number);
const LOOPS = Number(opt('loops', 1));
const GPU = opt('gpu', PERF ? 'd3d11' : 'default');
const CPUPROFILE = opt('cpuprofile', null);
const TRACE = opt('trace', null);
const TRACE_FROM = opt('tracefrom', null);
// Measured runs wait longer: a cold, throttled machine is what they are there to find.
const SLOW = Math.max(PERF ? 3 : 1, CPU / 2, Number(process.env.SLOW ?? 1));

/** What a first-time player spends inside each puzzle, and reading a new objective (seconds), with --timing. */
const HANDS = { read: 3.5, coffee: 38, relink: 38, bypass: 26, clearance: 55, coolant: 40, craft: 14, check: 5 };

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

const browser = process.env.CDP
  ? await chromium.connectOverCDP(process.env.CDP)
  : await chromium.launch({
      channel: process.env.PW_CHANNEL || (PERF ? 'chrome' : undefined),
      headless: !args.includes('--headed'),
      args: [
        ...(GPU === 'd3d11' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : GPU === 'swiftshader' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-gl=angle', '--enable-unsafe-swiftshader']),
        ...(args.includes('--novsync') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
        ...(PERF ? ['--enable-precise-memory-info', '--js-flags=--expose-gc'] : []),
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required',
      ],
    });
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const page = await context.newPage();
const audioAsked = [];
page.on('request', (r) => {
  if (/\.(ogg|wav|mp3|m4a)(\?|$)/.test(r.url())) audioAsked.push(r.url());
});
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
const cdp = CPU > 1 || CPUPROFILE ? await context.newCDPSession(page) : null;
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
/** What a software renderer says about itself, and not about the game. */
const DRIVER = /GL Driver Message|KHR_parallel_shader_compile/;
page.on('console', (m) => {
  if ((m.type() === 'error' || m.type() === 'warning') && !DRIVER.test(m.text())) problems.push(`${m.type()}: ${m.text()}`);
});
page.on('response', (r) => {
  if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
});
page.on('requestfailed', (r) => {
  if (r.failure()?.errorText !== 'net::ERR_ABORTED') problems.push(`request failed: ${r.url()}`);
});

const { state, until, capture, press, toObjective, use } = player(page, { width: W, height: H, slow: SLOW });
const hold = (seconds) => page.waitForTimeout(seconds * 1000);
/** The game's own time, in seconds: its clock, and the interface's while the game stands still for a puzzle or a menu. No frame counts for more than a tenth, as in the game. */
await page.addInitScript(() => {
  window.__spent = 0;
  let last = null;
  const frame = () => {
    const { motion, engine } = window.__DEBUG__ ?? {};
    if (motion) {
      const [game, ui] = [motion.clocks.game.time, motion.clocks.ui.time];
      if (last) window.__spent += game > last[0] ? game - last[0] : engine.paused ? Math.min(0.1, Math.max(0, ui - last[1])) : 0;
      last = [game, ui];
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
});
const gameTime = () => page.evaluate(() => window.__spent);
/** A player taking `seconds` over something. */
const take = async (seconds) => {
  const until = (await gameTime()) + seconds;
  await page.waitForFunction((t) => window.__spent >= t, until, { timeout: seconds * 1000 * 12 * SLOW, polling: 100 });
};
const read = () => (TIMING ? take(HANDS.read) : Promise.resolve());
const solve = (name) => page.evaluate((n) => window.__kethra.solve(n), name);

// ---------------------------------------------------------------------------------- helpers
const times = [];
let clock = 0;
const lap = async (name) => {
  const now = await gameTime();
  times.push([name, now - clock]);
  clock = now;
};

/** In the player's hands, at `beat`, with something to do. */
async function atBeat(beat, seconds = 60) {
  const s = await until(`beat ${beat}`, (v) => v.beat === beat && v.free && v.enabled && !v.busy, seconds);
  check(`"${beat}": in the player's hands, with an objective`, s.objective.length > 4, `"${s.objective}"`);
  await tag(beat);
  return s;
}

/** A panel is up: its insides are as `name`'s own test has them, so it is finished outright, after `seconds` with --timing. */
async function finish(name, seconds) {
  await until(`the ${name} panel`, (v) => v.panel || name === 'clearance' || name === 'thaw', 12);
  if (TIMING) await take(seconds);
  else await hold(0.5);
  check(`${name} can be finished`, await solve(name));
}

/** Holds Space through a cutscene outside the ship, once it is on; with --timing it is watched. */
async function outside(shot, seconds = 60) {
  await until(`the outside, for ${shot}`, (v) => v.kind === 'OutsideScene', 60);
  const showing = await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().showing);
  check(`outside: ${shot}`, showing === shot, showing);
  await tag(shot);
  if (!TIMING) {
    await page.waitForSelector('.hold-skip', { timeout: 20000 });
    await hold(0.6);
    await page.keyboard.down('Space');
    await hold(1.1);
    await page.keyboard.up('Space');
  }
  await until('the ship again', (v) => v.kind === 'ShipInteriorScene' && !v.busy, seconds);
}

/** Says the `n`th thing there is to say, once there is one. */
async function say(n, what) {
  const s = await until(`something to say (${what})`, (v) => v.talk.length > 0, 40);
  await (TIMING ? take(2.2) : hold(0.3));
  await press(`Digit${Math.min(n, s.talk.length)}`);
  return s.talk;
}

/** The card between two acts, watched for from now on: read back later, whichever moment of the cutscene it came up in. */
const actCard = () => page.waitForSelector('.act-card', { timeout: 120000 * SLOW }).then((h) => h.textContent(), () => null);

/** ORION is about, up, and near enough to follow. In the blackout it has been asleep, and takes a moment to get up. */
async function orion(where) {
  await page.waitForFunction(() => window.__DEBUG__.flow.director.orion.mind.awake === 1, undefined, { timeout: 8000 * SLOW, polling: 100 }).catch(() => {});
  await hold(1.2);
  const l = await page.evaluate(() => {
    const d = window.__DEBUG__.flow.director;
    const p = d.scene.player.rig.position;
    const { gait, mind } = d.orion;
    return { here: d.orion.here, state: mind.state, far: Math.hypot(gait.x - p.x, gait.z - p.z), awake: mind.awake };
  });
  check(`ORION leads, ${where}`, l.here && l.awake > 0.9 && l.far < 13, JSON.stringify(l));
}

// ---------------------------------------------------------------------------------- the story
/** The title, New game, the opening, the last quiet night, the strike, the wake, and power. */
async function night() {
  await page.goto(BASE + (tier ? `?tier=${tier}` : ''), { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.title-screen.revealed .title-btn, .title-btn', { timeout: 60000 * SLOW });
  await hold(1);
  check('the title offers seven levels, none reached yet or as far as was got', (await page.getByRole('button', { name: 'Levels' }).count()) === 1);
  await tag('title');
  await page.getByRole('button', { name: 'New game' }).click();
  clock = await gameTime();
  await until('the opening', (v) => v.kind === 'OutsideScene' && v.flow === 'opening' && !v.busy, 90);
  await tag('cruise');
  if (!TIMING) {
    await page.waitForSelector('.hold-skip', { timeout: 20000 * SLOW });
    await page.keyboard.down('Space');
    await hold(1.2);
    await page.keyboard.up('Space');
  }
  await until('the Commons', (v) => v.beat === 'coffee' && v.free && !v.busy, 120);
  await lap('opening');

  // The two prompts that teach moving, at the first moment there is anything to move.
  const gate = () => page.evaluate(() => document.querySelector('.gate .gate-title')?.textContent ?? null);
  /** What the prompt says, given a moment to change to `words`. */
  const prompted = async (words) => {
    await page.waitForFunction((words) => document.querySelector('.gate .gate-title')?.textContent === words, words, { timeout: 1500 * SLOW, polling: 50 }).catch(() => {});
    return gate();
  };
  check('the first prompt: "Click to look around"', (await gate()) === 'Click to look around', String(await gate()));
  await capture();
  const second = await prompted('Now move the mouse to look around');
  check('then the mouse', second === 'Now move the mouse to look around', String(second));
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => document.dispatchEvent(new MouseEvent('mousemove', { movementX: 90, movementY: 0, bubbles: true })));
    await hold(0.06);
  }
  const third = await prompted('Use W A S D to move');
  check('then W A S D', third === 'Use W A S D to move', String(third));
  for (const key of ['KeyS', 'KeyA', 'KeyW']) {
    if (!(await page.evaluate(() => window.__DEBUG__.flow.director.teaching))) break;
    await page.keyboard.down(key);
    await hold(0.9);
    await page.keyboard.up(key);
    await hold(0.3);
  }
  check('the tutorial is over once they have looked round and walked', (await page.evaluate(() => window.__DEBUG__.flow.director.teaching)) === false);
  await atBeat('coffee');
  check('the crew is there', await page.evaluate(() => ['mbeki', 'quill', 'carrow'].every((id) => window.__DEBUG__.flow.director.cast.isHere(id))));
  if (TIMING) await take(HANDS.coffee);
  await toObjective();
  await use(/coffee|mug/i);
  await lap('coffee');
  await until('the strike', (v) => v.beat === 'strike', 8);
  await tag('strike');
  // While anybody is still talking nobody is told what to do; and by the end of it every way out but one is shut.
  check('no objective while the lines last', (await state()).objective === '', (await state()).objective);
  await until('the lines over, and the doors down', (v) => v.beat === 'dark', 60);
  await atBeat('dark');
  await lap('the strike, and the doors');
  // After ORION: to one sealed bulkhead and then to the other, until their legs go.
  const first = (await state()).stand;
  let next = null;
  for (const end = Date.now() + 90000 * SLOW; Date.now() < end; ) {
    const s = await state();
    if (s.beat !== 'dark' || !s.free) break;
    if (s.stand && Math.hypot(s.stand[0] - first[0], s.stand[1] - first[1]) > 3) next = s.stand;
    await toObjective().catch((e) => {
      // The deck coming up takes the last of the walk out of their hands.
      if (!/out of their hands|timed out|could not/.test(e.message)) throw e;
    });
    await hold(0.4);
  }
  check('ORION led to one sealed bulkhead, and then to another', next !== null, `${first?.map((v) => v.toFixed(1))}, then ${next?.map((v) => v.toFixed(1))}`);
  await until('passing out', (v) => v.beat !== 'dark' || !v.free, 20);
  await lap('two sealed bulkheads');
  await outside('adrift', 60);
  await until('waking', (v) => v.beat === 'wake' || v.beat === 'console', 20);
  if (!TIMING) {
    await page.waitForSelector('.hold-skip', { timeout: 20000 }).catch(() => {});
    await page.keyboard.down('Space');
    await hold(1.2);
    await page.keyboard.up('Space');
  }
  await atBeat('console', 40);
  await lap('passing out, adrift, and the wake');
  await orion('in the blackout');
  await read();
  await toObjective();
  await use(/power|board|console/i);
  await finish('relink', HANDS.relink);
  await atBeat('doorA', 40);
  await lap('level 1');
}

/** Level 2: the Turret Bay's lock, the debris, and what comes last. */
async function turret() {
  await atBeat('doorA', 40);
  await orion('with the power back');
  await read();
  await toObjective();
  await use(/door/i);
  await atBeat('bypassA');
  await toObjective();
  await use(/box|lock|bypass/i);
  await finish('bypass', HANDS.bypass);
  await atBeat('turretSeat');
  await read();
  await toObjective();
  await use(/seat|sit|gunner/i);
  await until('the laser', (v) => v.beat === 'clearance' && !v.free, 20);
  await tag('clearance');
  if (TIMING) await take(HANDS.clearance);
  else await hold(1);
  check('clearance can be finished', await solve('clearance'));
  await atBeat('doorB', 40);
  check('a slab of the Meridian is worth keeping', await page.evaluate(() => window.__DEBUG__.gameState.hasItem('plating')));
  await lap('level 2');
}

/** Level 3: the Bridge's lock, the 02:14 log; the pods, and the graveyard. */
async function bridge() {
  await atBeat('doorB', 40);
  await toObjective();
  await use(/door/i);
  await atBeat('bypassB');
  await toObjective();
  await use(/box|lock|bypass/i);
  await finish('bypass', HANDS.bypass);
  await atBeat('helmLog');
  await toObjective();
  await use(/log/i);
  await atBeat('pods', 60);
  check('the 02:14 log is kept', await page.evaluate(() => window.__DEBUG__.gameState.hasFlag('log_0214')));
  await lap('level 3');
  // Walking up to them is enough: MEND takes the last of it out of their hands.
  await toObjective().catch((e) => {
    if (!/out of their hands|timed out|could not/.test(e.message)) throw e;
  });
  await until('MEND', (v) => !v.free, 20);
  const act = actCard();
  await outside('graveyard', 60);
  check('the end of Act 1: ACT II · WAKE THE CREW', /ACT II.*WAKE THE CREW/i.test((await act) ?? ''));
  await atBeat('loop', 40);
  await lap('the pods, and the graveyard');
}

/** Level 4: the coolant loop, the thaw, and Quill. */
async function quill() {
  await atBeat('loop', 40);
  await read();
  await toObjective();
  await use(/coolant|loop|manifold|pipe/i);
  await finish('coolant', HANDS.coolant);
  await atBeat('thaw');
  await toObjective();
  await use(/thaw|quill/i);
  await page.waitForSelector('.thaw-card.visible', { timeout: 8000 * SLOW });
  if (TIMING) await take(33);
  else await hold(1);
  check('thaw can be finished', await solve('thaw'));
  const choice = await say(1, 'to Quill');
  check('Quill can be told the truth, or something softer', choice.length === 2, choice.join(' | '));
  await atBeat('suit', 60);
  await lap('level 4');
}

/** Level 5: the suit, the crossing, the Meridian, and back; Carrow. */
async function carrow() {
  await atBeat('suit', 40);
  await read();
  await toObjective();
  await use(/suit/i);
  for (const [shot, beat] of [['crossing', 'wreck'], ['return', 'cell']]) {
    await until(`the ${shot}`, (v) => v.kind === 'OutsideScene' && !v.busy, 90);
    await tag(shot);
    if (shot === 'crossing') await say(1, 'to TICK');
    await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene().crossing.going, undefined, { timeout: 25000 * SLOW });
    await page.keyboard.down('KeyD');
    await hold(1.2);
    await page.keyboard.up('KeyD');
    const moved = await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().crossing.sim.r);
    check(`${shot}: D swings to the right of the tether`, moved > 0.6, `${moved.toFixed(1)} m`);
    if (TIMING) await hold(shot === 'crossing' ? 42 : 20);
    await solve('eva');
    if (beat !== 'wreck') break;
    await atBeat('wreck', 40);
    await toObjective();
    await use(/last log|play/i);
    await until('the last log heard', (v) => /cell/i.test(v.objective), 30);
    await toObjective();
    await use(/cell/i);
    await until('back to the hatch', (v) => /hatch/i.test(v.objective), 10);
    await toObjective();
    await use(/hatch|out|back/i);
  }
  await atBeat('cell', 40);
  await toObjective();
  await use(/cell|carrow/i);
  await atBeat('dock', 60);
  await lap('level 5');
}

/** Level 6: the Anchorage, Brask and Teo; Mbeki. */
async function mbeki() {
  await atBeat('dock', 40);
  await read();
  await toObjective();
  await use(/take us in|thrusters/i);
  await outside('dock', 60);
  await atBeat('anchorage', 40);
  await toObjective();
  await use(/talk.*brask/i);
  const asked = await say(3, 'to Brask');
  check('Brask can be seen through, asked, or paid', asked.length === 3, asked.join(' | '));
  await say(1, 'to Teo');
  await say(1, 'to Teo, at the map');
  await until('the deal closed', (v) => v.free && /airlock|wren|ship/i.test(v.objective), 60);
  check('the whole core was paid', await page.evaluate(() => window.__DEBUG__.gameState.data.story.paid) === 'whole');
  await toObjective();
  await use(/airlock|wren|ship/i);
  await atBeat('stabiliser', 40);
  await toObjective();
  const act = actCard();
  await use(/stabiliser|mbeki/i);
  await atBeat('plan', 60);
  check('the end of Act 2: ACT III · RUN', /ACT III.*RUN/i.test((await act) ?? ''));
  await lap('level 6');
}

/** Level 7: the workbench, the goodbye, the run and the lever. */
async function run() {
  await atBeat('plan', 40);
  await read();
  // Carrow has it out with them as they come up: the last of the walk is hers.
  await toObjective().catch((e) => {
    if (!/out of their hands/.test(e.message)) throw e;
  });
  await until('Carrow to have said it', (v) => v.free && /build/i.test(v.objective), 30);
  await toObjective();
  await use(/bench|build/i);
  await finish('craft', HANDS.craft);
  await until('the kit', (v) => /mbeki/i.test(v.objective) && v.free, 15);
  await toObjective();
  await use(/mbeki|ready/i);
  await atBeat('run', 60);
  await lap('the plan');
  check('the run has its panel', await page.locator('.run-hud.visible').isVisible());
  let mended = 0;
  // Nobody strolls to a hole in the hull.
  const atARun = async () => {
    await page.keyboard.down('ShiftLeft');
    await toObjective().finally(() => page.keyboard.up('ShiftLeft'));
  };
  for (;;) {
    const s = await until('something broken, or the lever', (v) => (v.stand !== null && v.free) || v.beat === 'lever', 60);
    if (s.beat === 'lever') break;
    await atARun();
    await use(/./);
    if (TIMING) await take(HANDS.check);
    else await hold(0.4);
    const done = await solve('check');
    check(`mended: ${s.objective}`, done);
    if (!done) break;
    mended++;
    await until('it to be mended', (v) => v.objective !== s.objective || v.beat === 'lever', 10);
  }
  check('four things broke, one of them in two places', mended === 5, `${mended}`);
  await lap('the run');
  await atARun();
  await use(/drive|lever/i);
  await outside('jump', 60);
}

/** The epilogue, the end card, and the title again. */
async function home() {
  await atBeat('home', 40);
  await toObjective();
  await use(/sit/i);
  await until('the relay', (v) => v.kind === 'OutsideScene', 60);
  await outside('relay', 60);
  await page.waitForSelector('.end-card', { timeout: 40000 * SLOW });
  await lap('home');
  await page.waitForFunction(() => document.querySelector('.end-wordmark')?.getAttribute('aria-label') === 'KESSIC DRIFT', undefined, { timeout: 9000 });
  check('the end card: KESSIC DRIFT, and then Teo', (await page.locator('.end-line').textContent()) === 'Teo is still out there.');
  await page.getByRole('button', { name: 'Credits' }).click({ timeout: 15000 });
  check('credits show the CC BY attribution', await page.getByText('CC BY 4.0').first().isVisible());
  await press('Escape');
  check('the save is gone: Continue will not reopen a finished game', await page.evaluate(() => localStorage.getItem('kethra_save_v3_ship') === null));
  // The page is loaded afresh for the title, and the recording of the whole story with it.
  await collect();
  await page.getByRole('button', { name: 'Back to title' }).click();
  await page.waitForSelector('.title-btn', { timeout: 60000 * SLOW });
  check('and back to the title', true);
}

const PARTS = { night: [night, null], turret: [turret, 'doorA'], bridge: [bridge, 'doorB'], quill: [quill, 'loop'], carrow: [carrow, 'suit'], mbeki: [mbeki, 'dock'], run: [run, 'plan'], home: [home, 'home'] };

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

try {
  for (let loop = 0; loop < LOOPS; loop++) {
    times.length = 0;
    if (PART) {
      const [play, beat] = PARTS[PART];
      if (beat) {
        await page.goto(`${BASE}?beat=${beat}&coach=off${tier ? `&tier=${tier}` : ''}&v=${Date.now()}`, { waitUntil: 'domcontentloaded' });
        await until('the ship', (v) => v.kind === 'ShipInteriorScene' && v.free && !v.busy, 180);
        clock = await gameTime();
      }
      await play();
    } else for (const [play] of Object.values(PARTS)) await play();
    await collect();
    if (PERF) await page.evaluate(() => window.__perf?.loopDone());
  }
  if (PERF) {
    await hold(10);
    loopMemory.push(await page.evaluate(() => {
      window.gc?.();
      return window.__perf?.memory();
    }));
  }
  const total = times.reduce((n, [, seconds]) => n + seconds, 0);
  console.log('\n  part                               seconds');
  for (const [name, seconds] of times) console.log(`  ${name.padEnd(34)} ${seconds.toFixed(1).padStart(6)}`);
  console.log(`  ${'total after the title'.padEnd(34)} ${total.toFixed(1).padStart(6)}  (${Math.floor(total / 60)}:${String(Math.round(total % 60)).padStart(2, '0')})`);
  if (TIMING && !PART) check('the story takes 18 to 27 minutes', total >= 18 * 60 && total <= 27 * 60, `${(total / 60).toFixed(1)} min`);
} catch (err) {
  // What is on top in the middle of the screen says most about a click that never landed.
  const top = await page
    .evaluate(() => {
      const el = document.elementFromPoint(innerWidth / 2, innerHeight * 0.62);
      return el ? `${el.tagName.toLowerCase()}.${el.className}` : 'nothing';
    })
    .catch(() => 'unknown');
  check('the run completed', false, `${err.message.split('\n')[0]} (on top at the middle of the screen: ${top})`);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT }).catch(() => {});
}

if (PERF) {
  await collect().catch(() => {});
  const engine = await page.evaluate(() => window.__DEBUG__?.engine.getPacingState?.()).catch(() => null);
  writeFileSync(PERF, JSON.stringify({ args, failed, problems: [...new Set(problems)], loopMemory, engine, times, dumps }));
  console.log(`perf data written to ${PERF}`);
}
check('with no track listed, no audio file is asked for', audioAsked.length === 0, audioAsked.slice(0, 3).join(' | '));
const unique = [...new Set(problems)];
check('no console error or warning, and no missing file, through the run', unique.length === 0, unique.slice(0, 6).join(' | '));
await context.close();
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
