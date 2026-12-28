/**
 * ORION's walk: where the frame stands and where each of its four slabs is, from one command a
 * frame. The slabs hang side by side on one axle; the outer pair and the inner pair take turns as
 * legs. A pad that is on the deck is kept as a place in the ship and never worked out again while
 * it stays down: the body is carried over it, and that leg's angle and length are whatever reaches
 * it from the axle. So a planted pad cannot slide, whatever the speed or the frame rate. The pair
 * in the air is brought forward by how far the body has come, not by the clock.
 *
 * It goes faster by stepping longer and hardly by stepping quicker (`CADENCE`). Its slabs reach only so
 * far apart (`STRIDE_MAX`): what a step is longer than that, it crosses with both pairs off the deck, low
 * and level, the way somebody runs with long strides.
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
  /** How far the body leans to its left, turned about the deck under it. The pads stay flat where they are. */
  roll: number;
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
/** A pad just set down gives a turn this share of its side play, and keeps the rest for when it carries. */
const LANDED_SHARE = 0.5;
/** Turning on the move: the most turn (rad) it asks the pads about at once, and how many times the even rate it spends what they will give in a step at. */
const TURN_LOOK = 0.6;
const TURN_FIRST = 1.4;
/** A last step may ask it to stop this much shorter than its brakes can, and no more. */
const STOP_SHORT = 0.001;
/** The speed a step is measured for is the one it will be doing this long (seconds) into it. */
const STEP_LOOK = 0.25;
/** A step cut short still sets its pads this far on from the others. */
const STEP_CLEAR = 0.45;
/** How far off a pair in the air is to come down, and how far ahead: changed, they are taken up over about this many metres of the frame's way. */
const SWING_EASE = 0.25;
/** The speed it brakes from is the one it has been at for about this long (seconds). */
const CRUISE_SECONDS = 0.15;
/** How quickly the axle's height follows what the walk asks of it (seconds). */
const RIDE_SECONDS = 0.035;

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

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** How hard it brakes from a speed: so as to stand in `STOP_SECONDS`, within what it can and what looks like anything. */
export function brakes(cfg: GaitConfig, speed: number): number {
  return Math.min(cfg.DECEL, Math.max(cfg.DECEL_LEAST, speed / cfg.STOP_SECONDS));
}

/** How far it goes in braking from a speed; the step it is in may take it farther. */
export function braking(cfg: GaitConfig, speed: number): number {
  return (speed * speed) / (2 * brakes(cfg, speed));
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
    roll: 0,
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
  /** Each pair in the air: how much of its swing it has made (0 to 1), how far the frame goes in the whole of that, and how far ahead of the axle it is to come down. */
  private readonly air = new Float64Array(2);
  private readonly sweep = new Float64Array(2);
  private readonly aim = new Float64Array(2);
  /** Each pad in the pose being worked out: how far along the way from under the axle, and how far off the deck. */
  private readonly fore = new Float64Array(4);
  private readonly high = new Float64Array(4);

  /** The pair carrying the body; between steps, the one that last did. */
  private stance = OUTER;
  /**
   * This step, by how far ahead of the carrying pair's pads the axle is: where it started; where the other pair leaves the deck, if it had not already;
   * where the carrying pair does, if this step is longer than the slabs reach; where the other pair comes down; and where that takes over. Then how far
   * ahead of the axle that is, how long the step is, pads to pads, and the most speed that keeps it a calm one.
   */
  private from = 0;
  private lifts = 0;
  private toe = 0;
  private lands = 0;
  private until = 0;
  private reach = 0;
  private stride = 0;
  private calm = Infinity;
  private lifted = false;
  private flown = false;
  /** Off the deck, how far it has come since: it may be turning, and the pads it left are no measure of its way then. */
  private glided = 0;
  private landed = false;
  private last = false;
  /** Its last step, and too short for a pair to be lifted and set down in: it comes to rest over the pads as they are, and leaves what is left of a turn for when it stands. */
  private coast = false;
  /** Stopping to turn: the way wanted is too far round to steer to. */
  private halting = false;

  /** A turn on the spot: progress 0 to 1, the yaw it began at, how far this twist goes, how long it takes. */
  private twist = 0;
  private twistFrom = 0;
  private twistBy = 0;
  private twistTime = 1;

  /** The speed it was going before it began to brake, which says how hard it does. */
  private cruise = 0;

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

  /** The step the axle's rise and fall is measured by, how high it rides, and how far the body leans the way it is going. */
  private wave = 1;
  private ride = 0;
  private lean = 0;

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
    this.ride = this.cfg.AXLE;
    this.lean = 0;
    this.cruise = 0;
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
      this.carriage(dt, cmd);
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

  /** How long a step is at a speed: as long as its cadence there makes it. */
  private usual(speed: number): number {
    const rows = this.cfg.CADENCE;
    let i = 1;
    while (i < rows.length - 1 && speed > rows[i][0]) i++;
    const k = clamp01((speed - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]));
    return Math.max(this.cfg.STRIDE_MIN, speed / lerp(rows[i - 1][1], rows[i][1], k));
  }

  /** How hard it sets off for a speed: so as to have it in `START_SECONDS`, within what it can and what looks like anything. */
  private gain(speed: number): number {
    const c = this.cfg;
    return Math.min(c.ACCEL, Math.max(c.ACCEL_LEAST, speed / c.START_SECONDS));
  }

  /** How far along its step the axle is, from the pads that carry it, or carried it off the deck. */
  private get here(): number {
    return this.flown ? this.toe + this.glided : this.ahead(this.stance);
  }

  /** How far ahead of a pair's pads the axle is, along the way. */
  private ahead(pair: number): number {
    const way = this.way;
    const [p, q] = PAIRS[pair];
    const mx = (this.padX[p] + this.padX[q]) / 2;
    const mz = (this.padZ[p] + this.padZ[q]) / 2;
    return (this.x - mx) * -Math.sin(way) + (this.z - mz) * -Math.cos(way);
  }

  /**
   * Starts a step on the carrying pair. The step's length is settled here: as long as the speed asks,
   * or whatever divides the distance left so the last pads come down exactly where it is to stop. No
   * step is so short for its pace that its pads would be up for less than `STEP_LEAST`, and a short
   * one is taken slowly, not quickly (`calm`).
   */
  private beginStep(cmd: GaitCommand): void {
    const c = this.cfg;
    const swing = 1 - this.stance;
    const from = this.ahead(this.stance);
    // From the carrying pads to where the axle comes to rest: as far as it was told, and never less
    // than it takes to slow down from this speed.
    const going = this.going(cmd);
    const brake = (this.speed * this.speed) / (2 * this.slow());
    let left = Math.max(going ? cmd.remain - this.gone : 0, brake) + from;
    const pace = Math.max(this.speed, c.CREEP);
    this.from = from;
    // The other pair is up already if it left the deck before this one was down.
    this.lifted = this.down[PAIRS[swing][0]] === 0;
    this.flown = false;
    this.landed = false;
    this.last = false;
    this.coast = false;
    // Its last step, unless it is going too fast to stop by the end of it, braking as hard as it can: then one short step more.
    if (left <= (going ? c.ARRIVE : STEP_CLEAR / 2) && (this.speed * this.speed) / (2 * c.DECEL) + from <= STOP_SHORT) {
      this.until = this.toe = this.reach = 0;
      this.lifts = from * (1 - c.DOUBLE_SUPPORT);
      this.lands = from * c.DOUBLE_SUPPORT;
      this.stride = -2 * from;
      this.calm = -from / (c.STEP_SECONDS / 2);
      this.last = true;
      this.coast = !this.lifted && this.lands - this.lifts < pace * c.STEP_LEAST;
      if (from >= -1e-6) this.arrive();
      return;
    }
    // Stopping just anywhere, it does not set its pads down right beside the pair on the deck, which will be turned by then if it is turning.
    if (!going) left = Math.max(left, STEP_CLEAR);
    // Turning, it steps shorter: there is then more leg to spare for the turn.
    const turning = clamp01(Math.abs(wrapAngle(cmd.heading - this.way)) / c.TURN_STEP_AT);
    const to = going ? cmd.speed : 0;
    const soon = to > this.speed ? Math.min(to, this.speed + this.gain(to) * STEP_LOOK) : Math.max(to, this.speed - this.slow() * STEP_LOOK);
    const usual = this.usual(Math.max(soon, c.CREEP)) * (1 - (1 - c.TURN_STEP) * turning);
    let length = usual;
    if (left <= Math.max(Math.min(usual * 1.35, c.STRIDE_MAX), usual * 1.1)) length = left;
    else {
      const steps = Math.ceil(left / usual);
      if (steps <= 3) length = left / steps;
    }
    // Both pairs are down for a while between steps, so long as the slabs reach for it.
    const both = clamp01(Math.min((c.STRIDE_MAX / length - 1) / 2, c.DOUBLE_SUPPORT)) * length;
    const behind = this.lifted ? 0 : Math.max(0, Math.min(both, c.STRIDE_MAX / 2 + 0.03 - this.ahead(swing)));
    this.reach = Math.min(length, c.STRIDE_MAX) / 2;
    this.until = Math.max(length - this.reach, from + behind + both + pace * c.STEP_LEAST);
    if (this.until >= left) {
      this.until = left;
      this.last = true;
      this.coast = !this.lifted;
    }
    this.reach = Math.max(length - this.until, 0);
    this.stride = length;
    this.lifts = from + behind;
    // Farther than the slabs reach apart, the carrying pair leaves the deck before the other is down.
    const off = this.until - c.STRIDE_MAX / 2;
    this.toe = off > c.GLIDE_LEAST ? c.STRIDE_MAX / 2 : this.until;
    this.lands = off > c.GLIDE_LEAST ? this.until : this.until - both;
    this.calm = (this.until - from) / (from > -0.1 ? c.STEP_SECONDS / 2 : c.STEP_SECONDS);
  }

  /** How hard it brakes: by the speed it was at before it began to. */
  private slow(): number {
    return brakes(this.cfg, this.cruise);
  }

  /** How far the axle still has to go before it is at rest. */
  private toRest(cmd: GaitCommand): number {
    const { here } = this;
    const planned = this.until - here + this.reach;
    return this.going(cmd) ? Math.max(cmd.remain - this.gone, planned) : planned;
  }

  /**
   * Told to stop, or to go a good deal slower, in the middle of a step: the pair in the air comes down sooner, as soon as
   * it can be there in good time, and it leaves the deck for less of a way or not at all. Not once it has.
   */
  private cutShort(speed: number): void {
    if (!this.lifted || this.flown || this.landed || this.coast || this.reach === 0) return;
    const c = this.cfg;
    const { here } = this;
    const both = this.until - this.lands;
    const soonest = here + Math.max(this.speed, c.CREEP) * c.CUT_SECONDS * (1 - this.air[1 - this.stance]);
    const wanted = speed > 0 ? this.usual(Math.max(speed, this.speed - this.slow() * STEP_LOOK)) : here + (this.speed * this.speed) / (2 * this.slow());
    // Nor right beside the pair on the deck, which may be turned by now.
    const lands = Math.max(soonest, STEP_CLEAR - this.reach - both, Math.min(wanted - this.reach - both, c.STRIDE_MAX / 2 + this.speed * c.GLIDE_SECONDS));
    if (lands >= this.lands - (speed > 0 ? 0.05 : 0)) return;
    this.lands = lands;
    this.until = lands + both;
    this.last = false;
    if (this.until - c.STRIDE_MAX / 2 <= c.GLIDE_LEAST) this.toe = this.until;
  }

  private walk(dt: number, cmd: GaitCommand): void {
    const c = this.cfg;
    let time = dt;
    for (let guard = 0; guard < 64 && time > 1e-9 && this.mode === 'walk'; guard++) {
      if (Math.abs(wrapAngle(cmd.heading - this.way)) > c.PIVOT_STOP && cmd.speed > 0) this.halting = true;
      const tick = Math.min(time, TICK);
      const going = this.going(cmd);
      this.cutShort(going ? cmd.speed : 0);
      const rest = Math.max(this.toRest(cmd), 0);
      // The most it can be doing and still stop in the distance left, braking from the end of this tick; harder than it would, if its last step is to be its last.
      const slow = this.last && rest > 1e-3 ? Math.max(this.slow(), Math.min(c.DECEL, (this.speed * this.speed) / (2 * rest))) : this.slow();
      const brake = slow * tick;
      const most = Math.sqrt(brake * brake + 2 * slow * rest) - brake;
      // Told to stop in the middle of a step, it keeps its pace to where the step can end rather than crawl there.
      let want = Math.min(going ? cmd.speed : Math.max(this.speed, c.STEP_PACE), most);
      if (!this.coast) want = Math.min(want, this.calm);
      if (want < c.CREEP) want = c.CREEP;
      const before = this.speed;
      let speed = before < want ? Math.min(want, before + this.gain(cmd.speed) * tick) : Math.max(want, before - brake);
      // Off the deck there is nothing to push against: it only sheds what it must to stop where it is to, and never so much as to hang there.
      if (this.flown) speed = Math.max(Math.min(before, most), before - brake, (this.until - this.toe) / c.GLIDE_SECONDS);

      const next = this.coast ? this.until : !this.lifted ? this.lifts : !this.flown && this.toe < this.until ? this.toe : !this.landed ? this.lands : this.until;
      const { here } = this;
      const room = Math.max(next - here, 0);
      let go = speed * tick;
      let used = tick;
      if (go >= room) {
        go = room;
        used = room / speed;
        speed = before + ((speed - before) * used) / tick;
      }
      this.speed = speed;
      if (speed > this.cruise) this.cruise = speed;
      else if (want >= before) this.cruise += (speed - this.cruise) * (1 - Math.exp(-used / CRUISE_SECONDS));
      if (go > 0) {
        this.carry(go, here);
        const way = this.way;
        this.x += -Math.sin(way) * go;
        this.z += -Math.cos(way) * go;
        this.gone += go;
        if (this.flown) this.glided += go;
        this.steer(used, cmd);
      }
      time -= used;
      if (this.here >= next - 1e-9) this.pass(cmd);
    }
  }

  /** Brings what is in the air on by `go` metres of the frame's way, from where the axle was `here` along. */
  private carry(go: number, here: number): void {
    const swing = 1 - this.stance;
    if (this.lifted && !this.landed) this.bring(swing, go, this.lands - here, this.reach + this.until - this.lands);
    // The pair that has just carried it comes down at the end of the next step, as long a one as this for all that is known.
    if (this.flown) this.bring(this.stance, go, this.until - here + this.stride, this.reach);
    this.wave += (Math.max(this.stride, this.cfg.STRIDE_MIN) - this.wave) * (1 - Math.exp(-go / 0.5));
  }

  private bring(pair: number, go: number, due: number, ahead: number): void {
    const at = this.air[pair];
    const k = 1 - Math.exp(-go / SWING_EASE);
    // The whole of its swing, at the rate it now has to go: what is left of the way for what is left of the swing.
    if (at < 0.95) this.sweep[pair] += (due / (1 - at) - this.sweep[pair]) * k;
    this.aim[pair] += (ahead - this.aim[pair]) * k;
    this.air[pair] = due > go ? at + ((1 - at) * go) / due : 1;
  }

  /**
   * Turns toward the way wanted, no harder than its speed lets it lean into. The frame swings round
   * the middle of the pair carrying it, as far as the pads on the deck allow: what they will give
   * before this step is out it spends over what is left of the step, most of it first, and it
   * gathers and sheds the turn no faster than `TURN_SLEW`. Off the deck it turns about itself.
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
    const { here } = this;
    const left = Math.max(((this.flown ? this.until : this.toe) - here) / pace, dt);
    let most = Math.min(Math.abs(off) * c.TURN_GAIN, c.TURN_RATE, c.TURN_ACCEL / pace, (TURN_FIRST * give) / left);
    if (this.coast) most = 0;
    // Four pads on the deck give it next to nothing: if both pairs are to be down at once, it has shed the turn by the time the one in the air is.
    if (this.lifted && !this.landed && this.lands < this.until) most = Math.min(most, (c.TURN_SLEW * Math.max(this.lands - here, 0)) / pace);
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
    if (this.flown) {
      this.swungX = this.x;
      this.swungZ = this.z;
      return true;
    }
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
   * a yaw, as a share of what each can give: a pad's side play, and how far one pad of a pair sits
   * ahead of the other (the frame turned over them). Over one is more than there is.
   */
  private strain(x: number, z: number, yaw: number): number {
    const c = this.cfg;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const [first, second] = PAIRS[this.stance];
    let worst = 0;
    for (let i = 0; i < 4; i++) {
      if (!this.down[i]) continue;
      if (Math.abs(wrapHalf(this.padTurn[i] - yaw)) > c.PAD_TURN) return Infinity;
      const dx = this.padX[i] - x;
      const dz = this.padZ[i] - z;
      const fresh = this.landed && i !== first && i !== second;
      const side = Math.abs(dx * -fz + dz * fx - this.hip[i]) / (fresh ? c.WALK_FLOAT * LANDED_SHARE : c.WALK_FLOAT);
      if (side > worst) worst = side;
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

  /** The next thing in a step: the swinging pair leaves the deck, the carrying one does, the swinging one comes down, or it takes the weight. */
  private pass(cmd: GaitCommand): void {
    const c = this.cfg;
    const swing = 1 - this.stance;
    const stopping = this.last && !this.going(cmd) && (this.speed * this.speed) / (2 * this.slow()) <= STOP_SHORT;
    if (this.coast) {
      if (stopping) this.arrive();
      else this.beginStep(cmd);
    } else if (!this.lifted) {
      this.lifted = true;
      this.leave(swing, this.lands - this.lifts, this.reach + this.until - this.lands);
    } else if (!this.flown && this.toe < this.until) {
      this.flown = true;
      this.glided = 0;
      // Slower by now than it was to be, it comes down sooner: nothing hangs in the air.
      this.until = this.lands = Math.min(this.until, this.toe + Math.max(this.speed * c.GLIDE_SECONDS, c.GLIDE_LEAST));
      this.leave(this.stance, this.until - this.toe + this.stride, this.reach);
    } else if (!this.landed) {
      this.landed = true;
      const on = this.until - this.here + this.reach;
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

  /** A pair leaves the deck, to go `sweep` of the frame's way in the air and come down `ahead` of the axle. */
  private leave(pair: number, sweep: number, ahead: number): void {
    for (const i of PAIRS[pair]) this.lift(i);
    this.air[pair] = 0;
    this.sweep[pair] = sweep;
    this.aim[pair] = ahead;
    this.emit('lift', pair, this.speed);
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

  /**
   * The axle's height over the deck, by where it is in its step. Walking, it rides up over the pads that carry it and
   * down as it passes from one pair to the other; leaving the deck between steps, it is the other way about: it gives
   * a little over them, and is at its highest off the deck. Between the two it hardly rises or falls at all.
   */
  private level(): number {
    const c = this.cfg;
    if (this.mode !== 'walk') return c.AXLE;
    const half = Math.min(this.wave, c.STRIDE_MAX) / 2;
    const bob = c.VAULT * (c.AXLE - Math.sqrt(c.AXLE * c.AXLE - half * half));
    const off = smooth((this.wave - c.STRIDE_MAX) / (c.GLIDE_FULL - c.STRIDE_MAX));
    return lerp(c.AXLE - bob / 2, c.GLIDE_AXLE, off) + lerp(bob / 2, -c.GLIDE_BOB, off) * Math.cos((TAU * this.here) / this.wave);
  }

  /** How the body is carried over the walk: how high, and how it leans. Into a turn it leans before it turns; and a little from side to side with its steps. */
  private carriage(dt: number, cmd: GaitCommand): void {
    const c = this.cfg;
    const to = this.level();
    this.ride = to + (this.ride - to) * Math.exp(-dt / RIDE_SECONDS);
    if (Math.abs(this.ride - to) < 1e-6) this.ride = to;
    let lean = 0;
    if (this.mode === 'walk') {
      const pace = Math.min(1, this.speed / 2);
      const off = wrapAngle(cmd.heading - this.way);
      if (this.going(cmd)) lean = Math.max(-c.LEAN, Math.min(c.LEAN, c.LEAN_LEAD * off * pace + c.LEAN_TURN * this.spin * this.speed));
      const span = this.until - this.from;
      if (span > 1e-6) lean += c.SWAY * pace * Math.sin(Math.PI * clamp01((this.here - this.from) / span)) * (this.stance === OUTER ? 1 : -1);
    }
    this.lean = lean + (this.lean - lean) * Math.exp(-c.LEAN_RATE * dt);
    if (Math.abs(this.lean) < 1e-6 && lean === 0) this.lean = 0;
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
    const walking = this.mode === 'walk';
    p.x = this.x;
    p.z = this.z;
    p.yaw = this.yaw;
    p.roll = this.lead * this.lean;
    const tilt = Math.sin(p.roll);
    const upright = Math.cos(p.roll);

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
        // and its pad comes square as it travels.
        const pair = i === 0 || i === 3 ? OUTER : INNER;
        const air = walking ? this.air[pair] : clamp01(this.twist / 0.85);
        const along = smooth(air);
        const from = this.lead * this.fromAlong[i];
        if (walking) {
          // Its way forward is laid out over the deck, from where it left to where it will come down: it leaves and
          // meets the deck without scuffing along it. In a long step, where that would have a leg trail farther than
          // it reaches, it goes with the body sooner.
          const sweep = Math.min(this.sweep[pair], c.SWING_DRAG);
          const to = pair === this.stance ? this.aim[pair] : lerp(this.aim[pair], this.reach + this.until - this.lands, along);
          u = lerp(from, to, along) - sweep * air * (1 - air) * (1 - 2 * air);
          const s = Math.sin(Math.PI * air);
          up = Math.min(c.LIFT + c.LIFT_PER_STRIDE * this.stride, c.LIFT_MOST) * s * s;
        } else {
          u = from * (1 - along);
          up = c.PIVOT_LIFT * smooth(this.twist / 0.2) * smooth((1 - this.twist) / 0.2);
        }
        p.side[i] = this.fromSide[i] * (1 - along);
        p.padYaw[i] = this.fromTurn[i] * (1 - along);
      }
      this.fore[i] = u;
      // Off the deck, as the leaning body has it: the side it leans to is nearer the deck.
      this.high[i] = (up - (this.hip[i] + p.side[i]) * tilt) / upright;
      p.planted[i] = this.down[i];
      p.padTilt[i] = up;
    }

    // It rides no higher than its longest-stretched leg reaches and no lower than its most drawn-in leg allows, whatever it is told.
    const shortest = c.AXLE - c.LEG_IN;
    const longest = c.AXLE + c.LEG_OUT;
    let axle = this.ride + this.rise + this.bounce;
    for (let i = 0; i < 4; i++) axle = Math.max(axle, this.high[i] + Math.sqrt(Math.max(shortest * shortest - this.fore[i] * this.fore[i], 0)));
    for (let i = 0; i < 4; i++) axle = Math.min(axle, this.high[i] + Math.sqrt(Math.max(longest * longest - this.fore[i] * this.fore[i], 0)));
    p.axle = axle;
    for (let i = 0; i < 4; i++) {
      const drop = axle - this.high[i];
      p.pitch[i] = this.lead * Math.atan2(this.fore[i], drop);
      p.length[i] = Math.hypot(this.fore[i], drop);
      p.padTilt[i] = p.padTilt[i] > 0 ? p.pitch[i] * 0.3 * Math.min(1, p.padTilt[i] / c.LIFT) : 0;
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
