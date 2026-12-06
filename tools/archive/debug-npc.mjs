import { chromium } from 'playwright';

const baseUrl = process.argv[2] || 'http://localhost:5180';
// ?jump=kethra goes straight to the grove: emitting galaxy:travel_to starts the whole trip now
// (First light, the cruise, the canopy descent), which a fixed wait never sat through.
const url = baseUrl + '?skipIntro=1&newGame=1&unlockKethra=1&jump=kethra';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('console', (msg) => { if (msg.type() === 'error') console.log('[console error]', msg.text()); });
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'KethraScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 240000 });
// The first arrival flies the camera down with the player held, and no prompt is offered meanwhile.
await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().skipCinematic());
await page.waitForTimeout(3000);

const info = await page.evaluate(() => {
  const scene = window.__DEBUG__?.engine.getCurrentScene();
  const inter = scene.interaction;
  const count = inter ? inter['interactables']?.length : 'NO_INTERACTION';
  const player = scene.player;
  const camPos = new player.camera.position.constructor();
  scene.camera.getWorldPosition(camPos);
  return {
    interactableCount: count,
    labels: inter['interactables']?.map((i) => (typeof i.label === 'function' ? i.label() : i.label)) ?? [],
    rigPos: player.rig.position.toArray(),
    camWorldPos: camPos.toArray(),
    yaw: player.yaw,
    pitch: player.pitch,
    enabled: player.enabled,
  };
});
console.log(JSON.stringify(info, null, 2));

// Beside Pip (places.ts ROBOT_AT: -2.3, 38.4), turned to it.
await page.evaluate(() => {
  const scene = window.__DEBUG__?.engine.getCurrentScene();
  const V = scene.player.rig.position.constructor;
  scene.player.teleport(new V(-0.9, scene.land.groundAt(-0.9, 40.6), 40.6), 0.6);
});
await page.waitForTimeout(500);

const info2 = await page.evaluate(() => {
  const scene = window.__DEBUG__?.engine.getCurrentScene();
  const camPos = new scene.player.camera.position.constructor();
  scene.camera.getWorldPosition(camPos);
  return { rigPos: scene.player.rig.position.toArray(), camWorldPos: camPos.toArray() };
});
console.log('after teleport:', JSON.stringify(info2));

await page.keyboard.down('KeyE');
await page.waitForTimeout(150);
await page.keyboard.up('KeyE');
await page.waitForTimeout(400);

const speaker1 = await page.$eval('#dialogue-speaker', (el) => el.textContent).catch(() => null);
console.log('Pip speaker:', speaker1);
await page.keyboard.press('Escape');
await page.waitForTimeout(500);

// Beside Moss in the Root Hollow (ROBOT_AT: -42.8, -8.4), turned to it.
await page.evaluate(() => {
  const scene = window.__DEBUG__?.engine.getCurrentScene();
  const V = scene.player.rig.position.constructor;
  scene.player.teleport(new V(-41, scene.land.groundAt(-41, -6.4), -6.4), 0.73);
});
await page.waitForTimeout(800);
const promptBeforeMoss = await page.evaluate(() => document.getElementById('interact-prompt')?.textContent);
const promptVisibleBeforeMoss = await page.evaluate(() => document.getElementById('interact-prompt')?.classList.contains('visible'));
console.log('prompt before Moss E-press:', promptBeforeMoss, 'visible:', promptVisibleBeforeMoss);
const dialogueActive = await page.evaluate(() => document.querySelectorAll('.panel-overlay.visible').length);
console.log('visible overlays before Moss press:', dialogueActive);
await page.keyboard.down('KeyE');
await page.waitForTimeout(150);
await page.keyboard.up('KeyE');
await page.waitForTimeout(500);
const speaker2 = await page.$eval('#dialogue-speaker', (el) => el.textContent).catch(() => null);
console.log('Moss speaker:', speaker2);

await browser.close();
