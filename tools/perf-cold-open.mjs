// The opening alone, A/B: New game, the black hole and the cinematic until the ship is current,
// with the frame probe, for builds served side by side. Runs alternate (A B A B ...) so the laptop's
// heating drifts across both alike. Reports frames over 100 ms and the longest, after the opening's
// clock starts and before it, per run.
//
//   node tools/perf-cold-open.mjs <baseA> <baseB> [--runs=2] [--cpu=1]
import { chromium } from 'playwright';
import { installProbe, attributeHitches } from './lib/perf-probe.mjs';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const bases = args.filter((a) => a.startsWith('http'));
const runs = Number(opt('runs', 2));
const cpu = Number(opt('cpu', 1));
for (let r = 0; r < runs; r++) {
  for (const [i, base] of bases.entries()) {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--autoplay-policy=no-user-gesture-required'] });
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
    await page.addInitScript(installProbe);
    if (cpu > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await page.goto(`${base}?tier=low`);
    await page.waitForSelector('.title-btn', { timeout: 120000 });
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.__perf.newGame(true));
    await page.getByRole('button', { name: 'New game' }).click();
    await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene', undefined, { timeout: 600000, polling: 250 });
    const d = await page.evaluate(() => window.__perf.dump());
    const clock = await page.evaluate(() => performance.getEntriesByName('outside:cruise')[0]?.startTime ?? Infinity);
    const build = await page.evaluate(() => Math.round(performance.getEntriesByName('ShipInteriorScene:init')[0]?.duration ?? -1));
    await browser.close();
    const ci = d.labels.indexOf('outside: cruise');
    const held = [];
    const moving = [];
    d.frames.dt.forEach((dt, k) => {
      if (d.frames.beat[k] !== ci) return;
      (d.frames.t[k] < clock ? held : moving).push(dt);
    });
    const s = (a) => `${a.filter((x) => x > 100).length} over 100 ms, longest ${Math.round(Math.max(0, ...a))} ms`;
    if (args.includes('--causes')) for (const h of attributeHitches(d).filter((h) => h.beat === 'outside: cruise' && h.ms > 300)) console.log(`   ${h.ms} ms ${h.t > clock ? 'moving' : 'held'}: ${h.causes.join(' ; ')}`);
    console.log(`run ${r + 1} ${'AB'[i]}: build ${build} ms | held shot: ${s(held)} | moving: ${s(moving)}`);
  }
}
