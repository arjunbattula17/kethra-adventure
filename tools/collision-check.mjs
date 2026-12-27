// Where a player can and cannot walk aboard the Wren, the Thrush and the Anchorage (DECISIONS D-44, D-50,
// D-58, D-64), found by flood-filling the deck from where the player stands with the player's own colliders
// and capsule, in two states of the ship: every door shut (the three locked ones and the eight that open by
// themselves), and every door open. It fails if
//   - any reachable spot is outside every zone of the floor plan (a way through a wall, a shut door or
//     the hull);
//   - with the doors shut, any reachable spot is in a room behind one of them;
//   - with them open, any zone has no deck to walk on;
//   - anything the game asks the player to walk to cannot be reached: the power board, each locked
//     door, each hotwire box, each door that opens by itself, each seat, everything E does something
//     with in the rooms nobody has to visit;
//   - a spot a save or a seat stands the player on is inside a collider, or in the wrong place;
//   - a player standing in a doorway when its door is shut on them cannot walk out of it;
//   - any doorway is less than 2 m clear from side to side (the brief's §8);
//   - a walk between two objectives of the first three levels is over 45 m or over 15 s at walking speed (the
//     brief's §1), or one of the story's later walks, which run the length of the ship, over 90 m or 25 s.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/collision-check.mjs [--map]
//
// Every size comes from src/ship/interior/shipLayout.ts, the table the walls are built from.
import { chromium } from 'playwright';
import { AFT_WALL, AUTO_IDS, AWAY_IDS, DOME, EXTENT, LOCKED_IDS, PORTALS, RELINK_TERMINAL, SEATS, WAKE_SPOT, WREN_IDS, ZONES, boxPoint, portal, portalApproach, portalPoint, zoneAt } from '../src/ship/interior/shipLayout.ts';
import { CHECKPOINTS } from '../src/ship/wake/beats.ts';
import { PLAYER } from '../src/content/tuning.ts';

const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const STEP = 0.2;
const RADIUS = 0.35;
const MIN_DOORWAY = 2.0;
const MAX_WALK_M = 45;
const MAX_WALK_S = 15;
/** The story's walks, from Act 1's Med Bay on, run the length of the ship: they have a limit of their own. */
const MAX_LONG_M = 90;
const MAX_LONG_S = 25;
const round = (ids, by) => ({ x0: Math.min(...ids.map((id) => ZONES[id].x0)) - by, x1: Math.max(...ids.map((id) => ZONES[id].x1)) + by, z0: Math.min(...ids.map((id) => ZONES[id].z0)) - by, z1: Math.max(...ids.map((id) => ZONES[id].z1)) + by });
const WREN = { x0: EXTENT.x0 - 2.5, x1: EXTENT.x1 + 2.5, z0: EXTENT.z0 - 2, z1: EXTENT.z1 + 2 };
/** The two places the story goes to: which zones each is, the beat the player arrives at, and the way back off it. */
const AWAY = [
  { name: 'the Thrush', beat: 'wreck', ids: AWAY_IDS.filter((id) => id.startsWith('thrush')) },
  { name: 'the Anchorage', beat: 'anchorage', ids: AWAY_IDS.filter((id) => id.startsWith('anchorage')) },
];
let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

/** Every spot the game stands the player on that no save resumes at (the seats, and either side of a panel): [what, x, z]. Those a save does are read from the game. */
const at = (what, p) => [what, p.x, p.z];
const STANDS = [
  at('waking', WAKE_SPOT),
  at('at the power board', { x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z }),
  at('inside the Turret Bay’s port door', portalApproach(portal('turretPort'), -1, 1.6)),
  at('out of the gunner’s seat', SEATS.turret.stand),
  at('at the Bridge door', portalApproach(portal('bridge'), 1, 1.6)),
  at('out of the helm seat', SEATS.helm.stand),
];

/** The beats a save resumes at, 'wake' aside: its cinematic stands the player up on the waking spot. */
const RESUMES = [...new Set(CHECKPOINTS.map((c) => c.beat))].filter((beat) => beat !== 'wake');

/** Doorways to measure: [id, axis, at, centre, width, planes through the wall]. */
const DOORWAYS = PORTALS.map((p) => ({
  id: p.id,
  axis: p.axis,
  centre: p.centre,
  width: p.width,
  // The Watch Room's doorway is a 1.2 m tunnel; the rest are a wall's thickness.
  planes: p.id === 'watchDoor' ? [AFT_WALL.face, p.at, AFT_WALL.back] : [p.at - 0.15, p.at, p.at + 0.15],
}));

const browser = process.env.CDP ? await chromium.connectOverCDP(process.env.CDP) : await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });

/**
 * Boots at `beat`, flood-fills from the player's feet, and measures what the checks below need. The doors
 * that open by themselves only do so for someone near them, so here they are held open or shut.
 */
async function survey(beat, autosOpen, BOUNDS = WREN) {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(`${BASE}?beat=${beat}&tier=low&coach=off`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true, undefined, { timeout: 180000, polling: 200 });
  await page.waitForTimeout(1500);
  const result = await page.evaluate(({ STEP, RADIUS, BOUNDS, STANDS, DOORWAYS, LOCKED, RESUMES, autosOpen }) => {
    const { director } = window.__DEBUG__.flow;
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const player = scene.player;
    const autos = scene.ship.autos.doors;
    for (const d of autos) {
      if (autosOpen) d.collider.makeEmpty();
      else d.collider.copy(d.closedBox);
    }
    const boxes = player.colliders.map((c) => c.box);
    const H = 1.8;
    const STEP_OVER = 0.25;
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    // The colliders by 4 m square, so a spot is tested against its neighbours and not the whole ship.
    // A door's box changes as it opens, so the doors' are kept apart and always tested.
    const moving = new Set([...LOCKED.map((id) => scene.ship.doors[id].door.collider), ...autos.map((d) => d.collider)]);
    const CELL = 4;
    const grid = new Map();
    for (const b of boxes) {
      if (moving.has(b) || b.min.x > b.max.x) continue;
      for (let gx = Math.floor((b.min.x - RADIUS) / CELL); gx <= Math.floor((b.max.x + RADIUS) / CELL); gx++)
        for (let gz = Math.floor((b.min.z - RADIUS) / CELL); gz <= Math.floor((b.max.z + RADIUS) / CELL); gz++) {
          const key = `${gx},${gz}`;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(b);
        }
    }
    const hits = (b, x, z) => {
      if (b.max.y <= STEP_OVER || b.min.y >= H || b.min.x > b.max.x) return false;
      const dx = x - clamp(x, b.min.x, b.max.x);
      const dz = z - clamp(z, b.min.z, b.max.z);
      return dx * dx + dz * dz < RADIUS * RADIUS;
    };
    const blocked = (x, z) => {
      for (const b of moving) if (hits(b, x, z)) return true;
      for (const b of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) if (hits(b, x, z)) return true;
      return false;
    };
    const walkable = (x, z) => {
      const y = player.sampleFloorHeight(x, z);
      return y !== null && Math.abs(y) <= 0.45 && !blocked(x, z);
    };
    const cell = (x, z) => [Math.round(x / STEP), Math.round(z / STEP)];
    const start = cell(player.rig.position.x, player.rig.position.z);
    const seen = new Set([start.join(',')]);
    const queue = [start];
    while (queue.length) {
      const [ix, iz] = queue.shift();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = ix + dx;
        const nz = iz + dz;
        const key = `${nx},${nz}`;
        const x = nx * STEP;
        const z = nz * STEP;
        if (seen.has(key) || x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1) continue;
        if (!walkable(x, z)) continue;
        seen.add(key);
        queue.push([nx, nz]);
      }
    }

    const poses = RESUMES.map((beat) => { const p = director.chapterOf(beat)?.stand(beat) ?? director.resumePose(beat); return { beat, x: p.x, z: p.z }; });

    // The walk from one spot to another over the reachable cells, in metres (straight and diagonal
    // steps, so within a few percent of the real line).
    const walk = (from, to) => {
      const a = cell(from[0], from[1]).join(',');
      const goal = cell(to[0], to[1]).join(',');
      if (!seen.has(a) || !seen.has(goal)) return null;
      const dist = new Map([[a, 0]]);
      const open = [[0, a]];
      while (open.length) {
        let best = 0;
        for (let i = 1; i < open.length; i++) if (open[i][0] < open[best][0]) best = i;
        const [d, key] = open.splice(best, 1)[0];
        if (key === goal) return d;
        if (d > dist.get(key)) continue;
        const [ix, iz] = key.split(',').map(Number);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const next = `${ix + dx},${iz + dz}`;
          if (!seen.has(next)) continue;
          if (dx && dz && (!seen.has(`${ix + dx},${iz}`) || !seen.has(`${ix},${iz + dz}`))) continue;
          const nd = d + (dx && dz ? Math.SQRT2 : 1) * STEP;
          if (nd < (dist.get(next) ?? Infinity)) {
            dist.set(next, nd);
            open.push([nd, next]);
          }
        }
      }
      return null;
    };

    // A doorway's clear width: the longest run of spots across it a player's middle can stand on,
    // plus the player's own width, at the narrowest of a few planes through the wall.
    const widths = {};
    for (const d of DOORWAYS) {
      let narrowest = Infinity;
      for (const plane of d.planes) {
        let run = 0;
        let longest = 0;
        for (let u = -d.width / 2 - 0.6; u <= d.width / 2 + 0.6; u += 0.02) {
          const free = d.axis === 'z' ? !blocked(d.centre + u, plane) : !blocked(plane, d.centre + u);
          run = free ? run + 0.02 : 0;
          longest = Math.max(longest, run);
        }
        narrowest = Math.min(narrowest, longest ? longest + RADIUS * 2 : 0);
      }
      widths[d.id] = narrowest;
    }

    // A door shut on a player standing in its doorway: can they still walk out, both ways?
    const escapes = {};
    const doors = [...LOCKED.map((id) => ({ id, door: scene.ship.doors[id].door, portal: scene.ship.doors[id].portal })), ...autos.map((d) => ({ id: d.id, door: d, portal: d.portal }))];
    for (const { id, door, portal } of doors) {
      const wasEmpty = door.collider.min.x > door.collider.max.x;
      door.collider.copy(door.closedBox);
      const x = (door.closedBox.min.x + door.closedBox.max.x) / 2;
      const z = (door.closedBox.min.z + door.closedBox.max.z) / 2;
      escapes[id] = [-1, 1].map((dir) => {
        player.rig.position.set(x, 0, z);
        const step = portal.axis === 'z' ? { x: 0, y: 0, z: dir * 0.12 } : { x: dir * 0.12, y: 0, z: 0 };
        const moved = player.resolveCollisionXZ(player.rig.position.clone().add(step));
        return Math.hypot(moved.x - x, moved.z - z) > 0.05;
      });
      if (wasEmpty) door.collider.makeEmpty();
    }
    return {
      cells: [...seen],
      colliders: boxes.length,
      stands: STANDS.map(([, x, z]) => blocked(x, z)),
      walks: STANDS.slice(0, -1).map((s, i) => walk([s[1], s[2]], [STANDS[i + 1][1], STANDS[i + 1][2]])),
      // Where each checkpoint resumes, and the way from there to where the next one does.
      resumes: poses.map((p) => ({ ...p, clear: walkable(p.x, p.z), reached: seen.has(cell(p.x, p.z).join(',')) })),
      between: poses.slice(0, -1).map((p, i) => walk([p.x, p.z], [poses[i + 1].x, poses[i + 1].z])),
      goal: director.lantern.senses.goal ? { x: director.lantern.goal.x, z: director.lantern.goal.z } : null,
      widths,
      escapes,
      // What E does something with in the optional rooms (zoneKit.ts, Use), and where each seat is got up from.
      uses: scene.ship.uses.map((u) => ({ id: u.id, x: u.target.position.x, z: u.target.position.z, range: u.range ?? 2.6, stand: u.settle ? u.settle.stand : null, clear: u.settle ? !blocked(u.settle.stand.x, u.settle.stand.z) : true })),
    };
  }, { STEP, RADIUS, BOUNDS, STANDS, DOORWAYS, LOCKED: LOCKED_IDS, RESUMES, autosOpen });
  await page.close();
  return { ...result, reach: new Set(result.cells) };
}

const cellsOf = (reach) => [...reach].map((key) => key.split(',').map((n) => Number(n) * STEP));
/** The zone a reachable spot is in. The turret's dome bulges past its bay's port wall. */
const where = (x, z) => {
  const id = zoneAt(x, z);
  if (id) return id;
  const t = ZONES.turret;
  if (x < t.x0 && x >= t.x0 - DOME.depth && Math.abs(z - SEATS.turret.z) <= DOME.halfMouth) return 'turret';
  return null;
};
/** Whether any reachable cell is within `range` of a point: the player can get near enough to use it. */
const near = (reach, p, range) => cellsOf(reach).some(([x, z]) => Math.hypot(x - p.x, z - p.z) <= range);
const list = (pts) => pts.slice(0, 4).map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' | ');

const [shut, open, ...away] = await Promise.all([survey('doorA', false), survey('helmLog', true), ...AWAY.map(({ beat, ids }) => survey(beat, false, round(ids, 3)))]);

const shutCells = cellsOf(shut.reach);
const openCells = cellsOf(open.reach);
const shutStrays = shutCells.filter(([x, z]) => where(x, z) === null);
check(`doors shut: all ${shut.reach.size} reachable spots are inside the floor plan (${shut.colliders} colliders)`, shutStrays.length === 0, list(shutStrays));
const openStrays = openCells.filter(([x, z]) => where(x, z) === null);
check(`doors open: all ${open.reach.size} reachable spots are inside the floor plan`, openStrays.length === 0, list(openStrays));
for (const id of ['turret', 'bridge', ...AUTO_IDS]) {
  const inside = shutCells.filter(([x, z]) => where(x, z) === id);
  check(`doors shut: nobody gets into ${id}`, inside.length === 0, list(inside));
}
for (const id of WREN_IDS) {
  const area = openCells.filter(([x, z]) => where(x, z) === id).length * STEP * STEP;
  check(`${id} has deck to walk on (${area.toFixed(1)} m² reachable)`, area > 6);
}

check('the power board can be reached (within its 3.2 m)', near(shut.reach, RELINK_TERMINAL, 3.2));
for (const id of LOCKED_IDS) {
  const p = portal(id);
  check(`${id}: the door can be reached while shut (within 2.6 m)`, near(shut.reach, portalPoint(p), 2.6));
  // From the box's own side of the wall: the Flight Bay's other box is not this one's.
  const box = boxPoint(p);
  const side = { x: box.x + box.nx * 0.6, z: box.z + box.nz * 0.6 };
  check(`${id}: the hotwire box can be reached from its side (within 2.4 m)`, near(shut.reach, side, 2.4 - 0.6));
  check(`${id}: the doorway is walkable once its door is open`, near(open.reach, portalPoint(p), STEP));
  check(`${id}: a player in the doorway when the door shuts can walk out, either way`, shut.escapes[id].every(Boolean), `low side ${shut.escapes[id][0]}, high side ${shut.escapes[id][1]}`);
}
for (const id of AUTO_IDS) {
  check(`${id}: its door can be walked up to while shut (within 1 m)`, near(shut.reach, portalPoint(portal(id)), 1));
  check(`${id}: a player in the doorway when the door shuts can walk out, either way`, shut.escapes[id].every(Boolean), `low side ${shut.escapes[id][0]}, high side ${shut.escapes[id][1]}`);
}
for (const u of open.uses) {
  check(`${u.id}: it can be reached (within its ${u.range} m)`, near(open.reach, u, u.range - 0.3));
  if (u.stand) check(`${u.id}: getting up from it is onto clear deck that joins the rest`, u.clear && near(open.reach, u.stand, STEP));
}
for (const id of ['turret', 'helm']) check(`the ${id} seat can be reached (within 2.4 m)`, near(open.reach, SEATS[id], 2.4));
STANDS.forEach(([what, x, z], i) => check(`standing spot "${what}" (${x.toFixed(2)}, ${z.toFixed(2)}) is clear of every collider`, !open.stands[i]));

// The two places the story goes to, each from where the player arrives in it.
AWAY.forEach(({ name, beat, ids }, i) => {
  const there = away[i];
  const cells = cellsOf(there.reach);
  const strays = cells.filter(([x, z]) => !ids.includes(where(x, z)));
  check(`${name}: all ${cells.length} reachable spots are inside it`, cells.length > 0 && strays.length === 0, list(strays));
  for (const id of ids) {
    const area = cells.filter(([x, z]) => where(x, z) === id).length * STEP * STEP;
    check(`${name}: ${id} has deck to walk on (${area.toFixed(1)} m² reachable)`, area > 6);
  }
  check(`${name}: the player arrives in it, on clear deck`, there.resumes.find((p) => p.beat === beat).reached);
  check(`${name}: what they are sent to first can be walked to`, there.goal !== null && near(there.reach, there.goal, STEP * 2), JSON.stringify(there.goal));
});

// Every save, from the coffee to the last walk home.
for (const p of open.resumes) {
  const id = where(p.x, p.z);
  const off = AWAY.find((a) => a.beat === p.beat);
  check(`a save at "${p.beat}" stands the player on clear deck, in ${id}`, p.clear && (off ? off.ids.includes(id) : p.reached && WREN_IDS.includes(id)), `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
}

for (const d of DOORWAYS) {
  const w = open.widths[d.id];
  check(`doorway ${d.id} is ${w.toFixed(2)} m clear (at least ${MIN_DOORWAY} m)`, w >= MIN_DOORWAY - 0.02);
}

// The walks the first three levels ask for, each from where the last one left the player.
const WALKS = [
  ['Level 1: waking to the power board', 0],
  ['Level 2: the power board to the Turret Bay', 1],
  ['Level 3: the gunner’s seat to the Bridge door', 3],
  ['Level 3: the Bridge door to the helm', 4],
];
for (const [name, i] of WALKS) {
  const m = open.walks[i];
  const s = m === null ? null : m / PLAYER.WALK_SPEED;
  check(`${name}: ${m === null ? 'no way' : `${m.toFixed(1)} m, ${s.toFixed(1)} s at ${PLAYER.WALK_SPEED} m/s`} (at most ${MAX_WALK_M} m and ${MAX_WALK_S} s)`, m !== null && m <= MAX_WALK_M && s <= MAX_WALK_S);
}

// And the story's after that: from where one of its beats left the player to where the next one did.
open.resumes.slice(0, -1).forEach((from, i) => {
  const to = open.resumes[i + 1];
  if (AWAY.some((a) => a.beat === from.beat || a.beat === to.beat)) return;
  const m = open.between[i];
  const s = m === null ? null : m / PLAYER.WALK_SPEED;
  check(`the walk from "${from.beat}" to "${to.beat}": ${m === null ? 'no way' : `${m.toFixed(1)} m, ${s.toFixed(1)} s`} (at most ${MAX_LONG_M} m and ${MAX_LONG_S} s)`, m !== null && m <= MAX_LONG_M && s <= MAX_LONG_S);
});

if (process.argv.includes('--map')) {
  // The ship from above, bow at the top, port on the left: # reachable, . not.
  for (let z = WREN.z0; z <= WREN.z1; z += STEP * 4) {
    let row = '';
    for (let x = WREN.x0; x <= WREN.x1; x += STEP * 2) row += open.reach.has(`${Math.round(x / STEP)},${Math.round(z / STEP)}`) ? '#' : '.';
    console.log(row);
  }
}
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
