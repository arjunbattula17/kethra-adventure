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
// well, the Commons with the crew in it, the Meridian and the Anchorage, and every shot from outside the
// ship (DECISIONS D-64).
// Frame time is the interval between frames drawn with vsync on, so it cannot read under 16.7 ms on
// a 60 Hz display: the targets are p95 at or under 33 ms on Performance and 17 ms on Quality.
// Programs is how many shader programs the renderer holds once the view has been seen. "Over 50" is how
// many of the frames took longer than 50 ms, and the longest of them.
import { chromium } from 'playwright';
import { WAKE_SPOT } from '../src/ship/interior/shipLayout.ts';
import { settled } from './lib/browser.mjs';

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
// --lit-beat=pilot: the beat at which the ship is all lit and open, in a build from before the story (D-64), for a like-for-like "before".
const LIT = opt('lit-beat', 'helmLog');

/** name: [beat, x, z, starting yaw in degrees, what to do first]. */
const VIEWS = {
  'watch-dark': ['console', WAKE_SPOT.x, WAKE_SPOT.z, 0],
  watch: ['helmLog', 0, 1.5, 180],
  'watch-pass': ['helmLog', -3.2, 10.4, 180],
  'commons-dark': ['console', -13.2, 30, 0],
  'commons-entry': ['helmLog', -3.2, 13.5, 135],
  'commons-middle': ['helmLog', -13.2, 30, 0],
  'commons-aft': ['helmLog', -15.2, 14, 180],
  // From the arcade cabinet the Watch Room, Electrical and the Flight Bay all show at once through their doorways.
  'commons-arcade': ['helmLog', -4.2, 28.2, 0],
  // OFF-WATCH in attract mode, from in front of it and from the mess tables (DECISIONS D-55).
  'commons-arcade': ['helmLog', -4.2, 28.2, 270],
  'commons-mess': ['helmLog', -9.5, 26.5, 250],
  'fore-spine': ['helmLog', -15.2, 8, 0],
  'fore-corridor': ['helmLog', -15.2, 2, 90],
  'fore-corridor-port': ['helmLog', -29.2, 2, 270],
  bridge: ['helmLog', -15.2, -4, 180],
  'turret-bay': ['helmLog', -27, 8, 90],
  'port-passage': ['helmLog', -29.2, 14, 270],
  electrical: ['helmLog', -29.2, 22, 270],
  'aft-spine': ['helmLog', -15.2, 44, 0],
  cargo: ['helmLog', -15.2, 60, 0],
  'port-engine': ['helmLog', -25.2, 58, 270],
  'stbd-engine': ['helmLog', -5.2, 58, 90],
  'port-link': ['helmLog', -25.2, 70, 0],
  'stbd-link': ['helmLog', -5.2, 70, 0],
  'drive-core': ['helmLog', -15.2, 70, 0],
  // Behind the doors that open by themselves, just inside each: the room, and the hallway it opens from.
  'med-bay': ['helmLog', -18.2, 44, 90],
  'med-bay-capsules': ['helmLog', -26.4, 44, 90],
  security: ['helmLog', -12, 44, 270],
  'staff-room': ['helmLog', 0, 17, 270],
  'crew-quarters': ['helmLog', -26.4, 30.2, 90],
  survey: ['helmLog', 0, 26, 270],
  'life-support': ['helmLog', -34.4, 14, 90],
  comms: ['helmLog', -34.4, 2, 90],
  deflectors: ['helmLog', -11.2, 5.2, 180],
  // The crew: the last quiet night, and home.
  'commons-night': ['coffee', -11.35, 31.1, 0],
  'commons-home': ['home', -15.2, 20, 180],
  'med-bay-awake': ['plan', -20, 44, 90],
  // The run, with something burning and the red light going round.
  'commons-run': ['run2', -11.35, 31.1, 0],
  'electrical-run': ['run2', -26.2, 21.5, 90],
  // The two places that are not the Wren's.
  'meridian-hatch': ['wreck', 84, 25, 0],
  'meridian-berths': ['wreck', 84, 16, 0],
  'meridian-bridge': ['wreck', 84, 9, 0],
  'anchorage-lock': ['anchorage', 122, 25, 0],
  anchorage: ['anchorage', 122, 14, 0],
  // From outside: `shot:` and which (src/ship/outside/OutsideScene.ts), sampled through the whole of it.
  'out-adrift': ['pods', -15.2, 44, 0, 'shot:adrift'],
  'out-graveyard': ['pods', -15.2, 44, 0, 'shot:graveyard'],
  'out-crossing': ['pods', -15.2, 44, 0, 'shot:crossing'],
  'out-return': ['pods', -15.2, 44, 0, 'shot:return'],
  'out-dock': ['pods', -15.2, 44, 0, 'shot:dock'],
  'out-jump': ['pods', -15.2, 44, 0, 'shot:jump'],
  'out-relay': ['pods', -15.2, 44, 0, 'shot:relay'],
};
// --legacy measures the archived game's cabin the same way (git switch archive/full-game, build,
// serve it, and point BASE_URL at it): the like-for-like "before" for the cabin views.
const LEGACY = args.includes('--legacy');
const WANT = LEGACY ? ['cabin-lit'] : opt('views', Object.keys(VIEWS).join(',')).split(',');
/** docs/DESIGN.md §7: the Wren inside, and the space scenes for what is seen from outside. */
const BUDGET = { low: { ship: [150, 150_000], space: [80, 150_000] }, high: { ship: [350, 300_000], space: [160, 300_000] } };
// The brief gives the middle tier no budget of its own: it is held to Quality's.
BUDGET.medium = BUDGET.high;

// CDP=http://127.0.0.1:9333 uses a Chrome already running, whose shaders are compiled: for the counts. Frame times want one of their own.
const browser = process.env.CDP ? await chromium.connectOverCDP(process.env.CDP) : await chromium.launch({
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
    const [at, x, z, yaw, first] = VIEWS[name];
    const beat = at === 'helmLog' ? LIT : at;
    const cpu = tier === 'low' ? CPU_LOW : 1;
    const key = ONE_PAGE ? `${tier} ${beat}${first ? ' outside' : ''}` : null;
    const fresh = !key || key !== keptAt;
    if (fresh && kept) await kept.close();
    const page = fresh ? await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 }) : kept;
    kept = key ? page : null;
    keptAt = key;
    // Slowed from before the page loads, as a slow machine is: the game's start-up benchmark and its
    // runtime governor then settle where they would on one.
    if (fresh && cpu > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
    if (fresh) await page.goto(LEGACY ? `${BASE}?newGame=1&skipIntro=1&tier=${tier}&seed=7` : `${BASE}?beat=${beat}&tier=${tier}&seed=7`, { waitUntil: 'domcontentloaded' });
    if (fresh || !first) await page.waitForFunction((legacy) => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && (legacy || window.__DEBUG__.flow.director?.free), LEGACY, { timeout: 240000, polling: 250 });
    if (!first) await page.evaluate(({ x, z, yaw }) => {
      const p = window.__DEBUG__.engine.getCurrentScene().player;
      p.rig.position.set(x, 0, z);
      p.yaw = (yaw * Math.PI) / 180;
    }, { x, z, yaw });
    await page.waitForTimeout(500);
    if (first) {
      // Out of the ship, once what is outside has been made; the shot is held on until it has been measured.
      await page.evaluate(async (shot) => {
        const { flow, engine } = window.__DEBUG__;
        const now = engine.getCurrentScene();
        if (now.kind === 'OutsideScene') {
          now.strikeSet();
          now.cue(shot);
          now.rolling = true;
          return;
        }
        const { prep } = await flow.prepareOutside();
        await prep?.done;
        void flow.director.away(shot, () => {});
      }, first.slice(5));
      await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'OutsideScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 120000 });
      await page.evaluate(() => {
        const s = window.__DEBUG__.engine.getCurrentScene();
        s.end = () => {};
        if (s.showing === 'crossing' || s.showing === 'return') s.crossing.going = true;
      });
    }
    await settled(page);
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
      /** A shot from outside, put `k` of the way through. */
      const through = (k) => {
        if (scene.kind !== 'OutsideScene') return;
        if (scene.showing === 'crossing' || scene.showing === 'return') scene.crossing.sim.along = 396 * k;
        else scene.clock = (Number.isFinite(scene.shot.seconds) ? scene.shot.seconds : 20) * k;
      };
      const start = performance.now();
      for (let i = 0; ; i++) {
        if (sweep > 0) {
          if (i >= sweep) break;
          if (turns && scene.player) scene.player.yaw = from + (i / sweep) * Math.PI * 2;
          through(i / sweep);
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
        through(k);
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
    const [callBudget, triBudget] = BUDGET[tier][name.startsWith('out-') ? 'space' : 'ship'];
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
