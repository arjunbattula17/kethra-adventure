// Checks Kethra's land (src/planets/kethra/land.ts) and where its places stand (places.ts) against
// what the level promises a player on foot: every road and trail can be walked from end to end,
// every machine, tender, stone and find can be walked up to from the landing, the stair and the
// bridge are climbed a step at a time, there is no way out of the valley, nowhere a person can walk
// into and not walk back out of, and the water never comes up to the eyes. Loads the TypeScript
// modules straight into Node (type stripping, Node 23.6+); no browser.
//
// It walks the land by the player's own rule (PlayerController.stepTooHigh): a step is refused
// where the ground cannot be stood on or rises more than MAX_STEP_UP at once. It does not know the
// colliders of the stonework, the trees or the tenders, which only take ground away around
// themselves; tools/test-kethra-flow.mjs walks and uses the real level in a browser.
//
//   node tools/test-kethra-land.mjs
import { buildLand, BRIDGE, POND, POOL, SITES, STAIR, WORLD } from '../src/planets/kethra/land.ts';
import { HEART_AT, REACH, ROBOT_AT, SKIFF_OFFSET, SLEEPER_AT, STATIONS, STELES } from '../src/planets/kethra/places.ts';
import { PLAYER } from '../src/content/tuning.ts';

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

const land = buildLand();

// ---------------------------------------------------------------- the walk
/** The grid the walk is tried on, and how finely each stride between two of its points is taken. */
const CELL = 0.5;
const STRIDE = 0.1;
const cols = Math.floor((WORLD.maxX - WORLD.minX) / CELL) + 1;
const rows = Math.floor((WORLD.maxZ - WORLD.minZ) / CELL) + 1;
const xOf = (i) => WORLD.minX + i * CELL;
const zOf = (j) => WORLD.minZ + j * CELL;
const cellOf = (x, z) => Math.round((z - WORLD.minZ) / CELL) * cols + Math.round((x - WORLD.minX) / CELL);

/** Whether a person standing at (x0, z0) can walk straight to (x1, z1). */
function canWalk(x0, z0, x1, z1) {
  const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / STRIDE);
  let feet = land.groundAt(x0, z0);
  for (let k = 1; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n;
    const z = z0 + ((z1 - z0) * k) / n;
    if (!land.canStand(x, z)) return false;
    const ground = land.groundAt(x, z);
    if (ground - feet > PLAYER.MAX_STEP_UP) return false;
    feet = ground;
  }
  return true;
}

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Every grid point that can be walked to from `start` (or, backwards, that `start` can be walked to from). */
function flood(start, backwards = false) {
  const seen = new Uint8Array(cols * rows);
  const queue = [start];
  seen[start] = 1;
  while (queue.length) {
    const at = queue.pop();
    const i = at % cols;
    const j = (at - i) / cols;
    for (const [di, dj] of NEIGHBOURS) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
      const next = nj * cols + ni;
      if (seen[next]) continue;
      const ok = backwards ? canWalk(xOf(ni), zOf(nj), xOf(i), zOf(j)) : canWalk(xOf(i), zOf(j), xOf(ni), zOf(nj));
      if (!ok) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return seen;
}

const landing = cellOf(SITES.landing.x, SITES.landing.z);
const reached = flood(landing);
const canReturn = flood(landing, true);
const reachedCount = reached.reduce((n, v) => n + v, 0);
check('the landing can be stood on, and there is ground to walk from it', land.canStand(SITES.landing.x, SITES.landing.z) && reachedCount > 1000, `${Math.round(reachedCount * CELL * CELL)} square metres of walkable ground`);

/** How far (x, z) is from the nearest ground walked to from the landing. */
function nearestReached(x, z, within) {
  let best = Infinity;
  const span = Math.ceil(within / CELL) + 1;
  const ci = Math.round((x - WORLD.minX) / CELL);
  const cj = Math.round((z - WORLD.minZ) / CELL);
  for (let j = cj - span; j <= cj + span; j++) {
    for (let i = ci - span; i <= ci + span; i++) {
      if (i < 0 || j < 0 || i >= cols || j >= rows || !reached[j * cols + i]) continue;
      best = Math.min(best, Math.hypot(xOf(i) - x, zOf(j) - z));
    }
  }
  return best;
}

// ---------------------------------------------------------------- roads and trails
{
  const blocked = land.paths.filter((p) => !land.canStand(p.x, p.z) || !reached[cellOf(p.x, p.z)]);
  check('every road and trail is walked from the landing along its whole length', blocked.length === 0, blocked.slice(0, 3).map((p) => `${p.path} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`).join(', '));
  const ids = [...new Set(land.paths.map((p) => p.path))];
  check('three roads leave the crossing, to the west, the east and the north', ['west', 'east', 'north'].every((id) => ids.includes(id)) && land.paths.some((p) => p.path === 'south'));
  for (const [id, site] of [['south', 'crossing'], ['west', 'hollow'], ['east', 'sluice'], ['north', 'heart']]) {
    const end = land.paths.filter((p) => p.path === id).at(-1);
    check(`the ${id} road ends in its clearing`, Math.hypot(end.x - SITES[site].x, end.z - SITES[site].z) < SITES[site].r, `(${end.x}, ${end.z})`);
  }
}

// ---------------------------------------------------------------- every place can be walked up to
{
  // A person's eyes are above the ground and what they reach for is not always at their height, so
  // the ground they stand on has to come this much nearer than the reach itself.
  const SLACK = 0.6;
  const places = [
    ...Object.entries(STATIONS).map(([id, p]) => [`the ${id} machine`, p, REACH.station]),
    ...Object.entries(ROBOT_AT).map(([id, p]) => [`the tender ${id}`, p, REACH.robot]),
    ...Object.entries(STELES).map(([id, p]) => [`the ${id} stone`, p, REACH.stele]),
    ['the traders’ box', SITES.cache, REACH.find],
    ['the still tender', SLEEPER_AT, REACH.sleeper],
    ['the skiff', { x: SITES.landing.x + SKIFF_OFFSET.x, z: SITES.landing.z + SKIFF_OFFSET.z }, REACH.skiff],
  ];
  for (const [name, p, reach] of places) {
    const d = nearestReached(p.x, p.z, reach);
    check(`${name} can be walked up to`, d <= reach - SLACK, `nearest walkable ground ${d.toFixed(2)} m away, reach ${reach} m`);
  }
  check('the Heart stands in its clearing, past the call-stone', Math.hypot(HEART_AT.x - SITES.heart.x, HEART_AT.z - SITES.heart.z) < SITES.heart.r && HEART_AT.z < STATIONS.rite.z);
}

// ---------------------------------------------------------------- the stair and the bridge
{
  let worstRise = 0;
  let last = land.groundAt(STAIR.x, STAIR.zFoot + 1);
  const foot = last;
  for (let z = STAIR.zFoot + 1; z >= STAIR.zHead - 1; z -= 0.05) {
    const y = land.groundAt(STAIR.x, z);
    worstRise = Math.max(worstRise, y - last);
    last = y;
  }
  check('the stair is climbed a step at a time, foot to head', worstRise <= PLAYER.MAX_STEP_UP && last - foot > 6, `tallest step ${worstRise.toFixed(2)} m of ${PLAYER.MAX_STEP_UP} m, climb ${(last - foot).toFixed(1)} m`);
  check('the stair’s head is the Heart’s clearing', Math.abs(last - SITES.heart.y) <= PLAYER.MAX_STEP_UP, `${last.toFixed(2)} against ${SITES.heart.y}`);

  let dry = Infinity;
  for (let z = BRIDGE.z0 + 0.1; z < BRIDGE.z1; z += 0.25) {
    const depth = land.waterDepthAt(BRIDGE.x, z);
    if (depth > 0) dry = Math.min(dry, land.groundAt(BRIDGE.x, z) - (land.heightAt(BRIDGE.x, z) + depth));
  }
  check('the bridge’s deck is above the stream', dry > 0.3, `${dry.toFixed(2)} m clear of the water`);
  const ends = [BRIDGE.z0, BRIDGE.z1].map((z) => Math.abs(land.groundAt(BRIDGE.x, z + 0.15) - land.groundAt(BRIDGE.x, z - 0.15)));
  check('the road meets the bridge at both ends without a step too tall', Math.max(...ends) <= PLAYER.MAX_STEP_UP, ends.map((e) => e.toFixed(2)).join(', '));
}

// ---------------------------------------------------------------- the valley's edge, and the water
{
  let escaped = 0;
  let stranded = 0;
  let deepest = 0;
  let deepestAt = '';
  const EDGE = 6;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      if (!reached[j * cols + i]) continue;
      const x = xOf(i);
      const z = zOf(j);
      if (x < WORLD.minX + EDGE || x > WORLD.maxX - EDGE || z < WORLD.minZ + EDGE || z > WORLD.maxZ - EDGE) escaped++;
      if (!canReturn[j * cols + i]) stranded++;
      const depth = land.waterDepthAt(x, z);
      if (depth > deepest) {
        deepest = depth;
        deepestAt = `(${x}, ${z})`;
      }
    }
  }
  check('no walk from the landing comes near the edge of the modelled land', escaped === 0, `${escaped} points`);
  check('from everywhere that can be walked to, the landing can be walked back to', stranded === 0, `${stranded} points`);
  check('the water where a person can walk never comes up to the eyes', deepest < PLAYER.EYE_HEIGHT - 0.5, `deepest ${deepest.toFixed(2)} m at ${deepestAt}`);
  check('the pond’s deep middle and the pool are told apart: the pond is kept out of', !land.canStand(POND.x, POND.z) && land.canStand(POOL.x + POOL.r + 2.5, POOL.z));
}

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
