import { navPath } from '../guide/nav';
import type { NavPath, OrionNav } from '../guide/nav';

/**
 * Where ORION's Lantern goes (DECISIONS D-64). It keeps a few metres ahead of the player along the way to
 * what they are to do next. Left too far behind it stops and waits for them, coming back first if it cannot
 * see them; passed, it floats alongside and takes the lead again; at the objective it stands beside it. It is
 * never solid, and drifts aside and up as somebody comes at it, so it is never in a doorway's way.
 *
 * No three.js and no page: tools/test-lantern.mjs runs it in Node over the ship's own layout. The numbers
 * come in as the LANTERN table (content/tuning.ts).
 */
export interface LanternConfig {
  HEIGHT: number;
  AHEAD: number;
  LEASH: number;
  LEASH_BACK: number;
  SPEED: number;
  SPEED_CATCH: number;
  ACCEL: number;
  TURN: number;
  ASIDE: number;
  RISE: number;
  REPLAN: number;
  STUCK: number;
  FADE: number;
  BEHIND: number;
  PARK: number;
}

/** What it is about. `lead` goes ahead; `wait` holds for the player; `back` comes looking for them; `park` is at the objective; `idle` has nowhere to lead to. */
export type LanternState = 'lead' | 'wait' | 'back' | 'park' | 'idle';

export interface LanternSenses {
  /** The player: where they stand and the way they face (0 looks down -Z, positive to the left). */
  px: number;
  pz: number;
  yaw: number;
  /** Where the player is to stand for what they are to do next, and the thing itself; null with nowhere to go. */
  goal: { x: number; z: number; tx: number; tz: number } | null;
}

/** The point `d` metres along a way from its start, and how much of the way there is. */
export function along(way: NavPath, d: number, out: { x: number; z: number }): number {
  const p = way.points;
  let left = d;
  for (let i = 1; i < way.count; i++) {
    const ax = p[2 * i - 2];
    const az = p[2 * i - 1];
    const bx = p[2 * i];
    const bz = p[2 * i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (left <= len && len > 0) {
      out.x = ax + ((bx - ax) * left) / len;
      out.z = az + ((bz - az) * left) / len;
      return d;
    }
    left -= len;
  }
  out.x = p[2 * way.count - 2];
  out.z = p[2 * way.count - 1];
  return d - left;
}

/** How far along a way the point of it nearest to (x, z) is. */
export function reachedOn(way: NavPath, x: number, z: number): number {
  const p = way.points;
  let best = Infinity;
  let at = 0;
  let run = 0;
  for (let i = 1; i < way.count; i++) {
    const ax = p[2 * i - 2];
    const az = p[2 * i - 1];
    const lx = p[2 * i] - ax;
    const lz = p[2 * i + 1] - az;
    const len2 = lx * lx + lz * lz;
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * lx + (z - az) * lz) / len2)) : 0;
    const d = Math.hypot(x - ax - lx * t, z - az - lz * t);
    const len = Math.sqrt(len2);
    if (d < best) {
      best = d;
      at = run + t * len;
    }
    run += len;
  }
  return at;
}

const lengthOf = (way: NavPath): number => {
  let n = 0;
  for (let i = 1; i < way.count; i++) n += Math.hypot(way.points[2 * i] - way.points[2 * i - 2], way.points[2 * i + 1] - way.points[2 * i - 1]);
  return n;
};
const fold = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class LanternMind {
  x = 0;
  y: number;
  z = 0;
  /** The way it faces: 0 looks down +Z, as the ship's furniture does. */
  yaw = 0;
  vx = 0;
  vz = 0;
  state: LanternState = 'idle';
  /** 1 as it is, 0 gone: only while it is putting itself right after being stuck. */
  shown = 1;
  /** The locked doorways and all are read off this. */
  readonly nav: OrionNav;
  private readonly cfg: LanternConfig;
  /** The player's way to the objective, and its own to where it wants to be. */
  readonly way: NavPath = navPath();
  private readonly own: NavPath = navPath();
  private ownFor = false;
  private since = 1;
  private readonly want = { x: 0, z: 0 };
  private wayLength = 0;
  private found = false;
  private stuckFor = 0;
  private nearest = Infinity;
  private fading: 0 | -1 | 1 = 0;
  private lift = 0;
  private aside = 0;
  /** Where the player has been, every half metre or so: a place behind them is one of these. */
  private readonly been: number[] = [];
  private playerSpeed = 0;
  private lastX = NaN;
  private lastZ = NaN;
  /** Which side it is passing somebody on, kept while it does. */
  private side = 1;
  private readonly spot = { x: 0, z: 0 };
  private readonly on = { x: 0, z: 0 };

  constructor(cfg: LanternConfig, nav: OrionNav) {
    this.cfg = cfg;
    this.nav = nav;
    this.y = cfg.HEIGHT;
  }

  /** Puts it down somewhere, at rest: out of the player's sight, or behind a cover. */
  place(x: number, z: number, yaw: number): void {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.vx = this.vz = 0;
    this.stuckFor = 0;
    this.nearest = Infinity;
    this.fading = 0;
    this.shown = 1;
    this.since = 1;
  }

  /** Puts it down `AHEAD` of the player on their way, or just beside them with nowhere to go. */
  board(s: LanternSenses): void {
    this.been.length = 0;
    this.lastX = NaN;
    this.replan(s);
    const at = this.spot;
    if (this.found) along(this.way, Math.min(this.cfg.AHEAD, Math.max(0.5, this.wayLength - 0.6)), at);
    else {
      at.x = s.px - Math.sin(s.yaw - 0.5) * 2;
      at.z = s.pz - Math.cos(s.yaw - 0.5) * 2;
      if (this.nav.gapAt(at.x, at.z) < 0.3) {
        at.x = s.px;
        at.z = s.pz;
      }
    }
    this.place(at.x, at.z, Math.atan2(s.px - at.x, s.pz - at.z));
    this.state = this.found ? 'lead' : 'idle';
  }

  /** How far it is from the player. */
  distance(s: LanternSenses): number {
    return Math.hypot(this.x - s.px, this.z - s.pz);
  }

  /** The way to the objective, and its own way to where it is wanted, looked for again. */
  private replan(s: LanternSenses): void {
    this.since = 0;
    this.found = s.goal !== null && this.nav.route(s.px, s.pz, s.goal.x, s.goal.z, this.way);
    if (this.found) {
      this.nav.ease(this.way);
      this.wayLength = lengthOf(this.way);
    }
  }

  private ownWay(x: number, z: number): void {
    this.ownFor = !this.nav.clearLine(this.x, this.z, x, z, 0.16) && this.nav.route(this.x, this.z, x, z, this.own);
  }

  /** A door has opened, or the deck has otherwise changed: ways found before are no longer good. */
  changed(): void {
    this.since = 1;
  }

  step(dt: number, s: LanternSenses): void {
    const c = this.cfg;
    if (dt <= 0) return;
    if (!Number.isNaN(this.lastX)) {
      const v = Math.hypot(s.px - this.lastX, s.pz - this.lastZ) / dt;
      this.playerSpeed += (Math.min(v, 9) - this.playerSpeed) * Math.min(1, dt * 8);
    }
    const pvx = Number.isNaN(this.lastX) ? 0 : (s.px - this.lastX) / dt;
    const pvz = Number.isNaN(this.lastX) ? 0 : (s.pz - this.lastZ) / dt;
    this.lastX = s.px;
    this.lastZ = s.pz;
    const n = this.been.length;
    if (n === 0 || Math.hypot(s.px - this.been[n - 2], s.pz - this.been[n - 1]) > 0.5) {
      this.been.push(s.px, s.pz);
      if (this.been.length > 60) this.been.splice(0, 2);
    }

    if (this.fading !== 0) {
      this.shown = Math.min(1, Math.max(0, this.shown + (this.fading * dt) / c.FADE));
      if (this.shown === 0) {
        this.behind(s);
        this.fading = 1;
      } else if (this.shown === 1) this.fading = 0;
      return;
    }

    const far = this.distance(s);
    const seen = this.nav.sees(this.x, this.z, s.px, s.pz);
    this.since += dt;
    const look = this.since >= c.REPLAN;
    if (look) this.replan(s);

    // ---- what it is about
    if (s.goal === null || !this.found) this.state = 'idle';
    else if (this.state === 'wait' || this.state === 'back') {
      if (far <= c.LEASH_BACK && seen) this.state = 'lead';
      else this.state = seen && far <= c.LEASH * 1.6 ? 'wait' : 'back';
    } else if (far > c.LEASH && this.wayLength > 0) {
      // Behind it, or merely round a corner on the way it is leading: either way it holds, or comes back.
      this.state = seen ? 'wait' : 'back';
    } else this.state = this.wayLength <= c.AHEAD * 0.9 ? 'park' : 'lead';

    // ---- where that is
    const want = this.want;
    let pace = c.SPEED;
    // How fast where it wants to be is itself moving: in step with whoever it is leading.
    let lx = 0;
    let lz = 0;
    if (this.state === 'lead') {
      // From where the player is on the way by now: it was found a moment ago.
      const from = reachedOn(this.way, s.px, s.pz);
      const at = Math.min(from + c.AHEAD, this.wayLength);
      along(this.way, at, want);
      const { on } = this;
      along(this.way, from + 0.8, on);
      const f = Math.hypot(on.x - s.px, on.z - s.pz);
      const theirs = f > 0.05 ? Math.max(0, (pvx * (on.x - s.px) + pvz * (on.z - s.pz)) / f) : 0;
      if (theirs > 0 && at < this.wayLength - 0.05) {
        along(this.way, at + 0.4, on);
        const o = Math.hypot(on.x - want.x, on.z - want.z);
        if (o > 0.02) {
          lx = ((on.x - want.x) / o) * theirs;
          lz = ((on.z - want.z) / o) * theirs;
        }
      }
      // Going the other way, they are not followed: it holds where it is, on the way they have left, until they
      // are too far off or out of its sight (above), or come back to it.
      const mine = reachedOn(this.way, this.x, this.z);
      along(this.way, mine, on);
      if (mine > at + 0.25 && Math.hypot(on.x - this.x, on.z - this.z) < 1.3) {
        want.x = this.x;
        want.z = this.z;
        lx = lz = 0;
      }
      // Passed, or caught up with: quicker, until it is in front again.
      const short = Math.hypot(want.x - this.x, want.z - this.z);
      pace = Math.min(c.SPEED_CATCH, Math.max(1.2, this.playerSpeed) + short * 1.6);
    } else if (this.state === 'park') this.berth(s, want);
    else if (this.state === 'back') {
      want.x = s.px;
      want.z = s.pz;
      pace = c.SPEED;
    } else if (this.state === 'idle') {
      // Nowhere to lead: a couple of metres off the player's shoulder, and no nearer.
      if (far > 4.5 || !seen) {
        want.x = s.px;
        want.z = s.pz;
      } else {
        want.x = this.x;
        want.z = this.z;
      }
      pace = Math.min(c.SPEED, Math.max(1, this.playerSpeed + 0.6));
    } else {
      want.x = this.x;
      want.z = this.z;
    }
    if (look) this.ownWay(want.x, want.z);

    // ---- getting there: straight if it can, else by its own way
    let tx = want.x;
    let tz = want.z;
    if (this.ownFor && this.own.count > 1) {
      const next = this.spot;
      // The way was found a moment ago, from a moment ago's place: the point nearest to it now, and on.
      along(this.own, reachedOn(this.own, this.x, this.z) + 0.9, next);
      tx = next.x;
      tz = next.z;
    }
    const dx = tx - this.x;
    const dz = tz - this.z;
    const d = Math.hypot(dx, dz);
    const stop = this.state === 'back' ? 3 : 0;
    const left = Math.hypot(want.x - this.x, want.z - this.z);
    const v = d < 0.03 || (stop > 0 && left < stop && seen) ? 0 : Math.min(pace, Math.max(0.25, left - stop) * 3.2);
    let gx = (d > 0 ? (dx / d) * v : 0) + lx;
    let gz = (d > 0 ? (dz / d) * v : 0) + lz;
    const g = Math.hypot(gx, gz);
    if (g > c.SPEED_CATCH) {
      gx *= c.SPEED_CATCH / g;
      gz *= c.SPEED_CATCH / g;
    }
    const ax = gx - this.vx;
    const az = gz - this.vz;
    const a = Math.hypot(ax, az);
    const most = c.ACCEL * dt * (1 + pace * 0.25);
    const k = a > most ? most / a : 1;
    this.vx += ax * k;
    this.vz += az * k;

    // ---- aside, and up, for somebody coming at it
    const cx = this.x - s.px;
    const cz = this.z - s.pz;
    const near = Math.hypot(cx, cz);
    const pv = Math.hypot(pvx, pvz);
    const coming = near < 2.4 && (near < 0.9 || (pv > 0.6 && (cx * pvx + cz * pvz) / (near * pv) > 0.6));
    if (coming && this.aside < 0.05) {
      // The side it is already on, or the one with more room.
      const cross = pv > 0.1 ? pvx * cz - pvz * cx : -Math.sin(s.yaw) * cz + Math.cos(s.yaw) * cx;
      this.side = Math.abs(cross) > 0.08 ? Math.sign(cross) : this.side;
    }
    this.aside += ((coming ? 1 : 0) - this.aside) * Math.min(1, dt * 6);
    this.lift += ((near < 1.5 || coming ? 1 : 0) - this.lift) * Math.min(1, dt * 5);
    let sx = 0;
    let sz = 0;
    if (this.aside > 0.02) {
      const ux = pv > 0.3 ? pvx / pv : -Math.sin(s.yaw);
      const uz = pv > 0.3 ? pvz / pv : -Math.cos(s.yaw);
      // How far off the player's own line it is now, on its side of it.
      const off = (ux * cz - uz * cx) * this.side;
      const push = Math.max(0, c.ASIDE - off) * 4.5 * this.aside;
      sx = -uz * this.side * push;
      sz = ux * this.side * push;
    }
    let nx = this.x + (this.vx + sx) * dt;
    let nz = this.z + (this.vz + sz) * dt;
    // Off the walls: it takes what of the step it can.
    const room = (x: number, z: number): boolean => this.nav.gapAt(x, z) > 0.12;
    if (!room(nx, nz)) {
      if (room(nx, this.z)) nz = this.z;
      else if (room(this.x, nz)) nx = this.x;
      else if (room(this.x + this.vx * dt, this.z + this.vz * dt)) {
        nx = this.x + this.vx * dt;
        nz = this.z + this.vz * dt;
      } else if (room(this.x, this.z)) {
        nx = this.x;
        nz = this.z;
        this.vx *= 0.5;
        this.vz *= 0.5;
      }
    }
    // What it did, not what it meant to: pushing at a wall is standing still.
    const went = Math.hypot(nx - this.x, nz - this.z) / dt;
    this.x = nx;
    this.z = nz;
    this.y = c.HEIGHT + c.RISE * this.lift;

    // ---- which way it faces: where it is going, or the player
    const moving = Math.hypot(this.vx, this.vz);
    const ahead = this.state === 'lead' && moving > 0.7;
    const face = ahead ? Math.atan2(this.vx, this.vz) : Math.atan2(s.px - this.x, s.pz - this.z);
    const turn = fold(face - this.yaw);
    this.yaw = fold(this.yaw + turn * Math.min(1, dt * c.TURN));

    // ---- stuck: trying to get somewhere, and no nearer it
    if ((this.state === 'lead' || this.state === 'back') && left > 1.2 + stop && !(seen && this.state === 'back')) {
      if (left < this.nearest - 0.25) {
        this.nearest = left;
        this.stuckFor = 0;
      } else this.stuckFor += dt;
      // A player on the move carries where it is wanted along with them: what counts is that it is not moving.
      if (went > 1) this.stuckFor = Math.max(0, this.stuckFor - dt * 1.5);
      if (this.stuckFor >= c.STUCK) {
        this.stuckFor = 0;
        this.nearest = Infinity;
        this.fading = -1;
      }
    } else {
      this.stuckFor = 0;
      this.nearest = Infinity;
    }
  }

  /** Beside what the player is to use, clear of where they stand for it, facing them. */
  private berth(s: LanternSenses, out: { x: number; z: number }): void {
    const g = s.goal!;
    let ux = g.tx - g.x;
    let uz = g.tz - g.z;
    const d = Math.hypot(ux, uz);
    if (d > 0.01) {
      ux /= d;
      uz /= d;
    } else {
      ux = 0;
      uz = -1;
    }
    // To one side of the line from the player's place to the thing, whichever has the room; else short of it.
    let best = -Infinity;
    for (const [side, fore] of [[1, 0.35], [-1, 0.35], [1, -0.1], [-1, -0.1], [0.7, -0.9], [-0.7, -0.9]] as const) {
      const x = g.x - uz * side * this.cfg.PARK + ux * fore;
      const z = g.z + ux * side * this.cfg.PARK + uz * fore;
      const gap = Math.min(0.6, this.nav.gapAt(x, z));
      if (gap < 0.2) continue;
      // It keeps the side it is on.
      const score = gap * 2 - Math.hypot(x - this.x, z - this.z) * 0.35 - (Math.abs(side) < 1 ? 0.5 : 0);
      if (score > best) {
        best = score;
        out.x = x;
        out.z = z;
      }
    }
    if (best === -Infinity) {
      out.x = this.x;
      out.z = this.z;
    }
  }

  /** Somewhere the player has come from, behind them, for it to come back at. */
  private behind(s: LanternSenses): void {
    const { been } = this;
    let bx = s.px;
    let bz = s.pz;
    for (let i = been.length - 2; i >= 0; i -= 2) {
      const dx = been[i] - s.px;
      const dz = been[i + 1] - s.pz;
      const d = Math.hypot(dx, dz);
      // Out of a view of about a hundred degrees.
      const facing = -Math.sin(s.yaw) * dx - Math.cos(s.yaw) * dz;
      if (d < this.cfg.BEHIND * 0.7 || facing > d * 0.3) continue;
      bx = been[i];
      bz = been[i + 1];
      break;
    }
    if (bx === s.px && bz === s.pz) {
      const x = s.px + Math.sin(s.yaw) * this.cfg.BEHIND;
      const z = s.pz + Math.cos(s.yaw) * this.cfg.BEHIND;
      if (this.nav.gapAt(x, z) > 0.2 && this.nav.sees(x, z, s.px, s.pz)) {
        bx = x;
        bz = z;
      }
    }
    this.x = bx;
    this.z = bz;
    this.vx = this.vz = 0;
    this.yaw = Math.atan2(s.px - bx, s.pz - bz);
    this.since = 1;
    this.state = 'lead';
  }
}
