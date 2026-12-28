/**
 * How ORION finds its way about the ship. Nothing here is drawn by hand: the rooms and the openings
 * between them are the ship's own (ship/interior/shipLayout.ts), the solid things are the player's
 * colliders, and a locked door counts as open only while the game says so. A door that opens by itself
 * is never in the way: it parts for the frame as it does for the player (Orion.ts).
 *
 * A way is found in two parts. Which rooms to go through, and by which openings, comes from the
 * rooms and openings alone; a shut door is never one of them. How to cross each room comes from a
 * grid laid over the deck, each square knowing how far it is from the nearest solid thing, so the
 * way keeps its distance from walls and furniture and goes through a doorway on its centre line.
 *
 * No imports, so tools/test-orion-walk.mjs loads it straight into Node; the numbers come in as the ORION
 * table (content/tuning.ts). Once built, nothing here allocates.
 */
import type { ORION } from '../../content/tuning';
import type { Portal, Zone } from '../interior/shipLayout';

/** The ORION table, or one like it with other numbers: the guide trail's is the player's body (ship/guide/route.ts). */
export type NavConfig = { readonly [K in keyof typeof ORION]: (typeof ORION)[K] extends number ? number : (typeof ORION)[K] };

/** A solid thing's box: the shape of a collider's `box`. */
export interface NavBox {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

/** How far a point is from the line between two others. */
function offLine(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const lx = bx - ax;
  const lz = bz - az;
  const along = lx * lx + lz * lz;
  const t = along > 0 ? Math.min(1, Math.max(0, ((x - ax) * lx + (z - az) * lz) / along)) : 0;
  return Math.hypot(x - ax - lx * t, z - az - lz * t);
}

/** Whether the line from a to b crosses the line from c to d. */
function crossing(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number): boolean {
  const c = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  const d = (bx - ax) * (dz - az) - (bz - az) * (dx - ax);
  const a = (dx - cx) * (az - cz) - (dz - cz) * (ax - cx);
  const b = (dx - cx) * (bz - cz) - (dz - cz) * (bx - cx);
  return c * d < 0 && a * b < 0;
}

/** Whether the line from (a0, a1) to (b0, b1) is within `half` of `centre` where it crosses the face of a wall at `face`. A face it does not reach is no bar to it. */
function inside(a0: number, a1: number, b0: number, b1: number, face: number, centre: number, half: number): boolean {
  return (a0 - face) * (b0 - face) > 0 || Math.abs(a1 + ((b1 - a1) * (face - a0)) / (b0 - a0) - centre) <= half;
}

/** A way across the deck. */
export interface NavPath {
  /** Its corners in order, x then z. */
  points: Float32Array;
  count: number;
  /** Its length in metres. */
  length: number;
  /** The openings it goes through, in order, as places in the ship's list of them. */
  doors: Int8Array;
  doorCount: number;
  /** The shut door it stops beside, as a place in that list, or -1 when it goes all the way. */
  shut: number;
  /** For each corner, whether it is one of the gentle ones a sharper corner was rounded into (`ease`): 1 where that arc begins, 2 at its middle and its end. */
  eased: Uint8Array;
}

export function navPath(): NavPath {
  return { points: new Float32Array(2 * MAX_POINTS), count: 0, length: 0, doors: new Int8Array(MAX_DOORS), doorCount: 0, shut: -1, eased: new Uint8Array(MAX_POINTS) };
}

const MAX_POINTS = 96;
const MAX_DOORS = 24;
const SIGHT_STEP = 0.1;
const KEEP_MOUTH = 1;
const KEEP_POINT = 2;
const KEEP_LANE = 4;
/** For `nearest`: a square of any piece of clear deck, or of one a doorway can be lined up for from. */
const ANY = -1;
const LEADS = -2;

export class OrionNav {
  readonly cfg: NavConfig;
  readonly zones: readonly Zone[];
  readonly portals: readonly Portal[];
  /** The grid: its corner, its size in squares, and a square's side. */
  readonly x0: number;
  readonly z0: number;
  readonly nx: number;
  readonly nz: number;
  readonly cell: number;

  /** Which room each square is in (a place in `zones`), or -1. */
  private readonly room: Int8Array;
  /** How far each square's middle is from the nearest solid thing, up to a little over `CLEAR`. */
  private readonly gap: Float32Array;
  /** The same with only what never moves in it, once that has been read (`settle`). */
  private still: Float32Array | null = null;
  /**
   * The piece of its room's clear deck (`CLEAR_TIGHT`) each square is part of: its squares can all be
   * walked between, and it goes by the first of them. -1 for a square that is not clear.
   */
  private readonly piece: Int32Array;
  /** The same for deck with `CLEAR` on it. */
  private readonly roomy: Int32Array;
  /** For each piece, by its first square, whether an opening's line-up point is on it. */
  private readonly leads: Uint8Array;
  /** Squares it should not stand about on. */
  private readonly keep: Uint8Array;
  /** Each opening: the rooms either side, whether it can be gone through now, and whether it ever can. */
  private readonly low: Int8Array;
  private readonly high: Int8Array;
  private readonly open: Uint8Array;
  private readonly opens: Uint8Array;
  /** Each opening's centre, and on each side where to line up for it and where to wait beside it: x then z, low side then high. */
  private readonly centre: Float32Array;
  private readonly lineup: Float32Array;
  /** The piece each line-up point is on, low side then high. */
  private readonly lined: Int32Array;
  private readonly beside: Float32Array;

  private readonly cost: Float32Array;
  private readonly came: Int32Array;
  private readonly mark: Uint32Array;
  private readonly heap: Int32Array;
  /** Where in the heap each square is, or -1 once it has been taken off it. */
  private readonly slot: Int32Array;
  private readonly rank: Float32Array;
  private readonly trail: Int32Array;
  private stamp = 0;
  private heaped = 0;

  private readonly reach: Float32Array;
  private readonly prior: Int16Array;
  private readonly settled: Uint8Array;
  private readonly chain: Int16Array;

  /** The place `nearest` found, and the piece of clear deck it is on. */
  private readonly found = { x: 0, z: 0 };
  private foundOn = -1;
  private readonly rounded = new Float32Array(2 * MAX_POINTS);
  /** The gaps of the squares about someone stood on the deck for `round`, as they are without them. */
  private readonly held: Float32Array;

  constructor(cfg: NavConfig, zones: readonly Zone[], portals: readonly Portal[], zoneAt: (x: number, z: number) => string | null) {
    this.cfg = cfg;
    this.zones = zones;
    this.portals = portals;
    this.cell = cfg.CELL;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const r of zones) {
      x0 = Math.min(x0, r.x0);
      x1 = Math.max(x1, r.x1);
      z0 = Math.min(z0, r.z0);
      z1 = Math.max(z1, r.z1);
    }
    this.x0 = x0;
    this.z0 = z0;
    this.nx = Math.ceil((x1 - x0) / this.cell);
    this.nz = Math.ceil((z1 - z0) / this.cell);
    const n = this.nx * this.nz;
    this.room = new Int8Array(n);
    this.gap = new Float32Array(n);
    this.piece = new Int32Array(n);
    this.roomy = new Int32Array(n);
    this.leads = new Uint8Array(n);
    this.keep = new Uint8Array(n);
    this.cost = new Float32Array(n);
    this.came = new Int32Array(n);
    this.mark = new Uint32Array(n);
    this.heap = new Int32Array(n);
    this.slot = new Int32Array(n);
    this.rank = new Float32Array(n);
    this.trail = new Int32Array(n);
    const across = 2 * Math.ceil((cfg.PASS - cfg.CLEAR_TIGHT + cfg.CLEAR + this.cell) / this.cell) + 2;
    this.held = new Float32Array(across * across);

    const index = new Map<string, number>();
    zones.forEach((r, i) => index.set(r.id, i));
    for (let j = 0; j < this.nz; j++) {
      for (let i = 0; i < this.nx; i++) {
        const id = zoneAt(this.cx(i), this.cz(j));
        this.room[j * this.nx + i] = id === null ? -1 : (index.get(id) ?? -1);
      }
    }

    const p = portals.length;
    this.low = new Int8Array(p);
    this.high = new Int8Array(p);
    this.open = new Uint8Array(p);
    this.opens = new Uint8Array(p);
    this.centre = new Float32Array(2 * p);
    this.lineup = new Float32Array(4 * p);
    this.lined = new Int32Array(2 * p);
    this.beside = new Float32Array(4 * p);
    portals.forEach((q, i) => {
      this.low[i] = q.low === null ? -1 : (index.get(q.low) ?? -1);
      this.high[i] = q.high === null ? -1 : (index.get(q.high) ?? -1);
      this.opens[i] = this.low[i] < 0 || this.high[i] < 0 ? 0 : 1;
      this.open[i] = this.opens[i] === 1 && q.kind !== 'locked' ? 1 : 0;
      this.centre[2 * i] = q.axis === 'z' ? q.centre : q.at;
      this.centre[2 * i + 1] = q.axis === 'z' ? q.at : q.centre;
    });
    const states = 2 * p + 2;
    this.reach = new Float32Array(states);
    this.prior = new Int16Array(states);
    this.settled = new Uint8Array(states);
    this.chain = new Int16Array(states);
  }

  private cx(i: number): number {
    return this.x0 + (i + 0.5) * this.cell;
  }

  private cz(j: number): number {
    return this.z0 + (j + 0.5) * this.cell;
  }

  private at(x: number, z: number): number {
    const i = Math.floor((x - this.x0) / this.cell);
    const j = Math.floor((z - this.z0) / this.cell);
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i;
  }

  /** The room a point is in, as a place in `zones`, or -1. */
  roomAt(x: number, z: number): number {
    const c = this.at(x, z);
    return c < 0 ? -1 : this.room[c];
  }

  /** How far a point is from the nearest solid thing: read between the squares' middles. 0 off the deck. */
  gapAt(x: number, z: number): number {
    const u = (x - this.x0) / this.cell - 0.5;
    const v = (z - this.z0) / this.cell - 0.5;
    const i = Math.floor(u);
    const j = Math.floor(v);
    if (i < 0 || j < 0 || i >= this.nx - 1 || j >= this.nz - 1) return 0;
    const c = j * this.nx + i;
    const g = this.gap;
    if (this.room[c] < 0 || this.room[c + 1] < 0 || this.room[c + this.nx] < 0 || this.room[c + this.nx + 1] < 0) {
      const near = this.at(x, z);
      return near < 0 || this.room[near] < 0 ? 0 : Math.min(g[near], this.cell / 2);
    }
    const a = u - i;
    const b = v - j;
    return (g[c] * (1 - a) + g[c + 1] * a) * (1 - b) + (g[c + this.nx] * (1 - a) + g[c + this.nx + 1] * a) * b;
  }

  /** Says whether a door stands open. True if that changed anything: the deck then wants building again. */
  setOpen(id: string, open: boolean): boolean {
    const i = this.portals.findIndex((q) => q.id === id);
    if (i < 0 || this.opens[i] === 0 || this.portals[i].kind !== 'locked') return false;
    const now = open ? 1 : 0;
    if (this.open[i] === now) return false;
    this.open[i] = now;
    return true;
  }

  /** Whether a point is in a doorway: between its posts, or within a step of it on either side. */
  inDoorway(x: number, z: number): boolean {
    for (const p of this.portals) {
      const across = p.axis === 'z' ? z - p.at : x - p.at;
      const along = p.axis === 'z' ? x - p.centre : z - p.centre;
      if (Math.abs(across) < this.cfg.DOORWAY && Math.abs(along) < p.width / 2 + this.cfg.MOUTH_SIDE) return true;
    }
    return false;
  }

  /** Shuts an opening off, or clears it again: a bulkhead down in it. Nobody goes and waits by one, as by a door. True as `setOpen` is. */
  seal(id: string, shut: boolean): boolean {
    const i = this.portals.findIndex((q) => q.id === id);
    if (i < 0 || this.low[i] < 0 || this.high[i] < 0) return false;
    const opens = shut ? 0 : 1;
    if (this.opens[i] === opens) return false;
    this.opens[i] = opens;
    this.open[i] = opens === 1 && this.portals[i].kind !== 'locked' ? 1 : 0;
    return true;
  }

  isOpen(portal: number): boolean {
    return this.open[portal] === 1;
  }

  /**
   * Reads what never moves, once: more than a thousand walls and pieces of furniture. `build` then starts
   * from it, and reading the deck again as a door opens is only the doors' work.
   */
  settle(solids: readonly { box: NavBox }[]): void {
    this.gap.fill(this.cfg.CLEAR + this.cell);
    this.stand(solids);
    this.still = this.gap.slice();
  }

  /** Takes each solid thing that stands in its way off the squares about it. */
  private stand(solids: readonly { box: NavBox }[]): void {
    const c = this.cfg;
    for (const s of solids) {
      const b = s.box;
      if (b.min.x > b.max.x || b.max.y <= c.STEP_OVER || b.min.y >= c.HEIGHT + c.HEADROOM) continue;
      this.solid(b.min.x, b.max.x, b.min.z, b.max.z, c.CLEAR + this.cell);
    }
  }

  /**
   * Reads the deck: everything in `solids` that stands in its way (with what `settle` was given), every
   * shut door, and the places in `clear` (x, z and a radius, three numbers each) it is to keep off when
   * it stands about.
   */
  build(solids: readonly { box: NavBox }[], clear: ArrayLike<number>): void {
    const c = this.cfg;
    const far = c.CLEAR + this.cell;
    if (this.still) this.gap.set(this.still);
    else this.gap.fill(far);
    this.stand(solids);
    this.portals.forEach((q, i) => {
      if (this.open[i] === 1) return;
      const half = q.width / 2;
      if (q.axis === 'z') this.solid(q.centre - half, q.centre + half, q.at - 0.05, q.at + 0.05, far);
      else this.solid(q.at - 0.05, q.at + 0.05, q.centre - half, q.centre + half, far);
    });
    this.pieces(c.CLEAR_TIGHT, this.piece);
    this.pieces(c.CLEAR, this.roomy);
    this.leads.fill(0);

    this.portals.forEach((q, i) => {
      for (let side = 0; side < 2; side++) {
        const zone = side === 0 ? this.low[i] : this.high[i];
        const o = 4 * i + 2 * side;
        const sign = side === 0 ? -1 : 1;
        const nxm = q.axis === 'x' ? sign : 0;
        const nzm = q.axis === 'z' ? sign : 0;
        this.lineup[o] = this.lineup[o + 1] = NaN;
        this.beside[o] = this.beside[o + 1] = NaN;
        this.lined[2 * i + side] = -1;
        if (zone < 0) continue;
        // Out from the opening along its centre line until there is room to stand.
        const px = this.centre[2 * i];
        const pz = this.centre[2 * i + 1];
        for (let pass = 0; pass < 2 && Number.isNaN(this.lineup[o]); pass++) {
          const need = pass === 0 ? c.CLEAR : c.CLEAR_TIGHT;
          for (let d = c.DOOR_LINEUP; d <= c.DOOR_LINEUP + 2.5; d += this.cell / 2) {
            const x = px + nxm * d;
            const z = pz + nzm * d;
            const on = this.pieceAt(x, z, ANY);
            if (on >= 0 && this.roomAt(x, z) === zone && this.gapAt(x, z) >= need) {
              this.lineup[o] = x;
              this.lineup[o + 1] = z;
              this.lined[2 * i + side] = on;
              this.leads[on] = 1;
              break;
            }
          }
        }
        // Beside it: along the wall, away from the door's lock box, clear of the opening.
        const along = -(q.box?.along ?? 1);
        const off = q.width / 2 + c.DOOR_BESIDE;
        for (let turn = 0; turn < 2 && Number.isNaN(this.beside[o]); turn++) {
          const way = turn === 0 ? along : -along;
          const bx = px + (q.axis === 'z' ? way * off : nxm * c.DOOR_LINEUP);
          const bz = pz + (q.axis === 'x' ? way * off : nzm * c.DOOR_LINEUP);
          if (this.nearest(bx, bz, zone, c.CLEAR_TIGHT, 1.5, -1, this.lined[2 * i + side])) {
            this.beside[o] = this.found.x;
            this.beside[o + 1] = this.found.z;
          }
        }
      }
    });

    // Where not to stand about: in the mouth of any doorway that is or may come to be walked
    // through, on the straight line between two of a room's openings, and on the places it was
    // told to keep clear. The rooms behind doors that open by themselves lead nowhere else and are
    // on nobody's way: their doorways are kept clear and the lines to them are not, or there would
    // be nowhere left to stand in the Commons.
    this.keep.fill(0);
    this.portals.forEach((q, i) => {
      const half = q.width / 2 + c.MOUTH_SIDE;
      const deep = q.kind === 'auto' ? c.MOUTH_AUTO : c.MOUTH;
      const px = this.centre[2 * i];
      const pz = this.centre[2 * i + 1];
      if (q.axis === 'z') this.flag(px - half, px + half, pz - deep, pz + deep, KEEP_MOUTH);
      else this.flag(px - deep, px + deep, pz - half, pz + half, KEEP_MOUTH);
      if (this.opens[i] === 0 || q.kind === 'auto') return;
      for (let k = i + 1; k < this.portals.length; k++) {
        if (this.opens[k] === 0 || this.portals[k].kind === 'auto') continue;
        const shared = this.low[i] === this.low[k] || this.low[i] === this.high[k] || this.high[i] === this.low[k] || this.high[i] === this.high[k];
        if (shared) this.lane(px, pz, this.centre[2 * k], this.centre[2 * k + 1], c.LANE);
      }
    });
    for (let k = 0; k + 2 < clear.length; k += 3) {
      const r = clear[k + 2];
      this.disc(clear[k], clear[k + 1], r);
    }
  }

  /** Sorts the squares with `need` clear into the pieces that can be walked between, as `search` walks, and says in `out` which each is on. */
  private pieces(need: number, out: Int32Array): void {
    const queue = this.trail;
    out.fill(-1);
    for (let first = 0; first < this.gap.length; first++) {
      const zone = this.room[first];
      if (zone < 0 || this.gap[first] < need || out[first] >= 0) continue;
      let n = 1;
      queue[0] = first;
      out[first] = first;
      for (let m = 0; m < n; m++) {
        for (let side = 0; side < 4; side++) {
          const k = this.next(queue[m], side);
          if (k < 0 || out[k] >= 0 || this.room[k] !== zone || this.gap[k] < need) continue;
          out[k] = first;
          queue[n++] = k;
        }
      }
    }
  }

  /** The square on one of a square's four sides, or -1 off the edge of the grid. */
  private next(k: number, side: number): number {
    if (side === 0) return k % this.nx === 0 ? -1 : k - 1;
    if (side === 1) return k % this.nx === this.nx - 1 ? -1 : k + 1;
    if (side === 2) return k - this.nx;
    return k + this.nx < this.gap.length ? k + this.nx : -1;
  }

  /** Whether there can be a way from one square to another with `CLEAR` all along it but at its ends: each is on, or next to, the same piece of such deck, or they are side by side. */
  private spacious(a: number, b: number): boolean {
    for (let i = 0; i <= 4; i++) {
      const u = i < 4 ? this.next(a, i) : a;
      if (u === b) return true;
      if (u < 0 || this.roomy[u] < 0) continue;
      for (let j = 0; j <= 4; j++) {
        const v = j < 4 ? this.next(b, j) : b;
        if (v >= 0 && this.roomy[v] === this.roomy[u]) return true;
      }
    }
    return false;
  }

  /** Whether a square is on the clear deck asked for: a piece, `ANY` or `LEADS`. */
  private among(k: number, piece: number): boolean {
    const on = this.piece[k];
    return on >= 0 && (piece === ANY || (piece === LEADS ? this.leads[on] === 1 : on === piece));
  }

  /** The piece of the clear deck asked for that `search` can set out on from a point, or come to it by: its square's, or that of one on a side of it. -1 for none. */
  private pieceAt(x: number, z: number, piece: number): number {
    const c = this.at(x, z);
    if (c < 0) return -1;
    if (this.among(c, piece)) return this.piece[c];
    for (let side = 0; side < 4; side++) {
      const k = this.next(c, side);
      if (k >= 0 && this.room[k] === this.room[c] && this.among(k, piece)) return this.piece[k];
    }
    return -1;
  }

  /** Lowers the gap of every square near a solid rectangle to its distance from it. */
  private solid(ax: number, bx: number, az: number, bz: number, far: number): void {
    const i0 = Math.max(0, Math.floor((ax - far - this.x0) / this.cell));
    const i1 = Math.min(this.nx - 1, Math.floor((bx + far - this.x0) / this.cell));
    const j0 = Math.max(0, Math.floor((az - far - this.z0) / this.cell));
    const j1 = Math.min(this.nz - 1, Math.floor((bz + far - this.z0) / this.cell));
    for (let j = j0; j <= j1; j++) {
      const z = this.cz(j);
      const dz = z < az ? az - z : z > bz ? z - bz : 0;
      for (let i = i0; i <= i1; i++) {
        const x = this.cx(i);
        const dx = x < ax ? ax - x : x > bx ? x - bx : 0;
        const d = Math.hypot(dx, dz);
        const k = j * this.nx + i;
        if (d < this.gap[k]) this.gap[k] = d;
      }
    }
  }

  private flag(ax: number, bx: number, az: number, bz: number, bit: number): void {
    const i0 = Math.max(0, Math.floor((ax - this.x0) / this.cell));
    const i1 = Math.min(this.nx - 1, Math.floor((bx - this.x0) / this.cell));
    const j0 = Math.max(0, Math.floor((az - this.z0) / this.cell));
    const j1 = Math.min(this.nz - 1, Math.floor((bz - this.z0) / this.cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.keep[j * this.nx + i] |= bit;
  }

  private disc(x: number, z: number, r: number): void {
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / this.cell));
    const i1 = Math.min(this.nx - 1, Math.floor((x + r - this.x0) / this.cell));
    const j0 = Math.max(0, Math.floor((z - r - this.z0) / this.cell));
    const j1 = Math.min(this.nz - 1, Math.floor((z + r - this.z0) / this.cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot(this.cx(i) - x, this.cz(j) - z) <= r) this.keep[j * this.nx + i] |= KEEP_POINT;
  }

  private lane(ax: number, az: number, bx: number, bz: number, r: number): void {
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(len / (this.cell / 2)));
    for (let s = 0; s <= steps; s++) {
      const x = ax + ((bx - ax) * s) / steps;
      const z = az + ((bz - az) * s) / steps;
      this.flag(x - r, x + r, z - r, z + r, KEEP_LANE);
    }
  }

  /**
   * Whether one place can be seen from another through the ship's walls: both in one room, or in
   * two rooms with the straight line between them going through an opening that joins the two: in
   * at one face of the wall between them and out at the other, but for a face behind either place.
   */
  sees(ax: number, az: number, bx: number, bz: number): boolean {
    const a = this.roomAt(ax, az);
    const b = this.roomAt(bx, bz);
    if (a < 0 || b < 0) return false;
    if (a === b) return true;
    for (let i = 0; i < this.portals.length; i++) {
      if (this.open[i] === 0 || !((this.low[i] === a && this.high[i] === b) || (this.low[i] === b && this.high[i] === a))) continue;
      const q = this.portals[i];
      const a0 = q.axis === 'z' ? az : ax;
      const b0 = q.axis === 'z' ? bz : bx;
      const a1 = q.axis === 'z' ? ax : az;
      const b1 = q.axis === 'z' ? bx : bz;
      const low = this.zones[this.low[i]];
      const high = this.zones[this.high[i]];
      const lowFace = q.axis === 'z' ? low.z1 : low.x1;
      const highFace = q.axis === 'z' ? high.z0 : high.x0;
      if (inside(a0, a1, b0, b1, lowFace, q.centre, q.width / 2) && inside(a0, a1, b0, b1, highFace, q.centre, q.width / 2)) return true;
    }
    return false;
  }

  /** Whether it may stand about at a point: clear deck, not in a doorway, not on a place kept clear. */
  parkable(x: number, z: number): boolean {
    const c = this.at(x, z);
    return c >= 0 && this.room[c] >= 0 && this.gap[c] >= this.cfg.CLEAR_TIGHT && (this.keep[c] & (KEEP_MOUTH | KEEP_POINT)) === 0;
  }

  /** Whether a point is on clear deck it can walk to and from: not in a pocket behind what stands about, too small to get out of. */
  joined(x: number, z: number): boolean {
    const c = this.at(x, z);
    return c >= 0 && this.among(c, LEADS);
  }

  /**
   * The nearest clear square to a point, in a room (or any, for -1), no farther than `within`; with
   * `walk`, only one the straight line to which keeps that clear of everything; with `piece`, only
   * one on that piece of clear deck, or on one that `LEADS` somewhere. Leaves it in `found`, and the
   * piece it is on in `foundOn`.
   */
  private nearest(x: number, z: number, zone: number, need: number, within: number, walk = -1, piece = ANY): boolean {
    const ci = Math.floor((x - this.x0) / this.cell);
    const cj = Math.floor((z - this.z0) / this.cell);
    const rings = Math.ceil(within / this.cell);
    let best = Infinity;
    for (let ring = 0; ring <= rings && (ring - 0.5) * this.cell < best; ring++) {
      for (let j = cj - ring; j <= cj + ring; j++) {
        if (j < 0 || j >= this.nz) continue;
        const edge = j === cj - ring || j === cj + ring;
        for (let i = ci - ring; i <= ci + ring; i += edge ? 1 : 2 * ring || 1) {
          if (i < 0 || i >= this.nx) continue;
          const k = j * this.nx + i;
          if (this.room[k] < 0 || (zone >= 0 && this.room[k] !== zone) || this.gap[k] < need || !this.among(k, piece)) continue;
          const d = Math.hypot(this.cx(i) - x, this.cz(j) - z);
          if (d < best && (walk < 0 || this.clearLine(x, z, this.cx(i), this.cz(j), walk))) {
            best = d;
            this.found.x = this.cx(i);
            this.found.z = this.cz(j);
            this.foundOn = this.piece[k];
          }
        }
      }
    }
    if (best === Infinity) return false;
    // The point itself, when it already has the room and can be walked to.
    const on = this.pieceAt(x, z, piece);
    if (on >= 0 && this.gapAt(x, z) >= need && (zone < 0 || this.roomAt(x, z) === zone)) {
      this.found.x = x;
      this.found.z = z;
      this.foundOn = on;
    }
    return true;
  }

  /** Whether the straight line between two points keeps `need` clear of everything, inside the rooms allowed (-1: any). */
  clearLine(ax: number, az: number, bx: number, bz: number, need: number, roomA = -1, roomB = -1): boolean {
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(len / SIGHT_STEP));
    for (let s = 0; s <= steps; s++) {
      const x = ax + ((bx - ax) * s) / steps;
      const z = az + ((bz - az) * s) / steps;
      if (this.gapAt(x, z) < need - 1e-3) return false;
      if (roomA >= 0) {
        const r = this.roomAt(x, z);
        if (r !== roomA && r !== roomB) return false;
      }
    }
    return true;
  }

  /**
   * The rooms and openings to go through, shortest first by the openings' centres. A state is an
   * opening and the side of it one has come out on. Leaves the openings, in order, in `chain`;
   * returns how many, or -1 for no way. With `locks`, shut doors that could open count as open.
   */
  private rooms(sx: number, sz: number, from: number, gx: number, gz: number, to: number, locks: boolean): number {
    const p = this.portals.length;
    const start = 2 * p;
    const goal = 2 * p + 1;
    this.reach.fill(Infinity);
    this.settled.fill(0);
    this.prior.fill(-1);
    this.reach[start] = 0;
    for (;;) {
      let u = -1;
      for (let s = 0; s <= goal; s++) if (this.settled[s] === 0 && this.reach[s] < Infinity && (u < 0 || this.reach[s] < this.reach[u])) u = s;
      if (u < 0) return -1;
      if (u === goal) break;
      this.settled[u] = 1;
      const here = u === start ? from : u % 2 === 0 ? this.low[u >> 1] : this.high[u >> 1];
      const ux = u === start ? sx : this.centre[2 * (u >> 1)];
      const uz = u === start ? sz : this.centre[2 * (u >> 1) + 1];
      if (here === to) {
        const d = this.reach[u] + Math.hypot(gx - ux, gz - uz);
        if (d < this.reach[goal]) {
          this.reach[goal] = d;
          this.prior[goal] = u;
        }
      }
      for (let q = 0; q < p; q++) {
        if (this.opens[q] === 0 || (this.open[q] === 0 && !locks) || (u !== start && q === u >> 1)) continue;
        const out = this.low[q] === here ? 2 * q + 1 : this.high[q] === here ? 2 * q : -1;
        if (out < 0 || this.settled[out] === 1) continue;
        const d = this.reach[u] + Math.hypot(this.centre[2 * q] - ux, this.centre[2 * q + 1] - uz);
        if (d < this.reach[out]) {
          this.reach[out] = d;
          this.prior[out] = u;
        }
      }
    }
    let n = 0;
    for (let s = this.prior[goal]; s !== start && s >= 0; s = this.prior[s]) this.chain[n++] = s;
    for (let a = 0, b = n - 1; a < b; a++, b--) {
      const t = this.chain[a];
      this.chain[a] = this.chain[b];
      this.chain[b] = t;
    }
    return n;
  }

  /** Roughly how far it is on foot between two points, by the openings' centres; Infinity when there is no way. */
  distance(ax: number, az: number, bx: number, bz: number): number {
    const from = this.roomAt(ax, az);
    const to = this.roomAt(bx, bz);
    if (from < 0 || to < 0) return Infinity;
    return this.rooms(ax, az, from, bx, bz, to, false) < 0 ? Infinity : this.reach[2 * this.portals.length + 1];
  }

  /**
   * Finds the way from one point to another and leaves it in `out`. From a point with no room for
   * the frame it first walks straight to the nearest place that has, and to a point with none, or
   * cut off from the rest of the deck, it goes as near as it can. When a shut door is in the way
   * it goes as far as a place beside that door and says which (`out.shut`). False when there is no
   * way at all; `out` is then empty.
   */
  route(sx: number, sz: number, gx: number, gz: number, out: NavPath): boolean {
    const c = this.cfg;
    out.count = 0;
    out.length = 0;
    out.doorCount = 0;
    out.shut = -1;
    out.eased.fill(0);
    if (!this.nearest(sx, sz, -1, c.CLEAR_TIGHT, c.START_FAR, c.START_WALK)) return false;
    let x = this.found.x;
    let z = this.found.z;
    let on = this.foundOn;
    // Clear deck that leads nowhere is no place to set out from, unless the goal is on it too.
    if (this.leads[on] === 0 && !(this.nearest(gx, gz, -1, c.CLEAR_TIGHT, c.START_FAR) && this.foundOn === on)) {
      if (!this.nearest(sx, sz, -1, c.CLEAR_TIGHT, c.START_FAR, c.START_WALK, LEADS)) return false;
      x = this.found.x;
      z = this.found.z;
      on = this.foundOn;
    }
    const from = this.roomAt(x, z);
    let to = this.roomAt(gx, gz);
    if (to < 0 && this.nearest(gx, gz, -1, c.CLEAR_TIGHT, 2)) to = this.roomAt(this.found.x, this.found.z);
    if (from < 0 || to < 0) return false;

    let hops = this.rooms(x, z, from, gx, gz, to, false);
    if (hops < 0) {
      hops = this.rooms(x, z, from, gx, gz, to, true);
      if (hops < 0) return false;
      for (let k = 0; k < hops; k++) {
        const q = this.chain[k] >> 1;
        if (this.open[q] === 1) continue;
        // Stop beside this door, on the side it is come to from.
        const side = this.chain[k] % 2 === 1 ? 0 : 1;
        const o = 4 * q + 2 * side;
        if (Number.isNaN(this.beside[o])) return false;
        out.shut = q;
        gx = this.beside[o];
        gz = this.beside[o + 1];
        to = side === 0 ? this.low[q] : this.high[q];
        hops = k;
        break;
      }
    }

    this.push(out, sx, sz);
    this.push(out, x, z);
    let here = from;
    for (let k = 0; k < hops; k++) {
      const q = this.chain[k] >> 1;
      const into = this.chain[k] % 2;
      const near = 4 * q + 2 * (1 - into);
      const far = 4 * q + 2 * into;
      if (Number.isNaN(this.lineup[near]) || Number.isNaN(this.lineup[far])) return this.fail(out);
      if (!this.cross(x, z, this.lineup[near], this.lineup[near + 1], here, out)) return this.fail(out);
      this.push(out, this.lineup[far], this.lineup[far + 1]);
      if (out.doorCount < MAX_DOORS) out.doors[out.doorCount++] = q;
      x = this.lineup[far];
      z = this.lineup[far + 1];
      here = into === 0 ? this.low[q] : this.high[q];
      on = this.lined[2 * q + into];
    }
    if (!this.nearest(gx, gz, to, c.CLEAR_TIGHT, c.START_FAR, -1, on)) return this.fail(out);
    if (!this.cross(x, z, this.found.x, this.found.z, here, out)) return this.fail(out);
    this.straighten(out);
    return true;
  }

  /**
   * Finds a way as `route` does and rounds it as `ease` does, round someone standing at (`px`,
   * `pz`): it keeps `PASS` off them where it keeps `CLEAR_TIGHT` off a wall, and more where it
   * has the room. False when there is no such way; `out` is then empty. Someone in the mouth of an
   * opening is not gone round: the way is straight through it, and through them, and it is for the
   * walk to stop short (OrionMind.inWay).
   */
  round(sx: number, sz: number, gx: number, gz: number, px: number, pz: number, out: NavPath): boolean {
    const c = this.cfg;
    const r = c.PASS - c.CLEAR_TIGHT;
    const far = r + c.CLEAR + this.cell;
    const i0 = Math.max(0, Math.floor((px - far - this.x0) / this.cell));
    const i1 = Math.min(this.nx - 1, Math.floor((px + far - this.x0) / this.cell));
    const j0 = Math.max(0, Math.floor((pz - far - this.z0) / this.cell));
    const j1 = Math.min(this.nz - 1, Math.floor((pz + far - this.z0) / this.cell));
    let n = 0;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * this.nx + i;
        this.held[n++] = this.gap[k];
        this.gap[k] = Math.min(this.gap[k], Math.max(0, Math.hypot(this.cx(i) - px, this.cz(j) - pz) - r));
      }
    }
    const found = this.route(sx, sz, gx, gz, out);
    if (found) this.ease(out);
    n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.gap[j * this.nx + i] = this.held[n++];
    return found;
  }

  /**
   * Rounds the corners of a way that can be taken without stopping. A corner sharper than `CORNER`
   * and no sharper than `CORNER_ROLL`, with `ROLL_LEAD` and `ROLL_SPARE` of straight way either
   * side of it and `ROLL_ROOM` to spare round it, becomes three gentle ones on the arc that leaves
   * one leg `ROLL_LEAD` short of it and joins the other as far past it. `out.eased` marks them.
   */
  ease(out: NavPath): void {
    const c = this.cfg;
    const p = out.points;
    const n = out.count;
    if (n < 3) return;
    const q = this.rounded;
    const lead = c.ROLL_LEAD;
    let m = 1;
    let taken = 0;
    q[0] = p[0];
    q[1] = p[1];
    out.eased[0] = 0;
    for (let k = 1; k < n - 1; k++) {
      const kx = p[2 * k];
      const kz = p[2 * k + 1];
      const ax = kx - p[2 * k - 2];
      const az = kz - p[2 * k - 1];
      const bx = p[2 * k + 2] - kx;
      const bz = p[2 * k + 3] - kz;
      const la = Math.hypot(ax, az);
      const lb = Math.hypot(bx, bz);
      let round = false;
      if (la - taken >= lead + c.ROLL_SPARE && lb >= lead + c.ROLL_SPARE && m + 2 + n - k <= MAX_POINTS) {
        const bend = Math.acos(Math.max(-1, Math.min(1, (ax * bx + az * bz) / (la * lb))));
        if (bend > c.CORNER && bend <= c.CORNER_ROLL) {
          const sx = kx - (ax / la) * lead;
          const sz = kz - (az / la) * lead;
          const ex = kx + (bx / lb) * lead;
          const ez = kz + (bz / lb) * lead;
          // The arc's middle: in from the corner, along the line that halves it.
          const ix = bx / lb - ax / la;
          const iz = bz / lb - az / la;
          const inside = (lead * Math.tan(bend / 4)) / Math.hypot(ix, iz);
          const mx = kx + ix * inside;
          const mz = kz + iz * inside;
          // The walk swings a little wide of an arc, most of all as it comes off it.
          const need = c.CLEAR_TIGHT + c.ROLL_ROOM;
          const past = Math.min(lead, lb - lead);
          if (this.clearLine(sx, sz, mx, mz, need) && this.clearLine(mx, mz, ex, ez, need) && this.clearLine(ex, ez, ex + (bx / lb) * past, ez + (bz / lb) * past, need)) {
            round = true;
            q[2 * m] = sx;
            q[2 * m + 1] = sz;
            q[2 * m + 2] = mx;
            q[2 * m + 3] = mz;
            q[2 * m + 4] = ex;
            q[2 * m + 5] = ez;
            out.eased[m] = 1;
            out.eased[m + 1] = out.eased[m + 2] = 2;
            m += 3;
          }
        }
      }
      taken = round ? lead : 0;
      if (round) continue;
      q[2 * m] = kx;
      q[2 * m + 1] = kz;
      out.eased[m++] = 0;
    }
    q[2 * m] = p[2 * n - 2];
    q[2 * m + 1] = p[2 * n - 1];
    out.eased[m++] = 0;
    if (m === n) return;
    out.length = 0;
    for (let k = 0; k < m; k++) {
      p[2 * k] = q[2 * k];
      p[2 * k + 1] = q[2 * k + 1];
      if (k > 0) out.length += Math.hypot(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]);
    }
    out.count = m;
  }

  private fail(out: NavPath): boolean {
    out.count = 0;
    out.length = 0;
    out.doorCount = 0;
    out.shut = -1;
    return false;
  }

  private push(out: NavPath, x: number, z: number): void {
    const n = out.count;
    if (n > 0) {
      const d = Math.hypot(x - out.points[2 * n - 2], z - out.points[2 * n - 1]);
      if (d < 1e-3) return;
      if (n >= MAX_POINTS) return;
      out.length += d;
    }
    out.points[2 * n] = x;
    out.points[2 * n + 1] = z;
    out.count = n + 1;
  }

  /** Crosses one room from a point to a point, adding the corners to `out`: with room to spare if there is a way with it, tightly if not. */
  private cross(ax: number, az: number, bx: number, bz: number, zone: number, out: NavPath): boolean {
    const c = this.cfg;
    const a = this.at(ax, az);
    const b = this.at(bx, bz);
    if (a < 0 || b < 0) return false;
    if (a === b) {
      this.push(out, bx, bz);
      return true;
    }
    let need: number = c.CLEAR;
    // Not looked for where there is none: it would take looking over the whole room to say so.
    let n = this.spacious(a, b) ? this.search(a, b, need, zone) : -1;
    if (n < 0) {
      need = c.CLEAR_TIGHT;
      n = this.search(a, b, need, zone);
    }
    if (n < 0) return false;
    // The trail runs from the far end back. Keep only the corners: from each, the farthest square in plain sight.
    let fx = ax;
    let fz = az;
    let i = n - 1;
    while (i > 0) {
      let j = 0;
      for (; j < i - 1; j++) {
        const k = this.trail[j];
        const tx = j === 0 ? bx : this.cx(k % this.nx);
        const tz = j === 0 ? bz : this.cz((k / this.nx) | 0);
        if (this.clearLine(fx, fz, tx, tz, need, zone, zone)) break;
      }
      const k = this.trail[j];
      fx = j === 0 ? bx : this.cx(k % this.nx);
      fz = j === 0 ? bz : this.cz((k / this.nx) | 0);
      this.push(out, fx, fz);
      i = j;
    }
    return true;
  }

  /**
   * Takes out any corner the way does not need: one whose neighbours are in plain sight of each
   * other with room to spare. From a start in a tight place, room to spare is as much as it has
   * there: it need not back off before it sets out.
   */
  private straighten(out: NavPath): void {
    const p = out.points;
    const from = Math.min(this.cfg.CLEAR, this.gapAt(p[0], p[1]));
    for (let i = 1; i < out.count - 1; ) {
      if (this.clearLine(p[2 * i - 2], p[2 * i - 1], p[2 * i + 2], p[2 * i + 3], i === 1 ? from : this.cfg.CLEAR)) {
        p.copyWithin(2 * i, 2 * i + 2, 2 * out.count);
        out.count--;
        if (i > 1) i--;
      } else i++;
    }
    out.length = 0;
    for (let i = 1; i < out.count; i++) out.length += Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]);
  }

  /** The shortest way over the squares of one room from `a` to `b`. Leaves it in `trail`, far end first; returns its length in squares, or -1. */
  private search(a: number, b: number, need: number, zone: number): number {
    const nx = this.nx;
    const stamp = ++this.stamp;
    const bi = b % nx;
    const bj = (b / nx) | 0;
    this.heaped = 0;
    this.cost[a] = 0;
    this.came[a] = -1;
    this.mark[a] = stamp;
    this.rank[a] = 0;
    this.lift(a);
    while (this.heaped > 0) {
      const u = this.drop();
      if (u === b) {
        let n = 0;
        for (let k = b; k >= 0; k = this.came[k]) this.trail[n++] = k;
        return n;
      }
      const ui = u % nx;
      const uj = (u / nx) | 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (di === 0 && dj === 0) continue;
          const i = ui + di;
          const j = uj + dj;
          if (i < 0 || j < 0 || i >= nx || j >= this.nz) continue;
          const v = j * nx + i;
          if (v !== b && (this.room[v] !== zone || this.gap[v] < need)) continue;
          // No cutting a corner: a diagonal needs both squares beside it.
          if (di !== 0 && dj !== 0 && (this.gap[uj * nx + i] < need || this.gap[j * nx + ui] < need)) continue;
          const g = this.cost[u] + (di !== 0 && dj !== 0 ? Math.SQRT2 : 1);
          if (this.mark[v] === stamp && g >= this.cost[v]) continue;
          const fresh = this.mark[v] !== stamp;
          this.mark[v] = stamp;
          this.cost[v] = g;
          this.came[v] = u;
          const ei = Math.abs(i - bi);
          const ej = Math.abs(j - bj);
          this.rank[v] = g + Math.max(ei, ej) + (Math.SQRT2 - 1) * Math.min(ei, ej);
          if (fresh) this.lift(v);
          else this.resift(v);
        }
      }
    }
    return -1;
  }

  private lift(v: number): void {
    this.rise(this.heaped++, v);
  }

  private resift(v: number): void {
    if (this.slot[v] < 0) this.lift(v);
    else this.rise(this.slot[v], v);
  }

  /** Puts a square in the heap at a place, or as far above it as its rank takes it. */
  private rise(i: number, v: number): void {
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (this.rank[this.heap[up]] <= this.rank[v]) break;
      this.heap[i] = this.heap[up];
      this.slot[this.heap[i]] = i;
      i = up;
    }
    this.heap[i] = v;
    this.slot[v] = i;
  }

  private drop(): number {
    const top = this.heap[0];
    const last = this.heap[--this.heaped];
    let i = 0;
    for (;;) {
      let kid = 2 * i + 1;
      if (kid >= this.heaped) break;
      if (kid + 1 < this.heaped && this.rank[this.heap[kid + 1]] < this.rank[this.heap[kid]]) kid++;
      if (this.rank[last] <= this.rank[this.heap[kid]]) break;
      this.heap[i] = this.heap[kid];
      this.slot[this.heap[i]] = i;
      i = kid;
    }
    this.heap[i] = last;
    this.slot[last] = i;
    this.slot[top] = -1;
    return top;
  }

  /**
   * A place to stand out of the way: clear deck in the room a point is in, between `near` and `far`
   * metres from it, not in a doorway's mouth, not between two doorways, not on a place kept clear,
   * and not within `off` of the line from (`ax`, `az`) to (`bx`, `bz`); nor, from a point that is
   * itself clear of that line, anywhere the straight way to which comes within `off` of it. Of
   * those, for choice one against a wall and about `want` metres away. Leaves it in `out`; false
   * when there is none.
   */
  spot(x: number, z: number, near: number, far: number, want: number, ax: number, az: number, bx: number, bz: number, off: number, out: { x: number; z: number }): boolean {
    const zone = this.roomAt(x, z);
    if (zone < 0) return false;
    const c = this.cfg;
    const clear = offLine(x, z, ax, az, bx, bz) >= off;
    const i0 = Math.max(0, Math.floor((x - far - this.x0) / this.cell));
    const i1 = Math.min(this.nx - 1, Math.floor((x + far - this.x0) / this.cell));
    const j0 = Math.max(0, Math.floor((z - far - this.z0) / this.cell));
    const j1 = Math.min(this.nz - 1, Math.floor((z + far - this.z0) / this.cell));
    let best = -Infinity;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * this.nx + i;
        if (this.room[k] !== zone || this.gap[k] < c.CLEAR || (this.keep[k] & (KEEP_MOUTH | KEEP_POINT)) !== 0 || !this.among(k, LEADS)) continue;
        const px = this.cx(i);
        const pz = this.cz(j);
        const d = Math.hypot(px - x, pz - z);
        if (d < near || d > far) continue;
        if (offLine(px, pz, ax, az, bx, bz) < off) continue;
        if (clear && (offLine(ax, az, x, z, px, pz) < off || offLine(bx, bz, x, z, px, pz) < off || crossing(x, z, px, pz, ax, az, bx, bz))) continue;
        let score = -Math.abs(d - want);
        if (this.gap[k] < c.CLEAR + this.cell * 0.9) score += c.SPOT_WALL;
        if ((this.keep[k] & KEEP_LANE) !== 0) score -= c.SPOT_LANE;
        if (score > best && this.clearLine(x, z, px, pz, 0.05, zone, zone)) {
          best = score;
          out.x = px;
          out.z = pz;
        }
      }
    }
    return best > -Infinity;
  }

  /**
   * Somewhere to stand out of the way near a point whose own room may have nowhere (a passage that
   * is all doorway): the room's best place within `far`, or else one just through the nearest of
   * its open doorways. Like `spot`, never within `off` of the line from (`ax`, `az`) to (`bx`, `bz`).
   * Leaves it in `out`; false when there is none.
   */
  refuge(x: number, z: number, far: number, ax: number, az: number, bx: number, bz: number, off: number, out: { x: number; z: number }): boolean {
    if (this.spot(x, z, 0, far, 1.5, ax, az, bx, bz, off, out)) return true;
    const zone = this.roomAt(x, z);
    if (zone < 0) return false;
    let best = Infinity;
    for (let i = 0; i < this.portals.length; i++) {
      if (!this.isOpen(i) || (this.low[i] !== zone && this.high[i] !== zone)) continue;
      const o = 4 * i + (this.low[i] === zone ? 2 : 0);
      const lx = this.lineup[o];
      const lz = this.lineup[o + 1];
      const d = Math.hypot(lx - x, lz - z);
      if (!(d < best) || !this.spot(lx, lz, 0, far, 2.5, ax, az, bx, bz, off, this.found)) continue;
      best = d;
      out.x = this.found.x;
      out.z = this.found.z;
    }
    return best < Infinity;
  }

  /** Each opening's line-up point on a side (0 low, 1 high), for the tests and the tools: NaN when there is none. */
  lineupOf(portal: number, side: number, out: { x: number; z: number }): void {
    out.x = this.lineup[4 * portal + 2 * side];
    out.z = this.lineup[4 * portal + 2 * side + 1];
  }

  /** Where it waits beside an opening on a side (0 low, 1 high): NaN when there is nowhere. */
  besideOf(portal: number, side: number, out: { x: number; z: number }): void {
    out.x = this.beside[4 * portal + 2 * side];
    out.z = this.beside[4 * portal + 2 * side + 1];
  }
}
