// Holds the ship to its budgets (docs/DESIGN.md §7: 150 draw calls and 150k triangles on Performance, 350 and
// 300k on Quality) from everywhere, not only from the views in tools/perf-wake.mjs: the player stands on a 2 m
// grid over every zone, looks round in 24 steps, and each picture is left out of sight and drawn as in play,
// but small and off screen. That is 18,000 pictures in about four minutes on an Intel laptop, or in a third of
// that as three parts side by side. It counts; it does not time (tools/perf-wake.mjs does).
//
// It was written because the thirty views all fitted while 47 other places did not: from the arcade cabinet the
// Watch Room, Electrical and the Turret Bay show at once through their doorways (DECISIONS D-58). The doors that
// open by themselves stay shut here, so what shows through one of them is perf-wake's to measure. ORION's frame
// (D-65) is not in these counts: it goes when the player is moved, as they are here from view to view. In a view it
// is in it adds one call and eight hundred triangles. --beat=home counts it with the crew aboard.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/budget-scan.mjs [low | high] [1/3] [--beat=helmLog] [--zones=commons,watch]
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const BEAT = process.argv.find((a) => a.startsWith('--beat='))?.slice(7) ?? 'helmLog';
const ZONES = process.argv.find((a) => a.startsWith('--zones='))?.slice(8).split(',') ?? null;
const words = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const TIER = words[0] === 'high' ? 'high' : 'low';
const [PART, PARTS] = (words[1] ?? '1/1').split('/').map(Number);
const MOST = TIER === 'low' ? { calls: 150, triangles: 150_000 } : { calls: 350, triangles: 300_000 };
/** Metres between two places, and how far from a zone's walls the first stands. */
const GRID = 2;
const EDGE = 0.8;
const HEADINGS = 24;
const EYE = 1.7;

const browser = process.env.CDP ? await chromium.connectOverCDP(process.env.CDP) : await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome', args: ['--use-gl=angle', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
await page.goto(`${BASE}?beat=${BEAT}&tier=${TIER}&coach=off&seed=7`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free, undefined, { timeout: 300000, polling: 150 });

const places = await page.evaluate(
  async ({ part, parts, grid, edge, headings, eye, only }) => {
    const engine = window.__DEBUG__.engine;
    const scene = engine.getCurrentScene();
    const { renderer } = engine;
    const { info } = renderer;
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    scene.player.enabled = false;
    const draw = () => {
      renderer.setRenderTarget(engine.compileTarget);
      renderer.render(scene.scene, scene.camera);
      renderer.setRenderTarget(null);
      return [info.render.calls, info.render.triangles];
    };
    // What the picture effects add to a frame: a real one, less the same scene drawn alone.
    await frame();
    await frame();
    info.autoReset = false;
    info.reset();
    do await frame();
    while (!info.render.calls);
    const real = info.render.calls;
    info.autoReset = true;
    scene.cullBySight();
    const effects = real - draw()[0];

    const zones = Object.entries(scene.ship.zones).map(([id, { zone }]) => [id, zone]);
    // The Watch Room is not one of the built zones; its fore end is the window and the consoles.
    zones.push(['watch', { x0: -5.565, x1: 5.565, z0: -5, z1: 7.565 }]);
    const all = [];
    for (const [id, { x0, x1, z0, z1 }] of zones.filter(([id]) => !only || only.includes(id))) for (let x = x0 + edge; x <= x1 - edge + 0.1; x += grid) for (let z = z0 + edge; z <= z1 - edge + 0.1; z += grid) all.push([id, x, z]);
    const out = [];
    for (const [id, x, z] of all.filter((_, i) => i % parts === part - 1)) {
      // One the player was beside a moment ago would still be open.
      for (const door of scene.ship.autos.doors) door.slide = 0;
      const place = { at: `${id} (${x.toFixed(1)}, ${z.toFixed(1)})`, calls: 0, callsAt: 0, triangles: 0, trianglesAt: 0 };
      scene.player.rig.position.set(x, 0, z);
      scene.camera.position.set(0, eye, 0);
      scene.camera.rotation.set(0, 0, 0);
      for (let i = 0; i < headings; i++) {
        const heading = Math.round((i / headings) * 360);
        scene.player.yaw = scene.player.rig.rotation.y = (heading * Math.PI) / 180;
        scene.player.rig.updateMatrixWorld(true);
        scene.cullBySight();
        const [calls, triangles] = draw();
        if (calls + effects > place.calls) [place.calls, place.callsAt] = [calls + effects, heading];
        if (triangles > place.triangles) [place.triangles, place.trianglesAt] = [triangles, heading];
      }
      out.push(place);
      if (out.length % 8 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return out;
  },
  { part: PART, parts: PARTS, grid: GRID, edge: EDGE, headings: HEADINGS, eye: EYE, only: ZONES },
);
await browser.close();

let failed = 0;
for (const [what, unit] of [['calls', 'draw calls'], ['triangles', 'triangles']]) {
  const dearest = [...places].sort((a, b) => b[what] - a[what]);
  const over = dearest.filter((p) => p[what] > MOST[what]);
  if (over.length) failed++;
  console.log(`${over.length ? 'FAIL' : 'PASS'}  ${TIER}: at most ${MOST[what].toLocaleString('en')} ${unit} from every one of ${places.length} places${over.length ? `  — ${over.length} over` : ''}`);
  for (const p of dearest.slice(0, Math.max(5, Math.min(over.length, 20)))) console.log(`      ${Math.round(p[what]).toLocaleString('en').padStart(8)}  ${p.at} looking ${p[`${what}At`]}°`);
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
