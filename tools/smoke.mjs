// Smoke test: boots every scene a player reaches and fails on any page error or console error.
// Fast enough to run before every commit; the full playthrough check is tools/test-wake-flow.mjs.
//
//   npm run build && npx vite preview   (in another terminal)
//   npm run smoke            (or: node tools/smoke.mjs [baseUrl])
//
// Scenes: the title screen, the opening cinematic, the Wren in the blackout, with its power back,
// and with the Flight Bay and the Bridge open, and the flight to Kethra, from its seat.
// Plus one boot with browser storage blocked (some private modes and managed school Chromebooks),
// which used to leave a black screen: the game must boot and play without saving.
import { chromium } from 'playwright';

const BASE = process.argv[2] || 'http://localhost:4173/kethra-adventure/';

const CASES = [
  // The plain link a judge opens: the title screen, then New Game into the intro.
  { name: 'title', query: '', kind: 'IntroScene', go: async (p) => { await p.waitForSelector('.title-btn', { timeout: 30000 }); await p.getByRole('button', { name: 'New game' }).click(); } },
  { name: 'intro', query: '?newGame=1&tier=low', kind: 'IntroScene' },
  { name: 'ship-dark', query: '?beat=console&tier=low', kind: 'ShipInteriorScene' },
  { name: 'ship-lit', query: '?beat=doorA&tier=low', kind: 'ShipInteriorScene' },
  // All three locked doors open.
  { name: 'ship-rooms', query: '?beat=pilot&tier=low', kind: 'ShipInteriorScene' },
  // No address of its own: from the seat it is flown from.
  { name: 'flight', query: '?beat=flightSeat&tier=low', kind: 'ApproachScene', sit: true },
  { name: 'storage-blocked', query: '?newGame=1&tier=low', kind: 'IntroScene', blockStorage: true },
];

const browser = await chromium.launch({
  // PW_CHANNEL=chrome runs the installed Chrome instead of Playwright's bundled browser.
  channel: process.env.PW_CHANNEL || undefined,
  // GL + anti-throttling flags: see docs/learnings.md (headless rAF throttling).
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
let failed = 0;
for (const c of CASES) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  if (c.blockStorage) {
    await context.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
    });
  }
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const t0 = Date.now();
  let ok = true;
  try {
    await page.goto(BASE + c.query, { waitUntil: 'domcontentloaded', timeout: 30000 });
    if (c.name === 'title') {
      await c.go(page);
    } else {
      await page.waitForFunction(() => !!window.__DEBUG__?.engine.getCurrentScene(), undefined, { timeout: 180000, polling: 250 });
    }
    if (c.sit) {
      await page.waitForFunction(() => window.__DEBUG__.flow.director?.free === true && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 180000, polling: 250 });
      await page.evaluate(() => void window.__DEBUG__.flow.director.takeFlightSeat());
    }
    await page.waitForFunction(
      (kind) => window.__DEBUG__?.engine.getCurrentScene()?.kind === kind,
      c.kind,
      { timeout: 180000, polling: 250 },
    );
    if (c.ready) await page.waitForFunction(c.ready, undefined, { timeout: 180000, polling: 250 });
    await page.waitForTimeout(2000);
  } catch (e) {
    ok = false;
    errors.push(`did not reach ${c.kind}: ${e.message.split('\n')[0]}`);
  }
  if (errors.length) ok = false;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name.padEnd(16)} ${((Date.now() - t0) / 1000).toFixed(1)}s${errors.length ? '\n      ' + [...new Set(errors)].slice(0, 5).join('\n      ') : ''}`);
  await context.close();
}
await browser.close();
console.log(failed ? `\n${failed} of ${CASES.length} failed` : `\nall ${CASES.length} passed`);
process.exit(failed ? 1 : 0);
