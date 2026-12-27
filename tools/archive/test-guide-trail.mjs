// Unit test of the guide trail's route (src/ship/guide/route.ts, DECISIONS D-61) over the ship's own layout
// (interior/shipLayout.ts), with ORION's path-finder read for the player's body: that a way is looked for
// when it should be and not otherwise, that it goes round what is in the way and through the doorways, that
// only the next stretch of it shows, that no arrow jumps or blinks as the player walks, strays or is given
// another objective, that the ring takes over near the end, and that nothing is left once there is nothing
// to lead to. Loads the TypeScript modules straight into Node (type stripping, Node 22.18+); no browser. The
// trail in the real ship, with the real colliders and story, is played by tools/test-guide-flow.mjs.
//
//   node tools/test-guide-trail.mjs
import { GuideRoute } from '../src/ship/guide/route.ts';
import { OrionNav, navPath } from '../src/ship/orion/nav.ts';
import { GUIDE, ORION, PLAYER } from '../src/content/tuning.ts';
import { DOORWAY, LOCKED_IDS, PORTALS, RELINK_TERMINAL, SEATS, STATUS_COLUMN, WAKE_SPOT, ZONES, ZONE_IDS, boxPoint, portal, portalApproach, zoneAt } from '../src/ship/interior/shipLayout.ts';

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

const DT = 1 / 60;
const solid = (x0, x1, z0, z1, y1 = 3) => ({ box: { min: { x: x0, y: 0, z: z0 }, max: { x: x1, y: y1, z: z1 } } });

/** The rooms' walls with a gap at each opening, and the status column: what the layout alone says is solid. */
function walls() {
  const out = [];
  for (const id of ZONE_IDS) {
    const r = ZONES[id];
    for (const [axis, at, lo, hi] of [['z', r.z0, r.x0, r.x1], ['z', r.z1, r.x0, r.x1], ['x', r.x0, r.z0, r.z1], ['x', r.x1, r.z0, r.z1]]) {
      const cuts = PORTALS.filter((p) => p.axis === axis && Math.abs(p.at - at) < 0.7 && (p.low === id || p.high === id)).map((p) => [p.centre - p.width / 2, p.centre + p.width / 2]).sort((a, b) => a[0] - b[0]);
      let from = lo;
      for (const [a, b] of [...cuts, [hi, hi]]) {
        if (a > from) out.push(axis === 'z' ? solid(from, a, at - 0.05, at + 0.05) : solid(at - 0.05, at + 0.05, from, a));
        from = Math.max(from, b);
      }
    }
  }
  const { x, z, radius } = STATUS_COLUMN;
  out.push(solid(x - radius, x + radius, z - radius, z + radius));
  return out;
}
const WALLS = walls();

function deck(furniture = []) {
  const nav = new OrionNav({ ...ORION, ...GUIDE.BODY }, ZONE_IDS.map((id) => ZONES[id]), PORTALS, zoneAt);
  // As ui/GuideTrail.ts reads it: once, with the doors open, and shut again by their flags.
  for (const id of LOCKED_IDS) nav.setOpen(id, true);
  nav.build([...WALLS, ...furniture], []);
  for (const id of LOCKED_IDS) nav.setOpen(id, false);
  return nav;
}
const trail = (furniture) => new GuideRoute(GUIDE, deck(furniture), navPath());

/** How near the way comes to anything solid. */
function room(route, furniture = []) {
  const p = route.way.points;
  let least = Infinity;
  for (let k = 1; k < route.way.count; k++) {
    const n = Math.ceil(Math.hypot(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]) / 0.05);
    for (let s = 0; s <= n; s++) {
      const x = p[2 * k - 2] + ((p[2 * k] - p[2 * k - 2]) * s) / n;
      const z = p[2 * k - 1] + ((p[2 * k + 1] - p[2 * k - 1]) * s) / n;
      for (const { box: b } of [...WALLS, ...furniture]) least = Math.min(least, Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z)));
    }
  }
  return least;
}
const shown = (route) => route.arrows.filter((a) => a.show > 0.05);

/** The farthest an arrow may slide in a sixtieth of a second: a tenth of the farthest it may have to go, and a little. */
const SLIDE = GUIDE.JUMP * 0.15;

/** Runs `seconds` of frames. `walk(t)` gives the player's place; what each frame did is measured. */
function run(route, seconds, walk, goal, { still = false, dt = DT } = {}) {
  const m = { frames: 0, jump: 0, blink: 0, most: 0, bare: 0, looked: route.looked, nearest: Infinity, farthest: 0 };
  let bare = 0;
  for (let t = 0; t < seconds; t += dt) {
    const [x, z, y = 0] = walk(t);
    const was = route.arrows.map((a) => ({ ...a }));
    route.update(dt, x, y, z, typeof goal === 'function' ? goal(t) : goal, still);
    m.frames++;
    m.most = Math.max(m.most, shown(route).length);
    // The longest it goes without two arrows that can be made out.
    bare = route.arrows.filter((a) => a.show > GUIDE.STRENGTH / 2).length < 2 ? bare + dt : 0;
    m.bare = Math.max(m.bare, bare);
    route.arrows.forEach((a, i) => {
      // An arrow is given a place somewhere else only once it can no longer be seen at the one it had.
      if (was[i].show > 0.03) m.jump = Math.max(m.jump, Math.hypot(a.x - was[i].x, a.z - was[i].z));
      m.blink = Math.max(m.blink, Math.abs(a.show - was[i].show));
      if (a.show > 0.05) {
        const d = Math.hypot(a.x - x, a.z - z);
        m.nearest = Math.min(m.nearest, d);
        m.farthest = Math.max(m.farthest, d);
      }
    });
  }
  m.looked = route.looked - m.looked;
  return m;
}
const stand = (x, z, y = 0) => () => [x, z, y];
/** Walks along the route's own way at `speed`, `side` metres to one side of it. */
function along(route, speed, side = 0) {
  const p = route.way.points.slice(0, 2 * route.way.count);
  return (t) => {
    let left = speed * t;
    for (let k = 1; k < p.length / 2; k++) {
      const [ax, az, bx, bz] = p.subarray(2 * k - 2, 2 * k + 2);
      const d = Math.hypot(bx - ax, bz - az);
      if (left <= d) return [ax + ((bx - ax) * left) / d - ((bz - az) / d) * side, az + ((bz - az) * left) / d + ((bx - ax) / d) * side];
      left -= d;
    }
    return [p[p.length - 2], p[p.length - 1]];
  };
}

const BOARD = { x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z };
const PORT = portalApproach(portal('turretPort'), 1, ORION.DOOR_STAND);

// ------------------------------------------------------------------ a new objective
{
  const route = trail();
  run(route, 1, stand(WAKE_SPOT.x, WAKE_SPOT.z), null);
  check('with nothing to lead to there is no trail and no way is looked for', !route.found && route.looked === 0 && shown(route).length === 0 && route.ring.show === 0);
  const m = run(route, 1.5, stand(WAKE_SPOT.x, WAKE_SPOT.z), BOARD);
  const doors = [...route.way.doors.slice(0, route.way.doorCount)].map((i) => PORTALS[i].id);
  check('a new objective: a way is found at once, once, through the doorways that lead there', route.found && m.looked === 1 && doors.join() === 'watchDoor,passCommons,commonsElec', doors.join());
  check('it keeps clear of every wall by more than the player is wide', room(route) >= PLAYER.PLAYER_RADIUS, `${room(route).toFixed(2)} m`);
  const list = shown(route);
  check('only the next stretch of it shows', list.length >= 4 && route.left > 30 && m.farthest <= GUIDE.LENGTH + 0.1, `${list.length} arrows out to ${m.farthest.toFixed(1)} m of ${route.left.toFixed(0)}`);
  check('it starts just ahead of the player, not under them', m.nearest > GUIDE.START && m.nearest < GUIDE.START + GUIDE.SPACING + 0.5, `${m.nearest.toFixed(2)} m`);
  // Each arrow points to the one after it.
  const inOrder = [...list].sort((a, b) => Math.hypot(a.x - WAKE_SPOT.x, a.z - WAKE_SPOT.z) - Math.hypot(b.x - WAKE_SPOT.x, b.z - WAKE_SPOT.z));
  let least = 1;
  for (let i = 1; i < inOrder.length; i++) {
    const [a, b] = [inOrder[i - 1], inOrder[i]];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    least = Math.min(least, ((b.x - a.x) * a.dx + (b.z - a.z) * a.dz) / d);
  }
  check('every arrow points along the way, at the one after it', least > 0.9, `least ${least.toFixed(3)}`);
  const far = inOrder[inOrder.length - 1].show;
  check('the far ones are fainter: they fade in ahead', far < inOrder[1].show * 0.6, `${far.toFixed(2)} against ${inOrder[1].show.toFixed(2)}`);
  // They go out only as the player comes to them: past a corner that is nearer than this, the next would lead into it.
  let reach = 0;
  for (let t = 0; t < (2 * GUIDE.SPACING) / GUIDE.SPEED; t += DT) {
    route.update(DT, WAKE_SPOT.x, 0, WAKE_SPOT.z, BOARD, false);
    reach = Math.max(reach, Math.min(...route.arrows.filter((a) => a.show > 0.25).map((a) => Math.hypot(a.x - WAKE_SPOT.x, a.z - WAKE_SPOT.z))));
  }
  check('at any moment there is one to walk at close by', reach < GUIDE.SPACING + 0.7, `${reach.toFixed(2)} m at the farthest`);
}

// ------------------------------------------------------------------ the glide
{
  const route = trail();
  run(route, 1, stand(WAKE_SPOT.x, WAKE_SPOT.z), BOARD);
  const at = (r) => { const a = r.arrows.reduce((p, q) => (q.show > p.show ? q : p)); return { a, x: a.x, z: a.z }; };
  const one = at(route);
  run(route, 0.5, stand(WAKE_SPOT.x, WAKE_SPOT.z), BOARD);
  const moved = (one.a.x - one.x) * one.a.dx + (one.a.z - one.z) * one.a.dz;
  check('the arrows glide toward the objective, gently', Math.abs(moved - GUIDE.SPEED * 0.5) < 0.08, `${(moved / 0.5).toFixed(2)} m/s`);
  const quiet = trail();
  run(quiet, 1, stand(WAKE_SPOT.x, WAKE_SPOT.z), BOARD, { still: true });
  const two = at(quiet);
  let dim = 1;
  let bright = 0;
  for (let t = 0; t < 1.6; t += DT) {
    quiet.update(DT, WAKE_SPOT.x, 0, WAKE_SPOT.z, BOARD, true);
    dim = Math.min(dim, two.a.lit);
    bright = Math.max(bright, two.a.lit);
  }
  check('under reduced motion they stay where they are, and the wave of light still runs along them', Math.hypot(two.a.x - two.x, two.a.z - two.z) < 1e-6 && bright - dim > GUIDE.WAVE * 0.9, `lit ${dim.toFixed(2)} to ${bright.toFixed(2)}`);
}

// ------------------------------------------------------------------ what of it can be made out
{
  // Asked of the way, so that the answer does not change as arrows glide by somebody standing still.
  const route = trail();
  run(route, 1, stand(WAKE_SPOT.x, WAKE_SPOT.z), BOARD);
  const at = { x: 0, z: 0 };
  const answers = new Set();
  for (let i = 0; i < 180; i++) {
    route.update(DT, WAKE_SPOT.x, 0, WAKE_SPOT.z, BOARD, false);
    answers.add([0.5, 2, 5, 8, 9.5].map((d) => route.shows(d, at)).join());
  }
  check('the stretch that shows is the same from one moment to the next for somebody standing still', answers.size === 1 && [...answers][0] === 'false,true,true,true,false', [...answers].join(' | '));
}

// ------------------------------------------------------------------ reduced motion, wandering
{
  const route = trail();
  run(route, 1, stand(-18, 15), PORT, { still: true });
  const m = run(route, 4, (t) => [-18, 15 + 3.8 * t], PORT, { still: true });
  check('under reduced motion no arrow slides as other ways are found: they fade across', m.looked >= 3 && m.jump < 0.06 && m.bare < 0.5, `${m.looked} ways, ${m.jump.toFixed(3)} m in a frame, ${m.bare.toFixed(2)} s at most without two of them`);
}

// ------------------------------------------------------------------ walking it
for (const [name, dt] of [['60', 1 / 60], ['30', 1 / 30], ['10', 1 / 10]]) {
  const route = trail();
  run(route, 1, stand(WAKE_SPOT.x, WAKE_SPOT.z), BOARD);
  const whole = route.left;
  const walk = along(route, PLAYER.SPRINT_SPEED, 0.3);
  const m = run(route, (whole - 6) / PLAYER.SPRINT_SPEED, walk, BOARD, { dt });
  check(`walked at a sprint, ${name} frames a second: the way is never looked for again`, m.looked === 0 && route.found, `${m.looked} times in ${m.frames} frames`);
  check(`  and no arrow in sight ever jumps`, m.jump < 0.12 + (GUIDE.SPEED * dt) * 2, `${m.jump.toFixed(3)} m in a frame`);
}

// ------------------------------------------------------------------ round an obstacle
{
  // From one side of the status column to the other, and a wall of lockers across the Commons with a gap at one end.
  const route = trail();
  run(route, 1, stand(-8, STATUS_COLUMN.z), { x: -22, z: STATUS_COLUMN.z });
  check('straight across the status column: the way goes round it', route.found && room(route) >= PLAYER.PLAYER_RADIUS && route.way.length > 14.05, `${route.way.length.toFixed(1)} m, ${room(route).toFixed(2)} m clear`);
  const lockers = [solid(-12, -11, 14, 34)];
  const barred = trail(lockers);
  run(barred, 1, stand(-8, 24), { x: -18, z: 22 });
  const crosses = shown(barred).some((a) => a.x > -12.2 && a.x < -10.8 && a.z > 14 && a.z < 34);
  check('a wall across the room: the way goes round its end, and no arrow lies in it', barred.found && room(barred, lockers) >= PLAYER.PLAYER_RADIUS && barred.way.length > 15 && !crosses, `${barred.way.length.toFixed(1)} m for 10 in a straight line`);
}

// ------------------------------------------------------------------ wandering off
{
  const route = trail();
  run(route, 1, stand(-14, 18), BOARD);
  let m = run(route, 1, (t) => [-14 + 0.8 * t, 18 + 0.4 * t], BOARD);
  check('a step to one side is not wandering off', m.looked === 0 && route.found && route.off > GUIDE.HALT_OFF, `${route.off.toFixed(2)} m off`);
  m = run(route, 3, stand(-13.2, 18.4), BOARD);
  check('  but stopping there, it begins at their feet again, and once', m.looked === 1 && route.found && route.off < 0.01, `${m.looked} in 3 s`);
  // Away from it across the Commons for five seconds.
  m = run(route, 5, (t) => [-13.2 + Math.min(10, 3.8 * t), 18.4 + Math.min(12, 2.4 * t)], BOARD);
  check('walking off it finds the way from there, no more often than every half second', m.looked >= 3 && m.looked <= 5 / GUIDE.REPLAN + 1, `${m.looked} times in 5 s`);
  check('  the trail starts at the player again', route.found && route.off < GUIDE.STRAY && m.nearest < 3, `${route.off.toFixed(2)} m off it`);
  // Where the way now goes round the other side of the status column the whole trail changes over: that is the one gap allowed it.
  check('  the arrows slide over to it: none jumps, none blinks out, and the trail is never gone for half a second', m.jump < SLIDE && m.blink < 0.35 && m.bare < 0.5, `${m.jump.toFixed(3)} m and ${m.blink.toFixed(2)} of its strength in a frame, ${m.bare.toFixed(2)} s at most without two of them`);
  // To one side with a corner to go round: past the corner both ways are one.
  const lockers = [solid(-12, -11, 14, 34)];
  const corner = trail(lockers);
  const beyond = { x: -18, z: 22 };
  run(corner, 1.5, stand(-8, 17), beyond, { still: true });
  const before = shown(corner).map((a) => [a.x, a.z]);
  const turned = run(corner, 1.5, stand(-6.4, 17), beyond, { still: true });
  const after = shown(corner).filter((a) => a.x < -11.5);
  const kept = after.every((a) => before.some(([x, z]) => Math.hypot(a.x - x, a.z - z) < 0.05));
  check('  farther on, where the new way joins the old, the arrows are just where they were', kept && after.length >= 2 && turned.looked === 1, `${after.length} of ${shown(corner).length} arrows past the corner`);
}

// ------------------------------------------------------------------ another objective
{
  const route = trail();
  run(route, 1, stand(-20, 20), BOARD);
  const m = run(route, 0.1, stand(-20, 20), PORT);
  check('another objective: the way there is looked for at once', m.looked === 1 && route.found, `${m.looked}`);
  const after = run(route, 1.4, stand(-20, 20), PORT);
  const end = [route.way.points[2 * route.way.count - 2], route.way.points[2 * route.way.count - 1]];
  check('  and the arrows now lead to it', shown(route).length >= 3 && Math.hypot(end[0] - PORT.x, end[1] - PORT.z) < 0.5 && shown(route).every((a) => a.z < 20.5), `ends ${end.map((v) => v.toFixed(1))}`);
  check('  the old ones having faded, not jumped', m.jump < SLIDE && after.jump < SLIDE, `${Math.max(m.jump, after.jump).toFixed(3)} m`);
}

// ------------------------------------------------------------------ arriving, and done
{
  const route = trail();
  run(route, 1, stand(-24, 22), BOARD);
  check('seven metres off, the trail and no ring', !route.near && shown(route).length > 0 && route.ring.show === 0, `${route.left.toFixed(1)} m left`);
  run(route, 1, stand(-28, 22), BOARD);
  check('within five, the ring at its end and no arrows', route.near && route.there && shown(route).length === 0 && route.ring.show > 0.95 && Math.hypot(route.ring.x - BOARD.x, route.ring.z - BOARD.z) < 0.3, `${route.left.toFixed(1)} m left`);
  run(route, 0.5, stand(-25.4, 22), BOARD);
  check('a step back over that line does not swap them again', route.left > GUIDE.ARRIVE && route.near && route.there && shown(route).length === 0, `${route.left.toFixed(1)} m left`);
  run(route, 1, stand(-23, 22), BOARD);
  check('walking away brings the trail back', !route.near && shown(route).length > 0 && route.ring.show === 0, `${route.left.toFixed(1)} m left`);
  // Something just inside the port passage, beside its doorway, from the Commons on the other side of that wall.
  const hidden = { x: -25.9, z: 15.3 };
  const bend = trail();
  run(bend, 1, stand(-24.5, 16.2), hidden);
  const both = (r) => r.left < GUIDE.ARRIVE && r.near && r.ring.show > 0.95 && !r.there && shown(r).length > 0;
  const [left, stays] = [bend.left, both(bend)];
  run(bend, 1, stand(-24.6, 14.6), hidden);
  check('near its end but round a corner from it, the ring is up and the arrows stay until it can be walked straight up to', stays && bend.there && bend.ring.show > 0.95 && shown(bend).length === 0, `${left.toFixed(1)} m left there, ${bend.left.toFixed(1)} from the doorway`);
  // A railing across the straight line, to be walked round: the helm has one either side.
  const railed = trail([solid(-28.05, -27.95, 18.2, 21, 1)]);
  run(railed, 1, stand(-27.4, 20), { x: -29, z: 20 });
  check('  and so with a railing between', both(railed), `${railed.left.toFixed(1)} m left, for 1.6 in a straight line`);
  // A long one, and then a wall: how far it is to walk does not matter for an end in plain view, and does for one in another room.
  const long = trail([solid(-28.05, -27.95, 16.5, 24.5, 1)]);
  run(long, 1, stand(-27.4, 20), { x: -29, z: 20 });
  check('  even where the way round is long', long.left > GUIDE.ARRIVE && long.near && !long.there && long.ring.show > 0.95 && shown(long).length > 0, `${long.left.toFixed(1)} m left`);
  const wall = trail();
  run(wall, 1, stand(-24.6, 19.5), { x: -27.2, z: 19.5 });
  check('  but not on the other side of a wall', wall.found && wall.left > GUIDE.ARRIVE && !wall.near && wall.ring.show === 0, `${wall.left.toFixed(1)} m left, for 2.6 in a straight line`);
  run(route, 1, stand(-28, 22), BOARD);
  run(route, 0.6, stand(-28, 22), null);
  check('the objective done: the ring and the trail are both gone', !route.found && route.ring.show === 0 && route.arrows.every((a) => a.show === 0));
  const m = run(route, 3, stand(-28, 22), null);
  check('  and nothing more is looked for', m.looked === 0);
}

// ------------------------------------------------------------------ from one ring to the next objective
{
  // At the power board with its ring up; the next thing is five and a half metres off, across the room.
  const route = trail();
  run(route, 1, stand(-30.2, 22), BOARD);
  const ring = route.near && route.ring.show > 0.95;
  const next = { x: -27.2, z: 26.6 };
  run(route, 0.1, stand(-30.2, 22), next);
  const trailing = !route.near;
  run(route, 1, stand(-30.2, 22), next);
  check('another objective while the ring is up: the ring goes, and the trail leads on from there', ring && trailing && route.left > GUIDE.ARRIVE && !route.near && route.ring.show === 0 && shown(route).length > 0, `${route.left.toFixed(1)} m to it, ${shown(route).length} arrows`);
  run(route, 1, stand(-28.4, 24.8), next);
  check('  and its ring comes up at the new place, not the old', route.near && Math.hypot(route.ring.x - next.x, route.ring.z - next.z) < 0.3 && route.ring.show > 0.95);
}

// ------------------------------------------------------------------ locked doors, and no way
{
  const route = trail();
  run(route, 1, stand(-22, 14), SEATS.turret.stand);
  check('an objective behind a locked door: the trail leads to that door', route.found && PORTALS[route.way.shut]?.id === 'turretPort' && shown(route).length > 0, PORTALS[route.way.shut]?.id);
  run(route, 1, stand(-30.4, 13.6), SEATS.turret.stand);
  check('  and beside it, no ring says it is reached', route.found && route.left < GUIDE.ARRIVE && !route.near && route.ring.show === 0, `${route.left.toFixed(1)} m left`);
  for (const id of LOCKED_IDS) if (id !== 'bridge') route.setDoor(id, true);
  const m = run(route, 1, stand(-22, 14), SEATS.turret.stand);
  const end = zoneAt(route.way.points[2 * route.way.count - 2], route.way.points[2 * route.way.count - 1]);
  check('the door open, the way goes through it', m.looked === 1 && route.way.shut < 0 && end === 'turret', `ends in ${end}`);
  let up = run(route, 1, stand(-22, 14, 4.72), SEATS.turret.stand);
  check('up on a catwalk there is no way along the deck: no trail', !route.found && shown(route).length === 0 && up.looked <= 3, `${up.looked} looks`);
  up = run(route, 1, stand(-22, 14), SEATS.turret.stand);
  check('  and down again there is', route.found && shown(route).length > 0);
  const boxed = trail([solid(-20.2, -20, 19, 21), solid(-18, -17.8, 19, 21), solid(-20, -18, 19, 19.2), solid(-20, -18, 20.8, 21)]);
  const none = run(boxed, 3, stand(-19, 20), BOARD);
  check('shut in with no way out: none is found, and it is not looked for every frame', !boxed.found && shown(boxed).length === 0 && none.looked <= 3 / GUIDE.REPLAN + 1, `${none.looked} looks in ${none.frames} frames`);
}

// ------------------------------------------------------------------ from every room to every objective
{
  const route = trail();
  for (const id of LOCKED_IDS) route.setDoor(id, true);
  const box = (id) => { const b = boxPoint(portal(id)); return { x: b.x + b.nx * ORION.BOX_STAND, z: b.z + b.nz * ORION.BOX_STAND }; };
  const goals = [BOARD, PORT, portalApproach(portal('turretFore'), -1, ORION.DOOR_STAND), box('turretPort'), box('turretFore'), SEATS.turret.stand, portalApproach(portal('bridge'), 1, ORION.DOOR_STAND), box('bridge'), SEATS.helm.stand];
  let ways = 0;
  let missing = 0;
  let least = Infinity;
  let worst = 0;
  let total = 0;
  for (const id of ZONE_IDS) {
    const r = ZONES[id];
    for (const [u, v] of [[0.5, 0.5], [0.2, 0.25], [0.8, 0.25], [0.2, 0.75], [0.8, 0.75]]) {
      const x = r.x0 + (r.x1 - r.x0) * u;
      const z = r.z0 + (r.z1 - r.z0) * v;
      if (Math.hypot(x - STATUS_COLUMN.x, z - STATUS_COLUMN.z) < 2) continue;
      for (const goal of goals) {
        ways++;
        route.update(0, x, 0, z, null, false);
        const t = performance.now();
        route.update(DT, x, 0, z, goal, false);
        const ms = performance.now() - t;
        total += ms;
        worst = Math.max(worst, ms);
        if (!route.found || route.way.shut >= 0) missing++;
        else least = Math.min(least, room(route));
      }
    }
  }
  check(`from every room to every objective there is a way the player fits along (${ways} ways)`, missing === 0 && least >= PLAYER.PLAYER_RADIUS, `${missing} missing, ${least.toFixed(2)} m at the narrowest; ${(total / ways).toFixed(2)} ms each, ${worst.toFixed(1)} at most`);
}

// ------------------------------------------------------------------ the pool
{
  const route = trail();
  const pool = [...route.arrows];
  const m = run(route, 20, (t) => [-14 + 8 * Math.sin(t), 22 + 8 * Math.cos(t * 0.7)], (t) => (t % 4 < 2 ? BOARD : PORT));
  check('the same arrows are used over and over: none is ever made', route.arrows.length === pool.length && route.arrows.every((a, i) => a === pool[i]) && pool.length <= 12 && m.jump < SLIDE, `${pool.length} arrows, at most ${m.most} showing`);
  check('the doorways are wide enough for an arrow', 2 * (GUIDE.HALF + GUIDE.EDGE) < DOORWAY.width / 2);
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
