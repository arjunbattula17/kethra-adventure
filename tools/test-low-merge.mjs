// The Performance tier draws the ship's static meshes merged by material, and of each merged mesh
// only the parts in view (src/ship/interior/lowMerge.ts, DECISIONS D-54). Its promise is that
// nothing drawn changes: a part is left out only where no pixel of it could show. This holds it to
// that. From every zone, at every bearing and three tilts, one frame is drawn twice in the same
// instant, once as the game draws it and once with every part of every zone in sight switched on
// (what the other tiers draw: whole zones, by ZoneSight), and the two must be the same picture.
// It fails if any view differs by more than CRACK pixels, or if the merge is not there.
//
// Why not zero: where two wall or ceiling panels of the kit meet there is, in places, a hairline
// gap one pixel wide, and the room behind shows through it as a single pixel when that room is
// drawn whole. That room's part behind the gap is not in view through any doorway, so here it is
// left out and the pixel is the dark behind the wall instead. 1 to 3 such pixels were found in 5 of
// the 22 spots (2026-12-12). Anything a doorway shows is far more than that: before the rule that
// keeps parts touching a wall, a door frame left out was 100 to 1,400 pixels.
//
// Both ways the ship gets to that tier are tried: built for it (?tier=low), and built for Quality
// then brought down (what the start-up benchmark does on a slow machine). `built` or `brought-down`
// tries one of them, so the two can be run side by side: together they are over 4,000 pictures.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-low-merge.mjs [built | brought-down]
import { chromium } from 'playwright';
import { WAKE_SPOT } from '../src/ship/interior/shipLayout.ts';

const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
/** Where to stand: every zone, the doorways the Watch Room is seen through, and the middle of the big rooms. */
const SPOTS = {
  'the wake spot': [WAKE_SPOT.x, WAKE_SPOT.z],
  'the Watch Room, fore': [0, 1.5],
  'the Watch Room, middle': [0, 5],
  'inside the Watch Room door': [-2.2, 9],
  'the Watch Room passage': [-3.2, 10.4],
  'entering the Commons': [-3.2, 13.5],
  'the Commons, middle': [-13.2, 30],
  'the Commons, fore': [-15.2, 14],
  'the fore spine': [-15.2, 8],
  'the fore corridor': [-15.2, 2],
  'the fore corridor, port end': [-29.2, 2],
  'the Bridge': [-15.2, -4],
  'the Turret Bay': [-27, 8],
  'the port passage': [-29.2, 14],
  Electrical: [-29.2, 22],
  'the aft spine': [-15.2, 44],
  'the hold': [-15.2, 60],
  'the port engine room': [-25.2, 58],
  'the starboard engine room': [-5.2, 58],
  'the port engine’s far walkway': [-36.5, 58],
  'the port link': [-25.2, 70],
  'the starboard link': [-5.2, 70],
  'the drive core': [-15.2, 70],
  // Behind the doors that open by themselves: just inside each, where the hallway shows as well, and further in.
  'the Med Bay, at its door': [-18.4, 44],
  'the Med Bay, middle': [-24.5, 44.5],
  Security: [-11.8, 44],
  'the Staff Room': [0.2, 17],
  'the Crew Quarters': [-26.6, 30.2],
  'a cabin': [-32.2, 33.4],
  'the Survey Office': [0.2, 26],
  'Life Support': [-34.6, 14],
  Comms: [-34.6, 2],
  'the Deflectors': [-11.2, 5.4],
};
const BEARINGS = 24;
const TILTS = [0, -0.5, 0.5];
/** The most pixels of a 1024 x 576 view that may differ: hairline gaps between panels (see above). */
const CRACK = 4;

let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  — ${detail}`}`);
}

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || 'chrome',
  args: ['--use-gl=angle', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});

const WAYS = { built: ['built for the Performance tier', 'low'], 'brought-down': ['built for Quality, then brought down', 'high'] };
for (const [how, tier] of WAYS[process.argv[2]] ? [WAYS[process.argv[2]]] : Object.values(WAYS)) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}?beat=pilot&tier=${tier}&seed=7`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free, undefined, { timeout: 240000, polling: 250 });
  // The engine compiles the room's full lighting programs in the background a few seconds after it
  // arrives, and a material whose program is not ready yet is not drawn: two pictures taken then
  // differ by what finished compiling in between.
  await page.waitForTimeout(6000);
  await page.waitForFunction(() => window.__DEBUG__.engine.preparing === 0, undefined, { timeout: 600000, polling: 500 });
  if (tier !== 'low') await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().adaptToTier('low'));
  const merge = await page.evaluate(() => {
    const merge = window.__DEBUG__.engine.getCurrentScene().lowMerge;
    return merge ? { meshes: merge.merged.length, parts: merge.merged.reduce((sum, m) => sum + m.runs.length, 0), loose: merge.loose.length } : null;
  });
  check(`${how}: the merge is there`, merge !== null && merge.meshes > 10 && merge.parts > merge.meshes, JSON.stringify(merge));
  if (!merge) {
    await page.close();
    continue;
  }

  let views = 0;
  let leftOut = 0;
  const wrong = [];
  for (const [name, [x, z]] of Object.entries(SPOTS)) {
    // Five minutes with no key pressed plays the secret ending (IdleWatch.ts), and this takes longer.
    await page.keyboard.press('ShiftLeft');
    const r = await page.evaluate(async ({ x, z, bearings, tilts, crack }) => {
      const engine = window.__DEBUG__.engine;
      const scene = engine.getCurrentScene();
      const renderer = engine.renderer;
      const gl = renderer.getContext();
      const frame = () => new Promise((res) => requestAnimationFrame(res));
      scene.player.rig.position.set(x, 0, z);
      await frame();
      await frame();
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      // The game's canvas has no depth buffer (it draws through its own targets): a copy of the
      // target the game draws the scene into, with 8-bit colour so it can be read back as bytes.
      if (!window.__mergeTarget) {
        const target = engine.postFx.composer.renderTarget1.clone();
        target.texture.type = 1009;
        target.samples = 0;
        target.setSize(w, h);
        window.__mergeTarget = target;
      }
      const target = window.__mergeTarget;
      const draw = (into) => {
        renderer.setRenderTarget(target);
        renderer.clear();
        renderer.render(scene.scene, scene.camera);
        renderer.readRenderTargetPixels(target, 0, 0, w, h, into);
        renderer.setRenderTarget(null);
      };
      const asDrawn = new Uint8Array(w * h * 4);
      const everything = new Uint8Array(w * h * 4);
      const merge = scene.lowMerge;
      const out = { views: 0, leftOut: 0, most: 0, wrong: [] };
      for (const tilt of tilts) {
        for (let i = 0; i < bearings; i++) {
          scene.player.yaw = (i / bearings) * Math.PI * 2;
          scene.player.pitch = tilt;
          // Two frames: the player's turn reaches the camera, then the scene leaves out what is not in view.
          await frame();
          await frame();
          let off = 0;
          for (const merged of merge.merged) for (const run of merged.runs) if (!run.on) off++;
          for (const thing of merge.loose) if (!thing.on) off++;
          draw(asDrawn);
          // Every zone in sight seen all round, and a view that holds everything. From where the eye is:
          // the small parts of a room meant to be seen from near by (an owner's `within`) go by distance.
          const whole = new Map([...scene.sight.windows.keys()].map((zone) => [zone, [-Math.PI, Math.PI]]));
          merge.update(whole, x, z, 0, { intersectsSphere: () => true });
          draw(everything);
          let differ = 0;
          for (let p = 0; p < asDrawn.length; p += 4) if (asDrawn[p] !== everything[p] || asDrawn[p + 1] !== everything[p + 1] || asDrawn[p + 2] !== everything[p + 2]) differ++;
          out.views++;
          out.leftOut += off;
          out.most = Math.max(out.most, differ);
          if (differ > crack) out.wrong.push(`bearing ${Math.round((i / bearings) * 360)}, tilt ${tilt}: ${differ} pixels differ`);
        }
      }
      scene.player.pitch = 0;
      return out;
    }, { x, z, bearings: BEARINGS, tilts: TILTS, crack: CRACK });
    views += r.views;
    leftOut += r.leftOut;
    check(`${how}: from ${name}, every view is the same picture with the parts out of view left out as with its zones drawn whole (most pixels differing in a view: ${r.most})`, r.wrong.length === 0, r.wrong.slice(0, 4).join(' | '));
    if (r.wrong.length) wrong.push(name);
  }
  // Without this the check above would pass with nothing ever left out.
  check(`${how}: parts were left out (${Math.round(leftOut / views)} a view on average, over ${views} views)`, leftOut / views > 50);
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
