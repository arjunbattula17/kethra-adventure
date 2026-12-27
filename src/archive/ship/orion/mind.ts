/**
 * What ORION's walking frame does from one moment to the next: sleep through the blackout, wake
 * with the lights, come over once, and after that stand about nearby until it is asked for
 * something. Asked, it can say which way the next thing is, lead the player to it, or walk with
 * them. It never has to be used: nothing here touches a door, a puzzle or the story.
 *
 * It decides; the walk (gait.ts) and the way-finding (nav.ts) do. Each frame it reads what the game
 * tells it (`Senses`) and gives the walk one command. While the game has the player's attention
 * (`held`) it comes to rest where it is, offers nothing and says nothing.
 *
 * No imports, so tools/test-orion.mjs loads it straight into Node; the numbers come in as the ORION
 * table (content/tuning.ts). update() allocates nothing.
 */
import type { StringKey } from '../../content/strings';
import type { ORION } from '../../content/tuning';
import type { GaitCommand, OrionGait } from './gait';
import type { Known, OrionLines } from './lines';
import type { NavPath, OrionNav } from './nav';

export type MindConfig = typeof ORION;

/** The most a turn of `off` radians made walking at `speed` swings the frame wide of the line it turns onto (tools/test-orion.mjs holds the walk to it). */
export function swingRoom(cfg: MindConfig, speed: number, off: number): number {
  return off * (cfg.SWING + speed * (cfg.SWING_LAG + cfg.SWING_TURN * off));
}

/**
 *   asleep     parked, drawn down, through the blackout
 *   waking     the lights are back: it stands up
 *   meeting    walking over to the player, to say something
 *   idle       standing about nearby
 *   moving     walking to somewhere to stand
 *   following  keeping near the player as they walk
 *   leading    walking ahead of the player to what they are to do next
 *   showing    turned to something, one slab raised at it
 */
export type Mode = 'asleep' | 'waking' | 'meeting' | 'idle' | 'moving' | 'following' | 'leading' | 'showing';
/** What the player is to do next, as far as the frame cares: nothing, or a kind of thing to walk up to. */
export type GoalKind = 'none' | 'door' | 'box' | 'seat' | 'board';
/** What the player can ask of it from its card. */
export type Ask = 'way' | 'lead' | 'with' | 'stay';
export type Lamp = 'sleep' | 'idle' | 'talk' | 'lead' | 'wait';

export interface Senses {
  /** The player on the deck. */
  px: number;
  pz: number;
  /** The ship has its power. */
  powered: boolean;
  /** The game has the player's attention: a puzzle, a seat, a cutscene, a coach mark, a change of scene. */
  held: boolean;
  /** Something else is being said, or is about to be. */
  hushed: boolean;
  /** It is near the camera and in view. */
  watched: boolean;
  /** What the player is to do next: where they stand for it (`gx`, `gz`) and where the thing is (`ax`, `az`). */
  goal: GoalKind;
  gx: number;
  gz: number;
  ax: number;
  az: number;
  /** The player is about something that is not on the way to `goal`: the aft check it asked of them, or a room there only to be looked round. */
  errand: boolean;
  /** The minimap is showing: the way it tells can be seen there. */
  map: boolean;
  /** The line on screen is one of ORION's that the story tells: the frame is seen to say it. */
  speaking: boolean;
  known: Known;
}

/** Somewhere worth a remark in passing: the line, the place, and how near the player must come. */
export interface Sight {
  key: StringKey;
  x: number;
  z: number;
  r: number;
}

/** Says a line, with its {n}, {way} and {place} if it has them. Returns how many seconds it stays up. */
export type Speak = (key: StringKey, n: number, way: StringKey | null, place: StringKey | null) => number;

const WHEN_IDLE: readonly Ask[] = ['way', 'lead', 'with'];
const WHEN_FOLLOWING: readonly Ask[] = ['way', 'lead', 'stay'];
const WHEN_LEADING: readonly Ask[] = ['way', 'with', 'stay'];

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

export class OrionMind {
  readonly cfg: MindConfig;
  readonly gait: OrionGait;
  readonly nav: OrionNav;
  readonly lines: OrionLines;

  mode: Mode = 'asleep';
  /** Whether E may be offered on it: to hail it, or to put away its card. */
  offering = false;
  /** Its card is up: it has stopped and turned to the player. */
  attending = false;
  lamp: Lamp = 'sleep';
  /** 0 asleep to 1 awake. */
  awake = 0;
  /** Leading, it has stopped for a player who fell behind. */
  waiting = false;
  /** The shut door it is stopped beside (a place in nav.portals), or -1. */
  shutDoor = -1;
  /** The way it last showed the player, and how many more seconds the map draws it. */
  readonly shown: NavPath;
  shownFor = 0;
  /** How many dialogues it has begun, hailed or of its own: its two notes sound for each. */
  notes = 0;

  private own: NavPath;
  /** A way found while it walks, till it is known whether it can be turned onto. */
  private spare: NavPath;
  private readonly sights: readonly Sight[];
  private readonly speak: Speak;
  private readonly rand: () => number;
  private readonly cmd: GaitCommand = { speed: 0, heading: 0, remain: 0, face: NaN, rise: 0 };
  private readonly at = { x: 0, z: 0 };

  private time = 0;
  private since = 0;
  /** The mode to go back to after walking somewhere or showing something. */
  private after: Mode = 'idle';
  /** How fast it walks an errand of its own, or over to the player. */
  private pace = 0;
  /** Told to stay: it keeps to where it was left until it is asked to come along or to lead. */
  private stayed = false;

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
  private walked = 0;
  /** How far they have walked about the errand it asked of them, since they went to it. */
  private errandWalk = 0;

  private nearFor = 0;
  private farFor = 0;
  private checkAt = 0;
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

  private goalKind: GoalKind = 'none';
  private goalX = 0;
  private goalZ = 0;
  private waitSince = 0;
  private waitSaid = false;
  private aheadAt = 0;
  private playerAhead = false;
  /** Walking, the player is in its way and it is stopping short of them. */
  private barred = false;
  /** Leading, it has stopped short of them, and there is no way round. */
  private penned = false;
  /** Where the player stood when it last looked for a way round them. */
  private stoodX = NaN;
  private stoodZ = NaN;
  private showYaw = 0;
  private showLine: StringKey | null = null;
  private pointed = false;

  private attendUntil = 0;
  private notedAt = -Infinity;
  /** Where the player stood when they last pressed E on it. */
  private hailX = 0;
  private hailZ = 0;
  /** It holds where it is, turned to the player, until then: the start of an answer. */
  private holdUntil = 0;
  private hails = 0;
  /** Something to say on reaching the player, and until when it is worth saying. */
  private greet: StringKey | null = null;
  private greetUntil = Infinity;
  /** An answer waiting for quiet, and whether it is one of the lines it says once. */
  private reply: StringKey | null = null;
  private replyOnce = false;
  private replyN = 0;
  private replyWay: StringKey | null = null;
  private replyPlace: StringKey | null = null;
  private replyUntil = 0;
  private talkFrom = 0;
  private talkUntil = 0;
  private quietUntil = 0;
  /** A line it says once, while it is up: it counts as said when it has had its time. */
  private saying: StringKey | null = null;
  private remarkAt = 0;
  private waitLineAt = 0;
  private doorSaid = -1;

  private lostX = NaN;
  private lostZ = NaN;
  private lostBest = Infinity;
  private lostWalked = 0;
  private lostAt = 0;
  private lostOffered = false;

  constructor(cfg: MindConfig, gait: OrionGait, nav: OrionNav, lines: OrionLines, own: NavPath, spare: NavPath, shown: NavPath, sights: readonly Sight[], speak: Speak, rand: () => number) {
    this.cfg = cfg;
    this.gait = gait;
    this.nav = nav;
    this.lines = lines;
    this.own = own;
    this.spare = spare;
    this.shown = shown;
    this.sights = sights;
    this.speak = speak;
    this.rand = rand;
  }

  /**
   * Stands it somewhere to begin with: asleep; or up, and on its way over to a player it has not
   * met; or up and standing about.
   */
  place(x: number, z: number, yaw: number, awake: boolean, met: boolean): void {
    const c = this.cfg;
    this.gait.place(x, z, yaw, awake ? 0 : -c.CROUCH);
    this.mode = !awake ? 'asleep' : met ? 'idle' : 'meeting';
    this.awake = awake ? 1 : 0;
    this.since = this.time;
    this.pace = c.SPEED_MEET;
    this.attending = false;
    this.waiting = false;
    this.stayed = false;
    this.shutDoor = -1;
    this.hasWay = false;
    this.keeping = false;
    this.facing = NaN;
    this.tracked = false;
    this.walked = 0;
    this.asideX = NaN;
    this.lostX = NaN;
    if (met) this.lines.said.add('orion.body.wake');
    this.greet = awake && !met ? 'orion.body.wake' : null;
    this.greetUntil = Infinity;
    this.reply = null;
    this.shownFor = 0;
    this.holdUntil = 0;
    this.fidgetAt = this.time + c.FIDGET_MIN;
    this.remarkAt = this.time + this.lines.spacing(c.REMARK_GAP) / 2;
  }

  /** What its card offers just now. */
  options(): readonly Ask[] {
    const company = this.company();
    return company === 'following' ? WHEN_FOLLOWING : company === 'leading' ? WHEN_LEADING : WHEN_IDLE;
  }

  /** What it is keeping the player company in, whatever it is doing this moment (pointing, or stepping aside): following, leading, or neither. */
  private company(): 'following' | 'leading' | 'idle' {
    const mode = this.mode === 'showing' || this.mode === 'moving' ? this.after : this.mode;
    return mode === 'following' || mode === 'leading' ? mode : 'idle';
  }

  /** Whether the way it is walking goes through an opening (a place in nav.portals). */
  goesBy(portal: number): boolean {
    if (!this.hasWay) return false;
    for (let k = 0; k < this.own.doorCount; k++) if (this.own.doors[k] === portal) return true;
    return false;
  }

  /** The deck or a door has changed: any way it has may be out of date. */
  changed(): void {
    this.stale = true;
  }

  /** The player has pressed E on it. False, and nothing done, when it is not to be spoken to. */
  hail(s: Senses): boolean {
    if (!this.offering) return false;
    this.note();
    this.attending = true;
    this.attendUntil = this.time + this.cfg.ATTEND_SECONDS;
    this.hailX = s.px;
    this.hailZ = s.pz;
    this.hails++;
    // What it was coming over to say; or what the room is for, the first time it is asked there;
    // or, to someone who keeps asking, a word about itself.
    const zone = this.nav.roomAt(s.px, s.pz);
    const room = zone < 0 ? null : this.lines.room(this.nav.zones[zone].id, s.known);
    if (this.greet !== null) {
      // An offer of a lead is made now or not at all; who it is, it owes until that has been said and has had its time.
      if (this.greet !== 'orion.body.wake') this.answer(this.greet);
      else if (this.owed(this.greet, s.known)) this.tell(this.greet);
      if (this.greet !== 'orion.body.wake' || !this.lines.due(this.greet, s.known)) this.greet = null;
      if (this.mode === 'meeting') this.rest();
    } else if (room !== null) {
      if (room !== this.saying) this.tell(room);
    } else if (this.hails >= 3 && this.owed('orion.note.self', s.known)) this.tell('orion.note.self');
    return true;
  }

  /** Its card has been put away without a choice. */
  leave(): void {
    this.attending = false;
  }

  /** The player's choice from its card. */
  ask(what: Ask, s: Senses): void {
    if (!this.attending) return;
    const c = this.cfg;
    const g = this.gait;
    this.attending = false;
    this.cut();
    if (what === 'with') {
      this.mode = 'following';
      this.stayed = false;
      this.hasWay = false;
      this.asideX = NaN;
      this.holdUntil = this.time + c.HOLD_SECONDS;
      this.answer(this.lines.next('withGo'));
    } else if (what === 'stay') {
      this.answer(this.lines.next('stay'));
      this.rest();
      this.stayed = true;
      if (this.spot(g.x, g.z, 0, c.STAY_FAR, c.STAY_WANT, s)) this.go(this.at.x, this.at.z);
    } else if (s.goal === 'none') {
      this.answer('orion.way.none');
    } else if (what === 'lead') {
      this.mode = 'leading';
      this.stayed = false;
      this.penned = false;
      this.goalKind = 'none';
      this.hasWay = false;
      this.waiting = false;
      this.aheadAt = 0;
      this.holdUntil = this.time + c.HOLD_SECONDS;
      this.answer(this.lines.next('leadGo'));
    } else {
      this.direct(s);
    }
  }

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
    this.shownFor = Math.max(0, this.shownFor - dt);
    if (s.speaking) this.cut();
    if (this.saying !== null && this.time >= this.talkUntil) {
      if (this.greet === this.saying) this.greet = null;
      this.lines.use(this.saying);
      this.saying = null;
    }
    const dx = s.px - g.x;
    const dz = s.pz - g.z;
    const dp = Math.hypot(dx, dz);
    const toPlayer = Math.atan2(-dx, -dz);

    if (this.mode === 'asleep' || this.mode === 'waking') this.rouse(dt, s);
    else if (s.held) this.attending = false;
    else {
      // Hailed on the move it takes some metres to stop. Its card goes for a player who has walked off: beyond `ATTEND_RANGE`, and
      // farther from it than where they pressed E by the step back a frame hailed standing, from as far as E reaches, would give them.
      const stood = Math.hypot(this.hailX - g.x, this.hailZ - g.z);
      if (this.attending && (this.time > this.attendUntil || dp > Math.max(c.ATTEND_RANGE, stood + c.ATTEND_RANGE - c.TALK_RANGE))) this.attending = false;
      if (this.attending || this.time < this.holdUntil) {
        cmd.face = this.settle(toPlayer, c.ATTEND_ANGLE);
        cmd.rise = c.TALK_RISE;
      } else if (this.mode === 'meeting') this.meet(s, dp, toPlayer);
      else if (this.mode === 'idle') this.idle(dt, s, dp, toPlayer);
      else if (this.mode === 'moving') this.move();
      else if (this.mode === 'following') this.follow(dt, s, dp, toPlayer);
      else if (this.mode === 'leading') this.lead(s, dp, toPlayer);
      else if (this.mode === 'showing') this.show(s);
      this.voice(s, dp);
      // Speaking, and not walking: it stands a little taller, and standing about, turned to a player near enough to be spoken to.
      if ((this.time < this.talkUntil || s.speaking) && cmd.speed === 0) {
        cmd.rise = Math.max(cmd.rise, c.TALK_RISE);
        if (Number.isNaN(cmd.face) || (cmd.face === this.facing && dp < c.REMARK_RANGE)) cmd.face = this.settle(toPlayer, c.ATTEND_ANGLE);
      }
    }
    g.step(dt, cmd);

    // While another line is up E opens no card; one that is up it still puts away.
    this.offering = this.awake >= 1 && !s.held && (!s.hushed || this.attending);
    this.lamp =
      this.mode === 'asleep' ? 'sleep' : this.attending || this.time < this.talkUntil || (s.speaking && this.awake >= 1) ? 'talk' : this.waits ? 'wait' : this.mode === 'leading' ? 'lead' : 'idle';
  }

  /** The player's speed, from where they were a frame ago; a jump too far to have been walked is a new start. */
  private track(dt: number, s: Senses): void {
    if (this.tracked && dt > 0) {
      const mx = s.px - this.lastX;
      const mz = s.pz - this.lastZ;
      const m = Math.hypot(mx, mz);
      if (m < 12 * dt + 0.5) {
        const k = 1 - Math.exp(-8 * dt);
        this.pvx += (mx / dt - this.pvx) * k;
        this.pvz += (mz / dt - this.pvz) * k;
        // An errand it asked for is no wandering, up to the walk it can take, and nor is a walk made in
        // its company: only what they walk otherwise, while it stands about, is counted. Back from the
        // errand, getting nearer is measured from where it took them.
        if (!s.errand) this.errandWalk = 0;
        if (s.errand && this.errandWalk < this.cfg.ERRAND_WALK) {
          this.errandWalk += m;
          this.lostBest = Infinity;
        } else if (this.mode === 'idle' || (this.mode === 'moving' && this.after === 'idle')) this.walked += m;
      } else {
        this.pvx = this.pvz = 0;
        this.stale = true;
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
      if (s.powered && !s.held) this.mode = 'waking';
      return;
    }
    if (!s.held) this.awake = Math.min(1, this.awake + dt / c.WAKE_SECONDS);
    // The lamps come up first, then it stands.
    const up = Math.min(1, Math.max(0, (this.awake - 0.35) / 0.65));
    this.cmd.rise = -c.CROUCH * (1 - up * up * (3 - 2 * up));
    if (this.awake < 1) return;
    this.mode = 'meeting';
    this.since = this.time;
    this.pace = c.SPEED_MEET;
    this.greet = 'orion.body.wake';
    this.greetUntil = Infinity;
  }

  /** Whether it is stopped and waiting on something: the player to come, or to let it by, or a door to be opened. */
  private get waits(): boolean {
    return this.waiting || this.shutDoor >= 0 || (this.mode === 'leading' && this.penned);
  }

  /** Whether a line begun now would be seen: none is up, the story's or its own last. What is true only of this moment is said now or not yet. */
  private hasFloor(s: Senses): boolean {
    return !s.hushed && this.time >= this.talkUntil;
  }

  /** Back to standing about. */
  private rest(): void {
    this.mode = 'idle';
    this.hasWay = false;
    this.waiting = false;
    this.shutDoor = -1;
    this.nearFor = 0;
    this.farFor = 0;
  }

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
    if (this.toStop < this.toEnd && this.toStop < v2 / (2 * c.DECEL) + c.JOIN_SPARE) return false;
    return v2 <= c.SPEED_ROLL * c.SPEED_ROLL + 2 * c.DECEL * this.toEase;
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
        const at = this.inWay(this.own, this.leg, Math.max(c.GIVE_WAY_AHEAD, (g.speed * g.speed) / (2 * c.DECEL) + c.GIVE_WAY + c.JOIN_SPARE));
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

  private meet(s: Senses, dp: number, toPlayer: number): void {
    const c = this.cfg;
    const g = this.gait;
    const near = dp < c.MEET + 0.8 && this.nav.clearLine(g.x, g.z, s.px, s.pz, 0.1);
    if (near || this.time - this.since > c.MEET_SECONDS) {
      this.cmd.face = this.settle(toPlayer, c.ATTEND_ANGLE);
      if (g.still) this.rest();
      return;
    }
    if (this.outdated(s)) this.plan(s.px, s.pz);
    if (this.walk(this.pace, c.MEET, false)) this.rest();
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
    if (s.watched && this.time >= this.fidgetAt && this.time >= this.talkUntil && !s.speaking) {
      // Now and then a small adjustment: a slight turn and back, or a slab eased up and set down.
      this.fidgetAt = this.time + c.FIDGET_MIN + this.rand() * (c.FIDGET_MAX - c.FIDGET_MIN);
      const r = this.rand();
      if (r < 0.5) g.sway((r < 0.25 ? -1 : 1) * c.FIDGET_SWAY, c.FIDGET_SECONDS);
      else g.raise(Math.min(3, Math.floor((r - 0.5) * 8)), (this.rand() < 0.5 ? -1 : 1) * c.FIDGET_PITCH, c.FIDGET_SHORTEN, c.FIDGET_SECONDS);
    }
    return true;
  }

  private idle(dt: number, s: Senses, dp: number, toPlayer: number): void {
    const c = this.cfg;
    const g = this.gait;
    if (!this.stand(dt, s, dp, toPlayer) || this.time < this.checkAt) return;
    this.checkAt = this.time + c.CHECK_EVERY;
    // Told to stay, it stays: it does not go after the player, nor over to them with an offer.
    if (this.stayed) {
      this.walked = 0;
      return;
    }
    // After the player, once they have been a long way off for a while.
    const far = dp > c.TAG_FAR * 0.6 && this.nav.distance(g.x, g.z, s.px, s.pz) > c.TAG_FAR;
    this.farFor = far ? this.farFor + c.CHECK_EVERY : 0;
    if (this.farFor >= c.TAG_SECONDS) {
      this.farFor = 0;
      if (this.spot(s.px, s.pz, c.TAG_NEAR, c.TAG_NEAR + 6, c.TAG_NEAR + 2, s) && this.go(this.at.x, this.at.z)) return;
    }
    this.lost(s);
  }

  /**
   * Whether the player looks lost: a long walk that has brought them no nearer what they are to do
   * next than they had already been. Then it comes over, once for each thing, and offers to lead.
   */
  private lost(s: Senses): void {
    const c = this.cfg;
    const walked = this.walked;
    this.walked = 0;
    if (s.goal === 'none') return;
    const d = this.nav.distance(s.px, s.pz, s.gx, s.gz);
    if (!(d < Infinity)) return;
    if (!(Math.hypot(s.gx - this.lostX, s.gz - this.lostZ) < 0.5)) {
      this.lostX = s.gx;
      this.lostZ = s.gz;
      this.lostBest = d;
      this.lostWalked = 0;
      this.lostOffered = false;
      return;
    }
    if (d < this.lostBest - 1) {
      this.lostBest = d;
      this.lostWalked = 0;
      return;
    }
    this.lostWalked += walked;
    if (this.lostWalked < c.LOST_WALK || this.lostOffered || this.time < this.lostAt) return;
    this.lostOffered = true;
    this.lostAt = this.time + c.LOST_COOLDOWN;
    this.lostWalked = 0;
    this.greet = this.lines.next('lost');
    this.greetUntil = this.time + c.MEET_SECONDS + 10;
    this.mode = 'meeting';
    this.since = this.time;
    this.pace = c.SPEED_FOLLOW;
    this.hasWay = false;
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
      if (this.walk(speed, whole ? 0 : c.FOLLOW_NEAR, false, whole ? 0 : this.gone(s)) && this.own.shut >= 0) this.blocked(toPlayer);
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

  /** Stopped beside a shut door: it waits there, turned to the player, and says so once for each door. */
  private blocked(toPlayer: number): void {
    this.shutDoor = this.own.shut;
    this.cmd.face = this.settle(toPlayer, this.cfg.ATTEND_ANGLE);
    if (this.doorSaid === this.shutDoor || this.reply !== null) return;
    this.doorSaid = this.shutDoor;
    this.answer('orion.door.wait');
  }

  private lead(s: Senses, dp: number, toPlayer: number): void {
    const c = this.cfg;
    const g = this.gait;
    // What it was asked to lead to is done with, or is something else now: that was all it was asked.
    if (s.goal === 'none' || (this.goalKind !== 'none' && (s.goal !== this.goalKind || Math.hypot(s.gx - this.goalX, s.gz - this.goalZ) > 0.5))) {
      this.rest();
      return;
    }
    // The player has got there first and is standing by the thing.
    const by = this.stopped() && Math.hypot(s.px - s.gx, s.pz - s.gz) < c.LEASH_NEAR;
    if (this.goalKind === 'none' || this.stale || !this.hasWay) {
      this.goalKind = s.goal;
      this.goalX = s.gx;
      this.goalZ = s.gz;
      if (!this.berth(s, by) || !this.plan(this.at.x, this.at.z, true)) {
        this.answer('orion.way.lost');
        this.rest();
        return;
      }
    }
    // Whether the player is coming along behind, or has gone on ahead (by the way there, not as the
    // crow flies): looked at again every so often.
    if (this.time >= this.aheadAt) {
      this.aheadAt = this.time + c.CHECK_EVERY;
      this.playerAhead = this.nav.distance(s.px, s.pz, s.gx, s.gz) < this.nav.distance(g.x, g.z, s.gx, s.gz) - 1;
      if (by && this.berth(s, true) && Math.hypot(this.at.x - this.planX, this.at.z - this.planZ) > c.CORNER_AT) this.plan(this.at.x, this.at.z, true);
    }
    // A player who has fallen behind it stops for, somewhere out of the way, and turns to look.
    const there = this.playerAhead || Math.hypot(s.px - s.gx, s.pz - s.gz) < c.LEASH_NEAR;
    if (this.waiting) {
      if (dp < c.LEASH_NEAR || there) this.waiting = false;
      else if (this.time - this.waitSince > c.LEAD_PATIENCE) {
        this.rest();
        return;
      } else if (g.still && !this.nav.parkable(g.x, g.z)) {
        // The step it was in has carried it on to where it may not stand, the mouth of a doorway: it
        // goes on to the next place on its way where it may, and stops for them there.
        this.waiting = false;
      } else {
        this.cmd.face = this.settle(toPlayer, c.ATTEND_ANGLE);
        if (g.still && !this.waitSaid && this.time >= this.waitLineAt && this.hasFloor(s)) {
          this.waitSaid = true;
          this.waitLineAt = this.time + c.WAIT_LINE_GAP;
          this.answer(this.lines.next('leadWait'));
        }
        return;
      }
    } else if (dp > c.LEASH_FAR && !there && this.nav.parkable(g.x, g.z)) {
      this.waiting = true;
      this.waitSince = this.time;
      this.waitSaid = false;
      return;
    }
    // It keeps its distance ahead of a player who is coming along, at their pace.
    const pace = there ? c.SPEED_LEAD : Math.min(c.SPEED_LEAD, Math.max(c.SPEED_STROLL, Math.hypot(this.pvx, this.pvz) + (c.LEAD_GAP - dp) * 0.9));
    const come = this.walk(pace, 0, true);
    const penned = !come && this.barred && g.still;
    if (penned && !this.penned) {
      this.waitSince = this.time;
      this.waitSaid = false;
    }
    this.penned = penned;
    if (!come && !penned) return;
    // Stopped short of a player it has no way round, it tells them so and waits for them to let it by. By the thing it shows them from where it is.
    if (this.penned && !by) {
      if (this.time - this.waitSince > c.LEAD_PATIENCE) this.rest();
      else if (!this.waitSaid && this.time - this.waitSince > c.PENNED_SECONDS && this.time >= this.waitLineAt && this.hasFloor(s)) {
        this.waitSaid = true;
        this.waitLineAt = this.time + c.WAIT_LINE_GAP;
        this.answer(this.lines.next('leadBarred'));
      }
      return;
    }
    if (this.own.shut >= 0) {
      this.blocked(toPlayer);
      return;
    }
    this.after = 'idle';
    this.point(s.ax, s.az, this.lines.arrival(s.goal, s.known));
  }

  /**
   * Where it stops on bringing the player to the thing: beside where they will stand for it, off
   * the line from there to the thing; or, with them standing `by` it already, clear of them and of
   * the line from them to it, if there is such a place. Leaves it in `at`.
   */
  private berth(s: Senses, by: boolean): boolean {
    const c = this.cfg;
    const nav = this.nav;
    if (by && nav.spot(s.gx, s.gz, c.STOP_NEAR, c.STOP_FAR, c.STOP_WANT, s.px, s.pz, s.ax, s.az, c.YIELD_TO, this.at)) return true;
    return nav.spot(s.gx, s.gz, c.STOP_NEAR, c.STOP_FAR, c.STOP_WANT, s.gx, s.gz, s.ax, s.az, c.STOP_OFF, this.at) || nav.refuge(s.gx, s.gz, c.STOP_FAR, s.gx, s.gz, s.ax, s.az, c.STOP_OFF, this.at);
  }

  /** Turns to a point and raises a slab at it, with a line if there is one to go with it. */
  private point(x: number, z: number, line: StringKey | null): void {
    const g = this.gait;
    this.mode = 'showing';
    this.since = this.time;
    this.showYaw = Math.atan2(-(x - g.x), -(z - g.z));
    this.showLine = line;
    this.pointed = false;
    this.hasWay = false;
    this.waiting = false;
  }

  private show(s: Senses): void {
    const c = this.cfg;
    const g = this.gait;
    this.cmd.face = this.showYaw;
    if (!this.pointed && g.still && Math.abs(half(this.showYaw - g.yaw)) < 0.12) {
      if (this.showLine !== null) {
        // The story speaking as they get there, it shows the thing and leaves the talking to it.
        if (!s.hushed) this.answer(this.showLine);
        this.showLine = null;
      }
      // Its words and the slab go together: while those wait for its last line to have had its time, so does the slab.
      if (this.reply !== null) this.since = this.time;
      else {
        // The outer slab on the side facing the thing swings out toward it.
        const front = Math.abs(wrap(this.showYaw - g.yaw)) < Math.PI / 2;
        this.pointed = g.raise(front ? 3 : 0, (front ? 1 : -1) * c.SHOW_PITCH, c.SHOW_SHORTEN, c.SHOW_SECONDS);
        if (this.pointed) this.since = this.time;
      }
    }
    if (this.time - this.since > (this.pointed ? c.SHOW_SECONDS + 0.3 : c.SHOW_PATIENCE)) {
      this.mode = this.after;
      this.facing = this.showYaw;
    }
  }

  /** Asked the way: how far, which way by the ship, drawn on the map (for when it is showing), and a slab raised along it. */
  private direct(s: Senses): void {
    const c = this.cfg;
    const nav = this.nav;
    const way = this.shown;
    if (Math.hypot(s.gx - s.px, s.gz - s.pz) < c.WAY_HERE) {
      this.answer('orion.way.here');
      return;
    }
    if (!nav.route(s.px, s.pz, s.gx, s.gz, way) || way.shut >= 0 || way.count < 2) {
      // A shut door in the way it says; no way it can find, it says that and not that anything is locked.
      this.answer(way.shut >= 0 ? 'orion.way.shut' : 'orion.way.lost');
      way.count = 0;
      this.shownFor = 0;
      return;
    }
    this.shownFor = c.SHOWN_SECONDS;
    // Which way it sets off, by the ship: the bow is toward -z and port toward -x.
    const p = way.points;
    let k = 1;
    while (k < way.count - 1 && Math.hypot(p[2 * k] - p[0], p[2 * k + 1] - p[1]) < c.WAY_HERE) k++;
    const lx = p[2 * k] - p[0];
    const lz = p[2 * k + 1] - p[1];
    const dir: StringKey = Math.abs(lz) >= Math.abs(lx) ? (lz < 0 ? 'orion.dir.fore' : 'orion.dir.aft') : lx < 0 ? 'orion.dir.port' : 'orion.dir.stbd';
    const n = Math.max(1, Math.round(way.length));
    // A room on the way is named only if it is one to walk through and the player has seen it.
    let place: StringKey | null = null;
    if (way.doorCount >= 2) {
      const q = nav.portals[way.doors[0]];
      const from = nav.roomAt(p[0], p[1]);
      const next = from >= 0 && q.low === nav.zones[from].id ? q.high : q.low;
      if (next !== null) place = this.lines.place(next, s.known);
    }
    // With no map showing it does not send them to one.
    const key: StringKey = way.doorCount === 0 ? 'orion.way.near' : place !== null ? (s.map ? 'orion.way.far' : 'orion.way.far.nomap') : s.map ? 'orion.way.room' : 'orion.way.room.nomap';
    this.after = this.company();
    this.point(p[2 * k], p[2 * k + 1], null);
    this.answer(key, n, dir, place);
  }

  /** Something to say in answer to the player: as soon as nothing else is being said, its own last line included, or not at all. */
  private answer(key: StringKey, n = 0, way: StringKey | null = null, place: StringKey | null = null): void {
    this.reply = key;
    this.replyOnce = false;
    this.replyN = n;
    this.replyWay = way;
    this.replyPlace = place;
    this.replyUntil = Math.max(this.time, this.talkUntil) + this.cfg.REPLY_PATIENCE;
  }

  /** An answer that is one of the lines it says once. */
  private tell(key: StringKey): void {
    this.answer(key);
    this.replyOnce = true;
  }

  /** Whether a line it says once is still to be said, may be, and is not the one that is up. */
  private owed(key: StringKey, known: Known): boolean {
    return key !== this.saying && this.lines.due(key, known);
  }

  /**
   * What it is saying ends here: the player has chosen from its card, and is answered at once, or the
   * story's line has taken the place of its own. A line it says once counts as said if it has been up
   * for `HEARD` of its time; otherwise it owes it still.
   */
  private cut(): void {
    if (this.time >= this.talkUntil) return;
    if (this.time - this.talkFrom < this.cfg.HEARD * (this.talkUntil - this.talkFrom)) this.saying = null;
    this.talkUntil = this.time;
  }

  /** A dialogue begins: its two notes, once for a hail and the line that comes with it. */
  private note(): void {
    if (this.time - this.notedAt < this.cfg.NOTE_GAP) return;
    this.notedAt = this.time;
    this.notes++;
  }

  private say(key: StringKey, n: number, way: StringKey | null, place: StringKey | null, once = false): void {
    this.note();
    const seconds = this.speak(key, n, way, place);
    this.lines.hear(key);
    this.talkFrom = this.time;
    this.talkUntil = this.time + seconds;
    this.quietUntil = this.talkUntil + this.cfg.SPEAK_GAP;
    this.saying = once ? key : null;
  }

  private voice(s: Senses, dp: number): void {
    const c = this.cfg;
    if (this.reply !== null && this.time > this.replyUntil) this.reply = null;
    if (this.greet !== null && this.time > this.greetUntil) this.greet = null;
    if (s.hushed) return;
    if (this.reply !== null) {
      // One line at a time: it waits for the line before it to have had its time.
      if (this.time < this.talkUntil) return;
      const key = this.reply;
      this.reply = null;
      this.say(key, this.replyN, this.replyWay, this.replyPlace, this.replyOnce);
      return;
    }
    // Nobody asked: only standing, to a player close by, with a pause since it last spoke.
    if (this.attending || this.waits || !this.gait.still || this.time < this.quietUntil || dp > c.REMARK_RANGE) return;
    if (this.mode === 'meeting' || this.mode === 'moving' || this.mode === 'showing') return;
    if (this.greet !== null) {
      if (dp > c.MEET + 1.5) return;
      const key = this.greet;
      if (key !== 'orion.body.wake') {
        this.greet = null;
        this.say(key, 0, null, null);
      } else if (this.lines.due(key, s.known)) this.say(key, 0, null, null, true);
      else this.greet = null;
      this.remarkAt = this.time + this.lines.spacing(c.REMARK_GAP);
      return;
    }
    // A word about the room, or something in it, now and then.
    if (this.time < this.remarkAt) return;
    const zone = this.nav.roomAt(s.px, s.pz);
    let key = zone < 0 ? null : this.lines.room(this.nav.zones[zone].id, s.known);
    for (let i = 0; key === null && i < this.sights.length; i++) {
      const sight = this.sights[i];
      if (Math.hypot(s.px - sight.x, s.pz - sight.z) < sight.r && this.lines.due(sight.key, s.known)) key = sight.key;
    }
    if (key === null) return;
    this.remarkAt = this.time + this.lines.spacing(c.REMARK_GAP);
    this.say(key, 0, null, null, true);
  }
}
