// Screenshots of each beat aboard as the player sees it, HUD and all (DECISIONS D-44): waking on
// the deck, the dark cabin, the lighting board, the lights returning, both bypass panels, the turret.
// For looking at, not for passing or failing: tools/test-wake-flow.mjs is the test.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/capture-wake-beats.mjs <outDir> [--tier high] [--size 1280x720] [--only wake,relink,...]
//
// Each group starts from its own ?beat= and puts the player where the beat needs them (this tool
// places the player; the test walks).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const outDir = args[0] && !args[0].startsWith('--') ? args[0] : 'renders/wake-beats';
const tier = flag('tier', 'high');
const [width, height] = flag('size', '1280x720').split('x').map(Number);
const only = flag('only', '').split(',').filter(Boolean);
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const problems = [];

async function open(beat) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => problems.push(`${beat}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${beat}: ${m.text()}`); });
  await page.goto(`${BASE}?beat=${beat}&tier=${tier}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 180000, polling: 100 });
  return page;
}
const shot = async (page, name) => {
  await page.screenshot({ path: join(outDir, `${name}.png`) });
  console.log(`shot ${name}`);
};
const stand = (page, x, z, yawDeg, pitchDeg = 0) =>
  page.evaluate(({ x, z, yaw, pitch }) => {
    const p = window.__DEBUG__.engine.getCurrentScene().player;
    p.rig.position.set(x, 0, z);
    p.yaw = yaw;
    p.pitch = pitch;
  }, { x, z, yaw: (yawDeg * Math.PI) / 180, pitch: (pitchDeg * Math.PI) / 180 });
const wait = (page, s) => page.waitForTimeout(s * 1000);

const GROUPS = {
  async wake() {
    const page = await open('wake');
    await wait(page, 0.5);
    await shot(page, 'wake-1-eyes-opening');
    await wait(page, 1.6);
    await shot(page, 'wake-2-head-turning');
    await wait(page, 2.2);
    await shot(page, 'wake-3-standing');
    await wait(page, 2.2);
    await shot(page, 'wake-4-control');
    await page.close();
  },
  async console() {
    const page = await open('console');
    await wait(page, 1);
    await shot(page, 'console-1-dark-cabin');
    await stand(page, 0, -2.6, 0, 4);
    await wait(page, 1);
    await shot(page, 'console-2-at-the-console');
    await stand(page, 0, 0, 180);
    await wait(page, 0.8);
    await shot(page, 'console-3-doors-in-the-dark');
    await page.close();
  },
  async relink() {
    const page = await open('console');
    await stand(page, 0, -2.6, 0, 4);
    await wait(page, 0.6);
    await page.keyboard.press('KeyE');
    await wait(page, 0.35);
    await shot(page, 'relink-1-scrambled');
    await wait(page, 2.2);
    await shot(page, 'relink-2-board');
    // One wire by hand, with the mouse: blue, from (1,4) to (3,3).
    const board = await page.evaluate(() => {
      const c = document.querySelector('.panel-overlay.visible canvas');
      const r = c.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
    const cell = (row, col) => [board.x + ((col + 0.5) * board.w) / 6, board.y + ((row + 0.5) * board.h) / 6];
    const path = [[1, 4], [2, 4], [2, 3], [3, 3]];
    await page.mouse.move(...cell(...path[0]));
    await page.mouse.down();
    for (const p of path.slice(1)) await page.mouse.move(...cell(...p), { steps: 6 });
    await page.mouse.up();
    // And a refusal: red tries to cross it.
    await page.mouse.move(...cell(0, 2));
    await page.mouse.down();
    for (const p of [[1, 2], [2, 2], [2, 3]]) await page.mouse.move(...cell(...p), { steps: 6 });
    await wait(page, 0.05);
    await shot(page, 'relink-3-drawn-and-refused');
    await page.mouse.up();
    await page.evaluate(() => window.__kethra.solve('wiring'));
    await wait(page, 0.7);
    await shot(page, 'relink-4-solved');
    await wait(page, 1.6);
    await shot(page, 'lights-1-flicker');
    await wait(page, 1.3);
    await shot(page, 'lights-2-wave');
    await wait(page, 1.6);
    await shot(page, 'lights-3-turning');
    await wait(page, 1.6);
    await shot(page, 'lights-4-the-doors');
    await page.close();
  },
  async bypass() {
    for (const [id, beat, x] of [['a', 'bypassA', -4.3], ['b', 'bypassB', 4.3]]) {
      const page = await open(beat);
      await stand(page, x, 6.3, 180, 0);
      await wait(page, 0.8);
      await shot(page, `bypass-${id}-1-at-the-box`);
      await page.keyboard.press('KeyE');
      await wait(page, 0.9);
      await shot(page, `bypass-${id}-2-panel`);
      await page.keyboard.press('Digit3');
      await wait(page, 0.6);
      await shot(page, `bypass-${id}-3-probed`);
      await page.keyboard.press('Space');
      await wait(page, 0.15);
      await shot(page, `bypass-${id}-4-sparked`);
      await page.evaluate(() => window.__kethra.solve('bypass'));
      await wait(page, 0.6);
      await shot(page, `bypass-${id}-5-solved`);
      await wait(page, 2.4);
      await shot(page, `bypass-${id}-6-door-open`);
      await page.close();
    }
  },
  async clearance() {
    const page = await open('gunner');
    await stand(page, -3, 12.5, 180);
    await wait(page, 0.6);
    await shot(page, 'clearance-0-the-seat');
    await page.keyboard.press('KeyE');
    await wait(page, 3.2);
    await shot(page, 'clearance-1-intro');
    await wait(page, 5);
    await shot(page, 'clearance-2-wave-1');
    await page.keyboard.down('Space');
    await wait(page, 1.5);
    await shot(page, 'clearance-3-firing');
    await page.keyboard.up('Space');
    await page.keyboard.down('ArrowLeft');
    await wait(page, 0.7);
    await page.keyboard.up('ArrowLeft');
    await shot(page, 'clearance-4-turned-left');
    await wait(page, 14);
    await shot(page, 'clearance-5-later');
    await page.evaluate(() => window.__kethra.solve('clearance'));
    await wait(page, 1.2);
    await shot(page, 'clearance-6-clear');
    await wait(page, 4);
    await shot(page, 'clearance-7-standing');
    await page.close();
  },
};

for (const [name, run] of Object.entries(GROUPS)) {
  if (only.length && !only.includes(name)) continue;
  try {
    await run();
  } catch (err) {
    problems.push(`${name}: ${err.message.split('\n')[0]}`);
  }
}
await browser.close();
if (problems.length) {
  console.log(`\n${problems.length} problem(s):\n  ${[...new Set(problems)].slice(0, 10).join('\n  ')}`);
  process.exit(1);
}
