/**
 * Clearance, the rules: the debris laser in the gunner's turret clearing rocks off the Wren's path
 * (DECISIONS D-44). Only rocks, and nothing here can be lost: a rock that gets through bumps the
 * shield, three bumps recharge it and the wave is dealt again, a little gentler after the second
 * time. ClearanceGame.ts draws what this says and feeds it the player's hands; nothing in this file
 * knows about three.js or the page.
 *
 * The frame is the turret's own: x to the right, y up, z straight ahead out of the window, in
 * metres from the gunner's eye. Angles are degrees: yaw to the right, pitch up.
 *
 * No imports, so tools/test-clearance.mjs loads it straight into Node; the numbers come in as the
 * CLEARANCE table (content/tuning.ts) and the random stream as a function. step() allocates
 * nothing: rocks and events are dealt from fixed pools.
 */

export type Phase = 'intro' | 'wave' | 'pause' | 'recharge' | 'done';
export type RockSize = 'small' | 'medium' | 'large';

export interface WaveConfig {
  medium: number;
  large: number;
  small: number;
  /** Seconds between rocks, or between groups of them when `group` is more than 1. */
  gap: number;
  speed: number;
  smallSpeed: number;
  /** Width of sky the rocks come from, in degrees, centred straight ahead. */
  arc: number;
  /** Rocks that come together, a moment apart; 1 when left out. */
  group?: number;
}

/** The shape of CLEARANCE in content/tuning.ts. */
export interface ClearanceConfig {
  YAW_LIMIT: number;
  PITCH_LIMIT: number;
  KEY_TURN: number;
  KEY_RAMP: number;
  COOLDOWN: number;
  ASSIST: number;
  /** Aim assist: degrees a second the turret turns itself onto the next rock. */
  ASSIST_TURN: number;
  SHIELD_LINE: number;
  SHIELDS: number;
  RECHARGE_SECONDS: number;
  EASE_AFTER: number;
  EASE_SPEED: number;
  WAVE_PAUSE: number;
  INTRO_SECONDS: number;
  SPAWN_DISTANCE: number;
  RADIUS: Readonly<Record<RockSize, number>>;
  HITS: Readonly<Record<RockSize, number>>;
  WAVES: readonly Readonly<WaveConfig>[];
  MAX_ROCKS: number;
  /** How far below and above level a rock may come from, in degrees. */
  ELEVATION?: readonly [number, number];
  /** Seconds between the rocks of one group. */
  GROUP_STAGGER?: number;
}

/** Where rocks come from when the table does not say: a little below level to well above it. */
const ELEVATION: readonly [number, number] = [-5, 15];
const GROUP_STAGGER = 0.35;
/** A new rock is dealt again (a few times) rather than appear this close in yaw to the last one. */
const SPREAD = 14;
/** How far a missed beam is drawn. */
export const MISS_RANGE = 140;
/**
 * The two halves of a large rock: how far apart they start, and how far to either side of the
 * window they are bound. Well inside the shield line, so a half left alone still reaches it, and
 * near enough to the parent's own path that both stay in the front pane.
 */
const SPLIT_START = 0.9;
const SPLIT_BOUND = 1.3;

export interface Rock {
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  size: RockSize;
  /** Hits it still takes. */
  hits: number;
  /** 0 to 1: its tumble and its tint, for whoever draws it. */
  seed: number;
  /** Seconds since it appeared. */
  age: number;
}

/** The player's hands for one step. */
export interface TurretInput {
  /** Keys (or the cursor at the edge of the window): -1 left or down, 1 right or up. */
  turnYaw: number;
  turnPitch: number;
  /** A captured mouse: how far it turned the turret this step, in degrees. */
  mouseYaw: number;
  mousePitch: number;
  /**
   * The mouse was not captured: the beam goes where the cursor is instead of to the middle of the
   * view. freeX and freeY are the cursor's place in the view as tangents (0 in the middle, the
   * tangent of half the field of view at the edge; x to the right, y up).
   */
  free: boolean;
  freeX: number;
  freeY: number;
  fire: boolean;
  /**
   * Aim assist: the turret turns itself onto the rock nearest to getting through, and the player's
   * part is to fire. The hands' own turning is left out while it is on.
   */
  assist: boolean;
}

export type EventType = 'fired' | 'broke' | 'split' | 'bump' | 'waveStart' | 'recharge' | 'cleared';

/** Something that happened in the last step. One pool of these is reused: read them before the next. */
export interface SimEvent {
  type: EventType;
  /** `fired`: whether the beam met a rock. */
  hit: boolean;
  /** Where: the beam's end, the rock that broke or split, the bump. */
  x: number;
  y: number;
  z: number;
  size: RockSize;
}

const RAD = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const MAX_EVENTS = 24;

export class ClearanceSim {
  readonly cfg: ClearanceConfig;
  private readonly rand: () => number;
  /** The gunner's Perception: from 2 the radar is told which rock is next (flagged). */
  readonly perception: number;

  phase: Phase = 'intro';
  /** The wave being played, or about to be: 0 is the first. */
  wave = 0;
  /** Shield pips left in this wave. */
  shields: number;
  /** How many times this wave has been dealt again. */
  restarts = 0;
  /** Where the view is turned. */
  yaw = 0;
  pitch = 0;
  /** Where the beam goes: the view's middle, or the free cursor. */
  aimYaw = 0;
  aimPitch = 0;
  /** Seconds since start, across every phase. */
  time = 0;

  readonly rocks: Rock[] = [];
  alive = 0;
  readonly events: SimEvent[] = [];
  eventCount = 0;

  /** Seconds left of the intro, the pause between waves, or the recharge. */
  private phaseLeft: number;
  private waveTime = 0;
  private cooldown = 0;
  private readonly queueSize: RockSize[] = [];
  private readonly queueAt: number[] = [];
  private queueLen = 0;
  private queueNext = 0;
  private rampYaw = 0;
  private rampPitch = 0;
  private lastSpawnYaw = 1000;

  constructor(cfg: ClearanceConfig, rand: () => number, perception = 1) {
    this.cfg = cfg;
    this.rand = rand;
    this.perception = perception;
    this.shields = cfg.SHIELDS;
    this.phaseLeft = cfg.INTRO_SECONDS;
    for (let i = 0; i < cfg.MAX_ROCKS; i++) this.rocks.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, radius: 0, size: 'medium', hits: 0, seed: 0, age: 0 });
    for (let i = 0; i < MAX_EVENTS; i++) this.events.push({ type: 'fired', hit: false, x: 0, y: 0, z: 0, size: 'medium' });
    let longest = 0;
    for (const w of cfg.WAVES) longest = Math.max(longest, w.medium + w.large + w.small);
    for (let i = 0; i < longest; i++) {
      this.queueSize.push('medium');
      this.queueAt.push(0);
    }
  }

  get waveCount(): number {
    return this.cfg.WAVES.length;
  }

  /** Rocks still to deal with in this wave: those in flight and those yet to appear. */
  get rocksLeft(): number {
    return this.alive + this.queueLen - this.queueNext;
  }

  /** How much slower this wave's rocks come after being dealt again EASE_AFTER times. */
  get speedScale(): number {
    return this.restarts >= this.cfg.EASE_AFTER ? this.cfg.EASE_SPEED : 1;
  }

  /**
   * The order a wave's rocks come in and when, from the start of the wave: mediums, with the large
   * one a third of the way in (it becomes two more to deal with) and the small fast ones late.
   */
  plan(wave: number): { size: RockSize; at: number }[] {
    const sizes: RockSize[] = [];
    const at: number[] = [];
    const n = this.fillPlan(wave, sizes, at);
    return sizes.slice(0, n).map((size, i) => ({ size, at: at[i] }));
  }

  private fillPlan(wave: number, sizes: RockSize[], at: number[]): number {
    const w = this.cfg.WAVES[wave];
    const total = w.medium + w.large + w.small;
    for (let i = 0; i < total; i++) sizes[i] = 'medium';
    for (let k = 0; k < w.large; k++) this.placeInPlan(sizes, total, 'large', Math.floor(total / 3) + k * 2);
    for (let k = 0; k < w.small; k++) this.placeInPlan(sizes, total, 'small', Math.floor(total * (0.55 + (0.3 * k) / Math.max(1, w.small - 1))));
    const group = Math.max(1, w.group ?? 1);
    const stagger = this.cfg.GROUP_STAGGER ?? GROUP_STAGGER;
    for (let i = 0; i < total; i++) at[i] = Math.floor(i / group) * w.gap + (i % group) * stagger;
    return total;
  }

  /** Gives the first medium slot at or after `from` to a rock of another size. */
  private placeInPlan(sizes: RockSize[], total: number, size: RockSize, from: number): void {
    for (let k = 0; k < total; k++) {
      const i = (from + k) % total;
      if (sizes[i] !== 'medium') continue;
      sizes[i] = size;
      return;
    }
  }

  /** Advances the game by `dt` seconds with the player's hands as `input`. */
  step(dt: number, input: TurretInput): void {
    this.eventCount = 0;
    if (this.phase === 'done') return;
    this.time += dt;
    this.turn(dt, input);
    this.cooldown -= dt;

    if (this.phase === 'intro') {
      this.phaseLeft -= dt;
      if (this.phaseLeft <= 0) {
        this.dealWave(0);
        this.phase = 'wave';
      }
    } else if (this.phase === 'pause') {
      this.phaseLeft -= dt;
      if (this.phaseLeft <= 0) this.phase = 'wave';
    } else if (this.phase === 'recharge') {
      this.phaseLeft -= dt;
      if (this.phaseLeft <= 0) {
        // The same wave again, with the shield whole. No count is kept of how often: nobody can lose.
        this.restarts++;
        this.shields = this.cfg.SHIELDS;
        this.queueNext = 0;
        this.waveTime = 0;
        this.phase = 'wave';
      }
    } else {
      this.fly(dt);
    }

    if (input.fire && this.cooldown <= 0 && this.laserLive()) {
      // Held, the next shot comes exactly a cooldown after the last, whatever the frame rate.
      this.cooldown = this.cooldown > -dt ? this.cooldown + this.cfg.COOLDOWN : this.cfg.COOLDOWN;
      this.shoot();
    }
  }

  /** The laser answers in every phase but the scan before the first wave, and once the hull is clear. */
  private laserLive(): boolean {
    return this.phase !== 'intro' && this.phase !== 'done';
  }

  /** The rock that will reach the shield line first, as an index into `rocks`; -1 with none in flight. */
  nextToReach(): number {
    let best = -1;
    let soonest = Infinity;
    for (let i = 0; i < this.rocks.length; i++) {
      const r = this.rocks[i];
      if (!r.alive) continue;
      const dist = Math.hypot(r.x, r.y, r.z);
      const closing = -(r.x * r.vx + r.y * r.vy + r.z * r.vz) / dist;
      const seconds = closing > 0 ? (dist - r.radius - this.cfg.SHIELD_LINE) / closing : Infinity;
      if (seconds < soonest) {
        soonest = seconds;
        best = i;
      }
    }
    return best;
  }

  /** The rock the radar marks in yellow: the next to reach the shield, for a gunner with Perception 2. */
  flagged(): number {
    return this.perception >= 2 ? this.nextToReach() : -1;
  }

  /** Debug and tests: every rock gone and the game won. */
  finish(): void {
    if (this.phase === 'done') return;
    for (const r of this.rocks) r.alive = false;
    this.alive = 0;
    this.phase = 'done';
    this.emit('cleared', false, 0, 0, 0, 'medium');
  }

  /** Debug: the shield spent, as after a third bump. */
  spendShield(): void {
    if (this.phase === 'wave') this.recharge();
  }

  /** Turns the turret with nothing in flight: for what comes after the last round (ClearanceGame.ts, the slab). */
  aim(dt: number, input: TurretInput): void {
    this.turn(dt, input);
  }

  // ------------------------------------------------------------------ aiming

  private turn(dt: number, input: TurretInput): void {
    const cfg = this.cfg;
    if (input.assist) {
      const i = this.nextToReach();
      if (i >= 0) {
        const r = this.rocks[i];
        const step = cfg.ASSIST_TURN * dt;
        const yawTo = clamp(Math.atan2(r.x, r.z) / RAD, -cfg.YAW_LIMIT, cfg.YAW_LIMIT);
        const pitchTo = clamp(Math.asin(r.y / Math.hypot(r.x, r.y, r.z)) / RAD, -cfg.PITCH_LIMIT, cfg.PITCH_LIMIT);
        this.yaw += clamp(yawTo - this.yaw, -step, step);
        this.pitch += clamp(pitchTo - this.pitch, -step, step);
      }
      this.aimYaw = this.yaw;
      this.aimPitch = this.pitch;
      return;
    }
    // A key eases up to its full rate, so a tap is a small correction and a hold is a sweep.
    this.rampYaw = input.turnYaw !== 0 ? Math.min(1, this.rampYaw + dt / cfg.KEY_RAMP) : 0;
    this.rampPitch = input.turnPitch !== 0 ? Math.min(1, this.rampPitch + dt / cfg.KEY_RAMP) : 0;
    this.yaw = clamp(this.yaw + input.mouseYaw + input.turnYaw * cfg.KEY_TURN * this.rampYaw * dt, -cfg.YAW_LIMIT, cfg.YAW_LIMIT);
    this.pitch = clamp(this.pitch + input.mousePitch + input.turnPitch * cfg.KEY_TURN * this.rampPitch * dt, -cfg.PITCH_LIMIT, cfg.PITCH_LIMIT);
    if (!input.free) {
      this.aimYaw = this.yaw;
      this.aimPitch = this.pitch;
      return;
    }
    // The cursor's direction in the view, turned by the view's own pitch and then its yaw.
    const n = 1 / Math.hypot(input.freeX, input.freeY, 1);
    const cp = Math.cos(this.pitch * RAD);
    const sp = Math.sin(this.pitch * RAD);
    const x = input.freeX * n;
    const y = input.freeY * n * cp + n * sp;
    const z = n * cp - input.freeY * n * sp;
    const cy = Math.cos(this.yaw * RAD);
    const sy = Math.sin(this.yaw * RAD);
    this.aimYaw = clamp(Math.atan2(x * cy + z * sy, z * cy - x * sy) / RAD, -cfg.YAW_LIMIT, cfg.YAW_LIMIT);
    this.aimPitch = clamp(Math.asin(clamp(y, -1, 1)) / RAD, -cfg.PITCH_LIMIT, cfg.PITCH_LIMIT);
  }

  // ------------------------------------------------------------------ the waves

  private dealWave(wave: number): void {
    this.wave = wave;
    this.restarts = 0;
    this.shields = this.cfg.SHIELDS;
    this.queueLen = this.fillPlan(wave, this.queueSize, this.queueAt);
    this.queueNext = 0;
    this.waveTime = 0;
    this.emit('waveStart', false, 0, 0, 0, 'medium');
  }

  private fly(dt: number): void {
    const cfg = this.cfg;
    const w = cfg.WAVES[this.wave];
    this.waveTime += dt;
    while (this.queueNext < this.queueLen && this.queueAt[this.queueNext] <= this.waveTime) {
      const size = this.queueSize[this.queueNext++];
      this.spawn(size, (size === 'small' ? w.smallSpeed : w.speed) * this.speedScale, w.arc);
    }
    for (let i = 0; i < this.rocks.length; i++) {
      const r = this.rocks[i];
      if (!r.alive) continue;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;
      r.age += dt;
      if (Math.hypot(r.x, r.y, r.z) - r.radius > cfg.SHIELD_LINE) continue;
      // It bounces off the shield and is gone; the shield pays a pip for it.
      r.alive = false;
      this.alive--;
      this.shields--;
      this.emit('bump', false, r.x, r.y, r.z, r.size);
      if (this.shields <= 0) {
        this.recharge();
        return;
      }
    }
    if (this.alive > 0 || this.queueNext < this.queueLen) return;
    if (this.wave + 1 >= cfg.WAVES.length) {
      this.phase = 'done';
      this.emit('cleared', false, 0, 0, 0, 'medium');
      return;
    }
    // The next wave is named at once, and its rocks come after the pause.
    this.dealWave(this.wave + 1);
    this.phase = 'pause';
    this.phaseLeft = cfg.WAVE_PAUSE;
  }

  private recharge(): void {
    for (let i = 0; i < this.rocks.length; i++) this.rocks[i].alive = false;
    this.alive = 0;
    this.phase = 'recharge';
    this.phaseLeft = this.cfg.RECHARGE_SECONDS;
    this.emit('recharge', false, 0, 0, 0, 'medium');
  }

  private freeSlot(): Rock | null {
    for (let i = 0; i < this.rocks.length; i++) if (!this.rocks[i].alive) return this.rocks[i];
    return null;
  }

  private spawn(size: RockSize, speed: number, arc: number): void {
    const r = this.freeSlot();
    if (!r) return;
    const cfg = this.cfg;
    let yaw = (this.rand() - 0.5) * arc;
    for (let tries = 0; tries < 4 && Math.abs(yaw - this.lastSpawnYaw) < SPREAD; tries++) yaw = (this.rand() - 0.5) * arc;
    this.lastSpawnYaw = yaw;
    const band = cfg.ELEVATION ?? ELEVATION;
    const pitch = band[0] + this.rand() * (band[1] - band[0]);
    const cp = Math.cos(pitch * RAD);
    r.x = Math.sin(yaw * RAD) * cp * cfg.SPAWN_DISTANCE;
    r.y = Math.sin(pitch * RAD) * cfg.SPAWN_DISTANCE;
    r.z = Math.cos(yaw * RAD) * cp * cfg.SPAWN_DISTANCE;
    // Bound for a point by the window, not for the eye itself: so a rock's bearing barely moves as
    // it comes, and it can be followed to the shield without leading it.
    const tx = (this.rand() - 0.5) * 0.8;
    const ty = (this.rand() - 0.5) * 0.6;
    const d = Math.hypot(tx - r.x, ty - r.y, r.z);
    r.vx = ((tx - r.x) / d) * speed;
    r.vy = ((ty - r.y) / d) * speed;
    r.vz = (-r.z / d) * speed;
    this.arm(r, size);
  }

  private arm(r: Rock, size: RockSize): void {
    r.alive = true;
    r.size = size;
    r.radius = this.cfg.RADIUS[size];
    r.hits = this.cfg.HITS[size];
    r.seed = this.rand();
    r.age = 0;
    this.alive++;
  }

  // ------------------------------------------------------------------ the laser

  /**
   * The rock the beam would meet, fired now. The beam is an instant ray along the aim: a rock under
   * the crosshair is hit, the nearest first; failing that, a rock whose edge is within ASSIST of
   * the crosshair has the beam snap to it. Null over empty sky.
   */
  private pick(): Rock | null {
    const cp = Math.cos(this.aimPitch * RAD);
    const dx = Math.sin(this.aimYaw * RAD) * cp;
    const dy = Math.sin(this.aimPitch * RAD);
    const dz = Math.cos(this.aimYaw * RAD) * cp;
    let direct: Rock | null = null;
    let directDist = Infinity;
    let snap: Rock | null = null;
    let snapBy = Infinity;
    for (let i = 0; i < this.rocks.length; i++) {
      const r = this.rocks[i];
      if (!r.alive) continue;
      const dist = Math.hypot(r.x, r.y, r.z);
      const off = Math.acos(clamp((r.x * dx + r.y * dy + r.z * dz) / dist, -1, 1)) / RAD;
      const beyondEdge = off - Math.asin(Math.min(1, r.radius / dist)) / RAD;
      if (beyondEdge <= 0) {
        if (dist < directDist) {
          directDist = dist;
          direct = r;
        }
      } else if (beyondEdge <= this.cfg.ASSIST && beyondEdge < snapBy) {
        snapBy = beyondEdge;
        snap = r;
      }
    }
    return direct ?? snap;
  }

  /** Whether a shot fired now would meet a rock: the crosshair says so before the player commits. */
  onTarget(): boolean {
    return this.pick() !== null;
  }

  private shoot(): void {
    const r = this.pick();
    if (!r) {
      const cp = Math.cos(this.aimPitch * RAD);
      this.emit('fired', false, Math.sin(this.aimYaw * RAD) * cp * MISS_RANGE, Math.sin(this.aimPitch * RAD) * MISS_RANGE, Math.cos(this.aimYaw * RAD) * cp * MISS_RANGE, 'medium');
      return;
    }
    // The beam ends on the face of the rock toward the turret.
    const face = 1 - r.radius / Math.hypot(r.x, r.y, r.z);
    this.emit('fired', true, r.x * face, r.y * face, r.z * face, r.size);
    r.hits--;
    if (r.hits > 0) return;
    r.alive = false;
    this.alive--;
    this.emit('broke', true, r.x, r.y, r.z, r.size);
    if (r.size === 'large') this.split(r);
  }

  /**
   * A large rock comes apart into two small ones, still inbound, parting sideways: each is bound
   * for its own side of the window, so they draw apart as they come.
   */
  private split(parent: Rock): void {
    this.emit('split', true, parent.x, parent.y, parent.z, 'large');
    // Sideways as the turret sees it: level, and square to the rock's bearing.
    const flat = Math.hypot(parent.x, parent.z) || 1;
    const sx = parent.z / flat;
    const sz = -parent.x / flat;
    const speed = Math.hypot(parent.vx, parent.vy, parent.vz);
    for (let side = -1; side <= 1; side += 2) {
      const r = this.freeSlot();
      if (!r) return;
      r.x = parent.x + sx * SPLIT_START * side;
      r.y = parent.y;
      r.z = parent.z + sz * SPLIT_START * side;
      const tx = sx * SPLIT_BOUND * side;
      const tz = sz * SPLIT_BOUND * side;
      const d = Math.hypot(tx - r.x, r.y, tz - r.z);
      r.vx = ((tx - r.x) / d) * speed;
      r.vy = (-r.y / d) * speed;
      r.vz = ((tz - r.z) / d) * speed;
      this.arm(r, 'small');
    }
  }

  private emit(type: EventType, hit: boolean, x: number, y: number, z: number, size: RockSize): void {
    if (this.eventCount >= this.events.length) return;
    const e = this.events[this.eventCount++];
    e.type = type;
    e.hit = hit;
    e.x = x;
    e.y = y;
    e.z = z;
    e.size = size;
  }
}
