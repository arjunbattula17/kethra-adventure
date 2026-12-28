// Input a player was not asked for: keys mashed through the waking cinematic and through the bargain at the
// Anchorage, a panel opened twice, Esc out of a puzzle and back in, Esc and a restart at the debris laser and
// half way across the tether, H and M, and the HUD at three window sizes, in the run as well.
// Nothing here may throw, open a menu inside a cinematic, lose a puzzle's progress on Esc, or put
// two HUD frames on top of each other (the brief's §5, §6.2, §6.3 and §11).
//
//   node stress_tests/s02-input.mjs [wake|relink|bypass|laser|tether|talk|hud]
import { launch, newPage, boot, aboard, view, atTerminal, atBox, atDoor, atSeat, standFacing, wait, pressEsc, check, done } from './wake-lib.mjs';

const only = process.argv.slice(2);
const want = (name) => !only.length || only.includes(name);

const browser = await launch();
const pages = [];
const overlayOpen = (page) => page.evaluate(() => document.querySelector('.panel-overlay.visible') !== null);

// Mashing through the waking cinematic.
if (want('wake')) {
  const page = await newPage(browser);
  pages.push(page);
  await boot(page, '?beat=wake&tier=low');
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene', undefined, { timeout: 120000 });
  const pauseUp = () => page.evaluate(() => document.querySelector('.panel-overlay.visible #pause-panel') !== null);
  // The ship is current a few seconds before the wake begins (its panels warm behind the loading
  // cover). An Esc in that time must not leave the game paused under the cinematic.
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__DEBUG__.flow.director?.cinematic === true, undefined, { timeout: 60000, polling: 50 });
  check('boarding: an Esc behind the loading cover leaves no pause menu up when the wake begins', !(await pauseUp()));
  let opened = false;
  for (let i = 0; i < 12; i++) {
    for (const code of ['KeyE', 'Escape', 'Tab', 'KeyW', 'KeyH', 'KeyM', 'KeyR', 'Digit1']) await page.keyboard.press(code);
    opened ||= (await pauseUp()) && (await page.evaluate(() => window.__DEBUG__.flow.director?.cinematic === true));
    await wait(page, 0.2);
  }
  check('wake: no pause menu opens inside the cinematic', !opened);
  await page.keyboard.press('Escape');
  await aboard(page, 'console', 30);
  check('wake: the cinematic still ends standing, with control', (await view(page)).free);
  await page.context().close();
}

// Relink: E twice, Esc keeps what was drawn, the board still solves.
if (want('relink')) {
  const page = await newPage(browser);
  pages.push(page);
  // Coach marks off: this plays the board's own keys from the first moment (the flow test covers the marks).
  await boot(page, '?beat=console&tier=low&coach=off');
  await aboard(page, 'console');
  await atTerminal(page);
  await wait(page, 0.3);
  await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyE');
  await wait(page, 1.6);
  check('relink: E twice opens one board', (await page.locator('.panel-overlay.visible .relink-board').count()) === 1);
  // Yellow, with the keyboard: the cursor starts on its breaker (CB-4, door locks, row 4, column 1);
  // pick it up, draw up two cells, put it down.
  const picture = () => page.evaluate(() => document.querySelector('.panel-overlay.visible .relink-board')?.toDataURL().length ?? 0);
  const empty = await picture();
  for (const code of ['Space', 'ArrowUp', 'ArrowUp', 'Space']) await page.keyboard.press(code);
  await wait(page, 0.4);
  const drawn = await picture();
  check('relink: the keyboard draws a wire (§5.1, keyboard controls)', drawn !== empty);
  await pressEsc(page);
  await wait(page, 0.6);
  check('relink: Esc closes the board', !(await overlayOpen(page)));
  await page.keyboard.press('KeyE');
  await wait(page, 0.8);
  check('relink: reopened, the wire is still there (progress is kept)', (await picture()) !== empty);
  check('relink: and the board still solves', await page.evaluate(() => window.__kethra.solve('wiring')));
  await aboard(page, 'doorA', 30);
  await page.context().close();
}

// Bypass: every key at once, then Esc and back.
if (want('bypass')) {
  const page = await newPage(browser);
  pages.push(page);
  // The lock is a step on from its checkpoint: the door is tried first, as a player does.
  await boot(page, '?beat=doorA&tier=low&coach=off');
  await aboard(page, 'doorA');
  await atDoor(page, 'turretPort');
  await wait(page, 0.3);
  await page.keyboard.press('KeyE');
  await aboard(page, 'bypassA', 20);
  await atBox(page, 'turretPort');
  await wait(page, 0.3);
  await page.keyboard.press('KeyE');
  await wait(page, 0.8);
  // 1 is the lock's own wire here, so a sixth of these keys is a real spark on it. They cannot open
  // the lock: sparks less than BYPASS.RECHARGE apart count once at most (DECISIONS D-52; the rule
  // is proved for every start of the needle by tools/test-bypass.mjs). Before the rule this mash
  // opened the lock about one run in ten, and the check after it failed.
  for (let i = 0; i < 6; i++) for (const code of ['Digit1', 'Space', 'Digit5', 'KeyE', 'Digit2', 'Space', 'Digit4', 'Space']) await page.keyboard.press(code);
  const shut = await view(page);
  const bolt = await page.evaluate(() => {
    const game = window.__DEBUG__.flow.director.bypass.A.game;
    return { notches: game.notches, solved: game.solved };
  });
  check('bypass: mashing every key leaves the panel open and both Turret Bay doors shut', (await overlayOpen(page)) && shut.turretFore === 0 && shut.turretPort === 0);
  check('bypass: mashed sparks move the bolt one notch at most, and the lock stays shut', !bolt.solved && bolt.notches <= 1, JSON.stringify(bolt));
  await pressEsc(page);
  await wait(page, 0.5);
  check('bypass: Esc closes the panel', !(await overlayOpen(page)));
  await page.keyboard.press('KeyE');
  // Up to five seconds for the panel, not a fixed 0.6: on a busy machine it once came up later.
  await page.waitForSelector('.panel-overlay.visible', { timeout: 5000 }).catch(() => {});
  await wait(page, 0.6);
  const again = await overlayOpen(page);
  const solved = await page.evaluate(() => window.__kethra.solve('bypass'));
  check('bypass: it opens again and solves', again && solved, `open ${again}, solved ${solved}, prompt "${await page.evaluate(() => document.querySelector('#interaction-prompt')?.textContent ?? '')}"`);
  await aboard(page, 'turretSeat', 20);
  await page.context().close();
}

/** Esc: the pause menu, the clock stopped; Resume: it runs again. */
async function pauses(page, where) {
  await pressEsc(page);
  await wait(page, 0.4);
  check(`${where}: Esc opens the pause menu`, await page.evaluate(() => document.querySelector('.panel-overlay.visible #pause-panel') !== null));
  const clock = () => page.evaluate(() => window.__DEBUG__.motion.gameTime);
  const before = await clock();
  await wait(page, 1.2);
  check(`${where}: the game clock stops while paused`, (await clock()) === before);
  await page.getByRole('button', { name: 'Resume' }).click();
  await wait(page, 0.8);
  check(`${where}: and runs again on Resume`, (await clock()) > before);
}

// The debris laser: Esc pauses, and the rocks wait; and the pause menu's restart gets the player out of the seat.
if (want('laser')) {
  const page = await newPage(browser);
  pages.push(page);
  await boot(page, '?beat=turretSeat&tier=low&coach=off');
  await aboard(page, 'turretSeat');
  const firing = () => page.waitForFunction(() => window.__DEBUG__.flow.director.beat === 'clearance', undefined, { timeout: 30000 });
  await atSeat(page, 'turret');
  await wait(page, 0.3);
  await page.keyboard.press('KeyE');
  await firing();
  await wait(page, 3);
  await pauses(page, 'laser');
  for (const code of ['Space', 'ArrowLeft', 'ArrowUp', 'KeyD', 'KeyW', 'KeyT', 'KeyT', 'KeyE']) await page.keyboard.press(code);
  await pressEsc(page);
  await page.getByRole('button', { name: 'Restart from checkpoint' }).click();
  await aboard(page, 'turretSeat');
  check('laser: Restart from checkpoint goes back to before the seat', (await view(page)).flow === 'ship');
  await atSeat(page, 'turret');
  await wait(page, 0.3);
  await page.keyboard.press('KeyE');
  await firing();
  await wait(page, 1);
  check('laser: and the hull can still be cleared', await page.evaluate(() => window.__kethra.solve('clearance')));
  await aboard(page, 'doorB', 40);
  await page.context().close();
}

// Half way across to the Meridian: the same; and begun again from there, the suit is back on its hook.
if (want('tether')) {
  const page = await newPage(browser);
  pages.push(page);
  await boot(page, '?beat=suit&tier=low&coach=off');
  await aboard(page, 'suit');
  const out = async () => {
    const [x, z, at] = await page.evaluate(() => { const { director } = window.__DEBUG__.flow; const a = director.objectiveAt(); return [director.orion.goal.x, director.orion.goal.z, [a.x, a.y, a.z]]; });
    await standFacing(page, x, z, ...at);
    await wait(page, 0.3);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'OutsideScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 90000 });
    // Every key at once, the answer to TICK among them.
    for (let i = 0; i < 60 && !(await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().crossing.going)); i++) {
      for (const code of ['KeyE', 'Digit1', 'Space', 'KeyD', 'Tab']) await page.keyboard.press(code);
      await wait(page, 0.25);
    }
  };
  await out();
  check('tether: mashed through, the crossing still sets off, with no menu over it', await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().crossing.going && !document.querySelector('.panel-overlay.visible')));
  await wait(page, 2);
  await pauses(page, 'tether');
  await pressEsc(page);
  await page.getByRole('button', { name: 'Restart from checkpoint' }).click();
  await aboard(page, 'suit');
  const v = await view(page);
  check('tether: Restart from checkpoint goes back aboard, before the suit', v.flow === 'ship' && v.beat === 'suit', `${v.flow}, ${v.beat}`);
  await out();
  check('tether: and it can be crossed again', await page.evaluate(() => window.__kethra.solve('eva')));
  await aboard(page, 'wreck', 40);
  await page.context().close();
}

// The bargain at the Anchorage, with every key going: it is done once, nobody is stuck, and no pause menu comes up in it.
// (Tab does open the character sheet over a scene, as it always has: the scene waits, and goes on when it is closed.)
if (want('talk')) {
  const page = await newPage(browser);
  pages.push(page);
  await boot(page, '?beat=anchorage&tier=low&coach=off');
  await aboard(page, 'anchorage');
  const [x, z, at] = await page.evaluate(() => { const { director } = window.__DEBUG__.flow; const a = director.objectiveAt(); return [director.orion.goal.x, director.orion.goal.z, [a.x, a.y, a.z]]; });
  await standFacing(page, x, z, ...at);
  await wait(page, 0.3);
  await page.keyboard.press('KeyE');
  let menu = false;
  const end = Date.now() + 170000;
  // In a different order each time (the same orders on every run): in a fixed one, the key that answers can fall every time while Tab's sheet is up.
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const keys = ['Digit3', 'KeyE', 'Escape', 'Digit2', 'Space', 'Tab', 'KeyW', 'ArrowDown', 'Digit9', 'KeyM', 'KeyM'];
  for (;;) {
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(chance() * (i + 1));
      [keys[i], keys[j]] = [keys[j], keys[i]];
    }
    for (const code of keys) await page.keyboard.press(code);
    const s = await page.evaluate(() => ({ free: window.__DEBUG__.flow.director.free, objective: window.__DEBUG__.gameState.data.objective, columns: document.querySelectorAll('.talk').length, said: document.querySelectorAll('.talk-answer:not(.leaving)').length, panel: document.querySelector('.panel-overlay.visible #pause-panel') !== null, directing: window.__DEBUG__.flow.director.cinematic }));
    menu ||= s.panel && s.directing;
    if (s.columns > 2 || s.said > 3) check('talk: never two conversations at once, nor more than three things to say', false, JSON.stringify(s));
    if (s.free && /stabiliser/i.test(s.objective)) break;
    if (Date.now() > end) {
      check('talk: the bargain is over in the end', false, JSON.stringify(s));
      break;
    }
    await wait(page, 0.3);
  }
  const { story } = await page.evaluate(() => ({ story: window.__DEBUG__.gameState.data.story }));
  check('talk: mashed through, the deal is done once, and the player has the game back', story.paid !== 'none' && (await view(page)).free, `paid ${story.paid}`);
  check('talk: no pause menu opens inside it', !menu);
  await page.context().close();
}

// H and M, remembered across a reload; and nothing overlaps at three sizes, walking about or in the run.
if (want('hud')) {
  const page = await newPage(browser);
  pages.push(page);
  await boot(page, '?beat=doorA&tier=low');
  await aboard(page, 'doorA');
  const cls = (sel, c) => page.evaluate(({ sel, c }) => document.querySelector(sel)?.classList.contains(c) ?? null, { sel, c });
  check('H: the controls panel starts open', (await cls('#controls-panel', 'collapsed')) === false);
  await page.keyboard.press('KeyH');
  check('H: folds it to its tab', (await cls('#controls-panel', 'collapsed')) === true);
  await page.keyboard.press('KeyM');
  check('M: hides the minimap', (await cls('#minimap', 'off')) === true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.title-btn', { timeout: 60000 });
  await boot(page, '?beat=doorA&tier=low');
  await aboard(page, 'doorA');
  check('H and M are remembered on the next visit', (await cls('#controls-panel', 'collapsed')) === true && (await cls('#minimap', 'off')) === true);
  await page.keyboard.press('KeyH');
  await page.keyboard.press('KeyM');

  const sizes = [[1280, 720], [1920, 1080], [2560, 1440]];
  const clashes = () =>
    page.evaluate(() => {
      const frames = ['#objective-tracker', '#controls-panel', '#minimap', '#status-bar', '.run-hud.visible'].map((sel) => [sel, document.querySelector(sel)?.getBoundingClientRect()]).filter(([, r]) => r && r.width && r.height);
      const out = [];
      frames.forEach(([a, ra], i) => frames.slice(i + 1).forEach(([b, rb]) => { if (ra.left < rb.right && rb.left < ra.right && ra.top < rb.bottom && rb.top < ra.bottom) out.push(`${a} over ${b}`); }));
      for (const [s, r] of frames) if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${s} off screen`);
      return { out, run: frames.some(([s]) => s === '.run-hud.visible') };
    });
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await wait(page, 0.6);
    const clash = await page.evaluate(() => {
      const frames = ['#objective-tracker', '#controls-panel', '#minimap', '#status-bar'].map((sel) => [sel, document.querySelector(sel).getBoundingClientRect()]);
      const out = [];
      for (let i = 0; i < frames.length; i++) {
        for (let j = i + 1; j < frames.length; j++) {
          const [a, ra] = frames[i];
          const [b, rb] = frames[j];
          if (ra.width && rb.width && ra.left < rb.right && rb.left < ra.right && ra.top < rb.bottom && rb.top < ra.bottom) out.push(`${a} over ${b}`);
        }
      }
      const off = frames.filter(([, r]) => r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)).map(([s]) => `${s} off screen`);
      const map = document.querySelector('#minimap').getBoundingClientRect();
      return { clashes: [...out, ...off], map: Math.round(map.width), text: parseFloat(getComputedStyle(document.querySelector('#objective-text')).fontSize) };
    });
    check(`${w} x ${h}: no HUD frame overlaps another or leaves the screen`, clash.clashes.length === 0, clash.clashes.join(', '));
    check(`${w} x ${h}: the minimap is ${Math.round(Math.max(140, (180 * h) / 1080))} px (180 at 1080p, never under 140)`, Math.abs(clash.map - Math.max(140, (180 * h) / 1080)) <= 2, `${clash.map} px`);
    check(`${w} x ${h}: the objective is at least 15 px tall text`, clash.text >= 15, `${clash.text} px`);
  }
  await boot(page, '?beat=run2&tier=low&coach=off');
  await aboard(page, 'run2');
  await page.waitForFunction(() => window.__DEBUG__.flow.director.chapterOf('run').up.length > 0, undefined, { timeout: 30000 });
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await wait(page, 0.6);
    const { out, run } = await clashes();
    check(`${w} x ${h}: nor in the run, with its panel up and something broken`, run && out.length === 0, out.join(', '));
  }
  await page.context().close();
}

await browser.close();
done(pages);
