// Where a player can and cannot walk aboard the Wren (DECISIONS D-44), found by flood-filling the
// deck from where the player stands with the player's own colliders and capsule, in two states of
// the ship: both doors shut, and both open. It fails if
//   - with the doors shut, any reachable spot is outside the cabin and the recess in front of each
//     shut leaf (a way through a wall or a door);
//   - with them open, any reachable spot is outside the cabin, the two doorways and the two rooms;
//   - anything the game asks the player to walk to cannot be reached: the console, each door, each
//     hotwire box, each seat, and every spot a save resumes at;
//   - a player standing in a doorway when its door is shut on them cannot walk out of it;
//   - a spot a save or a seat stands the player on is inside a collider.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/collision-check.mjs [--map]
//
// The rooms' sizes come from src/ship/interior/layout.ts, the same numbers the walls are built from.
import { chromium } from 'playwright';
import { AFT_WALL, CABIN, CONSOLE, DOOR, DOORS, ROOMS, SEATS, WAKE_SPOT } from '../src/ship/interior/layout.ts';

const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const STEP = 0.2;
let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });

/** Boots at `beat` and flood-fills from the player's feet. Returns the reachable cells as "ix,iz". */
async function survey(beat) {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(`${BASE}?beat=${beat}&tier=low`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true, undefined, { timeout: 180000, polling: 200 });
  await page.waitForTimeout(1500);
  const result = await page.evaluate((STEP) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const player = scene.player;
    const boxes = player.colliders.map((c) => c.box);
    const R = 0.35;
    const H = 1.8;
    const STEP_OVER = 0.25;
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const blocked = (x, z) => {
      for (const b of boxes) {
        if (b.max.y <= STEP_OVER || b.min.y >= H || b.min.x > b.max.x) continue;
        const dx = x - clamp(x, b.min.x, b.max.x);
        const dz = z - clamp(z, b.min.z, b.max.z);
        if (dx * dx + dz * dz < R * R) return true;
      }
      return false;
    };
    const floor = (x, z) => player.sampleFloorHeight(x, z);
    const start = [Math.round(player.rig.position.x / STEP), Math.round(player.rig.position.z / STEP)];
    const seen = new Set([start.join(',')]);
    const queue = [start];
    while (queue.length) {
      const [ix, iz] = queue.shift();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = ix + dx;
        const nz = iz + dz;
        const key = `${nx},${nz}`;
        if (seen.has(key) || Math.abs(nx * STEP) > 12 || Math.abs(nz * STEP) > 20) continue;
        const y = floor(nx * STEP, nz * STEP);
        if (y === null || Math.abs(y) > 0.45 || blocked(nx * STEP, nz * STEP)) continue;
        seen.add(key);
        queue.push([nx, nz]);
      }
    }
    // A door shut on a player standing in its doorway: can they still walk out, both ways?
    const escapes = {};
    for (const id of ['A', 'B']) {
      const { door } = scene.aft.doors[id];
      const wasEmpty = door.collider.min.x > door.collider.max.x;
      door.collider.copy(door.closedBox);
      const x = door.closedBox.min.x + (door.closedBox.max.x - door.closedBox.min.x) / 2;
      const z = (door.closedBox.min.z + door.closedBox.max.z) / 2;
      escapes[id] = [-1, 1].map((dir) => {
        player.rig.position.set(x, 0, z);
        const moved = player.resolveCollisionXZ(player.rig.position.clone().add({ x: 0, y: 0, z: dir * 0.12 }));
        return Math.abs(moved.z - z) > 0.05;
      });
      if (wasEmpty) door.collider.makeEmpty();
    }
    return { cells: [...seen], blockedAt: (pts) => pts.map(([x, z]) => blocked(x, z)), escapes, colliders: boxes.length };
  }, STEP);
  const blockedAt = (pts) =>
    page.evaluate(({ pts }) => {
      const player = window.__DEBUG__.engine.getCurrentScene().player;
      const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
      return pts.map(([x, z]) => player.colliders.some(({ box: b }) => {
        if (b.max.y <= 0.25 || b.min.y >= 1.8 || b.min.x > b.max.x) return false;
        const dx = x - clamp(x, b.min.x, b.max.x);
        const dz = z - clamp(z, b.min.z, b.max.z);
        return dx * dx + dz * dz < 0.35 * 0.35;
      }));
    }, { pts });
  const stands = await blockedAt(STANDS.map((s) => [s[1], s[2]]));
  await page.close();
  return { reach: new Set(result.cells), escapes: result.escapes, colliders: result.colliders, stands };
}

const inRect = (x, z, r, pad = 0) => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;
const where = (x, z) => {
  if (inRect(x, z, CABIN)) return 'cabin';
  for (const id of ['A', 'B']) if (Math.abs(x - DOORS[id].x) <= DOOR.half && z > CABIN.z1 && z < AFT_WALL.back) return `door ${id}`;
  // The gunner's bay runs past the room's far wall; nobody walks into it (the turret's ring fills its mouth).
  for (const id of ['gunner', 'pilot']) if (inRect(x, z, ROOMS[id])) return id;
  return null;
};
/** Whether any reachable cell is within `range` of a point: the player can get near enough to use it. */
const near = (reach, x, z, range) => [...reach].some((key) => {
  const [ix, iz] = key.split(',').map(Number);
  return Math.hypot(ix * STEP - x, iz * STEP - z) <= range;
});

/** Every spot the game stands the player on: [what, x, z]. */
const STANDS = [
  ['waking', WAKE_SPOT.x, WAKE_SPOT.z],
  ['the console approach', CONSOLE.x, CONSOLE.approachZ],
  ['in front of door A', DOORS.A.x, AFT_WALL.face - 1.4],
  ['in front of door B', DOORS.B.x, AFT_WALL.face - 1.4],
  ['out of the gunner’s seat', SEATS.gunner.x, SEATS.gunner.standZ],
  ['out of the pilot’s seat', SEATS.pilot.x, SEATS.pilot.standZ],
];

const shut = await survey('doorA');
const open = await survey('pilot');

const cellsOf = (reach) => [...reach].map((key) => key.split(',').map((n) => Number(n) * STEP));
const strays = (reach, allowed) => cellsOf(reach).filter(([x, z]) => !allowed.includes(where(x, z)));

// Shut, a doorway still has a recess in front of its leaf (the wall is 1.2 m thick and the leaf is
// in the middle of it); how far in a player gets is the next check's.
const shutStrays = strays(shut.reach, ['cabin', 'door A', 'door B']);
check(`doors shut: all ${shut.reach.size} reachable spots are in the cabin or a doorway's recess (${shut.colliders} colliders)`, shutStrays.length === 0, shutStrays.slice(0, 4).map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' | '));
const openStrays = strays(open.reach, ['cabin', 'door A', 'door B', 'gunner', 'pilot']);
check(`doors open: all ${open.reach.size} reachable spots are in the cabin, a doorway or a room`, openStrays.length === 0, openStrays.slice(0, 4).map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' | '));

check('the navigation console can be reached (within its 3.0 m)', near(shut.reach, CONSOLE.x, CONSOLE.z, 3.0));
for (const id of ['A', 'B']) {
  check(`door ${id} can be reached while shut (within 2.6 m)`, near(shut.reach, DOORS[id].x, AFT_WALL.face, 2.6));
  check(`hotwire box ${id} can be reached (within 2.4 m)`, near(shut.reach, DOORS[id].box.x, AFT_WALL.face, 2.4));
  check(`doorway ${id}: nobody gets past the shut leaf (no spot beyond the middle of the wall)`, !cellsOf(shut.reach).some(([x, z]) => where(x, z) === `door ${id}` && z > (AFT_WALL.face + AFT_WALL.back) / 2 - 0.3));
  check(`doorway ${id} is walkable once its door is open`, cellsOf(open.reach).some(([x, z]) => where(x, z) === `door ${id}`));
  check(`a player in doorway ${id} when its door is shut can walk out, either way`, shut.escapes[id].every(Boolean), `toward the cabin ${shut.escapes[id][0]}, toward the room ${shut.escapes[id][1]}`);
}
for (const id of ['gunner', 'pilot']) {
  check(`the ${id}’s seat can be reached (within 2.4 m)`, near(open.reach, SEATS[id].x, SEATS[id].z, 2.4));
  const inRoom = cellsOf(open.reach).filter(([x, z]) => where(x, z) === id).length;
  check(`the ${id} room has room to walk in (${(inRoom * STEP * STEP).toFixed(1)} m² reachable)`, inRoom * STEP * STEP > 8);
}
STANDS.forEach(([what, x, z], i) => check(`standing spot "${what}" (${x}, ${z}) is clear of every collider`, !open.stands[i]));

if (process.argv.includes('--map')) {
  // The deck from above, console end at the top: # reachable, . not.
  for (let z = CABIN.z0 - 0.4; z <= ROOMS.gunner.z1 + 1.4; z += STEP * 2) {
    let row = '';
    for (let x = CABIN.x0 - 0.6; x <= CABIN.x1 + 0.6; x += STEP) row += open.reach.has(`${Math.round(x / STEP)},${Math.round(z / STEP)}`) ? '#' : '.';
    console.log(row);
  }
}
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
