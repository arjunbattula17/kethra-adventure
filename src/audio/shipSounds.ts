import { AudioSystem } from './AudioSystem';
import { SIGNAL } from '../content/tuning';

/**
 * The sounds of the game aboard the Wren (DECISIONS D-44, D-64): the fault lamp, the puzzles, the signal,
 * the lights coming back, the doors, the pods, the repairs in the run. Synthesized like everything else here (no files), on the effects
 * bus, so the volume sliders and the autoplay rule already apply: nothing sounds before the first
 * click on the title, because the context does not run until then.
 *
 * Tones stay in A minor pentatonic with the rest of the game; the electrical and mechanical sounds
 * are short bursts of filtered noise.
 */

/**
 * White noise, looped, made once for each length and shared: a second of it for the bursts, and LASTING
 * seconds for what goes on (a low rumble filtered out of a one-second loop repeats audibly, zoneBeds.ts).
 */
const noiseBuffers = new Map<number, AudioBuffer>();
const LASTING = 6;
function noiseSource(ctx: AudioContext, seconds = 1): AudioBufferSourceNode {
  let buffer = noiseBuffers.get(seconds);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(seconds, buffer);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  // A different stretch of the buffer each time, so repeated bursts don't sound stamped out.
  source.loopStart = 0;
  source.loopEnd = seconds;
  return source;
}

interface BurstOpts {
  /** Seconds from now. */
  at?: number;
  type?: BiquadFilterType;
  /** Filter frequency, and where it slides to by the end of the burst. */
  freq: number;
  to?: number;
  q?: number;
  vol: number;
  attack?: number;
}

/** A burst of filtered noise with a fast attack and an exponential tail. */
function burst(seconds: number, opts: BurstOpts): void {
  const out = AudioSystem.eventOutput();
  if (!out) return;
  const { ctx, bus } = out;
  const t0 = ctx.currentTime + (opts.at ?? 0);
  const source = noiseSource(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = opts.type ?? 'bandpass';
  filter.frequency.setValueAtTime(opts.freq, t0);
  if (opts.to) filter.frequency.exponentialRampToValueAtTime(opts.to, t0 + seconds);
  filter.Q.value = opts.q ?? 1;
  const gain = ctx.createGain();
  const attack = opts.attack ?? 0.004;
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(opts.vol, t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0006, t0 + attack + seconds);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(bus);
  source.start(t0, Math.random() * 0.9);
  source.stop(t0 + attack + seconds + 0.05);
}

/** A tone that slides from one pitch to another. */
function sweep(from: number, to: number, seconds: number, type: OscillatorType, vol: number, at = 0): void {
  const out = AudioSystem.eventOutput();
  if (!out) return;
  const { ctx, bus } = out;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  osc.frequency.exponentialRampToValueAtTime(to, t0 + seconds);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.05, seconds * 0.3));
  gain.gain.exponentialRampToValueAtTime(0.0006, t0 + seconds);
  osc.connect(gain);
  gain.connect(bus);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

/**
 * A breath: noise through a soft band that slides from `freq` to `to`, swelling in and dying away
 * over `seconds` (no click at either end), `at` seconds from now; `side` puts it to the left (-1) or the
 * right (1).
 */
function breath(at: number, seconds: number, freq: number, to: number, vol: number, q = 0.8, side = 0): void {
  const out = AudioSystem.eventOutput();
  if (!out) return;
  const { ctx, bus } = out;
  const t0 = ctx.currentTime + at;
  const source = noiseSource(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, t0);
  filter.frequency.linearRampToValueAtTime(to, t0 + seconds);
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + seconds * 0.35);
  gain.gain.linearRampToValueAtTime(vol * 0.75, t0 + seconds * 0.7);
  gain.gain.linearRampToValueAtTime(0, t0 + seconds);
  source.connect(filter);
  filter.connect(gain);
  if (side !== 0) {
    const pan = ctx.createStereoPanner();
    pan.pan.value = side;
    gain.connect(pan);
    pan.connect(bus);
  } else gain.connect(bus);
  source.start(t0, Math.random() * 0.9);
  source.stop(t0 + seconds + 0.05);
}

/** A tone starting `at` seconds from now. */
function note(freq: number, at: number, seconds: number, type: OscillatorType, vol: number): void {
  sweep(freq, freq, seconds, type, vol, at);
}

/** The signal, filling a room (ShipSounds.startSignal). */
export interface SignalTone {
  /** How much of it there is, 0 to 1. */
  set(level: number): void;
  /** Gone, over `seconds`. */
  stop(seconds: number): void;
}

/** The lockdown (ShipSounds.startLockdown). */
export interface LockdownSound {
  /** How loud the klaxon is, and the shutters' motors under it: both 0 to 1. */
  set(klaxon: number, motors: number): void;
  stop(seconds: number): void;
}

/** The suit's thrusters, or the Wren's (ShipSounds.startThrusters). */
export interface Thrusters {
  /** `power`: how far the drive is open; `slide`: how hard the ship is being pushed sideways. Both 0 to 1. */
  set(power: number, slide: number): void;
  stop(): void;
}

/** The five notes a connected wire plays, lowest first: A minor pentatonic from A4. */
const WIRE_NOTES = [440, 523.25, 587.33, 659.25, 783.99];

export const ShipSounds = {
  // ---- waking on the deck
  /** Coming to: one slow, heavy breath, in and out (about 3 s). */
  heavyBreath(): void {
    breath(0, 1.2, 620, 1050, 0.05);
    breath(1.35, 1.7, 820, 420, 0.06, 0.7);
  },
  /** The push up off the floor: a short sharp breath in, held, and let out under the strain. */
  effortBreath(): void {
    breath(0, 0.32, 900, 1500, 0.05, 1);
    breath(0.55, 0.95, 640, 320, 0.075, 1.1);
    note(118, 0.6, 0.5, 'triangle', 0.012);
  },

  // ---- the cabin
  /** The console's fault lamp coming on: a soft tick in time with the blink. */
  lampTick(): void {
    note(880, 0, 0.05, 'triangle', 0.012);
  },
  /** The weight going into a seat. */
  seat(): void {
    note(70, 0, 0.22, 'sine', 0.05);
  },
  /** A stutter of the lights as they come back: an electrical crackle, louder with `strength` (0..1). */
  crackle(strength: number): void {
    burst(0.09, { freq: 2600, q: 0.7, vol: 0.03 + 0.05 * strength, type: 'highpass' });
    burst(0.05, { at: 0.03, freq: 5200, q: 2, vol: 0.02 + 0.03 * strength });
    note(55, 0, 0.12, 'sawtooth', 0.012 + 0.015 * strength);
  },
  /** Power coming up along the deck: a rising sweep, `seconds` long. */
  powerUp(seconds: number): void {
    sweep(55, 220, seconds, 'triangle', 0.05);
    sweep(110, 440, seconds, 'sine', 0.03, 0.08);
    burst(seconds, { freq: 300, to: 2400, q: 0.6, vol: 0.012, attack: seconds * 0.4 });
  },
  /** The ventilation that starts with the lights. Returns the call that stops it. */
  startVent(): () => void {
    const out = AudioSystem.effectsOutput();
    if (!out) return () => {};
    const { ctx, bus } = out;
    const source = noiseSource(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.5;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.012, ctx.currentTime + 2.5);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    source.start();
    return () => {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
      source.stop(ctx.currentTime + 0.5);
    };
  },

  // ---- doors
  /** A locked door, tried: a heavy clunk. `soft` for the second and later tries. */
  doorClunk(soft = false): void {
    note(62, 0, 0.18, 'sine', soft ? 0.05 : 0.09);
    burst(0.07, { freq: 240, q: 1.2, vol: soft ? 0.03 : 0.06, type: 'lowpass' });
  },
  /** The lock's relay closing once a bypass holds. */
  relay(): void {
    burst(0.03, { freq: 1800, q: 3, vol: 0.07 });
    note(196, 0.01, 0.09, 'square', 0.02);
  },
  /** A door sliding open: a pneumatic hiss over `seconds`, with the leaf's low rumble. */
  doorHiss(seconds: number): void {
    burst(seconds, { freq: 5200, to: 1400, q: 0.4, vol: 0.04, attack: 0.05, type: 'highpass' });
    sweep(48, 72, seconds, 'triangle', 0.035);
    note(98, seconds - 0.05, 0.14, 'sine', 0.05);
  },

  /** One of the doors that open by themselves, parting or meeting: a soft breath of air, and a bump as they meet. */
  doorSlide(opening: boolean): void {
    burst(0.4, { freq: opening ? 1500 : 2600, to: opening ? 3000 : 1000, q: 0.5, vol: 0.02, attack: 0.04 });
    sweep(opening ? 60 : 88, opening ? 92 : 58, 0.38, 'triangle', 0.018);
    if (!opening) note(74, 0.44, 0.12, 'sine', 0.035);
  },

  /** The headset in Comms: Day 22's signal, faint and a long way off, under static, for `seconds`. The music steps back for it. */
  signal(seconds: number): void {
    AudioSystem.duck(0.12, seconds + 0.6);
    // The click of the headset's jack, then the band's own hiss.
    burst(0.03, { freq: 1500, q: 2, vol: 0.05 });
    burst(seconds, { at: 0.15, freq: 2300, q: 0.7, vol: 0.013, attack: 0.3 });
    burst(seconds, { at: 0.15, freq: 620, q: 3, vol: 0.02, attack: 0.5 });
    const n = Math.floor(seconds / SIGNAL.SECONDS);
    for (let i = 0; i < n; i++) {
      const at = 0.35 + i * SIGNAL.SECONDS;
      const on = SIGNAL.STEPS[i % SIGNAL.STEPS.length] === '1';
      // Swelling and fading, as something does that has come this far.
      const far = 0.55 + 0.45 * Math.sin(i * 0.37);
      note(on ? 659.25 : 440, at, SIGNAL.SECONDS * (on ? 0.9 : 0.45), 'sine', (on ? 0.03 : 0.013) * far);
      if (on) note(1318.51, at, SIGNAL.SECONDS * 0.7, 'sine', 0.006 * far);
    }
  },
  /** The Deflectors' banks taking a charge: a hum climbing over `seconds`, and a relay as they are full. */
  charge(seconds: number): void {
    burst(0.05, { freq: 1200, q: 2, vol: 0.06 });
    sweep(55, 220, seconds, 'sawtooth', 0.012);
    sweep(110, 440, seconds, 'triangle', 0.035);
    sweep(165, 661, seconds, 'sine', 0.016);
    burst(0.04, { at: seconds - 0.02, freq: 1900, q: 3, vol: 0.08 });
    note(440, seconds, 0.7, 'sine', 0.03);
  },
  /** Life Support's fans run up, hold, and let down again: `seconds` at full. */
  fans(seconds: number): void {
    const out = AudioSystem.effectsOutput();
    if (!out) return;
    const { ctx, bus } = out;
    const t0 = ctx.currentTime;
    burst(0.05, { freq: 900, q: 2, vol: 0.06 });
    const air = noiseSource(ctx);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.6;
    band.frequency.setValueAtTime(260, t0);
    band.frequency.linearRampToValueAtTime(900, t0 + 0.9);
    band.frequency.setValueAtTime(900, t0 + seconds);
    band.frequency.linearRampToValueAtTime(240, t0 + seconds + 2);
    const level = ctx.createGain();
    level.gain.setValueAtTime(0, t0);
    level.gain.linearRampToValueAtTime(0.075, t0 + 0.9);
    level.gain.setValueAtTime(0.075, t0 + seconds);
    level.gain.linearRampToValueAtTime(0, t0 + seconds + 2.2);
    air.connect(band);
    band.connect(level);
    level.connect(bus);
    air.start(t0);
    air.stop(t0 + seconds + 2.3);
    // The blades' own note, climbing and falling with them.
    const hum = ctx.createOscillator();
    hum.type = 'triangle';
    hum.frequency.setValueAtTime(48, t0);
    hum.frequency.exponentialRampToValueAtTime(132, t0 + 1);
    hum.frequency.setValueAtTime(132, t0 + seconds);
    hum.frequency.exponentialRampToValueAtTime(46, t0 + seconds + 2);
    const humLevel = ctx.createGain();
    humLevel.gain.setValueAtTime(0, t0);
    humLevel.gain.linearRampToValueAtTime(0.045, t0 + 0.8);
    humLevel.gain.setValueAtTime(0.045, t0 + seconds);
    humLevel.gain.linearRampToValueAtTime(0, t0 + seconds + 2);
    hum.connect(humLevel);
    humLevel.connect(bus);
    hum.start(t0);
    hum.stop(t0 + seconds + 2.1);
  },
  /** A locker's latch, and its thin steel door swinging. */
  locker(opening: boolean): void {
    burst(0.03, { freq: 2100, q: 3, vol: 0.05 });
    burst(0.26, { at: 0.05, freq: opening ? 700 : 900, to: opening ? 1100 : 500, q: 2, vol: 0.014, attack: 0.05 });
    if (!opening) {
      note(132, 0.5, 0.16, 'triangle', 0.04);
      burst(0.05, { at: 0.5, freq: 900, q: 1.4, vol: 0.05 });
    }
  },

  // ---- Relink
  /** The tangled stubs retracting into their terminals. */
  zip(): void {
    sweep(1400, 320, 0.22, 'sawtooth', 0.025);
    burst(0.2, { freq: 3000, to: 700, q: 2, vol: 0.02 });
  },
  /** One cell of wire drawn. */
  cell(): void {
    note(1318.51, 0, 0.03, 'triangle', 0.016);
  },
  /** A cell refused: a short red buzz. */
  refuse(): void {
    note(123.47, 0, 0.11, 'sawtooth', 0.035);
    note(130.81, 0, 0.11, 'sawtooth', 0.03);
  },
  /** A wire connected: the `n`th note of a rising chord (0 for the first wire joined). */
  wire(n: number): void {
    const f = WIRE_NOTES[Math.max(0, Math.min(WIRE_NOTES.length - 1, n))];
    note(f, 0, 0.32, 'sine', 0.07);
    note(f * 2, 0.02, 0.2, 'sine', 0.02);
  },
  /** The cabinet's door: a latch, a dry hinge, and the thin steel fetching up against its stop. */
  cabinetDoor(): void {
    burst(0.03, { freq: 2100, q: 3, vol: 0.05 });
    sweep(300, 470, 0.3, 'triangle', 0.01, 0.05);
    burst(0.3, { at: 0.05, freq: 620, to: 1050, q: 2.4, vol: 0.014, attack: 0.06 });
    note(118, 0.35, 0.22, 'triangle', 0.035);
    burst(0.05, { at: 0.35, freq: 760, q: 1.4, vol: 0.036 });
  },
  /** One of its breakers going over, the `n`th: a clack, each a little higher. */
  breakerUp(n: number): void {
    burst(0.028, { freq: 1450 + n * 150, q: 2.6, vol: 0.075 });
    note(146 + n * 18, 0.004, 0.09, 'triangle', 0.036);
  },
  /** The torn cable in it, sparking: hardly there. */
  looseSpark(): void {
    burst(0.03, { freq: 5200, q: 0.9, vol: 0.014, type: 'highpass' });
    burst(0.02, { at: 0.055, freq: 6400, q: 1, vol: 0.009, type: 'highpass' });
  },
  /** The board solved: the chord resolves. */
  relinkSolved(): void {
    for (const [i, f] of [220, 329.63, 440, 659.25, 880].entries()) note(f, i * 0.05, 1.3, 'sine', 0.05);
  },

  // ---- Bypass
  /** The tester's needle swinging to a reading. */
  needle(): void {
    sweep(520, 760, 0.08, 'triangle', 0.02);
  },
  /** A good spark: a bright crack. */
  spark(): void {
    burst(0.05, { freq: 4200, q: 0.6, vol: 0.11, type: 'highpass' });
    note(1760, 0, 0.06, 'square', 0.02);
  },
  /** A missed spark: a fizzle and a buzz. */
  fizzle(): void {
    burst(0.16, { freq: 1500, to: 500, q: 1.5, vol: 0.035 });
    note(98, 0.02, 0.14, 'sawtooth', 0.03);
  },
  /** The wrong wire sparked: dull, no crack. */
  wrongFeed(): void {
    burst(0.12, { freq: 500, q: 1, vol: 0.03, type: 'lowpass' });
    note(82.41, 0, 0.16, 'triangle', 0.04);
  },
  /** The lock bolt moving one notch: `back` when it draws back (good), forward when it slips. */
  bolt(back: boolean): void {
    burst(0.04, { freq: back ? 900 : 500, q: 2.5, vol: 0.06 });
    note(back ? 146.83 : 110, 0.01, 0.09, 'triangle', 0.04);
  },

  // ---- under way
  /**
   * Thrusters, for as long as a crossing lasts: a low rumble that opens up with the power, and a hiss that
   * comes with the slide.
   */
  startThrusters(): Thrusters {
    const out = AudioSystem.effectsOutput();
    if (!out) return { set: () => {}, stop: () => {} };
    const { ctx, bus } = out;
    const level = ctx.createGain();
    level.gain.setValueAtTime(0, ctx.currentTime);
    level.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.2);
    level.connect(bus);
    const voice = (type: BiquadFilterType, freq: number, q: number) => {
      const source = noiseSource(ctx, LASTING);
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(level);
      source.start(0, Math.random() * LASTING * 0.9);
      return { source, filter, gain };
    };
    const rumble = voice('lowpass', 110, 0.8);
    const hiss = voice('bandpass', 1500, 0.7);
    const drone = ctx.createOscillator();
    drone.type = 'triangle';
    drone.frequency.value = 55;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0;
    drone.connect(droneGain);
    droneGain.connect(level);
    drone.start();
    let heardPower = -1;
    let heardSlide = -1;
    return {
      set(power, slide) {
        // Only a change that can be heard is sent: this is asked for every frame.
        const now = ctx.currentTime;
        if (Math.abs(power - heardPower) > 0.02) {
          heardPower = power;
          rumble.gain.gain.setTargetAtTime(0.16 * power, now, 0.12);
          rumble.filter.frequency.setTargetAtTime(90 + 130 * power, now, 0.12);
          droneGain.gain.setTargetAtTime(0.028 * power, now, 0.12);
          drone.frequency.setTargetAtTime(41 + 18 * power, now, 0.2);
        }
        if (Math.abs(slide - heardSlide) > 0.04) {
          heardSlide = slide;
          hiss.gain.gain.setTargetAtTime(0.022 * slide, now, 0.05);
        }
      },
      stop() {
        const now = ctx.currentTime;
        level.gain.cancelScheduledValues(now);
        level.gain.setTargetAtTime(0, now, 0.15);
        for (const source of [rumble.source, hiss.source, drone]) source.stop(now + 0.9);
      },
    };
  },
  // ---- Clearance
  /** The debris laser firing. */
  zap(): void {
    sweep(1900, 520, 0.09, 'sawtooth', 0.03);
    burst(0.05, { freq: 3600, q: 1, vol: 0.02, type: 'highpass' });
  },
  /** A rock breaking: crunchier and lower for a bigger rock (`size` 0 small to 1 large). */
  rockBreak(size: number): void {
    const low = 900 - 520 * size;
    burst(0.22 + 0.2 * size, { freq: low * 2, to: low * 0.5, q: 0.8, vol: 0.07 + 0.04 * size, type: 'lowpass' });
    burst(0.07, { at: 0.02, freq: low * 3, q: 3, vol: 0.03 });
    note(70 - 20 * size, 0, 0.2 + 0.15 * size, 'sine', 0.05);
  },
  /** A wave starting. */
  waveStart(): void {
    note(659.25, 0, 0.18, 'sine', 0.05);
    note(880, 0.09, 0.26, 'sine', 0.05);
  },
  /** The last rock gone: a calm swell. */
  hullClear(): void {
    for (const [i, f] of [220, 329.63, 440, 523.25].entries()) note(f, i * 0.09, 1.8, 'sine', 0.045);
  },

  /** A knock on the hull: a deep thud with a ring in it. */
  shieldThud(): void {
    note(58, 0, 0.34, 'sine', 0.11);
    sweep(440, 196, 0.4, 'sine', 0.03);
    burst(0.12, { freq: 300, q: 0.8, vol: 0.05, type: 'lowpass' });
  },
  /**
   * A rock against the hull in flight: the knock, and stone breaking, which is the part of it a laptop's
   * speakers can play; `last` adds two notes of alarm, when one more will lose the ship.
   */
  rockHit(last: boolean): void {
    ShipSounds.shieldThud();
    burst(0.42, { freq: 760, to: 190, q: 0.8, vol: 0.18, type: 'lowpass' });
    burst(0.2, { freq: 1500, to: 420, q: 0.7, vol: 0.28 });
    note(46, 0, 0.4, 'sine', 0.12);
    if (last) for (const at of [0.45, 0.75]) note(523.25, at, 0.2, 'triangle', 0.07);
  },
  /** A rock going by close, on the side it passes (-1 port, 1 starboard). */
  rockPass(side: number): void {
    breath(0, 0.42, 1500, 330, 0.075, 0.9, side);
  },
  /** The hull has had enough: the engines run down. */
  shipLost(): void {
    sweep(196, 41, 1.5, 'triangle', 0.07);
    sweep(98, 32, 1.7, 'sine', 0.06, 0.05);
    burst(1.1, { freq: 900, to: 120, q: 0.6, vol: 0.05, type: 'lowpass', attack: 0.05 });
  },
  // ---- the prologue
  /** Coffee into a mug, for `seconds`: a thin stream, rising in pitch as it fills. */
  pour(seconds = 1.6): void {
    burst(seconds, { freq: 900, to: 1700, q: 3.5, vol: 0.026, attack: 0.12 });
    burst(seconds, { at: 0.05, freq: 420, to: 760, q: 2, vol: 0.02, attack: 0.2 });
    for (let i = 0; i < 7; i++) note(300 + 34 * i + Math.random() * 60, 0.1 + (i / 7) * seconds, 0.07, 'sine', 0.012);
  },
  /** A mug on a table that has begun to shake: taps, closer together, for `seconds`. */
  rattle(seconds: number): void {
    for (let at = 0, gap = 0.16; at < seconds; at += gap, gap = Math.max(0.045, gap * 0.94)) {
      burst(0.03, { at, freq: 2600 + Math.random() * 700, q: 5, vol: 0.02 + 0.02 * (at / seconds) });
      if (Math.random() < 0.4) note(1180 + Math.random() * 90, at, 0.05, 'triangle', 0.008);
    }
  },
  /** It goes over the edge. */
  smash(): void {
    burst(0.06, { freq: 3400, q: 0.7, vol: 0.12, type: 'highpass' });
    for (const [i, f] of [2350, 3120, 2790, 3890, 1980].entries()) burst(0.09, { at: 0.03 + i * 0.045, freq: f, q: 9, vol: 0.05 });
    burst(0.3, { at: 0.08, freq: 900, to: 320, q: 0.8, vol: 0.03, type: 'lowpass' });
  },
  /** A chair pushed back in a hurry. */
  chair(): void {
    burst(0.34, { freq: 520, to: 880, q: 4, vol: 0.05, attack: 0.03 });
    note(96, 0.3, 0.12, 'triangle', 0.045);
  },
  /** A ship that is being turned, and is not built to turn like that: a long groan of metal. */
  groan(): void {
    sweep(74, 46, 2.6, 'sawtooth', 0.016);
    sweep(111, 82, 2.2, 'triangle', 0.03, 0.2);
    burst(2.4, { freq: 210, to: 120, q: 3, vol: 0.05, attack: 0.5 });
    burst(0.5, { at: 1.1, freq: 760, to: 500, q: 11, vol: 0.02, attack: 0.15 });
  },
  /** A length of lighting going out: its breaker, and the hum that stops with it. */
  breaker(): void {
    burst(0.035, { freq: 1500, q: 2.4, vol: 0.1 });
    note(74, 0, 0.16, 'sine', 0.08);
    sweep(120, 44, 0.5, 'triangle', 0.03, 0.03);
  },
  /** A motor with its power gone: something running down. */
  servoDown(): void {
    sweep(620, 70, 0.9, 'triangle', 0.028);
    burst(0.05, { at: 0.82, freq: 800, q: 2, vol: 0.03 });
  },
  /**
   * The signal, filling the room it is heard in: two low tones a little apart, wavering, with the phrase it
   * keeps repeating (SIGNAL) over them. The music steps back for as long as it lasts.
   */
  startSignal(): SignalTone {
    const out = AudioSystem.effectsOutput();
    if (!out) return { set: () => {}, stop: () => {} };
    const { ctx, bus } = out;
    const level = ctx.createGain();
    level.gain.value = 0;
    level.connect(bus);
    const band = ctx.createBiquadFilter();
    band.type = 'lowpass';
    band.frequency.value = 420;
    band.connect(level);
    const wobble = ctx.createOscillator();
    wobble.frequency.value = 0.7;
    const depth = ctx.createGain();
    depth.gain.value = 5;
    wobble.connect(depth);
    const oscs: OscillatorNode[] = [wobble];
    for (const [f, type, vol] of [[55, 'sawtooth', 0.07], [55.7, 'sawtooth', 0.07], [110.4, 'triangle', 0.1], [164.8, 'sine', 0.07]] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f;
      depth.connect(osc.detune);
      const gain = ctx.createGain();
      gain.gain.value = vol;
      osc.connect(gain);
      gain.connect(band);
      oscs.push(osc);
    }
    // The phrase: one voice, its sixteen steps written out far enough ahead that nothing has to keep time for it.
    const voice = ctx.createOscillator();
    voice.type = 'sine';
    voice.frequency.value = 659.25;
    const steps = ctx.createGain();
    steps.gain.value = 0;
    voice.connect(steps);
    steps.connect(level);
    oscs.push(voice);
    const t0 = ctx.currentTime + 0.3;
    for (let i = 0; i < 480; i++) {
      const on = SIGNAL.STEPS[i % SIGNAL.STEPS.length] === '1';
      const at = t0 + i * SIGNAL.SECONDS * 1.6;
      if (!on) continue;
      steps.gain.setTargetAtTime(0.11, at, 0.02);
      steps.gain.setTargetAtTime(0, at + SIGNAL.SECONDS * 1.1, 0.05);
    }
    for (const osc of oscs) osc.start();
    let heard = -1;
    let stopped = false;
    return {
      set(k) {
        if (stopped || Math.abs(k - heard) < 0.015) return;
        heard = k;
        level.gain.setTargetAtTime(0.9 * k * k, ctx.currentTime, 0.2);
        band.frequency.setTargetAtTime(260 + 900 * k, ctx.currentTime, 0.3);
        depth.gain.setTargetAtTime(5 + 22 * k, ctx.currentTime, 0.3);
      },
      stop(seconds) {
        if (stopped) return;
        stopped = true;
        const now = ctx.currentTime;
        level.gain.cancelScheduledValues(now);
        level.gain.setTargetAtTime(0, now, Math.max(0.02, seconds / 4));
        for (const osc of oscs) osc.stop(now + seconds + 0.4);
      },
    };
  },
  /** The white sky: a wall of bright noise rising for `seconds` to a peak, and then nothing at all. */
  whiteSky(seconds: number): void {
    const out = AudioSystem.effectsOutput();
    if (!out) return;
    const { ctx, bus } = out;
    const t0 = ctx.currentTime;
    const source = noiseSource(ctx, LASTING);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.4;
    band.frequency.setValueAtTime(500, t0);
    band.frequency.exponentialRampToValueAtTime(5200, t0 + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0006, t0);
    gain.gain.exponentialRampToValueAtTime(0.2, t0 + seconds);
    gain.gain.linearRampToValueAtTime(0, t0 + seconds + 0.06);
    source.connect(band);
    band.connect(gain);
    gain.connect(bus);
    source.start(t0);
    source.stop(t0 + seconds + 0.1);
    for (const f of [440, 523.25, 659.25, 880]) {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.linearRampToValueAtTime(f * 1.06, t0 + seconds);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0006, t0);
      g.gain.exponentialRampToValueAtTime(0.028, t0 + seconds);
      g.gain.linearRampToValueAtTime(0, t0 + seconds + 0.06);
      osc.connect(g);
      g.connect(bus);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.1);
    }
  },

  // ---- the coolant, the thaw, the pods
  /** A section of pipe turned a quarter, and seated. */
  valve(): void {
    burst(0.12, { freq: 620, to: 900, q: 5, vol: 0.045 });
    note(146.83, 0.1, 0.09, 'triangle', 0.045);
    burst(0.03, { at: 0.1, freq: 1700, q: 3, vol: 0.05 });
  },
  /** Coolant running the whole way round again. */
  flowing(): void {
    burst(2.2, { freq: 380, to: 900, q: 1.4, vol: 0.05, attack: 0.5 });
    burst(2.4, { at: 0.2, freq: 1400, to: 2200, q: 2, vol: 0.014, attack: 0.8 });
    for (let i = 0; i < 6; i++) note(180 + Math.random() * 160, 0.2 + i * 0.22, 0.1, 'sine', 0.014);
  },
  /** The heater at a pod's side, on and off. */
  heater(on: boolean): void {
    burst(0.02, { freq: on ? 1500 : 1000, q: 3, vol: 0.035 });
    note(on ? 220 : 164.81, 0, 0.12, 'triangle', 0.018);
  },
  /** Something fitted at the side of a pod: a clip home, and the unit taking it. */
  podLatch(): void {
    burst(0.05, { freq: 900, q: 2.2, vol: 0.08 });
    note(110, 0.02, 0.14, 'triangle', 0.05);
    burst(0.03, { at: 0.24, freq: 1900, q: 3, vol: 0.06 });
    note(440, 0.42, 0.22, 'sine', 0.035);
    note(659.25, 0.56, 0.4, 'sine', 0.035);
  },
  /** A canopy letting go and lifting, in a breath of cold air. */
  podOpen(): void {
    burst(0.06, { freq: 700, q: 1.8, vol: 0.09 });
    burst(1.7, { at: 0.05, freq: 5600, to: 1200, q: 0.4, vol: 0.06, attack: 0.06, type: 'highpass' });
    sweep(62, 118, 1.9, 'triangle', 0.035, 0.1);
    note(98, 2.0, 0.2, 'sine', 0.05);
  },
  /** Somebody laughing under their breath, not quite believing it. */
  laugh(): void {
    for (const [i, at] of [0, 0.2, 0.39, 0.6].entries()) {
      breath(at, 0.15, 1150 - i * 70, 820, 0.06 - i * 0.008, 1.6);
      sweep(262 - i * 14, 214 - i * 12, 0.13, 'triangle', 0.018 - i * 0.003, at + 0.01);
    }
  },

  // ---- outside, and the wreck
  /** Breathing inside a helmet: in, and out. */
  suitBreath(): void {
    breath(0, 1.15, 900, 1500, 0.022, 0.9);
    breath(1.5, 1.6, 1300, 620, 0.026, 0.8);
  },
  /** A magnetic boot taking hold of a deck. */
  magnet(): void {
    note(66, 0, 0.13, 'sine', 0.06);
    burst(0.035, { freq: 680, q: 2.6, vol: 0.04 });
    burst(0.02, { at: 0.07, freq: 2300, q: 5, vol: 0.012 });
  },
  /** A radio opening. */
  squelch(): void {
    burst(0.16, { freq: 2100, q: 0.8, vol: 0.04, attack: 0.01 });
    note(1046.5, 0.15, 0.06, 'square', 0.008);
  },
  /** `n` footsteps, coming nearer. */
  steps(n: number): void {
    for (let i = 0; i < n; i++) {
      const near = (i + 1) / n;
      burst(0.05, { at: i * 0.42, freq: 420, q: 1.1, vol: 0.03 + 0.05 * near, type: 'lowpass' });
      note(92, i * 0.42, 0.08, 'sine', 0.02 + 0.035 * near);
    }
  },
  /** Two people in heavy jackets, holding on to each other. */
  cloth(): void {
    burst(0.4, { freq: 1300, to: 700, q: 0.7, vol: 0.026, attack: 0.09 });
    burst(0.5, { at: 0.3, freq: 800, to: 500, q: 0.7, vol: 0.018, attack: 0.14 });
  },

  // ---- the workbench, and the run
  /** A ratchet: one click up for each part done. */
  ratchet(n: number): void {
    for (let i = 0; i < 3; i++) burst(0.018, { at: i * 0.035, freq: 2300 + n * 160, q: 5, vol: 0.05 });
    note(329.63 * 1.122 ** Math.min(8, n), 0.06, 0.1, 'triangle', 0.035);
  },
  /** A repair that holds. */
  fixed(): void {
    note(110, 0, 0.16, 'triangle', 0.05);
    for (const [i, f] of [440, 659.25, 880].entries()) note(f, 0.04 + i * 0.07, 0.5, 'sine', 0.045);
  },
  /** The alarm: two rising calls. */
  klaxon(): void {
    for (const at of [0, 0.52]) {
      sweep(311, 466, 0.4, 'sawtooth', 0.026, at);
      sweep(313, 469, 0.4, 'square', 0.012, at);
    }
  },
  /** Something striking the hull from outside, heard inside it; harder with `hard` (0 to 1.3). */
  hullHit(hard: number): void {
    note(48, 0, 0.3 + 0.35 * hard, 'sine', 0.06 + 0.09 * hard);
    burst(0.2 + 0.3 * hard, { freq: 640, to: 150, q: 0.8, vol: 0.06 + 0.13 * hard, type: 'lowpass' });
    sweep(392, 174, 0.5, 'sine', 0.012 + 0.02 * hard, 0.02);
    if (hard > 0.7) burst(0.8, { at: 0.12, freq: 300, to: 140, q: 4, vol: 0.05, attack: 0.1 });
  },
  /** A bulkhead coming down, or a door blown shut. */
  slam(level = 1): void {
    note(41, 0, 0.6, 'sine', 0.16 * level);
    burst(0.32, { freq: 420, to: 90, q: 0.7, vol: 0.2 * level, type: 'lowpass' });
    burst(0.06, { freq: 1700, q: 1.2, vol: 0.07 * level });
    burst(1.1, { at: 0.1, freq: 230, q: 9, vol: 0.05 * level });
  },
  /** Somebody going down on the deck, heard from inside: the knees, or the rest of them (`hard`, 0 to 1). */
  bodyFall(hard: number): void {
    note(62 - 14 * hard, 0, 0.28 + 0.2 * hard, 'sine', 0.1 + 0.1 * hard);
    burst(0.16 + 0.12 * hard, { freq: 420, to: 120, q: 0.8, vol: 0.1 + 0.1 * hard, type: 'lowpass' });
    burst(0.3, { at: 0.05, freq: 900, to: 300, q: 0.6, vol: 0.02, attack: 0.04 });
  },
  /** A thing remembered for `seconds` and cut off: a ringing, a breath held, and the pawls of a lever under a hand. */
  remembered(seconds: number): void {
    const out = AudioSystem.eventOutput();
    if (!out) return;
    const { ctx, bus } = out;
    const t0 = ctx.currentTime;
    const all = ctx.createGain();
    all.gain.setValueAtTime(1, t0);
    all.gain.setValueAtTime(1, t0 + seconds - 0.012);
    all.gain.linearRampToValueAtTime(0, t0 + seconds);
    all.connect(bus);
    const voice = (type: OscillatorType, freq: number, vol: number): void => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = vol;
      osc.connect(g);
      g.connect(all);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.02);
    };
    voice('sine', 2637, 0.03);
    voice('sine', 2793.8, 0.022);
    voice('sawtooth', 55, 0.06);
    const hiss = noiseSource(ctx);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1900;
    band.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.value = 0.07;
    hiss.connect(band);
    band.connect(g);
    g.connect(all);
    hiss.start(t0, Math.random() * 0.4);
    hiss.stop(t0 + seconds + 0.02);
    for (const at of [0.03, 0.14, 0.25]) burst(0.035, { at, freq: 1050 + at * 900, q: 3, vol: 0.16 });
    note(58, 0.27, 0.13, 'sine', 0.2);
  },
  /** A bulkhead reaching the deck: a heavy clunk, the bolts after it, and the frame ringing. `near` 0 to 1. */
  bulkhead(near: number): void {
    const k = 0.3 + 0.7 * near;
    note(36, 0, 0.75, 'sine', 0.2 * k);
    burst(0.36, { freq: 380, to: 70, q: 0.7, vol: 0.24 * k, type: 'lowpass' });
    burst(0.05, { freq: 1500, q: 1.4, vol: 0.09 * k * near });
    for (const at of [0.16, 0.24]) {
      burst(0.05, { at, freq: 700, q: 2, vol: 0.1 * k, type: 'lowpass' });
      note(82, at, 0.12, 'triangle', 0.05 * k);
    }
    burst(1.4, { at: 0.06, freq: 164, q: 14, vol: 0.09 * k });
  },
  /** ORION at a panel that will not have it: three keys, and no. */
  panelNo(): void {
    for (const [at, f] of [[0, 740], [0.11, 880], [0.22, 740]] as const) note(f, at, 0.06, 'square', 0.012);
    for (const at of [0.42, 0.66]) {
      note(116.5, at, 0.17, 'sawtooth', 0.05);
      note(123.5, at, 0.17, 'square', 0.022);
    }
  },
  /** The klaxon, two tones in turn, and the motors, chains and slats of the shutters coming down: for as long as they do. */
  startLockdown(): LockdownSound {
    const out = AudioSystem.effectsOutput();
    if (!out) return { set: () => {}, stop: () => {} };
    const { ctx, bus } = out;
    const running: AudioScheduledSourceNode[] = [];
    const run = <T extends AudioScheduledSourceNode>(node: T): T => {
      node.start();
      running.push(node);
      return node;
    };
    const gain = (to: AudioNode | AudioParam, value: number): GainNode => {
      const g = ctx.createGain();
      g.gain.value = value;
      g.connect(to as AudioNode);
      return g;
    };
    const filter = (type: BiquadFilterType, freq: number, q: number, to: AudioNode): BiquadFilterNode => {
      const node = ctx.createBiquadFilter();
      node.type = type;
      node.frequency.value = freq;
      node.Q.value = q;
      node.connect(to);
      return node;
    };
    const horn = gain(bus, 0);
    const mouth = filter('bandpass', 760, 0.9, horn);
    // The two tones: one square wave, a turn a second, throws every voice up a fourth and down again.
    const turn = ctx.createOscillator();
    turn.type = 'square';
    turn.frequency.value = 1.04;
    run(turn);
    for (const [low, type, vol] of [[349.2, 'sawtooth', 0.5], [351.4, 'sawtooth', 0.35], [174.6, 'square', 0.3]] as const) {
      const voice = ctx.createOscillator();
      voice.type = type;
      voice.frequency.value = low * 1.1675;
      turn.connect(gain(voice.frequency, low * 0.1675));
      voice.connect(gain(mouth, vol));
      run(voice);
    }
    const works = gain(bus, 0);
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 47;
    hum.connect(filter('lowpass', 210, 1, gain(works, 0.5)));
    run(hum);
    run(noiseSource(ctx, LASTING)).connect(filter('lowpass', 150, 0.8, gain(works, 1.1)));
    // The slats over their guides: a rattle, nine a second.
    const teeth = gain(works, 0.12);
    const pawl = ctx.createOscillator();
    pawl.type = 'sawtooth';
    pawl.frequency.value = 9;
    pawl.connect(gain(teeth.gain, 0.12));
    run(pawl);
    run(noiseSource(ctx, LASTING)).connect(filter('bandpass', 1350, 1.6, teeth));
    let stopped = false;
    let last = [-1, -1];
    return {
      set(klaxon, motors) {
        if (stopped || (Math.abs(klaxon - last[0]) < 0.01 && Math.abs(motors - last[1]) < 0.01)) return;
        last = [klaxon, motors];
        horn.gain.setTargetAtTime(0.085 * klaxon, ctx.currentTime, 0.08);
        works.gain.setTargetAtTime(0.11 * motors, ctx.currentTime, 0.12);
      },
      stop(seconds) {
        if (stopped) return;
        stopped = true;
        const now = ctx.currentTime;
        for (const g of [horn, works]) g.gain.setTargetAtTime(0, now, Math.max(0.02, seconds / 4));
        for (const node of running) node.stop(now + seconds + 0.3);
      },
    };
  },
  /** The drive lever, both hands on it: the pawls going by, and home. */
  lever(): void {
    for (let i = 0; i < 6; i++) burst(0.03, { at: i * 0.1, freq: 950 + i * 90, q: 3, vol: 0.07 });
    note(55, 0.66, 0.5, 'sine', 0.13);
    burst(0.1, { at: 0.66, freq: 600, q: 1, vol: 0.12, type: 'lowpass' });
  },
  /** The drive lighting, and the ship going: a deep rise that lets go into quiet. */
  jump(): void {
    sweep(38, 330, 1.5, 'sawtooth', 0.035);
    sweep(55, 660, 1.6, 'triangle', 0.07);
    burst(1.6, { freq: 240, to: 4200, q: 0.5, vol: 0.09, attack: 0.5 });
    note(41, 1.62, 1.8, 'sine', 0.16);
    burst(1.6, { at: 1.6, freq: 900, to: 120, q: 0.6, vol: 0.09, type: 'lowpass' });
  },
  /** One soft note, a long way off: what the relay hears, and what is heard again when nobody is there. */
  ping(): void {
    note(659.25, 0, 0.9, 'sine', 0.028);
    note(1318.51, 0.01, 0.6, 'sine', 0.007);
  },

  // ---- the pull-out
  /** A slow, warm pad under the last shot. Returns the call that fades it. */
  startPad(): () => void {
    const out = AudioSystem.effectsOutput();
    if (!out) return () => {};
    const { ctx, bus } = out;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 3);
    gain.connect(bus);
    const oscs = [110, 164.81, 220, 277.18].map((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      osc.detune.value = i % 2 ? 5 : -5;
      osc.connect(gain);
      osc.start();
      return osc;
    });
    return () => {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 2);
      for (const osc of oscs) osc.stop(ctx.currentTime + 2.1);
    };
  },
};
