// Screenshots aboard the Wren from named standing spots, for looking at the rooms the redesign
// built (DECISIONS D-44): every wall of the cabin's aft end, the gunner room and the pilot room.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/capture-wake.mjs <outDir> [--beat doorA] [--tier high] [--only name,name] [--open A,B]
//
// Each shot stands the player at x, z (eye height 1.7 m unless given), turns them to yaw and pitch
// (degrees; yaw 0 looks at the console, 180 at the aft wall), waits for the picture to settle and
// saves <outDir>/<name>.png. --open slides the named doors open first and shows the rooms behind.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const outDir = args[0] && !args[0].startsWith('--') ? args[0] : 'renders/wake';
const beat = flag('beat', 'doorA');
const tier = flag('tier', 'high');
const only = flag('only', '')?.split(',').filter(Boolean) ?? [];
const open = flag('open', '')?.split(',').filter(Boolean) ?? [];
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';

/** name, x, z, yaw°, pitch°, eye height. */
const SHOTS = [
  ['cabin-from-console', 0, -3.0, 180, 0],
  ['cabin-aft-wide', 0, 1.5, 180, 4],
  ['cabin-door-a', -3, 4.6, 180, 2],
  ['cabin-door-b', 3, 4.6, 180, 2],
  ['cabin-box-a', -3.9, 5.9, 200, 0],
  ['cabin-box-b', 3.9, 5.9, 160, 0],
  ['cabin-centre-bay', 0, 4.2, 180, 6],
  ['cabin-aft-left-corner', 2.5, 5.2, 130, 4],
  ['cabin-aft-right-corner', -2.5, 5.2, 230, 4],
  ['cabin-to-console', 0, 4.5, 0, 0],
  ['gunner-from-door', -3, 9.3, 180, 0],
  ['gunner-left', -3, 11.2, 90, 0],
  ['gunner-right', -3, 11.2, 270, 0],
  ['gunner-back-to-door', -3, 12.4, 0, 0],
  ['gunner-up', -3, 11.0, 180, 50],
  ['gunner-seat-view', -3, 13.9, 180, 0, 1.32],
  ['gunner-seat-left', -3, 13.9, 250, 0, 1.32],
  ['gunner-seat-down', -3, 13.9, 180, -25, 1.32],
  ['pilot-from-door', 3, 9.3, 180, 0],
  ['pilot-left', 3, 11.0, 90, 0],
  ['pilot-right', 3, 11.0, 270, 0],
  ['pilot-back-to-door', 3, 12.0, 0, 0],
  ['pilot-up', 3, 10.8, 180, 50],
  ['pilot-seat-view', 3, 12.6, 180, -4, 1.26],
].filter((s) => !only.length || only.includes(s[0]));

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`${BASE}?beat=${beat}&tier=${tier}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 180000, polling: 250 });
await page.waitForTimeout(1500);
if (open.length) {
  await page.evaluate((ids) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    for (const id of ids) scene.aft.doors[id].door.open(true);
  }, open);
}
// The HUD is not the subject.
await page.addStyleTag({ content: '#ui-root { visibility: hidden !important; }' });
for (const [name, x, z, yaw, pitch, eye = 1.7] of SHOTS) {
  await page.evaluate(({ x, z, yaw, pitch, eye }) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const p = scene.player;
    p.enabled = false;
    p.rig.position.set(x, 0, z);
    p.yaw = (yaw * Math.PI) / 180;
    p.pitch = (pitch * Math.PI) / 180;
    p.rig.rotation.set(0, p.yaw, 0);
    scene.camera.position.set(0, eye, 0);
    scene.camera.rotation.set(p.pitch, 0, 0);
  }, { x, z, yaw, pitch, eye });
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(outDir, `${name}.png`) });
  console.log(`shot ${name}`);
}
await browser.close();
if (errors.length) {
  console.log(`\n${errors.length} console error(s):\n  ${[...new Set(errors)].slice(0, 8).join('\n  ')}`);
  process.exit(1);
}
