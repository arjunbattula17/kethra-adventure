// Art-direction viewfinder: boots a scene at the high tier on the real GPU and takes screenshots
// from named camera positions, for checking a visual change against STYLE_BIBLE.md.
//
//   npx vite            (dev server, or pass the preview URL)
//   node tools/look.mjs <scene> <outDir> [baseUrl]
//   scene: kethra | vessek | ship
//
// Shots are [name, x, y, z, yaw, pitch]; teleport sets feet position, the camera sits at eye height.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [SCENE = 'kethra', OUT = 'renders/look', BASE = 'http://localhost:5173/kethra-adventure/'] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });

const SHOTS = {
  // Feet heights are the land's (land.ts SITES); a shot a little off its ground settles onto it.
  kethra: [
    ['arrival', 0, 0.4, 43, 0, 0],
    ['pip-close', -0.9, 0.4, 40.6, 0.6, -0.05],
    ['crossing', 0, 0.4, 14, 0, 0.03],
    ['moss-close', -41, -0.5, -6.4, 0.73, -0.05],
    ['root-loom', -45.2, -0.6, -1.5, 1.2, -0.15],
    ['tally-close', 37.6, 1.3, -2.2, -0.79, -0.05],
    ['sluice-board', 43, 1.4, 0.4, 2.95, -0.35],
    ['stair', 0, 0.5, -8, 0, 0.18],
    ['vesper-close', -2.7, 7, -43.4, 0.73, -0.05],
    ['heart', 0, 7, -42, 0, 0.08],
  ],
  vessek: [
    ['arrival', 2, 0, 9.4, 0, 0],
    ['concourse', 0, 0, 5, 0.2, -0.05],
    ['varro', -1.6, 0, 0.8, 0.5, -0.08],
    ['dace', -3.2, 0, 5.6, 1.4, -0.08],
    ['gauge', 5, 0, -8.6, 0, 0.1],
    ['school', -13.2, 0, 6, 1.57, 0],
    ['tanker', -1, 0, -18, 0, 0.05],
    ['junction', 14, 0, -24, -2.3, 0],
    ['windows', 3, 0, 1, -1.57, 0.02],
  ],
  ship: [['spawn', 0, 0, 4, 0, 0]],
};

const browser = await chromium.launch({
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const flags = SCENE === 'vessek' ? '&unlockVessek=1' : '';
await page.goto(`${BASE}?skipIntro=1&unlockKethra=1&newGame=1&tier=high${flags}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene', undefined, { timeout: 240000, polling: 500 });
const kind = { kethra: 'KethraScene', vessek: 'VessekScene', ship: 'ShipInteriorScene' }[SCENE];
if (SCENE !== 'ship') {
  await page.evaluate((s) => window.__DEBUG__.flow.debugGo(s), SCENE);
  await page.waitForFunction((k) => window.__DEBUG__?.engine.getCurrentScene()?.kind === k, kind, { timeout: 240000, polling: 500 });
}
// A new save's first arrival on Kethra flies the camera down with the player held: end it, so the
// shots are from where the player is put.
if (SCENE === 'kethra') await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().skipCinematic());
await page.waitForTimeout(4000);
await page.evaluate(() => document.getElementById('ui-root')?.style.setProperty('visibility', 'hidden'));
for (const [name, x, y, z, yaw, pitch] of SHOTS[SCENE]) {
  await page.evaluate(({ x, y, z, yaw, pitch }) => {
    const s = window.__DEBUG__?.engine.getCurrentScene();
    s.player.teleport(new s.player.rig.position.constructor(x, y, z), yaw);
    s.player.pitch = pitch;
  }, { x, y, z, yaw, pitch });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}
console.log('captured', OUT, errors.length ? errors : 'no errors');
await browser.close();
