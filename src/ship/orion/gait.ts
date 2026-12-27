/**
 * ORION's walk: where the frame stands and where each of its four slabs is, from one command a
 * frame. The slabs hang side by side on one axle; the outer pair and the inner pair take turns as
 * legs. A pad that is on the deck is kept as a place in the ship and never worked out again while
 * it stays down: the body is carried over it, and that leg's angle and length are whatever reaches
 * it from the axle. So a planted pad cannot slide, whatever the speed or the frame rate. The pair
 * in the air is brought forward by how far the body has come, not by the clock.
 *
 * Yaw is the game's: 0 looks down -Z, positive turns left. The frame is the same front and back,
 * so `lead` says which broad face is going first.
 *
 * No imports, so tools/test-orion-walk.mjs loads it straight into Node; the numbers come in as the ORION
 * table (content/tuning.ts). step() allocates nothing.
 */
import type { ORION } from '../../content/tuning';

export type GaitConfig = typeof ORION;
export type GaitMode = 'stand' | 'walk' | 'pivot';

/** The two pairs of slabs: 0 and 3 outside, 1 and 2 inside. */
export const OUTER = 0;
export const INNER = 1;
const PAIRS = [
  [0, 3],
  [1, 2],
] as const;

export interface GaitCommand {
  /** The speed wanted along the way, m/s. 0 brings it to rest as soon as a stride allows. */
  speed: number;
  /** The way to go, as a yaw. */
  heading: number;
  /** How far along the way it must come to rest; Infinity while there is no stop ahead. */
  remain: number;
  /** A yaw to stand facing when it is not going anywhere, or NaN to stand as it is. Either broad face may take it. */
  face: number;
  /** How far above (or, parked, below) its rest height the axle should ride. */
  rise: number;
}

export type GaitEventType = 'lift' | 'plant' | 'pivot' | 'settle' | 'reach';

export interface GaitEvent {
  type: GaitEventType;
  /** The pair of slabs it is about (OUTER or INNER), or -1 for the whole frame. */
  pair: number;
  /** How hard: the speed of a walking step in m/s, the size of a twist in radians. */
  amount: number;
}

/** What the body is drawn from. Slab angles and pad offsets are in the frame's own axes (x to its right, -z its front). */
export interface GaitPose {
  x: number;
  z: number;
  yaw: number;
  /** The axle's height over the deck. */
  axle: number;
  /** Each slab's swing about the axle: positive brings its foot toward the front. */
  pitch: Float64Array;
  /** Axle to the underside of the pad, along the slab. */
  length: Float64Array;
  /** The pad's side play under its leg, its turn on the ankle, and its nose-down tilt in the air. */
  side: Float64Array;
  padYaw: Float64Array;
  padTilt: Float64Array;
  /** 1 while that pad is on the deck. */
  planted: Uint8Array;
}

/** A slab's place along the axle, from the frame's centre. */
export function hipX(cfg: GaitConfig, slab: number): number {
  return (slab - 1.5) * (cfg.SLAB_W + cfg.SLAB_GAP);
}

const TAU = Math.PI * 2;
/** The walk is worked out in pieces no longer than this, so a long frame and a short one walk alike. */
const TICK = 1 / 60;
const FACE_TOLERANCE = 0.05;
const SQUARE_ALONG = 0.003;
const SQUARE_SIDE = 0.006;
const SQUARE_TURN = 0.05;
/** Turning on the move never asks a leg for the last of its reach. */
const LEG_SPARE = 0.02;
/** A pad just set down gives a turn this share of its side play, and keeps the rest for when it carries. */
const LANDED_SHARE = 0.5;
/** Turning on the move: the most turn (rad) it asks the pads about at once, and how many times the even rate it spends what they will give in a step at. */
const TURN_LOOK = 0.6;
const TURN_FIRST = 2;
/** A last step may ask it to stop this much shorter than its brakes can, and no more. */
const STOP_SHORT = 0.003;
/** Where in a slab's swing its leg is looked at for reach: it is at its longest early on. */
const SWING_LOOK = [0, 0.05, 0.1, 0.16, 0.24];

export function wrapAngle(a: number): number {
  let r = (a + Math.PI) % TAU;
  if (r < 0) r += TAU;
  return r - Math.PI;
}

/** A pad reads the same turned half round, so its turn is taken the short way to either end. */
function wrapHalf(a: number): number {
  let r = (a + Math.PI / 2) % Math.PI;
  if (r < 0) r += Math.PI;
  return r - Math.PI / 2;
}

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function smooth(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

export class OrionGait {
  readonly cfg: GaitConfig;
  readonly pose: GaitPose = {
    x: 0,
    z: 0,
    yaw: 0,
    axle: 0,
    pitch: new Float64Array(4),
    length: new Float64Array(4),
    side: new Float64Array(4),
    padYaw: new Float64Array(4),
    padTilt: new Float64Array(4),
    planted: new Uint8Array(4),
  };
  readonly events: GaitEvent[] = [];
  eventCount = 0;

  mode: GaitMode = 'stand';
  x = 0;
  z = 0;
  yaw = 0;
  lead: 1 | -1 = 1;
  speed = 0;

  private readonly hip = new Float64Array(4);
  private readonly padX = new Float64Array(4);
  private readonly padZ = new Float64Array(4);
  private readonly padTurn = new Float64Array(4);
  /** Where each pad left the deck: its place in the ship, and in the frame's own axes how far along, how far off its hip and how far turned it was. */
  private readonly fromX = new Float64Array(4);
  private readonly fromZ = new Float64Array(4);
  private readonly fromAlong = new Float64Array(4);
  private readonly fromSide = new Float64Array(4);
  private readonly fromTurn = new Float64Array(4);
  private readonly down = new Uint8Array(4);
  /** Each pad in the pose being worked out: how far along the way from under the axle, and how far off the deck. */
  private readonly fore = new Float64Array(4);
  private readonly high = new Float64Array(4);

  /** The pair carrying the body. */
  private stance = OUTER;
  /** This step: how far ahead of the carrying pair's pads the axle started and will be at the change-over, and how far ahead of the axle the other pair lands. */
  private from = 0;
  private until = 0;
  private reach = 0;
  private lifted = false;
  private landed = false;
  private last = false;
  /** Its last step, and too short for a pair to be lifted and set down in: it comes to rest over the pads as they are, and leaves what is left of a turn for when it stands. */
  private coast = false;
  private stride = 0;
  /** Stopping to turn: the way wanted is too far round to steer to. */
  private halting = false;

  /** A turn on the spot: progress 0 to 1, the yaw it began at, how far this twist goes, how long it takes. */
  private twist = 0;
  private twistFrom = 0;
  private twistBy = 0;
  private twistTime = 1;

  /** How far it has come since the command was read: the command's distances are from where the frame began. */
  private gone = 0;

  /** How fast it is turning as it walks, rad/s. */
  private spin = 0;
  private swungX = 0;
  private swungZ = 0;

  /** A move made standing: one slab raised and set back (`raised` is its number), or the whole frame swayed a little and back (-2). -1 when there is none. */
  private raised = -1;
  private moveAt = 0;
  private moveTime = 1;
  private movePitch = 0;
  private moveShorten = 0;
  private swayFrom = 0;

  private rise = 0;
  private bounce = 0;
  private bounceRate = 0;

  constructor(cfg: GaitConfig) {
    this.cfg = cfg;
    for (let i = 0; i < 4; i++) this.hip[i] = hipX(cfg, i);
    for (let i = 0; i < 16; i++) this.events.push({ type: 'plant', pair: -1, amount: 0 });
    this.place(0, 0, 0);
  }

  /** Stands it somewhere, square and at rest, its axle `rise` above its rest height. Not a move: for where it starts. */
  place(x: number, z: number, yaw: number, rise = 0): void {
    this.x = x;
    this.z = z;
    this.yaw = wrapAngle(yaw);
    this.rise = rise;
    this.lead = 1;
    this.speed = 0;
    this.mode = 'stand';
    this.raised = -1;
    this.halting = false;
    this.bounce = 0;
    this.bounceRate = 0;
    for (let i = 0; i < 4; i++) this.plant(i, 0);
    this.solve();
  }

  /** The way it is going, or last went. */
  get way(): number {
    return this.lead > 0 ? this.yaw : wrapAngle(this.yaw + Math.PI);
  }

  /** Standing with every pad down and nothing under way. */
  get still(): boolean {
    return this.mode === 'stand' && this.raised === -1;
  }

  /**
   * Standing, swings one slab up about the axle by `pitch`, drawn in by `shorten`, holds it and sets
   * it back on the pad's own mark. False, and nothing done, unless it is standing still.
   */
  raise(slab: number, pitch: number, shorten: number, seconds: number): boolean {
    if (!this.still) return false;
    this.raised = slab;
    this.moveAt = 0;
    this.moveTime = seconds;
    this.movePitch = pitch;
    this.moveShorten = shorten;
    return true;
  }

  /** Standing, turns the frame `angle` on its planted pads and back again; not while a pair is still to be set square, which may have no side play to give it. */
  sway(angle: number, seconds: number): boolean {
    if (!this.still || this.skewed(OUTER) || this.skewed(INNER)) return false;
    this.raised = -2;
    this.moveAt = 0;
    this.moveTime = seconds;
    this.movePitch = angle;
    this.swayFrom = this.yaw;
    return true;
  }

  step(dt: number, cmd: GaitCommand): void {
    this.eventCount = 0;
    this.gone = 0;
    if (dt > 0) {
      this.rise = cmd.rise + (this.rise - cmd.rise) * Math.exp(-this.cfg.RISE_RATE * dt);
      this.settle(dt);
      if (this.raised !== -1) this.move(dt, cmd);
      else if (this.mode === 'stand') this.stand(cmd);
      if (this.mode === 'walk') this.walk(dt, cmd);
      else if (this.mode === 'pivot') this.pivot(dt, cmd);
    }
    this.solve();
  }

  /** Whether the command is to be going somewhere. */
  private going(cmd: GaitCommand): boolean {
    return cmd.speed > 0 && cmd.remain - this.gone > this.cfg.ARRIVE && !this.halting;
  }

  private stand(cmd: GaitCommand): void {
    this.speed = 0;
    this.spin = 0;
    this.halting = false;
    if (this.going(cmd)) {
      this.pickLead(cmd);
      const off = wrapAngle(cmd.heading - this.way);
      this.stance = this.squarePair();
      if (Math.abs(off) > this.cfg.PIVOT_FIRST) this.beginTwist(off);
      else {
        this.mode = 'walk';
        this.beginStep(cmd);
      }
      return;
    }
    const off = this.faceError(cmd);
    if (Math.abs(off) > FACE_TOLERANCE) {
      this.stance = this.squarePair();
      this.beginTwist(off);
    } else if (this.skewed(OUTER) || this.skewed(INNER)) {
      this.stance = this.squarePair();
      this.beginTwist(0);
    }
  }

  /** Whichever broad face is nearer the way goes first. */
  private pickLead(cmd: GaitCommand): void {
    this.lead = Math.abs(wrapAngle(cmd.heading - this.yaw)) > Math.PI / 2 ? -1 : 1;
  }

  /** Carries a standing move through, and hurries it home when there is somewhere to go. */
  private move(dt: number, cmd: GaitCommand): void {
    const pair = this.raised === 0 || this.raised === 3 ? OUTER : INNER;
    if (this.moveAt === 0) {
      if (this.raised === -2) this.emit('pivot', -1, Math.abs(this.movePitch));
      else this.emit('lift', pair, 0);
    }
    const wanted = this.going(cmd) || Math.abs(this.faceError(cmd)) > FACE_TOLERANCE;
    const past = this.moveAt >= 0.5;
    this.moveAt += (dt / this.moveTime) * (wanted && past ? 4 : 1);
    if (wanted && !past) this.moveAt = Math.max(this.moveAt, 1 - this.moveAt);
    const done = this.moveAt >= 1;
    if (this.raised === -2) {
      const s = done ? 0 : Math.sin(Math.PI * this.moveAt);
      this.yaw = wrapAngle(this.swayFrom + this.movePitch * s * s);
    } else if (done) this.emit('plant', pair, 0);
    if (done) this.raised = -1;
  }

  /** How far it is from facing where it was told to stand facing, by whichever face is nearer. */
  private faceError(cmd: GaitCommand): number {
    if (Number.isNaN(cmd.face)) return 0;
    return wrapHalf(cmd.face - this.yaw);
  }

  /** The pair to stand on next: one whose pads sit square under it, and of two, not the one that carried last. */
  private squarePair(): number {
    const other = 1 - this.stance;
    if (!this.skewed(other)) return other;
    return this.skewed(this.stance) ? other : this.stance;
  }

  private skewed(pair: number): boolean {
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    for (const i of PAIRS[pair]) {
      const dx = this.padX[i] - this.x;
      const dz = this.padZ[i] - this.z;
      const u = dx * fx + dz * fz;
      const w = dx * -fz + dz * fx;
      if (Math.abs(u) > SQUARE_ALONG || Math.abs(w - this.hip[i]) > SQUARE_SIDE) return true;
      if (Math.abs(wrapHalf(this.padTurn[i] - this.yaw)) > SQUARE_TURN) return true;
    }
    return false;
  }

  /** Half a stride at a speed. */
  private half(speed: number): number {
    const c = this.cfg;
    const h = c.STRIDE_BASE + c.STRIDE_PER_SPEED * speed;
    return h < c.STRIDE_MIN ? c.STRIDE_MIN : h > c.STRIDE_MAX ? c.STRIDE_MAX : h;
  }

  /** How far ahead of the carrying pair's pads the axle is, along the way. */
  private ahead(pair: number): number {
    const way = this.way;
    const [p, q] = PAIRS[pair];
    const mx = (this.padX[p] + this.padX[q]) / 2;
    const mz = (this.padZ[p] + this.padZ[q]) / 2;
    return (this.x - mx) * -Math.sin(way) + (this.z - mz) * -Math.cos(way);
  }

  /**
   * Starts a step on the carrying pair. The step's length is settled here and not changed while the
   * other pair is in the air: a stride as long as the speed asks, or whatever divides the distance
   * left so the last pads come down exactly where it is to stop. No step is so short for its pace
   * that its pads would be up for less than `STEP_LEAST`.
   */
  private beginStep(cmd: GaitCommand): void {
    const c = this.cfg;
    const from = this.ahead(this.stance);
    // From the carrying pads to where the axle comes to rest: as far as it was told, and never less
    // than it takes to slow down from this speed.
    const told = this.going(cmd) ? cmd.remain - this.gone : 0;
    const brake = (this.speed * this.speed) / (2 * c.DECEL);
    const left = Math.max(told, brake) + from;
    this.from = from;
    this.lifted = false;
    this.landed = false;
    this.last = false;
    this.coast = false;
    const least = (Math.max(this.speed, c.CREEP) * c.STEP_LEAST) / (1 - 2 * c.DOUBLE_SUPPORT);
    // Its last step, unless it is going too fast to stop by the end of it: then one short step more.
    if (left <= c.ARRIVE && brake + from <= STOP_SHORT) {
      this.until = 0;
      this.reach = 0;
      this.last = true;
      this.coast = -from < least;
      if (from >= -1e-6) this.arrive();
      return;
    }
    // Turning, it steps shorter: there is then more leg to spare for the turn.
    const turning = clamp01(Math.abs(wrapAngle(cmd.heading - this.way)) / c.TURN_STEP_AT);
    const usual = 2 * this.half(Math.max(this.speed, c.CREEP)) * (1 - (1 - c.TURN_STEP) * turning);
    let length = usual;
    if (left <= Math.min(usual * 1.25, 2 * c.STRIDE_MAX)) length = left;
    else {
      const steps = Math.ceil(left / usual);
      if (steps <= 3) length = left / steps;
    }
    this.stride = length;
    this.until = Math.max(length / 2, from + least);
    if (this.until >= left) {
      this.until = left;
      this.last = true;
      this.coast = true;
    }
    this.reach = Math.max(length - this.until, 0);
  }

  /** How far the axle still has to go before it is at rest. */
  private toRest(cmd: GaitCommand): number {
    const here = this.ahead(this.stance);
    const planned = this.until - here + this.reach;
    return this.going(cmd) ? Math.max(cmd.remain - this.gone, planned) : planned;
  }

  private walk(dt: number, cmd: GaitCommand): void {
    const c = this.cfg;
    let time = dt;
    for (let guard = 0; guard < 64 && time > 1e-9 && this.mode === 'walk'; guard++) {
      if (Math.abs(wrapAngle(cmd.heading - this.way)) > c.PIVOT_STOP && cmd.speed > 0) this.halting = true;
      const tick = Math.min(time, TICK);
      const rest = Math.max(this.toRest(cmd), 0);
      // The most it can be doing and still stop in the distance left, braking from the end of this tick.
      const brake = c.DECEL * tick;
      const most = Math.sqrt(brake * brake + 2 * c.DECEL * rest) - brake;
      // Told to stop in the middle of a step, it keeps its pace to where the step can end rather than crawl there.
      let want = Math.min(this.going(cmd) ? cmd.speed : Math.max(this.speed, c.STEP_PACE), most);
      const span = this.until - this.from;
      if (!this.coast) want = Math.min(want, ((1 - 2 * c.DOUBLE_SUPPORT) * span) / c.STEP_LEAST);
      if (want < c.CREEP) want = c.CREEP;
      const before = this.speed;
      let speed = before < want ? Math.min(want, before + c.ACCEL * tick) : Math.max(want, before - c.DECEL * tick);

      const next = this.coast ? this.until : !this.lifted ? this.from + c.DOUBLE_SUPPORT * span : !this.landed ? this.until - c.DOUBLE_SUPPORT * span : this.until;
      const room = Math.max(next - this.ahead(this.stance), 0);
      let go = speed * tick;
      let used = tick;
      if (go >= room) {
        go = room;
        used = room / speed;
        speed = before + ((speed - before) * used) / tick;
      }
      this.speed = speed;
      if (go > 0) {
        const way = this.way;
        this.x += -Math.sin(way) * go;
        this.z += -Math.cos(way) * go;
        this.gone += go;
        this.steer(used, cmd);
      }
      time -= used;
      if (this.ahead(this.stance) >= next - 1e-9) this.pass(cmd);
    }
  }

  /**
   * Turns toward the way wanted, no harder than its speed lets it lean into. The frame swings round
   * the middle of the pair carrying it, as far as the pads on the deck allow: what they will give
   * before this step is out it spends over what is left of the step, most of it first, and it
   * gathers and sheds the turn no faster than `TURN_SLEW`.
   */
  private steer(dt: number, cmd: GaitCommand): void {
    const c = this.cfg;
    const off = wrapAngle(cmd.heading - this.way);
    if (Math.abs(off) < 1e-4 && Math.abs(this.spin) < 1e-3) {
      this.spin = 0;
      return;
    }
    const side = off < 0 ? -1 : 1;
    const now = this.strain(this.x, this.z, this.yaw);
    let give = Math.min(Math.abs(off), TURN_LOOK);
    if (!this.swing(side * give, now)) {
      let none = 0;
      for (let i = 0; i < 5; i++) {
        const mid = (none + give) / 2;
        if (this.swing(side * mid, now)) none = mid;
        else give = mid;
      }
      give = none;
    }
    const pace = Math.max(this.speed, c.CREEP);
    const here = this.ahead(this.stance);
    const left = Math.max((this.until - here) / pace, dt);
    let most = Math.min(Math.abs(off) * c.TURN_GAIN, c.TURN_RATE, c.TURN_ACCEL / pace, (TURN_FIRST * give) / left);
    if (this.coast) most = 0;
    // Four pads on the deck give it next to nothing: it has shed the turn by the time the pair in the air comes down.
    if (this.lifted && !this.landed) most = Math.min(most, (c.TURN_SLEW * Math.max(this.until - c.DOUBLE_SUPPORT * (this.until - this.from) - here, 0)) / pace);
    // And by the time it stands, if this is its last step: it sheds speed as it goes, and has at least as long again as that takes at this pace.
    else if (this.last) most = Math.min(most, (c.TURN_SLEW * Math.max(this.until - here, 0)) / pace);
    const want = side * most;
    const slew = c.TURN_SLEW * dt;
    this.spin += want > this.spin ? Math.min(want - this.spin, slew) : Math.max(want - this.spin, -slew);
    let turn = this.spin * dt;
    if (turn * side > Math.abs(off)) turn = off;
    for (let i = 0; i < 3; i++, turn /= 2) {
      if (!this.swing(turn, now)) continue;
      this.x = this.swungX;
      this.z = this.swungZ;
      this.yaw = wrapAngle(this.yaw + turn);
      this.spin = turn / dt;
      return;
    }
    this.spin = 0;
  }

  /** Whether the pads would bear the frame swung this far round the pair carrying it; where the axle would then be is left in `swungX`, `swungZ`. */
  private swing(turn: number, now: number): boolean {
    const [p, q] = PAIRS[this.stance];
    const mx = (this.padX[p] + this.padX[q]) / 2;
    const mz = (this.padZ[p] + this.padZ[q]) / 2;
    const dx = this.x - mx;
    const dz = this.z - mz;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    this.swungX = mx + dx * cos + dz * sin;
    this.swungZ = mz - dx * sin + dz * cos;
    const then = this.strain(this.swungX, this.swungZ, this.yaw + turn);
    return then <= 1 || then < now;
  }

  /** The most side play any planted pad would be using with the frame at a yaw; more than there is, if an ankle would be turned past its stop. */
  private play(yaw: number): number {
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    let worst = 0;
    for (let i = 0; i < 4; i++) {
      if (!this.down[i]) continue;
      const w = (this.padX[i] - this.x) * rx + (this.padZ[i] - this.z) * rz;
      const side = Math.abs(w - this.hip[i]);
      if (side > worst) worst = side;
      if (Math.abs(wrapHalf(this.padTurn[i] - yaw)) > this.cfg.PAD_TURN) worst = Infinity;
    }
    return worst;
  }

  /**
   * How hard the planted pads would be worked, walking, with the axle at a place and the frame at
   * a yaw, as a share of what each can give: a pad's side play, how far one pad of a pair sits
   * ahead of the other (the frame turned over them), and the reach of the leg down to it. Over one
   * is more than there is.
   */
  private strain(x: number, z: number, yaw: number): number {
    const c = this.cfg;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const here = this.ahead(this.stance);
    const span = this.until - this.from;
    const most = c.AXLE + c.LEG_OUT - LEG_SPARE;
    const lead = this.lead > 0 ? 1 : -1;
    const carrying = PAIRS[this.stance];
    let worst = 0;
    for (let i = 0; i < 4; i++) {
      if (!this.down[i]) continue;
      if (Math.abs(wrapHalf(this.padTurn[i] - yaw)) > c.PAD_TURN) return Infinity;
      const dx = this.padX[i] - x;
      const dz = this.padZ[i] - z;
      const fresh = this.landed && i !== carrying[0] && i !== carrying[1];
      const side = Math.abs(dx * -fz + dz * fx - this.hip[i]) / (fresh ? c.WALK_FLOAT * LANDED_SHARE : c.WALK_FLOAT);
      if (side > worst) worst = side;
      if (i !== carrying[0] && i !== carrying[1]) continue;
      // A carrying leg is at its longest just after it leaves the deck, in the step after this one.
      const back = lead * (dx * fx + dz * fz) - Math.max(this.until - here, 0) - c.DOUBLE_SUPPORT * span;
      for (let k = 0; k < SWING_LOOK.length; k++) {
        const on = SWING_LOOK[k] * (1 - 2 * c.DOUBLE_SUPPORT) * span;
        const leg = this.swung(back - on, c.DOUBLE_SUPPORT * span + on - this.reach, -this.reach) / most;
        if (leg > worst) worst = leg;
      }
    }
    // A slab in the air still reaches back toward where its pad left the deck.
    if (this.lifted && !this.landed && span > 1e-6) {
      const swing = PAIRS[1 - this.stance];
      for (let j = 0; j < 2; j++) {
        const i = swing[j];
        const back = lead * ((this.fromX[i] - x) * fx + (this.fromZ[i] - z) * fz);
        for (let k = 0; k < SWING_LOOK.length; k++) {
          const on = Math.min(SWING_LOOK[k] * (1 - 2 * c.DOUBLE_SUPPORT) * span, Math.max(this.until - here, 0));
          const leg = this.swung(back - on, here + on, this.from) / most;
          if (leg > worst) worst = leg;
        }
      }
    }
    for (let pair = 0; pair < 2; pair++) {
      const p = PAIRS[pair][0];
      const q = PAIRS[pair][1];
      if (!this.down[p]) continue;
      const skew = Math.abs((this.padX[p] - this.padX[q]) * fx + (this.padZ[p] - this.padZ[q]) * fz) / 2 / c.WALK_SKEW;
      if (skew > worst) worst = skew;
    }
    return worst;
  }

  /**
   * How long a slab in the air has its leg, in a step like this one begun with the axle `from`
   * along from the carrying pair: the axle now `here` along, the slab's pad having left the deck
   * `back` along from where the axle now is.
   */
  private swung(back: number, here: number, from: number): number {
    const c = this.cfg;
    const span = this.until - this.from;
    const air = clamp01((here - from - c.DOUBLE_SUPPORT * span) / ((1 - 2 * c.DOUBLE_SUPPORT) * span));
    const along = smooth(air);
    const sin = Math.sin(Math.PI * air);
    const on = from + span - here + this.reach;
    return Math.hypot(back * (1 - along) + on * along, this.vault(here) - (c.LIFT + c.LIFT_PER_STRIDE * this.stride) * sin * sin);
  }

  /** The next thing in a step: the swinging pair leaves the deck, comes down, or takes the weight. */
  private pass(cmd: GaitCommand): void {
    const swing = 1 - this.stance;
    const stopping = this.last && !this.going(cmd) && (this.speed * this.speed) / (2 * this.cfg.DECEL) <= STOP_SHORT;
    if (this.coast) {
      if (stopping) this.arrive();
      else this.beginStep(cmd);
    } else if (!this.lifted) {
      this.lifted = true;
      for (const i of PAIRS[swing]) this.lift(i);
      this.emit('lift', swing, this.speed);
    } else if (!this.landed) {
      this.landed = true;
      const on = this.until - this.ahead(this.stance) + this.reach;
      for (const i of PAIRS[swing]) this.plant(i, on);
      this.emit('plant', swing, this.speed);
    } else if (stopping) {
      this.arrive();
    } else {
      // Still to go; or told to go again in its closing step and then to stop, and too fast to stop here: a step more.
      this.stance = swing;
      this.beginStep(cmd);
    }
  }

  private arrive(): void {
    this.mode = 'stand';
    this.bounceRate -= this.cfg.SETTLE_KICK * Math.min(1, this.speed / this.cfg.CREEP);
    this.emit('reach', -1, this.speed);
    this.speed = 0;
  }

  private lift(i: number): void {
    const dx = this.padX[i] - this.x;
    const dz = this.padZ[i] - this.z;
    this.down[i] = 0;
    this.fromX[i] = this.padX[i];
    this.fromZ[i] = this.padZ[i];
    this.fromAlong[i] = dx * -Math.sin(this.yaw) + dz * -Math.cos(this.yaw);
    this.fromSide[i] = dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw) - this.hip[i];
    this.fromTurn[i] = wrapHalf(this.padTurn[i] - this.yaw);
  }

  /** Puts a pad on the deck square under its hip, `on` metres ahead of the axle along the way. */
  private plant(i: number, on: number): void {
    const way = this.way;
    const side = this.hip[i];
    this.padX[i] = this.x - Math.sin(way) * on + Math.cos(this.yaw) * side;
    this.padZ[i] = this.z - Math.cos(way) * on - Math.sin(this.yaw) * side;
    this.padTurn[i] = this.yaw;
    this.down[i] = 1;
  }

  /**
   * One twist of a turn on the spot: the carrying pair holds, the other pair lifts and comes round
   * with the body. A twist of nothing is the same move used to set skewed pads square.
   */
  private beginTwist(by: number): void {
    const c = this.cfg;
    const radius = Math.abs(this.hip[PAIRS[this.stance][0]]);
    const most = Math.min(c.PIVOT_MAX, Math.acos(Math.max(-1, 1 - c.PIVOT_FLOAT / radius)));
    this.mode = 'pivot';
    this.speed = 0;
    this.twist = 0;
    this.twistFrom = this.yaw;
    for (const i of PAIRS[1 - this.stance]) this.lift(i);
    // That far for pads standing square; less, or none till they too are set square, where the carrying pads are already off to one side.
    let turn = by > most ? most : by < -most ? -most : by;
    for (let i = 0; turn !== 0 && this.play(this.yaw + turn) > c.PAD_FLOAT; i++) turn = i < 4 ? turn / 2 : 0;
    this.twistBy = turn;
    this.twistTime = Math.max(c.PIVOT_SECONDS, Math.abs(turn) / c.PIVOT_RATE + 0.1);
    this.emit(turn === 0 ? 'lift' : 'pivot', 1 - this.stance, Math.abs(turn));
  }

  private pivot(dt: number, cmd: GaitCommand): void {
    this.twist = Math.min(1, this.twist + dt / this.twistTime);
    this.yaw = wrapAngle(this.twistFrom + this.twistBy * smooth((this.twist - 0.12) / 0.76));
    if (this.twist < 1) return;
    const swing = 1 - this.stance;
    for (const i of PAIRS[swing]) this.plant(i, 0);
    this.emit('plant', swing, 0);

    const moving = this.going(cmd);
    if (moving) this.pickLead(cmd);
    const off = moving ? wrapAngle(cmd.heading - this.way) : this.faceError(cmd);
    const carried = this.stance;
    this.stance = swing;
    if (Math.abs(off) > (moving ? this.cfg.PIVOT_FIRST / 2 : FACE_TOLERANCE)) this.beginTwist(off);
    else if (moving) {
      this.mode = 'walk';
      this.beginStep(cmd);
    } else if (this.skewed(carried)) this.beginTwist(0);
    else {
      this.mode = 'stand';
      this.bounceRate -= this.cfg.SETTLE_KICK * 0.5;
      this.emit('settle', -1, 0);
    }
  }

  private settle(dt: number): void {
    const { omega, zeta } = this.cfg.SETTLE;
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const e = Math.exp(-zeta * omega * dt);
    const cos = Math.cos(wd * dt);
    const sin = Math.sin(wd * dt);
    const k = (this.bounceRate + zeta * omega * this.bounce) / wd;
    const x = e * (this.bounce * cos + k * sin);
    this.bounceRate = e * (-zeta * omega * (this.bounce * cos + k * sin) - this.bounce * wd * sin + k * wd * cos);
    this.bounce = x;
  }

  private emit(type: GaitEventType, pair: number, amount: number): void {
    if (this.eventCount >= this.events.length) return;
    const e = this.events[this.eventCount++];
    e.type = type;
    e.pair = pair;
    e.amount = amount;
  }

  /** The axle's height when it is `u` along from the pads carrying it: the top of a pendulum's arc, flattened by `VAULT`. */
  private vault(u: number): number {
    const a = this.cfg.AXLE;
    return a - this.cfg.VAULT * (a - Math.sqrt(a * a - u * u));
  }

  /** Works the pose out from where the body and the pads are. */
  private solve(): void {
    const c = this.cfg;
    const p = this.pose;
    const way = this.way;
    const fx = -Math.sin(way);
    const fz = -Math.cos(way);
    const rx = Math.cos(way);
    const rz = -Math.sin(way);
    const swing = 1 - this.stance;
    const walking = this.mode === 'walk';
    const span = this.until - this.from;
    const here = walking ? this.ahead(this.stance) : 0;
    const liftAt = this.from + c.DOUBLE_SUPPORT * span;
    const landAt = this.until - c.DOUBLE_SUPPORT * span;

    // The weight passes from one pair to the other while both are down, and the axle's height with it.
    let height = this.vault(this.ahead(this.stance));
    if (walking && span > 1e-6) {
      let share = 0;
      if (!this.lifted) share = 0.5 * (1 - clamp01((here - this.from) / (liftAt - this.from)));
      else if (this.landed) share = 0.5 * clamp01((here - landAt) / (this.until - landAt));
      if (share > 0) height += (this.vault(this.ahead(swing)) - height) * share;
    }
    p.x = this.x;
    p.z = this.z;
    p.yaw = this.yaw;

    let air = 0;
    let lift = 0;
    if (walking && this.lifted && !this.landed) {
      air = clamp01((here - liftAt) / (landAt - liftAt));
      const s = Math.sin(Math.PI * air);
      lift = (c.LIFT + c.LIFT_PER_STRIDE * this.stride) * s * s;
    } else if (this.mode === 'pivot') {
      air = this.twist / 0.85;
      lift = c.PIVOT_LIFT * smooth(this.twist / 0.2) * smooth((1 - this.twist) / 0.2);
    }
    const along = smooth(air);

    for (let i = 0; i < 4; i++) {
      let u: number;
      let up = 0;
      if (this.down[i]) {
        const dx = this.padX[i] - this.x;
        const dz = this.padZ[i] - this.z;
        u = dx * fx + dz * fz;
        p.side[i] = this.lead * (dx * rx + dz * rz) - this.hip[i];
        p.padYaw[i] = wrapHalf(this.padTurn[i] - this.yaw);
      } else {
        // In the air a slab can only swing about the axle, so sideways it goes round with the body
        // and its pad comes square as it travels. Walking, its way forward is laid out over the
        // deck, from where it left to where it will come down: it leaves and meets the deck without
        // scuffing along it.
        if (walking) {
          const on = this.until - here + this.reach;
          const ax = this.fromX[i] + (this.x + fx * on - this.fromX[i]) * along;
          const az = this.fromZ[i] + (this.z + fz * on - this.fromZ[i]) * along;
          u = (ax - this.x) * fx + (az - this.z) * fz;
        } else u = this.lead * this.fromAlong[i] * (1 - along);
        p.side[i] = this.fromSide[i] * (1 - along);
        p.padYaw[i] = this.fromTurn[i] * (1 - along);
        up = lift;
      }
      this.fore[i] = u;
      this.high[i] = up;
    }

    // It rides no higher than its longest-stretched leg reaches and no lower than its most drawn-in leg allows, whatever it is told.
    const shortest = c.AXLE - c.LEG_IN;
    const longest = c.AXLE + c.LEG_OUT;
    let axle = height + this.rise + this.bounce;
    for (let i = 0; i < 4; i++) axle = Math.max(axle, this.high[i] + Math.sqrt(Math.max(shortest * shortest - this.fore[i] * this.fore[i], 0)));
    for (let i = 0; i < 4; i++) axle = Math.min(axle, this.high[i] + Math.sqrt(Math.max(longest * longest - this.fore[i] * this.fore[i], 0)));
    p.axle = axle;
    for (let i = 0; i < 4; i++) {
      const up = this.high[i];
      const drop = axle - up;
      p.pitch[i] = this.lead * Math.atan2(this.fore[i], drop);
      p.length[i] = Math.hypot(this.fore[i], drop);
      p.padTilt[i] = up > 0 ? p.pitch[i] * 0.3 * Math.min(1, up / c.LIFT) : 0;
      p.planted[i] = this.down[i];
    }
    if (this.raised >= 0) {
      const i = this.raised;
      const k = smooth(this.moveAt / 0.3) * smooth((1 - this.moveAt) / 0.3);
      if (k > 0) {
        p.pitch[i] += (this.movePitch - p.pitch[i]) * k;
        p.length[i] = Math.max(p.length[i] - this.moveShorten * k, shortest);
        p.padTilt[i] = p.pitch[i] * 0.3 * k;
        p.planted[i] = 0;
      }
    }
  }
}
