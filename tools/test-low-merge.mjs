// The Performance tier draws the ship's static meshes merged by material, and of each merged mesh
// only the parts in view (src/ship/interior/lowMerge.ts, DECISIONS D-54). Its promise is that
// nothing drawn changes: a part is left out only where no pixel of it could show. This holds it to
// that. From every zone, at every bearing and three tilts, one frame is drawn twice in the same
// instant, once as the game draws it and once with every part of every zone in sight switched on
// (what the other tiers draw: whole zones, by ZoneSight), and the two must be the same picture.
// It fails if in any view a patch of 3 x 3 pixels differs, or more than CRACK pixels in all, or if the
// merge is not there.
//
// Why not a single pixel: where two wall or ceiling panels of the kit meet there is, in places, a
// hairline gap one pixel wide, and the room behind shows through it as a dotted line when that room is
// drawn whole. That room's part behind the gap is not in view through any doorway, so here it is left
// out and the line is the dark behind the wall instead: 1 to 3 pixels in 5 of 22 spots (2026-12-12), and
// up to 35 strung along a ceiling's edge in 2 of 43 once what is above a doorway's head was left out too
// (2026-12-24). Anything a doorway shows is a patch, and mostly far bigger: before the rule that keeps
// parts touching a wall, a door frame left out was 100 to 1,400 pixels.
//
// Both ways the ship gets to that tier are tried: built for it (?tier=low), and built for Quality
// then brought down (what the start-up benchmark does on a slow machine). And Quality itself, where
// nothing is merged but single things that cannot be seen are left out the same way. `built`,
// `brought-down` or `quality` tries one of them, and `1/3` the first of every three places, so that
// parts can be run side by side: together they are over 7,500 pictures.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-low-merge.mjs [built | brought-down | quality] [1/3]
import { chromium } from 'playwright';
import { WAKE_SPOT } from '../src/ship/interior/shipLayout.ts';
import { settled } from './lib/browser.mjs';

const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
/** Where to stand (and how high, if not on the deck): every zone, the doorways the Watch Room is seen through, the middle of the big rooms. */
const SPOTS = {
  'the wake spot': [WAKE_SPOT.x, WAKE_SPOT.z],
  'the Watch Room, fore': [0, 1.5],
  'the Watch Room, middle': [0, 5],
  'inside the Watch Room door': [-2.2, 9],
  'the Watch Room passage': [-3.2, 10.4],
  'entering the Commons': [-3.2, 13.5],
  'the Commons, middle': [-13.2, 30],
  'the Commons, fore': [-15.2, 14],
  'the arcade cabinet': [-4.2, 28.2],
  'the Commons, by the water station': [-4, 31.5],
  'the Commons, middle, starboard': [-8.4, 28.8],
  'the Commons, aft port corner': [-23.5, 34.5],
  'the Commons, by the aft doorway': [-12.4, 34.8],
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
  'the port engine’s catwalk': [-33.9, 58, 4.72],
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
  // The two places that are not the Wren's (DECISIONS D-64).
  'the Meridian, inside its hatch': [84, 25],
  'the Meridian, its bridge': [84, 9],
  'the Anchorage, its lock': [122, 25],
  'the Anchorage, its hall': [122, 14],
  'the Deflectors': [-11.2, 5.4],
};
/** `--bearings=8` looks round in fewer steps and `--spots=commons,spine` stands only where a name holds one of those: for a machine that draws without a graphics card, where all of it takes hours. */
const opt = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const words = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const BEARINGS = Number(opt('bearings') ?? 24);
const ONLY = opt('spots')?.toLowerCase().split(',');
const TILTS = [0, -0.5, 0.5];
/** The most pixels of a 1024 x 576 view that may differ, all of them in hairlines: gaps between panels (see above). */
const CRACK = 48;

let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  — ${detail}`}`);
}

const browser = process.env.CDP ? await chromium.connectOverCDP(process.env.CDP) : await chromium.launch({
  channel: process.env.PW_CHANNEL || 'chrome',
  args: ['--use-gl=angle', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});

const [part, parts] = (words[1] ?? '1/1').split('/').map(Number);
const HERE = Object.entries(SPOTS).filter(([name]) => !ONLY || ONLY.some((word) => name.toLowerCase().includes(word))).filter((_, i) => i % parts === part - 1);

const WAYS = { built: ['built for the Performance tier', 'low'], 'brought-down': ['built for Quality, then brought down', 'high'], quality: ['on Quality, nothing merged', 'high'] };
for (const [how, tier] of WAYS[words[0]] ? [WAYS[words[0]]] : Object.values(WAYS)) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}?beat=helmLog&coach=off&tier=${tier}&seed=7`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free, undefined, { timeout: 240000, polling: 250 });
  // The room's full lighting programs first: a material whose program is not ready yet is not drawn, and
  // two pictures taken meanwhile differ by what finished compiling in between.
  await settled(page);
  const whole = how === WAYS.quality[0];
  if (tier !== 'low' && !whole) await page.evaluate(() => [...(window.__DEBUG__.engine.getCurrentScene().adaptToTier('low') ?? [])]);
  const merge = await page.evaluate(() => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const merge = scene.lowMerge ?? scene.apart;
    return merge ? { meshes: merge.merged.length, parts: merge.merged.reduce((sum, m) => sum + m.runs.length, 0), loose: merge.loose.length } : null;
  });
  check(`${how}: ${whole ? 'what can be seen is chosen thing by thing' : 'the merge is there'}`, merge !== null && (whole ? merge.meshes === 0 && merge.loose > 200 : merge.meshes > 10 && merge.parts > merge.meshes), JSON.stringify(merge));
  if (!merge) {
    await page.close();
    continue;
  }

  let views = 0;
  let leftOut = 0;
  const wrong = [];
  for (const [name, [x, z, y = 0]] of HERE) {
    const r = await page.evaluate(async ({ x, y, z, bearings, tilts, crack }) => {
      const engine = window.__DEBUG__.engine;
      const scene = engine.getCurrentScene();
      const renderer = engine.renderer;
      const gl = renderer.getContext();
      const frame = () => new Promise((res) => requestAnimationFrame(res));
      scene.player.rig.position.set(x, y, z);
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
      const other = new Uint8Array(w * h);
      const merge = scene.lowMerge ?? scene.apart;
      // What is left out for facing away, or for being a speck, is put back for the whole picture too.
      const flats = [...merge.merged.flatMap((m) => m.runs), ...merge.loose.flatMap((thing) => thing.parts)].filter((part) => part.flat).map((part) => [part, part.flat]);
      const sizes = merge.loose.map((thing) => [thing, thing.across]);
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
          for (const [part] of flats) part.flat = null;
          for (const [thing] of sizes) thing.across = Infinity;
          merge.update({ windows: whole, tops: new Map(), entries: new Map() }, scene.camera.getWorldPosition(scene.camera.position.clone()), 0, { intersectsBox: () => true });
          draw(everything);
          for (const [part, flat] of flats) part.flat = flat;
          for (const [thing, across] of sizes) thing.across = across;
          let differ = 0;
          for (let p = 0; p < asDrawn.length; p += 4) differ += other[p / 4] = asDrawn[p] !== everything[p] || asDrawn[p + 1] !== everything[p + 1] || asDrawn[p + 2] !== everything[p + 2] ? 1 : 0;
          let patch = false;
          if (differ >= 9) for (let i = w + 1; i < other.length - w - 1 && !patch; i++) patch = other[i] === 1 && [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1].every((d) => other[i + d] === 1);
          out.views++;
          out.leftOut += off;
          out.most = Math.max(out.most, differ);
          if (patch || differ > crack) out.wrong.push(`bearing ${Math.round((i / bearings) * 360)}, tilt ${tilt}: ${differ} pixels differ${patch ? ', in a patch' : ''}`);
        }
      }
      scene.player.pitch = 0;
      return out;
    }, { x, y, z, bearings: BEARINGS, tilts: TILTS, crack: CRACK });
    views += r.views;
    leftOut += r.leftOut;
    check(`${how}: from ${name}, every view is the same picture with the parts out of view left out as with its zones drawn whole (most pixels differing in a view: ${r.most})`, r.wrong.length === 0, r.wrong.slice(0, 4).join(' | '));
    if (r.wrong.length) wrong.push(name);
  }
  // Without this the check above would pass with nothing ever left out. Single things alone are fewer than merged parts.
  check(`${how}: parts were left out (${Math.round(leftOut / views)} a view on average, over ${views} views)`, leftOut / views > (whole ? 10 : 50));
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
