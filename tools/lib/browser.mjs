// The browser the room tools drive (tools/test-engine-room.mjs, test-rooms.mjs, capture-rooms.mjs,
// room-density.mjs). They start one of their own, or with CDP=http://127.0.0.1:9333 use one already
// running with --remote-debugging-port, whose shaders are then already compiled: a run takes half a
// minute instead of two on a laptop.
import { chromium } from 'playwright';

export const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';

/**
 * SLOW=3 waits three times as long for everything, for a machine that draws without a graphics card: below ten
 * frames a second the game's own time is behind the clock on the wall, and a wait made for one is over too soon.
 */
export const SLOW = Math.max(1, Number(process.env.SLOW ?? 1));
export function patient(page) {
  if (SLOW === 1) return page;
  const { waitForFunction, waitForSelector, waitForTimeout } = page;
  const longer = (options = {}) => ({ ...options, timeout: (options.timeout ?? 30000) * SLOW });
  page.waitForFunction = (test, arg, options) => waitForFunction.call(page, test, arg, longer(options));
  page.waitForSelector = (selector, options) => waitForSelector.call(page, selector, longer(options));
  page.waitForTimeout = (ms) => waitForTimeout.call(page, ms * SLOW);
  return page;
}

export async function openBrowser() {
  const browser = process.env.CDP
    ? await chromium.connectOverCDP(process.env.CDP)
    : await chromium.launch({
        channel: process.env.PW_CHANNEL || 'chrome',
        args: ['--use-gl=angle', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
      });
  // A window of its own for each page: of several tabs in one window only the front one is drawn, and a
  // game in any other stands still.
  const newPage = async () => {
    const context = await browser.newContext();
    const page = patient(await context.newPage());
    page.once('close', () => void context.close().catch(() => {}));
    return page;
  };
  return { context: { newPage }, close: () => browser.close() };
}

/** Opens the game aboard at a beat, waits until it is in the player's hands, and collects what goes wrong. */
/** By default at the beat where the ship is all lit, every door is open, and nobody is about: the 02:14 log not yet played. */
export async function board(context, { beat = 'helmLog', tier = 'low', width = 960, height = 540, query = '' } = {}) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewportSize({ width, height });
  // The address differs each time: a static server may let a browser keep an old index.html.
  await page.goto(`${BASE}?beat=${beat}&tier=${tier}&coach=off&v=${Date.now()}${query}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true, undefined, { timeout: 180000, polling: 150 });
  await page.waitForTimeout(500);
  return { page, errors };
}

export async function settled(page) {
  const due = await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene()?.quickLights === true && window.__DEBUG__.engine.upgradedKinds.size === 0);
  if (due) {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__DEBUG__.engine.upgradedKinds.size > 0, undefined, { timeout: 900000, polling: 200 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.__DEBUG__.engine.paused, undefined, { timeout: 60000, polling: 100 });
  }
  await page.waitForFunction(() => window.__DEBUG__.engine.preparing === 0, undefined, { timeout: 600000, polling: 200 });
}

/** Holds a key until `done` (a function of the player's feet, run in the page) is true, or `ms` have passed. Returns where they are. */
export async function walk(page, key, done, arg, ms = 9000) {
  await page.keyboard.down(key);
  await page.waitForFunction(({ body, arg }) => new Function('p', 'a', `return ${body}`)(window.__DEBUG__.engine.getCurrentScene().player.rig.position, arg), { body: done, arg }, { timeout: ms, polling: 30 }).catch(() => {});
  await page.keyboard.up(key);
  return page.evaluate(() => { const p = window.__DEBUG__.engine.getCurrentScene().player.rig.position; return { x: p.x, y: p.y, z: p.z }; });
}

/** Stands the player at a spot with their own controls, facing `yaw` degrees (0 the bow, 90 to port), feet at `y`. */
export const standAt = (page, x, z, yaw = 0, pitch = 0, y = 0) =>
  page.evaluate(({ x, z, yaw, pitch, y }) => {
    const p = window.__DEBUG__.engine.getCurrentScene().player;
    p.enabled = true;
    p.rig.position.set(x, y, z);
    p.velocityY = 0;
    p.yaw = (yaw * Math.PI) / 180;
    p.pitch = (pitch * Math.PI) / 180;
  }, { x, z, yaw, pitch, y });

export function checker() {
  let failed = 0;
  return {
    check(name, ok, detail = '') {
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
      if (!ok) failed++;
    },
    finish() {
      console.log(failed ? `\n${failed} failed` : '\nall passed');
      return failed ? 1 : 0;
    },
  };
}
