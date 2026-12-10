// A quick look at the ship from named spots, while it is being built: stands the player at each
// spot given on the command line and saves a screenshot. The full tour is tools/capture-ship-tour.mjs.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/ship-probe.mjs <outDir> [--beat doorA] [--tier high] [--all] name:x:z:yaw:pitch[:eye] ...
//
// yaw and pitch are in degrees; yaw 0 looks at the bow (-Z), 90 to port (-X). --all draws every
// zone whatever is in view, and --hud keeps the HUD in the picture.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const outDir = args[0];
const beat = flag('beat', 'doorA');
const tier = flag('tier', 'high');
const all = args.includes('--all');
const shots = args.filter((a) => /^[\w-]+:-?[\d.]+:/.test(a)).map((a) => a.split(':').map((v, i) => (i ? Number(v) : v)));
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`${BASE}?beat=${beat}&tier=${tier}&coach=off`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 180000, polling: 250 });
await page.waitForTimeout(1500);
if (!args.includes('--hud')) await page.addStyleTag({ content: '#ui-root, .sound-button { visibility: hidden !important; }' });
if (all) await page.evaluate(() => (window.__DEBUG__.engine.getCurrentScene().showAll = true));
for (const [name, x, z, yaw, pitch, eye = 1.7] of shots) {
  const info = await page.evaluate(({ x, z, yaw, pitch, eye }) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const p = scene.player;
    p.enabled = false;
    p.rig.position.set(x, 0, z);
    p.yaw = (yaw * Math.PI) / 180;
    p.pitch = (pitch * Math.PI) / 180;
    p.rig.rotation.set(0, p.yaw, 0);
    scene.camera.position.set(0, eye, 0);
    scene.camera.rotation.set(p.pitch, 0, 0);
    // Every pass of a frame counted (the composer's among them), and the busiest of a few frames kept.
    const info = window.__DEBUG__.engine.renderer.info;
    return new Promise((resolve) => setTimeout(async () => {
      info.autoReset = false;
      let calls = 0;
      let tris = 0;
      for (let i = 0; i < 6; i++) {
        info.reset();
        await new Promise((res) => requestAnimationFrame(res));
        calls = Math.max(calls, info.render.calls);
        tris = Math.max(tris, info.render.triangles);
      }
      info.autoReset = true;
      resolve({ calls, tris, seen: [...scene.sight.visible].join(',') });
    }, 500));
  }, { x, z, yaw, pitch, eye });
  await page.screenshot({ path: join(outDir, `${name}.png`) });
  console.log(`shot ${name}  calls ${info.calls}  tris ${info.tris}  sees ${info.seen}`);
}
await browser.close();
if (errors.length) {
  console.log(`\n${errors.length} console error(s):\n  ${[...new Set(errors)].slice(0, 8).join('\n  ')}`);
  process.exitCode = 1;
}
