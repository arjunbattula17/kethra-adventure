// What the tests of ORION's walking frame share: the walk watched frame by frame for what the eye would catch, on
// the body as it is really built and drawn (src/ship/orion/body.ts, rig.ts); a bare walk to watch; and the ship's
// walls and doorways from its layout. Loads the game's TypeScript straight into Node; no browser.
import './ts-hooks.mjs';

const { OrionGait, hipX, OUTER, INNER } = await import('../../src/ship/orion/gait.ts');
const { PIECES, AXLE_PIECE, SLEEVE_PIECE, LEG_PIECE, PAD_PIECE, SLEEVE_REACH, LEG_REACH, posePieces } = await import('../../src/ship/orion/rig.ts');
const { buildShell } = await import('../../src/ship/orion/body.ts');
const { OrionNav, navPath } = await import('../../src/ship/orion/nav.ts');
const { ORION } = await import('../../src/content/tuning.ts');
const { ZONES, WREN_IDS, PORTALS, STATUS_COLUMN, zoneAt } = await import('../../src/ship/interior/shipLayout.ts');
export { OrionGait, hipX, AXLE_PIECE, SLEEVE_PIECE, LEG_PIECE, PAD_PIECE, ORION, navPath };

export const DT = 1 / 60;
const TAU = Math.PI * 2;
export const wrap = (a) => a - TAU * Math.round(a / TAU);
/** The frame reads the same from either broad face. */
export const half = (a) => a - Math.PI * Math.round(a / Math.PI);
export const deg = (a) => `${((a * 180) / Math.PI).toFixed(1)} degrees`;

/** Where a slab's pad is in the world, from the pose alone: down its leg from the shared axle. */
export function pad(p, i) {
  const across = hipX(ORION, i) + p.side[i];
  const fore = p.length[i] * Math.sin(p.pitch[i]);
  return {
    x: p.x + Math.cos(p.yaw) * across - Math.sin(p.yaw) * fore,
    z: p.z - Math.sin(p.yaw) * across - Math.cos(p.yaw) * fore,
    // The body leans about the deck under it, and its legs with it.
    y: (p.axle - p.length[i] * Math.cos(p.pitch[i])) * Math.cos(p.roll) + across * Math.sin(p.roll),
  };
}
const pairOf = (slab) => (slab === 0 || slab === 3 ? OUTER : INNER);

const HIPS = [0, 1, 2, 3].map((i) => hipX(ORION, i));
const pieces = new Float64Array(PIECES * 12);
/**
 * A point of one piece of the body where the mesh draws it (rig.ts gives each piece its turn and
 * shift in the frame; body.ts then stands the frame at the pose's place, turned to its heading).
 */
function drawn(p, piece, x, y, z) {
  const o = piece * 12;
  const fx = pieces[o] * x + pieces[o + 1] * y + pieces[o + 2] * z + pieces[o + 3];
  const fy = pieces[o + 4] * x + pieces[o + 5] * y + pieces[o + 6] * z + pieces[o + 7];
  const fz = pieces[o + 8] * x + pieces[o + 9] * y + pieces[o + 10] * z + pieces[o + 11];
  return [p.x + Math.cos(p.yaw) * fx + Math.sin(p.yaw) * fz, fy, p.z - Math.sin(p.yaw) * fx + Math.cos(p.yaw) * fz];
}
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The mesh as body.ts builds it, before any pose: its corners, which piece each belongs to, and its triangles. */
export const SHELL = buildShell();
/** The body as built, standing at rest: from where to where each piece of it reaches, across, up and fore and aft. */
export const STOOD = (() => {
  posePieces(new OrionGait(ORION).pose, HIPS, pieces);
  const reach = Array.from({ length: PIECES }, () => [0, 1, 2].map(() => [Infinity, -Infinity]));
  SHELL.piece.forEach((piece, v) => {
    const [x, y, z] = SHELL.position.slice(v * 3, v * 3 + 3);
    reach[piece].forEach((span, r) => {
      const o = piece * 12 + r * 4;
      const at = pieces[o] * x + pieces[o + 1] * y + pieces[o + 2] * z + pieces[o + 3];
      span[0] = Math.min(span[0], at);
      span[1] = Math.max(span[1], at);
    });
  });
  return reach;
})();
/** The farthest any of it stands from its middle, across: the caps on the ends of its axle. */
export const HALF_WIDTH = Math.max(...STOOD.map(([across]) => Math.max(-across[0], across[1])));
/** Each way in a list once: opposite ways count as one. */
const ways = (list) => list.filter((a, i) => !list.slice(0, i).some((b) => Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) > 1 - 1e-6));
/** Each pad as built, in its own axes: its corners, the ways its faces look, and the ways its edges run. */
const PADS = [0, 1, 2, 3].map((slab) => {
  const at = (v) => SHELL.position.slice(v * 3, v * 3 + 3);
  const own = SHELL.piece.flatMap((piece, v) => (piece === PAD_PIECE + slab ? [v] : []));
  const corners = own.map(at).filter((a, i, all) => all.findIndex((b) => a.every((c, k) => Math.abs(c - b[k]) < 1e-9)) === i);
  const edges = [];
  for (let k = 0; k < SHELL.index.length; k += 3) {
    if (SHELL.piece[SHELL.index[k]] !== PAD_PIECE + slab) continue;
    for (let e = 0; e < 3; e++) {
      const a = at(SHELL.index[k + e]);
      const b = at(SHELL.index[k + ((e + 1) % 3)]);
      const long = apart(a, b);
      edges.push([0, 1, 2].map((c) => (b[c] - a[c]) / long));
    }
  }
  // The box it fits in: its middle and half its size each way.
  const box = [0, 1, 2].map((c) => [Math.min(...corners.map((p) => p[c])), Math.max(...corners.map((p) => p[c]))]).map(([lo, hi]) => [(lo + hi) / 2, (hi - lo) / 2]);
  return { corners, faces: ways(own.map((v) => SHELL.normal.slice(v * 3, v * 3 + 3))), edges: ways(edges), box };
});
const turned = (piece, v) => [0, 4, 8].map((r) => pieces[piece * 12 + r] * v[0] + pieces[piece * 12 + r + 1] * v[1] + pieces[piece * 12 + r + 2] * v[2]);
/**
 * Whether the boxes two pads fit in are clear of one another as seen along the line between their
 * middles or either pad's own sideways line, as they are in nearly every frame of a walk: then so
 * are the pads, and there is nothing to measure.
 */
function boxesApart(i, j) {
  const [a, b] = [middleOf(i), middleOf(j)];
  const between = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return [between, sidewaysOf(i), sidewaysOf(j)].some((way) => Math.abs(between[0] * way[0] + between[1] * way[1] + between[2] * way[2]) > reachOf(i, way) + reachOf(j, way));
}
/** The middle of a pad's box where the body draws it, and which way its width runs. */
const middleOf = (slab) => {
  const o = (PAD_PIECE + slab) * 12;
  const [[x], [y], [z]] = PADS[slab].box;
  return [0, 4, 8].map((r) => pieces[o + r] * x + pieces[o + r + 1] * y + pieces[o + r + 2] * z + pieces[o + r + 3]);
};
const sidewaysOf = (slab) => [0, 4, 8].map((r) => pieces[(PAD_PIECE + slab) * 12 + r]);
/** How far a pad's box reaches from its middle along a way, times the length of that. */
const reachOf = (slab, [x, y, z]) => {
  const o = (PAD_PIECE + slab) * 12;
  let sum = 0;
  for (let c = 0; c < 3; c++) sum += PADS[slab].box[c][1] * Math.abs(pieces[o + c] * x + pieces[o + 4 + c] * y + pieces[o + 8 + c] * z);
  return sum;
};
/**
 * How far two pads stand in one another where the body draws them (`pieces`): 0 if some way of
 * looking shows a gap between them, and if none does, the least they would have to be moved apart.
 * Each is taken with the hollow round its turntable filled in.
 */
function clash(i, j) {
  if (boxesApart(i, j)) return 0;
  const [a, b] = [i, j].map((slab) => PADS[slab].corners.map((c) => turned(PAD_PIECE + slab, c).map((v, r) => v + pieces[(PAD_PIECE + slab) * 12 + r * 4 + 3])));
  let least = Infinity;
  const gap = (x, y, z) => {
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const c of a) {
      const v = c[0] * x + c[1] * y + c[2] * z;
      if (v < a0) a0 = v;
      if (v > a1) a1 = v;
    }
    for (const c of b) {
      const v = c[0] * x + c[1] * y + c[2] * z;
      if (v < b0) b0 = v;
      if (v > b1) b1 = v;
    }
    least = Math.min(least, a1 - b0, b1 - a0);
    return least <= 0;
  };
  if (gap(1, 0, 0) || gap(0, 1, 0)) return 0;
  for (const slab of [i, j]) for (const n of PADS[slab].faces) if (gap(...turned(PAD_PIECE + slab, n))) return 0;
  for (const p of PADS[i].edges.map((e) => turned(PAD_PIECE + i, e))) {
    for (const q of PADS[j].edges.map((e) => turned(PAD_PIECE + j, e))) {
      const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
      const long = Math.hypot(...n);
      if (long > 1e-3 && gap(n[0] / long, n[1] / long, n[2] / long)) return 0;
    }
  }
  return least;
}
/** Two points of a pad's underside, the middle and a corner: if neither moves, it has neither slid nor scrubbed round. */
const SOLE = [[0, 0, 0], PADS[0].corners.find((c) => c[1] === 0)];

/**
 * Watches a walk frame by frame for what the eye would catch: a planted pad that moved, a leg past
 * its travel, a body that jumped. `note()` after every step of the gait.
 */
export class Watch {
  constructor(gait) {
    this.gait = gait;
    this.slip = 0;
    this.under = 0;
    this.shortest = Infinity;
    this.longest = 0;
    this.sideways = 0;
    this.ankle = 0;
    /** Off the deck between two steps, with no pad down: for how long at the most, and how slow it was going at the slowest in anything but a moment of it. */
    this.airborne = 0;
    this.airborneAt = Infinity;
    this.offDeck = 0;
    this.fastest = 0;
    this.surge = 0;
    this.brake = 0;
    this.leap = 0;
    this.spin = 0;
    this.swing = 0;
    this.lifts = [];
    this.pivots = 0;
    this.gestures = 0;
    this.stops = 0;
    this.stoppedFrom = 0;
    this.scrub = 0;
    this.sunk = 0;
    this.tipped = 0;
    this.bent = 0;
    this.sheathed = Infinity;
    this.headway = Infinity;
    this.loose = 0;
    this.clash = 0;
    this.clock = 0;
    this.up = [NaN, NaN];
    this.aloft = Infinity;
    this.warped = 0;
    this.prev = null;
  }

  note(dt) {
    const g = this.gait;
    const p = g.pose;
    const now = [0, 1, 2, 3].map((i) => pad(p, i));
    // In a frame longer than a pair may be up for, one set down may have been lifted inside it too.
    const stepped = [false, false];
    this.clock += dt;
    let stopped = false;
    for (let e = 0; e < g.eventCount; e++) {
      const ev = g.events[e];
      if (ev.type === 'plant' && ev.pair >= 0) {
        if (dt > ORION.STEP_LEAST) stepped[ev.pair] = true;
        this.aloft = Math.min(this.aloft, this.clock - this.up[ev.pair] + dt);
      }
      if ((ev.type === 'lift' || ev.type === 'pivot') && ev.pair >= 0) this.up[ev.pair] = this.clock;
      if (ev.type === 'lift' && ev.pair >= 0) g.mode === 'walk' ? this.lifts.push(ev.pair) : this.gestures++;
      if (ev.type === 'pivot') ev.pair >= 0 ? this.pivots++ : this.gestures++;
      if (ev.type === 'reach') {
        stopped = true;
        this.stops++;
        this.stoppedFrom = Math.max(this.stoppedFrom, ev.amount);
      }
    }
    for (let i = 0; i < 4; i++) {
      if (p.planted[i]) this.under = Math.max(this.under, Math.abs(now[i].y));
      if (this.prev && this.prev.planted[i] && p.planted[i] && !stepped[pairOf(i)]) {
        this.slip = Math.max(this.slip, Math.hypot(now[i].x - this.prev.pads[i].x, now[i].z - this.prev.pads[i].z));
      }
      this.shortest = Math.min(this.shortest, p.length[i]);
      this.longest = Math.max(this.longest, p.length[i]);
      this.sideways = Math.max(this.sideways, Math.abs(p.side[i]));
      this.ankle = Math.max(this.ankle, Math.abs(p.padYaw[i]));
      if (this.prev) this.swing = Math.max(this.swing, Math.abs(p.pitch[i] - this.prev.pitch[i]) / dt);
    }
    // The same, on the body as it is drawn.
    posePieces(p, HIPS, pieces);
    const soles = [0, 1, 2, 3].map((i) => SOLE.map(([x, y, z]) => drawn(p, PAD_PIECE + i, x, y, z)));
    for (let i = 0; i < 4; i++) {
      if (p.planted[i]) {
        for (const at of soles[i]) this.sunk = Math.max(this.sunk, Math.abs(at[1]));
        const up = drawn(p, PAD_PIECE + i, 0, 1, 0);
        this.tipped = Math.max(this.tipped, Math.hypot(up[0] - soles[i][0][0], up[1] - soles[i][0][1] - 1, up[2] - soles[i][0][2]));
        if (this.prev && this.prev.planted[i] && !stepped[pairOf(i)]) for (let k = 0; k < SOLE.length; k++) this.scrub = Math.max(this.scrub, apart(soles[i][k], this.prev.soles[i][k]));
      }
      // The top of the leg, measured down its sleeve from the axle and off the sleeve's own line.
      const hip = drawn(p, SLEEVE_PIECE + i, 0, 0, 0);
      const below = drawn(p, SLEEVE_PIECE + i, 0, -1, 0);
      const top = drawn(p, LEG_PIECE + i, 0, LEG_REACH, 0);
      const down = (top[0] - hip[0]) * (below[0] - hip[0]) + (top[1] - hip[1]) * (below[1] - hip[1]) + (top[2] - hip[2]) * (below[2] - hip[2]);
      this.bent = Math.max(this.bent, apart(top, [0, 1, 2].map((k) => hip[k] + down * (below[k] - hip[k]))));
      this.sheathed = Math.min(this.sheathed, SLEEVE_REACH - down);
      this.headway = Math.min(this.headway, down);
      this.loose = Math.max(this.loose, apart(soles[i][0], drawn(p, LEG_PIECE + i, 0, 0, 0)));
    }
    for (let i = 0; i < 3; i++) this.clash = Math.max(this.clash, clash(i, i + 1));
    for (let o = 0; o < PIECES * 12; o += 12) {
      for (let a = 0; a < 3; a++) for (let b = a; b < 3; b++) {
        const dot = pieces[o + 4 * a] * pieces[o + 4 * b] + pieces[o + 4 * a + 1] * pieces[o + 4 * b + 1] + pieces[o + 4 * a + 2] * pieces[o + 4 * b + 2];
        this.warped = Math.max(this.warped, Math.abs(dot - (a === b ? 1 : 0)));
      }
    }
    if (!((p.planted[0] && p.planted[3]) || (p.planted[1] && p.planted[2]))) {
      this.offDeck += dt;
      this.airborne = Math.max(this.airborne, this.offDeck);
      if (this.offDeck > 0.1) this.airborneAt = Math.min(this.airborneAt, g.speed);
    } else this.offDeck = 0;
    if (this.prev) {
      // What its walking does not account for, nor its turning over the pads that carry it (never more than a stride's half from under it).
      const turned = Math.abs(wrap(p.yaw - this.prev.yaw));
      this.leap = Math.max(this.leap, Math.hypot(p.x - this.prev.x, p.z - this.prev.z) / dt - Math.max(g.speed, this.prev.speed) * 1.05 - (turned / dt) * (ORION.STRIDE_MAX / 2 + ORION.WALK_SKEW));
      this.spin = Math.max(this.spin, turned / dt);
      this.surge = Math.max(this.surge, (g.speed - this.prev.speed) / dt);
      if (!stopped) this.brake = Math.max(this.brake, (this.prev.speed - g.speed) / dt);
    }
    this.fastest = Math.max(this.fastest, g.speed);
    this.prev = { pads: now, soles, planted: Array.from(p.planted), pitch: Array.from(p.pitch), x: p.x, z: p.z, yaw: p.yaw, speed: g.speed };
  }
}

/** Whether it kept to the deck as it is meant to: always at a walk; in the long steps of a run, off it for a moment between them (`dt`, the frames it was watched at). */
export const onDeck = (w, dt = DT) => w.airborne <= 0.25 + 2 * dt && w.airborneAt >= 2;

/** Every joint within its range: the legs' travel, the pads' side play, the ankles' turn. */
export const inJoint = (w) => w.shortest >= ORION.AXLE - ORION.LEG_IN - 1e-9 && w.longest <= ORION.AXLE + ORION.LEG_OUT + 1e-9 && w.sideways <= ORION.PAD_FLOAT + 1e-9 && w.ankle <= ORION.PAD_TURN + 1e-9;

/** Walks the bare gait for `seconds` under a command that `command(t, gait, cmd)` keeps up to date. */
export function drive(dt, seconds, command) {
  const gait = new OrionGait(ORION);
  const watch = new Watch(gait);
  const cmd = { speed: 0, heading: 0, remain: Infinity, face: NaN, rise: 0 };
  for (let time = 0; time < seconds; time += dt) {
    command(time, gait, cmd);
    gait.step(dt, cmd);
    watch.note(dt);
  }
  return { gait, watch };
}

// ------------------------------------------------------------------ the ship, from its layout alone

/**
 * The rooms whose middle is solid in the game, and a point of each that is not. The status column
 * is the layout's; the rest is built with the scene, in src/ship/zones, and is no data for Node to
 * read: the engines' casings and rails (`buildEngine` in engines.ts, its last `colliders.push`), so
 * a point on the walkway inboard of the rail; and the core inside its railing (`buildDriveCore` in
 * driveCore.ts, the disc of strips), so a point on the deck to starboard of it. Each leaves deck
 * for a player to stand on too, a few metres off, where the checks put them.
 */
const BESIDE = { commons: [STATUS_COLUMN.x + 5, STATUS_COLUMN.z + 4], portEngine: [-26.2, 55], stbdEngine: [-5.2, 55], driveCore: [-10.7, 70.9] };
/** A point well inside each room, walkable in the game: its middle, or where that is solid, beside it. */
export const centre = (id) => BESIDE[id] ?? [(ZONES[id].x0 + ZONES[id].x1) / 2, (ZONES[id].z0 + ZONES[id].z1) / 2];

/**
 * The ship's walls from the layout alone: each room's four sides with a gap at each doorway, the
 * short tunnel where a doorway runs through a thick wall, and the column in the Commons. The leaves of
 * a door that opens by itself are not there: it parts for the frame (src/ship/orion/Orion.ts). No furniture: the game builds that with its scene, and tools/test-orion-flow.mjs has
 * the frame among it.
 */
function walls() {
  const out = [];
  const T = 0.1;
  const add = (x0, x1, z0, z1) => out.push({ box: { min: { x: x0, y: 0, z: z0 }, max: { x: x1, y: 3, z: z1 } } });
  const doorways = PORTALS;
  for (const id of WREN_IDS) {
    const r = ZONES[id];
    // A room is on the low side of a doorway in its far wall and the high side of one in its near wall.
    for (const [axis, at, a, b, far] of [['z', r.z0, r.x0, r.x1, false], ['z', r.z1, r.x0, r.x1, true], ['x', r.x0, r.z0, r.z1, false], ['x', r.x1, r.z0, r.z1, true]]) {
      const gaps = doorways.filter((p) => p.axis === axis && (far ? p.low : p.high) === id).map((p) => [p.centre - p.width / 2, p.centre + p.width / 2]).sort((u, v) => u[0] - v[0]);
      let from = a;
      for (const [g0, g1] of [...gaps, [b, b]]) {
        if (g0 > from) axis === 'z' ? add(from, g0, at - T, at + T) : add(at - T, at + T, from, g0);
        from = Math.max(from, g1);
      }
    }
  }
  for (const p of doorways) {
    if (p.low === null || p.high === null) continue;
    const lo = p.axis === 'z' ? ZONES[p.low].z1 : ZONES[p.low].x1;
    const hi = p.axis === 'z' ? ZONES[p.high].z0 : ZONES[p.high].x0;
    if (hi - lo < 1e-6) continue;
    for (const side of [-1, 1]) {
      const edge = p.centre + (side * p.width) / 2;
      p.axis === 'z' ? add(Math.min(edge, edge + side * 2 * T), Math.max(edge, edge + side * 2 * T), lo, hi) : add(lo, hi, Math.min(edge, edge + side * 2 * T), Math.max(edge, edge + side * 2 * T));
    }
  }
  const col = STATUS_COLUMN;
  add(col.x - col.radius, col.x + col.radius, col.z - col.radius, col.z + col.radius);
  return out;
}
export const WALLS = walls();

/**
 * Three long tables for this test to walk it round, laid as a mess deck's are: side by side in the
 * Commons, their ends two and a half metres from the column. (They are this test's own, not the
 * ship's furniture.)
 */
export const TABLES = [[17.1, 18.9], [20, 21.8], [22.9, 24.7]].map(([z0, z1]) => ({ box: { min: { x: -9.45, y: 0, z: z0 }, max: { x: -3.85, y: 1, z: z1 } } }));

/**
 * And four stacks of cases in the Cargo Hold, the aisles between them a hair wider than the frame
 * must have, and off the grid's squares: where they cross, three squares are clear enough to stand
 * on, and no way leads to them. (This test's own too.)
 */
export const STACKS = [[-22.2, -20.57], [-19.43, -17.6]].flatMap(([x0, x1]) => [[59.9, 62.48], [63.62, 66.2]].map(([z0, z1]) => ({ box: { min: { x: x0, y: 0, z: z0 }, max: { x: x1, y: 2, z: z1 } } })));

/** The ship to find a way in, with these locked doors open, clear of these places, with this furniture. */
export function ship(open = [], clear = [], furniture = []) {
  const nav = new OrionNav(ORION, WREN_IDS.map((id) => ZONES[id]), PORTALS, zoneAt);
  for (const id of open) nav.setOpen(id, true);
  nav.build([...WALLS, ...furniture], clear);
  return nav;
}
const shut = (nav) => PORTALS.map((p, i) => i).filter((i) => !nav.isOpen(i));
/** Whether a straight step goes through a doorway that is shut. */
export function through(nav, ax, az, bx, bz) {
  for (const i of shut(nav)) {
    const p = PORTALS[i];
    const [a0, a1, b0, b1] = p.axis === 'z' ? [az, ax, bz, bx] : [ax, az, bx, bz];
    if ((a0 - p.at) * (b0 - p.at) >= 0) continue;
    const across = a1 + ((b1 - a1) * (p.at - a0)) / (b0 - a0);
    if (Math.abs(across - p.centre) <= p.width / 2) return p.id;
  }
  return null;
}
/** The rooms that can be walked to from one, by the layout's doorways and the doors that are open: worked out here, not by the frame. */
export function reachable(from, open) {
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) {
    const here = queue.shift();
    for (const p of PORTALS) {
      if (p.kind === 'locked' && !open.includes(p.id)) continue;
      const next = p.low === here ? p.high : p.high === here ? p.low : null;
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}
