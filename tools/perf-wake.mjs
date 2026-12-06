// What each view of the game aboard costs (DECISIONS D-44), against docs/DESIGN.md §7: draw calls
// and triangles per frame drawn (every post pass counted), and the time between frames while the
// view turns a full circle, on Performance with the processor slowed six times (the stand-in for a
// school laptop) and on Quality as this machine runs it.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/perf-wake.mjs [--tiers=low,high] [--cpu-low=6] [--seconds=6] [--views=cabin-dark,...]
//
// Views: the cabin in the dark, the cabin lit with both doors shut, the cabin with both rooms open,
// the gunner room, the turret with Clearance running, the pilot room, and the last shot outside.
// Frame time is the interval between frames drawn with vsync on, so it cannot read under 16.7 ms on
// a 60 Hz display: the targets are p95 at or under 33 ms on Performance and 17 ms on Quality.
// Programs is how many shader programs the renderer holds once the view has been seen.
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const TIERS = opt('tiers', 'low,high').split(',');
const CPU_LOW = Number(opt('cpu-low', 6));
const SECONDS = Number(opt('seconds', 6));

/** name: [beat, x, z, starting yaw in degrees, what to do first]. */
const VIEWS = {
  'cabin-dark': ['console', 0.4, 0.6, 0],
  'cabin-lit': ['doorA', 0, 1.5, 180],
  'cabin-rooms-open': ['pilot', 0, 3.5, 180],
  'gunner-room': ['gunner', -3, 10.8, 180],
  turret: ['gunner', -3, 12.5, 180, 'sit'],
  'pilot-room': ['pilot', 3, 10.8, 180],
  outro: ['pilot', 3, 11.3, 180, 'helm'],
};
// --legacy measures the archived game's cabin the same way (git switch archive/full-game, build,
// serve it, and point BASE_URL at it): the like-for-like "before" for the cabin views.
const LEGACY = args.includes('--legacy');
const WANT = LEGACY ? ['cabin-lit'] : opt('views', Object.keys(VIEWS).join(',')).split(',');
/** docs/DESIGN.md §7: the Wren inside, and the space scenes for the last shot. */
const BUDGET = { low: { ship: [150, 150_000], space: [80, 150_000] }, high: { ship: [350, 300_000], space: [160, 300_000] } };

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || 'chrome',
  args: ['--use-gl=angle', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const rows = [];
for (const tier of TIERS) {
  for (const name of WANT) {
    const [beat, x, z, yaw, first] = VIEWS[name];
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
    const cpu = tier === 'low' ? CPU_LOW : 1;
    // Slowed from before the page loads, as a slow machine is: the game's start-up benchmark and its
    // runtime governor then settle where they would on one.
    if (cpu > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await page.goto(LEGACY ? `${BASE}?newGame=1&skipIntro=1&tier=${tier}&seed=7` : `${BASE}?beat=${beat}&tier=${tier}&seed=7`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction((legacy) => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && (legacy || window.__DEBUG__.flow.director?.free), LEGACY, { timeout: 240000, polling: 250 });
    await page.evaluate(({ x, z, yaw }) => {
      const p = window.__DEBUG__.engine.getCurrentScene().player;
      p.rig.position.set(x, 0, z);
      p.yaw = (yaw * Math.PI) / 180;
    }, { x, z, yaw });
    await page.waitForTimeout(500);
    if (first) await page.keyboard.press('KeyE');
    if (first === 'sit') {
      await page.waitForFunction(() => window.__DEBUG__.flow.director.beat === 'clearance', undefined, { timeout: 20000 });
      // Into the second wave, with rocks in the sky.
      await page.waitForTimeout(9000);
    }
    if (first === 'helm') await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'WakeOutroScene', undefined, { timeout: 40000 });
    // The background lighting upgrade and anything else the engine does on arrival, done first.
    await page.waitForFunction(() => window.__DEBUG__.engine.preparing === 0, undefined, { timeout: 600000, polling: 500 }).catch(() => {});
    await page.waitForTimeout(1500);
    const turns = !first;
    const r = await page.evaluate(async ({ seconds, turns }) => {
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
      for (;;) {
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
      return { calls: calls / drawn, tris: tris / drawn, maxCalls, maxTris, p50: q(0.5), p95: q(0.95), frames: drawn, programs: info.programs?.length ?? 0, scale: pacing.renderScale, capped: pacing.capped };
    }, { seconds: SECONDS, turns });
    await page.close();
    const [callBudget, triBudget] = BUDGET[tier][name === 'outro' ? 'space' : 'ship'];
    const target = tier === 'low' ? 33.4 : 17.4;
    rows.push({ tier, name, cpu, ...r, callBudget, triBudget, target });
    console.log(
      `${tier.padEnd(5)} ${name.padEnd(17)} calls ${r.calls.toFixed(0).padStart(4)} (peak ${String(r.maxCalls).padStart(4)}, budget ${callBudget})  tris ${(r.tris / 1000).toFixed(0).padStart(4)}k (peak ${(r.maxTris / 1000).toFixed(0)}k, budget ${triBudget / 1000}k)  ` +
        `p50 ${r.p50.toFixed(1).padStart(5)} ms  p95 ${r.p95.toFixed(1).padStart(5)} ms (target ${target.toFixed(0)}, cpu x${cpu}${r.capped ? ', capped at 30' : ''}${r.scale < 1 ? `, scale ${r.scale}` : ''})  programs ${r.programs}`,
    );
  }
}
await browser.close();
const over = rows.filter((r) => r.maxCalls > r.callBudget || r.maxTris > r.triBudget || r.p95 > r.target);
console.log(over.length ? `\n${over.length} view(s) over a budget or a frame-time target: ${over.map((r) => `${r.tier}/${r.name}`).join(', ')}` : '\nevery view inside its budgets and frame-time targets');
process.exit(over.length ? 1 : 0);
