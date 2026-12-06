/**
 * Belt Run's model, with no rendering in it: where every rock will be, the clear lane threaded
 * between them, the ship's steering, and the shields. Self-contained on purpose (no imports), so
 * tools/test-beltrun-sim.mjs can load it straight into Node and prove every run can be flown clean.
 *
 * Everything is in the time domain. The ship never moves forward: the field closes on it. A rock is
 * defined by the moment it reaches the ship's plane (`tMeet`) and where it is at that moment
 * (`x`, `y`); before then it is `(tMeet - t) * speed` ahead and drifting toward that point. So
 * whether a run is fair is a question about meeting points only, and the lane guarantee is exact:
 * no rock's edge is ever closer than LANE_CLEAR to the lane's centre line.
 */

/** A value that eases from its first number (the start of the run) to its second (Kethra). */
export type Pair = readonly [number, number];

/** The numbers the model reads: src/content/tuning.ts, BELT_RUN. */
export interface RunConfig {
  RUN_SECONDS: number;
  HALF_W: number;
  HALF_H: number;
  STEER_X: number;
  STEER_Y: number;
  STEER_RESPONSE: number;
  SHIP_RADIUS: number;
  ROCK_HIT: number;
  SHIELDS: number;
  INVULNERABLE: number;
  SPEED: Pair;
  ROW_GAP: Pair;
  ROW_ROCKS: Pair;
  ROCK_MIN: Pair;
  ROCK_MAX: Pair;
  ROCK_RUSH: Pair;
  ROCK_DRIFT: Pair;
  LANE_CLEAR: Pair;
  LANE_PACE: number;
  TRAIL_ROCKS: Pair;
  TRAIL_SECONDS: number;
  LEAD_IN: number;
  LEAD_OUT: number;
  HORIZON: number;
  EASE_STEP: number;
  EASE_FLOOR: number;
}

export interface Rock {
  id: number;
  /** When it reaches the ship's plane, in seconds into the run. */
  tMeet: number;
  /** Where it is at that moment. */
  x: number;
  y: number;
  r: number;
  /** How fast it closes on the ship, units/s. */
  speed: number;
  /** Sideways drift, units/s. */
  dx: number;
  dy: number;
  /** Which rock model draws it, and how fast it tumbles (radians/s). */
  shape: number;
  spin: number;
  /** A number in [0, 1) of its own, for the renderer's variety (tumble axis, tint). */
  seed: number;
  /** Set once it has struck the shields: it cannot strike again. */
  spent: boolean;
  /** After a strike the rock is knocked aside: when, and how fast (units/s). */
  tKnock: number;
  knockX: number;
  knockY: number;
}

/** A point on the clear lane's centre line. */
export interface LanePoint {
  t: number;
  x: number;
  y: number;
}

export interface Ship {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** How many rock models the renderer needs. */
export const ROCK_SHAPES = 3;
/** A rock this far behind the ship (units) is out of sight and dropped. */
const BEHIND = 18;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const mix = (pair: Pair, k: number): number => pair[0] + (pair[1] - pair[0]) * k;

/** mulberry32, the generator the rest of the game seeds with (src/core/rng.ts). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How hard the run is at progress `p` (0 at the start, 1 at Kethra): gentle first, always rising. */
export function difficulty(p: number): number {
  const k = clamp(p, 0, 1);
  return k * (0.55 + 0.45 * k);
}

/** How gentle a run is after `recalibrations` failed ones: 1 is the full run. */
export function reliefAfter(cfg: RunConfig, recalibrations: number): number {
  return Math.max(cfg.EASE_FLOOR, 1 - cfg.EASE_STEP * recalibrations);
}

/** The lane's centre at time `t`, between the points either side of it. */
export function laneAt(lane: LanePoint[], t: number, out: { x: number; y: number } = { x: 0, y: 0 }): { x: number; y: number } {
  if (t <= lane[0].t) {
    out.x = lane[0].x;
    out.y = lane[0].y;
    return out;
  }
  for (let i = 1; i < lane.length; i++) {
    if (t > lane[i].t) continue;
    const a = lane[i - 1];
    const b = lane[i];
    const k = (t - a.t) / (b.t - a.t || 1);
    out.x = a.x + (b.x - a.x) * k;
    out.y = a.y + (b.y - a.y) * k;
    return out;
  }
  const last = lane[lane.length - 1];
  out.x = last.x;
  out.y = last.y;
  return out;
}

/**
 * Lays out a whole run: the clear lane first, then rows of rocks around it. The same seed and
 * relief always give the same run.
 *
 * The lane wanders no faster than LANE_PACE of the ship's steering speed, so following it never
 * needs full stick. Each row then scatters its rocks anywhere that leaves LANE_CLEAR free around
 * the lane at the moment that rock meets the ship.
 */
export function buildRun(cfg: RunConfig, seed: number, relief = 1): { lane: LanePoint[]; rocks: Rock[] } {
  const rand = seeded(seed);
  const T = cfg.RUN_SECONDS;

  // When each row meets the ship: closer together as the run goes on.
  const rows: number[] = [];
  for (let t = cfg.LEAD_IN; t < T - cfg.LEAD_OUT; t += mix(cfg.ROW_GAP, difficulty(t / T))) rows.push(t);

  const lane: LanePoint[] = [{ t: 0, x: 0, y: 0 }];
  let cx = 0;
  let cy = 0;
  let aimX = 0;
  let aimY = 0;
  let last = 0;
  for (const t of rows) {
    if (Math.hypot(aimX - cx, aimY - cy) < 1) {
      aimX = (rand() * 2 - 1) * (cfg.HALF_W - 1.5);
      aimY = (rand() * 2 - 1) * (cfg.HALF_H - 1);
    }
    const dt = t - last;
    const stepX = cfg.LANE_PACE * cfg.STEER_X * dt;
    const stepY = cfg.LANE_PACE * cfg.STEER_Y * dt;
    cx += clamp(aimX - cx, -stepX, stepX);
    cy += clamp(aimY - cy, -stepY, stepY);
    lane.push({ t, x: cx, y: cy });
    last = t;
  }
  lane.push({ t: T, x: cx, y: cy });

  const rocks: Rock[] = [];
  const at = { x: 0, y: 0 };
  let rowStart = 0;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const q = difficulty(row / T);
    const gap = mix(cfg.ROW_GAP, q);
    const count = Math.max(1, Math.round((mix(cfg.ROW_ROCKS, q) + rand() - 0.5) * relief));
    // A gentler run also keeps more room around the lane.
    const clear = mix(cfg.LANE_CLEAR, q) / Math.sqrt(relief);
    const previousRow = rowStart;
    rowStart = rocks.length;
    // Some rows also drop a rock where the lane was a moment ago, so a ship that stays put in a gap
    // it has already used meets one: the lane has to be followed, not found once.
    const trailing = rand() < mix(cfg.TRAIL_ROCKS, q) * relief;
    for (let j = 0; j < count; j++) {
      for (let tries = 0; tries < 14; tries++) {
        const tMeet = row + (rand() - 0.5) * gap * 0.6;
        const rMin = mix(cfg.ROCK_MIN, q);
        // Squared, so most rocks are small and a big one is an event.
        const r = rMin + (mix(cfg.ROCK_MAX, q) - rMin) * rand() * rand();
        let x = (rand() * 2 - 1) * (cfg.HALF_W + 1.5);
        let y = (rand() * 2 - 1) * (cfg.HALF_H + 1.2);
        if (trailing && j === 0 && tries < 4) {
          laneAt(lane, tMeet - cfg.TRAIL_SECONDS - tries * 0.4, at);
          x = at.x + (rand() - 0.5);
          y = at.y + (rand() - 0.5);
        }
        const speed = mix(cfg.SPEED, q) * (1 + mix(cfg.ROCK_RUSH, q) * relief * rand() * rand());
        laneAt(lane, tMeet, at);
        if (Math.hypot(x - at.x, y - at.y) < r + clear) continue;
        // Not through a rock of this row or the last.
        let overlaps = false;
        for (let k = previousRow; k < rocks.length && !overlaps; k++) {
          const o = rocks[k];
          overlaps = Math.abs(o.tMeet - tMeet) * speed < o.r + r && Math.hypot(o.x - x, o.y - y) < (o.r + r) * 0.95;
        }
        if (overlaps) continue;
        const heading = rand() * Math.PI * 2;
        const drift = mix(cfg.ROCK_DRIFT, q) * relief * rand();
        rocks.push({
          id: rocks.length,
          tMeet,
          x,
          y,
          r,
          speed,
          dx: Math.cos(heading) * drift,
          dy: Math.sin(heading) * drift * 0.5,
          shape: Math.floor(rand() * ROCK_SHAPES),
          spin: 0.25 + rand() * 0.9,
          seed: rand(),
          spent: false,
          tKnock: 0,
          knockX: 0,
          knockY: 0,
        });
        break;
      }
    }
  }
  // In the order they appear.
  rocks.sort((a, b) => a.tMeet - b.tMeet);
  return { lane, rocks };
}

/** Where a rock is at time `t`: `ahead` is its distance in front of the ship (negative once past). */
export function rockAt(rock: Rock, t: number, out: { x: number; y: number; ahead: number }): { x: number; y: number; ahead: number } {
  const left = rock.tMeet - t;
  const knocked = rock.spent ? t - rock.tKnock : 0;
  out.x = rock.x - rock.dx * left + rock.knockX * knocked;
  out.y = rock.y - rock.dy * left + rock.knockY * knocked;
  out.ahead = left * rock.speed;
  return out;
}

/**
 * Moves the ship by the stick (`ix`, `iy`, each -1 to 1). Its speed eases toward what the stick asks
 * for, and runs out smoothly at the lane's edge instead of stopping dead against it.
 */
export function steer(ship: Ship, ix: number, iy: number, cfg: RunConfig, dt: number): void {
  const k = 1 - Math.exp(-cfg.STEER_RESPONSE * dt);
  ship.vx += (clamp(ix, -1, 1) * cfg.STEER_X - ship.vx) * k;
  ship.vy += (clamp(iy, -1, 1) * cfg.STEER_Y - ship.vy) * k;
  const EDGE = 6;
  const roomX = (cfg.HALF_W - Math.abs(ship.x)) * EDGE;
  const roomY = (cfg.HALF_H - Math.abs(ship.y)) * EDGE;
  if (ship.vx * Math.sign(ship.x) > roomX) ship.vx = Math.sign(ship.x) * roomX;
  if (ship.vy * Math.sign(ship.y) > roomY) ship.vy = Math.sign(ship.y) * roomY;
  ship.x = clamp(ship.x + ship.vx * dt, -cfg.HALF_W, cfg.HALF_W);
  ship.y = clamp(ship.y + ship.vy * dt, -cfg.HALF_H, cfg.HALF_H);
}

export type StepEvent = 'hit' | 'overload' | 'arrived' | null;

/** One run in progress: the clock, the rocks in flight, and the shields. */
export class BeltRunSim {
  readonly cfg: RunConfig;
  readonly lane: LanePoint[];
  readonly rocks: Rock[];
  /** Rocks that have appeared and are not yet far behind. */
  readonly live: Rock[] = [];
  /** Seconds into the run. */
  t = 0;
  shields: number;
  /** Seconds of invulnerability left after a hit. */
  invulnerable = 0;
  /** The rock that last struck the shields. */
  struck: Rock | null = null;
  private next = 0;
  private readonly at = { x: 0, y: 0, ahead: 0 };

  constructor(cfg: RunConfig, seed: number, relief = 1) {
    this.cfg = cfg;
    const run = buildRun(cfg, seed, relief);
    this.lane = run.lane;
    this.rocks = run.rocks;
    this.shields = cfg.SHIELDS;
  }

  /** 0 at the start, 1 at Kethra. */
  get progress(): number {
    return clamp(this.t / this.cfg.RUN_SECONDS, 0, 1);
  }

  /** How fast the field is closing right now, units/s. */
  get closing(): number {
    return mix(this.cfg.SPEED, difficulty(this.progress));
  }

  /**
   * Advances the run by `dt` with the ship where it is. Reports a hit (shields left), an overload
   * (the last shield gone), or the arrival; once it has reported an overload or the arrival the
   * run is over and should not be stepped again.
   */
  step(dt: number, ship: Ship): StepEvent {
    const cfg = this.cfg;
    const before = this.t;
    this.t += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);

    while (this.next < this.rocks.length && this.rocks[this.next].tMeet - cfg.HORIZON <= this.t) this.live.push(this.rocks[this.next++]);

    let event: StepEvent = null;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const rock = this.live[i];
      if ((this.t - rock.tMeet) * rock.speed > BEHIND) {
        this.live.splice(i, 1);
        continue;
      }
      if (event || rock.spent || this.invulnerable > 0) continue;
      // Swept through the ship's plane, so a fast rock can't step over the ship between frames.
      const from = (rock.tMeet - before) * rock.speed;
      const to = (rock.tMeet - this.t) * rock.speed;
      const depth = from > 0 && to < 0 ? 0 : Math.min(Math.abs(from), Math.abs(to));
      const reach = rock.r * cfg.ROCK_HIT + cfg.SHIP_RADIUS;
      if (depth >= reach) continue;
      rockAt(rock, this.t, this.at);
      const sx = ship.x - this.at.x;
      const sy = ship.y - this.at.y;
      if (depth * depth + sx * sx + sy * sy >= reach * reach) continue;
      rock.spent = true;
      rock.tKnock = this.t;
      // Knocked away from the ship, so it clears the view instead of sitting on the hull.
      const away = Math.hypot(sx, sy) || 1;
      rock.knockX = (-sx / away) * 7;
      rock.knockY = (-sy / away) * 7;
      this.struck = rock;
      this.shields -= 1;
      this.invulnerable = cfg.INVULNERABLE;
      event = this.shields <= 0 ? 'overload' : 'hit';
    }
    if (event) return event;
    return this.t >= cfg.RUN_SECONDS ? 'arrived' : null;
  }

  /**
   * The stick that follows the clear lane: what ORION flies when asked, and what the tests fly to
   * prove the lane is there.
   */
  laneStick(ship: Ship, out: { x: number; y: number }): { x: number; y: number } {
    // Aim a little ahead, to cover the ship's own lag.
    laneAt(this.lane, this.t + 0.2, this.at);
    out.x = clamp(((this.at.x - ship.x) * 4) / this.cfg.STEER_X, -1, 1);
    out.y = clamp(((this.at.y - ship.y) * 4) / this.cfg.STEER_Y, -1, 1);
    return out;
  }
}
