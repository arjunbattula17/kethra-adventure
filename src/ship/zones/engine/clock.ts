/**
 * An engine's clock (DECISIONS D-58): where each of its four pistons is, how bright its core is and
 * when its valves open, all worked out from one number, how many cycles it has run. The drive's
 * parts, its steam, its light, the shake in the view and its sound (audio/engineSound.ts) read it.
 *
 * Plain arithmetic with no imports, so tools/test-engine.mjs loads it straight into Node.
 */
export const PISTONS = 4;

/** Where in its own stroke a piston reaches the top, starts down, and lands: shares of a cycle. */
export const TOP = 0.58;
const DROP = 0.68;
export const LAND = 0.78;

const fract = (x: number): number => x - Math.floor(x);
const smooth = (k: number): number => k * k * (3 - 2 * k);

/** A piston's height through its cycle: a slow climb, a hang at the top, a slam, a small bounce, a rest. */
export function stroke(p: number): number {
  if (p < TOP) return smooth(p / TOP);
  if (p < DROP) return 1;
  if (p < LAND) return 1 - ((p - DROP) / (LAND - DROP)) ** 2.4;
  const after = (p - LAND) / (1 - LAND);
  return after < 0.45 ? 0.07 * Math.sin((after / 0.45) * Math.PI) : 0;
}

/** What each piston's landing adds to the core's light: the wave builds, and the last one carries it. */
const FLARE = [0.16, 0.2, 0.26, 1];

export interface ClockEvents {
  /** Piston `k` has reached the top of its stroke. */
  top?(k: number): void;
  /** Piston `k` has landed: its valve vents. */
  land?(k: number): void;
  /** The pressure stack opens. */
  release?(): void;
}

/** What the clock takes from content/tuning.ts (ENGINE). */
export interface ClockSpec {
  readonly CYCLE: number;
  readonly IDLE_CYCLE: number;
  readonly SPIN_UP: number;
  readonly STROKE: number;
  readonly IDLE_STROKE: number;
  readonly RELEASE_EVERY: number;
}

export class DriveClock {
  private readonly spec: ClockSpec;
  /** Cycles run so far. */
  time: number;
  /** 0 idling (the ship's power out) to 1 full. */
  power = 0;
  private target = 0;
  private releasedAt = -Infinity;
  /** Seconds since the engine room was built, for what does not depend on the cycle. */
  seconds = 0;

  constructor(spec: ClockSpec, offset: number) {
    this.spec = spec;
    this.time = 4 + offset;
  }

  setPower(on: boolean, atOnce = false): void {
    this.target = on ? 1 : 0;
    if (atOnce) this.power = this.target;
  }

  /** Seconds a cycle takes now. */
  get cycle(): number {
    const { CYCLE, IDLE_CYCLE } = this.spec;
    return IDLE_CYCLE + (CYCLE - IDLE_CYCLE) * smooth(this.power);
  }

  update(dt: number, events: ClockEvents = {}): void {
    this.seconds += dt;
    const step = dt / this.spec.SPIN_UP;
    this.power = this.target > this.power ? Math.min(this.target, this.power + step) : Math.max(this.target, this.power - step);
    const from = this.time;
    this.time += dt / this.cycle;
    for (let k = 0; k < PISTONS; k++) {
      const at = k / PISTONS;
      if (Math.floor(this.time - at - TOP) > Math.floor(from - at - TOP)) events.top?.(k);
      if (Math.floor(this.time - at - LAND) <= Math.floor(from - at - LAND)) continue;
      events.land?.(k);
      // The stack only lifts with the drive at speed: idling, there is no pressure to spill.
      if (k === PISTONS - 1 && this.power > 0.6 && Math.floor(this.time - at - LAND) % this.spec.RELEASE_EVERY === 0) {
        this.releasedAt = this.seconds;
        events.release?.();
      }
    }
  }

  /** How high piston `k` stands, in metres above its lowest. */
  height(k: number): number {
    const { STROKE, IDLE_STROKE } = this.spec;
    const share = IDLE_STROKE + (1 - IDLE_STROKE) * smooth(this.power);
    return STROKE * share * stroke(fract(this.time - k / PISTONS));
  }

  /** How far the pressure has built toward the next heavy landing, 0 just after one to 1 as it comes. */
  get pressure(): number {
    return fract(this.time - (PISTONS - 1) / PISTONS - LAND);
  }

  /** The core's flare: a jump as each piston lands, most at the last, ebbing away. About 0 to 1.2. */
  flare(): number {
    let sum = 0;
    for (let k = 0; k < PISTONS; k++) {
      const since = fract(this.time - k / PISTONS - LAND) * this.cycle;
      // A short rise, so no landing is a step in the light.
      const rise = Math.min(1, since / 0.06);
      const ebb = 0.16 + 0.5 * (1 - this.power);
      sum += FLARE[k] * (0.35 + 0.65 * this.power) * rise * Math.exp(-since / (k === PISTONS - 1 ? ebb * 2 : ebb));
    }
    return sum;
  }

  /** The knock of the last landing as it dies away, 1 to 0. */
  knock(): number {
    let most = 0;
    for (let k = 0; k < PISTONS; k++) most = Math.max(most, (k === PISTONS - 1 ? 1 : 0.55) * Math.exp((-fract(this.time - k / PISTONS - LAND) * this.cycle) / 0.13));
    return most * this.power;
  }

  /** The stack's roar as it dies away: 1 as it opens, gone in about two seconds. */
  roar(): number {
    const since = this.seconds - this.releasedAt;
    return since < 0 || since > 3 ? 0 : Math.min(1, since / 0.12) * Math.exp(-since / 0.7);
  }
}
