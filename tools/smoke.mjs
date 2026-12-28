// Smoke test: boots every scene a player reaches and fails on any page error or console error.
// Fast enough to run before every commit; the full playthrough check is tools/test-story-flow.mjs.
//
//   npm run build && npx vite preview   (in another terminal)
//   npm run smoke            (or: node tools/smoke.mjs [baseUrl])
//
// Scenes: the title screen and New game from it, the opening, the last quiet night, the Wren in the blackout,
// with its power back, with the crew awake, and in the run; the wreck of the Meridian and the Anchorage; and
// the outside, for the graveyard and the crossing. Plus one boot with browser storage blocked (some private
// modes and managed school Chromebooks), which used to leave a black screen: the game must boot and play
// without saving. Three pages at a time.
//
// PW_CHANNEL=chrome runs the installed Chrome instead of Playwright's bundled browser; CDP=... one already running.
import { chromium } from 'playwright';

const BASE = process.argv[2] || process.env.BASE_URL || 'http://localhost:4173/kethra-adventure/';
const AT_ONCE = Number(process.env.AT_ONCE ?? 3);

const aboard = 'ShipInteriorScene';
const outside = 'OutsideScene';
const CASES = [
  // The plain link a judge opens: the title screen, then New Game into the opening.
  { name: 'title', query: '', kind: outside, go: async (p) => { await p.waitForSelector('.title-btn', { timeout: 30000 }); await p.getByRole('button', { name: 'New game' }).click(); } },
  { name: 'opening', query: '?newGame=1&tier=low', kind: outside },
  { name: 'last-night', query: '?beat=coffee&tier=low', kind: aboard },
  { name: 'ship-dark', query: '?beat=console&tier=low', kind: aboard },
  { name: 'ship-lit', query: '?beat=doorA&tier=low', kind: aboard },
  // Every locked door open, and the pods found.
  { name: 'ship-rooms', query: '?beat=pods&tier=low', kind: aboard },
  { name: 'wreck', query: '?beat=wreck&tier=low', kind: aboard },
  { name: 'anchorage', query: '?beat=anchorage&tier=low', kind: aboard },
  { name: 'crew-awake', query: '?beat=plan&tier=low', kind: aboard },
  { name: 'run', query: '?beat=run&tier=low', kind: aboard },
  { name: 'home', query: '?beat=home&tier=low', kind: aboard },
  // No address of their own: from the beats they are reached from.
  { name: 'graveyard', query: '?beat=pods&tier=low', kind: outside, away: 'graveyard' },
  { name: 'crossing', query: '?beat=suit&tier=low', kind: outside, away: 'crossing' },
  { name: 'storage-blocked', query: '?newGame=1&tier=low', kind: outside, blockStorage: true },
];
const only = process.argv.slice(3);
const cases = only.length ? CASES.filter((c) => only.includes(c.name)) : CASES;

const browser = process.env.CDP
  ? await chromium.connectOverCDP(process.env.CDP)
  : await chromium.launch({
      channel: process.env.PW_CHANNEL || undefined,
      // GL + anti-throttling flags: see docs/learnings.md (headless rAF throttling).
      args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
    });
let failed = 0;
async function run(c) {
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
  const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 180000, polling: 250 });
  let ok = true;
  try {
    await page.goto(BASE + c.query, { waitUntil: 'domcontentloaded', timeout: 30000 });
    if (c.go) await c.go(page);
    if (c.away) {
      await until(() => window.__DEBUG__?.flow.director?.free === true && !window.__DEBUG__.flow.isTransitioning());
      await page.evaluate((shot) => void window.__DEBUG__.flow.director.away(shot, () => {}), c.away);
    }
    await until((kind) => window.__DEBUG__?.engine.getCurrentScene()?.kind === kind, c.kind);
    if (c.away) await until((shot) => window.__DEBUG__.engine.getCurrentScene().showing === shot, c.away);
    await page.waitForTimeout(2500);
  } catch (e) {
    ok = false;
    errors.push(`did not reach ${c.kind}: ${e.message.split('\n')[0]}`);
  }
  if (errors.length) ok = false;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name.padEnd(16)} ${((Date.now() - t0) / 1000).toFixed(1)}s${errors.length ? '\n      ' + [...new Set(errors)].slice(0, 5).join('\n      ') : ''}`);
  await context.close();
}
const queue = [...cases];
await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
  for (let c = queue.shift(); c; c = queue.shift()) await run(c);
}));
await browser.close();
console.log(failed ? `\n${failed} of ${cases.length} failed` : `\nall ${cases.length} passed`);
process.exit(failed ? 1 : 0);
