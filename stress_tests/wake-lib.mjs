// Shared by the stress scenarios for the game aboard the Wren (s01 to s03): one browser, pages that
// collect every console error, warning and failed request, and the few moves each scenario needs.
import { chromium } from 'playwright';
import { patient } from '../tools/lib/browser.mjs';
import { BOX, RELINK_TERMINAL, SEATS, boxPoint, portal, portalApproach } from '../src/ship/interior/shipLayout.ts';

export const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
export const SAVE_KEY = 'kethra_save_v3_ship';

let failed = 0;
export function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

export async function launch() {
  // CDP=http://127.0.0.1:9333 uses a Chrome already running with --remote-debugging-port, whose shaders are then compiled.
  if (process.env.CDP) return chromium.connectOverCDP(process.env.CDP);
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
  const page = patient(await context.newPage());
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(`error: ${e.message}`));
  page.on('console', (m) => {
    // Not what a software renderer says about itself.
    if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message|KHR_parallel_shader_compile/.test(m.text())) page.problems.push(`${m.type()}: ${m.text()}`);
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
      // The notes that can be picked up here and now, and of those the ones that can be seen.
      notes: (() => {
        const { story } = scene.ship ?? {};
        const mesh = scene.scene.getObjectByName('datapads');
        if (!story || !mesh || !d.flow.director) return null;
        const there = story.pads.map((p, i) => [p.id, i]).filter(([id]) => d.flow.director.helpers.padThere(id));
        const drawn = there.filter(([, i]) => mesh.visible && Math.hypot(...mesh.instanceMatrix.array.slice(i * 16, i * 16 + 3)) > 0.5);
        return { there: there.map(([id]) => id), drawn: drawn.map(([id]) => id) };
      })(),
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

/**
 * Does whatever the game asks next, by standing at it, until `done` says so: E on the objective, the first answer it can give
 * in a conversation, a puzzle solved from inside, a cutscene held away. The flow test walks and plays; this only goes through.
 */
export async function through(page, done, seconds = 60) {
  const end = Date.now() + seconds * 1000;
  let last = '';
  let was = null;
  for (;;) {
    const s = await page.evaluate(() => {
      const d = window.__DEBUG__;
      const scene = d.engine.getCurrentScene();
      const director = d.flow.director;
      const at = director?.objectiveAt();
      const goal = at && director.orion.goal.tx === at.x && director.orion.goal.tz === at.z ? director.orion.goal : null;
      return {
        kind: scene?.kind ?? null, showing: scene?.showing ?? null, busy: d.flow.isTransitioning(), flow: d.flow.state, beat: director?.beat ?? null,
        free: director?.free ?? false, enabled: scene?.player?.enabled ?? false, going: scene?.crossing?.going ?? false,
        goal: goal && [goal.x, goal.z], at: at && [at.x, at.y, at.z], prompt: document.querySelector('#interact-prompt.visible')?.textContent.trim() ?? null,
        // The first answer there that can be given: two of the harbourmaster's need a stat.
        talk: 1 + [...document.querySelectorAll('.talk-answer:not(.leaving)')].findIndex((row) => row.getAttribute('aria-disabled') !== 'true'), skip: document.querySelector('.hold-skip') !== null,
        // What of the puzzles is up: a panel, the laser, the thaw, or a repair's check. Their solvers answer before they are.
        puzzle: document.querySelector('.panel-overlay.visible') !== null ? ({ console: 'relink', bypassA: 'bypass', bypassB: 'bypass', loop: 'coolant', plan: 'craft' }[director?.beat] ?? '') : document.body.classList.contains('checking') ? 'check' : !director?.free && (director?.beat === 'clearance' || director?.beat === 'thaw') ? director.beat : '',
        endCard: document.querySelector('.end-card') !== null,
      };
    });
    last = `beat ${s.beat}, ${s.kind} ${s.showing ?? ''}, prompt ${s.prompt}, free ${s.free}`;
    const at = s.kind === 'OutsideScene' ? s.showing : s.beat;
    if (at && at !== was) console.log(`      … ${(was = at)}`);
    if (done(s)) return s;
    if (Date.now() > end) throw new Error(`stopped at: ${last}`);
    if (!s.busy) {
      if (s.talk) await page.keyboard.press(`Digit${s.talk}`);
      else if (s.kind === 'OutsideScene' && s.going) await page.evaluate(() => window.__kethra.solve('eva'));
      else if (s.kind === 'OutsideScene' && s.skip) {
        await page.keyboard.down('Space');
        await page.waitForTimeout(1100);
        await page.keyboard.up('Space');
      } else if (s.puzzle) {
        await page.waitForTimeout(400);
        await page.evaluate((name) => window.__kethra.solve(name), s.puzzle);
        await page.waitForTimeout(500);
      }
      else if (s.free && s.enabled && s.goal && s.at) {
        await standFacing(page, s.goal[0], s.goal[1], ...s.at);
        await page.waitForTimeout(160);
        if (await page.evaluate(() => document.querySelector('#interact-prompt.visible') !== null)) await page.keyboard.press('KeyE');
      }
    }
    await page.waitForTimeout(140);
  }
}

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
