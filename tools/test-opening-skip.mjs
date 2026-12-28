// The opening cinematic's skip (DECISIONS D-52, D-53): whatever a player does with the skip, the
// opening ends aboard the Wren, at the table in the Commons. D-52 fixed a progression blocker here: a skip that
// landed while the opening was still being uncovered was dropped, and the game sat in the opening
// for good. Each case below is a new game from the title, in a browser with nothing saved:
//   - held from the moment the skip is offered;
//   - held while the opening is still being uncovered (the D-52 blocker, made certain by slowing
//     the page's animations so the uncovering outlasts the hold);
//   - held from before it is offered (down through New game's black hole), then pressed again;
//   - tapped three times at different moments: a tap skips nothing, and the opening then plays to
//     its own end and hands over;
//   - held a little, let go, held again;
//   - held late, with Enter;
//   - held with the mouse on the hint itself.
// After each, the game is aboard, not mid-transition, at the last quiet night; the first and the untouched one
// are followed until the tutorial's first card, so the hand-over is shown to be playable.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-opening-skip.mjs [case ...]
//
// BASE_URL points it at another server. Case names: offered, uncovering, early, taps, again, late,
// pointer. With none named, all run.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const only = process.argv.slice(2);

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
};

const browser = process.env.CDP ? await chromium.connectOverCDP(process.env.CDP) : await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required'],
});
const errors = [];

const snap = (page) =>
  page.evaluate(() => {
    const d = window.__DEBUG__;
    return { state: d.flow.state, busy: d.flow.isTransitioning(), kind: d.engine.getCurrentScene()?.kind ?? null, beat: d.flow.director?.beat ?? null };
  });

/** A new game from the title, as far as New game's click. */
async function newGame() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    // A software renderer's remarks about itself are not the game's.
    if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message|KHR_parallel_shader_compile/.test(m.text())) errors.push(m.text());
  });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.title-btn', { timeout: 120000 });
  await page.getByRole('button', { name: 'New game' }).click();
  return page;
}

const offered = (page) => page.waitForSelector('.hold-skip', { timeout: 120000 });

/** Waits up to `seconds` for the game to be aboard and settled; returns the last state seen. */
async function aboard(page, seconds) {
  let s = await snap(page);
  for (let i = 0; i < seconds * 4 && !(s.kind === 'ShipInteriorScene' && s.state === 'ship' && !s.busy); i++) {
    await page.waitForTimeout(250);
    s = await snap(page);
  }
  return s;
}
const isAboard = (s) => s.kind === 'ShipInteriorScene' && s.state === 'ship' && !s.busy && s.beat === 'coffee';

/** Holds `press` down until the opening has gone, or `seconds` at most. */
async function holdUntilGone(page, press, release, seconds = 4) {
  await press();
  for (let i = 0; i < seconds * 10 && (await snap(page)).kind === 'OutsideScene' && (await page.$('.hold-skip')); i++) await page.waitForTimeout(100);
  await release();
}
const space = (page) => [() => page.keyboard.down('Space'), () => page.keyboard.up('Space')];

/** The last quiet night begins, and the tutorial's first card comes up: the player has the game. */
async function playable(page, name) {
  const ok = await page
    .waitForFunction(() => window.__DEBUG__.flow.director?.teaching === true && !!document.querySelector('.gate .gate-card'), undefined, { timeout: 60000, polling: 250 })
    .then(() => true, () => false);
  check(`${name}: the player has the game, and the tutorial's first card comes up`, ok);
}

const CASES = {
  async offered() {
    const page = await newGame();
    await offered(page);
    await holdUntilGone(page, ...space(page));
    const s = await aboard(page, 90);
    check('held from the moment it is offered: aboard, at the table', isAboard(s), JSON.stringify(s));
    await playable(page, 'held from the moment it is offered');
    await page.context().close();
  },

  async uncovering() {
    const page = await newGame();
    // The line it is uncovered from ("FIFTY MINUTES EARLIER", on black) goes by an animation of its own, which is
    // slowed, so that the hold falls inside it. It used to be the debugger's page-wide rate: put back to 1,
    // that left the cover's clock six minutes before its start in some runs, the cover never lifted, and the
    // case failed on a game that was fine (2026-12-13: this build and the one before it, alike).
    const coverRate = (rate) =>
      page.waitForFunction((r) => {
        const going = document.getAnimations().find((a) => a.effect?.target?.closest?.('.story-card.cut-to'));
        going?.updatePlaybackRate(r);
        return !!going;
      }, rate, { timeout: 120000, polling: 20 });
    await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'OutsideScene', undefined, { timeout: 120000, polling: 20 });
    await coverRate(0.025);
    await offered(page);
    const before = await snap(page);
    await page.keyboard.down('Space');
    await page.waitForTimeout(2500);
    await page.keyboard.up('Space');
    // Back to its own pace, if the hold has left anything of it.
    await page.evaluate(() => document.getAnimations().find((a) => a.effect?.target?.closest?.('.story-card.cut-to'))?.updatePlaybackRate(1));
    const s = await aboard(page, 120);
    check('held while the opening is still being uncovered: aboard, at the table', isAboard(s), `transition running at the hold: ${before.busy}; then ${JSON.stringify(s)}`);
    await page.context().close();
  },

  async early() {
    const page = await newGame();
    await page.keyboard.down('Space');
    await offered(page);
    await page.waitForTimeout(3000);
    await page.keyboard.up('Space');
    const mid = await snap(page);
    check('held from before it is offered: the game is in the opening or aboard, not between', (mid.kind === 'OutsideScene' && mid.state === 'opening') || mid.kind === 'ShipInteriorScene' || mid.busy, JSON.stringify(mid));
    await page.waitForTimeout(400);
    if ((await snap(page)).kind === 'OutsideScene') await holdUntilGone(page, ...space(page));
    const s = await aboard(page, 90);
    check('held from before it is offered, then pressed again: aboard, at the table', isAboard(s), JSON.stringify(s));
    await page.context().close();
  },

  async taps() {
    const page = await newGame();
    await offered(page);
    let at = 0;
    for (const wait of [2000, 4000, 4000]) {
      await page.waitForTimeout(wait);
      at += wait / 1000;
      await page.keyboard.down('Space');
      await page.waitForTimeout(150);
      await page.keyboard.up('Space');
      await page.waitForTimeout(600);
      const s = await snap(page);
      check(`a tap about ${at} s in skips nothing`, s.kind === 'OutsideScene' && s.state === 'opening', JSON.stringify(s));
    }
    const s = await aboard(page, 120);
    check('left alone, the opening plays to its end and hands over: aboard, at the table', isAboard(s), JSON.stringify(s));
    await playable(page, 'after the whole opening');
    await page.context().close();
  },

  async again() {
    const page = await newGame();
    await offered(page);
    await page.waitForTimeout(1500);
    await page.keyboard.down('Space');
    await page.waitForTimeout(400);
    await page.keyboard.up('Space');
    await page.waitForTimeout(1000);
    const mid = await snap(page);
    check('held for less than the bar, then let go: still the opening', mid.kind === 'OutsideScene' && mid.state === 'opening', JSON.stringify(mid));
    await holdUntilGone(page, ...space(page));
    const s = await aboard(page, 90);
    check('held again to the end of the bar: aboard, at the table', isAboard(s), JSON.stringify(s));
    await page.context().close();
  },

  async late() {
    const page = await newGame();
    await offered(page);
    await page.waitForTimeout(24000);
    const mid = await snap(page);
    if (mid.kind === 'OutsideScene') await holdUntilGone(page, () => page.keyboard.down('Enter'), () => page.keyboard.up('Enter'));
    const s = await aboard(page, 90);
    check('held late, with Enter: aboard, at the table', isAboard(s), `opening still up at the hold: ${mid.kind === 'OutsideScene'}; then ${JSON.stringify(s)}`);
    await page.context().close();
  },

  async pointer() {
    const page = await newGame();
    const hint = await offered(page);
    await page.waitForTimeout(2500);
    const box = await hint.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await holdUntilGone(page, () => page.mouse.down(), () => page.mouse.up());
    const s = await aboard(page, 90);
    check('held with the mouse on the hint: aboard, at the table', isAboard(s), JSON.stringify(s));
    await page.context().close();
  },
};

for (const [name, run] of Object.entries(CASES)) {
  if (only.length && !only.includes(name)) continue;
  try {
    await run();
  } catch (e) {
    check(`${name}: ran to its end`, false, String(e).split('\n')[0]);
  }
}
check('no console error or warning in any case', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
