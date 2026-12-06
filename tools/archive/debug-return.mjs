import { chromium } from 'playwright';

const baseUrl = process.argv[2] || 'http://localhost:5180';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
// ?jump=kethra goes straight to the grove: emitting galaxy:travel_to starts the whole trip now
// (First light, the cruise, the canopy descent), which a fixed wait never sat through.
await page.goto(baseUrl + '?skipIntro=1&newGame=1&unlockKethra=1&jump=kethra', { waitUntil: 'load' });
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'KethraScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 240000 });
// The first arrival flies the camera down with the player held, and no prompt is offered meanwhile.
await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().skipCinematic());
await page.waitForTimeout(3500);

// On the landing beside the skiff (its pad is at 3.4, 47), turned to it: "Return to Ship".
await page.evaluate(() => {
  const scene = window.__DEBUG__?.engine.getCurrentScene();
  const V = scene.player.rig.position.constructor;
  scene.player.teleport(new V(1, scene.land.groundAt(1, 45.6), 45.6), -2.1);
});
await page.waitForTimeout(800);
await page.keyboard.down('KeyE');
await page.waitForTimeout(150);
await page.keyboard.up('KeyE');
await page.waitForTimeout(3000);

const objective = await page.$eval('#objective-text', (el) => el.textContent).catch(() => null);
console.log('Objective after return:', objective);
await browser.close();
