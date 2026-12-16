/**
 * PERIMETER's rules (the brief's §5.1, DECISIONS D-55): the ship's repair drone holds the middle of a
 * ring of hull plating while debris drifts in from every side. Turn the emitter, fire short beams,
 * break the debris before it reaches the ring. Plain data and pure functions with no imports (a
 * seeded random), so tools/test-arcade-rules.mjs runs it in Node.
 *
 * - Large debris splits in two when hit (25); small debris breaks (10).
 * - Debris reaching the ring damages that one of its 12 segments; a segment takes 2 hits. Debris
 *   reaching a segment already broken damages the nearest whole one beside it. Four broken: over.
 * - Every 30 s a wave is survived (+100), and debris comes faster and thicker.
 * - Now and then a repair kit drifts in: shot, it restores the most damaged segment.
 * - One beam every 0.18 s at most; holding fire keeps firing at that rate.
 */
export const ARENA = { cx: 240, cy: 160, ring: 62, scope: 136, spawn: 152 } as const;
export const SEGMENTS = 12;
export const SEGMENT_HP = 2;
export const LOSE_AT = 4;
export const BEAM = { speed: 430, cooldown: 0.18, reach: 150 } as const;
export const TURN = 3.8;
export const RADIUS = { large: 9, small: 5, kit: 6 } as const;
export const WAVE_SECONDS = 30;
export const POINTS = { small: 10, large: 25, wave: 100 } as const;
const TAU = Math.PI * 2;

export interface Debris {
  alive: boolean;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  r: number;
  kind: 'large' | 'small' | 'kit';
  /** How it is drawn: rock or a scrap of hull, and how it turns. */
  scrap: boolean;
  spin: number;
  rot: number;
}

export interface Beam {
  alive: boolean;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
}

export interface PerimeterEvent {
  type: 'fire' | 'split' | 'break' | 'hit' | 'breach' | 'repair' | 'wave' | 'kit';
  x: number;
  y: number;
  segment: number;
}

/** A small seeded random (mulberry32), so a test can replay a run. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The segment a bearing (radians, screen space) falls in. */
export function segmentOf(angle: number): number {
  const a = ((angle % TAU) + TAU) % TAU;
  return Math.floor(a / (TAU / SEGMENTS)) % SEGMENTS;
}

export class PerimeterGame {
  aim = -Math.PI / 2;
  paim = -Math.PI / 2;
  /** -1, 0, 1 from the keys. */
  turning = 0;
  /** A bearing to face at once (the mouse), or null. */
  aimAt: number | null = null;
  firing = false;
  readonly hp = new Uint8Array(SEGMENTS);
  readonly debris: Debris[] = Array.from({ length: 64 }, () => ({ alive: false, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, r: 0, kind: 'small' as Debris['kind'], scrap: false, spin: 0, rot: 0 }));
  readonly beams: Beam[] = Array.from({ length: 16 }, () => ({ alive: false, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0 }));
  readonly events: PerimeterEvent[] = Array.from({ length: 64 }, () => ({ type: 'fire' as PerimeterEvent['type'], x: 0, y: 0, segment: -1 }));
  eventCount = 0;
  time = 0;
  wave = 1;
  score = 0;
  status: 'playing' | 'lost' = 'playing';
  private spawnIn = 1.2;
  private cooldown = 0;
  private kitIn = 35;
  private rnd: () => number;

  constructor(seed = 1) {
    this.rnd = seeded(seed);
    this.reset(seed);
  }

  reset(seed = Math.floor(Math.random() * 1e9)): void {
    this.rnd = seeded(seed);
    this.hp.fill(SEGMENT_HP);
    for (const d of this.debris) d.alive = false;
    for (const b of this.beams) b.alive = false;
    this.aim = this.paim = -Math.PI / 2;
    this.turning = 0;
    this.aimAt = null;
    this.firing = false;
    this.time = 0;
    this.wave = 1;
    this.score = 0;
    this.status = 'playing';
    this.spawnIn = 1.2;
    this.cooldown = 0;
    this.kitIn = 35;
    this.eventCount = 0;
  }

  broken(): number {
    let n = 0;
    for (let i = 0; i < SEGMENTS; i++) if (this.hp[i] === 0) n++;
    return n;
  }

  /** Seconds between new pieces, and their speed, for the current wave. */
  spawnGap(): number {
    return Math.max(0.42, 2.0 - (this.wave - 1) * 0.2);
  }

  driftSpeed(): number {
    return 16 + this.wave * 4;
  }

  private emit(type: PerimeterEvent['type'], x: number, y: number, segment = -1): void {
    if (this.eventCount >= this.events.length) return;
    const e = this.events[this.eventCount++];
    e.type = type;
    e.x = x;
    e.y = y;
    e.segment = segment;
  }

  takeEvents(): void {
    this.eventCount = 0;
  }

  /** A new piece of debris (or a kit) at bearing `angle`, aimed near the middle. Returns it, or null if the pool is full. */
  spawn(kind: Debris['kind'], angle: number, speed: number): Debris | null {
    const d = this.debris.find((x) => !x.alive);
    if (!d) return null;
    d.alive = true;
    d.kind = kind;
    d.r = RADIUS[kind];
    d.x = d.px = ARENA.cx + Math.cos(angle) * ARENA.spawn;
    d.y = d.py = ARENA.cy + Math.sin(angle) * ARENA.spawn;
    // Not straight at the middle: it meets the ring a little to one side.
    const heading = angle + Math.PI + (this.rnd() - 0.5) * 0.5;
    d.vx = Math.cos(heading) * speed;
    d.vy = Math.sin(heading) * speed;
    d.scrap = kind !== 'kit' && this.rnd() < 0.35;
    d.spin = (this.rnd() - 0.5) * 3;
    d.rot = this.rnd() * TAU;
    return d;
  }

  fire(): boolean {
    if (this.cooldown > 0 || this.status !== 'playing') return false;
    const b = this.beams.find((x) => !x.alive);
    if (!b) return false;
    b.alive = true;
    b.x = b.px = ARENA.cx + Math.cos(this.aim) * 9;
    b.y = b.py = ARENA.cy + Math.sin(this.aim) * 9;
    b.vx = Math.cos(this.aim) * BEAM.speed;
    b.vy = Math.sin(this.aim) * BEAM.speed;
    this.cooldown = BEAM.cooldown;
    this.emit('fire', b.x, b.y);
    return true;
  }

  /** Damages the segment at `seg`, or the nearest whole one beside it if it is already broken. */
  damage(seg: number): number {
    let at = seg;
    if (this.hp[at] === 0) {
      at = -1;
      for (let k = 1; k <= SEGMENTS / 2 && at < 0; k++) {
        if (this.hp[(seg + k) % SEGMENTS] > 0) at = (seg + k) % SEGMENTS;
        else if (this.hp[(seg - k + SEGMENTS) % SEGMENTS] > 0) at = (seg - k + SEGMENTS) % SEGMENTS;
      }
      if (at < 0) return -1;
    }
    this.hp[at]--;
    return at;
  }

  /** Restores the most damaged segment; returns which. */
  repair(): number {
    let at = -1;
    for (let i = 0; i < SEGMENTS; i++) if (this.hp[i] < SEGMENT_HP && (at < 0 || this.hp[i] < this.hp[at])) at = i;
    if (at >= 0) this.hp[at] = SEGMENT_HP;
    return at;
  }

  private hitDebris(d: Debris): void {
    d.alive = false;
    if (d.kind === 'kit') {
      const seg = this.repair();
      this.emit('repair', d.x, d.y, seg);
      return;
    }
    if (d.kind === 'large') {
      this.score += POINTS.large;
      const speed = Math.hypot(d.vx, d.vy) * 1.1;
      const heading = Math.atan2(d.vy, d.vx);
      for (const side of [-1, 1]) {
        const n = this.debris.find((x) => !x.alive);
        if (!n) break;
        n.alive = true;
        n.kind = 'small';
        n.r = RADIUS.small;
        n.scrap = d.scrap;
        n.spin = d.spin * -side * 1.5;
        n.rot = d.rot;
        const a = heading + side * 0.6;
        n.x = n.px = d.x + Math.cos(a) * 4;
        n.y = n.py = d.y + Math.sin(a) * 4;
        n.vx = Math.cos(a) * speed;
        n.vy = Math.sin(a) * speed;
      }
      this.emit('split', d.x, d.y);
    } else {
      this.score += POINTS.small;
      this.emit('break', d.x, d.y);
    }
  }

  step(dt: number): void {
    this.paim = this.aim;
    for (const d of this.debris) {
      d.px = d.x;
      d.py = d.y;
    }
    for (const b of this.beams) {
      b.px = b.x;
      b.py = b.y;
    }
    if (this.status !== 'playing') return;
    this.time += dt;
    // The emitter.
    if (this.aimAt !== null && this.turning === 0) this.aim = this.aimAt;
    else this.aim += this.turning * TURN * dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.firing) this.fire();
    // Waves.
    if (this.time >= this.wave * WAVE_SECONDS) {
      this.wave++;
      this.score += POINTS.wave;
      this.emit('wave', ARENA.cx, ARENA.cy);
    }
    // New debris, and now and then a kit.
    this.spawnIn -= dt;
    if (this.spawnIn <= 0) {
      this.spawnIn = this.spawnGap() * (0.7 + this.rnd() * 0.6);
      const large = this.rnd() < Math.min(0.65, 0.3 + this.wave * 0.05);
      this.spawn(large ? 'large' : 'small', this.rnd() * TAU, this.driftSpeed() * (0.85 + this.rnd() * 0.4));
    }
    this.kitIn -= dt;
    if (this.kitIn <= 0) {
      this.kitIn = 38 + this.rnd() * 14;
      if (this.spawn('kit', this.rnd() * TAU, 14)) this.emit('kit', ARENA.cx, ARENA.cy);
    }
    // Beams fly, and break what they meet.
    for (const b of this.beams) {
      if (!b.alive) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (Math.hypot(b.x - ARENA.cx, b.y - ARENA.cy) > BEAM.reach) {
        b.alive = false;
        continue;
      }
      for (const d of this.debris) {
        if (!d.alive) continue;
        // The beam's whole path this step, not only where it ended.
        const mx = (b.x + b.px) / 2;
        const my = (b.y + b.py) / 2;
        const reach = d.r + 2;
        if (Math.hypot(b.x - d.x, b.y - d.y) <= reach || Math.hypot(mx - d.x, my - d.y) <= reach) {
          b.alive = false;
          this.hitDebris(d);
          break;
        }
      }
    }
    // Debris drifts in; what reaches the ring damages it.
    for (const d of this.debris) {
      if (!d.alive) continue;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.spin * dt;
      const dx = d.x - ARENA.cx;
      const dy = d.y - ARENA.cy;
      const dist = Math.hypot(dx, dy);
      if (dist - d.r <= ARENA.ring) {
        d.alive = false;
        if (d.kind === 'kit') continue;
        const seg = this.damage(segmentOf(Math.atan2(dy, dx)));
        if (seg < 0) continue;
        this.emit(this.hp[seg] === 0 ? 'breach' : 'hit', d.x, d.y, seg);
        if (this.broken() >= LOSE_AT) this.status = 'lost';
      } else if (dist > ARENA.spawn + 40) d.alive = false;
    }
  }
}
