import { AudioSystem } from './AudioSystem';
import { SIGNAL } from '../content/tuning';

/**
 * The sounds of the game aboard the Wren (DECISIONS D-44): the fault lamp, the puzzles, the flight to
 * Kethra, the lights coming back, the doors. Synthesized like everything else here (no files), on the effects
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
  const out = AudioSystem.effectsOutput();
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
  const out = AudioSystem.effectsOutput();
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
  const out = AudioSystem.effectsOutput();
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

/** The Wren's engines while it is flown by hand (ShipSounds.startThrusters). */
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

  // ---- Approach
  /**
   * The Wren's engines, for as long as the flight lasts: a low rumble that opens up with the power, and
   * a hiss of thrusters that comes with the slide.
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
  /** The flight begun, or begun again. */
  setOff(): void {
    note(659.25, 0, 0.18, 'sine', 0.05);
    note(880, 0.09, 0.26, 'sine', 0.05);
  },
  /** Kethra reached: a calm swell. */
  arrive(): void {
    for (const [i, f] of [220, 329.63, 440, 523.25, 659.25].entries()) note(f, i * 0.09, 2.2, 'sine', 0.045);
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
