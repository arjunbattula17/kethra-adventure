/**
 * The rules of Bypass, the hotwire box beside each door (DECISIONS D-44), with nothing drawn: which
 * wire is live, where the marker and the green band are, what a spark does to the lock bolt, and
 * when the box starts to help. BypassPanel.ts draws this and plays it; tools/test-bypass.mjs runs
 * it in Node against the shipped numbers.
 *
 * Two steps. Find the wire whose reading matches the lock's feed, then spark it while the marker
 * sweeping the current meter is inside the green band: each good spark draws the bolt back a notch,
 * each miss lets it slip one forward, and the last notch opens the lock. A spark takes a moment to
 * recharge: one made too soon after the last does nothing, and starts the wait again, so keys
 * mashed without a pause can land one spark at most and never open the lock.
 *
 * No imports: every number arrives in the config (content/tuning.ts, BYPASS), so the file loads
 * straight into Node.
 */
export interface BypassConfig {
  /** The wires' readings, top to bottom as they hang in the box. */
  volts: readonly number[];
  /** The reading of the wire that feeds the lock. */
  targetVolts: number;
  /** The green band's share of the bar, before anything widens it. */
  band: number;
  /** Seconds the marker takes to cross the bar once. */
  sweep: number;
  /** Whether the band goes somewhere new after each good spark (door B). */
  bandMoves: boolean;
  /** Good sparks that open the lock. */
  sparks: number;
  /** Seconds after any spark before one on the lock's wire counts again. */
  recharge: number;
  /**
   * A miss this near the green band, in seconds of the marker's travel, is a slip: the bolt goes
   * forward a notch. One made further off than that trips the bus.
   */
  nearMiss: number;
  /**
   * Seconds the bus takes to settle after the first trip, and the most it ever takes: each trip
   * since the last good spark doubles the wait.
   */
  trip: number;
  tripMax: number;
  /** Seconds without the live wire selected before the sticker pulses, and before the wire glints. */
  hintSticker: number;
  hintGlint: number;
  /** Misses in a row before the box eases off, and what easing off does to the band and the marker. */
  missStreak: number;
  easeBand: number;
  easeSpeed: number;
  /** The Engineering stat, and how much wider the band is from Engineering 2 (1 leaves it alone). */
  engineering: number;
  engineeringBand: number;
  /** A number in [0, 1) each call: where door B's band goes next. Seeded, so a run can be repeated. */
  random: () => number;
}

/**
 * What a spark did. `no-wire`: the probe is on nothing. `wrong-feed`: the wire is not the lock's,
 * and the bolt does not move. `recharging`: it came too soon after the last spark, and the bolt
 * does not move. `hit` and `miss` move the bolt a notch; `open` is the hit that opens the lock,
 * and every spark after it. `trip`: the marker was nowhere near the band, the bolt falls all the
 * way back and the bus needs time to settle. `settling`: it came while the bus was settling, and
 * the bolt does not move.
 */
export type SparkResult = 'no-wire' | 'wrong-feed' | 'recharging' | 'hit' | 'miss' | 'trip' | 'settling' | 'open';

/** The band starts in the middle of the bar. */
const BAND_START_CENTRE = 0.5;
/** A band that moves lands at least this far from where it was, so the move can be seen. */
const BAND_MIN_MOVE = 0.15;

export class BypassGame {
  private readonly cfg: BypassConfig;
  private engineeringLevel: number;
  private selectedWire: number | null = null;
  /** How far along its back-and-forth the marker is: whole numbers are the ends of the bar. */
  private phase = 0;
  private bandCentre = BAND_START_CENTRE;
  private drawn = 0;
  private missRun = 0;
  /** Trips since the last good spark. */
  private tripRun = 0;
  /** Seconds until the bus has settled after a trip. */
  private tripLeft = 0;
  private easedOff = false;
  private searching = 0;
  /** Seconds since the last spark of any kind. */
  private sinceSpark = Infinity;
  private open = false;

  constructor(cfg: BypassConfig) {
    this.cfg = cfg;
    this.engineeringLevel = cfg.engineering;
  }

  /** The wire that feeds the lock. */
  get liveWire(): number {
    return this.cfg.volts.indexOf(this.cfg.targetVolts);
  }

  get wireCount(): number {
    return this.cfg.volts.length;
  }

  /** The reading of wire `i`, without touching the probe to it. */
  voltsOf(i: number): number {
    return this.cfg.volts[i];
  }

  /** The wire the probe is on, or null before the first is touched. */
  get selected(): number | null {
    return this.selectedWire;
  }

  /** What the voltmeter reads: the selected wire's volts, or zero with the probe on nothing. */
  get reading(): number {
    return this.selectedWire === null ? 0 : this.cfg.volts[this.selectedWire];
  }

  /** Whether the probe is on the wire that feeds the lock. */
  get onLiveWire(): boolean {
    return this.selectedWire !== null && this.selectedWire === this.liveWire;
  }

  /** Notches the bolt has been drawn back, from 0 to the number that opens the lock. */
  get notches(): number {
    return this.drawn;
  }

  get notchesToOpen(): number {
    return this.cfg.sparks;
  }

  get solved(): boolean {
    return this.open;
  }

  /** Seconds until the bus has settled after a trip: no spark counts until then. Zero when it is steady. */
  get settling(): number {
    return this.tripLeft;
  }

  /** Whether the box has eased off after a run of misses (the panel never says so). */
  get eased(): boolean {
    return this.easedOff;
  }

  /** The Engineering stat can rise between two visits to the same box. */
  setEngineering(level: number): void {
    this.engineeringLevel = level;
    this.bandCentre = this.clampCentre(this.bandCentre);
  }

  /** The band's width as a share of the bar: its base, wider from Engineering 2, wider again eased off. */
  get bandWidth(): number {
    const stat = this.engineeringLevel >= 2 ? this.cfg.engineeringBand : 1;
    const ease = this.easedOff ? this.cfg.easeBand : 1;
    return Math.min(1, this.cfg.band * stat * ease);
  }

  /** The green band's two ends along the bar, each in 0..1. */
  get bandRange(): [number, number] {
    const half = this.bandWidth / 2;
    return [this.bandCentre - half, this.bandCentre + half];
  }

  /** Where the marker is along the bar, 0..1: out and back, at a steady speed. */
  get marker(): number {
    const p = this.phase % 2;
    return p <= 1 ? p : 2 - p;
  }

  /** Seconds the marker takes to cross the bar now (longer once the box has eased off). */
  get crossingSeconds(): number {
    return this.cfg.sweep / (this.easedOff ? this.cfg.easeSpeed : 1);
  }

  /** The sticker should draw the eye: the live wire has gone unfound for `hintSticker` seconds. */
  get stickerPulse(): boolean {
    return !this.open && !this.onLiveWire && this.searching >= this.cfg.hintSticker;
  }

  /** The wire whose copper end should glint, once it has gone unfound for `hintGlint` seconds; or null. */
  get glint(): number | null {
    return !this.open && !this.onLiveWire && this.searching >= this.cfg.hintGlint ? this.liveWire : null;
  }

  /** Touches the probe to wire `i` and returns its reading. Out of range, the probe stays where it was. */
  probe(i: number): number {
    if (!this.open && Number.isInteger(i) && i >= 0 && i < this.cfg.volts.length) this.selectedWire = i;
    return this.reading;
  }

  /**
   * Advances the marker and the hint clock by `dt` seconds. The hint clock only counts time spent
   * without the live wire selected: a player who has found it needs no pointing at it.
   */
  tick(dt: number): void {
    if (this.open || dt <= 0) return;
    this.phase = (this.phase + dt / this.crossingSeconds) % 2;
    this.sinceSpark += dt;
    this.tripLeft = Math.max(0, this.tripLeft - dt);
    if (!this.onLiveWire) this.searching += dt;
  }

  /** Sparks the selected wire against the lock's studs, with the marker where it is now. */
  spark(): SparkResult {
    if (this.open) return 'open';
    const charged = this.sinceSpark >= this.cfg.recharge;
    this.sinceSpark = 0;
    if (this.selectedWire === null) return 'no-wire';
    if (!this.onLiveWire) return 'wrong-feed';
    if (this.tripLeft > 0) return 'settling';
    if (!charged) return 'recharging';
    const [from, to] = this.bandRange;
    const at = this.marker;
    if (at >= from && at <= to) {
      this.missRun = 0;
      this.tripRun = 0;
      this.drawn += 1;
      if (this.drawn >= this.cfg.sparks) {
        this.open = true;
        return 'open';
      }
      if (this.cfg.bandMoves) this.moveBand();
      return 'hit';
    }
    const off = (at < from ? from - at : at - to) * this.crossingSeconds;
    return off <= this.cfg.nearMiss ? this.miss() : this.tripBus();
  }

  /** A miss whatever the marker says: the debug harness's "fail", through the same rule as a real one. */
  forceMiss(): SparkResult {
    return this.open ? 'open' : this.miss();
  }

  /** Opens the lock outright: the tests' way through (debug/hooks.ts). */
  forceOpen(): void {
    this.drawn = this.cfg.sparks;
    this.open = true;
  }

  private miss(): SparkResult {
    this.drawn = Math.max(0, this.drawn - 1);
    this.missRun += 1;
    if (this.missRun >= this.cfg.missStreak && !this.easedOff) {
      this.easedOff = true;
      // The wider band may no longer fit where the narrow one sat.
      this.bandCentre = this.clampCentre(this.bandCentre);
    }
    return 'miss';
  }

  /**
   * A spark with the marker nowhere near the band: someone who is watching the marker does not make
   * one, and someone who is not makes them most of the time. The bolt falls all the way back, and no
   * spark counts until the bus has settled. The run of misses that eases the box off starts again:
   * the box eases off for someone who is trying.
   */
  private tripBus(): SparkResult {
    this.drawn = 0;
    this.missRun = 0;
    this.tripRun += 1;
    this.tripLeft = Math.min(this.cfg.tripMax, this.cfg.trip * 2 ** (this.tripRun - 1));
    return 'trip';
  }

  /** Keeps the whole band on the bar. */
  private clampCentre(centre: number): number {
    const half = this.bandWidth / 2;
    return Math.min(1 - half, Math.max(half, centre));
  }

  /** Somewhere new for the band, wholly on the bar and visibly away from where it was. */
  private moveBand(): void {
    const width = this.bandWidth;
    let next = this.bandCentre;
    // A handful of draws is enough: most of the bar is far enough away from any one spot.
    for (let tries = 0; tries < 8; tries++) {
      next = width / 2 + this.cfg.random() * (1 - width);
      if (Math.abs(next - this.bandCentre) >= BAND_MIN_MOVE) break;
    }
    this.bandCentre = this.clampCentre(next);
  }
}

/** A small seeded random stream (mulberry32), so door B's band lands the same way for the same seed. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The config for one door from the tuning table's entries, so the panel and the test build the
 * same game from the same numbers. `tuning` is BYPASS (content/tuning.ts); typed structurally, to
 * keep this file free of imports.
 */
export function bypassConfig(
  tuning: {
    TARGET_VOLTS: number;
    SPARKS: number;
    RECHARGE: number;
    NEAR_MISS: number;
    TRIP: number;
    TRIP_MAX: number;
    HINT_STICKER: number;
    HINT_GLINT: number;
    MISS_STREAK: number;
    EASE_BAND: number;
    EASE_SPEED: number;
    ENGINEERING_BAND: number;
    A: DoorTuning;
    B: DoorTuning;
  },
  door: 'A' | 'B',
  engineering: number,
  random: () => number,
): BypassConfig {
  const d = tuning[door];
  return {
    volts: d.volts,
    targetVolts: tuning.TARGET_VOLTS,
    band: d.band,
    sweep: d.sweep,
    bandMoves: d.bandMoves,
    sparks: tuning.SPARKS,
    recharge: tuning.RECHARGE,
    nearMiss: tuning.NEAR_MISS,
    trip: tuning.TRIP,
    tripMax: tuning.TRIP_MAX,
    hintSticker: tuning.HINT_STICKER,
    hintGlint: tuning.HINT_GLINT,
    missStreak: tuning.MISS_STREAK,
    easeBand: tuning.EASE_BAND,
    easeSpeed: tuning.EASE_SPEED,
    engineering,
    engineeringBand: tuning.ENGINEERING_BAND,
    random,
  };
}

interface DoorTuning {
  volts: readonly number[];
  band: number;
  sweep: number;
  bandMoves: boolean;
}
