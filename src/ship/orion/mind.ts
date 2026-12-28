/**
 * What ORION's walking frame does from one moment to the next (DECISIONS D-56 and D-65). Through the story it leads: a few
 * metres ahead of the player along the way to what they are to do next. It stops and turns to them when they fall
 * behind, comes back for them when it has lost sight of them, takes the lead again when they have run past it, and
 * stands beside the thing once it is there. With nowhere to lead it walks with them; told to stay, it stays.
 *
 * It decides; the walk (gait.ts) and the way-finding (nav.ts) do. Each frame it reads what the game tells it (`Senses`)
 * and gives the walk one command. While the game has the player's attention (`held`) it comes to rest where it is.
 *
 * It never jumps where it could be seen to. Left behind and out of sight, it may be put down again nearer the player,
 * at a place they cannot see either (`slip`): that is how a frame that can turn only as fast as it can plant its feet
 * keeps ahead of somebody who runs.
 *
 * No imports but the walk's, so tools/test-orion.mjs loads it straight into Node; the numbers come in as the ORION table
 * (content/tuning.ts).
 */
import type { ORION } from '../../content/tuning';
import { brakes, braking } from './gait';
import type { GaitCommand, OrionGait } from './gait';
import type { NavPath, OrionNav } from './nav';

export type MindConfig = typeof ORION;

/** The most a turn of `off` radians made walking at `speed` swings the frame wide of the line it turns onto (tools/test-orion-walk.mjs holds the walk to it). */
export function swingRoom(cfg: MindConfig, speed: number, off: number): number {
  return off * (cfg.SWING + speed * (cfg.SWING_LAG + cfg.SWING_TURN * off));
}

/**
 *   asleep     drawn down, its lamps out, until it is told to get up
 *   waking     its lamps come up, then it stands
 *   idle       standing about: by what it has led to, or where it was told to stay
 *   moving     walking a few steps to somewhere better to stand
 *   following  nowhere to lead to: keeping near the player as they walk
 *   leading    walking ahead of the player to what they are to do next
 *   waiting    stopped on the way, turned to the player
 *   back       coming back for a player it cannot see
 *   showing    turned to the thing, one slab raised at it
 */
export type Mode = 'asleep' | 'waking' | 'idle' | 'moving' | 'following' | 'leading' | 'waiting' | 'back' | 'showing';
export type Lamp = 'sleep' | 'idle' | 'talk' | 'lead' | 'wait';

/** What the player is to do next: where they stand for it, and the thing itself; and where it should stand meanwhile, if that matters. */
export interface Goal {
  x: number;
  z: number;
  tx: number;
  tz: number;
  by: { x: number; z: number } | null;
}

export interface Senses {
  /** The player on the deck, and the way they face (0 looks down -Z, positive to the left). */
  px: number;
  pz: number;
  yaw: number;
  /** The game has the player's attention: a puzzle, a seat, a cutscene, a coach mark. */
  held: boolean;
  /** They are talking to it: it stands and faces them. */
  talking: boolean;
  /** The line on screen is one of ORION's: the frame is seen to say it. */
  speaking: boolean;
  /** It is near the camera and in view. */
  watched: boolean;
  goal: Goal | null;
}

/** Whether a place is out of the player's sight whichever way they turn: behind a wall, in a room not drawn. */
export type Blind = (x: number, z: number) => boolean;

const TAU = Math.PI * 2;

function wrap(a: number): number {
  let r = (a + Math.PI) % TAU;
  if (r < 0) r += TAU;
  return r - Math.PI;
}

/** The frame reads the same from either broad face, so a turn is measured to the nearer one. */
function half(a: number): number {
  let r = (a + Math.PI / 2) % Math.PI;
  if (r < 0) r += Math.PI;
  return r - Math.PI / 2;
}

interface Spot {
  x: number;
  z: number;
}

/** The point `d` metres along a way from its start, or its end. */
export function along(way: NavPath, d: number, out: Spot): void {
  const p = way.points;
  let left = d;
  for (let i = 1; i < way.count; i++) {
    const ax = p[2 * i - 2];
    const az = p[2 * i - 1];
    const len = Math.hypot(p[2 * i] - ax, p[2 * i + 1] - az);
    if (left <= len && len > 0) {
      out.x = ax + ((p[2 * i] - ax) * left) / len;
      out.z = az + ((p[2 * i + 1] - az) * left) / len;
      return;
    }
    left -= len;
  }
  out.x = p[2 * way.count - 2];
  out.z = p[2 * way.count - 1];
}

/** How far along a way the point of it nearest to (x, z) is; how far off it that is, in `off`. */
export function reachedOn(way: NavPath, x: number, z: number, off?: { d: number }): number {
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
  if (off) off.d = best;
  return at;
}

export class OrionMind {
  readonly cfg: MindConfig;
  readonly gait: OrionGait;
  readonly nav: OrionNav;

  mode: Mode = 'asleep';
  lamp: Lamp = 'sleep';
  /** 0 asleep to 1 awake. */
  awake = 0;
  /** Told to stay: it keeps to where it was left until it is asked to lead again, or there is something else to do. */
  stayed = false;
  /** Come to the thing it was leading to, and standing by it. */
  parked = false;
  /** The shut door it is stopped beside (a place in nav.portals), or -1. */
  shutDoor = -1;
  /** How far ahead of the player it is, along their way: less than nothing when they have passed it. */
  ahead = 0;
  /** How many times it has been put down out of sight: the tests read it. */
  slips = 0;

  private readonly blind: Blind;
  private readonly rand: () => number;
  /** The player's way to the thing, looked for again every `LOOK`. */
  readonly way: NavPath;
  private wayLength = 0;
  private led = false;
  private lookAt = 0;
  private own: NavPath;
  /** A way found while it walks, till it is known whether it can be turned onto. */
  private spare: NavPath;
  private readonly cmd: GaitCommand = { speed: 0, heading: 0, remain: 0, face: NaN, rise: 0 };
  private readonly at = { x: 0, z: 0 };
  private readonly on = { x: 0, z: 0 };
  private readonly off = { d: 0 };

  private time = 0;
  private since = 0;
  /** The mode to go back to after walking somewhere or showing something. */
  private after: Mode = 'idle';
  /** How fast it walks an errand of its own. */
  private pace = 0;

  private hasWay = false;
  private leg = 1;
  /** Walking the way it has to its end, having found one since that it cannot turn onto as it goes. */
  private keeping = false;
  /** The way it is on, as last measured: how far to its next stop, to its end, and to its next rounded corner. */
  private toStop = 0;
  private toEnd = 0;
  private toEase = 0;
  private stale = false;
  private plannedAt = 0;
  /** After looking for a way and finding none, when it looks again. */
  private retryAt = 0;
  private planX = 0;
  private planZ = 0;
  private bestRest = Infinity;
  private progressAt = 0;
  private facing = NaN;

  private tracked = false;
  private lastX = 0;
  private lastZ = 0;
  private pvx = 0;
  private pvz = 0;

  private nearFor = 0;
  private parkAt = 0;
  private yieldAt = 0;
  private fidgetAt = 0;
  /** Following, where the player stood when it last stepped out of their way: it stays put till they move on. */
  private asideX = NaN;
  private asideZ = NaN;
  /** Following, which side of the player's way it keeps to, and whether its way ends there. */
  private side = 1;
  private flanking = false;
  private flanked = false;

  private goalX = NaN;
  private goalZ = NaN;
  /** Seconds since it could last see the player, and since they passed it. */
  private unseenFor = 0;
  private passedFor = 0;
  /** How long ago the player was last coming along their way: 2 LOST_SECONDS for just now, and running down. */
  private comingFor = 0;
  /** Walking, the player is in its way and it is stopping short of them. */
  private barred = false;
  /** Waiting, it is still on its way to the place to do that; and since when it has been waiting. */
  private going = false;
  private heldAt = 0;
  /** Where the player stood when it last looked for a way round them. */
  private stoodX = NaN;
  private stoodZ = NaN;
  private showYaw = 0;
  private pointed = false;
  /** It has pointed the thing out: once for each thing it leads to. */
  private shown = false;

  constructor(cfg: MindConfig, gait: OrionGait, nav: OrionNav, ways: [NavPath, NavPath, NavPath], blind: Blind, rand: () => number) {
    this.cfg = cfg;
    this.gait = gait;
    this.nav = nav;
    [this.way, this.own, this.spare] = ways;
    this.blind = blind;
    this.rand = rand;
  }

  // ------------------------------------------------------------------ told

  /** Stands it somewhere: up, or asleep. Not a move: for where it starts, and out of sight. */
  place(x: number, z: number, yaw: number, awake = true): void {
    const c = this.cfg;
    this.gait.place(x, z, yaw, awake ? 0 : -c.CROUCH);
    this.mode = awake ? 'idle' : 'asleep';
    this.awake = awake ? 1 : 0;
    this.since = this.time;
    this.hasWay = false;
    this.keeping = false;
    this.stale = false;
    this.shutDoor = -1;
    this.facing = NaN;
    this.asideX = NaN;
    this.unseenFor = this.passedFor = 0;
    this.fidgetAt = this.time + c.FIDGET_MIN;
  }

  /** Gets up, from asleep. */
  wake(): void {
    if (this.mode === 'asleep') this.mode = 'waking';
  }

  /** Stay here, or lead on. */
  stay(on: boolean): void {
    if (this.stayed === on) return;
    this.stayed = on;
    this.hasWay = false;
    this.parked = false;
    this.asideX = NaN;
    if (this.awake >= 1) this.mode = 'idle';
  }

  /** The deck or a door has changed: any way it has may be out of date. */
  changed(): void {
    this.stale = true;
    this.lookAt = 0;
  }

  /**
   * Whether the way it is walking goes through an opening (a place in nav.portals) that it has not come through yet. Leading,
   * that is the player's way to the thing and not only the few metres of it that it is ahead by: a door close to where it
   * stood when they set off is told in time to be out of its way.
   */
  goesBy(portal: number): boolean {
    if (!this.hasWay || this.mode === 'idle' || (this.mode === 'waiting' && !this.going)) return false;
    return this.comesTo(this.own, portal) || (this.mode === 'leading' && this.led && this.comesTo(this.way, portal));
  }

  /** Whether the frame has yet to come to where a way goes through an opening. By the way itself: it may well end on the side it began. */
  private comesTo(way: NavPath, portal: number): boolean {
    if (!way.doors.subarray(0, way.doorCount).includes(portal)) return false;
    const { axis, at, centre, width } = this.nav.portals[portal];
    const p = way.points;
    const [n, m] = axis === 'z' ? [1, 0] : [0, 1];
    let run = 0;
    for (let i = 2; i < 2 * way.count; i += 2) {
      const from = p[i - 2 + n] - at;
      const to = p[i + n] - at;
      const len = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      if (from * to <= 0 && from !== to) {
        const k = from / (from - to);
        if (Math.abs(p[i - 2 + m] + (p[i + m] - p[i - 2 + m]) * k - centre) <= width / 2) return reachedOn(way, this.gait.x, this.gait.z) < run + k * len;
      }
      run += len;
    }
    return false;
  }

  /** What it is about, in a word: for the tools. */
  get state(): 'lead' | 'wait' | 'back' | 'park' | 'idle' {
    if (this.mode === 'waiting') return 'wait';
    if (this.mode === 'back') return 'back';
    if (this.parked && !this.stayed) return 'park';
    return this.mode === 'leading' ? 'lead' : 'idle';
  }

  /** How far it is from the player. */
  distance(s: Senses): number {
    return Math.hypot(this.gait.x - s.px, this.gait.z - s.pz);
  }

  /** Whether the player can speak to it from where they are: near by, or, if they have stopped, from as far off as it waits for them. */
  hears(s: Senses): boolean {
    return this.awake >= 1 && this.distance(s) < (this.stopped() ? this.cfg.TALK_FAR : this.cfg.TALK_RANGE);
  }

  // ------------------------------------------------------------------ where nobody is looking

  /** Whether the player could see it at a place, the way they face now. */
  private seenAt(x: number, z: number, s: Senses): boolean {
    if (this.blind(x, z)) return false;
    const dx = x - s.px;
    const dz = z - s.pz;
    const d = Math.hypot(dx, dz);
    return Math.abs(wrap(Math.atan2(-dx, -dz) - s.yaw)) < this.cfg.VIEW + Math.atan2(0.6, d);
  }

  /** Whether the whole of it would be behind a wall at a place, seen from where the player is. */
  private hides(x: number, z: number): boolean {
    return this.blind(x, z) && this.blind(x - 0.5, z) && this.blind(x + 0.5, z) && this.blind(x, z - 0.5) && this.blind(x, z + 0.5);
  }

  /**
   * Puts it down near the player, for the first time or after they have been taken somewhere else: a few metres along
   * their way, or round about them, and where they are not looking if there is such a place.
   */
  board(s: Senses, awake = true): void {
    const c = this.cfg;
    this.look(s, true);
    let best = -Infinity;
    let bx = s.px;
    let bz = s.pz;
    const weigh = (x: number, z: number, worth: number): void => {
      if (this.nav.gapAt(x, z) < c.CLEAR_TIGHT || !this.nav.joined(x, z)) return;
      const score = worth + (this.seenAt(x, z, s) ? 0 : 4) + (this.nav.parkable(x, z) ? 1 : 0) + (this.nav.sees(x, z, s.px, s.pz) ? 1 : 0);
      if (score <= best) return;
      best = score;
      bx = x;
      bz = z;
    };
    const most = this.led ? Math.min(this.wayLength - 0.4, c.BOARD_FAR) : 0;
    for (let d = c.BOARD_NEAR; d <= most; d += 0.5) {
      along(this.way, d, this.on);
      weigh(this.on.x, this.on.z, 2 - Math.abs(d - c.BOARD_WANT) * 0.3);
    }
    for (let k = 0; k < 16; k++) {
      for (const d of [c.BOARD_NEAR, c.BOARD_WANT, c.BOARD_FAR - 1]) {
        const a = (k / 16) * TAU;
        weigh(s.px - Math.sin(a) * d, s.pz - Math.cos(a) * d, 0.6 - Math.abs(d - c.BOARD_WANT) * 0.3);
      }
    }
    this.tracked = false;
    this.parked = false;
    this.place(bx, bz, Math.atan2(-(s.px - bx), -(s.pz - bz)), awake);
    this.look(s, true);
  }

  /**
   * Left behind, or passed, with the player not looking its way: puts it down farther on, at the nearest place along
   * a way of theirs that they cannot see from where they are. False, and nothing done, where there is none.
   */
  private slip(s: Senses, way: NavPath, from: number, saves: number): boolean {
    const c = this.cfg;
    const g = this.gait;
    if (this.seenAt(g.x, g.z, s)) return false;
    const most = Math.min(way.length - 0.3, from + c.SLIP_FAR);
    for (let d = from + c.SLIP_NEAR; d <= most; d += 0.5) {
      along(way, d, this.on);
      const { x, z } = this.on;
      if (!this.hides(x, z) || this.nav.gapAt(x, z) < c.CLEAR_TIGHT || !this.nav.joined(x, z) || Math.hypot(x - g.x, z - g.z) < saves) continue;
      // Facing the way it will set off.
      along(way, d + 2, this.at);
      const mode = this.mode;
      this.place(x, z, Math.atan2(-(this.at.x - x), -(this.at.z - z)));
      this.mode = mode;
      this.slips++;
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ every frame

  update(dt: number, s: Senses): void {
    const c = this.cfg;
    const g = this.gait;
    const cmd = this.cmd;
    this.time += dt;
    this.track(dt, s);
    cmd.speed = 0;
    cmd.remain = 0;
    cmd.face = NaN;
    cmd.rise = 0;
    const dx = s.px - g.x;
    const dz = s.pz - g.z;
    const dp = Math.hypot(dx, dz);
    const toPlayer = Math.atan2(-dx, -dz);
    this.unseenFor = this.nav.sees(g.x, g.z, s.px, s.pz) ? 0 : this.unseenFor + dt;

    if (this.mode === 'asleep' || this.mode === 'waking') this.rouse(dt, s);
    else if (!s.held) {
      if (s.talking) {
        cmd.face = this.settle(toPlayer, c.ATTEND_ANGLE);
        cmd.rise = c.TALK_RISE;
      } else {
        this.look(s);
        this.comingFor = this.coming(s) > 0.5 ? 2 * c.LOST_SECONDS : Math.max(0, this.comingFor - dt);
        this.about(s, dp);
        if (this.mode === 'idle') this.idle(dt, s, dp, toPlayer);
        else if (this.mode === 'moving') this.move();
        else if (this.mode === 'following') this.keepUp(dt, s, dp, toPlayer);
        else if (this.mode === 'leading') this.lead(dt, s, dp, toPlayer);
        else if (this.mode === 'waiting') this.wait(s, dp, toPlayer);
        else if (this.mode === 'back') this.fetch(s, dp);
        else if (this.mode === 'showing') this.show();
      }
      // Speaking, and not walking, it stands a little taller.
      if (s.speaking && cmd.speed === 0) cmd.rise = Math.max(cmd.rise, c.TALK_RISE);
    }
    if (cmd.speed === 0) this.brake();
    g.step(dt, cmd);
    this.lamp = this.mode === 'asleep' ? 'sleep' : s.talking || s.speaking ? 'talk' : this.mode === 'waiting' || this.shutDoor >= 0 ? 'wait' : this.mode === 'leading' || this.mode === 'back' ? 'lead' : 'idle';
  }

  /** Told to stop as it walks, whatever by: it comes to rest along the way it was on, and not straight on into what that goes round. */
  private brake(): void {
    const g = this.gait;
    const { own, on, cmd } = this;
    if (g.mode !== 'walk' || !this.hasWay || own.count < 2) return;
    const at = reachedOn(own, g.x, g.z, this.off);
    if (this.off.d > this.cfg.STRAY) return;
    this.onward(at);
    const to = Math.atan2(-(on.x - g.x), -(on.z - g.z));
    cmd.heading = Math.abs(wrap(to - g.way)) > this.cfg.PIVOT_STOP ? this.clearest() : to;
  }

  /**
   * The point of its way it makes for from `at` metres along it, left in `on`: a little way ahead, more at speed, and no
   * farther than it has a clear line to. How clear that has to be is what it returns: nearer to something than it likes,
   * it goes no nearer, and straight back to its way.
   */
  private onward(at: number): number {
    const c = this.cfg;
    const g = this.gait;
    const { nav, own, on } = this;
    const here = nav.gapAt(g.x, g.z);
    const need = Math.min(c.CLEAR_TIGHT, Math.max(0.2, here));
    for (let far = Math.min(own.length - at, here < c.CLEAR_TIGHT ? c.SIGHT * 0.7 : c.SIGHT + c.SIGHT_MORE * g.speed); ; far -= 0.2) {
      along(own, at + Math.max(0.2, far), on);
      if (far <= 0.4 || nav.clearLine(g.x, g.z, on.x, on.z, need)) return need;
    }
  }

  /** The player's speed, from where they were a frame ago; a jump too far to have been walked is a new start. */
  private track(dt: number, s: Senses): void {
    if (this.tracked && dt > 0) {
      const mx = s.px - this.lastX;
      const mz = s.pz - this.lastZ;
      if (Math.hypot(mx, mz) < 12 * dt + 0.5) {
        const k = 1 - Math.exp(-8 * dt);
        this.pvx += (mx / dt - this.pvx) * k;
        this.pvz += (mz / dt - this.pvz) * k;
      } else {
        this.pvx = this.pvz = 0;
        this.changed();
      }
    }
    this.lastX = s.px;
    this.lastZ = s.pz;
    this.tracked = true;
  }

  private rouse(dt: number, s: Senses): void {
    const c = this.cfg;
    if (this.mode === 'asleep') {
      this.cmd.rise = -c.CROUCH;
      return;
    }
    if (!s.held) this.awake = Math.min(1, this.awake + dt / c.WAKE_SECONDS);
    // The lamps come up first, then it stands.
    const up = Math.min(1, Math.max(0, (this.awake - 0.35) / 0.65));
    this.cmd.rise = -c.CROUCH * (1 - up * up * (3 - 2 * up));
    if (this.awake >= 1) this.mode = 'idle';
  }

  /** Looks for the player's way to the thing, every so often, and says how far along it the frame is ahead of them. */
  private look(s: Senses, now = false): void {
    const { goal } = s;
    if (!goal) {
      this.led = false;
      this.goalX = this.goalZ = NaN;
      return;
    }
    if (!(Math.hypot(goal.x - this.goalX, goal.z - this.goalZ) < 0.3)) {
      // Something else to do now: it leads to that, told to stay or not.
      this.goalX = goal.x;
      this.goalZ = goal.z;
      this.parked = this.shown = this.stayed = false;
      this.stale = true;
      now = true;
      if (this.mode === 'showing') this.mode = 'idle';
    }
    if (now || this.time >= this.lookAt) {
      this.lookAt = this.time + this.cfg.LOOK;
      this.led = this.nav.route(s.px, s.pz, goal.x, goal.z, this.way);
      this.wayLength = this.led ? this.way.length : Infinity;
    }
    if (!this.led) {
      this.ahead = 0;
      return;
    }
    const g = this.gait;
    const from = reachedOn(this.way, s.px, s.pz);
    const mine = reachedOn(this.way, g.x, g.z, this.off);
    this.ahead = this.off.d < 2.4 && mine > from + 0.2 ? mine - from : this.wayLength - from - this.nav.distance(g.x, g.z, goal.x, goal.z);
  }

  /** How far the player still has to go. */
  private left(s: Senses): number {
    return this.led ? this.wayLength - reachedOn(this.way, s.px, s.pz) : Infinity;
  }

  /** How fast the player is coming along their way: nothing, for one who stands or goes the other way. */
  private coming(s: Senses): number {
    const v = Math.hypot(this.pvx, this.pvz);
    if (!this.led || v < 0.2) return 0;
    along(this.way, reachedOn(this.way, s.px, s.pz) + 1.2, this.on);
    const dx = this.on.x - s.px;
    const dz = this.on.z - s.pz;
    const d = Math.hypot(dx, dz);
    if (d < 0.1) return 0;
    return (this.pvx * dx + this.pvz * dz) / (d * v) > 0.35 ? v : 0;
  }

  /** Whether to be leading, following or standing about, for one that is none of the ways there already. */
  private about(s: Senses, dp: number): void {
    const { mode } = this;
    const goes = s.goal !== null && this.led;
    if (this.stayed) {
      if (mode === 'leading' || mode === 'waiting' || mode === 'back' || mode === 'following') this.rest();
      return;
    }
    if (!goes) {
      if (mode === 'leading' || mode === 'waiting' || mode === 'back' || (mode === 'idle' && !this.parked)) {
        this.hasWay = false;
        this.shutDoor = -1;
        this.mode = 'following';
      }
      return;
    }
    if (mode === 'following' || (mode === 'idle' && !this.parked)) {
      this.hasWay = false;
      this.mode = 'leading';
      return;
    }
    // By the thing, and the player has gone off again: it goes after them.
    if (mode === 'idle' && this.parked && this.left(s) > this.cfg.THERE + 1 && (dp > this.cfg.LEASH_FAR || this.unseenFor > this.cfg.LOST_SECONDS)) {
      this.parked = false;
      this.hasWay = false;
      this.mode = 'back';
    }
  }

  /** Back to standing about. */
  private rest(): void {
    this.mode = 'idle';
    this.hasWay = false;
    this.shutDoor = -1;
    this.nearFor = 0;
  }

  // ------------------------------------------------------------------ walking, as it always has

  /** A yaw to stand facing: the one asked for once it is more than `slack` off the one held. */
  private settle(yaw: number, slack: number): number {
    if (Number.isNaN(this.facing) || Math.abs(half(yaw - this.facing)) > slack) this.facing = yaw;
    return this.facing;
  }

  /**
   * Finds a way to a place; with `round`, one that goes round the player if they are standing
   * still in the way it would take and there is room to. Standing, it takes it up. Walking, it
   * takes it up only if it can be walked onto at the speed it has (`joins`); if not it keeps the
   * way it is on, the one line it knows to be clear, walks that to its end, and looks again as it
   * goes and from rest there. False when there is no way.
   */
  private plan(x: number, z: number, round = false): boolean {
    const g = this.gait;
    const walking = g.mode === 'walk';
    const to = walking ? this.spare : this.own;
    const found = this.nav.route(g.x, g.z, x, z, to);
    if (found) this.nav.ease(to);
    const stood = found && round && this.stopped() && this.inWay(to, 1, Infinity) >= 0;
    this.stoodX = stood ? this.lastX : NaN;
    this.stoodZ = stood ? this.lastZ : NaN;
    // No way round them: the way it would take, as far along it as it may go.
    if (stood && !this.nav.round(g.x, g.z, x, z, this.lastX, this.lastZ, to)) {
      this.nav.route(g.x, g.z, x, z, to);
      this.nav.ease(to);
    }
    this.stale = false;
    this.plannedAt = this.time;
    this.planX = x;
    this.planZ = z;
    if (walking) {
      this.keeping = !found || !this.joins(to);
      if (this.keeping) return true;
      this.spare = this.own;
      this.own = to;
    }
    this.keeping = false;
    this.hasWay = found;
    this.leg = 1;
    this.retryAt = found ? 0 : this.time + this.cfg.REPLAN;
    this.bestRest = Infinity;
    this.progressAt = this.time;
    this.shutDoor = -1;
    return found;
  }

  /**
   * How far along a way the player is in it, from where it stands and on from the leg `leg`:
   * where the way comes nearer them than `PASS`, or than it stands now if that is nearer still,
   * less `PASS_SPARE`, no farther on than `ahead`. Negative when they are not in it.
   */
  private inWay(way: NavPath, leg: number, ahead: number): number {
    const c = this.cfg;
    const g = this.gait;
    const p = way.points;
    // Standing nearer them than `PASS` already, it is the one in the way, unless its way takes it nearer still.
    const near = Math.min(c.PASS, Math.hypot(this.lastX - g.x, this.lastZ - g.z)) - c.PASS_SPARE;
    let fx = g.x;
    let fz = g.z;
    let gone = 0;
    for (let k = leg; k < way.count && gone < ahead; k++) {
      const ex = p[2 * k] - fx;
      const ez = p[2 * k + 1] - fz;
      const len = Math.hypot(ex, ez);
      const on = len > 1e-6 ? Math.min(len, ((this.lastX - fx) * ex + (this.lastZ - fz) * ez) / len) : 0;
      // Beside it or behind it as it sets off, they are not in its way.
      if (on > 0 && gone + on < ahead && Math.hypot(fx + (ex / len) * on - this.lastX, fz + (ez / len) * on - this.lastZ) < near) return gone + on;
      gone += len;
      fx = p[2 * k];
      fz = p[2 * k + 1];
    }
    return -1;
  }

  /** Whether the player is standing still, or as good as. */
  private stopped(): boolean {
    return Math.hypot(this.pvx, this.pvz) < 1;
  }

  /** How far wide of a heading it would swing, turning onto it as it walks: nothing, from rest. */
  private wide(heading: number): number {
    const g = this.gait;
    return g.mode === 'walk' ? swingRoom(this.cfg, g.speed, Math.abs(wrap(heading - g.way))) : 0;
  }

  /**
   * Whether it could turn onto a heading as it walks. It does not turn on a point: it runs on
   * between the line it was on and the one it turns onto, and ends as far off the new one as
   * `SWING` and the rest allow at its speed. All the deck between the two has to be clear.
   */
  private swings(heading: number): boolean {
    const c = this.cfg;
    const g = this.gait;
    if (g.mode !== 'walk') return true;
    const off = Math.abs(wrap(heading - g.way));
    if (off >= c.PIVOT_STOP) return false;
    const wide = this.wide(heading);
    if (wide <= c.SWING_FREE) return true;
    const ox = -Math.sin(g.way);
    const oz = -Math.cos(g.way);
    const hx = -Math.sin(heading);
    const hz = -Math.cos(heading);
    // Down the line it is on to where that is `wide` off the new one, then three lines the new way, a quarter of `wide` to spare on each.
    const along = wide / Math.sin(off);
    const far = g.speed * c.SWING_SECONDS;
    const need = c.CLEAR_TIGHT + wide / 4;
    if (!this.nav.clearLine(g.x, g.z, g.x + ox * along, g.z + oz * along, need)) return false;
    for (let k = 0; k <= 2; k++) {
      const x = g.x + (ox * along * k) / 2;
      const z = g.z + (oz * along * k) / 2;
      if (!this.nav.clearLine(x, z, x + hx * far, z + hz * far, need)) return false;
    }
    return true;
  }

  /**
   * Whether a way found from where it is can be walked at the speed it has: it sets off near
   * enough the way it is going, and comes to no sharp corner sooner than it can stop, nor to a
   * rounded one sooner than it can slow for it.
   */
  private joins(o: NavPath): boolean {
    const c = this.cfg;
    const g = this.gait;
    const p = o.points;
    let k = 1;
    while (k < o.count - 1 && Math.hypot(p[2 * k] - g.x, p[2 * k + 1] - g.z) < c.CORNER_AT) k++;
    const d = Math.hypot(p[2 * k] - g.x, p[2 * k + 1] - g.z);
    if (d > 0.05 && !this.swings(Math.atan2(-(p[2 * k] - g.x), -(p[2 * k + 1] - g.z)))) return false;
    this.measure(o, k, d);
    const v2 = g.speed * g.speed;
    if (this.toStop < this.toEnd && this.toStop < braking(c, g.speed) + c.JOIN_SPARE) return false;
    return v2 <= c.SPEED_ROLL * c.SPEED_ROLL + 2 * c.ROLL_BRAKE * this.toEase;
  }

  /**
   * Measures a way on from its corner `k`, which is `d` off: to the next place it must stop (a
   * sharp corner, or the end), to the end, and to the next corner it must slow for (a rounded
   * one, or any that turns it more than `ROLL_OFF`).
   */
  private measure(o: NavPath, k: number, d: number): void {
    const c = this.cfg;
    const p = o.points;
    const n = o.count;
    let run = d;
    let rest = d;
    let turn = k >= n - 1 ? Infinity : this.bend(o, k);
    let stop = turn > c.CORNER;
    let ease = !stop && (o.eased[k] !== 0 || turn > c.ROLL_OFF) ? d : Infinity;
    for (let i = k; i < n - 1; i++) {
      const seg = Math.hypot(p[2 * i + 2] - p[2 * i], p[2 * i + 3] - p[2 * i + 1]);
      rest += seg;
      if (stop) continue;
      run += seg;
      turn = i + 1 === n - 1 ? Infinity : this.bend(o, i + 1);
      stop = turn > c.CORNER;
      if (ease === Infinity && !stop && (o.eased[i + 1] !== 0 || turn > c.ROLL_OFF)) ease = run;
    }
    this.toStop = run;
    this.toEnd = rest;
    this.toEase = ease;
  }

  /** Whether a way to the player wants finding again: the deck changed, or they have moved on since; with none found, not before `REPLAN` is up; keeping to an old one, every `JOIN_LOOK`. */
  private outdated(s: Senses): boolean {
    if (this.stale) return true;
    if (this.keeping) return this.time - this.plannedAt > this.cfg.JOIN_LOOK;
    if (!this.hasWay) return this.time >= this.retryAt;
    if (this.rounding()) return false;
    return this.time - this.plannedAt > this.cfg.REPLAN && Math.hypot(s.px - this.planX, s.pz - this.planZ) > 0.6;
  }

  /**
   * Whether it is on a corner it is rounding, or about to be: a new way found now would have it stop there.
   * Only while it walks. Where its way to the player ends just past such a corner it comes to rest on it, and
   * would otherwise never look for a new one, however far they went.
   */
  private rounding(): boolean {
    const o = this.own;
    const k = this.leg;
    if (this.gait.mode !== 'walk' || k >= o.count || o.eased[k] === 0) return false;
    return o.eased[k] === 2 || Math.hypot(o.points[2 * k] - this.gait.x, o.points[2 * k + 1] - this.gait.z) < this.cfg.ROLL_SPARE;
  }

  /** How sharply a way turns at one of its corners. */
  private bend(o: NavPath, k: number): number {
    const p = o.points;
    const a = Math.atan2(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]);
    const b = Math.atan2(p[2 * k + 2] - p[2 * k], p[2 * k + 3] - p[2 * k + 1]);
    return Math.abs(wrap(b - a));
  }

  /**
   * Walks its way, stopping `short` of the end, or of a point `beyond` the end the way it runs
   * out. A sharp corner it walks up to, stops at and turns on; a gentle one it takes on the move,
   * cutting across once the way over is clear. With `round`, a player in its way it stops short
   * of (`barred`), and one who has come to stand there it looks for a way round. True once it
   * stands at the end.
   */
  private walk(speed: number, short: number, round: boolean, beyond = 0): boolean {
    const c = this.cfg;
    const g = this.gait;
    const nav = this.nav;
    const cmd = this.cmd;
    const p = this.own.points;
    const n = this.own.count;
    this.barred = false;
    if (this.keeping) {
      // The way it had it walks right to the end, and from rest there looks for the new one.
      if (g.mode !== 'walk') {
        this.keeping = false;
        this.stale = true;
      }
      if (g.mode !== 'walk' || !this.hasWay) return false;
      short = 0;
      beyond = 0;
    }
    if (!this.hasWay || n < 2) return g.still;
    this.facing = NaN;
    for (;;) {
      const last = this.leg >= n - 1;
      const tx = p[2 * this.leg];
      const tz = p[2 * this.leg + 1];
      const d = Math.hypot(tx - g.x, tz - g.z);
      const sharp = last || this.bend(this.own, this.leg) > c.CORNER;
      if (!last) {
        const over = sharp ? g.still && d < c.CORNER_AT : d < c.CORNER_AT || (d < c.CORNER_REACH && nav.clearLine(g.x, g.z, p[2 * this.leg + 2], p[2 * this.leg + 3], c.CLEAR_TIGHT));
        if (over) {
          this.leg++;
          continue;
        }
      }
      // How far to the next place it must stop, and to the end of the way.
      this.measure(this.own, this.leg, d);
      const eased = this.own.eased;
      const ease = this.toEase;
      const run = this.toStop === this.toEnd ? this.toStop + beyond : this.toStop;
      const rest = this.toEnd + beyond;
      if (rest - short <= c.ARRIVE_BAND) return g.still && !this.keeping;
      let limit = Math.min(run, rest - short);
      if (round) {
        // The player in its way, no farther on than it needs to stop short of them at the pace it is doing.
        const at = this.inWay(this.own, this.leg, Math.max(c.GIVE_WAY_AHEAD, braking(c, g.speed) + c.GIVE_WAY + c.JOIN_SPARE));
        if (at >= 0) {
          this.barred = true;
          limit = Math.min(limit, Math.max(0, at - c.GIVE_WAY));
          // Standing where it has not yet looked for a way round them: it looks.
          if (!this.keeping && this.stopped() && !(Math.hypot(this.lastX - this.stoodX, this.lastZ - this.stoodZ) < c.PASS_SPARE)) this.stale = true;
        }
      }
      if (d > 0.05) cmd.heading = Math.atan2(-(tx - g.x), -(tz - g.z));
      // Into a corner it takes on the move, through a rounded one, and until it is round it: no faster than it can turn.
      let pace = speed;
      if (eased[this.leg] === 2 || Math.abs(wrap(cmd.heading - g.way)) > c.ROLL_OFF) pace = Math.min(pace, c.SPEED_ROLL);
      else if (ease < Infinity) pace = Math.min(pace, Math.sqrt(c.SPEED_ROLL * c.SPEED_ROLL + 2 * c.ROLL_BRAKE * ease));
      cmd.speed = nav.gapAt(g.x, g.z) < c.CLEAR - 0.06 ? Math.min(pace, c.SPEED_TIGHT) : pace;
      cmd.remain = limit;
      if (rest < this.bestRest - 0.3) {
        this.bestRest = rest;
        this.progressAt = this.time;
      } else if (this.time - this.progressAt > c.STUCK_SECONDS) {
        this.stale = true;
        this.progressAt = this.time;
      }
      return false;
    }
  }

  /**
   * A place to stand near a point: clear of doorways, of the player, and of the line the player is
   * walking. Leaves it in `at`.
   */
  private spot(x: number, z: number, near: number, far: number, want: number, s: Senses, ahead: number = this.cfg.YIELD_AHEAD): boolean {
    return this.nav.spot(x, z, near, far, want, s.px, s.pz, s.px + this.pvx * ahead, s.pz + this.pvz * ahead, this.cfg.YIELD_TO, this.at);
  }

  /**
   * The place to be out of the way of a player walking at it at `v`. It walks only the way it
   * faces, so of the ways it could turn it takes the one that has it clear of their line with most
   * time in hand: a way that also takes it on ahead of them gains the time they take to come level
   * with it, and one that takes it back towards them loses as much. Leaves the place in `at`.
   */
  private sidestep(s: Senses, v: number): boolean {
    const c = this.cfg;
    const g = this.gait;
    const ux = this.pvx / v;
    const uz = this.pvz / v;
    const beside = (g.x - s.px) * uz - (g.z - s.pz) * ux;
    let best = Infinity;
    for (let k = 0; k < 16; k++) {
      // Eight ways round from the way it faces, each walked with either face leading.
      const turn = ((k >> 1) - 4) * (Math.PI / 8);
      const yaw = g.yaw + turn + (k & 1) * Math.PI;
      const hx = -Math.sin(yaw);
      const hz = -Math.cos(yaw);
      // How fast walking that way takes it off their line, and how far it is to be clear of it:
      // well across their way, not along it, and not over their line to the other side.
      const rate = hx * uz - hz * ux;
      if (Math.abs(rate) < 0.6 || (Math.abs(beside) > 0.15 && rate * beside < 0)) continue;
      const far = ((rate > 0 ? c.YIELD_TO : -c.YIELD_TO) - beside) / rate;
      const x = g.x + hx * far;
      const z = g.z + hz * far;
      if (far > 3.5 || !this.nav.parkable(x, z) || !this.nav.clearLine(g.x, g.z, x, z, c.CLEAR_TIGHT)) continue;
      const cost = (Math.abs(turn) > c.PIVOT_FIRST ? Math.abs(turn) / c.PIVOT_RATE + 0.15 : 0) + Math.sqrt((2 * far) / c.ACCEL) - ((hx * ux + hz * uz) * far) / v;
      if (cost >= best) continue;
      best = cost;
      this.at.x = x;
      this.at.z = z;
    }
    return best < Infinity;
  }

  /**
   * Sets off on an errand of its own to a place, at `pace` or else at a stroll (a long way, at the
   * leading pace); afterwards it carries on as it was. False when it is there already, or there is
   * no way.
   */
  private go(x: number, z: number, pace = 0): boolean {
    const c = this.cfg;
    if (Math.hypot(x - this.gait.x, z - this.gait.z) < 0.3) return false;
    const from = this.mode;
    if (!this.plan(x, z, true)) return false;
    if (from !== 'moving') this.after = from === 'following' ? 'following' : 'idle';
    this.mode = 'moving';
    this.pace = pace > 0 ? pace : (this.keeping ? this.spare : this.own).length > c.STROLL_WITHIN ? c.SPEED_LEAD : c.SPEED_STROLL;
    return true;
  }

  private move(): void {
    if (this.stale && !this.plan(this.planX, this.planZ, true)) {
      this.mode = this.after;
      return;
    }
    // A player standing in the only way there: it stays where it has stopped short of them.
    if (!this.walk(this.pace, 0, true) && !(this.barred && this.gait.still && this.stopped())) return;
    this.mode = this.after;
    this.hasWay = false;
  }

  /** Whether the player, walking at `v`, is walking at it: it is not far ahead of them, nor far to one side of their line. */
  private oncoming(s: Senses, v: number): boolean {
    const c = this.cfg;
    const g = this.gait;
    if (!(v > c.YIELD_SPEED)) return false;
    const ahead = ((g.x - s.px) * this.pvx + (g.z - s.pz) * this.pvz) / v;
    const beside = Math.abs((g.x - s.px) * this.pvz - (g.z - s.pz) * this.pvx) / v;
    return ahead > 0 && ahead < c.YIELD + v * c.YIELD_LEAD && beside < c.YIELD_SIDE;
  }

  /**
   * Standing where it is, minding the player: out of doorways, out of their way, turned to them
   * when they stop nearby. False when it is not standing still, or has had to move off.
   */
  private stand(dt: number, s: Senses, dp: number, toPlayer: number): boolean {
    const c = this.cfg;
    const g = this.gait;
    if (!g.still) return false;
    if (this.time >= this.parkAt && !this.nav.parkable(g.x, g.z)) {
      this.parkAt = this.time + c.CHECK_EVERY;
      if (this.nav.refuge(g.x, g.z, c.STAY_FAR, s.px, s.pz, s.px + this.pvx * c.YIELD_AHEAD, s.pz + this.pvz * c.YIELD_AHEAD, c.YIELD_TO, this.at) && this.go(this.at.x, this.at.z)) return false;
    }
    const v = Math.hypot(this.pvx, this.pvz);
    if (this.time >= this.yieldAt && this.oncoming(s, v)) {
      this.yieldAt = this.time + c.YIELD_AGAIN;
      const ahead = ((g.x - s.px) * this.pvx + (g.z - s.pz) * this.pvz) / v;
      if ((this.sidestep(s, v) || this.spot(g.x, g.z, 0.9, 4, 1.5, s, (ahead + 3) / v)) && this.go(this.at.x, this.at.z, c.SPEED_MEET)) return false;
    }
    if (dp < c.GLANCE && v < c.GLANCE_SLOW) {
      this.nearFor += dt;
      if (this.nearFor > c.GLANCE_AFTER) this.settle(toPlayer, c.GLANCE_ANGLE);
    } else this.nearFor = 0;
    this.cmd.face = this.facing;
    if (s.watched && this.time >= this.fidgetAt && !s.speaking) {
      // Now and then a small adjustment: a slight turn and back, or a slab eased up and set down.
      this.fidgetAt = this.time + c.FIDGET_MIN + this.rand() * (c.FIDGET_MAX - c.FIDGET_MIN);
      const r = this.rand();
      if (r < 0.5) g.sway((r < 0.25 ? -1 : 1) * c.FIDGET_SWAY, c.FIDGET_SECONDS);
      else g.raise(Math.min(3, Math.floor((r - 0.5) * 8)), (this.rand() < 0.5 ? -1 : 1) * c.FIDGET_PITCH, c.FIDGET_SHORTEN, c.FIDGET_SECONDS);
    }
    return true;
  }

  private follow(dt: number, s: Senses, dp: number, toPlayer: number): void {
    const c = this.cfg;
    const g = this.gait;
    if (!Number.isNaN(this.asideX) && Math.hypot(s.px - this.asideX, s.pz - this.asideZ) > c.FOLLOW_FAR - c.FOLLOW_NEAR) this.asideX = NaN;
    const v = Math.hypot(this.pvx, this.pvz);
    // How fast the player is leaving it behind; walking at it, they are not followed but made way for.
    const off = v > 0 ? ((s.px - g.x) * this.pvx + (s.pz - g.z) * this.pvz) / Math.max(dp, 1e-6) : 0;
    const from = g.still && off < 1 ? c.FOLLOW_FAR : c.FOLLOW_NEAR;
    if (Number.isNaN(this.asideX) && dp > from && !this.oncoming(s, v)) {
      // Behind a player who is walking; beside one who has stopped.
      const stopped = v < 1;
      if (this.outdated(s) || (stopped !== this.flanking && !this.rounding())) {
        this.flanking = stopped;
        this.flanked = this.plan(s.px, s.pz) && !this.keeping && stopped && this.own.shut < 0 && this.flank();
      }
      const speed = Math.min(c.SPEED_FOLLOW, Math.max(c.SPEED_STROLL, v + (dp - c.FOLLOW_NEAR) * 0.9));
      const whole = this.flanked || this.own.shut >= 0;
      // A way that ends beside the player, or beside a shut door, it walks to the end of. The player it walks behind has gone on since the way was found.
      if (this.walk(speed, whole ? 0 : c.FOLLOW_NEAR, false, whole ? 0 : this.gone(s)) && this.own.shut >= 0) this.shutDoor = this.own.shut;
      return;
    }
    if (!g.still) return;
    this.shutDoor = -1;
    if (!this.stand(dt, s, dp, toPlayer) && this.mode === 'moving') {
      this.asideX = s.px;
      this.asideZ = s.pz;
    }
  }

  /** How far the player has gone on, the way its way to them runs out, since it was found. */
  private gone(s: Senses): number {
    const p = this.own.points;
    const o = 2 * this.own.count - 4;
    if (!this.hasWay || o < 0) return 0;
    const dx = p[o + 2] - p[o];
    const dz = p[o + 3] - p[o + 1];
    const run = Math.hypot(dx, dz);
    return run > 1e-6 ? Math.max(0, ((s.px - this.planX) * dx + (s.pz - this.planZ) * dz) / run) : 0;
  }

  /**
   * Ends its way to the player beside them and not behind: `FOLLOW_NEAR` short, and off to one side
   * of the way they came, so that turning back they pass it. False where there is no room to, or
   * where it is on the move and would have to stop and turn to get there.
   */
  private flank(): boolean {
    const c = this.cfg;
    const g = this.gait;
    const p = this.own.points;
    const o = 2 * this.own.count - 4;
    const dx = p[o + 2] - p[o];
    const dz = p[o + 3] - p[o + 1];
    const run = Math.hypot(dx, dz);
    const back = Math.min(run, c.FOLLOW_NEAR);
    if (back < c.FOLLOW_NEAR / 2) return false;
    for (let turn = 0; turn < 2; turn++) {
      const side = turn === 0 ? this.side : -this.side;
      const x = p[o + 2] - (dx / run) * back - (dz / run) * side * c.FOLLOW_SIDE;
      const z = p[o + 3] - (dz / run) * back + (dx / run) * side * c.FOLLOW_SIDE;
      if (!this.nav.parkable(x, z) || !this.nav.clearLine(p[o], p[o + 1], x, z, c.CLEAR_TIGHT)) continue;
      if (this.own.count === 2 && !this.swings(Math.atan2(-(x - g.x), -(z - g.z)))) continue;
      this.side = side;
      this.own.length += Math.hypot(x - p[o], z - p[o + 1]) - run;
      p[o + 2] = x;
      p[o + 3] = z;
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ keeping the player company

  /**
   * Walks its way without stopping at the corners. It makes for a point a little farther on along it, the farthest it has
   * a clear line to, so it rounds a corner as wide as the deck allows; it slows for a turn by how sharp that is; and a
   * player who is before it on its way it goes round, on the side with the room, or else keeps behind. One who comes to
   * a doorway with it goes first. True once it stands at the end.
   */
  private stride(pace: number, s: Senses): boolean {
    const c = this.cfg;
    const g = this.gait;
    const { nav, own, on, cmd } = this;
    this.barred = false;
    if (!this.hasWay || own.count < 2) return g.still;
    this.facing = NaN;
    const at = reachedOn(own, g.x, g.z, this.off);
    if (this.off.d > c.STRAY) this.stale = true;
    const rest = own.length - at;
    if (rest <= c.ARRIVE_BAND) return g.still;

    // The turns to come, from as far off as it needs to slow for them, and how tight the deck is there.
    let turn = 0;
    let room = nav.gapAt(g.x, g.z);
    const reach = c.TURN_AHEAD + braking(c, g.speed);
    for (let k = 1; k <= 4; k++) {
      const d = Math.min(at + (reach * k) / 4, own.length);
      along(own, d - 0.3, on);
      const { x, z } = on;
      along(own, d, on);
      if (Math.hypot(on.x - x, on.z - z) > 0.05) turn = Math.max(turn, Math.abs(wrap(Math.atan2(-(on.x - x), -(on.z - z)) - g.way)));
      if (d <= at + c.TURN_AHEAD * 1.5) room = Math.min(room, nav.gapAt(on.x, on.z));
    }
    let limit = turn > c.TURN_SHARP ? c.SPEED_SHARP : turn > c.TURN_GENTLE ? c.SPEED_GENTLE : Infinity;
    // At that pace it would swing too near something: slower, as slow as that takes. Too tight for any pace, it stops, and turns on the spot.
    if (g.mode === 'walk' && (turn > c.TURN_GENTLE || this.off.d > 0.2)) for (const slower of [c.SPEED_PINCH, c.SPEED_SLOW, 0]) if (slower < limit && !this.fits(at, Math.min(pace, limit))) limit = slower;

    // The point it makes for.
    const need = this.onward(at);
    let tx = on.x;
    let tz = on.z;
    const ux = (tx - g.x) / Math.max(1e-6, Math.hypot(tx - g.x, tz - g.z));
    const uz = (tz - g.z) / Math.max(1e-6, Math.hypot(tx - g.x, tz - g.z));
    // The player, before it or level with it: how far on, and how far to its left.
    const px = s.px - g.x;
    const pz = s.pz - g.z;
    const fore = px * ux + pz * uz;
    const left = px * uz - pz * ux;
    // Or behind it and gaining: it is over to one side by the time they come by.
    const gaining = this.pvx * ux + this.pvz * uz - g.speed;
    // In a doorway there is no going round them.
    const door = room < c.ROOMY;
    if ((fore > -0.4 || (gaining > 0.4 && fore > (door ? -0.9 : -2.6))) && fore < c.GIVE_WAY_AHEAD && Math.abs(left) < c.PASS) {
      let by = 0;
      for (const side of door ? [] : left > 0 ? [-1, 1] : [1, -1]) {
        // As far over as takes it `PASS` clear of them.
        const over = side * c.PASS + left;
        const x = tx + uz * over;
        const z = tz - ux * over;
        if (Math.abs(over) > 1.7 || !nav.clearLine(g.x, g.z, x, z, need) || nav.gapAt(x, z) < c.CLEAR_TIGHT) continue;
        by = side;
        tx = x;
        tz = z;
        break;
      }
      if (by === 0 && fore > 0.2) {
        this.barred = true;
        limit = Math.min(limit, fore < c.GIVE_WAY ? 0 : Math.max(0, Math.hypot(this.pvx, this.pvz)));
      } else if (by === 0 && door && !this.stopped()) limit = Math.min(limit, c.SPEED_SLOW);
    }
    if (Math.hypot(tx - g.x, tz - g.z) > 0.05) cmd.heading = Math.atan2(-(tx - g.x), -(tz - g.z));
    cmd.remain = rest;
    const round = Math.abs(wrap(cmd.heading - g.way));
    if (g.mode === 'walk' && round > c.PIVOT_STOP) {
      // It has to stop and turn for that: straight on till it has, or to the side with the room.
      cmd.heading = this.clearest();
      cmd.speed = 0;
      return false;
    }
    if (round > c.TURN_SHARP / 2) limit = Math.min(limit, c.SPEED_SHARP);
    // Not so far off its way that it would turn when it had stopped: on, as slowly as it goes.
    if (limit === 0 && !this.barred && round < c.PIVOT_FIRST) limit = c.SPEED_SLOW;
    cmd.speed = Math.min(pace, limit);
    return false;
  }

  /** The heading nearest the one it is walking that keeps it clear of everything till it has stopped; or the best there is. */
  private clearest(): number {
    const c = this.cfg;
    const g = this.gait;
    const run = 0.3 + braking(c, g.speed);
    let best = g.way;
    let most = -1;
    for (const off of [0, 0.3, -0.3, 0.6, -0.6]) {
      const x = g.x - Math.sin(g.way + off) * run;
      const z = g.z - Math.cos(g.way + off) * run;
      if (this.nav.clearLine(g.x, g.z, x, z, c.CLEAR_LEAST)) return g.way + off;
      const gap = this.nav.gapAt(x, z);
      if (gap <= most) continue;
      most = gap;
      best = g.way + off;
    }
    return best;
  }

  /**
   * Whether it can go on along its way at `pace` from where it is, `at` metres along, and keep clear of everything: it
   * can turn only so fast (`TURN_MOST`, less at speed), so this walks the next second of it ahead, in tenths.
   */
  private fits(at: number, pace: number): boolean {
    const c = this.cfg;
    const g = this.gait;
    const { nav, own, on } = this;
    const least = Math.min(c.CLEAR_LEAST, nav.gapAt(g.x, g.z) - 0.02);
    let { x, z, way, speed: v } = g;
    let run = at;
    const slow = brakes(c, v);
    for (let k = 0; k < 10; k++) {
      v += Math.min(c.ACCEL * 0.1, Math.max(-slow * 0.1, pace - v));
      along(own, Math.min(own.length, run + c.SIGHT + c.SIGHT_MORE * v), on);
      // It comes into a turn over the step it is in: what the pads on the deck will still give of one may be next to nothing.
      const rate = Math.min(c.TURN_MOST, c.TURN_FAST - c.TURN_LOSS * v) * (k < c.TURN_LATE ? 0.04 : 0.1);
      way += Math.min(rate, Math.max(-rate, wrap(Math.atan2(-(on.x - x), -(on.z - z)) - way)));
      x -= Math.sin(way) * v * 0.1;
      z -= Math.cos(way) * v * 0.1;
      run += v * 0.1;
      if (run >= own.length) return true;
      if (nav.gapAt(x, z) < least) return false;
    }
    return true;
  }

  /** Standing about: by the thing it has led to, which it points out once the player is near, or where it was told to stay. */
  private idle(dt: number, s: Senses, dp: number, toPlayer: number): void {
    const c = this.cfg;
    if (this.parked && !this.stayed && !this.shown && s.goal && this.shutDoor < 0 && this.gait.still && Math.hypot(s.px - s.goal.x, s.pz - s.goal.z) < c.THERE && dp < c.THERE + 1) {
      this.shown = true;
      this.point(s.goal.tx, s.goal.tz);
      return;
    }
    this.stand(dt, s, dp, toPlayer);
  }

  /** Following; and where it has been left a long way behind, nearer again while nobody is looking. */
  private keepUp(dt: number, s: Senses, dp: number, toPlayer: number): void {
    const c = this.cfg;
    if (dp > c.LEASH_FAR && this.unseenFor > c.LOST_SECONDS && this.nearer(s)) return;
    this.follow(dt, s, dp, toPlayer);
  }

  /** Puts it down on the way from the player to where it is now, the nearest place on that they cannot see: it has hurried. */
  private nearer(s: Senses): boolean {
    const g = this.gait;
    if (this.time < this.retryAt || this.seenAt(g.x, g.z, s)) return false;
    this.retryAt = this.time + this.cfg.LOOK * 2;
    const way = this.spare;
    if (g.mode === 'walk' || !this.nav.route(s.px, s.pz, g.x, g.z, way)) return false;
    const done = this.slip(s, way, 0, 3);
    this.keeping = false;
    this.hasWay = false;
    return done;
  }

  /** Its way to a place from where it is now, for `stride`: moving or not, that takes it up from anywhere. */
  private find(x: number, z: number): boolean {
    const g = this.gait;
    this.hasWay = this.nav.route(g.x, g.z, x, z, this.own);
    this.stale = this.keeping = false;
    this.plannedAt = this.time;
    this.planX = x;
    this.planZ = z;
    this.shutDoor = -1;
    return this.hasWay;
  }

  private lead(dt: number, s: Senses, dp: number, toPlayer: number): void {
    const c = this.cfg;
    const g = this.gait;
    const { ahead } = this;
    const v = this.coming(s);
    // The player is nearly there, or there already: it goes and stands by the thing, wherever they are.
    const there = this.left(s) < c.THERE;
    if (!there) {
      // Fallen behind, or standing still a good way back: it stops for them, somewhere out of the way, and turns to look.
      const lost = dp > c.LEASH_FAR && ahead > 0;
      if ((lost && ahead > c.LEAD_GAP + v * c.HEAD_START) || (v < 0.5 && ahead > c.LEAD_GAP - 0.3)) {
        this.hold(s, dp);
        return;
      }
      // Passed: ahead of them again by some way they did not see, or after them.
      this.passedFor = ahead < c.PASSED ? this.passedFor + dt : 0;
      if (this.passedFor > c.PASSED_SECONDS) {
        this.passedFor = 0;
        if (this.slip(s, this.way, reachedOn(this.way, s.px, s.pz), 0)) return;
      }
    }
    if (this.stale || !this.hasWay) {
      if (!this.berth(s, this.stopped() && Math.hypot(s.px - s.goal!.x, s.pz - s.goal!.z) < c.LEASH_NEAR) || !this.find(this.at.x, this.at.z)) {
        // No way for the frame where there is one for the player: it keeps by them.
        this.follow(dt, s, dp, toPlayer);
        return;
      }
    }
    // It keeps its distance ahead of a player who is coming along, at their pace, and hurries when it has lost it.
    const gap = c.LEAD_GAP + c.LEAD_MORE * Math.max(0, v - c.SPEED_LEAD * 0.9);
    const most = v > c.SPEED_LEAD * 0.95 || ahead < c.PASSED ? c.SPEED_RUN : c.SPEED_LEAD;
    const pace = there ? c.SPEED_LEAD : Math.min(most, Math.max(c.SPEED_STROLL, v + (gap - ahead) * c.LEAD_PULL));
    const come = this.stride(pace, s);
    // Stopped short of a player it has no way round, it waits for them to let it by. By the thing, that will do.
    if (!come && !(this.barred && g.still && there)) return;
    this.hasWay = false;
    this.mode = 'idle';
    this.parked = true;
    this.shutDoor = this.own.shut;
  }

  /**
   * Stops for a player who is not coming: where it is, if it may stand there and they can see it; or at the nearest place
   * to that along their way, on or back, where that is so. In a passage with a doorway at each end there may be none: then
   * anywhere that is in neither of them.
   */
  private hold(s: Senses, dp: number): void {
    const c = this.cfg;
    const g = this.gait;
    const { nav, way, on } = this;
    this.mode = 'waiting';
    this.going = false;
    this.heldAt = this.time;
    if (nav.parkable(g.x, g.z) && this.unseenFor === 0 && dp <= c.LEASH_FAR) return;
    const from = reachedOn(way, s.px, s.pz);
    let best = Infinity;
    for (const free of [true, false]) {
      if (!free && (best < Infinity || (!nav.inDoorway(g.x, g.z) && this.unseenFor === 0 && dp <= c.LEASH_FAR))) break;
      for (let d = c.HOLD_NEAR; d <= c.LEASH_FAR - 0.5 && from + d < way.length; d += 0.4) {
        const off = Math.abs(d - this.ahead);
        if (off >= best) continue;
        along(way, from + d, on);
        if ((free ? !nav.parkable(on.x, on.z) : nav.inDoorway(on.x, on.z)) || !nav.joined(on.x, on.z) || !nav.sees(on.x, on.z, s.px, s.pz)) continue;
        best = off;
        this.at.x = on.x;
        this.at.z = on.z;
      }
    }
    this.going = best < Infinity && this.find(this.at.x, this.at.z);
  }

  /** Stopped for the player, and turned to them. */
  private wait(s: Senses, dp: number, toPlayer: number): void {
    const c = this.cfg;
    const v = this.coming(s);
    // Off again in good time: for somebody running, while they are still a way behind. For somebody who stands there, only from right by them.
    if (this.left(s) < c.THERE || this.ahead < (v > 0 ? c.LEAD_GAP + v * c.HEAD_START : c.HOLD_NEAR - 0.4)) this.mode = 'leading';
    // Out of its sight, or a long way off, it goes back for them; but not for somebody already on their way to it.
    else if ((this.unseenFor > c.LOST_SECONDS || dp > c.LEASH_FAR * 1.5) && this.comingFor < c.LOST_SECONDS) this.mode = 'back';
    else {
      // Not at once: they may only have stopped for a moment, and it does not walk back a step for that.
      if (this.going && this.time - this.heldAt < c.HOLD_AFTER) return;
      if (this.going && !this.stride(c.SPEED_MEET, s)) return;
      this.going = false;
      this.cmd.face = this.settle(toPlayer, c.ATTEND_ANGLE);
      return;
    }
    this.hasWay = false;
    this.passedFor = 0;
  }

  /** Back for a player it has lost: until it can see them, and then it waits. */
  private fetch(s: Senses, dp: number): void {
    const c = this.cfg;
    // It has found them; or they are coming after all.
    if ((this.unseenFor === 0 && dp < c.LEASH_FAR) || (this.comingFor > c.LOST_SECONDS && this.ahead > c.PASSED)) {
      if (this.ahead > 0) this.hold(s, dp);
      else {
        this.hasWay = false;
        this.mode = 'leading';
      }
      return;
    }
    if (dp > c.LEASH_FAR && this.unseenFor > c.LOST_SECONDS * 2 && this.nearer(s)) return;
    if (this.stale || !this.hasWay || this.time - this.plannedAt > c.REPLAN) this.find(s.px, s.pz);
    this.stride(dp > c.LEASH_FAR * 2 ? c.SPEED_RUN : c.SPEED_FOLLOW, s);
  }

  /**
   * Where it stops on bringing the player to the thing: the place it was given, if any; beside where they will stand for
   * it, off the line from there to the thing; or, with them standing `by` it already, clear of them and of the line from
   * them to it, if there is such a place. Leaves it in `at`.
   */
  private berth(s: Senses, by: boolean): boolean {
    const c = this.cfg;
    const nav = this.nav;
    const goal = s.goal!;
    if (goal.by) {
      this.at.x = goal.by.x;
      this.at.z = goal.by.z;
      return true;
    }
    if (by && nav.spot(goal.x, goal.z, c.STOP_NEAR, c.STOP_FAR, c.STOP_WANT, s.px, s.pz, goal.tx, goal.tz, c.YIELD_TO, this.at)) return true;
    return nav.spot(goal.x, goal.z, c.STOP_NEAR, c.STOP_FAR, c.STOP_WANT, goal.x, goal.z, goal.tx, goal.tz, c.STOP_OFF, this.at) || nav.refuge(goal.x, goal.z, c.STOP_FAR, goal.x, goal.z, goal.tx, goal.tz, c.STOP_OFF, this.at);
  }

  /** Turns to a point and raises a slab at it. */
  private point(x: number, z: number): void {
    const g = this.gait;
    this.mode = 'showing';
    this.since = this.time;
    this.showYaw = Math.atan2(-(x - g.x), -(z - g.z));
    this.pointed = false;
    this.hasWay = false;
  }

  private show(): void {
    const c = this.cfg;
    const g = this.gait;
    this.cmd.face = this.showYaw;
    if (!this.pointed && g.still && Math.abs(half(this.showYaw - g.yaw)) < 0.12) {
      // The outer slab on the side facing the thing swings out toward it.
      const front = Math.abs(wrap(this.showYaw - g.yaw)) < Math.PI / 2;
      this.pointed = g.raise(front ? 3 : 0, (front ? 1 : -1) * c.SHOW_PITCH, c.SHOW_SHORTEN, c.SHOW_SECONDS);
      if (this.pointed) this.since = this.time;
    }
    if (this.time - this.since > (this.pointed ? c.SHOW_SECONDS + 0.3 : c.SHOW_PATIENCE)) {
      this.mode = 'idle';
      // To the player next, however little that is (`stand`), and before any small adjustment of its own.
      this.facing = NaN;
      this.nearFor = 0;
      this.fidgetAt = this.time + c.FIDGET_MIN;
    }
  }
}
