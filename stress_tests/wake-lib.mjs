// Shared by the stress scenarios for the game aboard the Wren (s01 to s03): one browser, pages that
// collect every console error, warning and failed request, and the few moves each scenario needs.
import { chromium } from 'playwright';
import { BOX, RELINK_TERMINAL, SEATS, boxPoint, portal, portalApproach } from '../src/ship/interior/shipLayout.ts';

export const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
export const SAVE_KEY = 'kethra_save_v3_ship';

let failed = 0;
export function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

export async function launch() {
  return chromium.launch({
    channel: process.env.PW_CHANNEL || undefined,
    args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  });
}

/**
 * A page in its own context (its own storage), with its problems collected on `page.problems`. The page
 * opened before it is closed: no scenario goes back to one, and four or five games left drawing behind
 * the one under test starve it on a laptop until its waits run out.
 */
let last = null;
export async function newPage(browser, { width = 1280, height = 720, storage = null } = {}) {
  await last?.close();
  const context = await browser.newContext({ viewport: { width, height } });
  last = context;
  if (storage) {
    await context.addInitScript((entries) => {
      // Once per tab: a reload must find what the game itself has written since.
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    }, storage);
  }
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(`error: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') page.problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) page.problems.push(`${r.status()} ${r.url()}`);
  });
  return page;
}

/** Waits until the player has the ship to themselves at `beat` (or at any beat, if none is given). */
export async function aboard(page, beat = null, seconds = 120) {
  await page.waitForFunction(
    (beat) => {
      const d = window.__DEBUG__;
      return d?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !d.flow.isTransitioning() && d.flow.director?.free === true && (beat === null || d.flow.director.beat === beat) && d.engine.getCurrentScene().player.enabled;
    },
    beat,
    { timeout: seconds * 1000, polling: 100 },
  );
}

export const boot = async (page, query) => page.goto(BASE + query, { waitUntil: 'domcontentloaded', timeout: 30000 });

export const view = (page) =>
  page.evaluate(() => {
    const d = window.__DEBUG__;
    const scene = d.engine.getCurrentScene();
    const p = scene.player;
    return {
      beat: d.flow.director?.beat ?? null,
      free: d.flow.director?.free ?? false,
      flow: d.flow.state,
      kind: scene.kind,
      objective: d.gameState.data.objective,
      flags: [...d.gameState.data.flags],
      stats: { ...d.gameState.data.attributes },
      x: p?.rig.position.x,
      z: p?.rig.position.z,
      yaw: p?.yaw,
      power: scene.power?.stage ?? null,
      turretFore: scene.ship?.doors.turretFore.door.openness ?? null,
      turretPort: scene.ship?.doors.turretPort.door.openness ?? null,
      bridge: scene.ship?.doors.bridge.door.openness ?? null,
      panel: document.querySelector('.panel-overlay.visible') !== null,
    };
  });

/** The player's eye above the deck (WakeDirector's EYE). */
const EYE = 1.7;

/**
 * Stands the player at x, z looking at the point tx, ty, tz. The stress scenarios place; the flow
 * test walks. Yaw is PlayerController's: 0 looks down -Z, a positive turn is to the left.
 */
export const standFacing = (page, x, z, tx, ty, tz) =>
  page.evaluate(({ x, z, yaw, pitch }) => {
    const p = window.__DEBUG__.engine.getCurrentScene().player;
    p.rig.position.set(x, 0, z);
    p.yaw = yaw;
    p.pitch = pitch;
  }, { x, z, yaw: Math.atan2(x - tx, z - tz), pitch: Math.atan2(ty - EYE, Math.hypot(tx - x, tz - z)) });

/** At Relink's terminal in Electrical, looking at it. */
export const atTerminal = (page) => standFacing(page, RELINK_TERMINAL.approachX, RELINK_TERMINAL.z, RELINK_TERMINAL.x, RELINK_TERMINAL.y, RELINK_TERMINAL.z);

/** Outside a locked door ('turretFore', 'turretPort', 'bridge'), on the side its hotwire box is, looking at the door. */
export const atDoor = (page, id) => {
  const p = portal(id);
  const at = portalApproach(p, p.box.side === 'high' ? 1 : -1, 1.6);
  return p.axis === 'z' ? standFacing(page, at.x, at.z, p.centre, 1.4, p.at) : standFacing(page, at.x, at.z, p.at, 1.4, p.centre);
};

/** In front of a locked door's hotwire box, looking at it. */
export const atBox = (page, id) => {
  const b = boxPoint(portal(id));
  return standFacing(page, b.x + b.nx * 1.7, b.z + b.nz * 1.7, b.x, BOX.y, b.z);
};

/** Behind a seat ('turret', 'helm'), where a player stands to take it, looking at it. */
export const atSeat = (page, which) => standFacing(page, SEATS[which].stand.x, SEATS[which].stand.z, SEATS[which].x, 1.0, SEATS[which].z);

export const wait = (page, seconds) => page.waitForTimeout(seconds * 1000);

/**
 * Esc as a player presses it. A browser releases a captured mouse on a real Esc and the game takes
 * that release as the request to pause; a scripted Esc does not release it, so this does first.
 */
export async function pressEsc(page) {
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(80);
  // Released by the script, the game has already paused; pressing Esc again would close the menu.
  if (await page.evaluate(() => document.querySelector('.panel-overlay.visible #pause-panel') !== null)) return;
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
}

export function done(pages = []) {
  for (const page of pages) {
    const unique = [...new Set(page.problems)];
    check('no console error or warning, and no missing file', unique.length === 0, unique.slice(0, 5).join(' | '));
  }
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
}
