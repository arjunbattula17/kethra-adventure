// Unit test of ORION's walking frame (src/ship/orion) against what DESIGN §10.5 asks of it: a walk
// in which a planted foot never slides and no joint leaves its range, at any frame rate; a way
// through the ship found from the layout's own rooms and doorways (interior/shipLayout.ts), never
// through a door that is shut; a frame that waits at such a door, keeps its distance following,
// stops for a player who falls behind when leading, steps out of the way, stands nowhere it would
// block, and goes quiet whenever the game has the player's attention; and lines that name nothing
// the player has not found. The ids in brackets are the rows of docs/ORION_CHECKLIST.md, which the
// last check here holds to these two files. Loads the TypeScript modules straight into Node (type stripping, Node 23.6+); no
// browser. The body's mesh is built here too (body.ts), but not its skin, which wants a canvas. The frame in the real ship, with the real colliders, interaction system and story, is
// played by tools/test-orion-flow.mjs.
//
//   node tools/test-orion.mjs
//   node tools/test-orion.mjs --table candidate.json    the same checks with ORION keys replaced
//                                                       from a JSON file, for tuning
//   node tools/test-orion.mjs --part=1/4                a share of them, to run the four side by side:
//                                                       all of it in one is some ten minutes on a laptop
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { OrionGait, hipX, OUTER, INNER } from '../src/ship/orion/gait.ts';
import { PIECES, AXLE_PIECE, SLEEVE_PIECE, LEG_PIECE, PAD_PIECE, SLEEVE_REACH, LEG_REACH, posePieces } from '../src/ship/orion/rig.ts';
import { OrionNav, navPath } from '../src/ship/orion/nav.ts';
import { OrionMind, swingRoom } from '../src/ship/orion/mind.ts';
import { OrionLines, ORION_LINES, ROOM_LINES, PLACE_NAMES, ARRIVAL_LINES, allowed, everyLine, sightsIn } from '../src/ship/orion/lines.ts';
import { ORION as SHIPPED, PLAYER } from '../src/content/tuning.ts';
import { STRINGS, t, wordCount } from '../src/content/strings.ts';
import { AUTO_IDS, ZONES, ZONE_IDS, PORTALS, SEATS, STATUS_COLUMN, zoneAt, portal, portalApproach, portalPoint, boxPoint } from '../src/ship/interior/shipLayout.ts';
import { BEAT_ORDER, reached } from '../src/ship/wake/beats.ts';
import { NEVER, TOLD, leaksOf } from './lib/orion-secrets.mjs';

const tableArg = process.argv.indexOf('--table');
const ORION = tableArg > 0 ? { ...SHIPPED, ...JSON.parse(readFileSync(process.argv[tableArg + 1], 'utf8')) } : SHIPPED;

// The checks are in blocks that share nothing but what is defined outside them. With --part=k/n this run
// does every n-th block, and every n-th of the places the longest check goes to (`placed`).
const [PART, PARTS] = (/^--part=(\d+)\/(\d+)$/.exec(process.argv.find((a) => a.startsWith('--part=')) ?? '') ?? [0, 1, 1]).slice(1).map(Number);
let block = 0;
let placed = 0;
const mine = () => block++ % PARTS === PART - 1;

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

const DT = 1 / 60;
/** What the eye takes for a snap and for a pop, whatever the tuning table says: a turn quicker than this (rad/s: a quarter turn in a third of a second), and a pad up for less than this (seconds: four frames). */
const SNAP = 4.5;
const POP = 0.066;
const RATES = [1 / 240, 1 / 60, 1 / 30, 0.1];
/** A bend in a walk, and when in the walk it comes. */
const BEND = 0.7;
const BEND_AT = 3;
const TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU);
/** The frame reads the same from either broad face. */
const half = (a) => a - Math.PI * Math.round(a / Math.PI);
const deg = (a) => `${((a * 180) / Math.PI).toFixed(1)} degrees`;
/** The same small generator the game seeds its streams with (src/core/rng.ts). */
function stream(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let v = Math.imul(a ^ (a >>> 15), 1 | a);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where a slab's pad is in the world, from the pose alone: down its leg from the shared axle. */
function pad(p, i) {
  const across = hipX(ORION, i) + p.side[i];
  const fore = p.length[i] * Math.sin(p.pitch[i]);
  return {
    x: p.x + Math.cos(p.yaw) * across - Math.sin(p.yaw) * fore,
    z: p.z - Math.sin(p.yaw) * across - Math.cos(p.yaw) * fore,
    y: p.axle - p.length[i] * Math.cos(p.pitch[i]),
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
/** body.ts and what it imports leave the ending off their imports, as the game's bundler allows; Node wants it. */
async function bodyModule() {
  registerHooks({
    resolve(name, context, next) {
      if (!name.startsWith('.') || !context.parentURL?.includes('/src/')) return next(name, context);
      const file = [name, `${name}.ts`, `${name}/index.ts`].map((n) => new URL(n, context.parentURL)).find((u) => u.pathname.endsWith('.ts') && existsSync(fileURLToPath(u)));
      return next(file ? file.href : name, context);
    },
  });
  return import('../src/ship/orion/body.ts');
}
const { buildShell } = await bodyModule();
/** The mesh as body.ts builds it, before any pose: its corners, which piece each belongs to, and its triangles. */
const SHELL = buildShell();
/** The body as built, standing at rest: from where to where each piece of it reaches, across, up and fore and aft. */
const STOOD = (() => {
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
const HALF_WIDTH = Math.max(...STOOD.map(([across]) => Math.max(-across[0], across[1])));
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
class Watch {
  constructor(gait) {
    this.gait = gait;
    this.slip = 0;
    this.under = 0;
    this.shortest = Infinity;
    this.longest = 0;
    this.sideways = 0;
    this.ankle = 0;
    this.airborne = 0;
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
    if (!((p.planted[0] && p.planted[3]) || (p.planted[1] && p.planted[2]))) this.airborne++;
    if (this.prev) {
      // What its walking does not account for, nor its turning over the pads that carry it (never more than a stride's half from under it).
      const turned = Math.abs(wrap(p.yaw - this.prev.yaw));
      this.leap = Math.max(this.leap, Math.hypot(p.x - this.prev.x, p.z - this.prev.z) / dt - Math.max(g.speed, this.prev.speed) * 1.05 - (turned / dt) * ORION.STRIDE_MAX);
      this.spin = Math.max(this.spin, turned / dt);
      this.surge = Math.max(this.surge, (g.speed - this.prev.speed) / dt);
      if (!stopped) this.brake = Math.max(this.brake, (this.prev.speed - g.speed) / dt);
    }
    this.fastest = Math.max(this.fastest, g.speed);
    this.prev = { pads: now, soles, planted: Array.from(p.planted), pitch: Array.from(p.pitch), x: p.x, z: p.z, yaw: p.yaw, speed: g.speed };
  }
}

/** Every joint within its range: the legs' travel, the pads' side play, the ankles' turn. */
const inJoint = (w) => w.shortest >= ORION.AXLE - ORION.LEG_IN - 1e-9 && w.longest <= ORION.AXLE + ORION.LEG_OUT + 1e-9 && w.sideways <= ORION.PAD_FLOAT + 1e-9 && w.ankle <= ORION.PAD_TURN + 1e-9;

/** Walks the bare gait for `seconds` under a command that `command(t, gait, cmd)` keeps up to date. */
function drive(dt, seconds, command) {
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

// ---------------------------------------------------------------------------------------------
// The walk (gait.ts)
// ---------------------------------------------------------------------------------------------
if (mine()) {
  const WALKS = {
    'twelve metres at a leading pace': { seconds: 9, to: [0, -12], command: (time, g, c) => Object.assign(c, { speed: 3.9, heading: 0, remain: Math.max(0, 12 + g.z) }) },
    'three metres at a stroll': { seconds: 9, to: [0, -3], command: (time, g, c) => Object.assign(c, { speed: 1.7, heading: 0, remain: Math.max(0, 3 + g.z) }) },
    'thirty metres catching up': { seconds: 12, to: [0, -30], command: (time, g, c) => Object.assign(c, { speed: 4.4, heading: 0, remain: Math.max(0, 30 + g.z) }) },
    'a quarter turn, then six metres': { seconds: 9, to: [-6, 0], command: (time, g, c) => Object.assign(c, { speed: 2.5, heading: Math.PI / 2, remain: Math.max(0, 6 + g.x) }) },
    'five metres the other way': { seconds: 9, to: [0, 5], command: (time, g, c) => Object.assign(c, { speed: 2.5, heading: Math.PI, remain: Math.max(0, 5 - g.z) }) },
    'a turn on the spot': { seconds: 6, to: [0, 0], command: (time, g, c) => Object.assign(c, { speed: 0, face: 2.356 }) },
    'a halt from full pace': { seconds: 8, to: null, command: (time, g, c) => Object.assign(c, { speed: time < 2 ? 3.9 : 0, heading: 0, remain: Infinity }) },
    'a weave': { seconds: 14, to: null, command: (time, g, c) => Object.assign(c, { speed: time < 10 ? 2.2 : 0, heading: 0.5 * Math.sin(time * 0.8), remain: Infinity }) },
    'a bend of forty degrees, striding': { seconds: 12, to: null, command: (time, g, c) => Object.assign(c, { speed: time < 8 ? ORION.SPEED_ROLL : 0, heading: time < BEND_AT ? 0 : BEND, remain: Infinity }) },
    'round in a circle at a walk': { seconds: 14, to: null, command: (time, g, c) => Object.assign(c, { speed: time < 10 ? ORION.SPEED_ROLL : 0, heading: time < 2 ? 0 : g.way + 0.6, remain: Infinity }) },
    'round in a circle catching up': { seconds: 14, to: null, command: (time, g, c) => Object.assign(c, { speed: time < 10 ? 4.4 : 0, heading: time < 3 ? 0 : g.way - 0.6, remain: Infinity }) },
  };
  const all = [];
  for (const dt of RATES) for (const [name, w] of Object.entries(WALKS)) all.push({ name, dt, w, ...drive(dt, w.seconds, w.command) });
  const worst = (f) => Math.max(...all.map((r) => f(r)));
  const least = (f) => Math.min(...all.map((r) => f(r)));
  const at = `${Object.keys(WALKS).length} walks at ${RATES.map((dt) => Math.round(1 / dt)).join(', ')} frames a second`;

  check(`[S2.9d] a planted pad never slides, in ${at}`, worst((r) => r.watch.slip) < 1e-6, `most ${worst((r) => r.watch.slip).toExponential(1)} m`);
  check('[S2.9d] and stays on the deck, neither sunk nor floating', worst((r) => r.watch.under) < 1e-6, `most ${worst((r) => r.watch.under).toExponential(1)} m`);
  check(
    '[S2.9e] no leg telescopes past its travel',
    least((r) => r.watch.shortest) >= ORION.AXLE - ORION.LEG_IN - 1e-9 && worst((r) => r.watch.longest) <= ORION.AXLE + ORION.LEG_OUT + 1e-9,
    `${least((r) => r.watch.shortest).toFixed(3)} to ${worst((r) => r.watch.longest).toFixed(3)} m, allowed ${(ORION.AXLE - ORION.LEG_IN).toFixed(2)} to ${(ORION.AXLE + ORION.LEG_OUT).toFixed(2)}`,
  );
  check('[S2.9e] no pad leaves its leg: side play and ankle turn within the joint', worst((r) => r.watch.sideways) <= ORION.PAD_FLOAT + 1e-9 && worst((r) => r.watch.ankle) <= ORION.PAD_TURN + 1e-9, `side ${worst((r) => r.watch.sideways).toFixed(4)} of ${ORION.PAD_FLOAT} m, turn ${deg(worst((r) => r.watch.ankle))} of ${deg(ORION.PAD_TURN)}`);
  check('[S1.8] it is never off the deck: one pair of slabs is always planted', worst((r) => r.watch.airborne) === 0);
  check('[S2.9d] as the body is drawn, a planted pad lies flat on the deck and neither slides nor scrubs round', worst((r) => r.watch.scrub) < 1e-6 && worst((r) => r.watch.sunk) < 1e-6 && worst((r) => r.watch.tipped) < 1e-6, `moved ${worst((r) => r.watch.scrub).toExponential(1)} m, off the deck ${worst((r) => r.watch.sunk).toExponential(1)} m`);
  check(
    '[S2.9e] every leg runs straight in its sleeve, a hand of it always inside and its top clear of the axle',
    worst((r) => r.watch.bent) < 1e-9 && least((r) => r.watch.sheathed) >= 0.1 && least((r) => r.watch.headway) >= 0.1,
    `at least ${least((r) => r.watch.sheathed).toFixed(3)} m inside, top at least ${least((r) => r.watch.headway).toFixed(3)} m under the axle`,
  );
  check('[S2.9e] every pad stays on its ankle, within the joint\'s side play', worst((r) => r.watch.loose) <= ORION.PAD_FLOAT + 1e-9, `most ${worst((r) => r.watch.loose).toFixed(4)} of ${ORION.PAD_FLOAT} m`);
  {
    // Neighbouring pads hang a slab apart and turn on their ankles: in a turn on the spot, one pair left turned under the frame while the other comes down square beside it.
    const spins = [];
    for (const dt of [1 / 60, 1 / 30]) {
      for (let k = -15; k <= 15; k++) {
        spins.push(drive(dt, 5, (time, g, c) => Object.assign(c, { speed: 0, face: k * 0.1 })));
        spins.push(drive(dt, 5, (time, g, c) => Object.assign(c, { speed: 2.5, heading: k * 0.2, remain: Infinity })));
      }
    }
    const inside = [...all, ...spins].filter((r) => r.watch.clash > 0);
    check(
      `[S2.9e] no pad passes through its neighbour, in the walks, in ${spins.length / 2} turns on the spot and in as many settings-off`,
      inside.length === 0,
      `in ${inside.length} of ${all.length + spins.length} they do${inside.length ? `, ${(1000 * Math.max(...inside.map((r) => r.watch.clash))).toFixed(1)} mm deep at most` : ''}`,
    );
  }
  {
    // Told a new pace, way, face and height at odd moments, most of them within a stride of the last, with the small moves it makes standing.
    const rand = stream(29);
    const any = (list) => list[Math.floor(rand() * list.length)];
    const watches = [];
    for (const dt of [1 / 60, 1 / 30]) {
      for (let k = 0; k < 60; k++) {
        let next = 0;
        const { watch } = drive(dt, 40, (time, g, c) => {
          if (time < next) return;
          next = time + (rand() < 0.7 ? 0.03 + rand() * 0.35 : 0.5 + rand() * 2.5);
          c.speed = rand() < 0.2 ? 0 : any([1.2, ORION.SPEED_STROLL, ORION.SPEED_TIGHT, ORION.SPEED_MEET, 3.5, ORION.SPEED_LEAD, ORION.SPEED_FOLLOW]);
          c.heading = wrap(g.way + (rand() * 2 - 1) * (rand() < 0.8 ? ORION.PIVOT_STOP : Math.PI));
          c.remain = Infinity;
          c.face = c.speed > 0 || rand() < 0.5 ? NaN : (rand() * 2 - 1) * Math.PI;
          c.rise = any(c.speed > 0 ? [0, ORION.TALK_RISE] : [0, ORION.TALK_RISE, -ORION.CROUCH]);
          if (c.speed > 0) return;
          if (rand() < 0.5) g.sway(any([-1, 1]) * ORION.FIDGET_SWAY, ORION.FIDGET_SECONDS);
          else g.raise(any([0, 1, 2, 3]), any([-1, 1]) * ORION.SHOW_PITCH, ORION.SHOW_SHORTEN, ORION.SHOW_SECONDS);
        });
        watches.push(watch);
      }
    }
    const past = watches.filter((w) => !inJoint(w)).length;
    const top = (f) => Math.max(...watches.map(f));
    check(
      `[S2.9e] told a new pace, way and height at any moment of a stride, it never asks a joint for more than its travel: ${watches.length} random walks of 40 seconds`,
      past === 0,
      `${past} of them do: legs ${Math.min(...watches.map((w) => w.shortest)).toFixed(4)} to ${top((w) => w.longest).toFixed(4)} m, side play ${top((w) => w.sideways).toFixed(4)} m, ankle ${deg(top((w) => w.ankle))}`,
    );
    check(
      '[S2.9d] nor does a planted pad move in them, nor one pad pass through its neighbour, nor both pairs leave the deck',
      watches.every((w) => w.scrub < 1e-6 && w.sunk < 1e-6 && w.clash === 0 && w.airborne === 0),
      `moved ${top((w) => w.scrub).toExponential(1)} m, ${(top((w) => w.clash) * 1000).toFixed(1)} mm into a neighbour`,
    );
  }
  check('[S2.1] every piece only turns and shifts: nothing is stretched or sheared to fake a step', worst((r) => r.watch.warped) < 1e-9);
  {
    // The body as it is built and stands (body.ts, rig.ts), not the numbers it is built from.
    const [wide, tall, deep] = [0, 1, 2].map((r) => Math.max(...STOOD.map((reach) => reach[r][1])) - Math.min(...STOOD.map((reach) => reach[r][0])));
    check('[S1.1] the body as built stands tall: higher than it is wide, and wider than it is deep', tall > wide && wide > deep && Math.abs(tall - ORION.HEIGHT) < 1e-6, `${tall.toFixed(2)} m tall, ${wide.toFixed(2)} m wide, ${deep.toFixed(2)} m deep`);
    const slabs = [0, 1, 2, 3].map((i) => {
      const [sleeve, leg, foot] = [SLEEVE_PIECE + i, LEG_PIECE + i, PAD_PIECE + i].map((piece) => STOOD[piece]);
      const own = [sleeve, leg, foot];
      return {
        left: Math.min(...own.map((reach) => reach[0][0])),
        right: Math.max(...own.map((reach) => reach[0][1])),
        long: Math.max(...own.map((reach) => reach[1][1])) - Math.min(...own.map((reach) => reach[1][0])),
        // The sleeve hangs about the axle, the leg comes out of the sleeve's lower end, and the pad is under the leg, on the deck.
        joined: sleeve[1][0] < STOOD[AXLE_PIECE][1][0] && sleeve[1][1] > STOOD[AXLE_PIECE][1][1] && leg[1][1] > sleeve[1][0] && leg[1][0] < sleeve[1][0] && foot[1][1] >= leg[1][0] && Math.abs(foot[1][0]) < 1e-6,
      };
    });
    const gaps = slabs.slice(1).map((slab, i) => slab.left - slabs[i].right);
    check(
      '[S1.2] as built it is four long slabs close together on one axle, each a sleeve, a leg and a pad',
      new Set(SHELL.piece).size === 1 + 4 * 3 && slabs.every((slab) => slab.joined && slab.long >= 4 * (slab.right - slab.left)) && gaps.every((gap) => gap > 0 && gap < ORION.SLAB_W / 4) && STOOD[AXLE_PIECE][0][0] <= slabs[0].left && STOOD[AXLE_PIECE][0][1] >= slabs[3].right,
      `each ${(slabs[1].right - slabs[1].left).toFixed(2)} m wide and ${slabs[1].long.toFixed(2)} m tall, ${gaps.map((gap) => (gap * 1000).toFixed(0)).join(', ')} mm apart; ${new Set(SHELL.piece).size} pieces`,
    );
  }

  const walking = all.filter((r) => r.name !== 'a turn on the spot');
  check('[A2] walking, the outer pair and the inner pair swing in turn', walking.every((r) => r.watch.lifts.length >= 4 && r.watch.lifts.every((pair, i) => i === 0 || pair !== r.watch.lifts[i - 1])), `${Math.min(...walking.map((r) => r.watch.lifts.length))} to ${Math.max(...walking.map((r) => r.watch.lifts.length))} steps a walk`);
  check('[S2.4] it gains speed no faster than its limit', worst((r) => r.watch.surge) <= ORION.ACCEL * 1.02 + 1e-6, `most ${worst((r) => r.watch.surge).toFixed(2)} of ${ORION.ACCEL} m/s²`);
  check('[S2.4] and loses it no faster than its limit', worst((r) => r.watch.brake) <= ORION.DECEL * 1.02 + 1e-6, `most ${worst((r) => r.watch.brake).toFixed(2)} of ${ORION.DECEL} m/s²`);
  check('[S2.4] it is down to a crawl before its last pads come down', worst((r) => r.watch.stoppedFrom) <= 0.15, `the fastest it stopped from was ${worst((r) => r.watch.stoppedFrom).toFixed(2)} m/s`);
  // Told to stop, to go again while its closing step is under way, and to stop once more: at every timing of the three.
  let dead = 0;
  let timings = 0;
  let hop = Infinity;
  for (const dt of [1 / 60, 1 / 30]) {
    for (let stopped = 1; stopped <= 90; stopped += 2) {
      for (let going = 1; going <= 40; going += 2) {
        const gait = new OrionGait(ORION);
        const watch = new Watch(gait);
        const cmd = { speed: 0, heading: 0, remain: Infinity, face: NaN, rise: 0 };
        for (let time = 0; time < 9; time += dt) {
          cmd.speed = time < 2 || (time >= 2 + stopped / 60 && time < 2 + (stopped + going) / 60) ? 2.4 : 0;
          cmd.remain = cmd.speed > 0 ? Infinity : 0;
          gait.step(dt, cmd);
          watch.note(dt);
        }
        timings++;
        hop = Math.min(hop, watch.aloft);
        dead = Math.max(dead, watch.stoppedFrom, gait.still ? 0 : Infinity);
      }
    }
  }
  check(`[S2.4] told to stop, to go again in its closing step and to stop once more, it is still down to a crawl before it stands: ${timings} timings`, dead <= 0.15, `the fastest it stopped from was ${dead.toFixed(2)} m/s`);
  {
    // Told to halt at every moment of a step, straight on and part-way round a bend: the closing step may have next to nothing left to do.
    let moved = 0;
    let halts = 0;
    let unsettled = 0;
    for (const dt of [1 / 120, 1 / 30]) {
      for (const speed of [ORION.SPEED_ROLL, 2.4, ORION.SPEED_MEET, ORION.SPEED_LEAD]) {
        for (const bend of [0, 0.5, BEND]) {
          for (let k = 0; k < 50; k++) {
            const at = 2 + k / 60;
            const { gait, watch } = drive(dt, at + 2.5, (time, g, c) => {
              if (time < at) Object.assign(c, { speed, heading: time < 1.5 ? 0 : wrap(g.way + bend), remain: Infinity });
              else Object.assign(c, { speed: 0, remain: 0 });
            });
            halts++;
            hop = Math.min(hop, watch.aloft);
            moved = Math.max(moved, watch.scrub);
            if (!gait.still) unsettled++;
          }
        }
      }
    }
    check(
      `[S2.9d] no pad pops up and straight down again, halted at any moment of a step: ${halts} halts and those ${timings} timings`,
      hop >= Math.max(POP, ORION.STEP_LEAST) - 1e-9 && unsettled === 0,
      `the quickest is up for ${hop.toFixed(3)} s, to the frame; allowed ${Math.max(POP, ORION.STEP_LEAST)} s`,
    );
    check('[S2.9d] and none is down in one frame and the next in two different places', moved < 1e-6, `moved ${(moved * 1000).toFixed(1)} mm at most`);
  }
  check('[S2.9b] the body never jumps: it moves no faster than its walking, and its turning over the pads that carry it, account for', worst((r) => r.watch.leap) <= 0.05, `over by ${worst((r) => r.watch.leap).toFixed(3)} m/s at most`);
  // The widest twist turns through the middle 0.76 of its time, eased, which is 1.5 times as quick at its quickest as if it were even.
  const twistPeak = (1.5 * ORION.PIVOT_MAX) / (0.76 * Math.max(ORION.PIVOT_SECONDS, ORION.PIVOT_MAX / ORION.PIVOT_RATE + 0.1));
  const quickest = Math.min(SNAP, Math.max(ORION.TURN_RATE, twistPeak));
  check('[S2.9c] it never snaps round: it turns no faster than its rate on the move, or than its widest twist does at its quickest, and never fast enough to look like a snap whatever its table says', worst((r) => r.watch.spin) <= quickest + 1e-6, `fastest ${worst((r) => r.watch.spin).toFixed(2)} of ${quickest.toFixed(2)} rad/s`);
  const smooth = all.filter((r) => r.dt <= 1 / 60);
  check('[S2.9a] no slab whips: under 14 rad/s at 60 frames a second and above', Math.max(...smooth.map((r) => r.watch.swing)) < 14, `fastest ${Math.max(...smooth.map((r) => r.watch.swing)).toFixed(1)} rad/s`);

  const halt = all.filter((r) => r.name === 'a halt from full pace');
  const told = (r) => -r.gait.pose.z - haltedAt(r.dt);
  // Where it was when told to halt, walked again to that moment.
  function haltedAt(dt) {
    const { gait } = drive(dt, 2, WALKS['a halt from full pace'].command);
    return -gait.pose.z;
  }
  const coast = halt.map(told);
  check('[S2.3] told to halt at full pace it carries on for its braking distance, not dead on the spot', Math.min(...coast) >= (3.9 * 3.9) / (2 * ORION.DECEL) * 0.9, `${Math.min(...coast).toFixed(2)} to ${Math.max(...coast).toFixed(2)} m, v²/2a is ${((3.9 * 3.9) / (2 * ORION.DECEL)).toFixed(2)} m`);
  check('[S6.3] and marks the stop, once, for the click that goes with it', halt.every((r) => r.watch.stops === 1));
  const stopTime = halt.map((r) => {
    let last = 0;
    drive(r.dt, r.w.seconds, (time, g, c) => {
      r.w.command(time, g, c);
      if (!g.still) last = time;
    });
    return last - 2;
  });
  check('[S2.3] and is at rest within a couple of strides, not crawling on', Math.max(...stopTime) <= 3.9 / ORION.DECEL + 1, `${Math.min(...stopTime).toFixed(2)} to ${Math.max(...stopTime).toFixed(2)} s after it was told`);

  const ended = all.filter((r) => r.w.to);
  const off = ended.map((r) => Math.hypot(r.gait.pose.x - r.w.to[0], r.gait.pose.z - r.w.to[1]));
  check('[S2.9b] it stops where it was sent, whatever the frame rate', Math.max(...off) <= 0.06, `within ${Math.max(...off).toFixed(3)} m`);
  const lean = Math.max(...all.flatMap((r) => Array.from(r.gait.pose.pitch).map(Math.abs)));
  check('[S2.8] every walk ends at rest, every slab hanging straight down at its rest length', all.every((r) => r.gait.still && Array.from(r.gait.pose.length).every((v) => Math.abs(v - ORION.AXLE) < 1e-4)) && lean < 0.003, `the most any slab is off upright is ${deg(lean)}`);
  {
    const { gait } = drive(DT, 9, WALKS['twelve metres at a leading pace'].command);
    const before = JSON.stringify([gait.pose.x, gait.pose.z, gait.pose.yaw, gait.pose.axle, ...gait.pose.pitch, ...gait.pose.length]);
    const cmd = { speed: 0, heading: 0, remain: 0, face: NaN, rise: 0 };
    for (let i = 0; i < 600; i++) gait.step(DT, cmd);
    check('[S2.8] and ten seconds later it has not moved at all', before === JSON.stringify([gait.pose.x, gait.pose.z, gait.pose.yaw, gait.pose.axle, ...gait.pose.pitch, ...gait.pose.length]));
  }

  const turns = all.filter((r) => r.name === 'a turn on the spot');
  check('[A3] it turns on the spot in separate twists, one pair planted and one coming round', turns.every((r) => r.watch.pivots >= 2 && r.watch.airborne === 0), `${Math.min(...turns.map((r) => r.watch.pivots))} to ${Math.max(...turns.map((r) => r.watch.pivots))} twists for 135 degrees`);
  check('[A3] and ends square to where it was told to face, on the nearer broad face', turns.every((r) => Math.abs(half(r.gait.pose.yaw - 2.356)) < 0.06), `off by ${deg(Math.max(...turns.map((r) => Math.abs(half(r.gait.pose.yaw - 2.356)))))}`);
  check('[S2.5] a quarter turn before walking is made standing, not skated', all.filter((r) => r.name === 'a quarter turn, then six metres').every((r) => r.watch.pivots >= 1 && r.watch.slip < 1e-6));

  // A bend taken on the move: how long it is in coming round, and what it slows to meanwhile.
  const bends = RATES.map((dt) => {
    let round = Infinity;
    let slowest = Infinity;
    let modes = '';
    const r = drive(dt, 8, (time, g, c) => {
      WALKS['a bend of forty degrees, striding'].command(time, g, c);
      if (time < BEND_AT) return;
      if (round === Infinity) {
        slowest = Math.min(slowest, g.speed);
        if (g.mode !== 'walk' && !modes.includes(g.mode)) modes += g.mode;
        if (Math.abs(wrap(g.way - BEND)) < 0.05) round = time - BEND_AT;
      }
    });
    return { dt, round, slowest, modes, off: Math.abs(wrap(r.gait.way - BEND)) };
  });
  check(
    '[S2.5] a bend of forty degrees is taken striding: it neither stops nor twists on the spot, and is round within two seconds',
    bends.every((b) => b.round <= 2 && b.slowest >= ORION.SPEED_ROLL * 0.8 && b.modes === ''),
    bends.map((b) => `${Math.round(1 / b.dt)} fps: round in ${b.round.toFixed(2)} s, never under ${b.slowest.toFixed(2)} m/s${b.modes ? `, ${b.modes}` : ''}`).join('; '),
  );
  // Told to halt at any moment of a bend, it has shed the turn by the time it stands.
  {
    const halts = [];
    for (const speed of [1.7, 2.6, 4.4, 5]) {
      for (let bend = 0.3; bend < 2.6; bend += 0.4) {
        for (let wait = 0; wait < 60; wait += 5) {
          const g = new OrionGait(ORION);
          g.place(0, 0, 0, 0);
          const c = { speed, heading: 0, remain: Infinity, face: NaN, rise: 0 };
          let rate = 0;
          for (let k = 0; k < 420; k++) {
            if (k === 120) c.heading = bend;
            if (k === 124 + wait) c.speed = 0;
            const { yaw, mode } = g;
            g.step(DT, c);
            const now = wrap(g.yaw - yaw) / DT;
            if (mode === 'walk' && g.mode !== 'walk') halts.push(Math.abs(rate - now));
            rate = now;
          }
        }
      }
    }
    const most = Math.max(...halts);
    check('[S2.5] brought to a halt in a bend, it has shed the turn by the time it stands: its rate drops no more in that frame than in any other', halts.length > 250 && most <= 1.5 * ORION.TURN_SLEW * DT, `${halts.length} halts: ${most.toFixed(2)} rad/s at most, of ${(1.5 * ORION.TURN_SLEW * DT).toFixed(2)}`);
  }
  // A turn on the move has weight: its rate gathers and sheds, and it does not stand still with the turn half made.
  {
    const turns = [
      ['a bend at the corner pace', ORION.SPEED_ROLL, (time) => (time < 3 ? 0 : BEND)],
      ['a bend at the leading pace', ORION.SPEED_LEAD, (time) => (time < 3 ? 0 : 0.5)],
      ['a circle', ORION.SPEED_ROLL, (time, g) => (time < 2 ? 0 : g.way + 0.6)],
    ].map(([name, speed, heading]) => {
      let was = NaN;
      let rate = 0;
      let jump = 0;
      let off = 0;
      let stalled = 0;
      drive(DT, 9, (time, g, c) => {
        if (!Number.isNaN(was) && g.mode === 'walk') {
          const now = wrap(g.yaw - was) / DT;
          jump = Math.max(jump, Math.abs(now - rate));
          if (Math.abs(wrap(c.heading - g.way)) > 0.05) {
            off++;
            if (Math.abs(now) < 1e-6) stalled++;
          }
          rate = now;
        }
        was = g.yaw;
        Object.assign(c, { speed, heading: heading(time, g), remain: Infinity });
      });
      return { name, jump, off, stalled };
    });
    check(
      '[S2.5] turning on the move, the turn gathers and sheds: its rate never jumps from one frame to the next, and it does not stall with the turn half made',
      turns.every((r) => r.off > 20 && r.jump <= 1.5 * ORION.TURN_SLEW * DT && r.stalled <= 0.15 * r.off),
      turns.map((r) => `${r.name}: the rate changes by ${r.jump.toFixed(2)} rad/s a frame at most, ${r.stalled} of ${r.off} frames off its way with no turn`).join('; '),
    );
  }
  // What the mind allows for before it turns onto a new line as it walks is what the walk really swings.
  {
    let spare = Infinity;
    let at = '';
    for (const speed of [1.2, ORION.SPEED_STROLL, 2.4, 3.5, ORION.SPEED_LEAD, ORION.SPEED_FOLLOW]) {
      for (const turn of [0.15, 0.3, 0.5, 0.7, ORION.PIVOT_STOP - 0.01]) {
        let swung = 0;
        for (const hand of [1, -1]) {
          for (let phase = 0; phase < 12; phase++) {
            const gait = new OrionGait(ORION);
            const cmd = { speed, heading: 0, remain: Infinity, face: NaN, rise: 0 };
            const told = Math.round((4 + phase * 0.05) / DT);
            let x0 = 0;
            let z0 = 0;
            for (let k = 0; k < told + 300; k++) {
              if (k === told) {
                cmd.heading = hand * turn;
                x0 = gait.x;
                z0 = gait.z;
              }
              gait.step(DT, cmd);
              // How far it is off the line it was told to take, on the side it was going.
              if (k >= told) swung = Math.max(swung, ((gait.x - x0) * -Math.cos(cmd.heading) + (gait.z - z0) * Math.sin(cmd.heading)) * -hand);
            }
          }
        }
        const room = swingRoom(ORION, speed, turn);
        if (room - swung < spare) {
          spare = room - swung;
          at = `${deg(turn)} at ${speed} m/s swings it ${swung.toFixed(2)} m wide, ${room.toFixed(2)} m allowed`;
        }
      }
    }
    check('[S2.6] a turn made on the move never swings it wider of its new line than the room the mind looks for before it makes one', spare >= 0, `nearest thing: ${at}`);
  }
  const circles = all.filter((r) => r.name.startsWith('round in a circle'));
  check('[S2.5] turning as hard as it can for eight seconds, no pad slides and no leg or ankle is asked for more than it has', circles.every((r) => r.watch.slip < 1e-6 && inJoint(r.watch) && r.watch.airborne === 0), `legs ${Math.min(...circles.map((r) => r.watch.shortest)).toFixed(3)} to ${Math.max(...circles.map((r) => r.watch.longest)).toFixed(3)} m, side play ${Math.max(...circles.map((r) => r.watch.sideways)).toFixed(4)} m`);

  // Sent off in the middle of turning to face someone, the way its back will be facing: either broad face may lead, so it does not come half round first.
  const sent = RATES.map((dt) => {
    let turned = 0;
    let was = 0;
    let off = Infinity;
    let twisting = false;
    drive(dt, 6, (time, g, c) => {
      if (time < 0.4) Object.assign(c, { speed: 0, face: 1.2 });
      else {
        if (off === Infinity && turned === 0) twisting = g.mode === 'pivot';
        Object.assign(c, { speed: 2.5, heading: -2.1, remain: Infinity, face: NaN });
        if (off === Infinity) {
          turned += Math.abs(wrap(g.pose.yaw - was));
          if (g.mode === 'walk') off = time - 0.4;
        }
      }
      was = g.pose.yaw;
    });
    return { dt, turned, off, twisting };
  });
  check('[A3] sent off in the middle of a turn, the way its back will face, it leads with that face: under a quarter turn more, and away within two seconds', sent.every((r) => r.twisting && r.turned <= Math.PI / 2 + 1e-6 && r.off <= 2), sent.map((r) => `${Math.round(1 / r.dt)} fps: ${deg(r.turned)} more, walking ${r.off.toFixed(2)} s after`).join('; '));

  // A gesture standing still: one slab swings up and comes back to its own mark.
  {
    const gait = new OrionGait(ORION);
    const watch = new Watch(gait);
    const cmd = { speed: 0, heading: 0, remain: 0, face: NaN, rise: 0 };
    const before = pad(gait.pose, 3);
    const took = gait.raise(3, ORION.SHOW_PITCH, ORION.SHOW_SHORTEN, ORION.SHOW_SECONDS);
    let highest = 0;
    let up = 0;
    for (let i = 0; i < Math.ceil((ORION.SHOW_SECONDS + 1) / DT); i++) {
      gait.step(DT, cmd);
      watch.note(DT);
      highest = Math.max(highest, pad(gait.pose, 3).y);
      if (!gait.pose.planted[3]) up++;
    }
    const after = pad(gait.pose, 3);
    check('[S5.4b] pointing, one outer slab lifts clear of the deck and swings out', took && highest > 0.1 && up > 0, `${highest.toFixed(2)} m up`);
    check('[S5.4b] the other three stay planted and it comes back onto its own mark', watch.slip < 1e-6 && gait.still && Math.hypot(after.x - before.x, after.z - before.z) < 1e-6 && Math.abs(after.y) < 1e-6);
  }
}

// ---------------------------------------------------------------------------------------------
// The way (nav.ts), over the ship's own layout
// ---------------------------------------------------------------------------------------------
const zones = ZONE_IDS.map((id) => ZONES[id]);
const LOCKED = PORTALS.filter((p) => p.kind === 'locked').map((p) => p.id);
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
const centre = (id) => BESIDE[id] ?? [(ZONES[id].x0 + ZONES[id].x1) / 2, (ZONES[id].z0 + ZONES[id].z1) / 2];

/**
 * The ship's walls from the layout alone: each room's four sides with a gap at each doorway, the
 * short tunnel where a doorway runs through a thick wall, and the column in the Commons. The leaves of
 * a door that opens by itself are not there: it parts for the frame (src/ship/orion/Orion.ts). No furniture: the game builds that with its scene, and tools/test-orion-flow.mjs walks
 * the frame round it there, in every room and passage.
 */
function walls() {
  const out = [];
  const T = 0.1;
  const add = (x0, x1, z0, z1) => out.push({ box: { min: { x: x0, y: 0, z: z0 }, max: { x: x1, y: 3, z: z1 } } });
  const doorways = PORTALS;
  for (const id of ZONE_IDS) {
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
const WALLS = walls();

/**
 * Three long tables for this test to walk it round, laid as a mess deck's are: side by side in the
 * Commons, their ends two and a half metres from the column. (They are this test's own, not the
 * ship's furniture.)
 */
const TABLES = [[17.1, 18.9], [20, 21.8], [22.9, 24.7]].map(([z0, z1]) => ({ box: { min: { x: -9.45, y: 0, z: z0 }, max: { x: -3.85, y: 1, z: z1 } } }));

/**
 * And four stacks of cases in the Cargo Hold, the aisles between them a hair wider than the frame
 * must have, and off the grid's squares: where they cross, three squares are clear enough to stand
 * on, and no way leads to them. (This test's own too.)
 */
const STACKS = [[-22.2, -20.57], [-19.43, -17.6]].flatMap(([x0, x1]) => [[59.9, 62.48], [63.62, 66.2]].map(([z0, z1]) => ({ box: { min: { x: x0, y: 0, z: z0 }, max: { x: x1, y: 2, z: z1 } } })));

function ship(open = [], clear = [], furniture = []) {
  const nav = new OrionNav(ORION, zones, PORTALS, zoneAt);
  for (const id of open) nav.setOpen(id, true);
  nav.build([...WALLS, ...furniture], clear);
  return nav;
}
const shut = (nav) => PORTALS.map((p, i) => i).filter((i) => !nav.isOpen(i));
/** Whether a straight step goes through a doorway that is shut. */
function through(nav, ax, az, bx, bz) {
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
function reachable(from, open) {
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
const everyDoorState = Array.from({ length: 1 << LOCKED.length }, (v, bits) => LOCKED.filter((id, i) => bits & (1 << i)));

if (mine()) {
  const path = navPath();
  let routes = 0;
  let missed = [];
  let crossed = [];
  let tight = Infinity;
  let strayed = [];
  let waits = [];
  const barred = [];
  let ms = 0;
  let longest = 0;
  for (const open of everyDoorState) {
    const nav = ship(open);
    for (const a of ZONE_IDS) {
      const can = reachable(a, open);
      for (const b of ZONE_IDS) {
        const [sx, sz] = centre(a);
        const [gx, gz] = centre(b);
        const t0 = performance.now();
        const ok = nav.route(sx, sz, gx, gz, path);
        const took = performance.now() - t0;
        ms += took;
        longest = Math.max(longest, took);
        routes++;
        const name = `${a} to ${b} with [${open}] open`;
        const p = path.points;
        for (let k = 1; ok && k < path.count; k++) {
          const hit = through(nav, p[2 * k - 2], p[2 * k - 1], p[2 * k], p[2 * k + 1]);
          if (hit) crossed.push(`${name}: ${hit}`);
          const steps = Math.ceil(Math.hypot(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]) / 0.1);
          for (let s = 0; s <= steps; s++) tight = Math.min(tight, nav.gapAt(p[2 * k - 2] + ((p[2 * k] - p[2 * k - 2]) * s) / steps, p[2 * k - 1] + ((p[2 * k + 1] - p[2 * k - 1]) * s) / steps));
        }
        // A room nobody has to visit has one door and leads nowhere: only a way to it or from it goes by that.
        for (let k = 0; ok && k < path.doorCount; k++) if (PORTALS[path.doors[k]].kind === 'auto' && ![a, b].includes(PORTALS[path.doors[k]].id)) barred.push(`${name}: by ${PORTALS[path.doors[k]].id}`);
        for (let k = 0; ok && k < path.count; k++) if (zoneAt(p[2 * k], p[2 * k + 1]) === null) barred.push(`${name}: outside every room`);
        const endRoom = ok ? zoneAt(p[2 * path.count - 2], p[2 * path.count - 1]) : null;
        if (can.has(b)) {
          // There is a way: it must be found, whole, and end where it was asked to.
          if (!ok || path.shut >= 0) missed.push(name);
          else if (Math.hypot(p[0] - sx, p[1] - sz) > 0.01 || Math.hypot(p[2 * path.count - 2] - gx, p[2 * path.count - 1] - gz) > 0.01) strayed.push(name);
        } else {
          // There is none: it goes as far as the shut door in the way and stops beside it, on the near side.
          const door = ok && path.shut >= 0 ? PORTALS[path.shut] : null;
          const near = door && can.has(endRoom) && (can.has(door.low) || can.has(door.high));
          const beside = door && Math.abs((door.axis === 'z' ? p[2 * path.count - 2] : p[2 * path.count - 1]) - door.centre) >= door.width / 2 + 0.3;
          if (!door || door.kind !== 'locked' || open.includes(door.id) || !near || !beside) waits.push(name);
        }
      }
    }
  }
  check(`[S3.10a] no way it finds goes through a shut door: ${routes} routes, every room to every room, in all ${everyDoorState.length} states of the ${LOCKED.length} locked doors`, crossed.length === 0, crossed.slice(0, 3).join('; '));
  check('[D4] where the layout has a way, it finds one, whole, from the start to the goal', missed.length === 0 && strayed.length === 0, [...missed, ...strayed].slice(0, 3).join('; '));
  check('[A7] where a locked door is in the way, its way ends beside that door, on the near side, clear of the opening', waits.length === 0, waits.slice(0, 3).join('; '));
  check('[S2.6] every way keeps its middle clear of the walls by more than its own half-width', tight >= ORION.CLEAR_TIGHT - 0.02, `least ${tight.toFixed(2)} m, half-width ${HALF_WIDTH.toFixed(2)} m`);

  // What a way costs, against the frame it is found in: at 60 frames a second (DESIGN §7) a quarter
  // of one for the most ways it looks for in a frame, three (OrionMind.plan, round a player who
  // stands in its way). One timing says as much of what else the machine was doing, so each way is
  // timed five times and the least taken. Every room to every room, and from anywhere the frame can
  // stand to anywhere the player can, every second goal where only the player fits.
  {
    const MOST = 1000 / 60 / 4 / 3;
    const rand = stream(0x7a);
    const costs = [];
    for (const nav of [ship(LOCKED), ship(LOCKED, [], [...TABLES, ...STACKS])]) {
      const point = (need, most = Infinity) => {
        for (;;) {
          const r = ZONES[ZONE_IDS[Math.floor(rand() * ZONE_IDS.length)]];
          const x = r.x0 + rand() * (r.x1 - r.x0);
          const z = r.z0 + rand() * (r.z1 - r.z0);
          if (nav.gapAt(x, z) >= need && nav.gapAt(x, z) < most) return [x, z];
        }
      };
      const ways = ZONE_IDS.flatMap((a) => ZONE_IDS.map((b) => [...centre(a), ...centre(b)]));
      for (let n = 0; n < 400; n++) ways.push([...point(ORION.CLEAR_TIGHT), ...point(PLAYER.PLAYER_RADIUS, n % 2 ? Infinity : ORION.CLEAR_TIGHT)]);
      const least = ways.map(() => Infinity);
      for (let pass = 0; pass < 5; pass++) {
        ways.forEach(([sx, sz, gx, gz], i) => {
          const t0 = performance.now();
          nav.route(sx, sz, gx, gz, path);
          least[i] = Math.min(least[i], performance.now() - t0);
        });
      }
      ways.forEach((way, i) => costs.push([least[i], way]));
    }
    const [worst, way] = costs.reduce((a, b) => (b[0] > a[0] ? b : a));
    check(
      `[S7.4] finding a way is light work: the three it may look for in one frame take no more than a quarter of it, each ${MOST.toFixed(2)} ms at most, over ${costs.length} ways`,
      worst < MOST && ms / routes < MOST,
      `the dearest ${worst.toFixed(2)} ms, ${way.slice(0, 2).map((v) => v.toFixed(1))} to ${way.slice(2).map((v) => v.toFixed(1))}; timed once each, the ${routes} above took ${(ms / routes).toFixed(2)} ms on average and ${longest.toFixed(1)} ms at most`,
    );
  }

  // Inside each room, from anywhere the frame can stand to anywhere the player can: a good many in
  // the corners, and of the goals, a good many where only the player fits. With the locked doors
  // shut, and with this test's furniture and without.
  {
    const rand = stream(0xd4);
    const lost = [];
    const off = [];
    const hit = [];
    let asked = 0;
    let least = Infinity;
    let out = Infinity;
    let past = 0;
    for (const nav of [ship(), ship([], [], TABLES), ship([], [], STACKS)]) {
      for (const id of ZONE_IDS) {
        const r = ZONES[id];
        // The room's deck with that much room on it: points an eighth of a metre apart, all joined to one another.
        const STEP = 0.125;
        const wide = Math.floor((r.x1 - r.x0) / STEP);
        const deep = Math.floor((r.z1 - r.z0) / STEP);
        const spot = (k) => [r.x0 + ((k % wide) + 0.5) * STEP, r.z0 + (Math.floor(k / wide) + 0.5) * STEP];
        const joined = (need) => {
          const left = Array.from({ length: wide * deep }, (v, k) => nav.gapAt(...spot(k)) >= need);
          let most = [];
          for (let k = 0; k < left.length; k++) {
            if (!left[k]) continue;
            const piece = [k];
            left[k] = false;
            for (let n = 0; n < piece.length; n++) {
              const [i, j] = [piece[n] % wide, Math.floor(piece[n] / wide)];
              for (const [u, v] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
                if (u < 0 || v < 0 || u >= wide || v >= deep || !left[v * wide + u]) continue;
                left[v * wide + u] = false;
                piece.push(v * wide + u);
              }
            }
            if (piece.length > most.length) most = piece;
          }
          return most.map(spot);
        };
        const deck = joined(ORION.CLEAR);
        const tight = joined(ORION.CLEAR_TIGHT);
        const from = (points, x, z) => points.reduce((least, [u, v]) => Math.min(least, Math.hypot(u - x, v - z)), Infinity);
        const point = (need, most = Infinity) => {
          for (;;) {
            let x = r.x0 + rand() * (r.x1 - r.x0);
            let z = r.z0 + rand() * (r.z1 - r.z0);
            if (rand() < 0.25) {
              x = rand() < 0.5 ? r.x0 + rand() : r.x1 - rand();
              z = rand() < 0.5 ? r.z0 + rand() : r.z1 - rand();
            }
            if (nav.gapAt(x, z) >= need && nav.gapAt(x, z) < most) return [x, z];
          }
        };
        for (let n = 0; n < 200; n++) {
          const [sx, sz] = point(ORION.CLEAR_TIGHT);
          const [gx, gz] = point(PLAYER.PLAYER_RADIUS, n % 4 ? Infinity : ORION.CLEAR_TIGHT);
          asked++;
          const name = `${id} ${sx.toFixed(2)}, ${sz.toFixed(2)} to ${gx.toFixed(2)}, ${gz.toFixed(2)}`;
          if (!nav.route(sx, sz, gx, gz, path) || path.shut >= 0) {
            lost.push(name);
            continue;
          }
          const p = path.points;
          for (let k = 1; k < path.count; k++) {
            const door = through(nav, p[2 * k - 2], p[2 * k - 1], p[2 * k], p[2 * k + 1]);
            if (door) hit.push(`${name}: ${door}`);
            const steps = Math.ceil(Math.hypot(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]) / 0.1);
            let clear = Infinity;
            for (let i = 0; i <= steps; i++) clear = Math.min(clear, nav.gapAt(p[2 * k - 2] + ((p[2 * k] - p[2 * k - 2]) * i) / steps, p[2 * k - 1] + ((p[2 * k + 1] - p[2 * k - 1]) * i) / steps));
            // Out of a place cut off from the rest of the deck, it walks straight to where it has the room.
            if (k === 1 && clear < ORION.CLEAR_TIGHT - 0.02 && from(tight, sx, sz) > STEP) out = Math.min(out, clear);
            else least = Math.min(least, clear);
          }
          // It ends on the goal where that is on such deck, and otherwise as near it as such deck comes, or nearer.
          const end = Math.hypot(p[2 * path.count - 2] - gx, p[2 * path.count - 1] - gz);
          const near = nav.gapAt(gx, gz) >= ORION.CLEAR ? 0 : from(deck, gx, gz);
          past = Math.max(past, end - near);
          if (end > near + 0.01) off.push(`${name}: ends ${end.toFixed(2)} m off, and deck with room to spare comes within ${near.toFixed(2)} m`);
        }
      }
    }
    check(`[D4] nor does it miss one inside a room, from anywhere it can stand to anywhere the player can: ${asked} ways, bare rooms and furnished`, lost.length === 0, lost.length ? `${lost.length} not found: ${lost.slice(0, 3).join('; ')}` : '');
    check('[D4] and each ends on the goal, or where there is no room for it there, as near as the deck with room to spare comes', off.length === 0, off.length ? `${off.length} do not: ${off.slice(0, 3).join('; ')}` : `never more than ${past.toFixed(2)} m farther`);
    check('[S2.6] and each keeps its middle clear of everything by more than its own half-width, and crosses no shut door', least >= ORION.CLEAR_TIGHT - 0.02 && hit.length === 0, hit.length ? hit.slice(0, 3).join('; ') : `least ${least.toFixed(2)} m, half-width ${HALF_WIDTH.toFixed(2)} m`);
    check('[D4] but for the first steps out of a place cut off from the rest, where nothing in the game stands it: those it takes straight, brushing past what is there', out >= ORION.START_WALK - 0.02, `its middle ${out.toFixed(2)} m clear, allowed ${ORION.START_WALK} m`);
  }

  // Corners rounded so that they can be taken striding: over the bare ship, and with tables to go round.
  const rand = stream(31);
  const bendAt = (q, k) => Math.abs(wrap(Math.atan2(q[2 * k + 2] - q[2 * k], q[2 * k + 3] - q[2 * k + 1]) - Math.atan2(q[2 * k] - q[2 * k - 2], q[2 * k + 1] - q[2 * k - 1])));
  let rounded = 0;
  let ways = 0;
  let steep = 0;
  let narrow = Infinity;
  const wrong = [];
  for (const nav of [ship(LOCKED), ship(LOCKED, [], TABLES)]) {
    const somewhere = () => {
      for (;;) {
        const r = ZONES[rand() < 0.6 ? 'commons' : ZONE_IDS[Math.floor(rand() * ZONE_IDS.length)]];
        const x = r.x0 + rand() * (r.x1 - r.x0);
        const z = r.z0 + rand() * (r.z1 - r.z0);
        if (nav.gapAt(x, z) >= ORION.CLEAR) return [x, z];
      }
    };
    for (let n = 0; n < 300; n++) {
      const [sx, sz] = somewhere();
      const [gx, gz] = somewhere();
      if (!nav.route(sx, sz, gx, gz, path) || path.count < 3) continue;
      const was = Array.from(path.points.subarray(0, 2 * path.count));
      const length = path.length;
      nav.ease(path);
      ways++;
      const q = path.points;
      const name = `${sx.toFixed(1)}, ${sz.toFixed(1)} to ${gx.toFixed(1)}, ${gz.toFixed(1)}`;
      if (q[0] !== was[0] || q[1] !== was[1] || q[2 * path.count - 2] !== was[was.length - 2] || q[2 * path.count - 1] !== was[was.length - 1]) wrong.push(`${name}: its ends moved`);
      if (path.length > length + 1e-6) wrong.push(`${name}: it is longer for it`);
      for (let k = 1; k < path.count; k++) {
        if (through(nav, q[2 * k - 2], q[2 * k - 1], q[2 * k], q[2 * k + 1])) wrong.push(`${name}: through a shut door`);
        const steps = Math.ceil(Math.hypot(q[2 * k] - q[2 * k - 2], q[2 * k + 1] - q[2 * k - 1]) / 0.1);
        for (let i = 0; i <= steps; i++) narrow = Math.min(narrow, nav.gapAt(q[2 * k - 2] + ((q[2 * k] - q[2 * k - 2]) * i) / steps, q[2 * k - 1] + ((q[2 * k + 1] - q[2 * k - 1]) * i) / steps));
      }
      for (let k = 1; k < path.count - 1; k++) {
        if (path.eased[k] === 0) continue;
        rounded++;
        steep = Math.max(steep, bendAt(q, k));
      }
      // A corner too sharp to round is where it was, to be stopped at and turned on.
      for (let k = 1; k < was.length / 2 - 1; k++) {
        if (bendAt(was, k) <= ORION.CORNER_ROLL) continue;
        let kept = false;
        for (let j = 1; j < path.count - 1; j++) if (path.eased[j] === 0 && q[2 * j] === was[2 * k] && q[2 * j + 1] === was[2 * k + 1]) kept = true;
        if (!kept) wrong.push(`${name}: a corner of ${deg(bendAt(was, k))} was rounded`);
      }
    }
  }
  check(`[S2.5] a way's corners of up to ${deg(ORION.CORNER_ROLL)} are rounded where there is room, into bends it can take striding: ${rounded / 3} corners in ${ways} ways`, rounded >= 60 && steep <= ORION.CORNER + 1e-6, `the sharpest bend left in one is ${deg(steep)}`);
  check('[S2.6] a rounded way still ends where it did, is no longer, crosses no shut door, and leaves sharper corners be', wrong.length === 0, wrong.slice(0, 3).join('; '));
  check('[S2.6] and keeps its middle clear of everything by more than its own half-width', narrow >= ORION.CLEAR_TIGHT - 0.02, `least ${narrow.toFixed(2)} m`);

  // [S3.9b] A door opening is seen at once, and a door closing again shuts the way.
  const nav = ship([]);
  const [sx, sz] = centre('commons');
  const [gx, gz] = centre('turret');
  nav.route(sx, sz, gx, gz, path);
  const before = path.shut >= 0 ? PORTALS[path.shut].id : null;
  const changed = nav.setOpen('turretPort', true);
  nav.build(WALLS, []);
  nav.route(sx, sz, gx, gz, path);
  const usedDoors = Array.from(path.doors.slice(0, path.doorCount)).map((i) => PORTALS[i].id);
  const opened = path.shut < 0 && usedDoors.includes('turretPort');
  nav.setOpen('turretPort', false);
  nav.build(WALLS, []);
  nav.route(sx, sz, gx, gz, path);
  check('[S3.9b] it re-reads a door when its state changes: shut, then open, then shut again', LOCKED.includes(before) && changed && opened && path.shut >= 0, `stopped at ${before}, then went through [${usedDoors}]`);
  // The rooms behind doors that open by themselves are ends and never ways: each is come to by its own
  // door and no other room's, whatever the locked doors are doing.
  let ends = 0;
  for (const doors of everyDoorState) {
    const over = ship(doors);
    for (const id of AUTO_IDS) {
      const found = over.route(...centre('commons'), ...centre(id), path);
      const by = Array.from(path.doors.slice(0, path.doorCount)).map((q) => PORTALS[q]).filter((q) => q.kind === 'auto').map((q) => q.id);
      ends++;
      if (!found || path.shut >= 0 || by.join() !== id) barred.push(`the Commons to ${id} with [${doors}] open: ${found ? `by [${by}]` : 'no way'}`);
    }
  }
  check(`[S3.10b] a room nobody has to visit is never on a way to somewhere else: not on any of those ${routes}; and each of the ${AUTO_IDS.length} is come to by its own door alone, ${ends} ways`, barred.length === 0, barred.slice(0, 3).join('; '));

  // Where it stands about: never in a doorway, never on a place it was told to keep clear.
  const keep = [SEATS.turret.stand.x, SEATS.turret.stand.z, 1.2, SEATS.helm.stand.x, SEATS.helm.stand.z, 1.2];
  const open = ship(LOCKED, keep);
  const at = { x: 0, z: 0 };
  const rooms = ZONE_IDS.filter((id) => ZONES[id].kind === 'room');
  const bad = [];
  for (const id of rooms) {
    const [x, z] = centre(id);
    for (const [near, far, want] of [[0, 6, 2], [2, 9, 5], [0, 3, 1.5]]) {
      if (!open.spot(x, z, near, far, want, x, z, x, z, 0, at)) continue;
      const inMouth = PORTALS.some((p) => Math.abs((p.axis === 'z' ? at.z : at.x) - p.at) < (p.kind === 'auto' ? ORION.MOUTH_AUTO : ORION.MOUTH) - 0.13 && Math.abs((p.axis === 'z' ? at.x : at.z) - p.centre) < p.width / 2 + ORION.MOUTH_SIDE - 0.13);
      const onKept = Math.hypot(at.x - keep[0], at.z - keep[1]) < 1.2 - 0.18 || Math.hypot(at.x - keep[3], at.z - keep[4]) < 1.2 - 0.18;
      if (inMouth || onKept || !open.parkable(at.x, at.z) || open.gapAt(at.x, at.z) < ORION.CLEAR - 0.02 || zoneAt(at.x, at.z) !== id) bad.push(id);
    }
  }
  check(`[S3.5c] a place to stand is found in every one of the ${rooms.length} rooms`, rooms.every((id) => open.spot(...centre(id), 0, 8, 3, ...centre(id), ...centre(id), 0, at)));
  check('[S3.5c] and never in a doorway, nor on a seat it was told to keep clear', bad.length === 0, bad.join(', '));
  const halls = ZONE_IDS.filter((id) => ZONES[id].kind !== 'room');
  check('[S3.5c] from any passage there is somewhere out of the way to go', halls.every((id) => open.refuge(...centre(id), 5, ...centre(id), ...centre(id), 0, at) && open.parkable(at.x, at.z)));

  // [G1] Whether it can be hailed from where the player stands: in the same room, or through an
  // open doorway in a straight line, and never through a wall or a door that is shut.
  const elec = portal('commonsElec');
  const lock = portal('turretPort');
  const closed = ship([]);
  check('[G1] it can be hailed across a room', closed.sees(...centre('commons'), elec.at + 2, elec.centre));
  check('[G1] and through an open doorway, looking straight through it', closed.sees(elec.at + 2, elec.centre, elec.at - 3, elec.centre));
  check('[G1] not through the wall beside that doorway', !closed.sees(elec.at + 2, elec.centre + elec.width / 2 + 1.5, elec.at - 3, elec.centre + elec.width / 2 + 1.5));
  check('[G1] not through a door that is shut', !closed.sees(lock.centre, lock.at - 2, lock.centre, lock.at + 2) && ship(['turretPort']).sees(lock.centre, lock.at - 2, lock.centre, lock.at + 2));
  check('[G1] not from two rooms away, nor from outside the ship', !closed.sees(...centre('watch'), ...centre('commons')) && !closed.sees(...centre('commons'), 200, 200));
  {
    // Down the middle of every open doorway and to either side of it, a player and the frame facing
    // each other across it, wherever along the way through they are.
    const unseen = [];
    let slid = 0;
    for (const p of PORTALS) {
      for (const across of [-0.4, 0, 0.4]) {
        const on = (along) => (p.axis === 'z' ? [p.centre + across * p.width, p.at + along] : [p.at + along, p.centre + across * p.width]);
        for (let apart = 1; apart <= ORION.TALK_RANGE; apart += 0.5) {
          for (let along = -apart - 1; along <= 1; along += 0.05) {
            const [a, b] = [on(along), on(along + apart)];
            if (![a, b].every((at) => [p.low, p.high].includes(zoneAt(...at)) && open.gapAt(...at) > 0)) continue;
            slid++;
            if (!open.sees(...a, ...b) || !open.sees(...b, ...a)) unseen.push(`${p.id}, ${a.map((v) => v.toFixed(2))} and ${b.map((v) => v.toFixed(2))}`);
          }
        }
      }
    }
    check(`[G1] straight through an open doorway it can be hailed from everywhere within reach: ${slid} pairs of places slid through all ${PORTALS.length}`, unseen.length === 0, unseen.length ? `${unseen.length} cannot: ${unseen.slice(0, 3).join('; ')}` : '');

    // Any two points of the ship, in every state of the doors: seen means the same room, or a
    // straight line through the opening of a doorway that joins the two rooms and is not shut. An
    // opening through a thick wall is a tunnel, and the line must be in it at both its ends, but for
    // an end that is behind one of the two.
    const rand = stream(0x5e35);
    const inWall = (x, z) => ZONE_IDS.some((id) => x > ZONES[id].x0 - 0.125 && x < ZONES[id].x1 + 0.125 && z > ZONES[id].z0 - 0.125 && z < ZONES[id].z1 + 0.125);
    const wrong = [];
    let pairs = 0;
    let across = 0;
    for (const doors of everyDoorState) {
      const nav = ship(doors);
      for (let k = 0; k < 4000; k++) {
        const [ax, az] = [-45 + rand() * 56, -12 + rand() * 92];
        const [cx, cz] = [ax + (rand() - 0.5) * 12, az + (rand() - 0.5) * 12];
        if (!nav.sees(ax, az, cx, cz)) continue;
        pairs++;
        const [ra, rb] = [zoneAt(ax, az), zoneAt(cx, cz)];
        if (ra === rb && ra !== null) continue;
        // A point in the thickness of a wall that does not lie on the grid is in the square of the room beside it: nobody stands there.
        if ((ra === null && inWall(ax, az)) || (rb === null && inWall(cx, cz))) continue;
        across++;
        const joins = PORTALS.filter((q) => (q.kind !== 'locked' || doors.includes(q.id)) && ((q.low === ra && q.high === rb) || (q.low === rb && q.high === ra)));
        const straight = joins.some((q) => {
          const [a0, a1, b0, b1] = q.axis === 'z' ? [az, ax, cz, cx] : [ax, az, cx, cz];
          const [z1, z0] = q.axis === 'z' ? [ZONES[q.low].z1, ZONES[q.high].z0] : [ZONES[q.low].x1, ZONES[q.high].x0];
          return [z1, z0].every((at) => (a0 - at) * (b0 - at) > 0 || Math.abs(a1 + ((b1 - a1) * (at - a0)) / (b0 - a0) - q.centre) <= q.width / 2 + 1e-9);
        });
        if (ra === null || rb === null || !straight) wrong.push(`${ra} (${ax.toFixed(1)}, ${az.toFixed(1)}) to ${rb} (${cx.toFixed(1)}, ${cz.toFixed(1)}) with [${doors}] open`);
      }
    }
    check(`[G1] of ${pairs} pairs of points it says can see each other, the ${across} in different rooms all look through an open doorway between them`, wrong.length === 0 && across > 200, wrong.slice(0, 3).join('; '));
  }
}

// ---------------------------------------------------------------------------------------------
// What it does (mind.ts): the frame, the walk and the way together, with a player to mind
// ---------------------------------------------------------------------------------------------
const everything = { reached: () => true, seen: new Set(ZONE_IDS) };
const SIGHTS = sightsIn(STATUS_COLUMN, (id) => portalPoint(portal(id)));
/** What the player is to do next, placed as the game places it: from the layout's doors, boxes and seats. */
const GOALS = {
  turretDoor: () => {
    const p = portal('turretPort');
    const side = p.box.side === 'high' ? 1 : -1;
    return { goal: 'door', stand: portalApproach(p, side, 1.5), thing: portalApproach(p, side, 0.2) };
  },
  turretBox: () => {
    const b = boxPoint(portal('turretPort'));
    return { goal: 'box', stand: { x: b.x + b.nx * 1.2, z: b.z + b.nz * 1.2 }, thing: b };
  },
  turretSeat: () => ({ goal: 'seat', stand: SEATS.turret.stand, thing: SEATS.turret }),
  bridgeDoor: () => {
    const p = portal('bridge');
    const side = p.box.side === 'high' ? 1 : -1;
    return { goal: 'door', stand: portalApproach(p, side, 1.5), thing: portalApproach(p, side, 0.2) };
  },
  helmSeat: () => ({ goal: 'seat', stand: SEATS.helm.stand, thing: SEATS.helm }),
};

class Sim {
  constructor({ open = LOCKED, at = [-12, 30, 0], awake = true, met = true, player = [-12, 26], seed = 7, known = everything, powered = true, furniture = [], twisted = false } = {}) {
    this.nav = ship(open, [], furniture);
    this.furniture = furniture;
    this.open = [...open];
    this.gait = new OrionGait(ORION);
    this.watch = new Watch(this.gait);
    this.said = [];
    // The lines it marks as said for good, as the game is told them to keep in the save, and when.
    this.kept = [];
    // The lines it began while its last was still up.
    this.over = [];
    this.upUntil = 0;
    // When E was taken on it to hail it (press, ask), and when its two notes were asked for.
    this.hails = [];
    this.notes = [];
    this.time = 0;
    this.lines = new OrionLines(stream(seed), (key) => this.kept.push({ key, at: this.time }));
    this.mind = new OrionMind(ORION, this.gait, this.nav, this.lines, navPath(), navPath(), navPath(), SIGHTS, (key, n, way, place) => this.hear(key, n, way, place), stream(seed + 1));
    // A choice from its card is answered at once, in the place of what it was saying.
    const ask = this.mind.ask;
    this.mind.ask = (what, senses) => {
      this.upUntil = Math.min(this.upUntil, this.time);
      ask.call(this.mind, what, senses);
    };
    this.s = { px: player[0], pz: player[1], powered, held: false, hushed: false, watched: true, goal: 'none', gx: 0, gz: 0, ax: 0, az: 0, errand: false, map: true, speaking: false, known };
    if (twisted) {
      // One twist where it stands first, so that the pair it last stood on is the other one.
      this.gait.place(at[0], at[1], at[2] - 0.3);
      const turn = { speed: 0, heading: 0, remain: Infinity, face: at[2], rise: 0 };
      for (let i = 0; i < 240 && (i < 2 || !this.gait.still); i++) this.gait.step(DT, turn);
    }
    this.mind.place(at[0], at[1], at[2], awake, met);
    this.walkPath = navPath();
    this.walkLeg = 0;
    this.modes = [this.mind.mode];
    this.tightest = Infinity;
    this.padTightest = Infinity;
    this.crossed = [];
    this.nearest = Infinity;
    this.heels = Infinity;
    this.brushed = Infinity;
    this.farthest = 0;
    this.badPark = 0;
    this.stoodFor = 0;
    this.parkedFor = 0;
    this.movedHeld = 0;
    this.saidHeld = 0;
    this.offeredHeld = 0;
    this.heldFor = 0;
  }

  hear(key, n, way, place) {
    const text = t(key, { n: String(n), way: way ? t(way) : '', place: place ? t(place) : '' });
    const seconds = 2.5 + 0.35 * wordCount(text);
    if (this.time < this.upUntil - 1e-9) this.over.push(`"${text}" at ${this.time.toFixed(2)} s, ${(this.upUntil - this.time).toFixed(2)} s into the line before`);
    this.upUntil = this.time + seconds;
    this.said.push({ key, text, at: this.time, seconds, held: this.s.held, hushed: this.s.hushed, mode: this.mind.mode });
    return seconds;
  }

  aim(goal) {
    Object.assign(this.s, { goal: goal.goal, gx: goal.stand.x, gz: goal.stand.z, ax: goal.thing.x, az: goal.thing.z });
  }

  /** Sends the player walking to a place by the doorways, at a walk; `walking()` then moves them each frame. */
  send(x, z) {
    this.walkLeg = this.nav.route(this.s.px, this.s.pz, x, z, this.walkPath) && this.walkPath.shut < 0 ? 1 : 0;
  }

  walking(dt, speed = 3.8) {
    let left = speed * dt;
    const p = this.walkPath.points;
    while (this.walkLeg > 0 && this.walkLeg < this.walkPath.count && left > 0) {
      const dx = p[2 * this.walkLeg] - this.s.px;
      const dz = p[2 * this.walkLeg + 1] - this.s.pz;
      const d = Math.hypot(dx, dz);
      if (d <= left) {
        this.s.px = p[2 * this.walkLeg];
        this.s.pz = p[2 * this.walkLeg + 1];
        left -= d;
        this.walkLeg++;
      } else {
        this.s.px += (dx / d) * left;
        this.s.pz += (dz / d) * left;
        left = 0;
      }
    }
    return this.walkLeg > 0 && this.walkLeg < this.walkPath.count;
  }

  unlock(id) {
    this.nav.setOpen(id, true);
    this.open.push(id);
    this.nav.build([...WALLS, ...this.furniture], []);
    this.mind.changed();
  }

  /** Runs for `seconds`, or until `until()` says to stop; `each(dt)` moves the player first. */
  run(seconds, each = () => {}, until = () => false, dt = DT) {
    const g = this.gait;
    for (let time = 0; time < seconds; time += dt) {
      const wasX = this.s.px;
      const wasZ = this.s.pz;
      each(dt);
      const fromX = g.pose.x;
      const fromZ = g.pose.z;
      const count = this.said.length;
      this.mind.update(dt, this.s);
      if (this.mind.notes > this.notes.length) this.notes.push(this.time);
      this.time += dt;
      this.watch.note(dt);
      const p = g.pose;
      const hit = through(this.nav, fromX, fromZ, p.x, p.z);
      if (hit) this.crossed.push(hit);
      this.tightest = Math.min(this.tightest, this.nav.gapAt(p.x, p.z));
      for (let i = 0; i < 4; i++) {
        const q = pad(p, i);
        this.padTightest = Math.min(this.padTightest, this.nav.gapAt(q.x, q.z));
      }
      const d = Math.hypot(this.s.px - p.x, this.s.pz - p.z);
      const travelled = Math.hypot(p.x - fromX, p.z - fromZ);
      this.nearest = Math.min(this.nearest, d);
      this.farthest = Math.max(this.farthest, d);
      this.parkedFor = travelled > 1e-9 ? 0 : this.parkedFor + dt;
      // How near it comes of its own doing: following, walking toward a player who is not walking at it.
      const theirs = ((this.s.px - wasX) * (p.x - this.s.px) + (this.s.pz - wasZ) * (p.z - this.s.pz)) / (dt * Math.max(d, 1e-6));
      const its = ((p.x - fromX) * (this.s.px - p.x) + (p.z - fromZ) * (this.s.pz - p.z)) / (dt * Math.max(d, 1e-6));
      if (this.mind.mode === 'following' && its > 0.3 && theirs < 0.5) this.heels = Math.min(this.heels, d);
      if (theirs > 2) this.brushed = Math.min(this.brushed, d);
      if (this.modes[this.modes.length - 1] !== this.mind.mode) this.modes.push(this.mind.mode);
      // Standing about for more than a few seconds, it must be somewhere it may stand.
      this.stoodFor = g.still && (this.mind.mode === 'idle' || this.mind.mode === 'following') ? this.stoodFor + dt : 0;
      if (this.stoodFor > 4 && !this.nav.parkable(p.x, p.z)) this.badPark++;
      // Held: after the stride it was in, nothing moves, nothing is offered and nothing is said.
      this.heldFor = this.s.held ? this.heldFor + dt : 0;
      if (this.heldFor > HALT && travelled > 1e-9) this.movedHeld++;
      if (this.s.held && this.said.length > count) this.saidHeld++;
      if (this.s.held && (this.mind.offering || this.mind.attending)) this.offeredHeld++;
      if (until()) return true;
    }
    return false;
  }

  get toPlayer() {
    return Math.hypot(this.s.px - this.gait.pose.x, this.s.pz - this.gait.pose.z);
  }

  get facesPlayer() {
    return Math.abs(half(Math.atan2(-(this.s.px - this.gait.pose.x), -(this.s.pz - this.gait.pose.z)) - this.gait.pose.yaw));
  }

  /** Press E on it, as the game takes the key (Orion.ts): nothing where E is not offered on it, its card away if that is up, and otherwise hailed. */
  press() {
    if (!this.mind.offering) return false;
    if (this.mind.attending) this.mind.leave();
    else if (this.mind.hail(this.s)) this.hails.push(this.time);
    return true;
  }

  /** Press E on it and choose from its card. */
  ask(what) {
    const taken = this.mind.hail(this.s);
    if (taken && this.mind.options().includes(what)) this.mind.ask(what, this.s);
    return taken;
  }
}
const keys = (sim) => sim.said.map((l) => l.key);
/** From its top speed it cannot stop dead: the time to brake, and a second for the step it is in. */
const HALT = ORION.SPEED_FOLLOW / ORION.DECEL + 1;
/** The frame's far corner from its middle: nearer a wall than this and a slab is in it. */
const GIRTH = Math.hypot(hipX(ORION, 3) + ORION.SLAB_W / 2, ORION.SLAB_D / 2);
/** A walk with nothing wrong in it: no pad slid, no joint past its range, never off the deck, no wall touched, no shut door crossed, never brought up dead from more than a crawl. */
const clean = (sim) => sim.watch.slip < 1e-6 && inJoint(sim.watch) && sim.watch.airborne === 0 && sim.crossed.length === 0 && sim.tightest >= GIRTH && sim.padTightest > 0.1 && sim.watch.stoppedFrom <= 0.15;
const cleanly = (sim) =>
  `slip ${sim.watch.slip.toExponential(1)} m, legs ${sim.watch.shortest.toFixed(2)} to ${sim.watch.longest.toFixed(2)} m, side play ${sim.watch.sideways.toFixed(3)} m, middle never nearer a wall than ${sim.tightest.toFixed(2)} m, a pad ${sim.padTightest.toFixed(2)} m${sim.watch.airborne ? ', off the deck' : ''}${sim.crossed.length ? `, went through ${sim.crossed[0]}` : ''}${sim.watch.stoppedFrom > 0.15 ? `, stopped dead from ${sim.watch.stoppedFrom.toFixed(2)} m/s` : ''}`;

/**
 * A lead from a room to a goal, with ORION in the middle of the room and the player three metres
 * behind it. `comes(sim, dt)` moves the player each frame.
 */
function led(from, goal, comes, seconds = 150, open = LOCKED) {
  const [x, z] = centre(from);
  const way = navPath();
  ship(LOCKED).route(x, z, goal.stand.x, goal.stand.z, way);
  const ux = way.points[2] - x;
  const uz = way.points[3] - z;
  const u = Math.hypot(ux, uz);
  const sim = new Sim({ open, at: [x, z, 0], player: [x - (ux / u) * 3, z - (uz / u) * 3] });
  sim.aim(goal);
  sim.run(1);
  sim.ask('lead');
  sim.send(goal.stand.x, goal.stand.z);
  sim.solo = (way.length + 3) / 3.8;
  sim.ahead = 0;
  sim.frames = 0;
  sim.waited = 0;
  let checkAt = 0;
  let front = true;
  let left = Infinity;
  sim.took = Infinity;
  sim.arrived = sim.run(seconds, (dt) => {
    if (sim.time >= checkAt) {
      // Which of them is nearer the goal, by the way there; they may take different sides of a pillar.
      checkAt = sim.time + 0.25;
      left = sim.nav.distance(sim.gait.pose.x, sim.gait.pose.z, goal.stand.x, goal.stand.z);
      front = left <= sim.nav.distance(sim.s.px, sim.s.pz, goal.stand.x, goal.stand.z) + 1.5;
    }
    comes(sim, dt, front);
    if (sim.mind.waiting) sim.waited += dt;
    // At the end it turns off to stand beside the place, and the player goes on to it.
    if (sim.mind.mode === 'leading' && sim.parkedFor === 0 && left > 4) {
      sim.frames++;
      if (front) sim.ahead++;
    }
    if (sim.mind.mode === 'showing') sim.took = Math.min(sim.took, sim.time - 1);
  }, () => sim.mind.mode === 'idle' && sim.modes.includes('showing'));
  return sim;
}
/** A player who follows the guide: on toward the goal, but never crowding it or getting in front. */
const follows = (sim, dt, front) => {
  if (sim.mind.mode !== 'leading' || (front && sim.toPlayer > 2.5)) sim.walking(dt);
};
/** A player who simply walks after it, wherever it goes. */
const trails = (sim, dt) => {
  if (!sim.walking(dt) || sim.toPlayer < 3) sim.send(sim.gait.pose.x, sim.gait.pose.z);
  if (sim.toPlayer < 3) sim.walkLeg = 0;
};

// The blackout, the lights, and the first meeting.
if (mine()) {
  const home = [-23.4, 26.6, Math.PI / 2];
  const sim = new Sim({ at: home, awake: false, met: false, player: [-31, 22], powered: false, known: { reached: (beat) => reached('console', beat), seen: new Set(['watch', 'watchPass', 'commons', 'electrical']) } });
  sim.run(20);
  check('[S5.8] through the blackout it is asleep where it was parked: no prompt, no word, no step', sim.mind.mode === 'asleep' && !sim.mind.offering && sim.said.length === 0 && Math.hypot(sim.gait.pose.x - home[0], sim.gait.pose.z - home[1]) < 1e-9 && sim.mind.lamp === 'sleep');
  check('[S5.8] pressing E on it then does nothing', sim.mind.hail(sim.s) === false && !sim.mind.attending);
  const low = sim.gait.pose.axle;
  sim.s.powered = true;
  sim.s.known = { reached: (beat) => reached('doorA', beat), seen: sim.s.known.seen };
  sim.run(ORION.WAKE_SECONDS + 0.5);
  check('[S2.9a] with the power back it stands up over a couple of seconds, not at once', sim.modes.join(' ') === 'asleep waking meeting' && low < ORION.AXLE - ORION.CROUCH * 0.9 && sim.gait.pose.axle > ORION.AXLE - 0.02, `axle ${low.toFixed(2)} m asleep, ${sim.gait.pose.axle.toFixed(2)} m awake`);
  const met = sim.run(40, () => {}, () => sim.said.length > 0);
  check('[S0.1] then walks over to the player and says who it is, once', met && keys(sim).join() === 'orion.body.wake' && sim.toPlayer < ORION.MEET + 1.6 && sim.gait.still, `${sim.toPlayer.toFixed(1)} m from the player, ${sim.time.toFixed(0)} s after the power failed`);
  check('[S2.7] standing turned to them as it speaks', sim.facesPlayer < 0.3, `off by ${deg(sim.facesPlayer)}`);
  sim.run(120);
  check('[S4.3] and never says it again', keys(sim).filter((k) => k === 'orion.body.wake').length === 1);
  check('[S2.6] all of it without a pad sliding, a wall touched or a shut door crossed', clean(sim), cleanly(sim));
}

// The player's three asks, and what each does.
if (mine()) {
  const sim = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
  sim.run(1);
  check('[S5.2] idle, its card offers the way, a lead, or its company', sim.mind.mode === 'idle' && sim.mind.options().join() === 'way,lead,with' && sim.mind.offering);
  sim.mind.hail(sim.s);
  check('[S5.1] E on it brings up its card and stops it where it is', sim.mind.attending);
  sim.run(2);
  check('[A6] with its card up it turns to the player', sim.facesPlayer < 0.3 && sim.gait.still, `off by ${deg(sim.facesPlayer)}`);
  sim.s.px = -4;
  sim.run(0.5);
  check('[S5.2] walking away from the card puts it away', !sim.mind.attending && sim.mind.mode === 'idle');
  sim.s.px = -12;
  sim.run(0.5);

  sim.ask('with');
  check('[S3.2] asked for its company, it follows', sim.mind.mode === 'following' && sim.mind.options().join() === 'way,lead,stay');
  sim.run(3);
  sim.ask('stay');
  sim.run(0.2);
  check('[S5.2c] dismissed, it stops following', sim.mind.mode === 'idle' || sim.mind.mode === 'moving');
  sim.run(12);
  check('[S3.6] and goes to stand somewhere out of the way nearby', sim.mind.mode === 'idle' && sim.gait.still && sim.nav.parkable(sim.gait.pose.x, sim.gait.pose.z) && sim.toPlayer < ORION.STAY_FAR + 4, `${sim.toPlayer.toFixed(1)} m from the player`);

  sim.aim(GOALS.turretSeat());
  sim.s.px = sim.gait.pose.x + 2;
  sim.s.pz = sim.gait.pose.z;
  sim.run(0.5);
  sim.ask('lead');
  check('[S3.1] asked to lead, it leads', sim.mind.mode === 'leading' && sim.mind.options().join() === 'way,with,stay');
  sim.run(2);
  sim.aim(GOALS.helmSeat());
  sim.run(0.5);
  check('[S5.6] and stands down when what it was leading to is no longer what the player is to do', sim.mind.mode === 'idle');
  sim.s.goal = 'none';
  sim.run(1.5);
  const before = sim.said.length;
  sim.s.px = sim.gait.pose.x + 2;
  sim.s.pz = sim.gait.pose.z;
  sim.run(0.3);
  sim.ask('lead');
  sim.run(1);
  check('[S5.6] with nothing for the player to do it says so and leads nowhere', sim.mind.mode === 'idle' && sim.said.length === before + 1 && sim.said[before].key === 'orion.way.none');
}

// Hailed on the move: it is leading, the player comes along a few steps behind at a stroll, a walk or a run, presses E on it and stops to read its card.
if (mine()) {
  const unstopped = [];
  const lost = [];
  const after = [];
  const stayed = [];
  const ends = { off: 0, up: 0, alone: 0, stay: 0 };
  let presses = 0;
  let slowest = Infinity;
  let fastest = 0;
  let farthest = 0;
  for (const fps of [30, 60, 144]) {
    const dt = 1 / fps;
    for (const [from, make] of [['driveCore', GOALS.helmSeat], ['cargo', GOALS.turretSeat]]) {
      for (const walk of [2.6, PLAYER.WALK_SPEED, PLAYER.SPRINT_SPEED]) {
        for (let k = 0; k < 6; k++) {
          const goal = make();
          const [x, z] = centre(from);
          const way = navPath();
          ship(LOCKED).route(x, z, goal.stand.x, goal.stand.z, way);
          const ux = way.points[2] - x;
          const uz = way.points[3] - z;
          const u = Math.hypot(ux, uz);
          const start = [x - (ux / u) * 3, z - (uz / u) * 3];
          const sim = new Sim({ at: [x, z, 0], player: start });
          const g = sim.gait;
          sim.aim(goal);
          sim.run(1, undefined, undefined, dt);
          sim.ask('lead');
          sim.send(goal.stand.x, goal.stand.z);
          const comes = (step) => {
            if (sim.toPlayer > 2.5) sim.walking(step, walk);
          };
          // Pressed at a different moment each time: as it gets going, and at its pace.
          sim.run(1.2 + 0.45 * k, comes, undefined, dt);
          if (!sim.run(6, comes, () => sim.mind.mode === 'leading' && sim.mind.offering && sim.toPlayer <= ORION.TALK_RANGE && g.speed > 1, dt)) continue;
          const name = `to ${goal.goal} from ${from} at ${fps} frames a second, the player at ${walk} m/s, press ${k}`;
          const v = g.speed;
          const pressed = [sim.s.px, sim.s.pz];
          const from0 = [g.pose.x, g.pose.z];
          const at0 = sim.time;
          presses++;
          slowest = Math.min(slowest, v);
          fastest = Math.max(fastest, v);
          sim.mind.hail(sim.s);
          let upFor = Infinity;
          const kept = () => {
            if (!sim.mind.attending) upFor = Math.min(upFor, sim.time - at0);
            return false;
          };
          // The time to brake and a second for the step it is in; the distance to brake and that step.
          sim.run(v / ORION.DECEL + 1, undefined, kept, dt);
          const carried = Math.hypot(g.pose.x - from0[0], g.pose.z - from0[1]);
          const room = (v * v) / (2 * ORION.DECEL) + ORION.STRIDE_MAX;
          sim.run(2, undefined, kept, dt);
          farthest = Math.max(farthest, sim.toPlayer);
          if (upFor < Infinity) {
            lost.push(`${name}: pressed at ${v.toFixed(1)} m/s, its card was up for ${upFor.toFixed(2)} s and it is ${sim.toPlayer.toFixed(1)} m off, ${sim.mind.mode}`);
            continue;
          }
          if (carried > room || !g.still || sim.facesPlayer >= 0.3) unstopped.push(`${name}: from ${v.toFixed(1)} m/s it went on ${carried.toFixed(2)} m with ${room.toFixed(2)} m to stop in, and ${g.still ? 'stands' : 'is still moving'} ${deg(sim.facesPlayer)} off the player`);
          // What the player does next: whichever of the four has been done least, walking back only where they have come far enough to.
          const can = Object.keys(ends).filter((end) => end !== 'off' || Math.hypot(start[0] - pressed[0], start[1] - pressed[1]) > ORION.ATTEND_RANGE + 0.3);
          const then = can.reduce((least, end) => (ends[end] < ends[least] ? end : least));
          if (then === 'off') {
            // Back the way they came: by the time they are as far from where they pressed E as its card reaches, it is gone.
            ends.off++;
            sim.send(...start);
            const back = () => Math.hypot(sim.s.px - pressed[0], sim.s.pz - pressed[1]);
            sim.run(10, (step) => sim.walking(step), () => !sim.mind.attending || back() >= ORION.ATTEND_RANGE, dt);
            if (sim.mind.attending || sim.mind.mode !== 'leading') after.push(`${name}: the player walked ${back().toFixed(1)} m back from where they pressed E, ${sim.toPlayer.toFixed(1)} m from it: its card is ${sim.mind.attending ? 'still up' : 'gone'}, ${sim.mind.mode}`);
          } else if (then === 'up') {
            // Up to it: the card is theirs all the way.
            ends.up++;
            sim.send(g.pose.x, g.pose.z);
            sim.run(10, (step) => sim.walking(step), () => !sim.mind.attending || sim.toPlayer < 1.6, dt);
            if (!sim.mind.attending) after.push(`${name}: the player walked up to it and its card went with them ${sim.toPlayer.toFixed(1)} m off`);
          } else if (then === 'stay') {
            ends.stay++;
            sim.mind.ask('stay', sim.s);
            sim.run(3, undefined, undefined, dt);
            if (sim.mind.mode === 'leading' || sim.mind.attending) stayed.push(`${name}: ${sim.mind.mode} three seconds after "Stay here"`);
          } else {
            // Left alone, the card has its time and no more, and the lead goes on.
            ends.alone++;
            sim.run(ORION.ATTEND_SECONDS - 0.5 - (sim.time - at0), undefined, kept, dt);
            const early = upFor < Infinity;
            sim.run(1, undefined, undefined, dt);
            if (early || sim.mind.attending || sim.mind.mode !== 'leading') after.push(`${name}: left alone, its card ${early ? `went after ${upFor.toFixed(1)} s` : sim.mind.attending ? `is still up after ${(sim.time - at0).toFixed(1)} s` : 'went in its time'}, ${sim.mind.mode}`);
          }
        }
      }
    }
  }
  const tried = `${presses} presses at 30, 60 and 144 frames a second, it at ${slowest.toFixed(1)} to ${fastest.toFixed(1)} m/s`;
  check(`[A6] hailed as it leads, its card stays up for a player who stops to read it, however far it takes to stop: ${tried}`, presses >= 72 && slowest < 2 && fastest >= ORION.SPEED_LEAD - 0.05 && lost.length === 0, lost.length ? `${lost.length} lost the card: ${lost.slice(0, 3).join(' | ')}` : `the farthest it came to rest from them was ${farthest.toFixed(1)} m`);
  check('[S2.7] it stops in the distance it takes to brake and the step it is in, and stands turned to them', presses >= 72 && lost.length + unstopped.length === 0, [...unstopped, ...lost].slice(0, 3).join(' | '));
  check(`[S5.2] from there a player who walks off loses the card (${ends.off} times), one who walks up to it keeps it (${ends.up}), and left alone it goes in its time (${ends.alone}): the lead goes on`, Math.min(ends.off, ends.up, ends.alone) >= 9 && after.length === 0, after.slice(0, 3).join(' | '));
  check(`[S5.2c] and "Stay here" from that card ends the lead (${ends.stay} times)`, ends.stay >= 9 && stayed.length === 0, stayed.slice(0, 3).join(' | '));
}

// Asked the way.
if (mine()) {
  const sim = new Sim({ at: [-29, 24, 0], player: [-29, 21.5], known: { reached: (beat) => reached('doorA', beat), seen: new Set(['watch', 'watchPass', 'commons', 'electrical']) } });
  const goal = GOALS.turretDoor();
  sim.aim(goal);
  sim.run(1);
  sim.ask('way');
  sim.run(0.2);
  const line = sim.said[sim.said.length - 1];
  const way = sim.mind.shown;
  const metres = Number(/\d+/.exec(line.text)?.[0]);
  check('[S5.2a] asked the way it answers with a distance and a ship direction', /^orion\.way\.(far|room)$/.test(line.key) && /to port|to starboard|toward the bow|aft/.test(line.text), `"${line.text}"`);
  check('[S5.2a] the distance is the real walk, to the metre', Math.abs(metres - way.length) <= 0.5 && way.count >= 2, `said ${metres}, the way is ${way.length.toFixed(1)} m`);
  check('[S4.6a] and names no room on the way that the player has not seen', !/passage|turret/.test(line.text), `"${line.text}"`);
  check('[S5.5] the way is drawn on the map for a while, from the player to what they are to do', sim.mind.shownFor > 30 && Math.hypot(way.points[0] - sim.s.px, way.points[1] - sim.s.pz) < 0.01 && Math.hypot(way.points[2 * way.count - 2] - goal.stand.x, way.points[2 * way.count - 1] - goal.stand.z) < 0.01);
  sim.run(ORION.SHOW_SECONDS + 3);
  check('[S5.4b] and it turns and raises a slab along it', sim.modes.includes('showing') && sim.mind.mode === 'idle');
  sim.run(ORION.SHOWN_SECONDS);
  check('[S5.5] the drawn way fades by itself', sim.mind.shownFor === 0);

  const far = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
  far.aim(GOALS.helmSeat());
  far.run(1);
  far.ask('way');
  far.run(0.2);
  check('[S3.3] a room the player has seen, and must walk through, is named', far.said[far.said.length - 1].key === 'orion.way.far' && /through the passage/.test(far.said[far.said.length - 1].text), `"${far.said[far.said.length - 1].text}"`);

  // With the minimap switched off there is no map to send the player to: through a room they know, and by rooms they do not.
  {
    const told = [];
    for (const [goal, known] of [[GOALS.helmSeat(), undefined], [GOALS.turretDoor(), { reached: (beat) => reached('doorA', beat), seen: new Set(['watch', 'watchPass', 'commons', 'electrical']) }]]) {
      for (const map of [false, true]) {
        const asked = new Sim({ at: [-12, 30, 0], player: [-12, 27], known });
        asked.aim(goal);
        asked.s.map = map;
        asked.run(1);
        asked.ask('way');
        asked.run(0.2);
        const line = asked.said[asked.said.length - 1];
        told.push({ map, key: line.key, text: line.text, way: asked.mind.shown.length, turned: asked.modes.includes('showing') });
      }
    }
    const off = told.filter((l) => !l.map);
    const on = told.filter((l) => l.map);
    check(
      '[S5.2a] asked the way with the minimap switched off, it says how far and which way and speaks of no map',
      off.length === 2 && off.every((l) => !/\bmap\b/i.test(l.text) && Math.abs(Number(/\d+/.exec(l.text)?.[0]) - l.way) <= 0.5 && /to port|to starboard|toward the bow|aft/.test(l.text) && wordCount(l.text) <= 12 && l.turned) && /through the passage/.test(off[0].text) && new Set(off.map((l) => l.key)).size === 2,
      off.map((l) => `"${l.text}"`).join(' '),
    );
    check('[S5.2a] with the minimap showing it says the way is on it', on.length === 2 && on.every((l) => /\bmap\b/.test(l.text)) && on.map((l) => l.key).join() === 'orion.way.far,orion.way.room', on.map((l) => `"${l.text}"`).join(' '));
  }

  // Asked the way of a frame that is keeping the player company, and asked again while it is still pointing.
  {
    const along = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
    along.aim(GOALS.helmSeat());
    along.run(1);
    along.ask('with');
    // Once its word on coming along has had its time: until then an answer waits, and asked again it would be one answer.
    along.run(10, () => {}, () => along.said.length === 1 && along.time > along.upUntil);
    along.ask('way');
    along.run(0.6);
    const pointing = along.mind.mode;
    along.mind.hail(along.s);
    const card = along.mind.options().join();
    along.mind.ask('way', along.s);
    along.run(ORION.SHOW_SECONDS + 3);
    along.send(...centre('cargo'));
    along.run(90, (dt) => along.walking(dt), () => along.walkLeg >= along.walkPath.count);
    const came = along.run(30, () => {}, () => along.parkedFor > 0.5 && along.toPlayer <= ORION.FOLLOW_FAR + 0.5);
    check('[S5.2c] asked the way while it walks with the player, it is still with them as it points: its card still offers "Stay here"', pointing === 'showing' && card === 'way,lead,stay', `${pointing}, its card ${card}`);
    check('[S3.2] and asked the way again it still follows: the player walks off to the hold and it comes', came && along.mind.mode === 'following' && along.said.filter((l) => /^orion\.way\./.test(l.key)).length === 2, `${along.modes.join(' ')}; ${along.toPlayer.toFixed(1)} m from the player`);

    // Stepping out of the way of a player it follows, it is with them still.
    const aside = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
    aside.aim(GOALS.helmSeat());
    aside.run(1);
    aside.ask('with');
    aside.send(-12, 20);
    aside.run(10, (dt) => aside.walking(dt));
    aside.run(10, () => {}, () => aside.parkedFor > 0.5);
    const from = aside.modes.length;
    aside.send(aside.gait.pose.x, aside.gait.pose.z);
    const stepped = aside.run(6, (dt) => aside.walking(dt), () => aside.mind.mode === 'moving');
    aside.mind.hail(aside.s);
    const stepping = aside.mind.options().join();
    aside.mind.ask('way', aside.s);
    aside.run(ORION.SHOW_SECONDS + 3);
    check('[S5.2c] stepping out of their way it is with them still: its card offers "Stay here", and asked the way then it goes on following', stepped && stepping === 'way,lead,stay' && aside.mind.mode === 'following', `${stepping}; ${aside.modes.slice(from - 1).join(' ')}`);

    const guide = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
    const seat = GOALS.helmSeat();
    guide.aim(seat);
    guide.run(1);
    guide.ask('lead');
    guide.send(seat.stand.x, seat.stand.z);
    const front = () => guide.nav.distance(guide.gait.pose.x, guide.gait.pose.z, seat.stand.x, seat.stand.z) <= guide.nav.distance(guide.s.px, guide.s.pz, seat.stand.x, seat.stand.z) + 1.5;
    guide.run(4, (dt) => follows(guide, dt, front()));
    guide.ask('way');
    guide.run(0.6);
    guide.mind.hail(guide.s);
    const leading = guide.mind.options().join();
    guide.mind.ask('way', guide.s);
    // They stand while it points, and come on after it when it goes on.
    guide.run(ORION.SHOW_SECONDS + 1, () => {}, () => guide.mind.mode === 'leading');
    const since = guide.modes.length;
    const shown = guide.run(150, (dt) => follows(guide, dt, front()), () => guide.mind.mode === 'idle' && guide.modes.slice(since).includes('showing'));
    check('[S3.1] asked the way twice of a frame that is leading, it goes on leading: its card still offers its company or to stay, and it brings them to the thing', leading === 'way,with,stay' && shown && Math.hypot(guide.gait.pose.x - seat.stand.x, guide.gait.pose.z - seat.stand.z) <= ORION.STOP_FAR + 0.2, `its card ${leading}; ${guide.modes.join(' ')}`);
  }

  const locked = new Sim({ open: [], at: [-12, 30, 0], player: [-12, 27] });
  locked.aim(GOALS.helmSeat());
  locked.run(1);
  locked.ask('way');
  locked.run(0.2);
  check('[S3.10a] it gives no directions through a locked door', locked.said[locked.said.length - 1].key === 'orion.way.shut' && locked.mind.shownFor === 0 && locked.mind.shown.count === 0, `"${locked.said[locked.said.length - 1].text}"`);

  // From wherever a player can stand: between the mess tables and hard against a wall, where the frame itself has no room.
  const furnished = ship(LOCKED, [], TABLES);
  const to = GOALS.turretDoor().stand;
  const told = navPath();
  const none = [];
  let places = 0;
  let cramped = 0;
  for (const id of ZONE_IDS) {
    const r = ZONES[id];
    for (let x = r.x0 + 0.35; x < r.x1; x += 0.45) {
      for (let z = r.z0 + 0.35; z < r.z1; z += 0.45) {
        if (furnished.gapAt(x, z) < 0.35) continue;
        places++;
        if (furnished.gapAt(x, z) < ORION.CLEAR_TIGHT) cramped++;
        const found = furnished.route(x, z, to.x, to.z, told);
        const p = told.points;
        if (!found || told.shut >= 0) none.push(`${id} (${x.toFixed(1)}, ${z.toFixed(1)}): no way`);
        else if (Math.hypot(p[0] - x, p[1] - z) > 1e-3 || !furnished.clearLine(p[0], p[1], p[2], p[3], ORION.START_WALK)) none.push(`${id} (${x.toFixed(1)}, ${z.toFixed(1)}): the way does not start with a straight walk from there`);
      }
    }
  }
  check(`[S5.2a] from anywhere a player can stand there is a way to tell, and it starts where they are: ${places} places, ${cramped} of them with no room for the frame`, places > 2000 && cramped > 200 && none.length === 0, none.slice(0, 4).join(' | '));
  const aisle = new Sim({ at: [-11, 19.4, Math.PI / 2], player: [-6.6, 19.45], furniture: TABLES });
  aisle.aim(GOALS.turretDoor());
  aisle.run(1);
  aisle.ask('way');
  aisle.run(0.2);
  const answer = aisle.said[aisle.said.length - 1];
  check(
    '[S5.2a] asked the way by a player deep between two mess tables, it tells it: nothing is called locked',
    aisle.nav.gapAt(-6.6, 19.45) < ORION.CLEAR_TIGHT && /^orion\.way\.(far|room|near)$/.test(answer?.key) && aisle.mind.shown.count >= 2,
    `"${answer?.text}"`,
  );
  // With no way to be found at all, it says so, and does not look again on every frame.
  const pent = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
  let looked = 0;
  pent.nav.route = (sx, sz, gx, gz, out) => {
    looked++;
    out.count = 0;
    out.shut = -1;
    return false;
  };
  pent.aim(GOALS.turretDoor());
  pent.run(1);
  pent.ask('way');
  pent.run(0.2);
  check('[S5.2a] with no way it can find, it says that, and not that anything is locked', pent.said[pent.said.length - 1]?.key === 'orion.way.lost', `"${pent.said[pent.said.length - 1]?.text}"`);
  pent.run(6);
  pent.ask('with');
  pent.s.pz = 18;
  looked = 0;
  pent.run(6);
  check('[S7.8] following with no way to be found, it looks for one now and then, not on every frame', looked >= 2 && looked <= 6 / ORION.REPLAN + 2, `${looked} times in 6 s`);

  // Asked to lead there all the same, with the player walking after it.
  const barred = led('commons', GOALS.helmSeat(), trails, 70, []);
  const stoppedAt = barred.mind.shutDoor >= 0 ? PORTALS[barred.mind.shutDoor].id : 'no door';
  const beside = Math.abs(barred.gait.pose.x - portal('bridge').centre);
  check('[S3.10a] and asked to lead there, goes as far as the door and no further', stoppedAt === 'bridge' && zoneAt(barred.gait.pose.x, barred.gait.pose.z) === 'foreCorridor' && barred.parkedFor > 15 && clean(barred), `stopped at ${stoppedAt}, in ${zoneAt(barred.gait.pose.x, barred.gait.pose.z)}; ${cleanly(barred)}`);
  check('[A7] where it waits beside it, clear of the opening, and says so once', keys(barred).filter((k) => k === 'orion.door.wait').length === 1 && barred.mind.lamp === 'wait' && beside >= portal('bridge').width / 2 + 0.3 && barred.nav.parkable(barred.gait.pose.x, barred.gait.pose.z), `${beside.toFixed(1)} m off the door's centre line`);
  barred.unlock('bridge');
  const through = barred.run(60, (dt) => trails(barred, dt), () => barred.mind.mode === 'idle' && barred.modes.includes('showing'));
  check('[S3.9b] and when the door is opened, it goes on through and finishes the lead', through && zoneAt(barred.gait.pose.x, barred.gait.pose.z) === 'bridge' && clean(barred), cleanly(barred));
}

// Its words and the slab it raises go together: asked the way, or come to the thing it leads to, while its last line is still up.
if (mine()) {
  /** Whether a slab is swung out as it points with one. */
  const pointing = (sim) => sim.gait.mode === 'stand' && sim.gait.pose.pitch.some((swing, i) => !sim.gait.pose.planted[i] && Math.abs(swing) > ORION.SHOW_PITCH / 2);
  const apartFrom = [];
  let shown = 0;
  const watch = (name, sim, seconds, each, words) => {
    let up = -1;
    sim.run(seconds, each, () => {
      if (up < 0 && pointing(sim)) up = sim.time;
      return up >= 0 && sim.time > up + 8;
    });
    const line = sim.said.find((l) => words(l.key));
    shown++;
    if (up < 0 || !line || up < line.at || up > line.at + line.seconds) apartFrom.push(`${name}: slab ${up < 0 ? 'never up' : `up at ${up.toFixed(1)} s`}, words ${line ? `from ${line.at.toFixed(1)} to ${(line.at + line.seconds).toFixed(1)} s` : 'never said'}`);
  };
  for (const map of [true, false]) {
    for (const after of [0.1, 0.5, 1, 2, 7]) {
      const sim = new Sim({ at: [-12, 30, 0], player: [-12, 27.5] });
      sim.aim(GOALS.turretDoor());
      sim.s.map = map;
      sim.run(1);
      sim.press();
      sim.run(after);
      sim.mind.ask('way', sim.s);
      watch(`asked the way ${after} s after E, the map ${map ? 'up' : 'away'}`, sim, 20, () => {}, (k) => /^orion\.way\./.test(k));
    }
  }
  const box = GOALS.turretBox();
  for (const off of [2.5, 4]) {
    const sim = new Sim({ at: [box.stand.x + 0.6, box.stand.z + off, 0], player: [box.stand.x + 0.6, box.stand.z + off + 2] });
    sim.aim(box);
    sim.run(1);
    sim.ask('lead');
    watch(`led ${off} m to the lock's box`, sim, 30, () => {}, (k) => ORION_LINES.box.includes(k));
  }
  // The story is speaking as it gets there, and for some time after: it shows them the thing no later for that, and leaves the talking to the story.
  const spoken = new Sim({ at: [box.stand.x + 0.6, box.stand.z + 6, 0], player: [box.stand.x + 0.6, box.stand.z + 8] });
  spoken.aim(box);
  spoken.run(1);
  spoken.ask('lead');
  spoken.send(box.stand.x, box.stand.z);
  spoken.run(30, (dt) => follows(spoken, dt, true), () => spoken.mind.mode === 'showing');
  const there = spoken.time;
  spoken.s.speaking = spoken.s.hushed = true;
  const shownAt = spoken.run(6, () => {}, () => pointing(spoken)) ? spoken.time - there : Infinity;
  spoken.s.speaking = spoken.s.hushed = false;
  spoken.run(8);
  check('[S5.4b] come to the thing while the story is speaking, it shows it to them all the same, at once, and does not talk over it or after it', shownAt < 2.5 && !keys(spoken).some((k) => ORION_LINES.box.includes(k)), `slab up ${shownAt.toFixed(1)} s after it got there; it said ${keys(spoken).join(', ')}`);
  check(`[A6] what it says of the way or the thing, and the slab it raises at it, come together: ${shown} times, its last line still up in most`, apartFrom.length === 0, apartFrom.length ? `${apartFrom.length} apart: ${apartFrom.slice(0, 3).join(' | ')}` : 'in every one the slab went up while it was speaking');
}

// Leading the player to what they are to do, through the real doorways.
if (mine()) for (const [name, make, from] of [['the Flight Bay\'s door', GOALS.turretDoor, 'electrical'], ['the lock box beside it', GOALS.turretBox, 'commons'], ['the flight seat', GOALS.turretSeat, 'commons'], ['the bridge door', GOALS.bridgeDoor, 'cargo'], ['the pilot\'s seat', GOALS.helmSeat, 'driveCore']]) {
  const goal = make();
  const sim = led(from, goal, follows);
  const p = sim.gait.pose;
  const off = Math.hypot(p.x - goal.stand.x, p.z - goal.stand.z);
  // How far it stands from the line between the player's place and the thing.
  const lx = goal.thing.x - goal.stand.x;
  const lz = goal.thing.z - goal.stand.z;
  const along = Math.min(1, Math.max(0, ((p.x - goal.stand.x) * lx + (p.z - goal.stand.z) * lz) / (lx * lx + lz * lz)));
  const aside = Math.hypot(p.x - goal.stand.x - lx * along, p.z - goal.stand.z - lz * along);
  const faces = Math.abs(half(Math.atan2(-(goal.thing.x - p.x), -(goal.thing.z - p.z)) - p.yaw));
  const last = sim.said[sim.said.length - 1];
  check(`[S3.1] it leads the player from ${t(PLACE_NAMES[from])} to ${name} and stops there`, sim.arrived && off <= ORION.STOP_FAR + 0.2, `${off.toFixed(1)} m from where the player stands for it`);
  check('[A5a] walking ahead of them, for nine-tenths of the way or more (they may pass it at a corner), and never waiting for them', sim.frames > 0 && sim.ahead >= 0.9 * sim.frames && sim.waited === 0, `ahead for ${((100 * sim.ahead) / Math.max(1, sim.frames)).toFixed(0)}% of the walk`);
  check('[A5a] and not keeping them long: there in under twice the time they would walk it alone, and a few seconds to set off', sim.took <= 2 * sim.solo + 4, `${sim.took.toFixed(1)} s; alone, ${sim.solo.toFixed(1)} s`);
  check('[S5.4a] beside the place, not on it, and not between the player and the thing', off >= ORION.STOP_NEAR - 0.2 && aside >= ORION.STOP_OFF - 0.2 && sim.nav.parkable(p.x, p.z), `${off.toFixed(1)} m off, ${aside.toFixed(1)} m from the line to it`);
  check('[S5.4b] turned to the thing, a slab raised at it, with a line for it', faces < 0.15 && Object.values(ARRIVAL_LINES).flat().includes(last.key) && last.mode === 'showing', `off by ${deg(faces)}, "${last.text}"`);
  check('[S2.6] without a pad sliding, a joint over-reaching, a wall touched or a shut door crossed', clean(sim), cleanly(sim));
}

// A player who stops following is waited for; one who goes on ahead is not.
if (mine()) {
  const goal = GOALS.helmSeat();
  let stopAt = Infinity;
  let said = 0;
  let saw = null;
  const sim = led('driveCore', goal, (sim, dt, front) => {
    // They follow for eight seconds, stand still until it has stopped for them and twenty seconds more, and then come on.
    if (sim.time < 9 || sim.time > stopAt + 20) return follows(sim, dt, front);
    if (stopAt === Infinity && sim.mind.waiting && sim.parkedFor > 1 && sim.said.length > said) {
      stopAt = sim.time;
      saw = { faces: sim.facesPlayer, gap: sim.toPlayer, parked: sim.nav.parkable(sim.gait.pose.x, sim.gait.pose.z), lines: sim.said.slice(said).map((l) => l.key), lamp: sim.mind.lamp };
    }
    if (sim.time < 9.05) said = sim.said.length;
    if (stopAt < Infinity) saw.nagged = sim.said.length - said - 1;
    if (sim.time > stopAt + 10) saw.lamp = sim.mind.lamp;
  });
  check('[A5b] leading, it notices a player who has stopped, stops itself and turns to look', saw !== null && saw.faces < 0.3 && saw.gap < ORION.LEASH_FAR + 6, saw ? `${saw.gap.toFixed(1)} m ahead, off by ${deg(saw.faces)}` : 'it never stopped');
  check('[A5b] somewhere it may stand, with one line, and then its lamps saying it is waiting', saw !== null && saw.parked && saw.lines.length === 1 && ORION_LINES.leadWait.includes(saw.lines[0]) && saw.lamp === 'wait', saw ? `lamps: ${saw.lamp}` : '');
  check('[S4.2] and does not nag while it waits', saw !== null && saw.nagged === 0);
  check('[A5b] when the player comes on, so does it, to the end', sim.arrived && clean(sim), cleanly(sim));

  const gone = new Sim({ at: [...centre('driveCore'), 0], player: [centre('driveCore')[0], centre('driveCore')[1] + 3] });
  gone.aim(goal);
  gone.run(1);
  gone.ask('lead');
  gone.run(ORION.LEAD_PATIENCE + 60);
  check('[S3.6] a player who never comes is not waited for for ever: it stands down where it may stand', gone.mind.mode === 'idle' && gone.nav.parkable(gone.gait.pose.x, gone.gait.pose.z));

  // Asked to lead from the middle of every room and passage, to each thing, by a player who stands by it there, no nearer the thing than it is, and then does not come.
  {
    const wrong = [];
    let leads = 0;
    let waits = 0;
    let farthest = 0;
    const rooms = new Set();
    // Places by it, some along a passage and some across a room: the first two of them that will do.
    const AROUND = [[1.5, 2], [-1.5, -2], [2, 1.5], [-2, -1.5], [0, 3], [0, -3], [3, 0], [-3, 0], [0, 2], [0, -2], [2, 0], [-2, 0], [1.4, 0.6], [-1.4, -0.6], [1.4, -0.6], [-1.4, 0.6]];
    for (const [name, make] of Object.entries(GOALS)) {
      const goal = make();
      for (const from of ZONE_IDS) {
        const [x, z] = centre(from);
        const sims = [];
        for (const [dx, dz] of AROUND) {
          const sim = new Sim({ at: [x, z, 0], player: [x + dx, z + dz] });
          if (sim.nav.gapAt(x + dx, z + dz) < 0.45 || zoneAt(x + dx, z + dz) !== from || sim.nav.distance(x + dx, z + dz, goal.stand.x, goal.stand.z) < sim.nav.distance(x, z, goal.stand.x, goal.stand.z)) continue;
          sims.push([dx, dz, sim]);
          if (sims.length === 2) break;
        }
        for (const [dx, dz, sim] of sims) {
          rooms.add(from);
          sim.aim(goal);
          sim.run(1);
          sim.ask('lead');
          leads++;
          // Where it stops for them, for more than a moment: ten seconds of it. (A short way may bring it to the thing first.)
          let stopped = 0;
          let where = null;
          sim.run(45, () => {}, () => {
            const p = sim.gait.pose;
            if (!sim.mind.waiting || sim.parkedFor <= 1) return sim.mind.mode === 'idle';
            stopped += DT;
            if (!sim.nav.parkable(p.x, p.z)) where ??= `(${p.x.toFixed(2)}, ${p.z.toFixed(2)}) in ${zoneAt(p.x, p.z)}`;
            return stopped >= 10;
          });
          const said = sim.said.filter((l) => ORION_LINES.leadWait.includes(l.key)).length;
          const why = [];
          if (sim.modes.includes('showing')) {
            // It is at the thing: then they are no farther behind than it lets them fall.
            if (sim.toPlayer > ORION.LEASH_FAR || said > 0) why.push(`went on to the thing, ${sim.toPlayer.toFixed(1)} m from them, with ${said} lines about waiting`);
          } else {
            waits++;
            farthest = Math.max(farthest, sim.toPlayer);
            if (stopped < 10) why.push(`it stopped for them for ${stopped.toFixed(0)} s in 45`);
            if (where) why.push(`waited at ${where}, where it may not stand`);
            if (said !== 1) why.push(`said ${said} lines about waiting`);
          }
          if (!clean(sim)) why.push(cleanly(sim));
          if (why.length) wrong.push(`${from} to ${name}, the player at (${dx}, ${dz}) from it: ${why.join('; ')}`);
        }
      }
    }
    check(
      `[A5b] wherever it is asked to lead from, where it stops for a player who does not come is somewhere it may stand, never a doorway's mouth, and it says so once: ${leads} leads from ${rooms.size} rooms and passages to ${Object.keys(GOALS).length} things`,
      rooms.size === ZONE_IDS.length && leads >= 100 && waits >= 0.9 * leads && wrong.length === 0,
      wrong.length ? `${wrong.length} wrong: ${wrong.slice(0, 4).join(' | ')}` : `it stopped for them in ${waits}, and the farthest it stopped from them was ${farthest.toFixed(1)} m`,
    );
  }

  // The player sets off for the goal at once and does not look back.
  const keen = led('driveCore', goal, (sim, dt) => sim.walking(dt));
  check('[A5b] a player who goes on ahead of it is not waited for: it comes on to the end and shows them the thing', keen.arrived && keen.waited === 0 && keen.said.every((l) => !ORION_LINES.leadWait.includes(l.key)) && clean(keen), `${keen.took.toFixed(0)} s; ${cleanly(keen)}`);
}

// Asked to lead by a player who stands before the very doorway the way goes through, with no room to pass them.
if (mine()) {
  const [x, z] = centre('foreSpine');
  const door = portalApproach(portal('commonsFore'), -1, 1);
  const goal = GOALS.turretDoor();
  // Well into a session, as a lead is asked for in the game: longer after it began than it waits for anyone.
  const held = new Sim({ at: [x, z, 0], player: [door.x, door.z] });
  held.aim(goal);
  held.run(ORION.LEAD_PATIENCE + 10);
  held.ask('lead');
  held.run(12);
  const at = { gap: held.toPlayer, still: held.gait.still, mode: held.mind.mode, lamp: held.mind.lamp, said: keys(held).filter((k) => k.startsWith('orion.lead.') && !ORION_LINES.leadGo.includes(k)).join() };
  // They step to one side of the passage, and come along once it is by.
  held.s.px += 1.4;
  held.send(goal.stand.x, goal.stand.z);
  const shown = held.run(120, (dt) => follows(held, dt, held.nav.distance(held.gait.pose.x, held.gait.pose.z, goal.stand.x, goal.stand.z) <= held.nav.distance(held.s.px, held.s.pz, goal.stand.x, goal.stand.z) + 1.5), () => held.modes.includes('showing'));
  check(
    '[A5b] where its only way is through the place the player stands, it stops short of them, tells them so, once, its lamps saying it waits, and leads on when they step aside',
    at.still && at.mode === 'leading' && at.lamp === 'wait' && at.gap >= GIRTH + PLAYER.PLAYER_RADIUS && ORION_LINES.leadBarred.includes(at.said) && shown && keys(held).filter((k) => ORION_LINES.leadBarred.includes(k)).length === 1 && clean(held),
    `${at.gap.toFixed(2)} m from them, ${at.mode}, lamp ${at.lamp}, having said ${at.said || 'nothing'}; then ${shown ? 'it brought them to the thing' : `${held.mind.mode}, not at the thing`}`,
  );
  // Something else is on the screen as it stops short of them; they have walked on by the time it has gone.
  const gone = new Sim({ at: [x, z, 0], player: [door.x, door.z] });
  gone.aim(goal);
  gone.run(1);
  gone.ask('lead');
  gone.run(20, () => {}, () => gone.mind.penned);
  gone.s.hushed = true;
  gone.run(ORION.PENNED_SECONDS + 1);
  gone.send(goal.stand.x, goal.stand.z);
  gone.run(1.2, (dt) => gone.walking(dt));
  gone.s.hushed = false;
  gone.run(6, (dt) => gone.walking(dt));
  const late = keys(gone).filter((k) => ORION_LINES.leadBarred.includes(k)).length;
  // In its way, out of it and in it again, and again: to the end of what it has to say to that.
  const about = new Sim({ at: [x, z, 0], player: [door.x, door.z] });
  about.aim(goal);
  about.run(1);
  about.ask('lead');
  for (let k = 0; k < 3; k++) {
    about.run(ORION.WAIT_LINE_GAP + 6, () => {}, () => keys(about).filter((key) => ORION_LINES.leadBarred.includes(key)).length > k);
    about.s.px += 1.4;
    about.run(0.1);
    about.s.px -= 1.4;
  }
  const told = keys(about).filter((k) => ORION_LINES.leadBarred.includes(k));
  check('[A5b] it does not tell them so once they have moved, and tells one who will not in other words each time', late === 0 && told.length === 3 && told.every((k, i) => k !== told[i - 1]), `${late} times to one who had gone; to one who had not: ${told.join(', ') || 'nothing'}`);
  const left = new Sim({ at: [x, z, 0], player: [door.x, door.z] });
  left.aim(goal);
  left.run(1);
  left.ask('lead');
  left.run(ORION.LEAD_PATIENCE - 5);
  const patient = left.mind.mode;
  left.run(20);
  const down = left.mind.mode;
  const words = keys(left).filter((k) => ORION_LINES.leadBarred.includes(k)).length;
  // Asked again as they stand there, it is as patient as it was.
  left.ask('lead');
  left.run(ORION.LEAD_PATIENCE - 5);
  check('[A5b] and stands down if they never do, no sooner than it does for one who never comes, however often it is asked', patient === 'leading' && down === 'idle' && words === 1 && left.mind.mode === 'leading', `${patient} after ${(ORION.LEAD_PATIENCE - 5).toFixed(0)} s, ${down} after ${(ORION.LEAD_PATIENCE + 15).toFixed(0)} s, having told them ${words} time(s); asked again, ${left.mind.mode} ${(ORION.LEAD_PATIENCE - 5).toFixed(0)} s on`);
}

// Asked to lead, the player runs on, gets there first and is standing by the thing when it comes up: wherever they stand.
if (mine()) {
  const wrong = [];
  let places = 0;
  let nearest = Infinity;
  for (const [name, make] of Object.entries(GOALS)) {
    const goal = make();
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        const [x, z] = centre('commons');
        const sim = new Sim({ at: [x, z, 0], player: [x, z + 3] });
        const px = goal.stand.x + dx;
        const pz = goal.stand.z + dz;
        if (sim.nav.gapAt(px, pz) < 0.45 || sim.nav.roomAt(px, pz) !== sim.nav.roomAt(goal.stand.x, goal.stand.z)) continue;
        sim.aim(goal);
        sim.run(1);
        sim.ask('lead');
        sim.send(px, pz);
        if (sim.walkLeg === 0) continue;
        places++;
        // From when they stand there: how near it brings itself to them, and whether it ends by showing them the thing.
        let there = false;
        let near = Infinity;
        const shown = sim.run(90, (dt) => (there = !sim.walking(dt, PLAYER.SPRINT_SPEED)), () => {
          if (there) near = Math.min(near, sim.toPlayer);
          return sim.mind.mode === 'idle' && sim.modes.includes('showing');
        });
        nearest = Math.min(nearest, near);
        const why = [];
        if (!shown) why.push(`never shown the thing: still ${sim.mind.mode}, ${sim.toPlayer.toFixed(2)} m from them`);
        else if (!sim.said.some((l) => l.mode === 'showing' && Object.values(ARRIVAL_LINES).flat().includes(l.key))) why.push('shown it without a word');
        if (near < GIRTH + PLAYER.PLAYER_RADIUS) why.push(`walked into them: ${near.toFixed(2)} m between its middle and theirs`);
        if (!clean(sim)) why.push(cleanly(sim));
        if (why.length) wrong.push(`${name}, standing at (${dx}, ${dz}) from where one stands for it: ${why.join('; ')}`);
      }
    }
  }
  check(
    `[S5.4a] a player who runs on ahead and is standing by the thing when it comes up is not walked into, and is shown the thing all the same: ${places} standing places by ${Object.keys(GOALS).length} things`,
    places > 100 && wrong.length === 0,
    wrong.length ? `${wrong.length} wrong: ${wrong.slice(0, 5).join(' | ')}` : `the nearest it came to them was ${nearest.toFixed(2)} m, and touching is ${(GIRTH + PLAYER.PLAYER_RADIUS).toFixed(2)} m`,
  );
}

// Following.
if (mine()) {
  const sim = new Sim({ at: [-29, 24, 0], player: [-29, 21.5] });
  sim.run(1);
  sim.ask('with');
  let slowest = 0;
  for (const to of ['driveCore', 'stbdEngine', 'watch', 'turret', 'bridge', 'portEngine']) {
    sim.send(...centre(to));
    sim.run(90, (dt) => sim.walking(dt), () => sim.walkLeg >= sim.walkPath.count);
    // The player stops there: how long until it is standing by them?
    const from = sim.time;
    const joined = sim.run(30, () => {}, () => sim.parkedFor > 0.5 && sim.toPlayer <= ORION.FOLLOW_FAR + 0.5);
    slowest = Math.max(slowest, sim.time - from);
    check(`[A4] following to ${t(PLACE_NAMES[to])}: the player stops, and it comes up and stands near them, not on top of them`, joined && sim.toPlayer >= 1.2, `${sim.toPlayer.toFixed(1)} m away, ${(sim.time - from).toFixed(1)} s after they stopped`);
    sim.run(8);
  }
  check('[A4] it is never long in coming, however the way there twists', slowest <= 12, `${slowest.toFixed(1)} s at most after the player stopped`);
  check('[A4] on the move it never treads on their heels', sim.heels >= 1.2, `closest ${sim.heels.toFixed(1)} m`);
  check('[S3.5c] wherever it stops for more than a moment is somewhere it may stand: no doorway, no seat', sim.badPark === 0, `${(sim.badPark * DT).toFixed(1)} s badly parked`);
  check('[D4] round the whole ship without a pad sliding, a joint over-reaching, a wall touched or a shut door crossed', clean(sim), cleanly(sim));
  check('[S2.9a] and nothing whips or jumps on the way', sim.watch.swing < 14 && sim.watch.leap <= 0.05 && sim.watch.fastest <= ORION.SPEED_FOLLOW + 1e-6, `slabs under ${sim.watch.swing.toFixed(1)} rad/s, top speed ${sim.watch.fastest.toFixed(2)} m/s`);

  // Down a straight passage, where nothing but its own pace is in question: the Commons to the Hold.
  const straight = new Sim({ at: [-15.2, 15, 0], player: [-15.2, 17.5] });
  straight.run(1);
  straight.ask('with');
  straight.send(-15.2, 64);
  let early = 0;
  let late = 0;
  straight.run(13, (dt) => {
    straight.walking(dt);
    if (straight.time > 4 && straight.time < 6) early = Math.max(early, straight.toPlayer);
    if (straight.time > 12) late = Math.max(late, straight.toPlayer);
  });
  // Round furniture. The player hears its answer out, then walks round the end of the tables and off across the deck; its own way after them has two bends in it.
  const ANSWERED = ORION.HOLD_SECONDS + 0.6;
  const stroll = (sim, points) => {
    sim.walkPath.points.set([sim.s.px, sim.s.pz, ...points.flat()]);
    sim.walkPath.count = points.length + 1;
    sim.walkLeg = 1;
  };
  const trailed = (sim, points, speed) => {
    const gaps = [];
    let halts = 0;
    let going = false;
    stroll(sim, points);
    sim.run(60, (dt) => {
      sim.walking(dt, speed);
      going ||= sim.gait.speed > 1;
      if (going && sim.gait.mode !== 'walk') halts++;
      if (going) gaps.push(sim.toPlayer);
    }, () => sim.walkLeg >= sim.walkPath.count);
    gaps.sort((a, b) => a - b);
    const from = sim.time;
    const joined = sim.run(30, () => {}, () => sim.parkedFor > 0.5 && sim.toPlayer <= ORION.FOLLOW_FAR + 0.5);
    return { middle: gaps[gaps.length >> 1], most: gaps[gaps.length - 1], halts, joined, after: sim.time - from };
  };
  {
    const sim = new Sim({ at: [-5.2, 29.2, 0], player: [-7, 28], furniture: TABLES });
    sim.run(1);
    sim.ask('with');
    sim.run(ANSWERED);
    const o = trailed(sim, [[-10.7, 25.5], [-11, 20], [-17, 15], [-23, 14]], 3.2);
    check('[A4] following round the end of a table, it comes round after them: it stands no longer than it takes to turn round on the spot', o.halts * DT <= Math.PI / ORION.PIVOT_RATE + 0.5 && o.joined && clean(sim), `${(o.halts * DT).toFixed(1)} s stopped or turning on the spot; ${cleanly(sim)}`);
    check('[A4] and is never left behind there: a few metres off, and beside them soon after they stop', o.middle <= 6.5 && o.most <= 9 && o.after <= 6 && sim.heels >= 1.2, `${o.middle.toFixed(1)} m in the middle of the walk, ${o.most.toFixed(1)} m at most, standing by them ${o.after.toFixed(1)} s after they stop`);
  }
  {
    // Right round the tables and back up past the column: a hairpin, which it must stop and turn for.
    const sim = new Sim({ at: [-3, 28, 0], player: [-3, 26], furniture: TABLES });
    sim.run(1);
    sim.ask('with');
    sim.run(ANSWERED);
    const o = trailed(sim, [[-2.6, 16], [-8, 14.5], [-11, 19], [-10.7, 27], [-18, 30]], 3.8);
    check('[A4] round a hairpin it has to stop and turn for, at the player’s full walk, it is still in touch: a few metres off for most of it, never as far as it would count as left behind, and soon beside them', o.middle <= 6.5 && o.most < ORION.TAG_FAR && o.joined && o.after <= 8 && sim.heels >= 1.2 && clean(sim), `${o.middle.toFixed(1)} m in the middle of the walk, ${o.most.toFixed(1)} m at most, standing by them ${o.after.toFixed(1)} s after they stop; ${cleanly(sim)}`);
  }

  // The player doubles back round the status column: along one face, round the end, back down the other. Its way to them flips to the other side as it runs.
  {
    const C = STATUS_COLUMN;
    let tried = 0;
    let touched = 0;
    let nearest = Infinity;
    for (const speed of [3.8, 5.6]) {
      for (const off of [1.9, 2.2, 2.6]) {
        for (const [run, back] of [[6, 3], [6, 6], [9, 3], [9, 6]]) {
          for (const [ux, uz] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) {
            const P = (a, b) => [C.x + ux * a - uz * b, C.z + uz * a + ux * b];
            const points = [P(-run, -off), P(off, -off), P(off, off), P(-back, off)];
            const sim = new Sim({ at: [...P(-run - 2.2, -off), 0], player: points[0] });
            if (sim.nav.gapAt(...points[0]) < 0.6 || sim.nav.gapAt(...points[3]) < 0.6) continue;
            sim.run(1);
            if (!sim.ask('with')) continue;
            tried++;
            stroll(sim, points.slice(1));
            sim.run(40, (dt) => sim.walking(dt, speed), () => sim.walkLeg >= sim.walkPath.count);
            sim.run(8);
            if (!clean(sim)) touched++;
            nearest = Math.min(nearest, sim.tightest);
          }
        }
      }
    }
    check('[S2.6] a followed player doubles back round the status column, walking or running: it comes round after them and touches nothing', tried >= 80 && touched === 0, `${tried} ways round, ${touched} of them touched something; its middle never nearer anything than ${nearest.toFixed(2)} m`);
  }
  // The player keeps changing their mind about where they are going, in and out of every room.
  {
    let tried = 0;
    let touched = 0;
    let nearest = Infinity;
    for (let walk = 0; walk < 64; walk++) {
      const rand = stream(100 + walk);
      const [x, z] = centre(ZONE_IDS[walk % ZONE_IDS.length]);
      const sim = new Sim({ at: [x, z, 0], player: [x + 2.5, z], furniture: walk % 2 ? TABLES : [], seed: walk + 1 });
      sim.run(0.5);
      if (!sim.ask('with')) continue;
      tried++;
      let changeAt = 0;
      sim.run(60, (dt) => {
        if (sim.time > changeAt) {
          changeAt = sim.time + 2 + rand() * 6;
          sim.send(...centre(ZONE_IDS[Math.floor(rand() * ZONE_IDS.length)]));
        }
        sim.walking(dt);
      });
      if (!clean(sim)) touched++;
      nearest = Math.min(nearest, sim.tightest);
    }
    check('[S2.6] following a player who changes their mind every few seconds, in and out of every room: it touches nothing', tried >= 56 && touched === 0, `${tried} walks of a minute, ${touched} of them touched something; its middle never nearer anything than ${nearest.toFixed(2)} m`);
  }

  check('[A4] down a straight passage it keeps up with a walking player, a few steps behind and not dropping back', early <= 8 && late <= Math.min(early + 0.5, 6.5) && straight.heels >= 1.2 && clean(straight), `${early.toFixed(1)} m behind once it is going, ${late.toFixed(1)} m forty metres on; ${cleanly(straight)}`);
}

// Wherever the player stops: on a grid over every room and passage, doorways' mouths and corners included. (Shared out by --part.)
{
  const lost = [];
  const left = [];
  let stops = 0;
  for (const id of ZONE_IDS) {
    const r = ZONES[id];
    for (let x = r.x0 + 1; x < r.x1; x += 1.5) {
      for (let z = r.z0 + 1; z < r.z1; z += 1.5) {
        const to = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
        if (to.nav.gapAt(x, z) < 0.45 || placed++ % PARTS !== PART - 1) continue;
        to.run(1);
        to.ask('with');
        to.send(x, z);
        if (to.walkLeg === 0) continue;
        stops++;
        to.run(90, (dt) => to.walking(dt), () => to.walkLeg >= to.walkPath.count);
        // They stand there. How near it brings itself, and whether, a quarter of a minute on, it has settled.
        let own = Infinity;
        let late = 0;
        let fromX = to.gait.pose.x;
        let fromZ = to.gait.pose.z;
        const from = to.time;
        to.run(45, () => {}, () => {
          const step = Math.hypot(to.gait.pose.x - fromX, to.gait.pose.z - fromZ);
          fromX = to.gait.pose.x;
          fromZ = to.gait.pose.z;
          if (step > 1e-9) own = Math.min(own, to.toPlayer);
          if (to.time - from > 15) late += step;
          return false;
        });
        const why = [];
        if (own < ORION.PASS - 0.1) why.push(`brought itself within ${own.toFixed(2)} m of them`);
        if (late > 1) why.push(`went on walking about, ${late.toFixed(1)} m`);
        if (to.toPlayer > ORION.TAG_FAR) why.push(`left ${to.toPlayer.toFixed(1)} m behind`);
        if (!clean(to)) why.push(cleanly(to));
        if (why.length) lost.push(`${id} (${x.toFixed(1)}, ${z.toFixed(1)}): ${why.join('; ')}`);
        // They walk off again, back the way they came.
        to.send(-12, 27);
        to.run(60, (dt) => to.walking(dt), () => to.walkLeg >= to.walkPath.count);
        if (!to.run(20, () => {}, () => to.toPlayer <= ORION.FOLLOW_FAR + 0.6)) left.push(`${id} (${x.toFixed(1)}, ${z.toFixed(1)}): ${to.toPlayer.toFixed(1)} m behind`);
      }
    }
  }
  check(`[A4] wherever in the ship the player stops, it comes to rest and never brings itself nearer them than it passes anyone: ${stops} stopping places in ${ZONE_IDS.length} rooms and passages`, stops > 400 / PARTS && lost.length === 0, lost.slice(0, 6).join(' | '));
  check('[A4] and when they walk off again it comes after them, from every one of those places', left.length === 0, `${left.length} left behind: ${left.slice(0, 6).join(' | ')}`);
}

// Come to rest on a corner it was rounding, it goes after the player when they walk off. A new way is not
// looked for in the middle of a rounded corner, and it once took itself to be in the middle of that one
// for as long as it stood there: 14 walks in 300 round the end of the mess tables left it behind for good.
if (mine()) {
  const next = stream(0x5e7);
  const near = () => (next() - 0.5) * 0.8;
  const left = [];
  let resting = 0;
  let walks = 0;
  for (; walks < 120; walks++) {
    const sim = new Sim({ at: [-27.6, 14.9, 1.5], player: [-31, 14], furniture: TABLES });
    const walk = (points) => {
      let k = 0;
      sim.run(120, (dt) => {
        for (let step = 3.2 * dt; k < points.length && step > 1e-9; ) {
          const [dx, dz] = [points[k][0] - sim.s.px, points[k][1] - sim.s.pz];
          const d = Math.hypot(dx, dz);
          const share = d > step ? step / d : 1;
          sim.s.px += dx * share;
          sim.s.pz += dz * share;
          step -= d * share;
          if (share === 1) k++;
        }
      }, () => k >= points.length);
    };
    sim.run(1);
    sim.ask('with');
    sim.run(4);
    walk([[-27.7, 14], [-20, 14], [-12 + near(), 18 + near()], [-10.4 + near(), 25.6 + near()], [-9 + near(), 26.8 + near()]]);
    sim.run(10);
    const { own, leg } = sim.mind;
    if (leg < own.count && own.eased[leg] !== 0) resting++;
    walk([[-10.4, 25.6], [-12, 18], [-20, 14], [-31, 14]]);
    if (!sim.run(20, () => {}, () => sim.toPlayer <= ORION.FOLLOW_FAR + 0.6)) left.push(`${sim.toPlayer.toFixed(1)} m`);
  }
  check(`[A4] come to rest on a corner it was rounding (${resting} times in ${walks} walks), it goes after a player who walks off`, resting > 5 && left.length === 0, `left behind ${left.length} times: ${left.slice(0, 5).join(', ')}`);
}

// A door that is shut.
if (mine()) {
  const sim = new Sim({ open: [], at: [-12, 30, 0], player: [-12, 27] });
  sim.run(1);
  sim.ask('with');
  // The player is beyond a locked door (as only a test can put them).
  [sim.s.px, sim.s.pz] = centre('turret');
  const waited = sim.run(60, () => {}, () => sim.mind.shutDoor >= 0 && sim.gait.still);
  const p = sim.gait.pose;
  const door = waited ? PORTALS[sim.mind.shutDoor] : null;
  check('[A7] a locked door between it and the player: it walks to the door and waits beside it', waited && LOCKED.includes(door.id) && zoneAt(p.x, p.z) !== 'turret' && Math.abs(p.x - door.centre) >= door.width / 2 + 0.3, door ? `beside ${door.id}, ${Math.abs(p.x - door.centre).toFixed(1)} m off its centre line` : '');
  check('[A7] without trying it', sim.crossed.length === 0 && sim.tightest >= HALF_WIDTH, `${cleanly(sim)}; half as wide as it is, ${HALF_WIDTH.toFixed(3)} m`);
  sim.run(40);
  check('[A7] it says so once and its lamps show it', keys(sim).filter((k) => k === 'orion.door.wait').length === 1 && sim.mind.lamp === 'wait' && sim.nav.parkable(p.x, p.z));
  sim.unlock(door.id);
  const through2 = sim.run(40, () => {}, () => zoneAt(sim.gait.pose.x, sim.gait.pose.z) === 'turret' && sim.gait.still);
  check('[S3.9b] the door opens and it comes through to the player', through2 && sim.toPlayer <= ORION.FOLLOW_FAR + 1 && sim.mind.shutDoor < 0 && clean(sim), cleanly(sim));
}

// Out of the player's way.
if (mine()) {
  // Two seconds' warning is what a machine that turns before it walks can use: a player at a walk,
  // from that far off, from eight ways round and from dead ahead and dead behind, whichever pair
  // of slabs it last stood on, at a good frame rate and at poor ones.
  const warning = 2 * 3.8;
  const spots = [['commons', -8, 28], ['cargo', -15.2, 60], ['electrical', -29, 22], ['bridge', -15.2, -5], ['driveCore', -15.2, 74]];
  for (const fps of [60, 30, 10]) {
    let tried = 0;
    let stepped = 0;
    let least = Infinity;
    for (const [room, x, z] of spots) {
      for (let from = 0; from < 32; from++) {
        const sim = new Sim({ at: [x, z, 0], player: [x, z + 3], twisted: from >= 16 });
        const angle = ((from >> 1) * Math.PI) / 4 + (from & 1) * 0.2;
        if (!sim.nav.clearLine(x, z, x + Math.sin(angle) * warning, z + Math.cos(angle) * warning, 0.4) || !sim.nav.clearLine(x, z, x - Math.sin(angle) * 2, z - Math.cos(angle) * 2, 0.4)) continue;
        tried++;
        sim.s.px = x + Math.sin(angle) * warning;
        sim.s.pz = z + Math.cos(angle) * warning;
        sim.run(1.5, undefined, undefined, 1 / fps);
        // Straight at it and on through.
        let passing = Infinity;
        sim.run((warning + 2) / 3.8, (dt) => {
          sim.s.px -= Math.sin(angle) * 3.8 * dt;
          sim.s.pz -= Math.cos(angle) * 3.8 * dt;
          passing = Math.min(passing, sim.toPlayer);
        }, undefined, 1 / fps);
        if (passing >= 0.75) stepped++;
        least = Math.min(least, passing);
        sim.run(6, undefined, undefined, 1 / fps);
        if (!clean(sim) || !sim.nav.parkable(sim.gait.pose.x, sim.gait.pose.z)) check(`[S3.5c] stepping aside in ${room} at ${fps} frames a second is clean, and ends somewhere it may stand`, false, cleanly(sim));
      }
    }
    check(`[S3.5c] a player walking straight at it finds it has stepped out of their way, at ${fps} frames a second: ${tried} approaches in ${spots.length} rooms`, tried >= 48 && stepped === tried, `${stepped} of ${tried}; the nearest they came to it was ${least.toFixed(2)} m`);
  }

  // In its way, standing still: it goes round, or waits, and never walks through them.
  const sim = new Sim({ at: [-15.2, 40, 0], player: [-15.2, 44] });
  sim.aim(GOALS.helmSeat());
  sim.s.gx = -15.2;
  sim.s.gz = 50;
  sim.s.ax = -15.2;
  sim.s.az = 52;
  sim.run(1);
  sim.s.px = -15.2;
  sim.s.pz = 42.5;
  sim.ask('lead');
  sim.s.px = -15.2;
  sim.s.pz = 45;
  sim.run(25);
  check('[S3.5c] a player standing in its way down a passage is gone round, not walked through', sim.nearest >= 0.8 && sim.gait.pose.z > 46 && clean(sim), `passed ${sim.nearest.toFixed(2)} m from them; ${cleanly(sim)}`);
}

if (mine()) {
  // Stood between a standing player and a locked door, it is the one in the way: it gets out from
  // between them, not into them, and goes round them only where its way out would pass them.
  const plain = navPath();
  const wrong = [];
  let places = 0;
  let least = Infinity;
  let slowest = 0;
  for (const id of LOCKED) {
    const p = portal(id);
    const side = p.box.side === 'high' ? 1 : -1;
    const from = portalApproach(p, side, 0.8);
    for (const back of [0.85, 1, 1.3, 1.8]) {
      for (const off of [-0.6, -0.3, 0, 0.3, 0.6]) {
        const behind = portalApproach(p, side, 0.8 + back);
        const px = behind.x + (p.axis === 'z' ? off : 0);
        const pz = behind.z + (p.axis === 'z' ? 0 : off);
        const sim = new Sim({ at: [from.x, from.z, 0], player: [px, pz] });
        let walked = 0;
        let lx = from.x;
        let lz = from.z;
        const out = sim.run(30, () => {}, () => {
          const q = sim.gait.pose;
          walked += Math.hypot(q.x - lx, q.z - lz);
          lx = q.x;
          lz = q.z;
          return sim.gait.still && Math.hypot(q.x - from.x, q.z - from.z) > 0.8 && sim.nav.parkable(q.x, q.z);
        });
        places++;
        least = Math.min(least, sim.nearest);
        slowest = Math.max(slowest, sim.time);
        const name = `${id}, the player ${back} m behind it and ${off} m to one side`;
        if (!out) wrong.push(`${name}: still in the doorway after ${sim.time.toFixed(0)} s`);
        else if (sim.nearest < GIRTH + PLAYER.PLAYER_RADIUS) wrong.push(`${name}: walked into them, ${sim.nearest.toFixed(2)} m between its middle and theirs`);
        else if (!clean(sim)) wrong.push(`${name}: ${cleanly(sim)}`);
        else if (sim.nav.route(from.x, from.z, sim.gait.pose.x, sim.gait.pose.z, plain)) {
          // The plain way to where it went: if that keeps `PASS` off them, they were not in it.
          let clear = Infinity;
          const w = plain.points;
          for (let k = 1; k < plain.count; k++) {
            const ex = w[2 * k] - w[2 * k - 2];
            const ez = w[2 * k + 1] - w[2 * k - 1];
            const on = Math.max(0, Math.min(1, ((px - w[2 * k - 2]) * ex + (pz - w[2 * k - 1]) * ez) / Math.max(ex * ex + ez * ez, 1e-9)));
            clear = Math.min(clear, Math.hypot(w[2 * k - 2] + ex * on - px, w[2 * k - 1] + ez * on - pz));
          }
          if (clear >= ORION.PASS && walked > plain.length + 0.3) wrong.push(`${name}: walked ${walked.toFixed(1)} m round them to a place ${plain.length.toFixed(1)} m off by a way that passes ${clear.toFixed(2)} m from them`);
        }
      }
    }
  }
  check(`[S3.5c] stood between a standing player and a locked door it gets out from between them, not into them, and not round them where its way out is clear of them: ${places} standing places at ${LOCKED.length} doors`, places >= 60 && wrong.length === 0, wrong.length ? `${wrong.length} wrong, as ${wrong.slice(0, 3).join('; ')}` : `the nearest it came to them was ${least.toFixed(2)} m, and touching is ${(GIRTH + PLAYER.PLAYER_RADIUS).toFixed(2)} m; the slowest was out in ${slowest.toFixed(1)} s`);
}

// A player who looks lost.
if (mine()) {
  const sim = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
  sim.aim(GOALS.helmSeat());
  const lostLines = () => sim.said.filter((l) => ORION_LINES.lost.includes(l.key));
  // Up and down the hold, getting no nearer the bridge.
  let leg = 0;
  const pace = (dt) => {
    if (!sim.walking(dt)) sim.send(-15.2 + (leg++ % 2 ? 5 : -5), 60);
  };
  sim.send(-15.2, 60);
  sim.run(25, pace);
  check('[S3.7a] a short wander is not taken for being lost', lostLines().length === 0);
  sim.run(ORION.LOST_WALK / 3.8 + 60, pace, () => lostLines().length > 0);
  const offer = lostLines()[0];
  check('[S3.7a] a long walk that gets the player no nearer brings it over with an offer', offer !== undefined && sim.toPlayer < ORION.MEET + 4, offer ? `"${offer.text}" after ${offer.at.toFixed(0)} s, from ${sim.toPlayer.toFixed(1)} m` : '');
  check('[S3.7b] the offer is one line: it does not start leading, and the player is not stopped', sim.mind.mode !== 'leading' && !sim.mind.attending);
  sim.run(ORION.LOST_COOLDOWN - 20, pace);
  check('[S4.2] and it is not made again while the player wanders on', lostLines().length === 1);

  const idle = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
  idle.send(-15.2, 60);
  let n = 0;
  idle.run(ORION.LOST_WALK / 3.8 + 90, (dt) => {
    if (!idle.walking(dt)) idle.send(-15.2 + (n++ % 2 ? 5 : -5), 60);
  });
  check('[S3.7a] with nothing for the player to do, nobody is lost', idle.said.every((l) => !ORION_LINES.lost.includes(l.key)));

  // A walk made in its company is no wandering. The player has stood by the thing, walks a long way
  // off, and is led back to it: with the walk out, more than it takes to look lost, and no nearer than they began.
  {
    const goal = GOALS.turretDoor();
    const back = new Sim({ at: [goal.stand.x + 3, goal.stand.z + 2, 0], player: [goal.stand.x, goal.stand.z] });
    back.aim(goal);
    back.run(3);
    let walked = 0;
    const walk = (dt, on) => {
      const x = back.s.px;
      const z = back.s.pz;
      on(dt);
      walked += Math.hypot(back.s.px - x, back.s.pz - z);
    };
    for (const room of ['portEngine', 'driveCore', 'stbdEngine']) {
      back.send(...centre(room));
      back.run(90, (dt) => walk(dt, () => back.walking(dt)), () => back.walkLeg >= back.walkPath.count);
    }
    back.run(60, () => {}, () => back.mind.mode === 'idle' && back.gait.still && back.toPlayer < ORION.TAG_NEAR + 6);
    const out = walked;
    back.ask('lead');
    back.send(goal.stand.x, goal.stand.z);
    const shown = back.run(150, (dt) => walk(dt, () => follows(back, dt, true)), () => back.mind.mode === 'idle' && back.modes.includes('showing'));
    const at = back.said.length;
    back.run(30);
    check(
      '[S3.7a] a walk made in its company is not counted as wandering: a player led back to the thing after a long walk away from it is not then asked if they are lost',
      shown && out < ORION.LOST_WALK && walked > ORION.LOST_WALK && back.said.slice(at).every((l) => !ORION_LINES.lost.includes(l.key)) && back.mind.mode === 'idle',
      `${out.toFixed(0)} m out alone and ${(walked - out).toFixed(0)} m back behind it; in the half minute after it showed them the thing it said ${back.said.slice(at).map((l) => `"${l.text}"`).join(' ') || 'nothing'}`,
    );
    check('[S3.7b] nor does it come over to them', back.modes.slice(back.modes.lastIndexOf('showing')).join(' ') === 'showing idle', back.modes.slice(back.modes.lastIndexOf('showing')).join(' '));
  }
  // Nor is one made following: twice round the rooms aft with it, and then it is told to stay.
  {
    const along = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
    along.aim(GOALS.helmSeat());
    along.run(3);
    along.ask('with');
    let walked = 0;
    for (const room of ['cargo', 'driveCore', 'commons', 'cargo', 'driveCore', 'commons']) {
      along.send(...centre(room));
      along.run(90, (dt) => {
        const x = along.s.px;
        const z = along.s.pz;
        along.walking(dt);
        walked += Math.hypot(along.s.px - x, along.s.pz - z);
      }, () => along.walkLeg >= along.walkPath.count);
    }
    along.run(30, () => {}, () => along.parkedFor > 0.5 && along.toPlayer <= ORION.FOLLOW_FAR + 0.5);
    const at = along.said.length;
    along.ask('stay');
    along.run(30);
    const since = along.said.slice(at);
    check(
      '[S3.7a] told to stay after a long walk in its company, it does not answer that the player looks lost',
      walked > ORION.LOST_WALK && since.length === 1 && ORION_LINES.stay.includes(since[0].key) && along.mind.mode === 'idle',
      `${walked.toFixed(0)} m walked with it; then ${since.map((l) => `"${l.text}"`).join(' ')}`,
    );
  }

  // The aft check: optional, asked for by ORION itself, and a walk of some hundred and sixty metres
  // away from what the player is to do next. Round the four rooms aft, to within 2.5 m of each one's
  // aft wall, six seconds at each, and then straight to the Flight Bay's door. Once from the Commons;
  // and once from the door itself by way of a turn about the Commons, so that all the way back they
  // are no nearer it than they have been, and have walked far enough outside the check to look lost.
  for (const first of ['in the Commons', 'at the door itself, with a turn about the Commons on the way aft']) {
    const goal = GOALS.turretDoor();
    const round = new Sim(first === 'in the Commons' ? { at: [-12, 30, 0], player: [-12, 26] } : { at: [goal.stand.x + 3, goal.stand.z + 2, 0], player: [goal.stand.x, goal.stand.z] });
    round.aim(goal);
    let left = ['cargo', 'portEngine', 'driveCore', 'stbdEngine'];
    let walked = 0;
    let errand = 0;
    let came = false;
    const stroll = (dt) => {
      const x = round.s.px;
      const z = round.s.pz;
      round.walking(dt);
      walked += Math.hypot(round.s.px - x, round.s.pz - z);
      // As Orion.ts tells it: some of the aft check is still to do, and the player is aft of the Commons.
      const zone = zoneAt(round.s.px, round.s.pz);
      round.s.errand = left.length > 0 && zone !== null && ZONES[zone].z0 >= ZONES.commons.z1;
      if (round.s.errand) errand += dt;
      came ||= round.mind.mode === 'meeting';
    };
    round.run(3, stroll);
    for (const [x, z] of first === 'in the Commons' ? [] : [[-20, 30], [-4, 32], [-20, 16], [-4, 16], [-12, 30]]) {
      round.send(x, z);
      round.run(60, stroll, () => round.walkLeg >= round.walkPath.count);
    }
    const before = walked;
    for (const room of [...left]) {
      round.send((ZONES[room].x0 + ZONES[room].x1) / 2, ZONES[room].z1 - 2.5);
      round.run(120, stroll, () => round.walkLeg >= round.walkPath.count);
      left = left.filter((id) => id !== room);
      round.run(6, stroll);
    }
    const out = walked;
    round.send(goal.stand.x, goal.stand.z);
    const back = round.run(120, stroll, () => round.walkLeg >= round.walkPath.count);
    round.run(20, stroll);
    const lost = () => round.said.filter((l) => ORION_LINES.lost.includes(l.key));
    check(
      `[S3.7a] a player who does the aft check it asked for, and walks straight back to what they are to do, is not taken for lost: having begun ${first}`,
      back && walked > ORION.LOST_WALK && errand > 30 && lost().length === 0 && !came,
      `${before.toFixed(0)} m before it, ${(out - before).toFixed(0)} m round the four rooms and ${(walked - out).toFixed(0)} m back to the door, ${errand.toFixed(0)} s of it about the check; ${lost().length ? `it said "${lost()[0].text}" ${lost()[0].at.toFixed(0)} s in` : 'no offer'}`,
    );
    if (first !== 'in the Commons') continue;
    // The check done, it is no excuse: the same player goes back to the hold and walks up and down it.
    let leg = 0;
    round.send(-15.2, 60);
    round.run(ORION.LOST_WALK / 3.8 + 90, (dt) => {
      if (!round.walking(dt)) round.send(-15.2 + (leg++ % 2 ? 5 : -5), 60);
    }, () => lost().length > 0);
    check('[S3.7a] with the aft check done, a long walk about those rooms that gets them no nearer is offered the way as before', lost().length === 1 && !round.s.errand && round.toPlayer < ORION.MEET + 4, lost().length ? `"${lost()[0].text}" from ${round.toPlayer.toFixed(1)} m` : 'no offer');
  }
}

// The aft check is no excuse for ever: with one of its places left alone, a player who goes on wandering aft is offered the way.
if (mine()) {
  const skip = new Sim({ at: [-12, 30, 0], player: [-15.2, 60] });
  skip.aim(GOALS.turretDoor());
  skip.s.errand = true;
  skip.run(1);
  let walked = 0;
  let leg = 0;
  skip.run((ORION.ERRAND_WALK + 3 * ORION.LOST_WALK) / 3.8, (dt) => {
    if (!skip.walking(dt)) skip.send(-15.2 + (leg++ % 2 ? 5 : -5), 60);
    walked += 3.8 * dt;
  }, () => skip.modes.includes('meeting'));
  check('[S3.7a] a player who has walked about aft for longer than that check can take is offered the way, though a place of it is still to be done', walked > ORION.ERRAND_WALK && skip.modes.includes('meeting') && walked < ORION.ERRAND_WALK + 2 * ORION.LOST_WALK, `${skip.modes.includes('meeting') ? 'offered' : 'not offered'} after ${walked.toFixed(0)} m`);
}

// Left alone it stays nearby without following.
if (mine()) {
  const sim = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
  sim.run(30);
  const stayed = Math.hypot(sim.gait.pose.x + 12, sim.gait.pose.z - 30);
  check('[S3.6] not asked for anything, it stays where it is while the player is about', stayed < 0.5 && sim.mind.mode === 'idle', `moved ${stayed.toFixed(2)} m in 30 s`);
  sim.send(...centre('cargo'));
  sim.run(14, (dt) => sim.walking(dt));
  check('[S3.6] it does not set off after a player as they walk away', sim.mind.mode === 'idle' && Math.hypot(sim.gait.pose.x + 12, sim.gait.pose.z - 30) < 0.5);
  const came = sim.run(90, () => {}, () => sim.mind.mode === 'idle' && sim.gait.still && zoneAt(sim.gait.pose.x, sim.gait.pose.z) === 'cargo');
  check('[S3.6] left well behind for a while, it comes to stand in the room they are in, out of the way', came && sim.toPlayer >= ORION.TAG_NEAR - 0.3 && sim.nav.parkable(sim.gait.pose.x, sim.gait.pose.z) && clean(sim), `${sim.toPlayer.toFixed(1)} m from them; ${cleanly(sim)}`);
  sim.run(3);
  const gestures = sim.watch.gestures;
  sim.run(90);
  const fidgets = sim.watch.gestures - gestures;
  check('[A1] standing idle it makes a small adjustment now and then, on the spot', fidgets >= 90 / ORION.FIDGET_MAX - 1 && fidgets <= 90 / ORION.FIDGET_MIN + 1 && sim.parkedFor >= 90 && clean(sim) && sim.mind.mode === 'idle', `${fidgets} in 90 s`);
  sim.s.watched = false;
  const unseen = sim.watch.gestures;
  sim.run(60);
  check('[S7.9] with nobody to see them it makes none', sim.watch.gestures === unseen);
  sim.s.watched = true;
  sim.s.px = sim.gait.pose.x + 3;
  sim.s.pz = sim.gait.pose.z + 1;
  sim.run(6);
  check('[S3.5b] a player who stops nearby gets its attention: it turns to them', sim.facesPlayer < ORION.GLANCE_ANGLE + 0.05, `off by ${deg(sim.facesPlayer)}`);

  // Told to stay, it stays, until it is asked for something else.
  {
    const told = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
    told.aim(GOALS.turretDoor());
    told.run(1);
    told.ask('with');
    told.run(3);
    told.ask('stay');
    told.run(12);
    const left = { x: told.gait.pose.x, z: told.gait.pose.z };
    const from = told.said.length;
    const nearest = told.nav.distance(told.s.px, told.s.pz, told.s.gx, told.s.gz);
    // The player goes about the rooms aft, three-quarters of a minute in each: far off, for a long time, and no nearer what they are to do.
    let walked = 0;
    let farthest = 0;
    const tour = ['cargo', 'portEngine', 'driveCore', 'stbdEngine', 'cargo', 'driveCore', 'portEngine', 'stbdEngine'];
    for (const room of tour) {
      told.send(...centre(room));
      told.run(45, (dt) => {
        const x = told.s.px;
        const z = told.s.pz;
        told.walking(dt);
        walked += Math.hypot(told.s.px - x, told.s.pz - z);
        farthest = Math.max(farthest, Math.hypot(told.gait.pose.x - left.x, told.gait.pose.z - left.z));
      });
    }
    const apart = told.nav.distance(told.gait.pose.x, told.gait.pose.z, told.s.px, told.s.pz);
    check(
      '[S3.6] told to stay, it stays where it was left however far the player goes and however long they are gone',
      told.mind.mode === 'idle' && farthest < 0.5 && apart > ORION.TAG_FAR && told.time > tour.length * (ORION.TAG_SECONDS + 4 * ORION.CHECK_EVERY),
      `${farthest.toFixed(2)} m at most from where it was left, in ${tour.length} stops of 45 s, with the player about the rooms aft; they are ${apart.toFixed(0)} m off by foot`,
    );
    check(
      '[S5.2c] and, sent away, it does not come over with the offer it makes a player who looks lost',
      walked > ORION.LOST_WALK && told.nav.distance(told.s.px, told.s.pz, told.s.gx, told.s.gz) > nearest && told.said.slice(from).every((l) => !ORION_LINES.lost.includes(l.key)),
      `the player walked ${walked.toFixed(0)} m and is no nearer what they are to do; it said ${told.said.slice(from).map((l) => `"${l.text}"`).join(' ') || 'nothing'}`,
    );
    // Asked the way it answers from where it stands, and is still told to stay.
    told.s.px = left.x + 2;
    told.s.pz = left.z;
    told.run(1);
    told.ask('way');
    told.run(ORION.SHOW_SECONDS + 3);
    told.send(...centre('cargo'));
    told.run(60, (dt) => told.walking(dt));
    check('[S3.6] asked the way meanwhile, it answers and stays', /^orion\.way\./.test(told.said[told.said.length - 1].key) && told.mind.mode === 'idle' && Math.hypot(told.gait.pose.x - left.x, told.gait.pose.z - left.z) < 0.5, `"${told.said[told.said.length - 1].text}"; ${Math.hypot(told.gait.pose.x - left.x, told.gait.pose.z - left.z).toFixed(2)} m from where it was left`);
    // Asked to come along, it comes; and asked to lead, it is no longer told to stay once it has.
    told.ask('with');
    const came = told.run(60, () => {}, () => told.parkedFor > 0.5 && told.toPlayer <= ORION.FOLLOW_FAR + 0.5);
    check('[S3.2] asked for its company again, it comes', came && told.mind.mode === 'following' && zoneAt(told.gait.pose.x, told.gait.pose.z) === 'cargo', `${told.toPlayer.toFixed(1)} m from the player, in ${zoneAt(told.gait.pose.x, told.gait.pose.z)}`);
    told.ask('stay');
    told.run(12);
    told.ask('lead');
    told.send(told.s.gx, told.s.gz);
    const shown = told.run(120, (dt) => follows(told, dt, true), () => told.mind.mode === 'idle' && told.modes.includes('showing'));
    told.send(...centre('cargo'));
    told.run(20, (dt) => told.walking(dt));
    const after = told.run(90, () => {}, () => told.mind.mode === 'idle' && told.gait.still && zoneAt(told.gait.pose.x, told.gait.pose.z) === 'cargo');
    check('[S3.6] having led the player somewhere since, it is no longer told to stay: left well behind, it comes to the room they are in', shown && after && clean(told), `${told.toPlayer.toFixed(1)} m from them; ${cleanly(told)}`);
  }
}

// Whenever the game has the player's attention.
if (mine()) {
  const sim = new Sim({ at: [-29, 24, 0], player: [-29, 21.5] });
  sim.run(1);
  sim.ask('with');
  sim.send(...centre('driveCore'));
  let held = 0;
  // A puzzle, a seat, a cutscene, a coach mark: each is the game holding the player, at any moment of its walk.
  for (let i = 0; i < 12; i++) {
    sim.run(2.3 + 0.37 * i, (dt) => sim.walking(dt));
    sim.mind.hail(sim.s);
    sim.s.held = true;
    sim.run(6);
    held += 6;
    sim.s.held = false;
  }
  check(`[S5.7] held ${held} s in all, at twelve different moments of a walk: its card goes away and E is not offered`, sim.offeredHeld === 0);
  check('[S5.7] it says nothing', sim.saidHeld === 0);
  check(`[S5.7] and it brakes, finishes the step it was in and stands still: within ${HALT.toFixed(1)} s from its top speed`, sim.movedHeld === 0 && clean(sim), `${(sim.movedHeld * DT).toFixed(2)} s of movement after that; ${cleanly(sim)}`);
  sim.run(60, (dt) => sim.walking(dt));
  check('[S5.7] let go, it carries on as it was', sim.mind.mode === 'following' && sim.toPlayer <= ORION.FOLLOW_FAR + 2.6, `${sim.toPlayer.toFixed(1)} m from the player`);

  // Somebody else speaking.
  const hush = new Sim({ at: [-12, 30, 0], player: [-12, 27], met: false });
  hush.s.hushed = true;
  hush.run(30);
  check('[S5.8] while another line is up it does not speak over it, and E is not offered on it', hush.said.length === 0 && !hush.mind.offering);
  hush.s.hushed = false;
  hush.run(3);
  check('[S5.8] what it had to say waits for the quiet', keys(hush).join() === 'orion.body.wake');

  // Somebody else begins to speak while its card is up.
  const card = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
  card.run(1);
  card.press();
  card.run(1);
  card.s.hushed = true;
  card.run(ORION.SPEAK_GAP + 1);
  const up = card.mind.attending;
  const closed = card.press();
  card.run(0.5);
  check('[S5.2c] while another line is up over its card, the card stays and E still puts it away', up && closed && !card.mind.attending && card.mind.mode === 'idle', `its card was ${up ? 'up' : 'away'}; E was ${closed ? 'taken' : 'not offered'}; its card is now ${card.mind.attending ? 'still up' : 'away'}`);
  const reopened = card.press();
  card.run(0.5);
  check('[S5.8] and with the card away, E is not offered on it again until that line is over', !reopened && !card.mind.attending && !card.mind.offering && card.said.every((l) => !l.hushed));
}

// One line at a time, each for its reading time, unless the player has chosen from its card: that is answered at once. A line
// it says once is said in full once.
if (mine()) {
  const ROOM = 'orion.room.commons';
  const hailed = () => {
    const sim = new Sim({ at: [-12, 30, 0], player: [-12, 27.5] });
    sim.aim(GOALS.helmSeat());
    sim.run(2);
    return sim;
  };
  // E, and then a choice from its card while what the room is for is still up: at once, soon, and with most of that line read.
  const slow = [];
  const lost = [];
  const went = [];
  let asked = 0;
  for (const what of ['way', 'lead', 'with']) {
    for (const pause of [DT, 0.5, 1.2, 3, 5]) {
      const sim = hailed();
      const name = `"${what}" ${pause.toFixed(2)} s after E`;
      sim.mind.hail(sim.s);
      sim.run(pause);
      const [x, z] = [sim.gait.pose.x, sim.gait.pose.z];
      const chosen = sim.time;
      sim.mind.ask(what, sim.s);
      sim.run(0.2);
      const [first, second] = sim.said;
      asked++;
      if (first?.key !== ROOM || second === undefined || second.at > chosen + 0.1) slow.push(`${name}: ${second ? `answered ${(second.at - chosen).toFixed(2)} s after it` : `it had said ${keys(sim).join() || 'nothing'}`}`);
      // Asked to lead or to come along, it is still there and turned to the player as its answer begins; and then it goes.
      if (what !== 'way') {
        const stood = Math.hypot(sim.gait.pose.x - x, sim.gait.pose.z - z) <= 0.05 && sim.facesPlayer < 0.3;
        // They walk off as they say it.
        sim.send(...centre('aftSpine'));
        const off = sim.run(6, (dt) => what === 'with' && sim.walking(dt), () => Math.hypot(sim.gait.pose.x - x, sim.gait.pose.z - z) > 0.3) ? sim.time - chosen : Infinity;
        if (!stood || off > ORION.HOLD_SECONDS + 2) went.push(`${name}: ${stood ? '' : 'not standing turned to them as it answered; '}${off < Infinity ? `off ${off.toFixed(1)} s after it, ${sim.toPlayer.toFixed(1)} m from them` : 'still there 6 s on'}`);
        sim.s.px = -12;
        sim.s.pz = 27.5;
      }
      // What the room is for, cut short by that, is still owed unless most of it had been read: asked again there it is said in full, once, and only then kept as said.
      const read = pause >= ORION.HEARD * first.seconds;
      const early = sim.kept.some((l) => l.key === ROOM);
      sim.run(20);
      sim.mind.hail(sim.s);
      sim.run(30);
      sim.mind.hail(sim.s);
      sim.run(240);
      const told = sim.said.filter((l) => l.key === ROOM);
      const kept = sim.kept.filter((l) => l.key === ROOM);
      const full = read ? told.length === 1 : told.length === 2 && kept[0]?.at >= told[1].at + told[1].seconds - 0.05;
      if (early !== read || !full || kept.length !== 1 || sim.over.length) lost.push(`${name}: ${early ? 'kept as said' : 'not kept'} as it was cut short, said ${told.length} times and kept ${kept.length}${sim.over.length ? `; ${sim.over[0]}` : ''}`);
    }
  }
  check(`[S3.3] hailed in a room it has not explained it says what the room is for, and a choice from its card is answered at once all the same (${asked} choices)`, asked === 15 && slow.length === 0, slow.slice(0, 3).join(' | '));
  check('[S4.3] a line it says once that a choice cuts short is said in full another time, once, and only then kept as said; with most of it read already, it is not said again', lost.length === 0, lost.slice(0, 3).join(' | '));
  check('[S2.7] asked to lead or to come along in the middle of a line, it answers turned to the player and sets off as soon as it would have, them walking off or not', went.length === 0, went.slice(0, 3).join(' | '));

  // A line it never began is still to be said; one it began is not said again, whatever came up over it.
  const owed = [];
  {
    // Hailed in the moment someone else begins to speak, and for longer than an answer waits.
    const sim = hailed();
    sim.mind.hail(sim.s);
    sim.s.hushed = true;
    sim.run(ORION.REPLY_PATIENCE + 2);
    const quiet = sim.said.length === 0 && sim.kept.length === 0;
    sim.s.hushed = false;
    sim.run(2);
    sim.mind.leave();
    sim.run(1);
    sim.mind.hail(sim.s);
    sim.run(240);
    if (!quiet || keys(sim).filter((k) => k === ROOM).length !== 1 || sim.kept.filter((l) => l.key === ROOM).length !== 1 || sim.said.some((l) => l.hushed)) owed.push(`hailed as another line began: said ${keys(sim).join() || 'nothing'}, kept ${sim.kept.map((l) => l.key).join() || 'nothing'}${quiet ? '' : ', and not quiet meanwhile'}`);
  }
  {
    // E and a choice in the same moment: the room's line never comes up.
    const sim = hailed();
    sim.ask('way');
    sim.run(1);
    const unsaid = !keys(sim).includes(ROOM) && sim.kept.length === 0;
    sim.run(20);
    sim.mind.hail(sim.s);
    sim.run(240);
    const times = keys(sim).filter((k) => k === ROOM).length;
    if (!unsaid || times !== 1 || sim.over.length) owed.push(`E and a choice at once: ${unsaid ? '' : 'kept as said unsaid; '}said ${times} times`);
  }
  {
    // Begun, and the story speaks over it a second in: that was its saying.
    const sim = hailed();
    sim.mind.hail(sim.s);
    sim.run(1);
    sim.mind.leave();
    sim.s.hushed = true;
    sim.run(8);
    sim.s.hushed = false;
    sim.run(2);
    sim.mind.hail(sim.s);
    sim.run(240);
    const times = keys(sim).filter((k) => k === ROOM).length;
    if (times !== 1 || sim.kept.filter((l) => l.key === ROOM).length !== 1 || sim.said.some((l) => l.hushed)) owed.push(`begun and spoken over: said ${times} times, kept as said ${sim.kept.filter((l) => l.key === ROOM).length} times`);
  }
  check('[S4.3] a line it says once that it never began (the story spoke first, or the choice came with the E) is still to be said, and then is said once; one it began is not said again', owed.length === 0, owed.join(' | '));

  // Who it is: hailed on its way over in the moment the story begins a line, it still owes that.
  {
    const sim = new Sim({ at: [-23.4, 26.6, Math.PI / 2], met: false, player: [-12, 20] });
    sim.run(2);
    sim.mind.hail(sim.s);
    sim.s.hushed = true;
    sim.run(ORION.REPLY_PATIENCE + 2);
    const quiet = sim.said.length === 0 && sim.kept.length === 0;
    sim.mind.leave();
    sim.s.hushed = false;
    sim.s.px = sim.gait.pose.x + 2.5;
    sim.s.pz = sim.gait.pose.z;
    sim.run(30);
    const wake = sim.said.filter((l) => l.key === 'orion.body.wake');
    const mark = sim.kept.filter((l) => l.key === 'orion.body.wake');
    sim.run(200);
    check('[S0.1] hailed on its way over as another line begins, it still says who it is when there is quiet, in full and once', quiet && wake.length === 1 && mark.length === 1 && mark[0].at >= wake[0].at + wake[0].seconds - 1e-9 && sim.said.filter((l) => l.key === 'orion.body.wake').length === 1 && sim.over.length === 0, `said ${wake.length} times${wake.length ? `, ${wake[0].at.toFixed(1)} s in` : ''}; kept as said ${mark.length} times`);
  }

  // Short leads: what the room is for, cut short by the choice; its word on setting off and its word on getting there, each with its time.
  {
    const known = { reached: (beat) => reached('bypassA', beat), seen: new Set(['watch', 'watchPass', 'commons', 'electrical', 'portPassage']) };
    const sim = new Sim({ open: [], at: [-22, 15, 0], player: [-20, 15], known, seed: 3 });
    const goal = GOALS.turretBox();
    sim.aim(goal);
    sim.run(1);
    // E, "Lead me there" half a second later, and along behind it; then asked again from where that left them: a few steps.
    sim.mind.hail(sim.s);
    sim.run(0.5);
    sim.mind.ask('lead', sim.s);
    sim.send(goal.stand.x, goal.stand.z);
    sim.run(60, (dt) => follows(sim, dt, true), () => sim.said.length >= 3 && sim.mind.mode === 'idle');
    sim.run(10);
    sim.mind.hail(sim.s);
    sim.run(0.5);
    sim.mind.ask('lead', sim.s);
    sim.run(40, undefined, () => sim.said.length >= 6);
    const said = keys(sim);
    const rooms = Object.values(ROOM_LINES);
    const each = sim.said.map((l) => `"${l.text}" at ${l.at.toFixed(1)} s for ${l.seconds.toFixed(1)} s`).join(', ');
    check(
      '[S4.2] on a short lead its word on setting off and its word on getting there each have their time',
      said.length === 6 && [0, 3].every((i) => rooms.includes(said[i]) && ORION_LINES.leadGo.includes(said[i + 1]) && ORION_LINES.box.includes(said[i + 2])) && sim.over.length === 0,
      sim.over.length ? `${sim.over.join(' | ')}; ${each}` : each,
    );
  }
}

// Saying a line is no checkpoint. What it has said is a flag in the game's state, written when the game next saves:
// a save of its own, in the middle of a beat, would bring that beat's mistakes back with "Restart from checkpoint".
if (mine()) {
  const files = ['ship/orion/Orion.ts', 'ship/orion/mind.ts', 'ship/orion/lines.ts', 'ui/orion.ts', 'ui/OrionCard.ts', 'audio/orionSounds.ts'];
  const saving = files.filter((file) => /\bSaveSystem\b|\blocalStorage\b/.test(readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')));
  check('[S5.8] the frame and its lines write no save of their own: the story’s checkpoints stay the only ones', saving.length === 0, saving.length ? `the save is written from ${saving.join(', ')}` : `${files.length} files`);
}

// ORION is the ship's voice as well: the story tells lines of its own in the same captions, and while one of those is
// up the frame is seen to be speaking, as it is for a line it begins itself.
if (mine()) {
  /** A line of the story's up for `seconds`: the lamps it shows meanwhile, and how tall it stands by the end. */
  const told = (sim, seconds, each) => {
    const lamps = new Set();
    sim.s.speaking = sim.s.hushed = true;
    sim.run(seconds, each, () => {
      lamps.add(sim.mind.lamp);
      return false;
    });
    sim.s.speaking = sim.s.hushed = false;
    return { lamps: [...lamps].join(), axle: sim.gait.pose.axle };
  };
  const sim = new Sim({ at: [-12, 30, 0], player: [-12, 27] });
  sim.run(1);
  sim.ask('with');
  sim.run(20, () => {}, () => sim.said.length === 1 && sim.time > sim.upUntil + 2);
  const quiet = { lamp: sim.mind.lamp, axle: sim.gait.pose.axle };
  const standing = told(sim, 5);
  sim.run(2);
  const gone = { lamp: sim.mind.lamp, axle: sim.gait.pose.axle };
  check(
    '[S6.5b] while the story tells a line of ORION’s, the frame standing with the player is seen to say it: the lamps it talks with, a little taller, and as before once the line is gone',
    quiet.lamp === 'idle' && standing.lamps === 'talk' && Math.abs(standing.axle - quiet.axle - ORION.TALK_RISE) < 0.005 && gone.lamp === 'idle' && Math.abs(gone.axle - quiet.axle) < 0.005 && sim.said.length === 1,
    `lamps ${quiet.lamp}, then ${standing.lamps}, then ${gone.lamp}; ${((standing.axle - quiet.axle) * 100).toFixed(1)} cm taller, then ${((gone.axle - quiet.axle) * 100).toFixed(1)}`,
  );
  sim.send(...centre('cargo'));
  sim.run(3, (dt) => sim.walking(dt));
  const from = [sim.gait.pose.x, sim.gait.pose.z];
  const walking = told(sim, 3, (dt) => sim.walking(dt));
  const went = Math.hypot(sim.gait.pose.x - from[0], sim.gait.pose.z - from[1]);
  check('[S6.5b] walking with them it goes on walking, with the lamps it talks with', walking.lamps === 'talk' && went > 3, `lamps ${walking.lamps}; ${went.toFixed(1)} m in 3 s`);
  // Standing about side on to a player across the room, within earshot and beyond where it would turn to them for standing there.
  const across = [[6, 1], [6, 2], [6, 3], [8, 1], [8, 2], [8, 3]].map(([d, seed]) => {
    // They have stood beside it, and it has turned to them there; then they go off to where it is side on to them.
    const stood = new Sim({ at: [-12, 30, 0], player: [-9, 30], seed });
    // (No fidgets, which it makes only where it can be seen: one would turn it for a reason of its own.)
    stood.s.watched = false;
    stood.run(4);
    stood.s.px = stood.gait.pose.x;
    stood.s.pz = stood.gait.pose.z - d;
    stood.run(2);
    const before = stood.facesPlayer;
    told(stood, 3);
    return { d, before, after: stood.facesPlayer };
  });
  check('[A6] standing about, it turns to the player as it speaks, near by or across the room', across.every(({ before, after }) => before > 1 && after <= ORION.ATTEND_ANGLE + 0.05), across.map(({ d, before, after }) => `${d} m off: ${deg(before)}, then ${deg(after)}`).join('; '));
  // The story speaks while a line it says once is up, and takes its place on the screen.
  const cut = new Sim({ at: [-12, 30, 0], player: [-12, 27.5] });
  cut.run(1);
  cut.press();
  cut.run(1);
  const begun = keys(cut).join();
  told(cut, 4);
  cut.run(ORION.ATTEND_SECONDS);
  const kept = cut.kept.length;
  cut.press();
  cut.run(8);
  check(
    '[S4.3] a line it says once that the story’s line cuts off is not counted as said: it says it another time, in full, and only then is it kept as said',
    begun === 'orion.room.commons' && kept === 0 && keys(cut).join() === 'orion.room.commons,orion.room.commons' && cut.kept.map((l) => l.key).join() === 'orion.room.commons' && cut.kept[0].at >= cut.said[1].at + cut.said[1].seconds - 0.05,
    `began ${begun}; ${kept} kept as said once it was cut off; then ${keys(cut).slice(1).join() || 'nothing'}, kept: ${cut.kept.map((l) => l.key).join() || 'none'}`,
  );
  const asleep = new Sim({ at: [-24.4, 24.9, -Math.PI / 2], player: [-22, 24.9], awake: false, met: false, powered: false });
  asleep.run(1);
  const slept = told(asleep, 3);
  check('[S5.9] asleep, it shows none of that: the story speaks and its one dim lamp is as it was', slept.lamps === 'sleep' && asleep.mind.mode === 'asleep', `lamps ${slept.lamps}`);
}

// Its two notes: for each dialogue it begins, hailed or of its own.
if (mine()) {
  const sim = new Sim({ at: [-12, 30.5, 0], player: [-10, 27], seed: 5 });
  sim.aim(GOALS.helmSeat());
  sim.run(1);
  // E: its card, and what the room is for with it. E again, and again: the card away, and up with nothing to say.
  sim.press();
  sim.run(8);
  const first = `${sim.notes.length} for ${sim.hails.length} hail and ${sim.said.length} line`;
  sim.press();
  sim.run(1);
  const closed = sim.notes.length;
  sim.press();
  sim.run(1);
  const bare = `${sim.notes.length - closed} for a hail with no line`;
  sim.mind.ask('way', sim.s);
  sim.run(300);
  const lines = sim.said.map((l) => l.at);
  const same = (a, b) => Math.abs(a - b) < 1e-9;
  const silent = [
    ...sim.hails.filter((h) => !sim.notes.some((n) => same(n, h))).map((h) => `hailed at ${h.toFixed(2)} s`),
    ...lines.filter((l) => !sim.notes.some((n) => n <= l + 1e-9 && l - n < ORION.NOTE_GAP)).map((l) => `a line at ${l.toFixed(2)} s`),
  ];
  const stray = sim.notes.filter((n) => !sim.hails.some((h) => same(n, h)) && !lines.some((l) => same(n, l)));
  const shared = lines.filter((l) => sim.hails.some((h) => same(h, l))).length;
  check(
    '[S6.4] its two notes are asked for each time it is hailed and each time it begins a line, once where a line comes with the hail, and for nothing else',
    sim.hails.length === 2 && lines.length >= 3 && shared === 1 && closed === 1 && silent.length === 0 && stray.length === 0 && sim.notes.length === sim.hails.length + lines.length - shared,
    `${first}; ${bare}; ${sim.notes.length} in all for ${sim.hails.length} hails and ${lines.length} lines${silent.length ? `; none for ${silent.join(', ')}` : ''}${stray.length ? `; ${stray.length} for nothing` : ''}`,
  );
}

// How much it talks.
if (mine()) {
  const sim = new Sim({ at: [-29, 24, 0], player: [-29, 21.5], seed: 11 });
  sim.run(1);
  sim.ask('with');
  const before = sim.said.length;
  const tour = ['commons', 'cargo', 'driveCore', 'portEngine', 'stbdEngine', 'bridge', 'turret', 'electrical', 'watch'];
  for (let lap = 0; lap < 3; lap++) {
    for (const to of tour) {
      sim.send(...centre(to));
      sim.run(120, (dt) => sim.walking(dt), () => sim.walkLeg >= sim.walkPath.count);
      sim.run(30);
    }
  }
  const unasked = sim.said.slice(before + 1);
  const minutes = sim.time / 60;
  const gaps = unasked.slice(1).map((l, i) => l.at - unasked[i].at);
  check(`[S4.2] in company for ${minutes.toFixed(0)} minutes round the whole ship it speaks unasked only now and then`, unasked.length >= 3 && unasked.length <= minutes * 1.2 && Math.min(...gaps) >= ORION.REMARK_GAP * 0.7, `${unasked.length} lines, never less than ${Math.min(...gaps).toFixed(0)} s apart`);
  check('[S4.3] and says none of them twice', new Set(unasked.map((l) => l.key)).size === unasked.length);
  check('[S3.3] among them, what a room is for, in the room', unasked.some((l) => Object.values(ROOM_LINES).includes(l.key)), unasked.map((l) => `"${l.text}"`).slice(0, 3).join(' '));
  check('[A6] each said standing still', unasked.every((l) => l.mode !== 'moving' && l.mode !== 'meeting'));
  check('[S4.2] and it never begins a line while its last is still up', sim.over.length === 0, sim.over.slice(0, 3).join(' | '));

  // What it remarks on is what the player is standing by.
  const by = new Sim({ at: [-6, 30, 0], player: [-4, 26.5], seed: 5 });
  by.run(240);
  by.s.px = -11;
  by.s.pz = 27.5;
  by.run(150);
  check('[S3.4] a player in a room hears what it is, and later, by the status column, one remark on that: each once only', keys(by).join() === 'orion.room.commons,orion.note.column' && by.parkedFor > 300, by.said.map((l) => `"${l.text}"`).join(' '));

  // A door the player has not tried, shut in front of them: whether it opens, and why not, is theirs to find out.
  const NAMES_DOOR = /\b(doors?|locks?|locked|seal|sealed|shut)\b/i;
  const untried = PORTALS.filter((p) => p.kind === 'locked');
  const about = [];
  let heard = 0;
  let stood = 0;
  for (const p of untried) {
    const side = p.box.side === 'high' ? 1 : -1;
    const at = portalApproach(p, side, 1.5);
    const zone = zoneAt(at.x, at.z);
    const here = ['watch', 'watchPass', 'commons', 'electrical', zone, ...(zone === 'foreCorridor' ? ['foreSpine'] : [])];
    for (const off of [-1, 0, 1]) {
      const [x, z] = p.axis === 'z' ? [at.x + off, at.z] : [at.x, at.z + off];
      const sim = new Sim({ open: [], at: [...(p.axis === 'z' ? [x, z + side * 1.8] : [x + side * 2.2, z]), 0], player: [x, z], known: { reached: (beat) => reached('doorA', beat), seen: new Set(here) } });
      sim.aim(GOALS.turretDoor());
      sim.run(5 * ORION.REMARK_GAP, undefined, undefined, 0.1);
      stood++;
      heard += sim.said.length;
      for (const l of sim.said) if (NAMES_DOOR.test(l.text)) about.push(`${off} m along from the middle of ${p.id}, ${l.at.toFixed(0)} s in: "${l.text}"`);
    }
  }
  check(`[S3.4] standing at a door the player has not tried, it says nothing about the door: the ${untried.length} doors that are locked, ${stood} places`, stood === 3 * untried.length && heard >= stood && about.length === 0, `${heard} lines${about.length ? `, ${about.length} about the door: ${about.slice(0, 3).join('; ')}` : ''}`);

  // Aft, by the bulkhead its sensors stop at: a remark for a player who has seen beyond it, once, and only there.
  const hold = portalPoint(portal('aftCargo'));
  const aft = (rooms, [x, z]) => {
    const sim = new Sim({ at: [x + 1.2, z + 2, 0], player: [x, z], known: { reached: (beat) => reached('doorA', beat), seen: new Set(['watch', 'watchPass', 'commons', 'electrical', 'aftSpine', ...rooms]) } });
    sim.run(5 * ORION.REMARK_GAP, undefined, undefined, 0.1);
    return sim;
  };
  const times = (sim) => keys(sim).filter((k) => k === 'orion.note.aft').length;
  const passage = aft([], [hold.x, hold.z - 3]);
  const sides = [-3, 3].map((dz) => times(aft(['cargo'], [hold.x, hold.z + dz])));
  const elsewhere = ZONE_IDS.filter((id) => times(aft(['cargo', 'portEngine', 'stbdEngine', 'portLink', 'stbdLink', 'driveCore'], centre(id))) > 0);
  check('[S3.4] the remark on the aft bulkhead is not made to a player who has seen the aft passage and nothing beyond it', times(passage) === 0 && passage.said.length > 0, passage.said.map((l) => `"${l.text}"`).join(' '));
  check('[S3.4] it is made, once, to one who has seen the hold and stands on either side of its doorway', sides.join() === '1,1', `${sides.join(' and ')} in ${((5 * ORION.REMARK_GAP) / 60).toFixed(0)} minutes`);
  check(`[S3.4] and nowhere that bulkhead is not near: not in the middle of any of the ${ZONE_IDS.length} rooms and passages`, elsewhere.length === 0, elsewhere.join(', '));

  // The lines it has several of come round in turn.
  const lines = new OrionLines(stream(2));
  for (const group of Object.keys(ORION_LINES)) {
    const got = Array.from({ length: 12 }, () => {
      const key = lines.next(group);
      lines.hear(key);
      return key;
    });
    check(`[S4.3] "${group}" never comes out the same twice running`, got.every((k, i) => i === 0 || k !== got[i - 1]) && new Set(got).size === ORION_LINES[group].length);
  }
  // Nor when the player changes their mind faster than it can answer, so that most of what it was to say is never said.
  const twice = [];
  for (const wish of [['with', 'stay'], ['lead', 'with'], ['lead', 'with', 'stay']]) {
    for (let seed = 1; seed <= 4; seed++) {
      const sim = new Sim({ at: [-12, 30, 0], player: [-12, 27.5], seed });
      sim.aim(GOALS.turretDoor());
      sim.lines.said.add('orion.room.commons');
      sim.run(1);
      for (let k = 0; k < 24; k++) {
        sim.ask(wish[k % wish.length]);
        sim.run(0.8);
      }
      for (const group of Object.keys(ORION_LINES)) {
        const got = keys(sim).filter((k) => ORION_LINES[group].includes(k));
        got.forEach((k, i) => i > 0 && k === got[i - 1] && twice.push(`${wish.join(', ')}: ${k}`));
      }
    }
  }
  check('[S4.3] nor does one when a choice is changed before it is answered: only a line that was said gives up its turn', twice.length === 0, twice.length ? `${twice.length} times: ${[...new Set(twice)].slice(0, 4).join('; ')}` : '12 runs of 24 choices 0.8 s apart');
}

// ---------------------------------------------------------------------------------------------
// What it says (lines.ts)
// ---------------------------------------------------------------------------------------------
/** The doors that are open at a beat, by the story: the Flight Bay's two once their lock is worked, the Bridge's once its own is. */
const openAt = (beat) => LOCKED.filter((id) => reached(beat, id === 'bridge' ? 'pilot' : 'flightSeat'));
/**
 * Every set of rooms a player could have seen by a beat with the power back: those the story has walked
 * them through, and any on from them, each through an open doorway of one they have seen. The rooms
 * nobody has to visit lead nowhere else, so what has been seen of one bears on nothing but itself: each
 * is put to the least and to the most of the rest a player could have seen, not to every set of them.
 */
function seenBy(beat) {
  if (!reached(beat, 'doorA')) return [];
  const sets = new Map([['', ['watch', 'watchPass', 'commons', 'electrical']]]);
  for (const rooms of sets.values()) {
    for (const p of PORTALS) {
      if (p.kind === 'auto' || (p.kind === 'locked' && !openAt(beat).includes(p.id)) || rooms.includes(p.low) === rooms.includes(p.high)) continue;
      const more = ZONE_IDS.filter((id) => rooms.includes(id) || id === p.low || id === p.high);
      sets.set(more.join(), more);
    }
  }
  const been = (rooms) =>
    (!reached(beat, 'bypassA') || rooms.includes('portPassage') || rooms.includes('foreCorridor')) && (!reached(beat, 'doorB') || rooms.includes('turret')) && (!reached(beat, 'bypassB') || rooms.includes('foreCorridor'));
  const all = [...sets.values()].filter(been);
  const bySize = [...all].sort((a, b) => a.length - b.length);
  for (const base of new Set([bySize[0], bySize[bySize.length - 1]])) {
    for (const id of AUTO_IDS) {
      const door = portal(id);
      if (base && base.includes(door.low === id ? door.high : door.low)) all.push(ZONE_IDS.filter((room) => room === id || base.includes(room)));
    }
  }
  return all;
}
/** What the player is to do next at a beat, as the director points at it (WakeDirector.setBeat): a door, its box, a seat; out on the flight, while the ship and the frame in it wait, still that. */
function goalAt(beat, rooms) {
  const door = reached(beat, 'doorB') ? 'bridge' : rooms.includes('foreCorridor') && !rooms.includes('portPassage') ? 'turretFore' : 'turretPort';
  const side = portal(door).box.side === 'high' ? 1 : -1;
  const box = boxPoint(portal(door));
  if (beat === 'flightSeat' || beat === 'approach') return GOALS.turretSeat();
  if (beat === 'pilot') return GOALS.helmSeat();
  if (beat === 'bypassA' || beat === 'bypassB') return { goal: 'box', stand: { x: box.x + box.nx * 1.2, z: box.z + box.nz * 1.2 }, thing: box };
  return { goal: 'door', stand: portalApproach(portal(door), side, 1.5), thing: portalApproach(portal(door), side, 0.2) };
}

if (mine()) {
  const all = everyLine();
  const DIRS = ['orion.dir.fore', 'orion.dir.aft', 'orion.dir.port', 'orion.dir.stbd'];
  const places = [...new Set(Object.values(PLACE_NAMES))];
  check('every line it can say is in the string table', [...all, ...DIRS, ...places].every((k) => typeof STRINGS[k] === 'string'), [...all, ...DIRS, ...places].filter((k) => typeof STRINGS[k] !== 'string').join(', '));
  const longest = (list) => list.map((k) => t(k)).sort((a, b) => wordCount(b) - wordCount(a))[0];
  const spoken = all.map((k) => [k, t(k, { n: '128', way: longest(DIRS), place: longest(places) })]);
  const long = spoken.filter(([, text]) => wordCount(text) > 12);
  check('[S4.2] every line is twelve words or fewer, like the rest of ORION, with the longest names filled in', long.length === 0, long.map(([k, text]) => `${k}: ${wordCount(text)}`).join(', '));
  // Everything it shows or wears as well as what it says: its prompts, its card's choices, its caption's name, and what is lettered on its body, which is painted from the same table.
  const BORROWED = /\btars\b|\bcase\b.*\brobot|\bkipp\b|cooper|humou?r setting|honesty|self.destruct|plenty of slaves|cue light|interstellar|among us|sus\b/i;
  const shown = [...spoken, ...Object.entries(STRINGS).filter(([key]) => /orion/i.test(key))];
  const borrowed = shown.filter(([, text]) => BORROWED.test(text));
  const lettered = [...readFileSync(new URL('../src/ship/orion/body.ts', import.meta.url), 'utf8').matchAll(/(?:fill|stroke)Text\(([^,]*),/g)].map((m) => m[1]);
  const worn = lettered.map((what) => /^t\('(orion\.stencil\.\w+)'\)$/.exec(what)?.[1] ?? null);
  check('[S1.9] nothing in them is borrowed, nor in anything it shows or wears: no other robot\'s name, no film\'s words', borrowed.length === 0 && ['prompt.orion', 'orion.card.way', 'orion.stencil.name', 'orion.stencil.frame'].every((key) => shown.some(([k]) => k === key)), borrowed.length ? borrowed.map(([key, text]) => `${key}: "${text}"`).join(', ') : `${new Set(shown.map(([key]) => key)).size} strings`);
  check('[S1.9] and what is lettered on its body is its own name and what it is, out of the string table', worn.length > 0 && worn.every((key) => key !== null && typeof STRINGS[key] === 'string') && t('orion.stencil.name') === 'ORION', lettered.map((what, k) => (worn[k] ? `"${STRINGS[worn[k]]}"` : what)).join(', '));
  check('[S4.4] and none is an assistant\'s stock phrase', spoken.every(([, text]) => !/how can i help|happy to help|as an ai|i'm sorry|certainly!|great question/i.test(text)));

  // Every state the story can be in with the power back: each beat, with every set of rooms a player could have seen by then.
  const LIT = BEAT_ORDER.flatMap((beat) => seenBy(beat).map((rooms) => ({ beat, rooms, known: { reached: (other) => reached(beat, other), seen: new Set(rooms) } })));
  const DARK = BEAT_ORDER.filter((beat) => !reached(beat, 'doorA')).flatMap((beat) => [[], ['watch'], ['watch', 'watchPass', 'commons', 'electrical']].map((rooms) => ({ beat, rooms, known: { reached: (other) => reached(beat, other), seen: new Set(rooms) } })));
  const states = [...DARK, ...LIT];
  // The two about a shut door in the way are said only beside one, and heard there below.
  const AT_A_DOOR = ['orion.way.shut', 'orion.door.wait'];
  const leaks = new Set();
  let early = 0;
  for (const { beat, known } of states) {
    const named = places.filter((place) => ZONE_IDS.some((id) => PLACE_NAMES[id] === place && known.seen.has(id)));
    for (const key of all) {
      if (!allowed(key, known)) continue;
      if (!known.reached('doorA')) early++;
      if (AT_A_DOOR.includes(key)) continue;
      for (const place of STRINGS[key].includes('{place}') ? named : [null]) for (const what of leaksOf(t(key, { n: '12', way: 'aft', place: place ? t(place) : '' }), known)) leaks.add(`${key}${place ? ` (${place})` : ''} at ${beat}: ${what}`);
    }
  }
  check(`[S4.6a] no line may be said that names what the player has not found: ${all.length} lines in ${states.length} states of the story`, leaks.size === 0, [...leaks].slice(0, 4).join('; '));

  // And what it does say, through the mind itself, to a player at each of those states: hailed, asked for each thing on its
  // card with the map up and away, left standing about for its remarks, and led to what is next.
  const SPOTS = ZONE_IDS.map((id) => ({ room: id, at: centre(id) }));
  const deck = ship(LOCKED);
  for (const sight of SIGHTS) {
    for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
      const room = zoneAt(sight.x + dx, sight.z + dz);
      if (room && deck.gapAt(sight.x + dx, sight.z + dz) > 1) SPOTS.push({ room, at: [sight.x + dx, sight.z + dz] });
    }
  }
  const heard = new Map();
  const given = new Set();
  let visits = 0;
  /**
   * Stands the player at a spot with ORION by them: they know what the beat and `rooms` have shown them, and it has said
   * nothing yet. Gives a way to run on from there that reads each line as it comes, the room the player is in seen by then.
   */
  const meet = (sim, beat, rooms, { room, at: [x, z] }, { awake = true, met = true } = {}) => {
    const seen = new Set(rooms);
    const [dx, dz] = [[2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2]].find(([bx, bz]) => zoneAt(x + bx, z + bz) === room && deck.parkable(x + bx, z + bz)) ?? [0, 0];
    Object.assign(sim.s, { px: x, pz: z, map: true, known: { reached: (other) => reached(beat, other), seen } });
    sim.aim(goalAt(beat, rooms));
    sim.lines.said.clear();
    sim.mind.place(x + dx, z + dz, 0, awake, met);
    let read = sim.said.length;
    visits++;
    const listen = () => {
      const zone = zoneAt(sim.s.px, sim.s.pz);
      if (zone) seen.add(zone);
      for (; read < sim.said.length; read++) {
        const { key, text } = sim.said[read];
        heard.set(key, (heard.get(key) ?? 0) + 1);
        for (const what of leaksOf(text, sim.s.known)) given.add(`"${text}" at ${beat} in ${zone}, not seen ${ZONE_IDS.filter((id) => !seen.has(id)).join(', ') || 'nothing'}: ${what}`);
      }
    };
    return (seconds, each, until) => sim.run(seconds, each, () => (listen(), until?.() ?? false), 0.1);
  };
  /** The player does something, and what it says to that has its time. */
  const talk = (sim, go, does) => {
    const n = sim.said.length;
    does();
    go(12, undefined, () => sim.said.length > n && sim.time >= sim.upUntil);
  };
  const lead = (sim, go) => {
    sim.ask('lead');
    sim.send(sim.s.gx, sim.s.gz);
    const n = sim.modes.length;
    go(120, (dt) => follows(sim, dt, true), () => sim.mind.mode === 'idle' && sim.modes.slice(n).includes('showing'));
    go(6);
  };
  const sims = Object.fromEntries(BEAT_ORDER.map((beat) => [beat, new Sim({ open: openAt(beat) })]));
  const visit = (beat, rooms, spot) => {
    const sim = sims[beat];
    const go = meet(sim, beat, rooms, spot);
    const began = sim.time;
    go(0.3);
    talk(sim, go, () => sim.mind.hail(sim.s));
    talk(sim, go, () => sim.ask('way'));
    sim.s.map = false;
    talk(sim, go, () => sim.ask('way'));
    sim.s.map = true;
    talk(sim, go, () => sim.ask('with'));
    talk(sim, go, () => sim.ask('stay'));
    talk(sim, go, () => sim.mind.hail(sim.s));
    sim.mind.leave();
    // Its first remark is due within this long of its being stood there.
    go(Math.max(0, began + 0.65 * ORION.REMARK_GAP - sim.time));
    lead(sim, go);
    talk(sim, go, () => sim.ask('way'));
  };
  // Every state, the player each time in another of the rooms they know; and at every beat every spot, to a player who has seen the least there is to see on the way there.
  LIT.forEach(({ beat, rooms }, i) => {
    const known = SPOTS.filter((spot) => rooms.includes(spot.room));
    visit(beat, rooms, known[i % known.length]);
  });
  const least = (beat, room) => LIT.filter((state) => state.beat === beat && state.rooms.includes(room)).sort((a, b) => a.rooms.length - b.rooms.length)[0]?.rooms;
  for (const beat of BEAT_ORDER) for (const spot of SPOTS) if (least(beat, spot.room)) visit(beat, least(beat, spot.room), spot);
  // What it says of its own to that player: waking, waiting for one who does not come along or who stands in its way, offering a lead to one who wanders; and to what it is seldom asked.
  for (const beat of BEAT_ORDER.filter((b) => reached(b, 'doorA'))) {
    const sim = sims[beat];
    const rooms = least(beat, 'watch');
    const go = (options) => meet(sim, beat, rooms, SPOTS[0], options);
    go({ awake: false, met: false })(20);
    for (let k = 0; k < ORION_LINES.leadWait.length; k++) {
      const on = go();
      on(0.3);
      sim.ask('lead');
      on(ORION.WAIT_LINE_GAP + 5);
    }
    for (let k = 0; k < ORION_LINES.lost.length; k++) {
      const on = go();
      on(ORION.LOST_COOLDOWN);
      let way = 1;
      on(2 * ORION.LOST_WALK, (dt) => {
        if (Math.abs(sim.s.pz - SPOTS[0].at[1] + way * 3.8 * dt) > 3) way = -way;
        sim.s.pz += way * 3.8 * dt;
      }, () => ORION_LINES.lost.includes(sim.said[sim.said.length - 1].key));
      on(5);
    }
    // Led by it out of the room, they walk to the doorway and stand in it.
    const out = PORTALS.find((p) => p.low === SPOTS[0].room);
    const doorway = out.axis === 'z' ? [out.centre, out.at] : [out.at, out.centre];
    for (let k = 0; k < ORION_LINES.leadBarred.length; k++) {
      const led = go();
      const n = sim.said.length;
      led(0.3);
      sim.ask('lead');
      led(ORION.WAIT_LINE_GAP + 10, (dt) => {
        const [dx, dz] = [doorway[0] - sim.s.px, doorway[1] - sim.s.pz];
        const left = Math.hypot(dx, dz);
        const step = left > 0 ? Math.min(1, (3.8 * dt) / left) : 0;
        sim.s.px += dx * step;
        sim.s.pz += dz * step;
      }, () => sim.said.slice(n).some((l) => ORION_LINES.leadBarred.includes(l.key)));
      led(5);
    }
    const on = go();
    on(0.3);
    const route = sim.nav.route;
    sim.nav.route = () => false;
    talk(sim, on, () => sim.ask('way'));
    sim.nav.route = route;
    // A thing to lead to that it has no line of its own for. The game has none while the frame is awake (the power board is done with by then): its plain line stands by for one.
    sim.aim({ goal: 'board', stand: { x: 0, z: -3 }, thing: { x: 0, z: -4.8 } });
    lead(sim, on);
    sim.s.goal = 'none';
    talk(sim, on, () => sim.ask('way'));
  }
  // A door in the way that is still shut: the one just unlocked, as it opens.
  for (const [beat, room] of [['flightSeat', 'portPassage'], ['pilot', 'foreCorridor']]) {
    const sim = new Sim({ open: openAt(BEAT_ORDER[BEAT_ORDER.indexOf(beat) - 1]) });
    const rooms = LIT.filter((state) => state.beat === beat && state.rooms.includes(room) && !state.rooms.includes(beat === 'pilot' ? 'bridge' : 'turret'))[0].rooms;
    const go = meet(sim, beat, rooms, { room, at: centre(room) });
    go(0.3);
    talk(sim, go, () => sim.ask('way'));
    sim.ask('lead');
    go(30);
  }
  const unheard = all.filter((key) => !heard.has(key));
  check(`[S4.6a] by every road it speaks, it tells no player what they have not found: ${[...heard.values()].reduce((sum, n) => sum + n, 0)} lines said in ${visits} meetings, over the ${LIT.length} states with the power back`, given.size === 0, [...given].slice(0, 3).join(' | '));
  check('[S4.6a] and between them those meetings had every line it has, the plain one for a thing it has no line for among them', unheard.length === 0, unheard.length ? `never said: ${unheard.join(', ')}` : `${heard.size} lines`);

  // The list of secrets is held to the story: each of the game's own lines that tells the player something would be a leak
  // from the frame a beat, or a room, before they hear it; and is none once they have, unless it is one for the game alone to say.
  const unlisted = [];
  const strict = [];
  for (const [key, beat, room] of TOLD) {
    const text = t(key);
    const by = (at, without) => ({ reached: (other) => reached(at, other), seen: new Set([...reachable('watch', openAt(at))].filter((id) => id !== without)) });
    const last = beat === null ? 'pilot' : room ? beat : BEAT_ORDER[BEAT_ORDER.indexOf(beat) - 1];
    if (leaksOf(text, by(last, room)).length === 0) unlisted.push(`"${text}" ${beat === null ? 'ever' : room ? `with the ${room} not seen` : `at ${last}`}`);
    if (beat !== null && leaksOf(text, by(beat)).length > 0) strict.push(`"${text}" at ${beat}: ${leaksOf(text, by(beat)).join(', ')}`);
  }
  // The same told in other words, at the first door of the story.
  const OTHER_WORDS = ['The flight bay is locked. So is the bridge.', 'Someone cut that lock\'s power by hand.', 'Stand still five minutes and something will hit us.', 'After the flight bay, the bridge. Then we go home.', 'Sealed doors stay sealed. I have asked them nicely.'];
  for (const text of OTHER_WORDS) if (leaksOf(text, LIT[0].known).length === 0) unlisted.push(`"${text}" at ${LIT[0].beat}`);
  check(`[S4.6b] the list of secrets knows this story: said by the frame, each of ${TOLD.length} of the game's own lines would be a leak before the player has heard it, and none after; and so would ${OTHER_WORDS.length} in other words`, unlisted.length + strict.length === 0, [...unlisted.map((line) => `let by: ${line}`), ...strict.map((line) => `too strict: ${line}`)].slice(0, 5).join(' | '));
  // Its word on setting off comes before it has looked for the way, and is the same for a few steps as for the length of the ship:
  // it may claim no distance it has not measured, nor to know the deck where its own remark is that it is guessing.
  const claims = [];
  const setOff = new Map();
  for (const from of ['driveCore', 'bridge']) {
    for (let k = 0; k < ORION_LINES.leadGo.length; k++) {
      const [x, z] = centre(from);
      const sim = new Sim({ at: [x, z, 0], player: [x + 2.2, z] });
      sim.aim(GOALS.helmSeat());
      sim.run(0.3);
      for (let turn = 0; turn < k; turn++) sim.lines.hear(sim.lines.next('leadGo'));
      sim.ask('lead');
      sim.run(ORION.HOLD_SECONDS + 1);
      const line = sim.said.find((l) => ORION_LINES.leadGo.includes(l.key));
      const metres = sim.nav.distance(x, z, sim.s.gx, sim.s.gz);
      setOff.set(line.key, [...(setOff.get(line.key) ?? []), metres]);
      if (/\b(far|near(by|ly)?|close|short|long|quick(ly)?|soon|just|almost|next|round the|there|metres?|steps?|rooms?|doors?|minutes?|moments?|seconds?|times|measured?|count(ed)?|exactly|one|two|three|four|five|ten|hundred|thousand|know|knew|every|always|walked|been)\b/i.test(line.text)) claims.push(`"${line.text}" on setting off for a place ${metres.toFixed(0)} m away`);
    }
  }
  const ways = [...setOff.values()];
  check(`[S4.5] none of the lines it sets off to lead with has a word of how far it is, how long, or how well it knows the way, which it has not looked at yet: ${ORION_LINES.leadGo.length} lines, each heard on a short way and a long one`, ways.length === ORION_LINES.leadGo.length && ways.every((of) => Math.max(...of) > 60 && Math.min(...of) < 10) && claims.length === 0, claims.length ? claims.join('; ') : `${Math.min(...ways.flat()).toFixed(0)} m to ${Math.max(...ways.flat()).toFixed(0)} m`);
  // Led to every thing the story has them do, from the Flight Bay's door to the helm; and then to one box three times over.
  const again = [];
  let leads = 0;
  for (const seed of [3, 4, 5]) {
    const sim = new Sim({ open: [], at: [-25, 14, 0], player: [-22, 14], seed });
    /** Leads the player to a thing, and gives what it says on getting there. */
    const arriving = (beat, goal) => {
      for (const id of openAt(beat)) if (!sim.open.includes(id)) sim.unlock(id);
      sim.s.known = { reached: (other) => reached(beat, other), seen: new Set(ZONE_IDS) };
      sim.aim(goal);
      sim.run(5);
      const n = sim.said.length;
      lead(sim, (seconds, each, until) => sim.run(seconds, each, until, 0.1));
      leads++;
      return sim.said.slice(n).filter((l) => Object.values(ARRIVAL_LINES).flat().includes(l.key)).map((l) => l.text).join(' and ');
    };
    const story = ['doorA', 'bypassA', 'flightSeat', 'doorB', 'bypassB', 'pilot'].map((beat) => arriving(beat, goalAt(beat, ['portPassage'])));
    const box = [1, 2, 3].map(() => arriving('pilot', GOALS.turretBox()));
    for (const [where, texts] of [['from the first door to the helm', story], ['to one box, three times over', box]]) {
      const said = texts.filter((text, k) => text === '' || texts.indexOf(text) < k);
      if (said.length) again.push(`${where}: ${said.map((text) => (text ? `"${text}" again` : 'nothing')).join(', ')}`);
    }
  }
  check(`[S4.3] led through the whole story it says no line on arriving that it has said before, nor led to one thing three times over: ${leads} leads`, leads === 27 && again.length === 0, again.slice(0, 2).join(' | '));
  check('[S5.8] before the lights are back it has no line at all', early === 0);
  check('[S4.6b] no line touches what the story keeps for later', spoken.every(([, text]) => !NEVER.test(text)), spoken.filter(([, text]) => NEVER.test(text)).map(([k]) => k).join(', '));
  const roomLeaks = [];
  const lines = new OrionLines(stream(1));
  for (const { beat, known } of states) {
    for (const id of ZONE_IDS) {
      if (lines.room(id, known) !== null && !known.seen.has(id)) roomLeaks.push(`${id} at ${beat}`);
      if (lines.place(id, known) !== null && !known.seen.has(id)) roomLeaks.push(`the name of ${id} at ${beat}`);
    }
    for (const kind of Object.keys(ARRIVAL_LINES)) if (!allowed(lines.arrival(kind, known), known) && known.reached('doorA')) roomLeaks.push(`arriving at a ${kind} at ${beat}`);
  }
  check('[S4.6a] a room is neither explained nor named in directions before the player has seen it', roomLeaks.length === 0, roomLeaks.slice(0, 4).join('; '));
  check('[S3.3] every room and passage has a line for what it is for, in the game\'s own name for it', ZONE_IDS.every((id) => ROOM_LINES[id] && PLACE_NAMES[id] && (ZONES[id].kind !== 'room' || t(ROOM_LINES[id]).toLowerCase().includes(t(PLACE_NAMES[id]).toLowerCase().replace(/^the /, '')))));
  const once = new OrionLines(stream(4));
  check('[S4.3] a line said once is not offered again', once.due('orion.note.column', everything) && once.use('orion.note.column') === 'orion.note.column' && !once.due('orion.note.column', everything) && once.room('commons', everything) === 'orion.room.commons' && once.use('orion.room.commons') && once.room('commons', everything) === null);
  // The list of secrets says what it was written from: each of those must be there to check it against.
  const sources = [...new Set([...readFileSync(new URL('./lib/orion-secrets.mjs', import.meta.url), 'utf8').matchAll(/\b(?:docs|src|tools)\/[\w./-]*\.\w+/g)].map((m) => m[0]))];
  const gone = sources.filter((file) => !existsSync(new URL(`../${file}`, import.meta.url)));
  check('[S4.6a] every file the list of secrets says it is written from is in the repository', sources.length > 0 && gone.length === 0, gone.length ? `not there: ${gone.join(', ')}` : `${sources.length} files named`);
}

// ------------------------------------------------- the checklist and the checks, held together
if (PART === 1) {
  const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
  const cited = (file) => new Set([...read(file).matchAll(/check\(\s*[`'"]\[([A-Za-z0-9.]+)\]/g)].map((m) => m[1]));
  const tests = { N: cited('./test-orion.mjs'), B: cited('./test-orion-flow.mjs') };
  const rows = new Map(read('../docs/ORION_CHECKLIST.md').split('\n').map((line) => line.split('|').map((cell) => cell.trim())).filter((cells) => cells.length === 6 && /^[A-Z][A-Za-z0-9.]*\d[a-z]?$/.test(cells[1])).map((cells) => [cells[1], cells[4]]));
  const wrong = [];
  for (const kind of ['N', 'B']) for (const id of tests[kind]) if (!rows.has(id)) wrong.push(`[${id}] is on a check and is no row`);
  for (const kind of ['N', 'B']) for (const id of tests[kind]) if (rows.has(id) && !new RegExp(`(^|;)\\s*${kind}( as |\\s*(;|$))`).test(rows.get(id))) wrong.push(`${id} has checks in the ${kind === 'N' ? 'Node' : 'browser'} test and does not say so`);
  for (const [id, shown] of rows) {
    if (!shown) wrong.push(`${id} is shown by nothing`);
    for (const how of shown.split(';').map((part) => part.trim()).filter(Boolean)) {
      const test = /^([NB])(?: as (.+))?$/.exec(how);
      const seen = /^S (.+)$/.exec(how);
      if (test) for (const of of (test[2] ?? id).split(',').map((part) => part.trim())) tests[test[1]].has(of) || wrong.push(`${id}: no check is marked [${of}] in the ${test[1] === 'N' ? 'Node' : 'browser'} test`);
      else if (seen) for (const name of seen[1].split(',').map((part) => part.trim())) existsSync(new URL(`../docs/screens/orion/${name}`, import.meta.url)) || wrong.push(`${id}: no picture ${name}`);
      else if (!/^(P|R|H|rows)$/.test(how)) wrong.push(`${id}: "${how}" is no way of showing anything`);
    }
  }
  if ([...rows.values()].some((shown) => /(^|;)\s*P\s*(;|$)/.test(shown)) && !read('../docs/PERF_LOG.md').includes('perf-orion')) wrong.push('rows are shown by P, and docs/PERF_LOG.md has no numbers of tools/perf-orion.mjs');
  check('every check here and in the browser test is marked with a row of docs/ORION_CHECKLIST.md, and every test and picture a row names is there', rows.size > 100 && wrong.length === 0, wrong.length ? wrong.slice(0, 6).join('; ') : `${rows.size} rows, ${tests.N.size} ids on Node checks, ${tests.B.size} on browser checks`);
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
