// What each view of the game aboard costs (DECISIONS D-44, D-50), against docs/DESIGN.md §7 and the
// whole-ship brief's §7: draw calls and triangles per frame drawn (every post pass counted), and the
// time between frames while the view turns a full circle, on Performance with the processor slowed
// six times (the stand-in for a school laptop) and on Quality as this machine runs it. The peak over
// the turn is what a budget is held to: the worst way to face from that spot.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/perf-wake.mjs [--tiers=low,medium,high] [--cpu-low=6] [--seconds=6] [--sweep=24] [--views=cabin-dark,...] [--one-page]
//
// --one-page takes the views one after another in one page for each beat, instead of a fresh page for
// every view: the wait for the shaders to compile is then paid once, not thirty times, which on a laptop
// is half an hour. The counts are the same. The views that need something done first keep their own page.
//
// Views: every zone of the ship from a spot that sees the most of its neighbours, with all three
// locked doors open (the most there is to draw), the Watch Room and the Commons in the blackout as
// well, the flight to Kethra, and the last shot outside.
// Frame time is the interval between frames drawn with vsync on, so it cannot read under 16.7 ms on
// a 60 Hz display: the targets are p95 at or under 33 ms on Performance and 17 ms on Quality.
// Programs is how many shader programs the renderer holds once the view has been seen. "Over 50" is how
// many of the frames took longer than 50 ms, and the longest of them.
import { chromium } from 'playwright';
import { SEATS, WAKE_SPOT } from '../src/ship/interior/shipLayout.ts';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const TIERS = opt('tiers', 'low,high').split(',');
const CPU_LOW = Number(opt('cpu-low', 6));
const SECONDS = Number(opt('seconds', 6));
const ONE_PAGE = args.includes('--one-page');
// --sweep=N: instead of turning for --seconds, face N bearings in turn and count one drawn frame at
// each. The counts then do not depend on how fast the machine draws (on a software renderer a
// timed turn draws only a frame or two); frame times are still printed but mean little there.
const SWEEP = Number(opt('sweep', 0));

/** name: [beat, x, z, starting yaw in degrees, what to do first]. */
const VIEWS = {
  'watch-dark': ['console', WAKE_SPOT.x, WAKE_SPOT.z, 0],
  watch: ['pilot', 0, 1.5, 180],
  'watch-pass': ['pilot', -3.2, 10.4, 180],
  'commons-dark': ['console', -13.2, 30, 0],
  'commons-entry': ['pilot', -3.2, 13.5, 135],
  'commons-middle': ['pilot', -13.2, 30, 0],
  'commons-aft': ['pilot', -15.2, 14, 180],
  // From the arcade cabinet the Watch Room, Electrical and the Turret Bay all show at once through their doorways.
  'commons-arcade': ['pilot', -4.2, 28.2, 0],
  // OFF-WATCH in attract mode, from in front of it and from the mess tables (DECISIONS D-55).
  'commons-arcade': ['pilot', -4.2, 28.2, 270],
  'commons-mess': ['pilot', -9.5, 26.5, 250],
  'fore-spine': ['pilot', -15.2, 8, 0],
  'fore-corridor': ['pilot', -15.2, 2, 90],
  'fore-corridor-port': ['pilot', -29.2, 2, 270],
  bridge: ['pilot', -15.2, -4, 180],
  'turret-bay': ['pilot', -27, 8, 90],
  approach: ['flightSeat', SEATS.turret.stand.x, SEATS.turret.stand.z, 90, 'sit'],
  'port-passage': ['pilot', -29.2, 14, 270],
  electrical: ['pilot', -29.2, 22, 270],
  'aft-spine': ['pilot', -15.2, 44, 0],
  cargo: ['pilot', -15.2, 60, 0],
  'port-engine': ['pilot', -25.2, 58, 270],
  'stbd-engine': ['pilot', -5.2, 58, 90],
  'port-link': ['pilot', -25.2, 70, 0],
  'stbd-link': ['pilot', -5.2, 70, 0],
  'drive-core': ['pilot', -15.2, 70, 0],
  // Behind the doors that open by themselves, just inside each: the room, and the hallway it opens from.
  'med-bay': ['pilot', -18.2, 44, 90],
  'med-bay-capsules': ['pilot', -26.4, 44, 90],
  security: ['pilot', -12, 44, 270],
  'staff-room': ['pilot', 0, 17, 270],
  'crew-quarters': ['pilot', -26.4, 30.2, 90],
  survey: ['pilot', 0, 26, 270],
  'life-support': ['pilot', -34.4, 14, 90],
  comms: ['pilot', -34.4, 2, 90],
  deflectors: ['pilot', -11.2, 5.2, 180],
  outro: ['pilot', SEATS.helm.stand.x, SEATS.helm.stand.z, 0, 'helm'],
};
// --legacy measures the archived game's cabin the same way (git switch archive/full-game, build,
// serve it, and point BASE_URL at it): the like-for-like "before" for the cabin views.
const LEGACY = args.includes('--legacy');
const WANT = LEGACY ? ['cabin-lit'] : opt('views', Object.keys(VIEWS).join(',')).split(',');
/** docs/DESIGN.md §7: the Wren inside, and the space scenes for the flight and the last shot. */
const BUDGET = { low: { ship: [150, 150_000], space: [80, 150_000] }, high: { ship: [350, 300_000], space: [160, 300_000] } };
// The brief gives the middle tier no budget of its own: it is held to Quality's.
BUDGET.medium = BUDGET.high;

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || 'chrome',
  args: ['--use-gl=angle', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const rows = [];
// With --one-page, the page still open and what it is on. One at a time (two would slow each other), so
// the views go beat by beat, those that need a page of their own last.
let kept = null;
let keptAt = null;
if (ONE_PAGE) WANT.sort((a, b) => (VIEWS[a][4] ? 1 : 0) - (VIEWS[b][4] ? 1 : 0) || VIEWS[a][0].localeCompare(VIEWS[b][0]));
for (const tier of TIERS) {
  for (const name of WANT) {
    const [beat, x, z, yaw, first] = VIEWS[name];
    const cpu = tier === 'low' ? CPU_LOW : 1;
    const key = ONE_PAGE && !first ? `${tier} ${beat}` : null;
    const fresh = !key || key !== keptAt;
    if (fresh && kept) await kept.close();
    const page = fresh ? await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 }) : kept;
    kept = key ? page : null;
    keptAt = key;
    // Slowed from before the page loads, as a slow machine is: the game's start-up benchmark and its
    // runtime governor then settle where they would on one.
    if (fresh && cpu > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
    if (fresh) await page.goto(LEGACY ? `${BASE}?newGame=1&skipIntro=1&tier=${tier}&seed=7` : `${BASE}?beat=${beat}&tier=${tier}&seed=7`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction((legacy) => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && (legacy || window.__DEBUG__.flow.director?.free), LEGACY, { timeout: 240000, polling: 250 });
    // Five minutes with no key pressed plays the secret ending (IdleWatch.ts), and one page is open longer than that.
    await page.keyboard.press('ShiftLeft');
    await page.evaluate(({ x, z, yaw }) => {
      const p = window.__DEBUG__.engine.getCurrentScene().player;
      p.rig.position.set(x, 0, z);
      p.yaw = (yaw * Math.PI) / 180;
    }, { x, z, yaw });
    await page.waitForTimeout(500);
    if (first) {
      // Looking at the seat, a little down, so E takes it.
      const seat = first === 'sit' ? SEATS.turret : SEATS.helm;
      await page.evaluate(({ x, z }) => {
        const p = window.__DEBUG__.engine.getCurrentScene().player;
        const dx = x - p.rig.position.x;
        const dz = z - p.rig.position.z;
        p.yaw = Math.atan2(-dx, -dz);
        p.pitch = Math.atan2(1.0 - 1.7, Math.hypot(dx, dz));
      }, seat);
      await page.waitForTimeout(300);
      await page.keyboard.press('KeyE');
    }
    if (first === 'sit') {
      await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'ApproachScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 120000 });
      // Past half way, where the rocks are thick: nobody steers, so the hull is kept whole on the way there.
      await page.evaluate(() => {
        const { sim } = window.__DEBUG__.engine.getCurrentScene();
        setInterval(() => (sim.hull = sim.cfg.HITS), 200);
      });
      await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene().sim?.progress > 0.5, undefined, { timeout: 600000, polling: 250 });
    }
    if (first === 'helm') await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'WakeOutroScene', undefined, { timeout: 40000 });
    // The background lighting upgrade and anything else the engine does on arrival, done first. The
    // upgrade starts 4 s after the scene arrives: a view reached sooner than that (the dark room, which
    // has no intro to sit through) was being measured while it ran, at the 30 fps the Performance tier
    // holds meanwhile. So first it has to have begun or finished, or 5 s have to pass without one.
    await page.waitForFunction(() => window.__DEBUG__.engine.preparing > 0 || window.__DEBUG__.engine.upgradedKinds.size > 0, undefined, { timeout: 5000, polling: 100 }).catch(() => {});
    await page.waitForFunction(() => window.__DEBUG__.engine.preparing === 0, undefined, { timeout: 600000, polling: 500 }).catch(() => {});
    await page.waitForTimeout(1500);
    const turns = !first;
    const r = await page.evaluate(async ({ seconds, turns, sweep }) => {
      const engine = window.__DEBUG__.engine;
      const scene = engine.getCurrentScene();
      const info = engine.renderer.info;
      info.autoReset = false;
      info.reset();
      const from = scene.player?.yaw ?? 0;
      let calls = 0;
      let tris = 0;
      let maxCalls = 0;
      let maxTris = 0;
      let drawn = 0;
      const deltas = [];
      let last = null;
      const start = performance.now();
      for (let i = 0; ; i++) {
        if (sweep > 0) {
          if (i >= sweep) break;
          if (turns && scene.player) scene.player.yaw = from + (i / sweep) * Math.PI * 2;
          // One frame to take the new bearing, then the one counted.
          await new Promise((res) => requestAnimationFrame(res));
          info.reset();
          await new Promise((res) => requestAnimationFrame(res));
          const now = performance.now();
          if (info.render.calls === 0) continue;
          if (last !== null) deltas.push(now - last);
          last = now;
          drawn++;
          calls += info.render.calls;
          tris += info.render.triangles;
          maxCalls = Math.max(maxCalls, info.render.calls);
          maxTris = Math.max(maxTris, info.render.triangles);
          info.reset();
          continue;
        }
        await new Promise((res) => requestAnimationFrame(res));
        const now = performance.now();
        const k = (now - start) / (seconds * 1000);
        if (k >= 1) break;
        // A full circle over the sample, so the view is judged from every side, not the way it faced.
        if (turns && scene.player) scene.player.yaw = from + k * Math.PI * 2;
        if (info.render.calls === 0) continue;
        if (last !== null) deltas.push(now - last);
        last = now;
        drawn++;
        calls += info.render.calls;
        tris += info.render.triangles;
        maxCalls = Math.max(maxCalls, info.render.calls);
        maxTris = Math.max(maxTris, info.render.triangles);
        info.reset();
      }
      info.autoReset = true;
      deltas.sort((a, b) => a - b);
      const q = (p) => deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * p))] ?? 0;
      const pacing = engine.getPacingState();
      return { calls: calls / drawn, tris: tris / drawn, maxCalls, maxTris, p50: q(0.5), p95: q(0.95), max: q(1), over50: deltas.filter((d) => d > 50).length, frames: drawn, programs: info.programs?.length ?? 0, scale: pacing.renderScale, capped: pacing.capped };
    }, { seconds: SECONDS, turns, sweep: SWEEP });
    if (!key) await page.close();
    const [callBudget, triBudget] = BUDGET[tier][name === 'outro' || name === 'approach' ? 'space' : 'ship'];
    const target = tier === 'low' ? 33.4 : 17.4;
    rows.push({ tier, name, cpu, ...r, callBudget, triBudget, target });
    console.log(
      `${tier.padEnd(5)} ${name.padEnd(17)} calls ${r.calls.toFixed(0).padStart(4)} (peak ${String(r.maxCalls).padStart(4)}, budget ${callBudget})  tris ${(r.tris / 1000).toFixed(0).padStart(4)}k (peak ${(r.maxTris / 1000).toFixed(0)}k, budget ${triBudget / 1000}k)  ` +
        `p50 ${r.p50.toFixed(1).padStart(5)} ms  p95 ${r.p95.toFixed(1).padStart(5)} ms (target ${target.toFixed(0)}, cpu x${cpu}${r.capped ? ', capped at 30' : ''}${r.scale < 1 ? `, scale ${r.scale}` : ''})  over 50 ms ${String(r.over50).padStart(3)}/${r.frames} (max ${r.max.toFixed(0)})  programs ${r.programs}`,
    );
  }
}
await browser.close();
const over = rows.filter((r) => r.maxCalls > r.callBudget || r.maxTris > r.triBudget || r.p95 > r.target);
console.log(over.length ? `\n${over.length} view(s) over a budget or a frame-time target: ${over.map((r) => `${r.tier}/${r.name}`).join(', ')}` : '\nevery view inside its budgets and frame-time targets');
process.exit(over.length ? 1 : 0);
