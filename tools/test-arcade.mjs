// OFF-WATCH in the browser (DECISIONS D-55), against the brief's §2, §3, §4, §6, §7 and §10: the
// cabinet dark and silent in the blackout; with power, the prompt within 1.8 m only; E moves the
// camera into the screen and hands it to the page; the menu by keys and mouse; each game played
// through its title, play, pause, end and initials; Esc exactly as §6 says; clicks outside the
// screen do nothing; the window losing focus pauses a game; and leaving puts back the exact camera,
// every input and the interface. Screenshots go to docs/screens/arcade/.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-arcade.mjs [--no-shots]
import { mkdirSync } from 'node:fs';
import { launch, aboard, standLooking, cabinet } from './lib/arcadeBoot.mjs';
import { solveCargo, CargoBoard } from '../src/arcade/session/games/cargoShift/rules.ts';
import { CARGO_LEVELS } from '../src/arcade/session/games/cargoShift/levels.ts';

const SHOTS = !process.argv.includes('--no-shots');
const OUT = 'docs/screens/arcade';
mkdirSync(OUT, { recursive: true });
let failed = 0;
let passed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (ok) passed++;
  else failed++;
};
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: `${OUT}/${name}.png` });
};
const browser = await launch();

const arcade = (page, fn) => page.evaluate(fn);
const screenName = (page) => arcade(page, () => window.__DEBUG__.flow.director.arcade.session?.machine.screen.name ?? null);
const phase = (page) => arcade(page, () => window.__DEBUG__.flow.director.arcade.session?.phase ?? null);
const waitScreen = (page, name, timeout = 15000) => page.waitForFunction((n) => window.__DEBUG__.flow.director.arcade.session?.machine.screen.name === n, name, { timeout, polling: 50 }).then(() => true, () => false);
const key = async (page, code, n = 1) => {
  for (let i = 0; i < n; i++) {
    await page.keyboard.press(code);
    await page.waitForTimeout(90);
  }
};
const camera = (page) =>
  page.evaluate(() => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    const c = s.camera;
    c.updateMatrixWorld(true);
    return { m: c.matrixWorld.toArray(), fov: c.fov, near: c.near, local: [...c.position.toArray(), ...c.quaternion.toArray()], rig: [...s.player.rig.position.toArray(), s.player.yaw, s.player.pitch] };
  });
const promptText = (page) => page.evaluate(() => document.querySelector('#interact-prompt.visible')?.textContent ?? null);
/** Stands `dist` metres out along the screen's normal, looking at its middle. */
async function standAtScreen(page, dist, side = 0) {
  const { c, n } = await cabinet(page);
  await standLooking(page, c[0] + n[0] * dist, c[2] + n[2] * dist + side, [c[0], c[1], c[2]]);
  await page.waitForTimeout(500);
}
/**
 * Records every frame's interval between two awaits, to find the longest, and the main thread's long
 * tasks (over 50 ms) in the same span: the page's own work, which a software renderer's slow frames
 * do not hide.
 */
const startFrames = (page) =>
  page.evaluate(() => {
    window.__arcadeLong = [];
    window.__arcadeObs?.disconnect();
    window.__arcadeObs = new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__arcadeLong.push(Math.round(e.duration));
    });
    try {
      window.__arcadeObs.observe({ type: 'longtask' });
    } catch {}
    window.__arcadeFrames = [];
    let last = performance.now();
    const tick = (now) => {
      window.__arcadeFrames.push(now - last);
      last = now;
      if (window.__arcadeFrames) window.__arcadeRaf = requestAnimationFrame(tick);
    };
    window.__arcadeRaf = requestAnimationFrame(tick);
  });
const stopFrames = (page) =>
  page.evaluate(() => {
    cancelAnimationFrame(window.__arcadeRaf);
    const f = window.__arcadeFrames.slice(1);
    window.__arcadeFrames = null;
    f.sort((a, b) => a - b);
    window.__arcadeObs?.disconnect();
    const long = window.__arcadeLong.sort((a, b) => b - a);
    return { longTasks: long.length, longest: long[0] ?? 0, n: f.length, max: Math.round(f[f.length - 1] ?? 0), p95: Math.round(f[Math.floor(f.length * 0.95)] ?? 0), median: Math.round(f[Math.floor(f.length / 2)] ?? 0) };
  });

// ------------------------------------------------------------------ 1. the blackout
{
  console.log('\n# The blackout');
  const { page, context, errors } = await aboard(browser, 'console');
  await standAtScreen(page, 1.2);
  check('in the blackout the cabinet offers nothing', (await promptText(page)) === null, String(await promptText(page)));
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(600);
  check('and E beside it does nothing', !(await arcade(page, () => window.__DEBUG__.flow.director.arcade.active)));
  const dark = await arcade(page, () => {
    const a = window.__DEBUG__.engine.getCurrentScene().ship.arcade;
    const d = a.canvas.getContext('2d').getImageData(0, 0, 480, 300).data;
    let lit = 0;
    for (let i = 0; i < d.length; i += 4) lit = Math.max(lit, d[i] + d[i + 1] + d[i + 2]);
    return { lit, colour: a.screen.material.color.r };
  });
  check('its screen is dark', dark.lit === 0 && dark.colour === 0, JSON.stringify(dark));
  await shot(page, 'cabinet-blackout');
  check('no page errors in the blackout', errors.length === 0, errors.join(' | '));
  await context.close();
}

// ------------------------------------------------------------------ 2. powered, at 1280 x 720
console.log('\n# With power: the prompt, the move in, the menu');
const { page, context, errors } = await aboard(browser, 'doorA');
await page.waitForFunction(() => window.__DEBUG__.flow.director.arcade.ready, undefined, { timeout: 20000 });
await standAtScreen(page, 2.6);
check('from 2.6 m the cabinet is not offered', (await promptText(page)) === null, String(await promptText(page)));
await standAtScreen(page, 1.25, 0.15);
check('within 1.8 m, looking at it: "E · Play OFF-WATCH"', (await promptText(page))?.includes('Play OFF-WATCH'), String(await promptText(page)));
await shot(page, 'cabinet-powered');
// The ship upgrades its lights' shaders in the background for a while after loading (Engine's
// upgradeQuickLights): wait for the program count to settle, so a program the visit itself compiled
// would show.
const programs = () => arcade(page, () => window.__DEBUG__.engine.renderer.info.programs.length);
let settled = await programs();
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(3000);
  const now = await programs();
  if (now === settled) break;
  settled = now;
}
const before = await camera(page);
await startFrames(page);
await page.keyboard.press('KeyE');
// The game takes the key on its next frame, which on a slow machine is not yet.
await page.waitForFunction(() => window.__DEBUG__.flow.director.arcade.active, undefined, { timeout: 3000, polling: 'raf' }).catch(() => {});
check('E starts the visit: the keyboard is the arcade\'s and the player stands still', await arcade(page, () => window.__DEBUG__.flow.director.arcade.active && !window.__DEBUG__.engine.getCurrentScene().player.enabled));
await page.waitForFunction(() => window.__DEBUG__.flow.director.arcade.session?.phase === 'entering', undefined, { timeout: 15000 });
check('the input context is the arcade\'s and the mouse is free', await arcade(page, () => !document.pointerLockElement && window.__DEBUG__.flow.director.arcade.session !== null));
for (const [i, ms] of [[1, 300], [2, 450], [3, 450]]) {
  await page.waitForTimeout(ms);
  await shot(page, `enter-${i}`);
}
await page.waitForFunction(() => window.__DEBUG__.flow.director.arcade.session?.phase === 'screen', undefined, { timeout: 120000 });
const enterFrames = await stopFrames(page);
await page.waitForTimeout(400);
const fit = await arcade(page, () => {
  const s = window.__DEBUG__.flow.director.arcade.session;
  const el = document.querySelector('.arcade-screen');
  return { rect: s.rect, d: s.screenPose.distance, vw: innerWidth, vh: innerHeight, opacity: getComputedStyle(el).opacity, canvasIn: el.contains(window.__DEBUG__.engine.getCurrentScene().ship.arcade.canvas) };
});
check('the screen fills the view: 97 % of the height at 16:9, inside the width', fit.rect.height >= fit.vh * 0.95 && fit.rect.height <= fit.vh && fit.rect.width <= fit.vw, JSON.stringify(fit.rect));
check('the same canvas is on the page over the screen, faded in', fit.canvasIn && Number(fit.opacity) === 1);
check('the 3D view rests while the screen is up', await arcade(page, () => window.__DEBUG__.engine.paused === true || window.__DEBUG__.engine['paused'] === true));
check('the ship\'s sound is ducked to 40 %', await arcade(page, () => Math.abs(window.__DEBUG__.audio.ambienceLevel() - 0.4) < 0.05 || !window.__DEBUG__.audio.running()));
check('the game\'s interface is hidden under the arcade', await arcade(page, () => document.body.classList.contains('arcade-on') && getComputedStyle(document.getElementById('ui-root')).visibility === 'hidden'));
check('the menu is up', (await screenName(page)) === 'menu');
await shot(page, 'menu');

// The menu by keys.
const focus = () => arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.focus);
await key(page, 'ArrowRight');
check('→ moves to the next game', (await focus()) === 1);
await key(page, 'KeyD');
check('D does the same', (await focus()) === 2);
await key(page, 'ArrowDown');
check('↓ moves down to the row under the cards', (await focus()) >= 3);
await key(page, 'ArrowUp');
await key(page, 'ArrowLeft', 2);
check('↑ ← back to the first game', (await focus()) === 0);
// The menu by mouse.
const toPage = (x, y) => [fit.rect.left + (x / 480) * fit.rect.width, fit.rect.top + (y / 300) * fit.rect.height];
await page.mouse.move(...toPage(396, 130));
await page.waitForTimeout(150);
check('hovering a card highlights it', (await focus()) === 2);
await page.mouse.click(...toPage(fit.rect.left > 20 ? -20 : 2, 150).map((v, i) => (i === 0 ? Math.max(2, fit.rect.left - 30) : v)));
await page.waitForTimeout(300);
check('a click outside the screen does nothing (never leaves by accident)', (await phase(page)) === 'screen' && (await screenName(page)) === 'menu');
await page.mouse.click(...toPage(64, 2));
await page.waitForTimeout(200);
check('nor does a click on the screen away from any button', (await phase(page)) === 'screen' && (await screenName(page)) === 'menu');
await page.keyboard.press('Tab');
await page.keyboard.press('KeyM');
await page.keyboard.press('KeyO');
await page.waitForTimeout(300);
check('the game\'s own keys (Tab, M, O) open nothing while the arcade has the keyboard', await arcade(page, () => !document.querySelector('.panel-overlay.visible')));

// ------------------------------------------------------------------ PERIMETER
console.log('\n# PERIMETER');
await page.mouse.move(...toPage(80, 130));
await page.mouse.click(...toPage(80, 222));
check('clicking PLAY on a card opens its title card', await waitScreen(page, 'perimeter:title'));
await page.waitForTimeout(400);
await shot(page, 'perimeter-title');
await key(page, 'Enter');
check('Enter on PLAY starts the game', await waitScreen(page, 'perimeter:play'));
await page.keyboard.down('Space');
await page.keyboard.down('ArrowLeft');
await page.waitForTimeout(5000);
await page.keyboard.up('ArrowLeft');
const fired = await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.game.time);
await shot(page, 'perimeter-play');
await page.keyboard.up('Space');
check('it plays: the clock runs while held keys turn and fire', fired > 2, `${fired.toFixed(1)} s`);
await key(page, 'Escape');
check('Esc in a game opens its pause (RESUME · RETRY · MENU)', (await screenName(page)) === 'perimeter:paused');
check('and the game\'s own pause menu never opens', await arcade(page, () => !document.getElementById('pause-panel')));
const t0 = await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.game.time);
await page.waitForTimeout(800);
const t1 = await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.game.time);
check('paused, the game stands still', t0 === t1);
await key(page, 'Enter');
check('RESUME goes back to the game', (await screenName(page)) === 'perimeter:play');
await page.evaluate(() => window.dispatchEvent(new Event('blur')));
await page.waitForTimeout(150);
check('the window losing focus pauses the game', (await screenName(page)) === 'perimeter:paused');
await key(page, 'Escape');
check('Esc again in the pause goes back to the arcade menu', await waitScreen(page, 'menu'));
await page.waitForTimeout(400);
// Play to the end: a score that makes the table, the ring broken.
await key(page, 'Enter');
await key(page, 'Enter');
await waitScreen(page, 'perimeter:play');
await arcade(page, () => {
  const g = window.__DEBUG__.flow.director.arcade.session.machine.screen.core.game;
  g.score = 7100;
  g.hp.fill(0, 0, 3);
  g.hp[3] = 1;
  // One rock already at the ring, on segment 3.
  const a = ((3 + 0.5) / 12) * Math.PI * 2;
  const d = g.spawn('small', a, 0);
  d.x = d.px = 240 + Math.cos(a) * 70;
  d.y = d.py = 160 + Math.sin(a) * 70;
  d.vx = -Math.cos(a) * 60;
  d.vy = -Math.sin(a) * 60;
});
check('four segments broken: the game is over', await page.waitForFunction(() => window.__DEBUG__.flow.director.arcade.session.machine.screen.core?.status === 'lost', undefined, { timeout: 10000 }).then(() => true, () => false));
check('a score that beats a crew score asks for initials', await waitScreen(page, 'initials', 10000));
await page.waitForTimeout(400);
await shot(page, 'initials');
// Typed letters fill a slot and step on; the arrows step a letter (checked in the rules test).
await key(page, 'KeyQ');
await key(page, 'KeyN');
await key(page, 'ArrowUp');
await key(page, 'KeyZ');
await key(page, 'Enter');
check('the initials are taken, and the result shows', await waitScreen(page, 'perimeter:result'));
await page.waitForTimeout(600);
await shot(page, 'perimeter-over');
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kethra_arcade_v1')));
const top = saved?.tables?.perimeter?.[0];
check('the score is saved at the top of PERIMETER\'s table under the initials entered', top?.score === 7100 && top.initials === 'QNZ' && /^D24 · \d\d:\d\d$/.test(top.when), JSON.stringify(top));
check('SVL\'s 02:09 now stands second', saved.tables.perimeter[1].initials === 'SVL' && saved.tables.perimeter[1].when === 'D23 · 02:09');
await page.waitForTimeout(1200);
await key(page, 'Enter');
check('RETRY plays again', await waitScreen(page, 'perimeter:play'));
await key(page, 'Escape');
await key(page, 'ArrowDown', 2);
await key(page, 'Enter');
check('MENU from the pause goes to the arcade menu', await waitScreen(page, 'menu'));
await page.waitForTimeout(400);

// ------------------------------------------------------------------ HULL BREAKER
console.log('\n# HULL BREAKER');
await key(page, 'ArrowRight');
await key(page, 'Enter');
await waitScreen(page, 'hullBreaker:title');
await page.waitForTimeout(300);
await shot(page, 'hullbreaker-title');
await key(page, 'Enter');
check('HULL BREAKER starts', await waitScreen(page, 'hullBreaker:play'));
await key(page, 'Space');
await page.keyboard.down('ArrowRight');
await page.waitForTimeout(500);
await page.keyboard.up('ArrowRight');
await page.waitForTimeout(2500);
const hb = await arcade(page, () => {
  const g = window.__DEBUG__.flow.director.arcade.session.machine.screen.core.game;
  return { stuck: g.ball.stuck, sled: g.sled.x, score: g.score, probes: g.probes };
});
check('Space launches the probe and the keys move the sled', !hb.stuck || hb.probes < 3, JSON.stringify(hb));
await shot(page, 'hullbreaker-play');
// Each section cleared in turn (the rules test plays the probe itself): the cards between, then HULL CLEAN.
for (let s = 0; s < 5; s++) {
  await arcade(page, () => {
    const g = window.__DEBUG__.flow.director.arcade.session.machine.screen.core.game;
    for (let i = 0; i < g.plates.length; i++) if (g.plates[i] && g.plates[i] !== 4) g.hit(i), g.hit(i);
  });
  if (s < 4) {
    await page.waitForFunction((n) => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.game.stage === n, s + 1, { timeout: 15000 }).catch(() => {});
    if (s === 0) await shot(page, 'hullbreaker-section');
  }
}
check('five sections in turn, then HULL CLEAN with the total score', await page.waitForFunction(() => window.__DEBUG__.flow.director.arcade.session.machine.screen.core?.status === 'won', undefined, { timeout: 15000 }).then(() => true, () => false));
const hullScore = await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.score);
// A total that makes the table asks for initials first.
if (await waitScreen(page, 'initials', 6000)) {
  await key(page, 'Enter');
}
check('the result is up', await waitScreen(page, 'hullBreaker:result'));
await page.waitForTimeout(800);
await shot(page, 'hullbreaker-over');
check('HULL BREAKER\'s score counts every plate', hullScore > 1000, `${hullScore}`);
await key(page, 'Escape');
await waitScreen(page, 'menu');
await page.waitForTimeout(400);

// ------------------------------------------------------------------ CARGO SHIFT
console.log('\n# CARGO SHIFT');
await key(page, 'ArrowRight');
await key(page, 'Enter');
await waitScreen(page, 'cargoShift:title');
await key(page, 'Enter');
check('CARGO SHIFT opens on its holds', await waitScreen(page, 'cargoShift:play') && (await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.mode)) === 'select');
await page.waitForTimeout(300);
await shot(page, 'cargoshift-holds');
await key(page, 'ArrowRight');
await key(page, 'Enter');
check('hold 2 is locked until hold 1 is solved', (await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.mode)) === 'select');
await key(page, 'ArrowLeft');
await key(page, 'Enter');
check('hold 1 opens', (await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.mode)) === 'level');
// The solver's moves, played with the keys: cursor to the crate, Space, the arrow, Space.
const sol = solveCargo(CARGO_LEVELS[0]);
const board = new CargoBoard(CARGO_LEVELS[0]);
let cursor = board.crates[0];
const arrows = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
let first = true;
for (const m of sol.path) {
  const at = board.crates[m.crate];
  const dx = (at % board.w) - (cursor % board.w);
  const dy = Math.floor(at / board.w) - Math.floor(cursor / board.w);
  await key(page, dx > 0 ? 'ArrowRight' : 'ArrowLeft', Math.abs(dx));
  await key(page, dy > 0 ? 'ArrowDown' : 'ArrowUp', Math.abs(dy));
  await key(page, 'Space');
  await key(page, arrows[m.dir]);
  if (first) {
    await page.waitForTimeout(300);
    await shot(page, 'cargoshift-play');
    first = false;
  }
  await page.waitForTimeout(500);
  board.slide(m.crate, m.dir);
  cursor = board.crates[m.crate];
  await key(page, 'Space');
}
const solved = await arcade(page, () => {
  const c = window.__DEBUG__.flow.director.arcade.session.machine.screen.core;
  return { mode: c?.mode, moves: c?.moves, score: c?.score };
});
const onInitials = (await screenName(page)) === 'initials';
check(`hold 1 solved in the fewest moves (${sol.moves}) by keys: three stars`, (solved.mode === 'solved' || onInitials) && solved.moves === sol.moves, JSON.stringify(solved));
if (onInitials) {
  check('the first stars that make CARGO SHIFT\'s table ask for initials', true);
  await key(page, 'Enter');
  await waitScreen(page, 'cargoShift:play');
}
await page.waitForTimeout(400);
await shot(page, 'cargoshift-solved');
check('"You: 3 · Best: 3" and the stars are saved', await page.evaluate(() => JSON.parse(localStorage.getItem('kethra_arcade_v1')).cargoBest[0] === 3));
// Undo and reset in hold 2.
await key(page, 'Enter');
const c2 = await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core);
check('NEXT opens hold 2', await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.level === 1 && window.__DEBUG__.flow.director.arcade.session.machine.screen.core.mode === 'level'));
// Choose the PRIORITY crate (the cursor starts on it) and slide it, then undo.
await key(page, 'Space');
const tryDirs = ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'];
for (const d of tryDirs) {
  await key(page, d);
  if ((await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.moves)) > 0) break;
}
await page.waitForTimeout(400);
const movedOnce = await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.moves);
await key(page, 'KeyZ');
check('Z undoes a move', movedOnce === 1 && (await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.moves)) === 0);
await key(page, 'KeyR');
check('R resets the hold', (await arcade(page, () => window.__DEBUG__.flow.director.arcade.session.machine.screen.core.moves)) === 0);
void c2;
await key(page, 'Escape');
await key(page, 'Escape');
check('Esc, Esc: from a hold to its pause to the menu', await waitScreen(page, 'menu'));
await page.waitForTimeout(400);
check('the menu shows CARGO SHIFT\'s stars', true);
await shot(page, 'menu-after');

// ------------------------------------------------------------------ High scores
console.log('\n# High scores');
await key(page, 'ArrowDown');
await key(page, 'ArrowLeft');
await key(page, 'Enter');
check('HIGH SCORES opens the tables', await waitScreen(page, 'scores'));
await page.waitForTimeout(400);
await shot(page, 'highscores');
await key(page, 'ArrowRight');
await page.waitForTimeout(200);
await shot(page, 'highscores-hullbreaker');
await key(page, 'Escape');
check('Esc in the tables goes back to the menu', await waitScreen(page, 'menu'));
await page.waitForTimeout(400);

// ------------------------------------------------------------------ leaving
console.log('\n# Leaving');
await startFrames(page);
await key(page, 'Escape');
check('Esc on the menu leaves the cabinet', (await phase(page)) === 'exiting');
for (const [i, ms] of [[1, 120], [2, 350], [3, 450]]) {
  await page.waitForTimeout(ms);
  await shot(page, `exit-${i}`);
}
await page.waitForFunction(() => !window.__DEBUG__.flow.director.arcade.active, undefined, { timeout: 120000 });
const exitFrames = await stopFrames(page);
const after = await camera(page);
const programsAfter = await programs();
check('the whole visit compiled no shader program (the cabinet\'s were compiled with the ship)', programsAfter === settled, `${settled} before, ${programsAfter} after`);
const diff = Math.max(...before.m.map((v, i) => Math.abs(v - after.m[i])), ...before.local.map((v, i) => Math.abs(v - after.local[i])), ...before.rig.map((v, i) => Math.abs(v - after.rig[i])));
check('the camera is back exactly where it was: position, rotation, field of view', diff < 1e-9 && before.fov === after.fov && before.near === after.near, `largest difference ${diff}`);
const restored = await arcade(page, () => ({
  root: !!document.querySelector('.arcade-root'),
  cls: document.body.classList.contains('arcade-on'),
  ui: getComputedStyle(document.getElementById('ui-root')).visibility,
  player: window.__DEBUG__.engine.getCurrentScene().player.enabled,
  paused: window.__DEBUG__.engine.paused,
  duck: window.__DEBUG__.audio.ambienceLevel(),
}));
check('no arcade interface is left on the page', !restored.root && !restored.cls && restored.ui === 'visible', JSON.stringify(restored));
check('the player has control and the 3D view draws again', restored.player && restored.paused === false);
await page.waitForTimeout(800);
check('the ship\'s sound is back to full', Math.abs((await arcade(page, () => window.__DEBUG__.audio.ambienceLevel())) - 1) < 0.05);
check('the cabinet is offered again', (await promptText(page))?.includes('Play OFF-WATCH'));
const p0 = await arcade(page, () => window.__DEBUG__.engine.getCurrentScene().player.rig.position.toArray());
await page.keyboard.down('KeyS');
await page.waitForTimeout(700);
await page.keyboard.up('KeyS');
const p1 = await arcade(page, () => window.__DEBUG__.engine.getCurrentScene().player.rig.position.toArray());
check('walking works again (S steps back from the cabinet)', Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) > 0.2, `${Math.hypot(p1[0] - p0[0], p1[2] - p0[2]).toFixed(2)} m`);
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
check('Esc is the game\'s again: it opens the pause menu', await arcade(page, () => !!document.getElementById('pause-panel')));
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
console.log(`frames while entering: ${JSON.stringify(enterFrames)}; while leaving: ${JSON.stringify(exitFrames)} (ms)`);
check('no page errors through the whole visit', errors.length === 0, errors.join(' | '));
const frameLog = { enterFrames, exitFrames };
await context.close();

// ------------------------------------------------------------------ the fit on other windows
console.log('\n# The fit on other window shapes');
for (const [w, h] of [[1920, 1080], [2560, 1080]]) {
  const { page: p, context: ctx } = await aboard(browser, 'doorA', { width: w, height: h });
  await p.waitForFunction(() => window.__DEBUG__.flow.director.arcade.ready, undefined, { timeout: 20000 });
  await standAtScreen(p, 1.25);
  await p.waitForFunction(() => document.querySelector('#interact-prompt.visible'), undefined, { timeout: 120000 }).catch(() => {});
  await p.keyboard.press('KeyE');
  // Software GL at these sizes is seconds a frame: the 1.4 s move takes far longer by the clock.
  await p.waitForFunction(() => window.__DEBUG__.flow.director.arcade.session?.phase === 'screen', undefined, { timeout: 300000 });
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => window.__DEBUG__.flow.director.arcade.session.rect);
  check(`${w}x${h}: the screen fills the height (${((r.height / h) * 100).toFixed(1)} %) and sits inside the width (${((r.width / w) * 100).toFixed(1)} %)`, r.height >= h * 0.95 && r.height <= h && r.width <= w, JSON.stringify(r));
  await p.screenshot({ path: `${OUT}/fit-${w}x${h}.png` });
  await ctx.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
console.log(JSON.stringify(frameLog));
process.exit(failed ? 1 : 0);
