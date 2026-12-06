// Quick counters for one scene: draw calls and triangles per frame (all post passes counted), frame
// time, textures, geometries and programs, plus the scene's console log lines. For iterating on a
// budget without the full tools/perf-run.mjs loop.
//
//   npm run build && npx vite preview --port 4180 --strictPort   (in another terminal)
//   node tools/measure-scene.mjs <ship|kethra|heart|vessek|dock|cruise|canopy|beltrun|intro|ending> [baseUrl] [--tier=low|medium|high] [--cpu=1]
//
// `kethra` is from the landing, where the player is put; `heart` is Kethra from the stair's head, looking at the Heart.
// `dock` is the cruise to Vessek at its last shot, docked at the Anchorage.
// `cruise` is the cruise to Kethra in mid-transit; `canopy` is MG2 as the skiff starts its descent.
// `beltrun` is the Wren with MG1 being flown on its navigation console.
// --settled samples after the engine's background work on arrival has finished (the lighting upgrade,
// Engine.upgradeQuickLights: 15-35 s on Low on an Intel UHD laptop) instead of 4 s in, during it.
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const [SCENE = 'ship', BASE = 'http://localhost:4180/kethra-adventure/'] = args.filter((a) => !a.startsWith('--'));
const TIER = opt('tier', 'low');
const CPU = Number(opt('cpu', 1));
const SETTLED = args.includes('--settled');
const SCENES = {
  ship: ['?newGame=1&skipIntro=1', 'ShipInteriorScene'],
  kethra: ['?newGame=1&skipIntro=1&unlockKethra=1&jump=kethra', 'KethraScene'],
  heart: ['?newGame=1&skipIntro=1&unlockKethra=1&jump=kethra', 'KethraScene', { x: 0, y: 7, z: -42, yaw: 0 }],
  vessek: ['?newGame=1&skipIntro=1&unlockVessek=1&jump=vessek', 'VessekScene'],
  dock: ['?newGame=1&skipIntro=1&unlockVessek=1', 'ShipInteriorScene'],
  cruise: ['?newGame=1&skipIntro=1&unlockKethra=1', 'ShipInteriorScene'],
  canopy: ['?newGame=1&skipIntro=1&unlockKethra=1', 'ShipInteriorScene'],
  beltrun: ['?newGame=1&skipTutorial=1', 'ShipInteriorScene'],
  intro: ['?newGame=1', 'IntroScene'],
  ending: ['?newGame=1&skipIntro=1&unlockVessek=1&jump=ending', 'EndingScene'],
};
const [query, kind, pose] = SCENES[SCENE];

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
if (CPU > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: CPU });
await page.goto(`${BASE}${query}&tier=${TIER}&seed=7`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction((k) => window.__DEBUG__?.engine.getCurrentScene()?.kind === k, kind, { timeout: 240000, polling: 250 });
if (SCENE === 'beltrun') await page.waitForFunction(() => window.__DEBUG__.flow.beltRun?.state().phase === 'fly', null, { timeout: 240000, polling: 250 });
// A new save's first arrival on Kethra is 8.5 s of the camera flying down to the landing. Ended at
// once, so the sample is of one standing view and the same one every run.
if (kind === 'KethraScene') await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().skipCinematic());
await page.waitForTimeout(4000);
let settledAfter = null;
if (SETTLED) {
  const t0 = Date.now();
  // The upgrade starts after a grace period and counts itself in `preparing` while it runs.
  await page.waitForTimeout(2000);
  await page.waitForFunction(() => window.__DEBUG__.engine.preparing === 0, null, { timeout: 600000, polling: 500 });
  await page.waitForTimeout(1000);
  settledAfter = Math.round((Date.now() - t0 + 4000) / 1000);
}
if (pose) {
  await page.evaluate((p) => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    s.player.teleport(new s.player.rig.position.constructor(p.x, p.y, p.z), p.yaw);
  }, pose);
  await page.waitForTimeout(2000);
}
if (SCENE === 'dock') {
  // Leave for Vessek: hold the throttle through First light, then jump the cruise to its last shot.
  await page.evaluate(() => {
    window.__DEBUG__.flow.tutorial?.skip?.();
    window.__DEBUG__.bus.emit('galaxy:travel_to', 'vessek');
  });
  await page.waitForSelector('.first-light-hint', { timeout: 60000 });
  await page.keyboard.down('Space');
  await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.power?.stage === 'full', null, { timeout: 30000, polling: 100 });
  await page.keyboard.up('Space');
  await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'CruiseScene', null, { timeout: 60000, polling: 100 });
  await page.evaluate(() => { window.__DEBUG__.engine.getCurrentScene().time = 46.5; });
  await page.waitForTimeout(1500);
}
if (SCENE === 'cruise' || SCENE === 'canopy') {
  // Leave for Kethra with First light already seen, so the trip starts in the cruise.
  await page.evaluate(() => {
    window.__DEBUG__.flow.tutorial?.skip?.();
    window.__DEBUG__.gameState.setFlag('first_light');
    window.__DEBUG__.bus.emit('galaxy:travel_to', 'kethra');
  });
  await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'CruiseScene', null, { timeout: 60000, polling: 100 });
  if (SCENE === 'cruise') {
    await page.evaluate(() => { window.__DEBUG__.engine.getCurrentScene().time = 20; });
  } else {
    await page.waitForSelector('.hold-skip', { timeout: 30000 });
    await page.keyboard.down('Space');
    await page.waitForTimeout(1100);
    await page.keyboard.up('Space');
    await page.waitForFunction(() => { const s = window.__DEBUG__.engine.getCurrentScene(); return s?.kind === 'CanopyScene' && s.state().phase === 'fly'; }, null, { timeout: 180000, polling: 100 });
  }
  await page.waitForTimeout(1500);
}
const r = await page.evaluate(async () => {
  const engine = window.__DEBUG__.engine;
  const info = engine.renderer.info;
  info.autoReset = false;
  info.reset();
  // Per frame drawn, not per animation frame: a capped engine (Low holds 30 fps during the lighting
  // upgrade, and the governor can cap a struggling scene) draws on every other one, which halved the
  // averages. Frame time is likewise the interval between frames drawn.
  let calls = 0;
  let tris = 0;
  let drawn = 0;
  const deltas = [];
  let last = null;
  for (let f = 0; f < 240 && drawn < 120; f++) {
    await new Promise((res) => requestAnimationFrame(res));
    if (info.render.calls === 0) continue;
    const now = performance.now();
    if (last !== null) deltas.push(now - last);
    last = now;
    drawn++;
    calls += info.render.calls;
    tris += info.render.triangles;
    info.reset();
  }
  info.autoReset = true;
  deltas.sort((a, b) => a - b);
  return {
    calls: Math.round(calls / drawn),
    tris: Math.round(tris / drawn),
    p50: +deltas[Math.floor(deltas.length * 0.5)].toFixed(1),
    p95: +deltas[Math.floor(deltas.length * 0.95)].toFixed(1),
    capped: window.__DEBUG__.engine.getPacingState().capped,
    textures: info.memory.textures,
    geometries: info.memory.geometries,
    programs: info.programs?.length ?? null,
  };
});
console.log(`${SCENE} tier=${TIER} cpu=${CPU}x${SETTLED ? ` settled@${settledAfter}s` : ''}: ${r.calls} calls, ${(r.tris / 1000).toFixed(0)}k tris, p50 ${r.p50} / p95 ${r.p95} ms${r.capped ? ' (capped at 30 fps)' : ''}, ${r.textures} textures, ${r.geometries} geometries, ${r.programs} programs`);
for (const l of logs.filter((l) => /batch|error|warn/i.test(l)).slice(0, 12)) console.log('  ', l);
await browser.close();
