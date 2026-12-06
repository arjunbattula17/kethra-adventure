// Kethra, attacked where the audit pointed: flying wide around the Canopy course (BUG-013) and
// touching down off the pad (BUG-019); the level's own timers (BUG-016); ending up inside a
// collider (BUG-018). BUG-017 was the dimming of the Heart's chamber, which the valley does not have.
// Then the valley's own seams: its two camera flights for a player who asked for reduced motion, a
// save made part-way, leaving while a flight is still playing, and coming back once the Heart is awake.
import { BASE, launch, openPage, check, known, clean, failures, settled, until, press, standOnLand, throttle } from './lib.mjs';

const browser = await launch();
const ONLY = process.argv[2];

// BUG-013, BUG-019: the first arrival flies MG2. Hold D (strafe) for 7 s, then let go and fall.
if (!ONLY || ONLY === 'canopy') {
  const { page, context, errors } = await openPage(browser, '?newGame=1&skipIntro=1&unlockKethra=1&tier=low&seed=7');
  await settled(page, 'ShipInteriorScene');
  await page.evaluate(() => window.__DEBUG__.flow.tutorial?.skip?.());
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.__DEBUG__.bus.emit('galaxy:travel_to', 'kethra'));
  await throttle(page);
  await until(page, () => window.__DEBUG__.engine.getCurrentScene()?.kind === 'CruiseScene', 60000);
  await page.waitForSelector('.hold-skip', { timeout: 30000 });
  await press(page, 'Space', 1100);
  await until(page, () => { const s = window.__DEBUG__.engine.getCurrentScene(); return s?.kind === 'CanopyScene' && s.state().phase === 'fly'; }, 240000);
  await page.evaluate(() => {
    window.__WIDE__ = 0;
    const tick = () => { const s = window.__DEBUG__.engine.getCurrentScene(); if (s?.kind !== 'CanopyScene') return; const p = s.state().pos; window.__WIDE__ = Math.max(window.__WIDE__, Math.hypot(p.x, p.z)); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(7000);
  await page.keyboard.up('KeyD');
  await until(page, () => { const s = window.__DEBUG__.engine.getCurrentScene(); return s?.kind !== 'CanopyScene' || s.state().phase !== 'fly'; }, 150000);
  const end = await page.evaluate(() => { const s = window.__DEBUG__.engine.getCurrentScene(); return s.kind === 'CanopyScene' ? { ...s.state(), wide: window.__WIDE__ } : { kind: s.kind, wide: window.__WIDE__ }; });
  const landed = end.phase === 'landed' || end.kind === 'KethraScene';
  const off = end.pos ? Math.hypot(end.pos.x, end.pos.z) : null;
  // Left open as a design question (where the canopy's edge should be): see BUGS.md DQ-10.
  known('BUG-013: flying wide of the boughs does not bypass the course to a landing', !(landed && end.wide > 45), `max ${end.wide.toFixed(1)} m out, ${JSON.stringify({ phase: end.phase, passed: end.passed, pips: end.pips })}`);
  check('BUG-019: the skiff only touches down on the pad', !landed || off === null || off <= 3.2 + 1, `touched down ${off?.toFixed(1)} m from the pad`);
  await clean(page, errors, 'Canopy flown wide');
  await context.close();
}

// BUG-016, BUG-018 on Kethra's floor.
if (!ONLY || ONLY === 'floor') {
  const { page, context, errors } = await openPage(browser, '?newGame=1&skipIntro=1&unlockKethra=1&jump=kethra&tier=low&seed=7');
  await settled(page, 'KethraScene');
  // A new save's first arrival flies the camera down with the player held: end it before the keys below.
  await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().skipCinematic());
  await page.waitForTimeout(4000);
  // The scene's own timers (its tasks' answers, its cinematics) run on one scope; advanced twice
  // a frame, as the old level's mini-game advanced its own, they would run at double speed.
  const dt = await page.evaluate(() => new Promise((res) => { const t0 = window.__DEBUG__.motion.gameTime; window.__DEBUG__.engine.getCurrentScene().fx.after(1, () => res(window.__DEBUG__.motion.gameTime - t0)); }));
  check('BUG-016: a 1 s timer of the level’s takes 1 s of game time', Math.abs(dt - 1) < 0.1, `took ${dt.toFixed(2)} s`);
  // Inside the traders' box's collider (land.ts SITES.cache: 24, 33.5; the box reaches 0.8 m each
  // way), as a jump or a teleport can leave a player inside one.
  await standOnLand(page, 24.2, 33.5, 0);
  await page.waitForTimeout(700);
  const pos = () => page.evaluate(() => { const p = window.__DEBUG__.engine.getCurrentScene().player.rig.position; return { x: p.x, y: p.y, z: p.z }; });
  const landedAt = await pos();
  let moved = 0;
  for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) { const a = await pos(); await press(page, k, 600); const b = await pos(); moved = Math.max(moved, Math.hypot(b.x - a.x, b.z - a.z)); }
  check('BUG-018 (= BUG-010): inside a collider, the player can walk out', moved > 0.3, `put at (${landedAt.x.toFixed(2)}, ${landedAt.y.toFixed(2)}, ${landedAt.z.toFixed(2)}), moved ${moved.toFixed(2)} m`);
  await clean(page, errors, 'Kethra floor');
  await context.close();
}

// The valley's seams.
if (!ONLY || ONLY === 'valley') {
  const scene = (page, fn) => page.evaluate(`(${fn})(window.__DEBUG__.engine.getCurrentScene(), window.__DEBUG__)`);
  const bars = (page) => page.evaluate(() => ({ letterbox: !!document.querySelector('.letterbox-bar.visible'), crosshairHidden: !!document.querySelector('#crosshair.hidden') }));
  const prompt = (page) => page.evaluate(() => document.querySelector('#interact-prompt')?.textContent?.trim() ?? '');
  /** Does the next piece of work through the harness hook and waits for its flag. */
  const win = async (page, f) => {
    await page.evaluate(() => window.__DEBUG__.miniGame().win());
    return until(page, (f) => window.__DEBUG__.gameState.hasFlag(f), 10000, f);
  };
  const START = '?newGame=1&skipIntro=1&unlockKethra=1&jump=kethra&tier=low&seed=7';

  // V1. Reduced motion: no flight down to the landing and none at the wake; the level still names
  // itself, still says the Heart woke, and the player is never held.
  {
    const { page, context, errors } = await openPage(browser, START, { reducedMotion: 'reduce' });
    await settled(page, 'KethraScene');
    await page.waitForTimeout(800);
    const arrive = await scene(page, '(s, D) => ({ enabled: s.player.enabled, arrived: D.gameState.hasFlag("kethra_arrived") })');
    const card = await until(page, () => /Kethra/.test(document.querySelector('.chapter-card.visible')?.textContent ?? ''), 8000);
    check('V1: with reduced motion the arrival holds nobody, and the level is still named', arrive.enabled && arrive.arrived && card && !(await bars(page)).letterbox, JSON.stringify({ ...arrive, card }));
    const roots = await win(page, 'kethra_roots_mended');
    const sluice = await win(page, 'kethra_sluice_open');
    const rite = await win(page, 'kethra_mechanism_solved');
    const ended = await until(page, () => /Level 2 complete/.test(document.querySelector('.chapter-card.visible')?.textContent ?? ''), 10000);
    const after = await scene(page, '(s) => ({ enabled: s.player.enabled, pods: s.state.pods })');
    check('V1: with reduced motion the Heart wakes without a flight, and says so', roots && sluice && rite && ended && after.enabled && !(await bars(page)).letterbox, JSON.stringify({ roots, sluice, rite, ended, ...after }));
    await clean(page, errors, 'V1');
    await context.close();
  }

  // V2. A save made with the roots mended, loaded from the title. Every save resumes aboard the
  // Wren; going back down finds the grove as it was left (lamps lit, the loom done, the sluice
  // still to do) and no second arrival.
  {
    const { page, context, errors } = await openPage(browser, START);
    await settled(page, 'KethraScene');
    await scene(page, '(s) => s.skipCinematic()');
    await win(page, 'kethra_roots_mended');
    await page.waitForTimeout(1500);
    await page.goto(`${BASE}?tier=low&seed=7`, { waitUntil: 'domcontentloaded' });
    const cont = page.locator('.title-btn', { hasText: /continue/i }).first();
    await cont.waitFor({ timeout: 60000 });
    await page.waitForTimeout(3000);
    await cont.click();
    await settled(page, 'ShipInteriorScene');
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.__DEBUG__.flow.debugGo('kethra'));
    const back = await settled(page, 'KethraScene').then(() => true, () => false);
    await page.waitForTimeout(1500);
    const kept = back ? await scene(page, '(s, D) => ({ enabled: s.player.enabled, lamps: s.state.lampFront > 100, flow: s.state.flow, roots: D.gameState.hasFlag("kethra_roots_mended"), sluice: D.gameState.hasFlag("kethra_sluice_open"), objective: D.gameState.data.objective })') : {};
    check('V2: a save made part-way loads into the grove as it was left, with no second arrival', back && kept.enabled && kept.lamps && kept.roots && !kept.sluice && kept.flow < 0.5 && /sluice/i.test(kept.objective) && !(await bars(page)).letterbox, JSON.stringify(kept));
    if (back) {
      await standOnLand(page, -45.2, -1.5, 1.2);
      await page.waitForTimeout(600);
      check('V2: the mended loom still says it is mended', /Light roots: mended/.test(await prompt(page)), await prompt(page));
    }
    await clean(page, errors, 'V2');
    await context.close();
  }

  // V3. Leaving while the arrival's flight is still playing (the pause menu can, mid-flight): the
  // flight's bars and its hidden crosshair do not follow the player out.
  {
    const { page, context, errors } = await openPage(browser, START);
    await settled(page, 'KethraScene');
    await page.waitForSelector('.hold-skip', { timeout: 10000 });
    const during = await bars(page);
    await scene(page, '(s) => s.onDepart()');
    await settled(page, 'ShipInteriorScene');
    await page.waitForTimeout(1500);
    const after = await bars(page);
    const held = await scene(page, '(s) => !s.player.enabled');
    check('V3: leaving mid-flight leaves no bars, no hidden crosshair and no held player behind', during.letterbox && !after.letterbox && !after.crosshairHidden && !held, JSON.stringify({ during, after, held }));
    await clean(page, errors, 'V3');
    await context.close();
  }

  // V4. Back to Kethra after the Heart is awake: the valley is lit and running at once, nothing is
  // offered a second time, and no flight plays.
  {
    const { page, context, errors } = await openPage(browser, START);
    await settled(page, 'KethraScene');
    await scene(page, '(s) => s.skipCinematic()');
    await win(page, 'kethra_roots_mended');
    await win(page, 'kethra_sluice_open');
    await win(page, 'kethra_mechanism_solved');
    await until(page, () => !window.__DEBUG__.engine.getCurrentScene().player.enabled, 5000);
    await scene(page, '(s) => s.skipCinematic()');
    await page.waitForTimeout(800);
    await scene(page, '(s) => s.onDepart()');
    await settled(page, 'ShipInteriorScene');
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.__DEBUG__.flow.debugGo('kethra'));
    await settled(page, 'KethraScene');
    await page.waitForTimeout(1500);
    const again = await scene(page, '(s, D) => ({ enabled: s.player.enabled, pods: s.state.pods, lamps: s.state.lampFront > 100, flow: s.state.flow, channels: s.state.channels, objective: D.gameState.data.objective, crystal: D.gameState.data.shipSystems.navigation.haveAmount })');
    check('V4: a return visit finds the valley awake, with no flight and nothing paid twice', again.enabled && again.pods === 1 && again.lamps && again.flow === 1 && again.channels === 1 && /awake/i.test(again.objective) && again.crystal === 3 && !(await bars(page)).letterbox, JSON.stringify(again));
    await standOnLand(page, 0, -44.4, 0);
    await page.waitForTimeout(600);
    const label = await prompt(page);
    await press(page, 'KeyE');
    await page.waitForTimeout(500);
    check('V4: the answered call-stone opens nothing', /answered/.test(label) && !(await page.$('.task-panel')), label);
    await clean(page, errors, 'V4');
    await context.close();
  }
}

await browser.close();
console.log(failures() ? `\n${failures()} failed` : '\nall passed');
process.exit(failures() ? 1 : 0);
