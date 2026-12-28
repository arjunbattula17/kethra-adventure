// The whole ship in pictures (DECISIONS D-50; the whole-ship brief, §10): every zone as a player
// meets it, from each doorway looking in and from the middle of each room, with the power back and
// in the blackout, some rooms on Performance as well as Quality, every locked door and every door that
// opens by itself, the title and its level select, the tutorial's prompts, each puzzle and card with the HUD on, the
// story's own places and shots from outside (DECISIONS D-64) and the end card, and the floor plan with its labels. It writes the pictures and
// a contact sheet (index.html) that shows them by area.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/capture-ship-tour.mjs [outDir] [--only lit,dark,low,doors,title,play,story] [--size 1280x720]
//
// Where to stand comes from src/ship/interior/shipLayout.ts, so the tour follows the floor plan. The
// engine rooms and the eight rooms behind self-opening doors have a sheet of their own, taken from
// closer to: tools/capture-rooms.mjs. For
// looking at, not for passing or failing: it exits 1 only on a console error.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUTO_IDS, BOX, LOCKED_IDS, PORTALS, RELINK_TERMINAL, SEATS, WAKE_SPOT, ZONES, WREN_IDS, boxPoint, portal, portalApproach } from '../src/ship/interior/shipLayout.ts';

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const outDir = args[0] && !args[0].startsWith('--') ? args[0] : 'docs/screens/ship-tour';
const only = flag('only', '').split(',').filter(Boolean);
const [width, height] = flag('size', '1280x720').split('x').map(Number);
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
mkdirSync(outDir, { recursive: true });

/** What the contact sheet calls each zone. */
const AREA = {
  watch: 'Watch Room',
  watchPass: 'Hallways',
  commons: 'Commons',
  foreSpine: 'Hallways',
  foreCorridor: 'Hallways',
  bridge: 'Bridge',
  turret: 'Turret Bay',
  portPassage: 'Hallways',
  electrical: 'Electrical',
  aftSpine: 'Hallways',
  cargo: 'Cargo Hold',
  portEngine: 'Engine rooms',
  stbdEngine: 'Engine rooms',
  portLink: 'Hallways',
  stbdLink: 'Hallways',
  driveCore: 'Drive Core',
  medBay: 'Med Bay',
  security: 'Security',
  staffRoom: 'Staff Room',
  crewQuarters: 'Crew Quarters',
  survey: 'Survey Office',
  lifeSupport: 'Life Support',
  comms: 'Comms',
  deflectors: 'Deflectors',
};
/** Behind the doors that open by themselves. Their pictures from inside are tools/capture-rooms.mjs's. */
const OPTIONAL = Object.fromEntries(AUTO_IDS.map((id) => [id, AREA[id]]));
const AREAS = ['Floor plan', 'Title and level select', 'Watch Room', 'Commons', 'Hallways', 'Electrical', 'Turret Bay', 'Bridge', 'Cargo Hold', 'Engine rooms', 'Drive Core', ...Object.values(OPTIONAL), 'Doors', 'Playing it', 'The story'];
/** A door that opens by itself takes this long to be out of the picture; everything else is still at once. */
const DOOR_MS = 1500;
const kebab = (s) => s.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();

/** Standing in a doorway's mouth on `zone`'s side, looking into the zone. Yaw 0 looks at the bow, 90 to port. */
function entering(p, zone) {
  const side = p.high === zone ? 1 : -1;
  const at = portalApproach(p, side, 0.9);
  const yaw = p.axis === 'z' ? (side > 0 ? 180 : 0) : side > 0 ? 270 : 90;
  return { ...at, yaw };
}
/** Every way into every zone, and each room from its middle looking fore and aft. */
function views() {
  const list = [];
  for (const p of PORTALS) {
    for (const zone of [p.low, p.high]) {
      const other = zone === p.low ? p.high : p.low;
      list.push({ zone, name: `${kebab(zone)}-from-${kebab(other)}`, caption: `${AREA[zone]}: in from ${other === 'watch' ? 'the Watch Room' : AREA[other] === 'Hallways' ? 'the hall' : `the ${AREA[other]}`}`, ...entering(p, zone), pitch: ZONES[zone].height > 6 ? 8 : 2, door: p.kind === 'auto' });
    }
  }
  for (const id of WREN_IDS) {
    const r = ZONES[id];
    if (r.kind !== 'room' || id === 'watch' || OPTIONAL[id]) continue;
    if (id === 'portEngine' || id === 'stbdEngine') {
      // The middle of an engine room is the engine: stand at each end of the walkway, on the
      // inboard side, and look across at it.
      const port = id === 'portEngine';
      const x = port ? r.x1 - 1.5 : r.x0 + 1.5;
      list.push({ zone: id, name: `${kebab(id)}-inside-1`, caption: `${AREA[id]}: the ${port ? 'port' : 'starboard'} engine from the forward end of its walkway`, x, z: r.z0 + 1.5, yaw: port ? 130 : 230, pitch: 10 });
      list.push({ zone: id, name: `${kebab(id)}-inside-2`, caption: `${AREA[id]}: the ${port ? 'port' : 'starboard'} engine from the aft end of its walkway`, x, z: r.z1 - 1.5, yaw: port ? 50 : 310, pitch: 10 });
      continue;
    }
    const cx = (r.x0 + r.x1) / 2;
    const cz = (r.z0 + r.z1) / 2;
    // A third of the way in from one end, looking down the room's length to the other.
    const long = r.z1 - r.z0 >= r.x1 - r.x0;
    const spots = long ? [[cx + 1.6, r.z0 + (r.z1 - r.z0) * 0.3, 180], [cx - 1.6, r.z1 - (r.z1 - r.z0) * 0.3, 0]] : [[r.x0 + (r.x1 - r.x0) * 0.3, cz + 1.6, 270], [r.x1 - (r.x1 - r.x0) * 0.3, cz - 1.6, 90]];
    spots.forEach(([x, z, yaw], i) => list.push({ zone: id, name: `${kebab(id)}-inside-${i + 1}`, caption: `${AREA[id]}: inside, looking ${['aft', 'port', 'forward', 'starboard'][[180, 90, 0, 270].indexOf(yaw)]}`, x, z, yaw, pitch: r.height > 6 ? 10 : 2 }));
  }
  list.push({ zone: 'watch', name: 'watch-from-console', caption: 'Watch Room: from the console, looking aft to its doorway', x: 0, z: -3, yaw: 180, pitch: 2 });
  list.push({ zone: 'watch', name: 'watch-waking', caption: 'Watch Room: where the player wakes', x: WAKE_SPOT.x, z: WAKE_SPOT.z, yaw: 0, pitch: 0 });
  list.push({ zone: 'commons', name: 'commons-up', caption: 'Commons: the window ring and the ceiling', x: -19, z: 30, yaw: 300, pitch: 32 });
  list.push({ zone: 'driveCore', name: 'drive-core-up', caption: 'Drive Core: up the core', x: -15.2, z: 70, yaw: 180, pitch: 30 });
  list.push({ zone: 'bridge', name: 'bridge-helm', caption: 'Bridge: the helm and the canopy', x: SEATS.helm.stand.x + 1.6, z: SEATS.helm.stand.z + 1.4, yaw: 15, pitch: 2 });
  list.push({ zone: 'turret', name: 'turret-seat', caption: 'Turret Bay: the seat and the dome', x: SEATS.turret.stand.x + 2.2, z: SEATS.turret.stand.z + 1.6, yaw: 75, pitch: 6 });
  list.push({ zone: 'electrical', name: 'electrical-terminal', caption: 'Electrical: the power board’s terminal', x: RELINK_TERMINAL.approachX + 1.4, z: RELINK_TERMINAL.z, yaw: 90, pitch: 0 });
  return list;
}
const ALL = views();
/** The blackout's pictures: the way Level 1 walks, and each room from its first doorway. */
const DARK = ['watch-waking', 'watch-from-console', 'watch-pass-from-watch', 'commons-from-watch-pass', 'commons-inside-1', 'commons-inside-2', 'commons-up', 'electrical-from-commons', 'electrical-terminal', 'port-passage-from-commons', 'fore-spine-from-commons', 'fore-corridor-from-fore-spine', 'aft-spine-from-commons', 'cargo-from-aft-spine', 'port-engine-from-cargo', 'drive-core-from-cargo', 'drive-core-up'];
const LOW = ['watch-from-console', 'commons-from-watch-pass', 'commons-inside-1', 'electrical-from-commons', 'turret-seat', 'bridge-helm', 'cargo-from-aft-spine', 'stbd-engine-from-cargo', 'drive-core-from-cargo'];

const browser = process.env.CDP ? await chromium.connectOverCDP(process.env.CDP) : await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const problems = [];
const taken = [];

async function open(beat, tier, hud) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => problems.push(`${beat}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${beat}: ${m.text()}`); });
  await page.goto(`${BASE}?beat=${beat}&tier=${tier}&coach=off`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true, undefined, { timeout: 180000, polling: 250 });
  await page.waitForTimeout(1500);
  if (!hud) await page.addStyleTag({ content: '#ui-root, .sound-button { visibility: hidden !important; }' });
  return page;
}
/** Stands the view at a spot and holds it there (the player's own controls off). */
const hold = (page, v) =>
  page.evaluate(({ x, z, yaw, pitch }) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const p = scene.player;
    p.enabled = false;
    p.rig.position.set(x, 0, z);
    p.yaw = (yaw * Math.PI) / 180;
    p.pitch = (pitch * Math.PI) / 180;
    p.rig.rotation.set(0, p.yaw, 0);
    scene.camera.position.set(0, 1.7, 0);
    scene.camera.rotation.set(p.pitch, 0, 0);
  }, v);
/** Stands the player at a spot, looking at a point, still able to press E. */
const stand = (page, x, z, lookX, lookY, lookZ) =>
  page.evaluate(({ x, z, lookX, lookY, lookZ }) => {
    const p = window.__DEBUG__.engine.getCurrentScene().player;
    p.rig.position.set(x, 0, z);
    p.yaw = Math.atan2(-(lookX - x), -(lookZ - z));
    p.pitch = Math.atan2(lookY - 1.7, Math.hypot(lookX - x, lookZ - z));
  }, { x, z, lookX, lookY, lookZ });
async function shot(page, area, name, caption, state) {
  // JPEG at 90, as the repo keeps its screenshots (docs/PROGRESS.md, 2026-09-26): a tour of PNGs is 80 MB.
  const file = `${name}.jpg`;
  await page.screenshot({ path: join(outDir, file), type: 'jpeg', quality: 90 });
  taken.push({ area, file, caption, state });
  console.log(`shot ${file}`);
}
async function walkThrough(beat, tier, names, suffix, state) {
  const page = await open(beat, tier, false);
  for (const v of ALL.filter((w) => !names || names.includes(w.name))) {
    await hold(page, v);
    await page.waitForTimeout(v.door ? DOOR_MS : 700);
    await shot(page, AREA[v.zone], `${v.name}-${suffix}`, v.caption, state);
  }
  await page.close();
}
const want = (group) => only.length === 0 || only.includes(group);

if (want('lit')) await walkThrough('helmLog', 'high', null, 'lit', 'power on · Quality');
if (want('dark')) await walkThrough('console', 'high', DARK, 'dark', 'blackout · Quality');
if (want('low')) {
  await walkThrough('helmLog', 'low', LOW, 'lit-low', 'power on · Performance');
  await walkThrough('console', 'low', ['commons-from-watch-pass', 'electrical-terminal'], 'dark-low', 'blackout · Performance');
}

if (want('doors')) {
  // The locked doors shut, each from the side its hotwire box is on, and the eight that open by themselves.
  const page = await open('doorA', 'high', false);
  for (const id of LOCKED_IDS) {
    const p = portal(id);
    const side = p.box.side === 'high' ? 1 : -1;
    const box = boxPoint(p);
    // Out from the wall, half way along from the door to its box, so both are in the picture.
    const out = portalApproach(p, side, 3.4);
    const at = p.axis === 'z' ? { x: (p.centre + box.x) / 2, z: out.z } : { x: out.x, z: (p.centre + box.z) / 2 };
    await hold(page, { ...at, yaw: p.axis === 'z' ? (side > 0 ? 0 : 180) : side > 0 ? 90 : 270, pitch: 2 });
    await page.waitForTimeout(700);
    await shot(page, 'Doors', `door-${kebab(id)}-locked`, `${id === 'bridge' ? 'The Bridge door: taped, its box burned' : `The Turret Bay’s ${id === 'turretFore' ? 'fore' : 'port'} door and its hotwire box`}`, 'power on · locked');
  }
  for (const id of AUTO_IDS) {
    const p = portal(id);
    // From the hallway or the Commons, never from inside the room.
    const side = p.low === id ? 1 : -1;
    const at = portalApproach(p, side, 2.6);
    await hold(page, { ...at, yaw: p.axis === 'z' ? (side > 0 ? 0 : 180) : side > 0 ? 90 : 270, pitch: 2 });
    await page.waitForTimeout(DOOR_MS);
    await shot(page, 'Doors', `door-${kebab(id)}-open`, `${OPTIONAL[id]}: it opens as a player walks up`, 'power on · open');
  }
  await page.close();
}

/** A page on the game with nothing asked of it but a tier: the title, or whatever the query leads to. */
async function plain(query, storage = null) {
  const context = await browser.newContext({ viewport: { width, height } });
  if (storage) await context.addInitScript((entries) => { for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, storage);
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${query}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${query}: ${m.text()}`); });
  await page.goto(`${BASE}?${query}`, { waitUntil: 'domcontentloaded' });
  return page;
}

if (want('title')) {
  // The title as a first visit finds it, and its level select before and after a whole run.
  // The menu cannot be used until the title is revealed, and a click before then scrolls the screen
  // out of place while it waits.
  let page = await plain('tier=high');
  await page.waitForSelector('.title-screen.revealed', { timeout: 120000 });
  await page.waitForTimeout(4000);
  await shot(page, 'Title and level select', 'title', 'The title: Continue, New game, Levels, Controls, Settings', 'first visit');
  await page.locator('.title-btn[data-action="levels"]').click();
  await page.waitForSelector('.title-levels .level-pick', { timeout: 8000 });
  await page.waitForTimeout(700);
  await shot(page, 'Title and level select', 'title-levels-none', 'Level select before any run: the seven levels listed, none reached yet', 'first visit');
  await page.context().close();

  page = await plain('tier=high', { kethra_levels_v1: '7' });
  await page.waitForSelector('.title-screen.revealed', { timeout: 120000 });
  await page.waitForTimeout(2500);
  await page.locator('.title-btn[data-action="levels"]').click();
  await page.waitForSelector('.title-levels .level-pick', { timeout: 8000 });
  await page.waitForTimeout(700);
  await shot(page, 'Title and level select', 'title-levels-all', 'Level select after a whole run: each of the seven can be started', 'all seven reached');
  await page.context().close();
}

if (want('play')) {
  // The tutorial as a new player meets it: its two prompts, each waiting on the player.
  let page = await plain('beat=wake&tier=high');
  await page.waitForFunction(() => window.__DEBUG__?.flow.director?.teaching === true && !!document.querySelector('.gate .gate-card'), undefined, { timeout: 240000, polling: 250 });
  await page.waitForTimeout(900);
  await shot(page, 'Playing it', 'play-tutorial-1-look', 'Tutorial 1 of 2: click to look around', 'blackout');
  await page.mouse.click(width / 2, height / 2);
  await page.waitForFunction(() => !!document.pointerLockElement, undefined, { timeout: 5000 }).catch(() => {});
  const title = () => page.evaluate(() => document.querySelector('.gate .gate-title')?.textContent ?? '');
  // The mouse moved as a browser reports it under pointer lock, until the prompt is satisfied.
  for (let i = 0; i < 40 && (await title()) !== 'Use W A S D to move'; i++) {
    await page.evaluate(() => document.dispatchEvent(new MouseEvent('mousemove', { movementX: 90, movementY: 0, bubbles: true })));
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(500);
  await shot(page, 'Playing it', 'play-tutorial-2-move', 'Tutorial 2 of 2: W A S D to move', 'blackout');
  await page.context().close();

  // The game as it is played, HUD on: the objective and the map, each puzzle, the cards.
  page = await open('console', 'high', true);
  await page.waitForTimeout(600);
  await shot(page, 'Playing it', 'play-blackout-objective', 'Level 1: awake in the dark, the chevron pointing back to the trail on the deck', 'blackout');
  await stand(page, RELINK_TERMINAL.approachX, RELINK_TERMINAL.z, RELINK_TERMINAL.x, RELINK_TERMINAL.y, RELINK_TERMINAL.z);
  await page.waitForTimeout(600);
  await shot(page, 'Playing it', 'play-electrical-terminal', 'Level 1: at the power board in Electrical', 'blackout');
  await page.keyboard.press('KeyE');
  await page.waitForSelector('.panel-overlay.visible', { timeout: 8000 });
  await page.waitForTimeout(2500);
  await shot(page, 'Playing it', 'play-relink-board', 'Relink: the ship’s power map', 'blackout');
  await page.evaluate(() => window.__kethra.solve('wiring'));
  await page.waitForFunction(() => window.__DEBUG__.flow.director.beat === 'lights', undefined, { timeout: 15000 }).catch(() => {});
  // By the game's own clock: on a machine with no graphics card it runs far behind the wall's.
  for (const [i, wait] of [1.9, 1.6, 0.3].entries()) {
    const from = await page.evaluate(() => window.__DEBUG__.motion.gameTime);
    await page.waitForFunction((t) => window.__DEBUG__.motion.gameTime >= t, from + wait, { timeout: 60000, polling: 16 });
    await shot(page, 'Playing it', `play-lights-return-${i + 1}`, ['Every light comes on at once', 'LEVEL 1 · COMPLETE', 'The view turns to the way out'][i], 'the lights return');
  }
  await page.waitForFunction(() => window.__DEBUG__.flow.director.beat === 'doorA' && window.__DEBUG__.flow.director.free, undefined, { timeout: 20000 }).catch(() => {});
  await page.waitForFunction(() => /LEVEL 2/.test(window.__DEBUG__.flow.levelCard.showing ?? ''), undefined, { timeout: 8000, polling: 50 }).catch(() => {});
  await page.waitForTimeout(500);
  await shot(page, 'Playing it', 'play-level-2-start', 'Level 2 begins', 'power on');
  await page.close();

  page = await open('bypassA', 'high', true);
  const boxA = boxPoint(portal('turretPort'));
  await stand(page, boxA.x + boxA.nx * 1.7, boxA.z + boxA.nz * 1.7, boxA.x, BOX.y, boxA.z);
  await page.waitForTimeout(600);
  await shot(page, 'Playing it', 'play-turret-box', 'Level 2: the hotwire box beside the Turret Bay door', 'power on');
  await page.keyboard.press('KeyE');
  await page.waitForSelector('.panel-overlay.visible', { timeout: 8000 });
  await page.waitForTimeout(2000);
  await shot(page, 'Playing it', 'play-bypass-turret', 'Bypass: the Turret Bay lock', 'power on');
  await page.close();

  page = await open('turretSeat', 'high', true);
  await stand(page, SEATS.turret.stand.x, SEATS.turret.stand.z, SEATS.turret.x, 1.0, SEATS.turret.z);
  await page.waitForTimeout(600);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__DEBUG__.flow.director.beat === 'clearance', undefined, { timeout: 60000 });
  await page.waitForTimeout(5000);
  await shot(page, 'Playing it', 'play-clearance', 'Clearance: the debris on the hull', 'the gunner’s seat');
  await page.close();

  page = await open('bypassB', 'high', true);
  const boxB = boxPoint(portal('bridge'));
  await stand(page, boxB.x + boxB.nx * 1.7, boxB.z + boxB.nz * 1.7, boxB.x, BOX.y, boxB.z);
  await page.waitForTimeout(600);
  await page.keyboard.press('KeyE');
  await page.waitForSelector('.panel-overlay.visible', { timeout: 8000 });
  await page.waitForTimeout(2000);
  await shot(page, 'Playing it', 'play-bypass-bridge', 'Bypass: the Bridge lock, its labels burned', 'power on');
  await page.close();

  page = await open('helmLog', 'high', true);
  await stand(page, SEATS.helm.stand.x, SEATS.helm.stand.z + 2.5, SEATS.helm.x, 1.4, SEATS.helm.z);
  await page.waitForTimeout(900);
  await shot(page, 'Playing it', 'play-bridge-helm', 'Level 3: on the Bridge, the helm ahead', 'power on');
  // The minimap: the whole ship, the rooms walked so far lit, the locks and the objective marked.
  await stand(page, ZONES.commons.x0 + 9, ZONES.commons.z0 + 9, ZONES.commons.x0, 1.6, ZONES.commons.z0);
  await page.waitForTimeout(900);
  await shot(page, 'Playing it', 'play-commons-hud', 'In the Commons with the HUD on: objective, controls, minimap', 'power on');
  await page.locator('#minimap').screenshot({ path: join(outDir, 'play-minimap.png') });
  taken.push({ area: 'Playing it', file: 'play-minimap.png', caption: 'The minimap by itself: the whole ship, the player, the objective dot', state: 'power on' });
  console.log('shot play-minimap.png');
  await page.close();
}

if (want('story')) {
  // The story's people and places, each as its beat finds them: [beat, name, what it is, where to stand and look].
  const PLACES = [
    ['coffee', 'coffee', 'The last quiet night: the crew in the Commons', null],
    ['pods', 'pods', 'The Med Bay: the pods', { x: -20.6, z: 44, at: [-28, 1.4, 44] }],
    ['wreck', 'meridian', 'The Meridian, from its hatch', null],
    ['anchorage', 'anchorage', 'Vessek Anchorage, from the lock', null],
    ['plan', 'plan', 'Everybody awake: the Med Bay', null],
    ['home', 'home', 'Home: the Bridge, clear of the field', null],
  ];
  for (const [beat, name, caption, view] of PLACES) {
    const page = await open(beat, 'high', true);
    if (view) await stand(page, view.x, view.z, ...view.at);
    await page.waitForTimeout(2500);
    await shot(page, 'The story', `story-${name}`, caption, beat);
    await page.close();
  }
  // And from outside, two moments of each shot.
  const page = await open('pods', 'high', true);
  await page.evaluate(async () => {
    const { prep } = await window.__DEBUG__.flow.prepareOutside();
    await prep?.done;
  });
  for (const [name, times] of Object.entries({ adrift: [3, 5.5], graveyard: [4, 16], crossing: [3, 12], return: [3, 12], dock: [2, 7], jump: [1.5, 7], relay: [3, 9] })) {
    await page.evaluate((name) => void window.__DEBUG__.flow.director.away(name, () => {}), name);
    await page.waitForFunction((name) => { const s = window.__DEBUG__.engine.getCurrentScene(); return s?.kind === 'OutsideScene' && s.showing === name && !window.__DEBUG__.flow.isTransitioning(); }, name, { timeout: 60000 });
    for (const at of times) {
      await page.waitForFunction((at) => window.__DEBUG__.engine.getCurrentScene().clock >= at, at, { timeout: 60000, polling: 16 });
      await shot(page, 'The story', `outside-${name}-${at.toFixed(1)}s`, `From outside: ${name}, ${at} s in`, 'outside the ship');
    }
    await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().end(true));
    await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 60000 });
  }
  await page.evaluate(() => void window.__DEBUG__.flow.go('endcard', () => window.__DEBUG__.flow.theEnd()));
  await page.waitForSelector('.end-card', { timeout: 60000 });
  await page.waitForTimeout(6000);
  await shot(page, 'The story', 'end-card', 'The end card', 'after the relay');
  await page.close();
}

// The floor plan (tools/ship-plan.mjs draws it from the same table), as a picture for the sheet.
{
  const page = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
  await page.setContent(`<body style="margin:0;background:#0b0c0f">${readFileSync('docs/screens/ship-tour/plan.svg', 'utf8')}</body>`);
  await page.locator('svg').screenshot({ path: join(outDir, 'overview-plan.png') });
  taken.unshift({ area: 'Floor plan', file: 'overview-plan.png', caption: 'The whole ship from above, bow at the top: every zone, doorway and locked door, and the doors that open by themselves (A)', state: 'the layout table, drawn' });
  await page.close();
}
await browser.close();

// The contact sheet: the pictures already on disk, by area (a partial run with --only keeps the rest).
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const sheetPath = join(outDir, 'shots.json');
let all = taken;
try {
  const before = JSON.parse(readFileSync(sheetPath, 'utf8')).filter((b) => existsSync(join(outDir, b.file)) && !taken.some((t) => t.file === b.file));
  all = [...before, ...taken];
} catch {}
writeFileSync(sheetPath, JSON.stringify(all, null, 1));
const sections = AREAS.map((area) => {
  const shots = all.filter((t) => t.area === area);
  if (!shots.length) return '';
  return `<section><h2>${esc(area)} <span>${shots.length}</span></h2><div class="grid">${shots.map((t) => `<figure><a href="${t.file}"><img loading="lazy" src="${t.file}" alt="${esc(t.caption)}"></a><figcaption>${esc(t.caption)}<small>${esc(t.state)}</small></figcaption></figure>`).join('')}</div></section>`;
}).join('\n');
writeFileSync(join(outDir, 'index.html'), `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Wren: ship tour</title>
<style>
  body { margin: 0; padding: 32px; background: #0b0c0f; color: #d9dce2; font: 15px/1.45 system-ui, sans-serif; }
  h1 { margin: 0 0 4px; font-size: 26px; letter-spacing: 0.04em; }
  p { margin: 0 0 12px; color: #8b93a1; }
  a { color: #f2b13c; }
  h2 { margin: 34px 0 12px; padding-bottom: 6px; border-bottom: 1px solid #f2b13c55; color: #f2b13c; font-size: 15px; letter-spacing: 0.14em; text-transform: uppercase; }
  h2 span { color: #8b93a1; font-weight: 400; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
  figure { margin: 0; background: #14161b; border: 1px solid #23262e; }
  img { display: block; width: 100%; height: auto; }
  figcaption { padding: 8px 10px 10px; }
  small { display: block; color: #8b93a1; }
</style>
<h1>The Wren: ship tour</h1>
<p>${all.length} pictures, taken by tools/capture-ship-tour.mjs from the built game. Click one for its full size.</p>
<p>Most are from before the engines and the rooms behind the self-opening doors (DECISIONS D-58): a door captioned Sealed here opens now. Those are in <a href="../engines-and-rooms/index.html">engines-and-rooms</a>.</p>
${sections}
</html>
`);
console.log(`\n${taken.length} pictures taken, ${all.length} on the sheet: ${join(outDir, 'index.html')}`);
if (problems.length) {
  console.log(`\n${problems.length} console error(s):\n  ${[...new Set(problems)].slice(0, 8).join('\n  ')}`);
  process.exitCode = 1;
}
