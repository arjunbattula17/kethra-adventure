// What each zone of the ship is made of once it is batched: meshes (each is a draw call when its
// zone is in view, two on the tiers with a second scene pass), triangles, and meshes per material.
//
//   node tools/ship-count.mjs [high|low]        (BASE_URL as for the other tools; default the preview on 4180)
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`${process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/'}?beat=doorA&tier=${process.argv[2] ?? 'high'}&coach=off`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 180000, polling: 250 });
await page.waitForTimeout(1000);
const out = await page.evaluate(() => {
  const scene = window.__DEBUG__.engine.getCurrentScene();
  const rows = [];
  for (const child of scene.scene.children) {
    let meshes = 0, tris = 0; const mats = new Map();
    child.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) { meshes++; const g = o.geometry; const n = g ? (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3 : 0; tris += n * (o.isInstancedMesh ? o.count : 1); const m = Array.isArray(o.material) ? o.material.length : 1; const k = (Array.isArray(o.material) ? o.material[0] : o.material)?.name || (Array.isArray(o.material) ? o.material[0] : o.material)?.type; mats.set(k, (mats.get(k) ?? 0) + m); } });
    if (meshes) rows.push(`${(child.name || child.type).padEnd(22)} meshes ${String(meshes).padStart(4)}  tris ${String(Math.round(tris)).padStart(7)}  ${[...mats].map(([k, v]) => k + ":" + v).join(" ")}`);
  }
  return rows.join('\n');
});
console.log(out);
await browser.close();
