// Shared by the OFF-WATCH tools (tools/test-arcade.mjs, tools/capture-arcade.mjs, DECISIONS D-55):
// launch Chromium as the other ship tests do, board the Wren at a beat, and stand the player
// somewhere looking at something.
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';

export const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';

export async function launch() {
  if (process.env.CDP) return chromium.connectOverCDP(process.env.CDP);
  return chromium.launch({
    // This sandbox's own Chromium when the project's Playwright has no browser of its own downloaded.
    executablePath: process.env.PW_EXECUTABLE || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined),
    channel: process.env.PW_CHANNEL || undefined,
    args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required'],
  });
}

/** A page aboard at `beat` ('console' is the blackout, 'doorA' the first beat with power), errors collected. */
export async function aboard(browser, beat, viewport = { width: 1280, height: 720 }, extra = '') {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(`${BASE}?beat=${beat}&coach=off${extra}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true, undefined, { timeout: 240000, polling: 200 });
  await page.evaluate(() => window.__DEBUG__.gameState.setFlag('tutorial_done'));
  await page.waitForTimeout(600);
  return { page, context, errors };
}

/** Stands the player at (x, z) on the deck, turned to look at the world point `at`. */
export async function standLooking(page, x, z, at) {
  await page.evaluate(({ x, z, at }) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const p = scene.player;
    p.rig.position.set(x, 0, z);
    const yaw = Math.atan2(-(at[0] - x), -(at[2] - z));
    p.yaw = yaw;
    p.pitch = Math.atan2(at[1] - 1.7, Math.hypot(at[0] - x, at[2] - z));
    p.rig.rotation.set(0, yaw, 0);
    scene.camera.rotation.set(p.pitch, 0, 0);
  }, { x, z, at });
  await page.waitForTimeout(400);
}

/** The cabinet's screen centre and outward normal, in the world. */
export async function cabinet(page) {
  return page.evaluate(() => {
    const a = window.__DEBUG__.engine.getCurrentScene().ship.arcade;
    return { c: a.screenCentre.toArray(), n: a.screenNormal.toArray(), pos: a.position.toArray() };
  });
}
