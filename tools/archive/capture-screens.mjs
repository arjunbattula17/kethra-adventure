// Screenshots every screen and distinct UI state, for the style audit's before/after comparison.
// Same walk each time, so docs/screens/before/NN-name.png and docs/screens/after/NN-name.png pair up.
//
//   npx vite preview   (in another terminal)
//   node tools/capture-screens.mjs <before|after> [baseUrl] [--size=1366x768]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const SET = args[0] || 'after';
const BASE = args[1] || 'http://localhost:4173/kethra-adventure/';
const [W, H] = (process.argv.find((a) => a.startsWith('--size='))?.split('=')[1] ?? '1366x768').split('x').map(Number);
const OUT = `docs/screens/${SET}`;
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const errors = [];
let n = 0;
async function newPage() {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return page;
}
async function shot(page, name) {
  n++;
  const file = `${OUT}/${String(n).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: file });
  console.log('  ', file);
}
const waitScene = (page, kind) =>
  page.waitForFunction((k) => window.__DEBUG__?.engine.getCurrentScene()?.kind === k, kind, { timeout: 240000, polling: 500 });
async function teleport(page, x, y, z, yaw = 0) {
  await page.evaluate(({ x, y, z, yaw }) => {
    const s = window.__DEBUG__?.engine.getCurrentScene();
    s.player.teleport(new s.player.rig.position.constructor(x, y, z), yaw);
  }, { x, y, z, yaw });
  await page.waitForTimeout(500);
}
async function pressE(page) {
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(120);
  await page.keyboard.up('KeyE');
  await page.waitForTimeout(700);
}
const has = (page, sel) => page.$(sel).then((e) => !!e);

// 1. Title and its sub-screens.
{
  const page = await newPage();
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.title-btn', { timeout: 60000 });
  await page.waitForTimeout(1500);
  await shot(page, 'title');
  for (const [label, name] of [['Controls', 'controls'], ['Credits', 'credits'], ['Settings', 'settings']]) {
    const btn = page.getByRole('button', { name: label, exact: true });
    if (await btn.count()) {
      await btn.first().click();
      await page.waitForTimeout(700);
      await shot(page, name);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
    }
  }
  // New game: loading, then the intro.
  await page.getByRole('button', { name: 'New game' }).click();
  await page.waitForTimeout(1200);
  await shot(page, 'loading');
  await waitScene(page, 'IntroScene');
  await page.waitForFunction(() => !document.querySelector('.loading-indicator.visible'), undefined, { timeout: 240000, polling: 500 });
  await page.waitForTimeout(9000);
  await shot(page, 'intro-mid');
  await page.waitForTimeout(8000);
  await shot(page, 'intro-text');
  await page.close();
}

// 2. The tutorial on the ship.
{
  const page = await newPage();
  await page.goto(`${BASE}?newGame=1&tier=low`, { waitUntil: 'domcontentloaded' });
  await waitScene(page, 'IntroScene');
  await page.waitForFunction(() => !document.querySelector('.loading-indicator.visible'), undefined, { timeout: 240000, polling: 500 });
  await page.waitForTimeout(1500);
  // Cinematics skip on a held key (src/ui/HoldToSkip.ts), once the hint is up.
  await page.waitForSelector('.hold-skip', { timeout: 180000 });
  await page.keyboard.down('Space');
  await page.waitForTimeout(1100);
  await page.keyboard.up('Space');
  await waitScene(page, 'ShipInteriorScene');
  await page.waitForTimeout(3500);
  await shot(page, 'tutorial-first-step');
  await page.close();
}

// 3. Mid-play on the ship: HUD, panels, map, the console's boot and Belt Run.
{
  const page = await newPage();
  await page.goto(`${BASE}?skipIntro=1&unlockKethra=1&newGame=1&tier=low`, { waitUntil: 'domcontentloaded' });
  await waitScene(page, 'ShipInteriorScene');
  await page.waitForTimeout(2500);
  await shot(page, 'ship-hud');
  await teleport(page, 0, 1.7, -3.2, 0);
  await page.waitForTimeout(600);
  await shot(page, 'ship-interact-prompt');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(700);
  await shot(page, 'character-sheet');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  for (const [evt, name] of [['ui:open_journal', 'journal'], ['ui:open_repair', 'repair'], ['ui:open_galaxy_map', 'map-solar']]) {
    await page.evaluate((e) => window.__DEBUG__.bus.emit(e), evt);
    await page.waitForTimeout(1200);
    await shot(page, name);
    if (name !== 'map-solar') {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
  }
  await page.evaluate(() => window.__DEBUG__.mapController.openPlanet('kethra'));
  await page.waitForTimeout(1200);
  await shot(page, 'map-kethra');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyO');
  await page.waitForTimeout(700);
  await shot(page, 'settings-in-game');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.close();
}
{
  const page = await newPage();
  await page.goto(`${BASE}?skipIntro=1&newGame=1&tier=low`, { waitUntil: 'domcontentloaded' });
  await waitScene(page, 'ShipInteriorScene');
  await page.waitForTimeout(1500);
  await page.evaluate(() => void window.__DEBUG__.flow.debugGo('beltrun'));
  await page.waitForFunction(() => window.__DEBUG__.flow.beltRun?.state().phase === 'boot', undefined, { timeout: 240000, polling: 100 });
  await page.waitForTimeout(1500);
  await shot(page, 'console-boot');
  // The boot ends with MG1 in the player's hands; win it, and the course lands on the Wren's desk chart.
  await page.waitForFunction(() => window.__DEBUG__.flow.beltRun?.state().phase === 'fly', undefined, { timeout: 120000, polling: 500 });
  await page.waitForTimeout(1500);
  await shot(page, 'mg1-flying');
  await page.evaluate(() => window.__DEBUG__.miniGame()?.win());
  await page.waitForFunction(() => window.__DEBUG__.flow.beltRun?.state().phase === 'won', undefined, { timeout: 60000, polling: 100 });
  await shot(page, 'mg1-won');
  await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene().player.pitch < -0.38, undefined, { timeout: 60000, polling: 100 });
  await page.waitForTimeout(500);
  await shot(page, 'desk-course');
  await page.close();
}

// 4. Kethra: arrival, dialogue, the Heart puzzle.
{
  const page = await newPage();
  await page.goto(`${BASE}?skipIntro=1&unlockKethra=1&newGame=1&tier=low`, { waitUntil: 'domcontentloaded' });
  await waitScene(page, 'ShipInteriorScene');
  await page.evaluate(() => window.__DEBUG__.flow.debugGo('kethra'));
  await waitScene(page, 'KethraScene');
  // The first arrival's camera flight is on screen for this shot, then ended as holding to skip would.
  await page.waitForTimeout(3500);
  await shot(page, 'kethra-arrival');
  await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().skipCinematic());
  // Beside Pip, turned to it (places.ts; the land is about 0.4 there and the player settles onto it).
  await teleport(page, -0.9, 0.4, 40.6, 0.6);
  await pressE(page);
  if (await has(page, '#dialogue-panel')) await shot(page, 'dialogue');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  // The Heart's puzzle is the Rite's panel at the call-stone, which opens once the roots and the
  // sluice are done: those two through the harness hook, each recorded before the next.
  for (const flag of ['kethra_roots_mended', 'kethra_sluice_open']) {
    await page.evaluate(() => window.__DEBUG__.miniGame()?.win());
    await page.waitForFunction((f) => window.__DEBUG__.gameState.hasFlag(f), flag, { timeout: 10000 });
  }
  await teleport(page, 0, 7.1, -44.4);
  await pressE(page);
  await page.waitForTimeout(800);
  await shot(page, 'kethra-heart-puzzle');
  await page.close();
}

// 5. Vessek Anchorage: arrival card, dialogue, the pulse, the bus gauge and a trip, a document, the ending.
{
  const page = await newPage();
  await page.goto(`${BASE}?skipIntro=1&unlockVessek=1&newGame=1&tier=low`, { waitUntil: 'domcontentloaded' });
  await waitScene(page, 'ShipInteriorScene');
  const hasVessek = await page.evaluate(() => window.__DEBUG__.levels?.includes?.('vessek'));
  if (hasVessek) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    await shot(page, 'pause-menu');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__DEBUG__.flow.debugGo('vessek'));
    await waitScene(page, 'VessekScene');
    await page.waitForTimeout(1200);
    await shot(page, 'vessek-arrival-card');
    await page.waitForTimeout(5000);
    await teleport(page, -2.6, 0.2, 0.2, 0);
    await pressE(page);
    await page.keyboard.press('Digit2');
    await page.waitForTimeout(600);
    await shot(page, 'vessek-dialogue-stat-gates');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    // Set the flags that precede the pulse directly (tools/test-vessek-flow.mjs plays up to it).
    await page.evaluate(() => { for (const f of ['vessek_varro_met', 'vessek_school_lit', 'vessek_junction_reset']) window.__DEBUG__.gameState.setFlag(f); });
    await pressE(page);
    await page.keyboard.press('Digit1');
    await page.waitForTimeout(1300);
    await shot(page, 'vessek-pulse');
    await page.waitForTimeout(6000);
    await shot(page, 'vessek-blackout-hud');
    // At the hall levers under the gauge: wait for the hall lamps to come back on, then for a trip.
    await teleport(page, 5.8, 0.2, -9.6, 0);
    await page.waitForTimeout(24000);
    await shot(page, 'vessek-bus-gauge');
    await teleport(page, -4.2, 0.2, 1.4, 1.57);
    await pressE(page);
    await shot(page, 'document-reader');
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__DEBUG__.flow.debugGo('ending'));
    await waitScene(page, 'EndingScene');
    await page.waitForTimeout(9000);
    await shot(page, 'ending');
    // Cinematics skip on a held key (src/ui/HoldToSkip.ts), once the hint is up.
    await page.waitForSelector('.hold-skip', { timeout: 180000 });
    await page.keyboard.down('Space');
    await page.waitForTimeout(1100);
    await page.keyboard.up('Space');
    await page.waitForTimeout(1500);
    await shot(page, 'credits');
  }
  await page.close();
}

console.log(errors.length ? `console errors:\n  ${[...new Set(errors)].join('\n  ')}` : 'no console errors');
await browser.close();
