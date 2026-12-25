/**
 * Approach, the rules: the Wren flown by hand through the rocks to Kethra (DECISIONS D-59). There is
 * nothing to shoot with: the player steers, and what comes has to be dodged. ApproachScene.ts draws what
 * this says and feeds it the player's hands; nothing in this file knows about three.js or the page.
 *
 * The frame is the ship's own: x to the right, y up, z straight ahead to Kethra, in metres. The ship
 * slides over the plane z = 0 inside a lane (LANE); everything else comes at it down z. Rocks come in
 * groups, each group dealt whole before any of it is in sight, by where and when it will cross the
 * ship's plane. That is what makes the one promise here possible to keep: there is always a way through.
 * No group is dealt that breaks either rule:
 *  - one gap, GAP metres clear on every side of the ship, near enough to the last group's gap to be
 *    reached from it in the time between the two;
 *  - and wherever in the lane the ship is, room for it to pass within the same reach: a group that would
 *    leave none gives up rocks until it does (dealGroup(), escape()). So the rocks' numbers can be made as
 *    hard as anyone likes, and it is the rocks that go short, never the way through. The ship's own cannot be
 *    made as slow: reach() counts from a ship at rest, and one that takes much over a tenth of a second to
 *    turn round (STEER_RESPONSE) may be caught going the wrong way.
 *
 * No imports, so tools/test-approach.mjs loads it straight into Node; the numbers come in as the
 * APPROACH table (content/tuning.ts) and the random stream as a function. step() allocates nothing:
 * rocks, gaps and events are dealt from fixed pools.
 */

export type Phase = 'intro' | 'flight' | 'down' | 'arrived';

/** A value at the start of the flight and at Kethra; in between it goes evenly from one to the other. */
export type Ramp = readonly [start: number, end: number];

/** The shape of APPROACH in content/tuning.ts, where each number says what it does. */
export interface ApproachConfig {
  SECONDS: number;
  HITS: number;
  SPEED: Ramp;
  GROUP_SECONDS: Ramp;
  ROCKS: Ramp;
  ROCK_SIZE: Ramp;
  DRIFT: Ramp;
  GAP: Ramp;
  GAP_MOVE: Ramp;
  STEER_SPEED: number;
  STEER_RESPONSE: number;
  POINT_FOLLOW: number;
  LANE: readonly [halfWidth: number, halfHeight: number];
  SAFE_SECONDS: number;
  KNOCK: number;
  NEAR: number;
  EASE_AFTER: number;
  EASE: number;
  EASE_MOST: number;
  WARN_SECONDS: number;
  INTRO_SECONDS: number;
  DOWN_SECONDS: number;
  FIRST_SECONDS: number;
  CLEAR_SECONDS: number;
  SIGHT: number;
  SHIP: { HALF_WIDTH: number; RADIUS: number; HALF_LENGTH: number };
  ROCK_HIT: number;
  MAX_ROCKS: number;
}

export interface Rock {
  alive: boolean;
  x: number;
  y: number;
  /** Metres ahead of the ship's middle; less than nothing once it is past. */
  z: number;
  /** Its own sideways drift, metres a second. */
  vx: number;
  vy: number;
  radius: number;
  /** 0 to 1: its shape, tumble and tint, for whoever draws it. */
  seed: number;
  /** Seconds since it was dealt. */
  age: number;
  /** It has met the ship and glanced off: it cannot again. */
  struck: boolean;
  /** It has gone by. */
  passed: boolean;
}

/** The way through a group: where, and how far ahead it still is. */
export interface Gap {
  alive: boolean;
  x: number;
  y: number;
  z: number;
}

/** The player's hands for one step. */
export interface PilotInput {
  /** Keys: -1 left or down, 1 right or up. Any key held steers, whatever the mouse says. */
  steerX: number;
  steerY: number;
  /** The mouse has the ship: it goes to this point of the lane (metres). */
  point: boolean;
  pointX: number;
  pointY: number;
}

export type EventType = 'hit' | 'near' | 'down' | 'again' | 'arrived';

/** Something that happened in the last step. One pool of these is reused: read them before the next. */
export interface SimEvent {
  type: EventType;
  /** `hit`, `near`: where the rock was. */
  x: number;
  y: number;
  z: number;
  radius: number;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const at = (ramp: Ramp, k: number) => ramp[0] + (ramp[1] - ramp[0]) * k;

/** The rules are stepped at least this finely, so a slow frame plays the same game as a fast one. */
const STEP = 1 / 60;
const MAX_EVENTS = 16;
const MAX_GAPS = 24;
/** The lane's squares (metres across) escape() looks at. */
const SQUARE = 1.5;
/** The room round the ship that counts as a way past, for escape(). */
const ROOM = 0.6;
/** The share of the ship's reach the dealing counts on: the rest is the player's, to look and to be late. */
const REACH_SHARE = 0.6;
/** Two rocks of a group keep this far apart, so each reads as one. */
const APART = 0.5;
/** Groups are never closer together than this (seconds), whatever GROUP_SECONDS says: at none there would be no end to them. */
const CLOSEST = 0.3;
/** A rock is between these shares of ROCK_SIZE. */
const SMALLEST = 0.6;
const BIGGEST = 1.4;

export class ApproachSim {
  readonly cfg: ApproachConfig;
  private readonly rand: () => number;

  phase: Phase = 'intro';
  /** Where the ship is in its lane, and how fast it slides. */
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  /** 0 at the start, 1 at Kethra: the share of the distance flown. */
  progress = 0;
  /** How fast the rocks come now, metres a second. */
  speed: number;
  /** Hits the hull still takes. */
  hull: number;
  /** Seconds left in which a rock cannot hurt the ship again. */
  safeLeft = 0;
  /** How many times the flight has been begun again. */
  restarts = 0;
  /** Hits taken since the game began, every try counted. */
  hits = 0;
  /** Seconds since the game began, across every phase; and in this phase. */
  time = 0;
  phaseTime = 0;

  readonly rocks: Rock[] = [];
  readonly gaps: Gap[] = [];
  readonly events: SimEvent[] = [];
  eventCount = 0;

  /** The flight's clock, in seconds of a flight that is not eased: 0 to SECONDS. */
  private clock = 0;
  /** When the next group crosses the ship's plane, on that clock, and where the last one's gap was. */
  private nextGroup = 0;
  private lastGroup = 0;
  private gapX = 0;
  private gapY = 0;
  /** escape()'s squares: how much room the ship would have in each. */
  private readonly cols: number;
  private readonly rows: number;
  private readonly room: Float32Array;
  /** The group being dealt, as it will cross the plane. */
  private readonly dealtX: Float32Array;
  private readonly dealtY: Float32Array;
  private readonly dealtR: Float32Array;
  private dealt = 0;

  constructor(cfg: ApproachConfig, rand: () => number) {
    this.cfg = cfg;
    this.rand = rand;
    this.hull = cfg.HITS;
    this.speed = cfg.SPEED[0];
    for (let i = 0; i < cfg.MAX_ROCKS; i++) this.rocks.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, radius: 1, seed: 0, age: 0, struck: false, passed: false });
    for (let i = 0; i < MAX_GAPS; i++) this.gaps.push({ alive: false, x: 0, y: 0, z: 0 });
    for (let i = 0; i < MAX_EVENTS; i++) this.events.push({ type: 'hit', x: 0, y: 0, z: 0, radius: 0 });
    this.cols = Math.ceil((cfg.LANE[0] * 2) / SQUARE) + 1;
    this.rows = Math.ceil((cfg.LANE[1] * 2) / SQUARE) + 1;
    this.room = new Float32Array(this.cols * this.rows);
    const most = Math.ceil(Math.max(...cfg.ROCKS)) + 1;
    this.dealtX = new Float32Array(most);
    this.dealtY = new Float32Array(most);
    this.dealtR = new Float32Array(most);
    this.layOut();
  }

  /** How much slower this try is than the first: 1, then EASE of that for each loss from the EASE_AFTERth on, to EASE_MOST. */
  get ease(): number {
    const { EASE_AFTER, EASE, EASE_MOST } = this.cfg;
    return Math.max(EASE_MOST, EASE ** Math.max(0, this.restarts - EASE_AFTER + 1));
  }

  /** Whether the ship is lost and the player may begin again. */
  get mayRetry(): boolean {
    return this.phase === 'down' && this.phaseTime >= this.cfg.DOWN_SECONDS;
  }

  /** Advances the game by `dt` seconds with the player's hands as `input`. */
  step(dt: number, input: PilotInput): void {
    this.eventCount = 0;
    if (this.phase === 'arrived') {
      // Hands off: what is left of its slide dies away.
      for (let left = dt; left > 1e-9; left -= STEP) this.slide(Math.min(left, STEP), 0, 0);
      return;
    }
    let left = dt;
    while (left > 1e-9) {
      const h = Math.min(left, STEP);
      left -= h;
      this.tick(h, input);
    }
  }

  /** The flight again from the start, with the hull whole: nothing of the lost try is left. Not before it may be (mayRetry). */
  again(): void {
    if (!this.mayRetry) return;
    this.restarts++;
    this.hull = this.cfg.HITS;
    this.safeLeft = 0;
    this.x = this.y = this.vx = this.vy = 0;
    this.enter('flight');
    this.layOut();
    this.emit('again', 0, 0, 0, 0);
  }

  /** Debug and tests: at Kethra, now. */
  finish(): void {
    if (this.phase === 'arrived') return;
    this.clock = this.cfg.SECONDS;
    this.progress = 1;
    this.arrive();
  }

  /** Debug and tests: the hull spent, as after its last hit. */
  fail(): void {
    if (this.phase !== 'flight') return;
    this.hull = 0;
    this.lose();
  }

  /** The next group's gap, or null with none ahead. */
  nextGap(): Gap | null {
    let best: Gap | null = null;
    for (let i = 0; i < this.gaps.length; i++) {
      const g = this.gaps[i];
      if (g.alive && g.z > 0 && (!best || g.z < best.z)) best = g;
    }
    return best;
  }

  /**
   * The rock that will meet the ship soonest if the ship stays where it is, as an index into `rocks`; -1
   * for none within WARN_SECONDS.
   */
  threat(): number {
    let best = -1;
    let soonest = this.cfg.WARN_SECONDS;
    for (let i = 0; i < this.rocks.length; i++) {
      const r = this.rocks[i];
      if (!r.alive || r.struck || r.z <= 0) continue;
      const seconds = r.z / this.speed;
      if (seconds >= soonest) continue;
      if (this.roomBeside(this.x, this.y, r.x + r.vx * seconds, r.y + r.vy * seconds, r.radius * this.cfg.ROCK_HIT) < 0) {
        soonest = seconds;
        best = i;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ the flight

  private tick(dt: number, input: PilotInput): void {
    this.time += dt;
    this.phaseTime += dt;
    if (this.phase === 'down') {
      this.drift(dt, 0.25);
      return;
    }
    this.steer(dt, input);
    if (this.phase === 'intro') {
      if (this.phaseTime >= this.cfg.INTRO_SECONDS) this.enter('flight');
      return;
    }
    if (this.phase !== 'flight') return;
    this.safeLeft = Math.max(0, this.safeLeft - dt);
    this.clock = Math.min(this.cfg.SECONDS, this.clock + dt * this.ease);
    this.progress = this.flown(this.clock) / this.flown(this.cfg.SECONDS);
    this.speed = this.pace(this.clock) * this.ease;
    this.deal();
    this.drift(dt, 1);
    this.meet();
    if (this.phase === 'flight' && this.clock >= this.cfg.SECONDS) this.arrive();
  }

  /** How fast the rocks come at `clock`, and how far has been flown by it, in metres. */
  private pace(clock: number): number {
    return at(this.cfg.SPEED, clock / this.cfg.SECONDS);
  }

  private flown(clock: number): number {
    const [from, to] = this.cfg.SPEED;
    return from * clock + ((to - from) * clock * clock) / (2 * this.cfg.SECONDS);
  }

  private steer(dt: number, input: PilotInput): void {
    const cfg = this.cfg;
    let wantX = 0;
    let wantY = 0;
    const push = Math.hypot(input.steerX, input.steerY);
    if (push > 0) {
      // Two keys at once go as fast as one, on the diagonal.
      const k = cfg.STEER_SPEED / Math.max(1, push);
      wantX = input.steerX * k;
      wantY = input.steerY * k;
    } else if (input.point) {
      wantX = (input.pointX - this.x) * cfg.POINT_FOLLOW;
      wantY = (input.pointY - this.y) * cfg.POINT_FOLLOW;
    }
    const want = Math.hypot(wantX, wantY);
    if (want > cfg.STEER_SPEED) {
      wantX *= cfg.STEER_SPEED / want;
      wantY *= cfg.STEER_SPEED / want;
    }
    this.slide(dt, wantX, wantY);
  }

  /** The ship across its lane, its speed going toward the one wanted. */
  private slide(dt: number, wantX: number, wantY: number): void {
    const { cfg } = this;
    const k = 1 - Math.exp(-dt / cfg.STEER_RESPONSE);
    this.vx += (wantX - this.vx) * k;
    this.vy += (wantY - this.vy) * k;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const [w, h] = cfg.LANE;
    if (Math.abs(this.x) > w) {
      this.x = Math.sign(this.x) * w;
      this.vx = 0;
    }
    if (Math.abs(this.y) > h) {
      this.y = Math.sign(this.y) * h;
      this.vy = 0;
    }
  }

  /** Moves everything that is not the ship; `share` slows it, when the ship is lost. */
  private drift(dt: number, share: number): void {
    const by = this.speed * dt * share;
    for (let i = 0; i < this.rocks.length; i++) {
      const r = this.rocks[i];
      if (!r.alive) continue;
      r.x += r.vx * dt * share;
      r.y += r.vy * dt * share;
      r.z -= by;
      r.age += dt;
      if (r.z < -40) r.alive = false;
    }
    for (let i = 0; i < this.gaps.length; i++) {
      const g = this.gaps[i];
      if (!g.alive) continue;
      g.z -= by;
      if (g.z < -2) g.alive = false;
    }
  }

  /** The rocks beside the ship now: which of them it has met, and which only just went by. */
  private meet(): void {
    const { SHIP, ROCK_HIT, NEAR, KNOCK, SAFE_SECONDS } = this.cfg;
    for (let i = 0; i < this.rocks.length; i++) {
      const r = this.rocks[i];
      if (!r.alive || r.passed) continue;
      const radius = r.radius * ROCK_HIT;
      if (r.z < -SHIP.HALF_LENGTH - radius) {
        r.passed = true;
        if (!r.struck && this.roomBeside(this.x, this.y, r.x, r.y, radius) < NEAR) this.emit('near', r.x, r.y, r.z, r.radius);
        continue;
      }
      if (r.struck || this.safeLeft > 0) continue;
      const beyond = Math.max(0, Math.abs(r.z) - SHIP.HALF_LENGTH);
      if (beyond >= radius) continue;
      // The rock's own width where the ship is: it is round, and may only be passing with its edge.
      if (this.roomBeside(this.x, this.y, r.x, r.y, Math.sqrt(radius * radius - beyond * beyond)) >= 0) continue;
      const dx = this.x - r.x;
      const dy = this.y - r.y;
      const d = Math.hypot(dx, dy);
      r.struck = true;
      // Each is thrown off the other; met dead centre, the ship goes over it.
      const ux = d > 0 ? dx / d : 0;
      const uy = d > 0 ? dy / d : 1;
      this.vx += ux * KNOCK;
      this.vy += uy * KNOCK;
      r.vx -= ux * KNOCK;
      r.vy -= uy * KNOCK;
      this.hits++;
      this.hull--;
      this.safeLeft = SAFE_SECONDS;
      this.emit('hit', r.x, r.y, r.z, r.radius);
      if (this.hull <= 0) {
        this.lose();
        return;
      }
    }
  }

  private lose(): void {
    this.enter('down');
    this.emit('down', this.x, this.y, 0, 0);
  }

  private arrive(): void {
    this.enter('arrived');
    for (let i = 0; i < this.gaps.length; i++) this.gaps[i].alive = false;
    this.emit('arrived', 0, 0, 0, 0);
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.phaseTime = 0;
  }

  /**
   * The free room between a rock's edge and the ship's, with the ship at (sx, sy) and a rock of `radius` at
   * (rx, ry): less than nothing when they overlap. The ship is as wide as its hull and flat: a bar
   * HALF_WIDTH to each side, with RADIUS more all round it.
   */
  private roomBeside(sx: number, sy: number, rx: number, ry: number, radius: number): number {
    const { HALF_WIDTH, RADIUS } = this.cfg.SHIP;
    const dx = Math.max(0, Math.abs(rx - sx) - HALF_WIDTH);
    return Math.hypot(dx, ry - sy) - radius - RADIUS;
  }

  // ------------------------------------------------------------------ the rocks

  /** An empty sky at the start of a try, and the first groups in it, already on their way. */
  private layOut(): void {
    for (let i = 0; i < this.rocks.length; i++) this.rocks[i].alive = false;
    for (let i = 0; i < this.gaps.length; i++) this.gaps[i].alive = false;
    this.clock = 0;
    this.progress = 0;
    this.speed = this.pace(0) * this.ease;
    this.nextGroup = this.cfg.FIRST_SECONDS;
    this.lastGroup = Math.max(0, this.cfg.FIRST_SECONDS - this.cfg.GROUP_SECONDS[0]);
    this.gapX = 0;
    this.gapY = 0;
    this.deal();
  }

  /** How far the ship can slide in `seconds`, from rest, by the share of it the dealing counts on. */
  private reach(seconds: number): number {
    const { STEER_SPEED, STEER_RESPONSE } = this.cfg;
    const t = seconds * REACH_SHARE;
    return STEER_SPEED * (t - STEER_RESPONSE * (1 - Math.exp(-t / STEER_RESPONSE)));
  }

  /** Deals every group that has come within SIGHT: each is made whole, by where it will cross the ship's plane. */
  private deal(): void {
    const { SECONDS, CLEAR_SECONDS, GROUP_SECONDS, SIGHT } = this.cfg;
    const here = this.flown(this.clock);
    while (this.nextGroup <= SECONDS - CLEAR_SECONDS && this.flown(this.nextGroup) - here <= SIGHT) {
      const when = this.nextGroup;
      const k = this.flown(when) / this.flown(SECONDS);
      this.dealGroup(k, when - this.lastGroup, this.flown(when) - here, (when - this.clock) / this.ease);
      this.lastGroup = when;
      this.nextGroup = when + Math.max(CLOSEST, at(GROUP_SECONDS, k) * (0.9 + 0.2 * this.rand()));
    }
  }

  /**
   * One group, for progress `k`: `since` seconds behind the last on the flight's clock, `ahead` metres
   * off now and `seconds` away. First the gap, a good way from the last one; then a rock where the last
   * gap was and one where the ship is now, if the new gap leaves room for them there: a ship that stays put
   * is met more and more often on the way in, and hardly ever gets to Kethra (one flight in five hundred
   * does); then rocks round the gap, which make it read as one, and over the rest of the lane.
   */
  private dealGroup(k: number, since: number, ahead: number, seconds: number): void {
    const cfg = this.cfg;
    const [w, h] = cfg.LANE;
    // The time there is to move: from the last group's having gone by the whole of the ship to this one's reaching it.
    const passing = (2 * (cfg.SHIP.HALF_LENGTH + at(cfg.ROCK_SIZE, k) * BIGGEST * cfg.ROCK_HIT)) / (at(cfg.SPEED, k) * this.ease);
    const reach = this.reach(Math.max(0, since / this.ease - passing));
    const fromX = this.gapX;
    const fromY = this.gapY;
    this.placeGap(Math.min(at(cfg.GAP_MOVE, k), reach), w, h);
    const clear = at(cfg.GAP, k);
    const want = Math.max(1, Math.round(at(cfg.ROCKS, k)));
    this.dealt = 0;
    for (let i = 0; i < want; i++) {
      for (let tries = 0; tries < 10; tries++) {
        const size = at(cfg.ROCK_SIZE, k) * (SMALLEST + (BIGGEST - SMALLEST) * this.rand());
        let x: number;
        let y: number;
        if (i === 0) {
          x = fromX + (this.rand() - 0.5) * 3 * (tries + 1);
          y = fromY + (this.rand() - 0.5) * 3 * (tries + 1);
        } else if (i === 1) {
          x = this.x + (this.rand() - 0.5) * 3 * (tries + 1);
          y = this.y + (this.rand() - 0.5) * 3 * (tries + 1);
        } else if (i % 2 === 0) {
          const a = this.rand() * Math.PI * 2;
          const off = size + clear + this.rand() * 3;
          x = this.gapX + Math.cos(a) * (off + cfg.SHIP.HALF_WIDTH);
          y = this.gapY + Math.sin(a) * (off + cfg.SHIP.RADIUS);
        } else {
          x = (this.rand() * 2 - 1) * (w + 2);
          y = (this.rand() * 2 - 1) * (h + 2);
        }
        if (this.fits(x, y, size, clear)) {
          this.dealtX[this.dealt] = x;
          this.dealtY[this.dealt] = y;
          this.dealtR[this.dealt] = size;
          this.dealt++;
          break;
        }
      }
    }
    // The second rule: a group that would shut the ship in from anywhere gives up rocks until it does not.
    while (this.dealt > 0 && this.escape() > reach) this.dealt--;

    // No more than would close a way past while the group goes by.
    const drift = Math.min(at(cfg.DRIFT, k), (2 * ROOM) / passing);
    for (let i = 0; i < this.dealt; i++) {
      const r = this.freeRock();
      if (!r) break;
      const a = this.rand() * Math.PI * 2;
      const v = drift * this.rand();
      r.alive = true;
      r.vx = Math.cos(a) * v;
      r.vy = Math.sin(a) * v * 0.6;
      // Dealt by where it crosses the ship's plane: it starts as far to the side as it will drift on the way.
      r.x = this.dealtX[i] - r.vx * seconds;
      r.y = this.dealtY[i] - r.vy * seconds;
      r.z = ahead;
      r.radius = this.dealtR[i];
      r.seed = this.rand();
      r.age = 0;
      r.struck = false;
      r.passed = false;
    }
    for (let i = 0; i < this.gaps.length; i++) {
      const g = this.gaps[i];
      if (g.alive) continue;
      g.alive = true;
      g.x = this.gapX;
      g.y = this.gapY;
      g.z = ahead;
      break;
    }
  }

  /** The next gap: `move` metres or a little less from the last, inside the lane. */
  private placeGap(move: number, w: number, h: number): void {
    const fromX = this.gapX;
    const fromY = this.gapY;
    let best = -1;
    for (let tries = 0; tries < 8; tries++) {
      const a = this.rand() * Math.PI * 2;
      const d = move * (0.75 + 0.25 * this.rand());
      const x = clamp(fromX + Math.cos(a) * d, -w, w);
      const y = clamp(fromY + Math.sin(a) * d, -h, h);
      const moved = Math.hypot(x - fromX, y - fromY);
      if (moved <= best) continue;
      best = moved;
      this.gapX = x;
      this.gapY = y;
      if (moved >= move * 0.7) return;
    }
  }

  /** Whether a rock may cross at (x, y): clear of the gap, and of the group's other rocks. */
  private fits(x: number, y: number, radius: number, clear: number): boolean {
    if (this.roomBeside(this.gapX, this.gapY, x, y, radius) < clear) return false;
    for (let i = 0; i < this.dealt; i++) if (Math.hypot(x - this.dealtX[i], y - this.dealtY[i]) < radius + this.dealtR[i] + APART) return false;
    return true;
  }

  /**
   * How far the ship would have to slide, from the worst place in the lane, to pass the group being dealt:
   * for every square with a rock in the way, the way to the nearest one without; the longest of those, and
   * the half square a place may be from the one it was measured from.
   */
  private escape(): number {
    const [w, h] = this.cfg.LANE;
    const { cols, rows, room } = this;
    const px = (i: number) => clamp(-w + i * SQUARE, -w, w);
    const py = (j: number) => clamp(-h + j * SQUARE, -h, h);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        let free = Infinity;
        for (let n = 0; n < this.dealt; n++) free = Math.min(free, this.roomBeside(px(i), py(j), this.dealtX[n], this.dealtY[n], this.dealtR[n]));
        room[j * cols + i] = free;
      }
    }
    let worst = 0;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (room[j * cols + i] >= ROOM) continue;
        let nearest = Infinity;
        for (let q = 0; q < rows; q++) {
          for (let p = 0; p < cols; p++) {
            if (room[q * cols + p] < ROOM) continue;
            const dx = px(p) - px(i);
            const dy = py(q) - py(j);
            const d = dx * dx + dy * dy;
            if (d < nearest) nearest = d;
          }
        }
        if (nearest > worst) worst = nearest;
      }
    }
    return worst > 0 ? Math.sqrt(worst) + SQUARE * Math.SQRT1_2 : 0;
  }

  private freeRock(): Rock | null {
    for (let i = 0; i < this.rocks.length; i++) if (!this.rocks[i].alive) return this.rocks[i];
    return null;
  }

  private emit(type: EventType, x: number, y: number, z: number, radius: number): void {
    if (this.eventCount >= this.events.length) return;
    const e = this.events[this.eventCount++];
    e.type = type;
    e.x = x;
    e.y = y;
    e.z = z;
    e.radius = radius;
  }
}
