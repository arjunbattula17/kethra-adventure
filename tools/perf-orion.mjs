// What ORION's walking frame costs, measured (DESIGN §10.5 "Performance", against the budgets of §7):
//
//  1. The views tools/perf-wake.mjs holds the ship to (the last beat, the three locked doors open:
//     the most there is to draw), each turned a full circle and judged by its peak, as there: on a
//     build without the frame (--before, say master's), on this one with the frame out of sight,
//     and on this one with the frame stood in the very direction the view is heaviest. Draw calls
//     and triangles a frame, and what the renderer holds, on the Performance and Quality tiers.
//  2. What its whole update costs a frame while it follows a player walking about the Commons and
//     the port passage: on Performance with Chrome's processor throttle at 6× (the stand-in for a
//     school laptop, as in perf-wake), on Quality without.
//
//   npm run build && npx vite preview --port 4180 --strictPort        (this build)
//   node tools/perf-orion.mjs [--before=<a build without it>] [--after=<this build>] [--only=counts|cost] [--tier=low|high] [--views=<name,...>] [--scale=<pixel ratio>] [--software-gl]
//
// The counts are the renderer's own and are the same on any GPU, and at any --scale: the same view
// drawn in fewer pixels, for a machine that draws them in software. Frame times are not taken here:
// in a browser with no real GPU they say nothing of one, and with one they are perf-wake's to take.
import { chromium } from 'playwright';
import { portal } from '../src/ship/interior/shipLayout.ts';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=') ?? d;
const BEFORE = opt('before', '');
const AFTER = opt('after', process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/');
const ONLY = opt('only', '');
const TIER = opt('tier', '');
const SOFTWARE_GL = args.includes('--software-gl');
const SCALE = Number(opt('scale', 1));
const ONLY_VIEWS = opt('views', '').split(',').filter(Boolean);
const STEPS = 36;
const SHIP = () => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true;

/** DESIGN §7's budgets for the Wren inside, and the processor throttle perf-wake gives each tier. */
const TIERS = {
  low: { cpu: 6, calls: 150, tris: 150_000 },
  high: { cpu: 1, calls: 350, tris: 300_000 },
};

/** perf-wake's lit views of the ship that are stood in: name, x, z. */
const VIEWS = {
  watch: [0, 1.5],
  'watch-pass': [-3.2, 10.4],
  'commons-entry': [-3.2, 13.5],
  'commons-middle': [-13.2, 30],
  'commons-aft': [-15.2, 14],
  'fore-spine': [-15.2, 8],
  'fore-corridor': [-15.2, 2],
  'fore-corridor-port': [-29.2, 2],
  bridge: [-15.2, -4],
  'turret-bay': [-27, 8],
  'port-passage': [-29.2, 14],
  electrical: [-29.2, 22],
  'aft-spine': [-15.2, 44],
  cargo: [-15.2, 60],
  'port-engine': [-25.2, 58],
  'stbd-engine': [-5.2, 58],
  'port-link': [-25.2, 70],
  'stbd-link': [-5.2, 70],
  'drive-core': [-15.2, 70],
};

const views = Object.entries(VIEWS).filter(([name]) => ONLY_VIEWS.length === 0 || ONLY_VIEWS.includes(name));

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: [
    '--use-gl=angle',
    ...(SOFTWARE_GL ? ['--enable-unsafe-swiftshader'] : []),
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--autoplay-policy=no-user-gesture-required',
  ],
});

async function aboard(base, tier, cpu = 1) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: SCALE });
  const page = await context.newPage();
  if (cpu > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await page.goto(`${base}?beat=pilot&tier=${tier}&seed=7&coach=off`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(SHIP, undefined, { timeout: 900000, polling: 250 });
  // Five minutes with no input is the secret ending, and a slow machine takes longer than that
  // over these views: a mouse that moves nowhere, every few seconds, holds it off.
  await page.evaluate(() => setInterval(() => window.dispatchEvent(new MouseEvent('mousemove')), 5000));
  // The background lighting upgrade, begun 4 s after the scene arrives, done first (as in perf-wake).
  await page.waitForFunction(() => window.__DEBUG__.engine.preparing > 0 || window.__DEBUG__.engine.upgradedKinds.size > 0, undefined, { timeout: 5000, polling: 100 }).catch(() => {});
  await page.waitForFunction(() => window.__DEBUG__.engine.preparing === 0, undefined, { timeout: 900000, polling: 500 }).catch(() => {});
  await page.waitForTimeout(1500);
  return { context, page };
}

/**
 * Stands the player at a view and turns them a full circle, a step a frame. The frame, where
 * there is one, is first stood at `park`, or 3 m off along `toward` (a yaw). Gives the peak of
 * draw calls and of triangles over the turn, the yaw at which calls peaked, and in how many of
 * the turn's frames the frame was one of the things drawn.
 */
async function turn(page, x, z, { park = null, toward = null } = {}) {
  return page.evaluate(
    async ({ x, z, park, toward, steps }) => {
      const D = window.__DEBUG__;
      const scene = D.engine.getCurrentScene();
      const o = D.flow.orion;
      const player = scene.player;
      player.teleport({ x, y: 0, z, clone() { return this; } }, 0);
      player.rig.position.set(x, 0, z);
      player.pitch = 0;
      let stood = null;
      if (o) {
        if (park) o.mind.place(park[0], park[1], 0, true, true);
        else {
          // The nearest clear deck to 3 m off that way, in sight of the player.
          for (const d of [3, 2.5, 3.5, 2, 4, 1.6]) {
            for (const skew of [0, 0.15, -0.15, 0.3, -0.3]) {
              const px = x - Math.sin(toward + skew) * d;
              const pz = z - Math.cos(toward + skew) * d;
              if (stood === null && o.nav.roomAt(px, pz) >= 0 && o.nav.gapAt(px, pz) >= 0.6 && o.nav.sees(x, z, px, pz)) stood = [px, pz];
            }
          }
          if (stood === null) return null;
          o.mind.place(stood[0], stood[1], toward + Math.PI / 5, true, true);
        }
      }
      const frame = () => new Promise((res) => requestAnimationFrame(res));
      const info = D.engine.renderer.info;
      info.autoReset = false;
      for (let i = 0; i < 12; i++) await frame();
      const out = { calls: 0, tris: 0, yaw: 0, drawn: 0, stood };
      for (let i = 0; i < steps; i++) {
        const yaw = (i / steps) * Math.PI * 2;
        player.yaw = yaw;
        // Whole frames: the post chain draws several passes, and three resets its counts at each.
        info.reset();
        do await frame();
        while (info.render.calls === 0);
        if (info.render.calls > out.calls) {
          out.calls = info.render.calls;
          out.yaw = yaw;
        }
        out.tris = Math.max(out.tris, info.render.triangles);
        if (o?.body.mesh.visible) out.drawn++;
      }
      info.autoReset = true;
      return out;
    },
    { x, z, park, toward, steps: STEPS },
  );
}

/** Rooms off the ship's middle line (both engine rooms, the Watch Room, Electrical), to stand the frame in out of a view's sight. */
const AWAY = [[-25.2, 58], [-5.2, 58], [0, 1.5], [-29.2, 22]];

const held = (page) =>
  page.evaluate(() => {
    const info = window.__DEBUG__.engine.renderer.info;
    return { programs: info.programs.length, geometries: info.memory.geometries, textures: info.memory.textures };
  });

if (ONLY !== 'cost') console.log('\n--- 1. perf-wake’s views, each at its peak over a full turn: draw calls / triangles a frame');
const cell = (c) => (c ? `${c.calls} / ${(c.tris / 1000).toFixed(1)}k` : '-');
const lightsIn = (page) =>
  page.evaluate(() => {
    let n = 0;
    window.__DEBUG__.engine.getCurrentScene().scene.traverse((c) => {
      if (c.isLight) n++;
    });
    return n;
  });
const tiers = Object.keys(TIERS).filter((tier) => !TIER || tier === TIER);
for (const tier of ONLY === 'cost' ? [] : tiers) {
  const budget = TIERS[tier];
  // One page at a time: two drawing at once only slow each other.
  const without = {};
  let hb = null;
  let lightsBefore = null;
  if (BEFORE) {
    const before = await aboard(BEFORE, tier);
    for (const [name, [x, z]] of views) without[name] = await turn(before.page, x, z);
    hb = await held(before.page);
    lightsBefore = await lightsIn(before.page);
    await before.context.close();
  }
  const after = await aboard(AFTER, tier);
  console.log(`\n${tier} tier; budget ${budget.calls} draw calls, ${budget.tris / 1000}k triangles`);
  console.log(`| view | ${BEFORE ? 'without it | ' : ''}with it, out of sight | with it, where the view is heaviest | it adds | verdict |`);
  console.log(`|---|${BEFORE ? '---|' : ''}---|---|---|---|`);
  const most = { calls: 0, tris: 0 };
  const over = [];
  for (const [name, [x, z]] of views) {
    const a = without[name] ?? null;
    // Out of sight: the farthest of four rooms off the ship's middle line that no step of the turn draws it in.
    let b = null;
    for (const park of AWAY.slice().sort((p, q) => Math.hypot(q[0] - x, q[1] - z) - Math.hypot(p[0] - x, p[1] - z))) {
      b = await turn(after.page, x, z, { park });
      if (b.drawn === 0) break;
    }
    if (b.drawn > 0) throw new Error(`nowhere to stand the frame out of sight of the view ${name}`);
    const c = await turn(after.page, x, z, { toward: b.yaw });
    if (c === null || c.drawn === 0) throw new Error(`the frame could not be stood in the view ${name}`);
    most.calls = Math.max(most.calls, c.calls - b.calls);
    most.tris = Math.max(most.tris, c.tris - b.tris);
    const was = a ?? b;
    const inside = (v) => v.calls <= budget.calls && v.tris <= budget.tris;
    const verdict = inside(c) ? 'inside' : inside(was) ? 'OVER, and it was inside without it' : 'over, as it was without it';
    if (!inside(c)) over.push(`${name} (${verdict})`);
    console.log(`| ${name} | ${BEFORE ? `${cell(a)} | ` : ''}${cell(b)} | ${cell(c)} | ${c.calls - b.calls} / ${c.tris - b.tris} | ${verdict} |`);
  }
  console.log(`the most it adds to a view’s peak: ${most.calls} draw calls, ${most.tris} triangles`);
  console.log(over.length ? `over a budget: ${over.join(', ')}` : 'every view inside both budgets with the frame in it');
  const ha = await held(after.page);
  console.log(`held by the renderer after those views: ${hb ? `without it ${hb.programs} programs, ${hb.geometries} geometries, ${hb.textures} textures; ` : ''}with it ${ha.programs} programs, ${ha.geometries} geometries, ${ha.textures} textures`);
  const body = await after.page.evaluate(() => {
    const mesh = window.__DEBUG__.flow.orion.body.mesh;
    const g = mesh.geometry;
    let lights = 0;
    mesh.traverse((c) => {
      if (c.isLight) lights++;
    });
    return { triangles: (g.index ? g.index.count : g.attributes.position.count) / 3, vertices: g.attributes.position.count, materials: Array.isArray(mesh.material) ? mesh.material.length : 1, lights };
  });
  console.log(`its body: one mesh of ${body.triangles} triangles and ${body.vertices} vertices, ${body.materials} material, ${body.lights} lights of its own; lights in the scene ${lightsBefore === null ? '' : `without it ${lightsBefore}, `}with it ${await lightsIn(after.page)}`);
  await after.context.close();
}

if (ONLY !== 'counts') console.log('\n--- 2. its whole update, each frame, following a player who walks about');
const cp = portal('commonsPort');
const LOOP = [[-20, cp.centre + 3], [cp.at + 1.5, cp.centre], [cp.at - 2.5, cp.centre], [-31, cp.centre], [cp.at - 2.5, cp.centre], [cp.at + 1.5, cp.centre], [-20, cp.centre], [-12, 18], [-10.4, 25.6], [-9, 28.4], [-14, 31], [-20, 30]];
for (const tier of ONLY === 'counts' ? [] : tiers) {
  const { context, page } = await aboard(AFTER, tier, TIERS[tier].cpu);
  const out = await page.evaluate(
    ({ loop }) =>
      new Promise((done) => {
        const D = window.__DEBUG__;
        const scene = D.engine.getCurrentScene();
        const o = D.flow.orion;
        const player = scene.player.rig.position;
        scene.player.teleport({ x: -17, y: 0, z: 27, clone() { return this; } }, 0);
        player.set(-17, 0, 27);
        o.mind.place(-17, 24.8, 0, true, true);
        const cost = { standing: [], following: [] };
        const modes = {};
        const update = o.update;
        o.update = function (dt) {
          const t0 = performance.now();
          update.call(this, dt);
          const ms = performance.now() - t0;
          if (dt > 0) (o.mind.mode === 'following' ? cost.following : cost.standing).push(ms);
        };
        let clock = 0;
        let at = 0;
        let laps = 0;
        let asked = false;
        // The player is walked ahead of the frame's own update, as the game moves its player.
        scene.animated.unshift((_elapsed, dt) => {
          if (dt <= 0 || laps >= 2) return;
          clock += dt;
          modes[o.mind.mode] = (modes[o.mind.mode] ?? 0) + 1;
          if (clock < 4) return;
          if (!asked) {
            asked = true;
            if (o.mind.hail(o.senses)) o.mind.ask('with', o.senses);
          }
          if (clock < 6) return;
          let left = 3.8 * dt;
          while (left > 0 && laps < 2) {
            const [tx, tz] = loop[at];
            const d = Math.hypot(tx - player.x, tz - player.z);
            if (d <= left) {
              player.set(tx, 0, tz);
              left -= d;
              at = (at + 1) % loop.length;
              if (at === 0) laps++;
            } else {
              scene.player.yaw = Math.atan2(-(tx - player.x), -(tz - player.z));
              player.set(player.x + ((tx - player.x) * left) / d, 0, player.z + ((tz - player.z) * left) / d);
              left = 0;
            }
          }
          if (laps >= 2) {
            o.update = update;
            done({ cost, modes, seconds: clock });
          }
        });
      }),
    { loop: LOOP },
  );
  const stats = (list) => {
    const sorted = list.slice().sort((a, b) => a - b);
    const mean = list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
    return list.length ? `${mean.toFixed(3)} ms on average, ${sorted[Math.floor(sorted.length * 0.95)].toFixed(3)} ms at the 95th frame in a hundred, ${sorted[sorted.length - 1].toFixed(2)} ms at most, over ${list.length} frames` : 'no frames';
  };
  console.log(`\n${tier} tier, processor ${TIERS[tier].cpu}× slower: ${out.seconds.toFixed(0)} s of the game, frames in each mode ${JSON.stringify(out.modes)}`);
  console.log(`  following: ${stats(out.cost.following)}`);
  console.log(`  standing:  ${stats(out.cost.standing)}`);
  await context.close();
}

await browser.close();
