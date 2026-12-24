/**
 * Where the guide trail lies (DECISIONS D-61): the way to the objective, how far along it the player has
 * come, and the arrows on the stretch of it ahead of them. ui/GuideTrail.ts draws what is said here.
 *
 * The way itself comes from ORION's path-finder (ship/orion/nav.ts), read for the player's body instead
 * of ORION's (GUIDE.BODY). It is looked for when there is a new objective and when the player has left the
 * way they were on, or has stopped beside it, never more often than GUIDE.REPLAN and never just because they
 * walked along it.
 *
 * The arrows are a fixed pool. Each has its place by its distance from the *end* of the way, so it stays
 * where it is on the deck as the player comes up to it, and stays there too when another way is found that
 * joins the old one farther on. All of them glide slowly toward the end. Where another way lies beside the
 * old one they slide over to it; where it goes round the other side of something, they fade out where they
 * were and come up at their new places (GUIDE.JUMP). Under reduced motion none ever slides.
 *
 * No imports, so tools/test-guide-trail.mjs loads it straight into Node; the numbers come in as the GUIDE
 * table (content/tuning.ts). Once built, nothing here allocates.
 */
import type { GUIDE } from '../../content/tuning';
import type { NavPath, OrionNav } from '../orion/nav';

export type GuideConfig = typeof GUIDE;

/** An arrow of the pool. */
export interface GuideArrow {
  /** Where it lies on the deck, and the way it points: a direction one long. */
  x: number;
  z: number;
  dx: number;
  dz: number;
  /** How strongly it shows, 0 to 1. */
  show: number;
  /** How lit it is as the wave of light goes by, up to 1. */
  lit: number;
}

/** Weaker than this an arrow is not there: it can be given another place. */
const GONE = 0.02;
/** Slower than this the player has stopped (metres a second). */
const HALTED = 0.2;
/** How far behind and ahead of where the player was on the way their place on it is looked for. */
const BEHIND = 4;
const AHEAD = 8;
/** The arrows go out over this much of the way before its last stretch (GUIDE.END). */
const FADE_END = 0.6;
/** How quickly an arrow slides over to a place that has shifted under it, a second. */
const SETTLE = 9;
/** Once the arrows have gone, something is between the player and the ring only when the straight line there comes nearer to it than this. */
const BARRED = 0.1;
/** Under reduced motion no change takes longer than this (motion/tokens.ts, REDUCED_MAX), and an arrow whose place has shifted this far is not moved there: it goes out and comes up again. */
const STILL_FADE = 0.15;
const STILL_JUMP = 0.05;
const NINE_TENTHS = Math.log(10);

/** 0 to 1 as `t` goes from 0 to 1, with a soft start and end. */
function smooth(t: number): number {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return k * k * (3 - 2 * k);
}

export class GuideRoute {
  readonly arrows: readonly GuideArrow[];
  /** The ring at the end of the way. */
  readonly ring = { x: 0, z: 0, show: 0 };
  /** A little way along from the player: where the chevron at the screen's edge points when the trail is out of the picture. */
  readonly lead = { x: 0, z: 0 };
  /** Whether there is a way to the objective from where the player is. */
  found = false;
  /** Whether they are near its end: the ring there and the floating arrow show. */
  near = false;
  /** Whether nothing is left to walk round on the way to it either: the arrows have done their work. */
  there = false;
  /** How far along the way they are, and how far to one side of it. */
  at = 0;
  off = 0;
  /** How many times a way has been looked for: the tests count them. */
  looked = 0;

  private readonly cfg: GuideConfig;
  private readonly nav: OrionNav;
  private readonly way: NavPath;
  /** How far along the way each of its corners is. */
  private readonly along: Float32Array;
  private goalX = 0;
  private goalZ = 0;
  /** Nothing to lead to as of the last update. */
  private idle = true;
  /** A door has opened since the way was found. */
  private stale = false;
  private since = 0;
  private clock = 0;
  /** Where the player was in the last frame, and for how long they have been there. */
  private wasX = 0;
  private wasZ = 0;
  private halted = 0;
  /** How far the arrows have glided, and how much of the trail's length has run out from the player's feet. */
  private glided = 0;
  private reach = 0;
  /** What `point` and `place` leave their answers in. */
  private px = 0;
  private pz = 0;
  private dx = 0;
  private dz = -1;

  /** @param way an empty one of nav.ts's, for this to keep */
  constructor(cfg: GuideConfig, nav: OrionNav, way: NavPath) {
    this.cfg = cfg;
    this.nav = nav;
    this.way = way;
    this.along = new Float32Array(way.points.length / 2);
    // As many as can show at once, and two that are fading out where they were.
    const pool = Math.floor(cfg.LENGTH / cfg.SPACING) + 3;
    this.arrows = Array.from({ length: pool }, () => ({ x: 0, z: 0, dx: 0, dz: -1, show: 0, lit: 1 }));
  }

  /** How much of the way is left to walk. */
  get left(): number {
    return this.way.length - this.at;
  }

  /** Whether a locked door stands open. The deck is not read again for it: a shut door is only a way that may not be taken. */
  setDoor(id: string, open: boolean): void {
    if (this.nav.setOpen(id, open)) this.stale = true;
  }

  /**
   * One frame.
   * @param x, y, z the player's feet
   * @param goal where the way is to end, or null for nothing to lead to (none, or the setting is off)
   * @param still reduced motion: nothing glides or runs out, and changes are quick
   */
  update(dt: number, x: number, y: number, z: number, goal: { x: number; z: number } | null, still: boolean): void {
    const c = this.cfg;
    this.clock += dt;
    this.since += dt;
    if (!still) this.glided += c.SPEED * dt;
    this.halted = Math.hypot(x - this.wasX, z - this.wasZ) > HALTED * dt ? 0 : this.halted + dt;
    this.wasX = x;
    this.wasZ = z;
    if (!goal) {
      this.idle = true;
      this.found = false;
    } else if (this.idle || goal.x !== this.goalX || goal.z !== this.goalZ) {
      this.idle = false;
      this.goalX = goal.x;
      this.goalZ = goal.z;
      this.near = false;
      this.there = false;
      this.reach = 0;
      this.look(x, y, z);
    } else {
      if (y > c.ABOVE_DECK) this.found = false;
      if (this.found) this.follow(x, z);
      const off = this.halted >= c.HALT_SECONDS ? c.HALT_OFF : c.STRAY;
      // Half as often under reduced motion, where the arrows fade across each time.
      if ((!this.found || this.stale || this.off > off) && this.since >= (still ? 2 : 1) * c.REPLAN) this.look(x, y, z);
    }
    this.reach = still ? c.LENGTH : Math.min(c.LENGTH, this.reach + c.UNROLL * dt);
    // A way that stops at a locked door does not end at the objective, and has no ring.
    this.near = this.found && this.way.shut < 0 && this.close(x, z, this.near ? c.ARRIVE_BACK : 0);
    this.there = this.near && this.straight(x, z);
    if (this.found) {
      this.point(Math.min(this.way.length, this.at + c.LEAD));
      this.lead.x = this.px;
      this.lead.z = this.pz;
    }
    const ease = 1 - Math.exp((-NINE_TENTHS * dt) / (still ? Math.min(STILL_FADE, c.FADE_SECONDS) : c.FADE_SECONDS));
    this.lay(dt, ease, still ? STILL_JUMP : c.JUMP);
    this.mark(ease);
  }

  /** Whether the way's end is near: by what is left to walk or, in the same room, as the crow flies. */
  private close(x: number, z: number, more: number): boolean {
    const { cfg, nav, way } = this;
    if (this.left <= cfg.ARRIVE + more) return true;
    const endX = way.points[2 * way.count - 2];
    const endZ = way.points[2 * way.count - 1];
    return Math.hypot(x - endX, z - endZ) <= cfg.ARRIVE_STRAIGHT + more && nav.roomAt(x, z) === nav.roomAt(endX, endZ);
  }

  /** Whether the ring can be walked straight up to: with something between to walk round (a wall's corner, a railing) the arrows are still wanted. */
  private straight(x: number, z: number): boolean {
    const { cfg, way } = this;
    // No room is left for an arrow at its full strength.
    if (this.left <= cfg.START + cfg.FADE_NEAR + cfg.END) return true;
    const end = 2 * way.count - 2;
    return this.nav.clearLine(x, z, way.points[end], way.points[end + 1], this.there ? BARRED : cfg.BODY.CLEAR_TIGHT - 0.02);
  }

  /** Looks for the way from where the player stands. */
  private look(x: number, y: number, z: number): void {
    const { way, along } = this;
    this.since = 0;
    this.stale = false;
    this.looked++;
    this.at = 0;
    this.off = 0;
    this.found = y <= this.cfg.ABOVE_DECK && this.nav.route(x, z, this.goalX, this.goalZ, way);
    if (!this.found) return;
    along[0] = 0;
    for (let k = 1; k < way.count; k++) {
      along[k] = along[k - 1] + Math.hypot(way.points[2 * k] - way.points[2 * k - 2], way.points[2 * k + 1] - way.points[2 * k - 1]);
    }
  }

  /** How far along the way the player is now, and how far to one side: from its nearest point, near where they last were on it. */
  private follow(x: number, z: number): void {
    const { way, along } = this;
    const p = way.points;
    const was = this.at;
    let best = Infinity;
    for (let k = 1; k < way.count; k++) {
      if (along[k] < was - BEHIND || along[k - 1] > was + AHEAD) continue;
      const ax = p[2 * k - 2];
      const az = p[2 * k - 1];
      const lx = p[2 * k] - ax;
      const lz = p[2 * k + 1] - az;
      const square = lx * lx + lz * lz;
      const t = square > 0 ? Math.min(1, Math.max(0, ((x - ax) * lx + (z - az) * lz) / square)) : 0;
      const d = Math.hypot(x - ax - lx * t, z - az - lz * t);
      if (d >= best) continue;
      best = d;
      this.at = along[k - 1] + (along[k] - along[k - 1]) * t;
    }
    this.off = best;
  }

  /** The point `s` metres along the way. */
  private point(s: number): void {
    const { way, along } = this;
    const p = way.points;
    let k = 1;
    while (k < way.count - 1 && along[k] < s) k++;
    const from = 2 * (way.count > 1 ? k - 1 : 0);
    const to = 2 * (way.count > 1 ? k : 0);
    const long = way.count > 1 ? along[k] - along[k - 1] : 0;
    const t = long > 0 ? Math.min(1, Math.max(0, (s - along[k - 1]) / long)) : 0;
    this.px = p[from] + (p[to] - p[from]) * t;
    this.pz = p[from + 1] + (p[to + 1] - p[from + 1]) * t;
  }

  /** The same with the corners rounded: the middle of the way for ROUND metres either side, and the way it goes there. */
  private place(s: number): void {
    const r = Math.min(this.cfg.ROUND, s, this.way.length - s);
    let x = 0;
    let z = 0;
    let ax = 0;
    let az = 0;
    for (let i = 0; i <= 4; i++) {
      this.point(s + r * (i / 2 - 1));
      const share = i === 0 || i === 4 ? 0.125 : 0.25;
      x += this.px * share;
      z += this.pz * share;
      if (i === 0) {
        ax = this.px;
        az = this.pz;
      }
    }
    const lx = this.px - ax;
    const lz = this.pz - az;
    const long = Math.hypot(lx, lz);
    if (long > 1e-4) {
      this.dx = lx / long;
      this.dz = lz / long;
    }
    this.px = x;
    this.pz = z;
  }

  /**
   * The place on the way this far ahead of the player, if an arrow there would be one they can make out: not
   * so near or so far, nor so close to the way's end, that it is still faint. False when it would not be.
   */
  shows(ahead: number, out: { x: number; z: number }): boolean {
    const c = this.cfg;
    if (!this.found || this.there || ahead < c.START + c.FADE_NEAR / 2 || ahead > c.LENGTH - c.FADE_FAR / 2 || this.left - ahead < c.END + FADE_END / 2) return false;
    this.point(this.at + ahead);
    out.x = this.px;
    out.z = this.pz;
    return true;
  }

  /** Every arrow a step nearer to where it should be and how strongly it should show there. One that would have to go farther than `jump` fades across instead. */
  private lay(dt: number, ease: number, jump: number): void {
    const c = this.cfg;
    const { arrows } = this;
    const pool = arrows.length;
    const { length } = this.way;
    const on = this.found && !this.there;
    // The arrows are numbered from the end of the way. The first here is the farthest ahead that can show.
    const first = Math.ceil((length - this.at - this.reach + this.glided) / c.SPACING);
    const settle = 1 - Math.exp(-SETTLE * dt);
    for (let i = 0; i < pool; i++) {
      const arrow = arrows[i];
      const n = first + ((((i - first) % pool) + pool) % pool);
      const toEnd = n * c.SPACING - this.glided;
      const s = length - toEnd;
      const ahead = s - this.at;
      let want = 0;
      if (on && ahead > c.START && toEnd > c.END) {
        want = c.STRENGTH * smooth((ahead - c.START) / c.FADE_NEAR) * smooth((this.reach - ahead) / c.FADE_FAR) * smooth((toEnd - c.END) / FADE_END);
      }
      if (want > 0) {
        this.place(s);
        arrow.lit = 1 - c.WAVE * (0.5 - 0.5 * Math.cos((2 * Math.PI * (toEnd + c.WAVE_SPEED * this.clock)) / c.WAVE_LENGTH));
        const away = Math.hypot(this.px - arrow.x, this.pz - arrow.z) > jump;
        if (away && arrow.show > GONE) want = 0;
        else {
          const k = away || arrow.show <= GONE ? 1 : settle;
          arrow.x += (this.px - arrow.x) * k;
          arrow.z += (this.pz - arrow.z) * k;
          const dx = arrow.dx + (this.dx - arrow.dx) * k;
          const dz = arrow.dz + (this.dz - arrow.dz) * k;
          const long = Math.hypot(dx, dz);
          arrow.dx = long > 1e-3 ? dx / long : this.dx;
          arrow.dz = long > 1e-3 ? dz / long : this.dz;
        }
      }
      arrow.show += (want - arrow.show) * ease;
      if (want === 0 && arrow.show < GONE) arrow.show = 0;
    }
  }

  /** The ring: at the end of the way while the player is near it. */
  private mark(ease: number): void {
    const { ring, way } = this;
    let want = 0;
    if (this.near) {
      const x = way.points[2 * way.count - 2];
      const z = way.points[2 * way.count - 1];
      if (ring.show <= GONE) {
        ring.x = x;
        ring.z = z;
      }
      // Still going out at the last objective: it comes up at this one once it has.
      if (Math.hypot(ring.x - x, ring.z - z) < 0.05) want = 1;
    }
    ring.show += (want - ring.show) * ease;
    if (want === 0 && ring.show < GONE) ring.show = 0;
  }
}
