// Browser test of Belt Run (MG1) with real input, against what the game promises: booting the
// console flows into the game with no cut and no second scene; the game is drawn on the console's
// screen, not laid over the page; the ship steers with eased, banking motion; Kethra is in sight
// from the start and grows; a hit costs a shield with a jolt, a flicker and a moment of safety; the
// third hit overloads the shields, pulls the ship off course and recalibrates back to the start
// (nothing is destroyed, nothing ends); reaching Kethra plays the arrival, confirms "Destination
// reached" and hands back to the Wren with the course locked. Also: ORION's offer to fly it,
// Insight 2, and the pause menu.
//
//   npm run build && npx vite preview --port 4180 --strictPort   (in another terminal)
//   node tools/test-mg1-flow.mjs [baseUrl]
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'http://localhost:4180/kethra-adventure/';
let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});

/** A fresh page, seated at the console as its boot begins. `before` runs once the game exists. */
async function openConsole(before) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  // Every frame from the first: what the console's live pane shows, which scene is current, and
  // whether a full-screen cover is up. The "no hard cut" checks read this record.
  await page.addInitScript(() => {
    window.__frames = [];
    const tick = () => {
      const d = window.__DEBUG__;
      const scene = d?.engine?.getCurrentScene?.();
      const game = d?.flow?.beltRun;
      if (scene?.navScreen && game?.state) {
        const s = game.state();
        if (s.phase !== 'idle') window.__frames.push({ phase: s.phase, opacity: scene.navScreen.material.opacity, kind: scene.kind, covered: !!document.querySelector('.loading-indicator.visible, .scan-wipe.covered') });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.goto(`${BASE}?newGame=1&skipTutorial=1&tier=low&seed=7`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.flow?.beltRun?.state?.().phase === 'boot', null, { timeout: 240000, polling: 100 });
  if (before) await page.evaluate(before);
  return page;
}
const stateOf = (page) => page.evaluate(() => window.__DEBUG__.flow.beltRun.state());
const until = (page, fn, ms, arg) => page.waitForFunction(fn, arg, { timeout: ms, polling: 50 }).then(() => true, () => false);
const phaseIs = (page, phase, ms = 20000) => until(page, (p) => window.__DEBUG__.flow.beltRun?.state().phase === p, ms, phase);
const caption = (page) => page.evaluate(() => (document.getElementById('cinematic-caption')?.classList.contains('visible') ? document.getElementById('cinematic-caption').textContent : ''));
/** Parks the ship in front of the next rock every frame until the shields are down to `shields`. */
const takeHitsTo = (page, shields) => page.evaluate((target) => new Promise((resolve) => {
  const game = window.__DEBUG__.flow.beltRun;
  const seen = [];
  const tick = () => {
    const s = game.state();
    if (s.phase !== 'fly' || s.shields <= target) return resolve(seen);
    const rock = game.sim.rocks.find((r) => !r.spent && r.tMeet > game.sim.t && Math.abs(r.x) < 10 && Math.abs(r.y) < 3.2);
    if (rock) Object.assign(game.ship, { x: rock.x, y: rock.y, vx: 0, vy: 0 });
    if (s.shields !== seen.at(-1)?.shields) seen.push({ shields: s.shields, t: s.t });
    requestAnimationFrame(tick);
  };
  tick();
}), shields);

// ---------------------------------------------------------------- boot, flying, three hits, back to the start
{
  const page = await openConsole(() => {
    const a = window.__DEBUG__.gameState.data.attributes;
    window.__before = { insight: a.insight, engineering: a.engineering };
  });
  const tBoot = Date.now();
  let s = await stateOf(page);
  check('the console boots into the game aboard the Wren: no second scene', (await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().kind)) === 'ShipInteriorScene');
  check('the game is drawn on the console’s screen, not laid over the page', await page.evaluate(() => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const pane = scene.navScreen;
    return pane.visible && pane.material.map?.isRenderTargetTexture === true && document.querySelectorAll('canvas').length === 1 && !document.querySelector('.panel-overlay.visible, .intercept-panel, .chart-overlay');
  }));
  check('the picture is the shape of that screen', s.picture && Math.abs(s.picture.width / s.picture.height - 1.06 / 0.48) < 0.02, JSON.stringify(s.picture));
  check('the boot can be skipped like any cinematic', !!(await page.$('.hold-skip')));
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyD');
  check('the boot asks for no input: steering does nothing yet', (await stateOf(page)).ship.x === 0);
  check('the boot hands over the ship', await phaseIs(page, 'fly', 30000), `${Date.now() - tBoot} ms`);
  const frames = await page.evaluate(() => window.__frames);
  const boot = frames.filter((f) => f.phase === 'boot');
  const fades = boot.filter((f) => f.opacity > 0.02 && f.opacity < 0.98).length;
  check('the screen fades up into the game: no hard cut', fades >= 2 && boot.every((f, i) => i === 0 || f.opacity >= boot[i - 1].opacity - 1e-6) && frames.at(-1).opacity === 1, `${fades} frames part-way, of ${boot.length}`);
  check('…with no cover and no scene change in between', frames.every((f) => f.kind === 'ShipInteriorScene' && !f.covered));
  check('the view has leaned in to the screen, square on', await until(page, () => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    return Math.abs(scene.player.pitch - -0.26) < 0.01 && scene.camera.position.y > 1.5 && scene.player.rig.position.z < -4.2;
  }, 5000));
  check('the letterbox is down and the walking HUD is put away', await page.evaluate(() => !document.querySelector('.letterbox-bar.visible') && document.body.classList.contains('conducting')));
  check('ORION says what to do', /belt lies between us and Kethra/.test(await caption(page)) || (await until(page, () => /belt lies between us and Kethra/.test(document.getElementById('cinematic-caption')?.textContent ?? ''), 3000)));
  s = await stateOf(page);
  check('three shields, at the start of the lane', s.shields === 3 && s.progress < 0.1 && s.recalibrations === 0, JSON.stringify({ shields: s.shields, progress: s.progress }));
  check('the flow knows the game is on', (await page.evaluate(() => window.__DEBUG__.flow.state)) === 'beltrun');

  // Kethra: in sight from the first moment, inside the part of the screen that can be seen.
  const kethra = () => page.evaluate(() => {
    const game = window.__DEBUG__.flow.beltRun;
    const out = { x: 0, y: 0, radius: 0 };
    game.world.kethraOnScreen(out);
    return out;
  });
  const k0 = await kethra();
  check('Kethra is in sight from the start, below the rail', Math.abs(k0.x) < 0.6 && k0.y < 1 - 2 * 0.27 - k0.radius * 0.5 && k0.y > -0.5 && k0.radius > 0.05, JSON.stringify(k0));

  // Steering: eased, and the ship leans into it.
  const steerSamples = await page.evaluate(() => new Promise((resolve) => {
    const game = window.__DEBUG__.flow.beltRun;
    const out = [];
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
    const tick = () => {
      out.push({ x: game.ship.x, vx: game.ship.vx, roll: game.world.pivot.rotation.z, yaw: game.world.pivot.rotation.y });
      if (out.length < 30) return requestAnimationFrame(tick);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
      resolve(out);
    };
    requestAnimationFrame(tick);
  }));
  const last = steerSamples.at(-1);
  check('D steers right', last.x > 1 && last.vx > 5, JSON.stringify({ x: last.x.toFixed(2), vx: last.vx.toFixed(2) }));
  check('…easing up to speed rather than snapping to it', steerSamples[1].vx < 13 * 0.8 && steerSamples.every((f, i) => i === 0 || f.vx >= steerSamples[i - 1].vx - 1e-6));
  check('…and banking into the turn', last.roll < -0.15 && last.yaw < 0 && Math.abs(steerSamples[1].roll) < Math.abs(last.roll), `roll ${last.roll.toFixed(2)}`);
  await page.keyboard.down('ArrowLeft');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(700);
  s = await stateOf(page);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('KeyW');
  check('← steers left and W climbs', s.ship.vx < -3 && s.ship.y > 0.5, JSON.stringify(s.ship));
  check('a click never captures the mouse mid-game', await page.mouse.click(683, 380).then(() => page.evaluate(() => !document.pointerLockElement)));

  // The first hit.
  let hits = await takeHitsTo(page, 2);
  s = await stateOf(page);
  check('a hit costs one shield', s.shields === 2 && s.phase === 'fly', JSON.stringify(hits));
  check('…with a jolt and a shield flicker', s.jolt > 0.05 && s.shieldGlow > 0.2, JSON.stringify({ jolt: s.jolt, glow: s.shieldGlow }));
  check('…and a moment in which nothing else can hit', s.invulnerable > 0.5 && s.invulnerable <= 2.5, `${s.invulnerable.toFixed(2)} s left`);
  check('ORION counts the shields down', await until(page, () => /Two left/.test(document.getElementById('cinematic-caption')?.textContent ?? ''), 2000));
  check('the jolt is brief', await until(page, () => window.__DEBUG__.flow.beltRun.state().jolt < 0.02, 2500));
  check('…and so is the safe moment', await until(page, () => window.__DEBUG__.flow.beltRun.state().invulnerable === 0, 3000));

  // The second and the third.
  hits = await takeHitsTo(page, 0);
  check('the third hit overloads the shields', (await stateOf(page)).phase === 'overload' && hits.at(-1)?.shields === 1, JSON.stringify(hits));
  check('…and ORION says no harm is done', await until(page, () => /Shields overloaded/.test(document.getElementById('cinematic-caption')?.textContent ?? ''), 2000));
  const lostAt = (await stateOf(page)).kethraProgress;
  check('the ship is pulled off course, in one piece', await until(page, () => {
    const game = window.__DEBUG__.flow.beltRun;
    return game.pose.drop > 1 && Math.abs(game.pose.roll) > 0.2 && game.world.pivot.visible && game.world.pivot.parent !== null;
  }, 3000));
  check('then navigation recalibrates', await phaseIs(page, 'recalibrate', 5000));
  check('…winding the run back to its start', await until(page, (from) => { const k = window.__DEBUG__.flow.beltRun.state().kethraProgress; return k > 0.001 && k < from * 0.9; }, 4000, lostAt));
  check('…and hands the ship back at the start of the lane', await phaseIs(page, 'fly', 6000));
  s = await stateOf(page);
  check('back at the start: full shields, no distance flown', s.shields === 3 && s.t < 1 && s.progress < 0.02 && s.recalibrations === 1, JSON.stringify({ shields: s.shields, t: s.t }));
  check('the next field is gentler', s.relief < 1, String(s.relief));
  check('nothing ended: still the same game, on the same console', (await page.evaluate(() => window.__DEBUG__.flow.state)) === 'beltrun' && !(await page.$('.load-failure, .game-over')));
  check('ORION has not offered to fly it after one recalibration', !s.autopilotOffered);

  // The pause menu stops it.
  await page.keyboard.press('Escape');
  const paused = await until(page, () => !!document.querySelector('.panel-overlay.visible'), 3000);
  const t1 = (await stateOf(page)).t;
  await page.waitForTimeout(600);
  check('Esc pauses the run', paused && (await stateOf(page)).t === t1, `t ${t1}`);
  await page.keyboard.press('Escape');
  check('…and it carries on from where it stopped', await until(page, (from) => window.__DEBUG__.flow.beltRun.state().t > from, 4000, t1));

  // A second recalibration, and ORION offers.
  await page.evaluate(() => window.__DEBUG__.miniGame().fail());
  await phaseIs(page, 'recalibrate', 6000);
  await phaseIs(page, 'fly', 8000);
  s = await stateOf(page);
  check('after two recalibrations ORION offers to fly it', s.autopilotOffered && !s.autopilot && s.recalibrations === 2);
  await page.keyboard.press('Enter');
  check('Enter gives ORION the helm', (await stateOf(page)).autopilot === true);

  // ORION flies the whole lane: the arrival is reached the way a player reaches it.
  const kEarly = await kethra();
  await until(page, () => window.__DEBUG__.flow.beltRun.state().t > 6, 20000);
  const early = await stateOf(page);
  await until(page, () => window.__DEBUG__.flow.beltRun.state().progress > 0.6, 60000);
  s = await stateOf(page);
  const kMid = await kethra();
  check('Kethra grows as the run goes on', kMid.radius > kEarly.radius * 1.5, `${kEarly.radius.toFixed(3)} → ${kMid.radius.toFixed(3)}`);
  check('the field thickens and quickens toward Kethra', s.rocks > early.rocks && s.closing > early.closing, JSON.stringify({ rocks: [early.rocks, s.rocks], closing: [early.closing.toFixed(0), s.closing.toFixed(0)] }));
  check('ORION’s line through it is clean', s.shields === 3);
  check('the lane ends at Kethra: the arrival begins', await phaseIs(page, 'arrive', 60000));
  s = await stateOf(page);
  check('…with the shields untouched', s.shields === 3);
  const c0 = s.closing;
  await page.waitForTimeout(1500);
  s = await stateOf(page);
  check('the ship decelerates', s.closing < c0 * 0.7 && s.closing > 0, `${c0.toFixed(0)} → ${s.closing.toFixed(0)} units/s`);
  check('“Destination reached” is confirmed', await phaseIs(page, 'won', 8000) && (await until(page, () => /course locked/i.test(document.getElementById('cinematic-caption')?.textContent ?? ''), 1000)));
  const kEnd = await kethra();
  check('Kethra fills the screen', kEnd.radius > 1.2, kEnd.radius.toFixed(2));

  // Back to the Wren.
  check('the view comes down to the desk chart', await until(page, () => window.__DEBUG__.engine.getCurrentScene().player.pitch < -0.38, 20000));
  check('…with the confirmation still on the console', await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().navScreen.visible && window.__DEBUG__.flow.beltRun?.state().phase === 'won'));
  check('control returns once the player stands', await until(page, () => window.__DEBUG__.engine.getCurrentScene().player.enabled === true, 30000));
  check('the picture has left the console and the game is gone', await until(page, () => !window.__DEBUG__.flow.beltRun && !window.__DEBUG__.engine.getCurrentScene().navScreen.visible, 5000));
  const lit = await until(page, () => {
    const scene = window.__DEBUG__.engine.getCurrentScene().scene;
    return scene.getObjectByName('tutorial-beacon-pillar')?.visible === true || scene.getObjectByName('tutorial-beacon-bracket')?.visible === true;
  }, 3000);
  const after = await page.evaluate(() => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const d = window.__DEBUG__.gameState.data;
    return {
      kind: scene.kind,
      flow: window.__DEBUG__.flow.state,
      course: d.course,
      a: d.attributes,
      before: window.__before,
      flags: d.flags,
      planets: d.planetsUnlocked,
      objective: d.objective,
      note: d.objectiveNote,
      power: scene.power?.stage,
      crosshairHidden: document.getElementById('crosshair')?.classList.contains('hidden'),
      conducting: document.body.classList.contains('conducting'),
      miniGame: window.__DEBUG__.miniGame(),
    };
  });
  check('still the Wren, with the flow back aboard', after.kind === 'ShipInteriorScene' && after.flow === 'wren');
  check('the locked course is saved: through the belt to Kethra, six days, four cells', after.course?.points.length === 12 && after.course.days === 6 && after.course.cells === 4, JSON.stringify({ days: after.course?.days, cells: after.course?.cells, n: after.course?.points.length }));
  check('the run opens the way on: navigation’s flags, and Kethra on the chart', ['tutorial_battle_complete', 'galaxy_revealed', 'logs_available', 'damage_assessed'].every((f) => after.flags.includes(f)) && after.planets.includes('kethra'));
  check('it awards +1 insight and +1 engineering', after.a.insight === after.before.insight + 1 && after.a.engineering === after.before.engineering + 1);
  check('the objective is Kethra, at the navigation console', /Explore Kethra/.test(after.objective) && /navigation console/.test(after.objective), after.objective);
  check('the console is highlighted', lit);
  check('navigation is online', after.power === 'navigation', after.power);
  check('the crosshair and the walking HUD are back', after.crosshairHidden === false && !after.conducting);
  check('the harness has nothing left to win', after.miniGame === null);
  await page.mouse.click(683, 380);
  check('a click captures the mouse again', await until(page, () => !!document.pointerLockElement, 3000));
  check('no page or console errors', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await page.close();
}

// ---------------------------------------------------------------- the boot can be skipped, and the keys both work
{
  const page = await openConsole();
  await page.waitForSelector('.hold-skip', { timeout: 20000 });
  const t0 = Date.now();
  await page.keyboard.down('Space');
  await page.waitForTimeout(1100);
  await page.keyboard.up('Space');
  check('holding Space skips the boot straight to the flying', await phaseIs(page, 'fly', 3000), `${Date.now() - t0} ms`);
  check('…and the skip hint goes with it', !(await page.$('.hold-skip')));
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(700);
  const s = await stateOf(page);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ArrowDown');
  check('→ steers right and ↓ dives', s.ship.x > 1 && s.ship.y < -0.5, JSON.stringify(s.ship));
  check('the ship stays inside the lane however long a key is held', await page.evaluate(() => new Promise((resolve) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS' }));
    setTimeout(() => {
      const ship = window.__DEBUG__.flow.beltRun.state().ship;
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS' }));
      resolve(ship.x >= -10 && ship.x < -8 && ship.y >= -3.2 && ship.y < -2.5);
    }, 2500);
  })));
  // The harness's win, from mid-flight: the arrival and the confirmation follow.
  await page.evaluate(() => window.__DEBUG__.miniGame().win());
  check('the harness’s win plays the arrival', await phaseIs(page, 'arrive', 2000) && (await phaseIs(page, 'won', 10000)));
  check('…and returns to the Wren', await until(page, () => window.__DEBUG__.flow.state === 'wren' && window.__DEBUG__.engine.getCurrentScene().player.enabled, 40000));
  check('no page or console errors (skipped boot)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await page.close();
}

// ---------------------------------------------------------------- stats: insight 2
{
  // Set before the page's own scripts read the save, so the game is built with it.
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page.goto(`${BASE}?newGame=1&skipTutorial=1&tier=low&seed=7`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__DEBUG__?.gameState, null, { timeout: 60000, polling: 20 });
  await page.evaluate(() => { window.__DEBUG__.gameState.data.attributes.insight = 2; });
  await page.waitForFunction(() => window.__DEBUG__?.flow?.beltRun?.state?.().phase === 'boot', null, { timeout: 240000, polling: 100 });
  check('the game was built for insight 2', await page.evaluate(() => window.__DEBUG__.flow.beltRun.stats.insight === 2));
  await page.evaluate(() => window.__DEBUG__.flow.beltRun.skipBoot());
  await phaseIs(page, 'fly', 5000);
  // Sit in a rock's way: it is flagged while it closes.
  const flagged = await page.evaluate(() => new Promise((resolve) => {
    const game = window.__DEBUG__.flow.beltRun;
    let most = 0;
    const tick = () => {
      const s = game.state();
      const rock = game.sim.rocks.find((r) => !r.spent && r.tMeet > game.sim.t + 0.3 && Math.abs(r.x) < 10 && Math.abs(r.y) < 3.2);
      if (rock && s.invulnerable === 0) Object.assign(game.ship, { x: rock.x, y: rock.y, vx: 0, vy: 0 });
      most = Math.max(most, s.flagged);
      if (s.shields < 3 || s.phase !== 'fly') return resolve(most);
      requestAnimationFrame(tick);
    };
    tick();
  }));
  check('insight 2 flags the rock in the ship’s way before it arrives', flagged >= 1, `${flagged} flagged`);
  check('…and says so on the screen once the keys have gone', await until(page, () => /Insight 2/i.test(window.__DEBUG__.flow.beltRun.hud.noteText), 12000));
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
