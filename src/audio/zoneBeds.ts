import { AudioSystem } from './AudioSystem';
import { AMBIENCE } from '../content/tuning';
import { ZONES } from '../ship/interior/shipLayout';
import type { ZoneId } from '../ship/interior/shipLayout';

/**
 * The background sound of each part of the ship, one bed (a continuous layer of sound) per kind of
 * place, cross-faded as the player walks: the Commons an airy hum, the halls ventilation, Electrical
 * a mains buzz, the engine rooms a wash of air under their drives (engineSound.ts), the Drive Core a slow pulse, the Cargo Hold creaks,
 * the Bridge soft beeps. The rooms nobody has to visit each have their own: a slow two-note alert in the
 * Med Bay, water in Life Support, static in Comms. The Watch Room has none: the ship's own hum (ShipInteriorScene) is its sound,
 * and it runs under every bed. The Flight Bay shares the halls' bed.
 *
 * Synthesized like the rest of the game's sound (no files), on the music bus, so the music slider and
 * the sound button apply. Only one bed runs at a time (two during a cross-fade). With the power out
 * every bed is darker and quieter, and whatever implies power (moving air, the buzz, the beeps) is
 * silent; when the lights come back the beds come up with them.
 */
export type BedKind = 'commons' | 'hall' | 'electrical' | 'engine' | 'core' | 'cargo' | 'bridge' | 'medbay' | 'watch' | 'lounge' | 'cabins' | 'chart' | 'water' | 'static' | 'field';

const ROOM_BEDS: Partial<Record<ZoneId, BedKind>> = {
  commons: 'commons',
  electrical: 'electrical',
  cargo: 'cargo',
  portEngine: 'engine',
  stbdEngine: 'engine',
  driveCore: 'core',
  bridge: 'bridge',
  turret: 'hall',
  medBay: 'medbay',
  security: 'watch',
  staffRoom: 'lounge',
  crewQuarters: 'cabins',
  survey: 'chart',
  lifeSupport: 'water',
  comms: 'static',
  deflectors: 'field',
};

/** The bed heard in `zone`, or null for the Watch Room. */
export function bedFor(zone: ZoneId): BedKind | null {
  return ROOM_BEDS[zone] ?? (ZONES[zone].kind === 'hall' ? 'hall' : null);
}

/**
 * Six seconds of white noise, looped. Longer than the effects' one second (shipSounds.ts): a low
 * rumble filtered out of a one-second loop repeats audibly.
 */
const NOISE_SECONDS = 6;
let noiseBuffer: AudioBuffer | null = null;

interface Bed {
  kind: BedKind;
  /** Every voice passes through here: the darkening with the power out. */
  tone: BiquadFilterNode;
  /** The voices that need power: silent in the blackout. */
  live: GainNode;
  /** The bed's level, lower in the blackout. */
  level: GainNode;
  /** The cross-fade. */
  out: GainNode;
  sources: AudioScheduledSourceNode[];
  /** Seconds to the bed's next one-off sound (a creak, a beep); null for a bed with none. */
  next: number | null;
}

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/** The parts a bed is made from, each started at once and stopped with the bed. */
class Voices {
  private readonly ctx: AudioContext;
  private readonly bed: Bed;

  constructor(ctx: AudioContext, bed: Bed) {
    this.ctx = ctx;
    this.bed = bed;
  }

  /** Filtered noise at `vol`. Returns its gain, for an LFO (a slow oscillator that moves a level) to move. */
  noise(type: BiquadFilterType, freq: number, q: number, vol: number, to: AudioNode = this.bed.tone): GainNode {
    const { ctx } = this;
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(to);
    source.start(0, Math.random() * (NOISE_SECONDS - 1));
    this.bed.sources.push(source);
    return gain;
  }

  /** A steady tone at `vol`, through a filter when `filter` is given. Returns its gain. */
  hum(type: OscillatorType, freq: number, vol: number, to: AudioNode = this.bed.tone, filter?: { type: BiquadFilterType; freq: number; q: number }): GainNode {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = filter.type;
      f.frequency.value = filter.freq;
      f.Q.value = filter.q;
      osc.connect(f);
      f.connect(gain);
    } else osc.connect(gain);
    gain.connect(to);
    osc.start();
    this.bed.sources.push(osc);
    return gain;
  }

  /** Moves `gain` up and down by `share` of its level, `rate` times a second. */
  sway(gain: GainNode, rate: number, share: number): void {
    const { ctx } = this;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const depth = ctx.createGain();
    depth.gain.value = gain.gain.value * share;
    lfo.connect(depth);
    depth.connect(gain.gain);
    lfo.start();
    this.bed.sources.push(lfo);
  }

  /** A gain stage for several voices to share. */
  group(vol: number, to: AudioNode = this.bed.tone): GainNode {
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    gain.connect(to);
    return gain;
  }
}

/** Each bed's continuous voices. Levels are low: a bed sits under the music and ORION's voice. */
const RECIPES: Record<BedKind, (v: Voices, bed: Bed) => void> = {
  // A tall room's air, with a sheen on top that the blackout takes away, over a soft two-note hum.
  commons: (v) => {
    v.noise('bandpass', 700, 0.4, 0.02);
    v.noise('bandpass', 2400, 0.5, 0.006);
    v.sway(v.hum('sine', 98, 0.01), 0.07, 0.3);
    v.sway(v.hum('sine', 146.83, 0.006), 0.05, 0.3);
  },
  // Ventilation: the ducts' rumble always, the moving air only with the air plant running.
  hall: (v, bed) => {
    v.noise('lowpass', 180, 0.7, 0.03);
    v.sway(v.noise('bandpass', 460, 0.7, 0.018, bed.live), 0.11, 0.25);
  },
  // Mains buzz off the breaker cabinets, with a flutter; dead air without power.
  electrical: (v, bed) => {
    v.noise('lowpass', 320, 0.7, 0.016);
    const buzz = v.group(1, bed.live);
    v.hum('sawtooth', 100, 0.01, buzz, { type: 'bandpass', freq: 300, q: 1.2 });
    v.hum('square', 50, 0.008, buzz, { type: 'lowpass', freq: 180, q: 0.7 });
    v.hum('sawtooth', 200.6, 0.003, buzz, { type: 'bandpass', freq: 1200, q: 3 });
    v.sway(buzz, 8.3, 0.12);
  },
  // The room's air, and the plant round the drive. The drive itself is heard from where it stands (engineSound.ts).
  engine: (v, bed) => {
    v.sway(v.noise('lowpass', 240, 0.7, 0.03), 0.23, 0.2);
    v.noise('bandpass', 900, 0.6, 0.008, bed.live);
    v.sway(v.noise('bandpass', 2600, 0.8, 0.004, bed.live), 0.31, 0.5);
  },
  // One slow swell and fall, about every three seconds, with a faint shimmer riding it when powered.
  core: (v, bed) => {
    v.noise('lowpass', 200, 0.7, 0.012);
    const pulse = v.group(0.55);
    v.hum('sine', 55, 0.03, pulse);
    v.hum('triangle', 110, 0.012, pulse);
    v.sway(pulse, 0.33, 0.8);
    const shimmer = v.group(0.55, bed.live);
    v.hum('sine', 329.63, 0.004, shimmer);
    v.hum('sine', 440, 0.003, shimmer);
    v.sway(shimmer, 0.33, 0.8);
  },
  // A big hollow room; its creaks are one-off sounds (creak, below).
  cargo: (v) => {
    v.noise('lowpass', 260, 0.7, 0.022);
    v.hum('sine', 73.42, 0.008);
  },
  // Quiet instruments: a little air and a low fifth; its beeps are one-off sounds (beep, below).
  bridge: (v) => {
    v.noise('bandpass', 1100, 0.5, 0.008);
    v.hum('sine', 110, 0.012);
    v.hum('sine', 164.81, 0.006);
  },
  // Clean still air, and the capsules' plant a long way down in it; its alert is a one-off sound (alert, below).
  medbay: (v, bed) => {
    v.noise('bandpass', 900, 0.4, 0.006);
    v.sway(v.hum('sine', 82.41, 0.012), 0.125, 0.45);
    v.hum('sine', 123.47, 0.005, bed.live);
  },
  // Eight screens and a rack of tape: a thin high whine under a mains hum.
  watch: (v, bed) => {
    v.noise('lowpass', 260, 0.7, 0.012);
    v.hum('square', 60, 0.006, bed.live, { type: 'lowpass', freq: 160, q: 0.7 });
    v.hum('sine', 3135, 0.0012, bed.live);
  },
  // The softest of them: a low warm chord that hardly moves.
  lounge: (v) => {
    v.noise('lowpass', 220, 0.7, 0.012);
    v.sway(v.hum('sine', 110, 0.009), 0.06, 0.35);
    v.sway(v.hum('sine', 164.81, 0.005), 0.045, 0.4);
    v.sway(v.hum('triangle', 220, 0.0022), 0.08, 0.6);
  },
  // Behind a curtain: the ducts, and not much else.
  cabins: (v) => {
    v.sway(v.noise('lowpass', 170, 0.7, 0.024), 0.09, 0.3);
    v.hum('sine', 65.41, 0.007);
  },
  // The chart's own note: two glassy tones that drift against each other.
  chart: (v, bed) => {
    v.noise('bandpass', 1300, 0.5, 0.005);
    const glass = v.group(1, bed.live);
    v.hum('sine', 293.66, 0.0045, glass);
    v.hum('sine', 294.4, 0.0045, glass);
    v.hum('sine', 440, 0.002, glass);
    v.sway(glass, 0.07, 0.4);
  },
  // Fans and moving water; its bubbles are one-off sounds (bubble, below).
  water: (v, bed) => {
    v.noise('lowpass', 210, 0.7, 0.03);
    v.sway(v.noise('bandpass', 380, 1.1, 0.02, bed.live), 0.4, 0.45);
    v.sway(v.noise('bandpass', 820, 1.6, 0.007, bed.live), 0.9, 0.5);
    v.hum('sine', 98, 0.008, bed.live);
  },
  // A receiver left open on an empty band.
  static: (v, bed) => {
    v.noise('lowpass', 240, 0.7, 0.012);
    v.sway(v.noise('bandpass', 2600, 0.8, 0.006, bed.live), 0.17, 0.7);
    v.hum('sawtooth', 100, 0.0035, bed.live, { type: 'bandpass', freq: 300, q: 1.4 });
  },
  // The ring: a low drone turning over, with an edge on it.
  field: (v, bed) => {
    v.noise('lowpass', 200, 0.7, 0.014);
    const drone = v.group(1, bed.live);
    v.hum('sawtooth', 55, 0.02, drone, { type: 'lowpass', freq: 170, q: 0.9 });
    v.hum('sine', 110, 0.012, drone);
    v.hum('sine', 165.4, 0.006, drone);
    v.sway(drone, 0.27, 0.35);
    v.sway(v.noise('highpass', 5200, 0.6, 0.0022, bed.live), 0.55, 0.7);
  },
};

/** The beds with one-off sounds: the seconds between them. */
const EVERY: Partial<Record<BedKind, [number, number]>> = { cargo: [4, 10], bridge: [2.5, 6], medbay: [4.4, 4.4], water: [0.12, 0.7], static: [7, 13], watch: [3, 8] };

/** The hull settling in the hold: a slow groan sliding down, sometimes with a knock under it. */
function creak(ctx: AudioContext, bed: Bed): void {
  const t0 = ctx.currentTime + 0.05;
  const seconds = between(0.5, 1.1);
  const from = between(90, 150);
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(from, t0);
  osc.frequency.exponentialRampToValueAtTime(from * 0.82, t0 + seconds);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = from * 3;
  band.Q.value = 6;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(0.02, t0 + seconds * 0.3);
  gain.gain.linearRampToValueAtTime(0, t0 + seconds);
  osc.connect(band);
  band.connect(gain);
  gain.connect(bed.tone);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
  if (Math.random() < 0.4) blip(ctx, bed.tone, 62, t0 + seconds * 0.5, 0.22, 0.03);
}

/** An instrument on the Bridge: one soft high note, sometimes answered by a second. */
function beep(ctx: AudioContext, bed: Bed): void {
  const t0 = ctx.currentTime + 0.05;
  const freq = [880, 1046.5, 1318.51][Math.floor(Math.random() * 3)];
  blip(ctx, bed.live, freq, t0, 0.08, 0.012);
  if (Math.random() < 0.4) blip(ctx, bed.live, freq, t0 + 0.17, 0.08, 0.012);
}

/** The capsules' alert: two slow soft notes, one under the other, and then a good while of nothing. It asks; it does not shout. */
function alert(ctx: AudioContext, bed: Bed): void {
  const t0 = ctx.currentTime + 0.05;
  blip(ctx, bed.live, 587.33, t0, 0.75, 0.011);
  blip(ctx, bed.live, 440, t0 + 0.7, 1.1, 0.012);
}

/** A bubble coming up past the glass: a small note that rises as it goes. */
function bubble(ctx: AudioContext, bed: Bed): void {
  const t0 = ctx.currentTime + 0.02;
  const from = between(260, 620);
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(from, t0);
  osc.frequency.exponentialRampToValueAtTime(from * between(1.5, 2.2), t0 + 0.07);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(between(0.003, 0.011), t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0004, t0 + 0.1);
  osc.connect(gain);
  gain.connect(bed.live);
  osc.start(t0);
  osc.stop(t0 + 0.14);
}

/** What the open receiver keeps catching: four steps of Day 22's signal, so far off as hardly to be there. */
function murmur(ctx: AudioContext, bed: Bed): void {
  const t0 = ctx.currentTime + 0.05;
  for (const [i, on] of [1, 1, 0, 1].entries()) blip(ctx, bed.live, on ? 659.25 : 440, t0 + i * 0.13, 0.1, on ? 0.0045 : 0.002);
}

/** A monitor moving on to its next camera. */
function click(ctx: AudioContext, bed: Bed): void {
  blip(ctx, bed.live, 1480, ctx.currentTime + 0.02, 0.018, 0.006);
}

function blip(ctx: AudioContext, to: AudioNode, freq: number, t0: number, seconds: number, vol: number): void {
  const osc = ctx.createOscillator();
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0005, t0 + seconds);
  osc.connect(gain);
  gain.connect(to);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

const ONE_OFF: Partial<Record<BedKind, (ctx: AudioContext, bed: Bed) => void>> = { cargo: creak, bridge: beep, medbay: alert, water: bubble, static: murmur, watch: click };

export class ZoneBeds {
  private bed: Bed | null = null;
  /** The bed the player's zone asks for, and how long it has. */
  private wanted: BedKind | null = null;
  private dwell = 0;
  private powered = false;
  private started = false;
  private disposed = false;

  /**
   * Once a frame: `zone` is where the player stands, `powered` whether the lights are back. Nothing is
   * made until sound is allowed (the first click or key, AudioSystem.running).
   */
  update(zone: ZoneId, powered: boolean, dt: number): void {
    if (this.disposed) return;
    const wanted = bedFor(zone);
    if (wanted === this.wanted) this.dwell += dt;
    else {
      this.wanted = wanted;
      this.dwell = 0;
    }
    const out = AudioSystem.running() ? AudioSystem.musicOutput() : null;
    if (!out) return;
    const { ctx } = out;
    if (powered !== this.powered) {
      this.powered = powered;
      if (this.bed) this.light(ctx, this.bed, AMBIENCE.POWER_RISE);
    }
    // The first bed starts at once (a game resumed in a room); after that a zone has to hold.
    if (wanted !== (this.bed?.kind ?? null) && (!this.started || this.dwell >= AMBIENCE.DWELL)) {
      this.started = true;
      if (this.bed) this.fadeOut(ctx, this.bed, AMBIENCE.CROSSFADE);
      this.bed = wanted ? this.build(ctx, out.bus, wanted) : null;
    }
    const bed = this.bed;
    if (!bed || bed.next === null) return;
    bed.next -= dt;
    if (bed.next > 0) return;
    bed.next = between(...EVERY[bed.kind]!);
    // Instruments and running water are silent with the power out; the hold creaks either way.
    if (bed.kind === 'cargo' || this.powered) ONE_OFF[bed.kind]!(ctx, bed);
  }

  /** Nobody is aboard to hear it: whatever is sounding goes, and is begun again by the next update. */
  rest(): void {
    const ctx = AudioSystem.musicOutput()?.ctx;
    if (ctx && this.bed) this.fadeOut(ctx, this.bed, 0.4);
    this.bed = null;
    this.started = false;
  }

  /** What is sounding, as the audio graph has it: for the tools in tools/. */
  probe(): { kind: BedKind | null; level: number; cutoff: number; live: number; fade: number } {
    const b = this.bed;
    return b ? { kind: b.kind, level: b.level.gain.value, cutoff: b.tone.frequency.value, live: b.live.gain.value, fade: b.out.gain.value } : { kind: null, level: 0, cutoff: 0, live: 0, fade: 0 };
  }

  private build(ctx: AudioContext, bus: GainNode, kind: BedKind): Bed {
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = 0.5;
    const live = ctx.createGain();
    const level = ctx.createGain();
    const out = ctx.createGain();
    live.connect(tone);
    tone.connect(level);
    level.connect(out);
    out.connect(bus);
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(1, ctx.currentTime + AMBIENCE.CROSSFADE);
    const every = EVERY[kind];
    const bed: Bed = { kind, tone, live, level, out, sources: [], next: every ? between(...every) * 0.5 : null };
    this.light(ctx, bed, 0);
    RECIPES[kind](new Voices(ctx, bed), bed);
    return bed;
  }

  /** Sets a bed for the power as it stands: at once (`seconds` 0) or easing there. */
  private light(ctx: AudioContext, bed: Bed, seconds: number): void {
    const on = this.powered;
    const set = (param: AudioParam, value: number) => {
      if (seconds > 0) param.setTargetAtTime(value, ctx.currentTime, seconds);
      else param.setValueAtTime(value, ctx.currentTime);
    };
    set(bed.level.gain, on ? 1 : AMBIENCE.DARK_LEVEL);
    set(bed.tone.frequency, on ? AMBIENCE.LIT_CUTOFF : AMBIENCE.DARK_CUTOFF);
    set(bed.live.gain, on ? 1 : 0);
  }

  private fadeOut(ctx: AudioContext, bed: Bed, seconds: number): void {
    const now = ctx.currentTime;
    bed.out.gain.cancelScheduledValues(now);
    bed.out.gain.setValueAtTime(bed.out.gain.value, now);
    bed.out.gain.linearRampToValueAtTime(0, now + seconds);
    for (const source of bed.sources) source.stop(now + seconds + 0.1);
    // Off the bus once it is silent, so a stopped bed leaves nothing in the graph.
    window.setTimeout(() => bed.out.disconnect(), (seconds + 0.3) * 1000);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const out = AudioSystem.musicOutput();
    if (this.bed && out) this.fadeOut(out.ctx, this.bed, 1);
    this.bed = null;
  }
}
