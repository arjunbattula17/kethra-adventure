// Input a player was not asked for: keys mashed through the waking cinematic, a panel opened twice,
// Esc out of a puzzle and back in, Esc and a restart on the flight, H and M, and the HUD at three window sizes.
// Nothing here may throw, open a menu inside a cinematic, lose a puzzle's progress on Esc, or put
// two HUD frames on top of each other (the brief's §5, §6.2, §6.3 and §11).
//
//   node stress_tests/s02-input.mjs
import { launch, newPage, boot, aboard, view, atTerminal, atBox, atSeat, wait, pressEsc, check, done } from './wake-lib.mjs';

const browser = await launch();
const pages = [];
const overlayOpen = (page) => page.evaluate(() => document.querySelector('.panel-overlay.visible') !== null);

// Mashing through the waking cinematic.
{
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
{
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
  check('relink: E twice opens one board', (await page.locator('.panel-overlay.visible canvas').count()) === 1);
  // Yellow, with the keyboard: the cursor starts on its breaker (CB-4, door locks, row 4, column 1);
  // pick it up, draw up two cells, put it down.
  const picture = () => page.evaluate(() => document.querySelector('.panel-overlay.visible canvas')?.toDataURL().length ?? 0);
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
{
  const page = await newPage(browser);
  pages.push(page);
  await boot(page, '?beat=bypassA&tier=low&coach=off');
  await aboard(page, 'bypassA');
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
  check('bypass: mashing every key leaves the panel open and both Flight Bay doors shut', (await overlayOpen(page)) && shut.turretFore === 0 && shut.turretPort === 0);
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
  await aboard(page, 'flightSeat', 20);
  await page.context().close();
}

// The flight to Kethra: Esc pauses, and the rocks wait; and the pause menu's restart goes back aboard.
{
  const page = await newPage(browser);
  pages.push(page);
  await boot(page, '?beat=flightSeat&tier=low');
  await aboard(page, 'flightSeat');
  const flying = () => page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'ApproachScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 120000 });
  await atSeat(page, 'turret');
  await wait(page, 0.3);
  await page.keyboard.press('KeyE');
  await flying();
  await wait(page, 5);
  await pressEsc(page);
  await wait(page, 0.4);
  check('flight: Esc opens the pause menu', await page.evaluate(() => document.querySelector('.panel-overlay.visible #pause-panel') !== null));
  const clock = () => page.evaluate(() => window.__DEBUG__.motion.gameTime);
  const before = await clock();
  await wait(page, 1.5);
  check('flight: the game clock stops while paused', (await clock()) === before);
  await page.getByRole('button', { name: 'Resume' }).click();
  await wait(page, 1);
  check('flight: and runs again on Resume', (await clock()) > before);
  for (const code of ['Space', 'ArrowLeft', 'ArrowUp', 'KeyD', 'KeyW']) await page.keyboard.press(code);
  await pressEsc(page);
  await page.getByRole('button', { name: 'Restart from checkpoint' }).click();
  await aboard(page, 'flightSeat');
  check('flight: Restart from checkpoint goes back aboard, before the seat', (await view(page)).flow === 'ship');
  await atSeat(page, 'turret');
  await wait(page, 0.3);
  await page.keyboard.press('KeyE');
  await flying();
  check('flight: Kethra can still be reached', await page.evaluate(() => window.__kethra.solve('approach')));
  await aboard(page, 'doorB', 30);
  await page.context().close();
}

// H and M, remembered across a reload; and nothing overlaps at three sizes.
{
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

  for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440]]) {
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
  await page.context().close();
}

await browser.close();
done(pages);
