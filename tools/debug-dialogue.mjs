import { chromium } from 'playwright';

const baseUrl = process.argv[2] || 'http://localhost:5180';
// ?jump=kethra goes straight to the grove: emitting galaxy:travel_to starts the whole trip now
// (First light, the cruise, the canopy descent), which a fixed wait never sat through.
const url = baseUrl + '?skipIntro=1&newGame=1&unlockKethra=1&jump=kethra';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'KethraScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 240000 });
// The first arrival flies the camera down with the player held, and no prompt is offered meanwhile.
await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().skipCinematic());
await page.waitForTimeout(2500);

/** Stands on the land at (x, z), turned to `yaw`. */
async function teleport(x, z, yaw) {
  await page.evaluate(({ x, z, yaw }) => {
    const scene = window.__DEBUG__?.engine.getCurrentScene();
    const V = scene.player.rig.position.constructor;
    scene.player.teleport(new V(x, scene.land.groundAt(x, z), z), yaw);
  }, { x, z, yaw });
  await page.waitForTimeout(150);
}

// Beside Pip (places.ts ROBOT_AT: -2.3, 38.4), turned to it.
await teleport(-0.9, 40.6, 0.6);
await page.keyboard.down('KeyE');
await page.waitForTimeout(120);
await page.keyboard.up('KeyE');
await page.waitForTimeout(400);

console.log('panel visible after E:', await page.evaluate(() => !!document.querySelector('.panel-overlay.visible')));
console.log('speaker:', await page.$eval('#dialogue-speaker', (el) => el.textContent).catch(() => 'NONE'));

await page.keyboard.press('Escape');
await page.waitForTimeout(400);
console.log('panel visible after Escape:', await page.evaluate(() => !!document.querySelector('.panel-overlay.visible')));
console.log('PanelManager.isOpen:', await page.evaluate(() => document.getElementById('ui-root')?.querySelector('.panel-overlay')?.classList.contains('visible')));

// Beside Moss in the Root Hollow (ROBOT_AT: -42.8, -8.4), turned to it.
await teleport(-41, -6.4, 0.73);
console.log('player pos after teleport:', await page.evaluate(() => window.__DEBUG__?.engine.getCurrentScene().player.rig.position.toArray()));

await page.keyboard.down('KeyE');
await page.waitForTimeout(120);
await page.keyboard.up('KeyE');
await page.waitForTimeout(400);
console.log('panel visible after 2nd E:', await page.evaluate(() => !!document.querySelector('.panel-overlay.visible')));
console.log('speaker 2nd:', await page.$eval('#dialogue-speaker', (el) => el.textContent).catch(() => 'NONE'));

await browser.close();
