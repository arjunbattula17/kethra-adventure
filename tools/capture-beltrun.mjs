// Screenshots of Belt Run (MG1) on the Wren's console, phase by phase: the boot's scan, flying, a
// hit, the overload and the recalibration, a late stretch of the field, the arrival, and the look at
// the desk chart afterwards. ORION flies the long stretches, so the captures are of real play.
//
//   node tools/capture-beltrun.mjs <outDir> [baseUrl] [--size=1366x768] [--tier=medium] [--reduced]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;
const OUT = args[0] ?? 'renders/beltrun';
const BASE = args[1] ?? 'http://localhost:4180/kethra-adventure/';
const [width, height] = opt('size', '1366x768').split('x').map(Number);
const TIER = opt('tier', 'medium');
const REDUCED = process.argv.includes('--reduced');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const context = await browser.newContext({ viewport: { width, height }, reducedMotion: REDUCED ? 'reduce' : 'no-preference' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
await page.goto(`${BASE}?newGame=1&skipTutorial=1&tier=${TIER}&seed=7`, { waitUntil: 'domcontentloaded' });

const until = (fn, ms, arg) => page.waitForFunction(fn, arg, { timeout: ms, polling: 50 }).then(() => true, () => false);
const phase = (p, ms = 60000) => until((ph) => window.__DEBUG__?.flow?.beltRun?.state?.().phase === ph, ms, p);
const game = (fn) => page.evaluate(fn);
const shot = async (name) => {
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
};

if (!(await phase('boot', 240000))) throw new Error('the console never booted');
for (const [name, at] of [['01-boot-scan', 1.6], ['02-boot-kethra', 4], ['03-boot-ship', 5.4]]) {
  await until((t) => { const s = window.__DEBUG__.flow.beltRun.state(); return s.clock >= t || s.phase !== 'boot'; }, 20000, at);
  await shot(name);
}
await phase('fly', 30000);
await page.waitForTimeout(1500);
await shot('04-fly-start');
await page.keyboard.down('KeyD');
await page.waitForTimeout(800);
await shot('05-bank-right');
await page.keyboard.up('KeyD');
// Left alone, the ship is hit soon enough.
await until(() => window.__DEBUG__.flow.beltRun.state().shields < 3, 60000);
await page.waitForTimeout(150);
await shot('06-hit');
await game(() => window.__DEBUG__.miniGame().fail());
await page.waitForTimeout(900);
await shot('07-overload');
await phase('recalibrate', 10000);
await page.waitForTimeout(1300);
await shot('08-recalibrate');
await phase('fly', 10000);
// ORION flies the rest.
await game(() => { window.__DEBUG__.flow.beltRun.autopilot = true; });
for (const [name, at] of [['09-quarter', 0.25], ['10-half', 0.5], ['11-three-quarters', 0.75], ['12-last-rocks', 0.88]]) {
  await until((p) => window.__DEBUG__.flow.beltRun.state().progress >= p, 60000, at);
  await shot(name);
}
await phase('arrive', 30000);
await page.waitForTimeout(1500);
await shot('13-arrive');
await phase('won', 10000);
await page.waitForTimeout(1200);
await shot('14-destination-reached');
await until(() => window.__DEBUG__.engine.getCurrentScene().player.pitch < -0.38, 20000);
await page.waitForTimeout(2200);
await shot('15-desk-chart');
await until(() => window.__DEBUG__.engine.getCurrentScene().player.enabled === true, 30000);
await page.waitForTimeout(1200);
await shot('16-standing');
console.log(errors.length ? `ERRORS:\n${errors.slice(0, 10).join('\n')}` : 'no errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
