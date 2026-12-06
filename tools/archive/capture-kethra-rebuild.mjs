import { chromium } from 'playwright';

const baseUrl = process.argv[2] || 'http://localhost:5180';
const outDir = process.argv[3] || '.';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});

console.log('goto...');
await page.goto(baseUrl + '?skipIntro=1&unlockKethra=1', { waitUntil: 'domcontentloaded', timeout: 20000 });
console.log('goto done, waiting for gameState...');
await page.waitForFunction(() => !!window.__DEBUG__?.gameState, undefined, { timeout: 45000 });
console.log('gameState ready, traveling to kethra...');
await page.waitForTimeout(1500);

await page.evaluate(() => window.__DEBUG__.flow.debugGo('kethra'));
await page.waitForFunction(
  () => (window.__DEBUG__.engine.getCurrentScene?.()?.kind ?? window.__DEBUG__.engine.getCurrentScene?.()?.constructor.name) === 'KethraScene',
  undefined,
  { timeout: 60000 },
);
console.log('KethraScene active, settling...');
// A save's first arrival flies the camera down to the landing with the player held: end it, or
// the shots below would be frames of that flight.
await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().skipCinematic());
await page.waitForTimeout(3000);
console.log('starting shots...');

// Eye-level shot from standing on the land at (x, z).
async function shot(name, xz, yaw) {
  await page.evaluate(
    ({ xz, yaw }) => {
      const scene = window.__DEBUG__?.engine.getCurrentScene();
      scene.player.enabled = true;
      const V = scene.player.rig.position.constructor;
      scene.player.teleport(new V(xz[0], scene.land.groundAt(xz[0], xz[1]), xz[1]), yaw);
    },
    { xz, yaw },
  );
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${outDir}/${name}.png` });
}

// Elevated, pulled-back establishing shot: decouples the camera from the rig (rig only supplies
// XZ + yaw, and the land's height under it, since camY is above the ground there) so the framing
// clears close-range clutter/rocks instead of standing eye-level inside whatever landed nearby.
async function wideShot(name, rigXZ, yaw, camY, pitch, fov = 62) {
  await page.evaluate(
    ({ rigXZ, yaw, camY, pitch, fov }) => {
      const scene = window.__DEBUG__?.engine.getCurrentScene();
      scene.player.enabled = false;
      scene.player.rig.position.set(rigXZ[0], scene.land.groundAt(rigXZ[0], rigXZ[1]), rigXZ[1]);
      scene.player.rig.rotation.set(0, yaw, 0);
      scene.camera.position.set(0, camY, 0);
      scene.camera.rotation.set(pitch, 0, 0);
      scene.camera.fov = fov;
      scene.camera.updateProjectionMatrix();
    },
    { rigXZ, yaw, camY, pitch, fov },
  );
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${outDir}/${name}.png` });
}

// Places and headings from src/planets/kethra/places.ts and land.ts; yaw 0 looks north (-z).
await shot('01_landing_spawn', [0, 43], 0);
await wideShot('02_crossing_overview', [0, 15], 0, 6.5, -0.4);
await wideShot('03_root_hollow', [-36, 0], 1.35, 6, -0.4);
await wideShot('04_sluice_steps', [35, 1], -1.79, 6, -0.4);
await wideShot('05_stair_to_heart', [0, -6], 0, 6, 0.1);
await shot('06_heart_terrace', [0, -42], 0);
await wideShot('07_pond_and_still_tender', [-25, 19.5], 2.88, 5, -0.45);
await shot('08_call_stone_closeup', [0, -44.4], 0);

console.log('ERRORS:', JSON.stringify(errors));
console.log('done');
await browser.close();
