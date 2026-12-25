// Every animated scene in real time, frame by frame: how long frames took, on average and at worst, how
// many were dropped, and what was in the slow ones (shader programs built late, textures and buffers sent
// to the card, render targets made again, the page's own thread held up, memory being collected).
//
// Run it on the computer the game has to run well on, with its own graphics card and its own browser:
//
//   npm run build
//   npx vite preview --port 4180 --strictPort          (leave it running; the rest in another terminal)
//   node tools/perf-scenes.mjs                          (plug a laptop in, close other programs, don't touch it: ~8 min)
//
//   node tools/perf-scenes.mjs [scene ...] [--tier=low|medium|high] [--size=1920x1080] [--dpr=1.5] [--cpu=4]
//                              [--runs=1] [--out=perf-scenes.json] [--novsync] [--no-draw] [--trace=<folder>]
//
// Without --tier the game picks its own quality, as it does for a player. The renderer is printed first: a
// software one (SwiftShader, llvmpipe) says nothing about a real card, so its frame times are refused
// unless --no-draw is given. That leaves out every draw call, so the card has nothing to do and what is
// left is the game's own work on the processor: it finds stalls, late programs, late uploads and memory
// churn on any machine, and is not a frame rate.
//
// PW_CHANNEL=msedge runs it in Edge; BASE_URL points it at another server.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { installProbe, attributeHitches } from './lib/perf-probe.mjs';
import { SCENES as CUTSCENES } from './lib/scenes.mjs';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? d;
const wanted = args.filter((a) => !a.startsWith('--'));
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const NO_DRAW = args.includes('--no-draw');
const TRACE = opt('trace', null);
const CPU = Number(opt('cpu', '1'));
const RUNS = Number(opt('runs', '1'));
const [W, H] = opt('size', NO_DRAW ? '1280x720' : '1920x1080').split('x').map(Number);
const ABOARD = () => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true;

/** The rest of what animates, beside the cutscenes. */
const SCENES = {
  title: { seconds: 8, query: '', ready: () => !!document.querySelector('.title-screen.backdrop-live'), start: () => {} },
  ...CUTSCENES,
  flight: { ...CUTSCENES.setoff, seconds: 24 },
  turning: {
    // Standing in the Commons, the biggest room there is, and turning right round.
    seconds: 8, query: 'beat=pilot', settle: 1500, ready: ABOARD,
    start: () => {
      const { director } = window.__DEBUG__.flow;
      const scene = window.__DEBUG__.engine.getCurrentScene();
      director.standAt({ x: -15.2, z: 24, eye: 1.7, yaw: 0, pitch: 0 });
      scene.addFrameHook((_e, dt) => { scene.player.yaw += dt * 0.8; scene.player.rig.rotation.y = scene.player.yaw; });
    },
  },
};

/** In the page: the page's own thread, frame by frame, beside what installProbe already keeps. */
function installMore({ noDraw }) {
  const now = performance.now.bind(performance);
  const G = (window.__more = { js: [], heap: [], buffers: [], targets: [], pictures: [], pictureKB: [], at: [] });
  const acc = { js: 0, buffers: 0, targets: 0, pictures: 0, pictureKB: 0 };
  const frame = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => frame((t) => {
    const a = now();
    try { f(t); } finally { acc.js += now() - a; }
  });
  let heap = 0;
  const tick = () => {
    frame(tick);
    const used = performance.memory?.usedJSHeapSize ?? 0;
    G.at.push(now());
    G.js.push(acc.js);
    G.heap.push(used - heap);
    G.buffers.push(acc.buffers);
    G.targets.push(acc.targets);
    G.pictures.push(acc.pictures);
    G.pictureKB.push(acc.pictureKB);
    heap = used;
    acc.js = acc.buffers = acc.targets = acc.pictures = acc.pictureKB = 0;
  };
  frame(tick);
  const p = WebGL2RenderingContext.prototype;
  const on = (name, f) => { const was = p[name]; p[name] = function (...a) { f(a); return was.apply(this, a); }; };
  on('bufferData', (a) => { acc.buffers += typeof a[1] === 'number' ? 0 : a[1]?.byteLength ?? 0; });
  on('bufferSubData', (a) => { acc.buffers += a[4] ? a[4] * (a[2]?.BYTES_PER_ELEMENT ?? 1) : a[2]?.byteLength ?? 0; });
  // A picture sent to the card, whole or a strip of it: its size is in the call, or the picture's own.
  const sent = (a, w, h) => {
    const src = a[a.length - 1];
    if (!src || typeof src === 'number' || a[1] !== 0) return;
    acc.pictures++;
    acc.pictureKB += ((w ?? src.width ?? 0) * (h ?? src.height ?? 0) * 4) / 1024;
  };
  on('texSubImage2D', (a) => sent(a, a.length > 7 ? a[4] : undefined, a.length > 7 ? a[5] : undefined));
  on('texImage2D', (a) => sent(a, a.length > 6 ? a[3] : undefined, a.length > 6 ? a[4] : undefined));
  // A render target given its storage: texture or renderbuffer, with no picture in it.
  on('texImage2D', (a) => { if (a.length === 9 && a[8] === null) acc.targets++; });
  on('texStorage2D', () => { acc.targets++; });
  on('renderbufferStorageMultisample', () => { acc.targets++; });
  on('renderbufferStorage', () => { acc.targets++; });
  if (noDraw) for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'clear', 'clearBufferfv', 'clearBufferfi', 'blitFramebuffer', 'generateMipmap']) p[n] = () => {};
}

const browser = await chromium.launch({
  headless: NO_DRAW,
  channel: process.env.PW_CHANNEL || (NO_DRAW ? undefined : 'chrome'),
  args: [
    '--enable-precise-memory-info', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required',
    ...(NO_DRAW ? ['--use-gl=angle', '--enable-unsafe-swiftshader'] : [`--window-size=${W},${H + 90}`]),
    ...(args.includes('--novsync') ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []),
  ],
});
const pick = (list, q) => (list.length ? [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))] : 0);
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
const names = wanted.length ? wanted : Object.keys(SCENES);
const all = [];
let told = false;
for (const name of names) {
  const S = SCENES[name];
  if (!S) throw new Error(`no such scene: ${name} (${Object.keys(SCENES).join(' ')})`);
  for (let run = 0; run < RUNS; run++) {
    const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: Number(opt('dpr', '1')) });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript(installMore, { noDraw: NO_DRAW });
    await page.addInitScript(installProbe);
    if (CPU > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: CPU });
    if (TRACE) await browser.startTracing(page, { categories: ['v8', 'disabled-by-default-v8.gc', 'devtools.timeline', 'blink.user_timing', ...(NO_DRAW ? ['disabled-by-default-v8.cpu_profiler'] : ['gpu', 'cc'])] });
    const tier = opt('tier', null);
    await page.goto(`${BASE}?${[S.query, tier && `tier=${tier}`, 'seed=7', 'coach=off'].filter(Boolean).join('&')}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(S.ready, undefined, { timeout: 400000, polling: S.settle ? 200 : 'raf' });
    if (!told) {
      told = true;
      const gpu = await page.evaluate(() => { const g = window.__DEBUG__.engine.renderer.getContext(); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); });
      const soft = /swiftshader|llvmpipe|software|basic render/i.test(gpu);
      console.log(`renderer: ${gpu}\nwindow: ${W} x ${H} at ${opt('dpr', '1')}, processor ${CPU > 1 ? `${CPU} times slower than this machine's` : 'at its own speed'}${NO_DRAW ? '\nNO DRAWING: what follows is the processor\'s work alone, not a frame rate' : ''}\n`);
      if (soft && !NO_DRAW) {
        console.log('This is a software renderer: its frame times say nothing about a graphics card. Turn on "Use graphics\nacceleration when available" in the browser\'s settings (chrome://gpu shows it), or use --no-draw.');
        process.exit(2);
      }
    }
    if (S.settle) {
      if (S.before) await page.evaluate(S.before);
      await page.waitForTimeout(S.settle);
    }
    // The scenes' own starts are written for a clock that can be stepped: here it is the real one.
    const from = await page.evaluate(`(async () => { const t = performance.now(); void (${S.start.toString()})((n) => new Promise((r) => setTimeout(r, n * 1000 / 60))); return t; })()`);
    await page.waitForTimeout(S.seconds * 1000 + (name === 'arrival' ? 3300 : 0));
    const { dump, more, to, tierNow, ratio } = await page.evaluate(() => ({ dump: window.__perf.dump(), more: window.__more, to: performance.now(), tierNow: window.__DEBUG__.engine.getQualityTier(), ratio: window.__DEBUG__.engine.renderer.getPixelRatio() }));
    if (TRACE) {
      mkdirSync(TRACE, { recursive: true });
      writeFileSync(join(TRACE, `${name}.json`), await browser.stopTracing());
    }
    const inside = (t) => t >= from && t <= to;
    const F = dump.frames;
    const idx = F.t.map((t, i) => i).filter((i) => inside(F.t[i]));
    const dts = idx.map((i) => F.dt[i]);
    const m = more.at.map((t, i) => i).filter((i) => inside(more.at[i]));
    const js = m.map((i) => more.js[i]);
    const hitches = attributeHitches({ ...dump, hitches: dump.hitches.filter((h) => inside(h.t)) });
    const row = {
      scene: name, run, tier: tierNow, ratio, seconds: +((to - from) / 1000).toFixed(1), frames: dts.length,
      frame: { average: mean(dts), p95: pick(dts, 0.95), worst: Math.max(0, ...dts), over20: dts.filter((x) => x > 20).length, over50: dts.filter((x) => x > 50).length },
      js: { average: mean(js), p95: pick(js, 0.95), worst: Math.max(0, ...js) },
      longTasks: dump.longTasks.filter((l) => inside(l.start)).map((l) => Math.round(l.ms)),
      programs: dump.programs.filter((p) => inside(p.t)).map((p) => ({ at: +((p.t - from) / 1000).toFixed(2), name: p.name, owners: p.owners })),
      pictures: m.reduce((a, i) => a + more.pictures[i], 0),
      pictureMB: m.reduce((a, i) => a + more.pictureKB[i], 0) / 1024,
      targets: m.reduce((a, i) => a + more.targets[i], 0),
      targetsAt: m.filter((i) => more.targets[i]).map((i) => `${((more.at[i] - from) / 1000).toFixed(2)} s: ${more.targets[i]}`),
      bufferKBperFrame: mean(m.map((i) => more.buffers[i])) / 1024,
      heapKBperFrame: mean(m.map((i) => Math.max(0, more.heap[i]))) / 1024,
      calls: pick(idx.map((i) => F.calls[i]), 0.5), triangles: pick(idx.map((i) => F.tris[i]), 0.5),
      hitches: hitches.map((h) => ({ at: +((h.t - from) / 1000).toFixed(2), ms: h.ms, causes: h.causes })),
      jsSeries: m.map((i) => [+((more.at[i] - from) / 1000).toFixed(3), +more.js[i].toFixed(2)]),
      errors: [...new Set(errors)],
    };
    all.push(row);
    const f = (x, n = 1) => x.toFixed(n);
    console.log(`${name.padEnd(10)} ${row.tier}@${f(ratio, 2)}  frame ${f(row.frame.average)} avg ${f(row.frame.p95)} p95 ${f(row.frame.worst, 0)} worst ms, ${row.frame.over20}/${row.frames} late, ${row.frame.over50} over 50 | script ${f(row.js.average)} avg ${f(row.js.p95)} p95 ${f(row.js.worst, 0)} worst ms | ${row.longTasks.length} long tasks${row.longTasks.length ? ` (${Math.max(...row.longTasks)} ms)` : ''} | late programs ${row.programs.length}, pictures sent ${row.pictures} (${f(row.pictureMB)} MB), targets made ${row.targets} | ${f(row.heapKBperFrame, 0)} KB memory, ${f(row.bufferKBperFrame, 0)} KB sent a frame | ${row.calls} calls${errors.length ? ` | ERRORS ${row.errors.join(' ; ').slice(0, 200)}` : ''}`);
    for (const h of row.hitches.slice(0, 6)) console.log(`             ${h.at} s: ${h.ms} ms, ${h.causes.join(', ')}`);
    await context.close();
  }
}
writeFileSync(opt('out', 'perf-scenes.json'), JSON.stringify(all));
await browser.close();
