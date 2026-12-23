/**
 * HULL BREAKER's rules (the brief's §5.2, DECISIONS D-55): a maintenance probe bounced off a scanner
 * sled knocks corroded plates loose from a section of hull. Plain data and pure functions, no
 * imports, so tools/test-arcade-rules.mjs runs it in Node. Drawing is HullBreaker.ts's.
 *
 * Plates: corroded (1 hit, 10), armoured (2 hits, cracked after the first, 30), conduit (50: breaking
 * one breaks its four neighbours too, and a conduit among them carries the chain on), bolted (never
 * breaks; the probe bounces off). Three probes a stage; five stages; the probe speeds up a little with
 * every plate broken; where it meets the sled sets the angle it leaves at.
 */
export const FIELD = { x0: 40, x1: 440, y0: 26, y1: 300 } as const;
export const GRID = { cols: 16, w: 25, h: 12, top: 40 } as const;
export const SLED = { y: 278, w: 48, h: 5, speed: 330 } as const;
export const PROBE = { r: 3, speed: 170, gain: 2.2, max: 330 } as const;
export const PROBES_PER_STAGE = 3;
/** The steepest a probe leaves the sled, from straight up, at the sled's very end. */
export const MAX_ANGLE = (62 * Math.PI) / 180;

export const Plate = { None: 0, Corroded: 1, Armoured: 2, Conduit: 3, Bolted: 4 } as const;
export type Plate = (typeof Plate)[keyof typeof Plate];
export const VALUE = [0, 10, 30, 50, 0];
const CODE: Record<string, Plate> = { '.': Plate.None, c: Plate.Corroded, a: Plate.Armoured, p: Plate.Conduit, b: Plate.Bolted };

export interface Stage {
  name: string;
  rows: string[];
}

/** Something that happened in a step, for the sound and the sparks. Kept in a fixed pool. */
export interface HullEvent {
  type: 'bounce' | 'sled' | 'break' | 'crack' | 'bolted' | 'chain' | 'lost' | 'clear';
  x: number;
  y: number;
  kind: Plate;
  /** Seconds before it shows: a conduit chain's sparks run outwards in turn. */
  delay: number;
}

export class HullGame {
  readonly plates = new Uint8Array(GRID.cols * 14);
  readonly hits = new Uint8Array(GRID.cols * 14);
  rows = 0;
  stage = 0;
  score = 0;
  probes = PROBES_PER_STAGE;
  status: 'playing' | 'stageClear' | 'won' | 'lost' = 'playing';
  /** The probe: where it is, where it was a step ago (for drawing between steps), its velocity. */
  ball = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, stuck: true };
  sled = { x: 240, px: 240 };
  speed: number = PROBE.speed;
  /** A step's events, the first `eventCount` of a fixed pool; read and cleared (takeEvents) by whoever draws. */
  readonly events: HullEvent[] = Array.from({ length: 64 }, () => ({ type: 'bounce' as HullEvent['type'], x: 0, y: 0, kind: Plate.None as Plate, delay: 0 }));
  eventCount = 0;

  readonly stages: Stage[];

  constructor(stages: Stage[]) {
    this.stages = stages;
  }

  /** Starts the run at stage `i` (0 for a new game). */
  begin(i = 0): void {
    this.score = 0;
    this.status = 'playing';
    this.load(i);
  }

  load(i: number): void {
    const s = this.stages[i];
    this.stage = i;
    this.rows = s.rows.length;
    this.plates.fill(0);
    this.hits.fill(0);
    s.rows.forEach((row, r) => {
      for (let c = 0; c < GRID.cols; c++) this.plates[r * GRID.cols + c] = CODE[row[c] ?? '.'] ?? Plate.None;
    });
    this.probes = PROBES_PER_STAGE;
    this.speed = PROBE.speed;
    this.status = 'playing';
    this.park();
  }

  /** The probe sits on the sled until launched. */
  park(): void {
    const b = this.ball;
    b.stuck = true;
    b.vx = 0;
    b.vy = 0;
    b.x = b.px = this.sled.x;
    b.y = b.py = SLED.y - PROBE.r - 1;
  }

  launch(): void {
    const b = this.ball;
    if (!b.stuck || this.status !== 'playing') return;
    b.stuck = false;
    // A little off vertical, to the side the sled is moving.
    const a = (this.sled.x - this.sled.px >= 0 ? 1 : -1) * 0.32;
    b.vx = Math.sin(a) * this.speed;
    b.vy = -Math.cos(a) * this.speed;
  }

  remaining(): number {
    let n = 0;
    for (let i = 0; i < this.rows * GRID.cols; i++) if (this.plates[i] && this.plates[i] !== Plate.Bolted) n++;
    return n;
  }

  /** Moves the sled toward `x` (the mouse) or by `dir` (-1, 0, 1, the keys) for `dt`. */
  steer(dt: number, dir: number, x: number | null): void {
    const s = this.sled;
    s.px = s.x;
    if (x !== null) s.x = x;
    else s.x += dir * SLED.speed * dt;
    s.x = Math.max(FIELD.x0 + SLED.w / 2, Math.min(FIELD.x1 - SLED.w / 2, s.x));
    if (this.ball.stuck) this.ball.x = this.ball.px = s.x;
  }

  private emit(type: HullEvent['type'], x: number, y: number, kind: Plate = Plate.None, delay = 0): void {
    if (this.eventCount >= this.events.length) return;
    const e = this.events[this.eventCount++];
    e.type = type;
    e.x = x;
    e.y = y;
    e.kind = kind;
    e.delay = delay;
  }

  /** Clears the step's events (the caller has read them). */
  takeEvents(): void {
    this.eventCount = 0;
  }

  cellAt(x: number, y: number): number {
    const c = Math.floor((x - FIELD.x0) / GRID.w);
    const r = Math.floor((y - GRID.top) / GRID.h);
    if (c < 0 || c >= GRID.cols || r < 0 || r >= this.rows) return -1;
    return r * GRID.cols + c;
  }

  /** The probe meets plate `i`: it cracks, breaks or rings. */
  hit(i: number): void {
    const kind = this.plates[i] as Plate;
    const cx = FIELD.x0 + (i % GRID.cols) * GRID.w + GRID.w / 2;
    const cy = GRID.top + Math.floor(i / GRID.cols) * GRID.h + GRID.h / 2;
    if (kind === Plate.Bolted) {
      this.emit('bolted', cx, cy, kind);
      return;
    }
    if (kind === Plate.Armoured && this.hits[i] === 0) {
      this.hits[i] = 1;
      this.emit('crack', cx, cy, kind);
      return;
    }
    this.breakPlate(i, 0);
  }

  private breakPlate(i: number, depth: number): void {
    const kind = this.plates[i] as Plate;
    if (kind === Plate.None || kind === Plate.Bolted) return;
    this.plates[i] = Plate.None;
    this.score += VALUE[kind];
    this.speed = Math.min(PROBE.max, this.speed + PROBE.gain);
    const c = i % GRID.cols;
    const r = Math.floor(i / GRID.cols);
    this.emit(depth ? 'chain' : 'break', FIELD.x0 + c * GRID.w + GRID.w / 2, GRID.top + r * GRID.h + GRID.h / 2, kind, depth * 0.07);
    if (kind !== Plate.Conduit) return;
    // A conduit breaks its four neighbours; a conduit among them carries it on.
    const near = [r > 0 ? i - GRID.cols : -1, c < GRID.cols - 1 ? i + 1 : -1, r < this.rows - 1 ? i + GRID.cols : -1, c > 0 ? i - 1 : -1];
    for (const n of near) if (n >= 0) this.breakPlate(n, depth + 1);
  }

  /** The probe's speed brought to the current one, keeping its direction. */
  private rescale(): void {
    const b = this.ball;
    const len = Math.hypot(b.vx, b.vy) || 1;
    b.vx = (b.vx / len) * this.speed;
    b.vy = (b.vy / len) * this.speed;
  }

  step(dt: number): void {
    const b = this.ball;
    b.px = b.x;
    b.py = b.y;
    if (this.status === 'playing' && this.remaining() === 0) {
      this.status = this.stage + 1 >= this.stages.length ? 'won' : 'stageClear';
      this.emit('clear', b.x, b.y);
      return;
    }
    if (this.status !== 'playing' || b.stuck) return;
    // In sub-steps of at most 2 px, so a fast probe cannot pass through a plate.
    const dist = Math.hypot(b.vx, b.vy) * dt;
    const n = Math.max(1, Math.ceil(dist / 2));
    const h = dt / n;
    for (let s = 0; s < n && !b.stuck && this.status === 'playing'; s++) this.sub(h);
    if (this.status === 'playing' && this.remaining() === 0) {
      this.status = this.stage + 1 >= this.stages.length ? 'won' : 'stageClear';
      this.emit('clear', b.x, b.y);
    }
  }

  private sub(h: number): void {
    const b = this.ball;
    const r = PROBE.r;
    // Across.
    let nx = b.x + b.vx * h;
    if (nx - r < FIELD.x0 || nx + r > FIELD.x1) {
      b.vx = -b.vx;
      nx = Math.max(FIELD.x0 + r, Math.min(FIELD.x1 - r, nx));
      this.emit('bounce', nx, b.y);
    } else {
      const edge = this.cellAt(nx + Math.sign(b.vx) * r, b.y);
      if (edge >= 0 && this.plates[edge]) {
        this.hit(edge);
        b.vx = -b.vx;
        nx = b.x;
        this.rescale();
      }
    }
    b.x = nx;
    // Up and down.
    let ny = b.y + b.vy * h;
    if (ny - r < FIELD.y0) {
      b.vy = Math.abs(b.vy);
      ny = FIELD.y0 + r;
      this.emit('bounce', b.x, ny);
    } else {
      const edge = this.cellAt(b.x, ny + Math.sign(b.vy) * r);
      if (edge >= 0 && this.plates[edge]) {
        this.hit(edge);
        b.vy = -b.vy;
        ny = b.y;
        this.rescale();
      }
    }
    // The sled: from above only, the angle set by where it meets.
    const top = SLED.y;
    if (b.vy > 0 && b.y + r <= top + 1 && ny + r >= top && Math.abs(b.x - this.sled.x) <= SLED.w / 2 + r) {
      const off = Math.max(-1, Math.min(1, (b.x - this.sled.x) / (SLED.w / 2)));
      const a = off * MAX_ANGLE;
      b.vx = Math.sin(a) * this.speed;
      b.vy = -Math.cos(a) * this.speed;
      ny = top - r;
      this.emit('sled', b.x, ny);
    }
    b.y = ny;
    if (b.y - r > FIELD.y1) {
      this.probes--;
      this.emit('lost', b.x, FIELD.y1);
      if (this.probes <= 0) this.status = 'lost';
      else this.park();
    }
  }

  /** On to the next stage after one is cleared; the score carries on. */
  next(): void {
    if (this.status === 'stageClear') this.load(this.stage + 1);
  }
}

/** The angle from straight up a probe leaves the sled at, meeting it `offset` (-1 left end to 1 right end). */
export function bounceAngle(offset: number): number {
  return Math.max(-1, Math.min(1, offset)) * MAX_ANGLE;
}
