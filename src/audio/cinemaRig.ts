import { AudioSystem } from './AudioSystem';
import { buffers, prepareSingularitySound } from './singularitySound';

/**
 * The voices the cutscenes' sounds are made with (cinemaSounds.ts), built as New game's black hole builds
 * its own: noise and tones through one compressor, and a long dark hall that a sound can be sent to.
 * A rig is opened for one event, plays what it is told, rings out and lets itself go.
 */
export interface NoiseVoice {
  /** Seconds from now, and how long. */
  at?: number;
  seconds: number;
  /** Where the filter starts and ends (Hz). */
  from: number;
  to?: number;
  type?: BiquadFilterType;
  q?: number;
  vol: number;
  attack?: number;
  /** -1 left to 1 right, and where it has moved to by the end. */
  pan?: number;
  panTo?: number;
  /** How much of it goes to the hall. */
  wet?: number;
  /** Driven hard, so it tears. */
  tear?: boolean;
  /** Brown noise rather than white: a body, not a hiss. */
  low?: boolean;
}

export interface ToneVoice {
  at?: number;
  seconds: number;
  from: number;
  to?: number;
  /** How much of its length the slide takes. */
  slide?: number;
  type?: OscillatorType;
  vol: number;
  attack?: number;
  /** Held at full until this much of its length has gone. */
  hold?: number;
  pan?: number;
  wet?: number;
  detune?: number;
  /** Shivers in pitch: cents, and times a second. */
  shake?: readonly [cents: number, hz: number];
}

export interface CinemaRig {
  noise(v: NoiseVoice): void;
  tone(v: ToneVoice): void;
}

let tearing: Float32Array<ArrayBuffer> | null = null;
function tearCurve(): Float32Array<ArrayBuffer> {
  if (!tearing) {
    tearing = new Float32Array(256);
    for (let i = 0; i < 256; i++) tearing[i] = Math.tanh(((i / 255) * 2 - 1) * 3);
  }
  return tearing;
}

/** The one hall every rig sends to: a convolver works its whole response out when it is given it, which must not be on the frame of a hit. */
let hallOf: { c: AudioContext; in: AudioNode; back: AudioParam } | null = null;
const HALL = { level: 0.5, rings: 3.8 } as const;
function theHall(c: AudioContext, bus: AudioNode): AudioNode {
  if (hallOf?.c === c) return hallOf.in;
  const verb = c.createConvolver();
  verb.buffer = buffers(c).hall;
  const back = c.createGain();
  back.gain.value = HALL.level;
  verb.connect(back).connect(bus);
  hallOf = { c, in: verb, back: back.gain };
  return verb;
}

/** Into the hall, for a sound that is no rig's: one that goes on for as long as its picture does (holeSound.ts). Null while there is no sound. */
export function cinemaHall(): AudioNode | null {
  const out = AudioSystem.eventOutput();
  return out && theHall(out.ctx, out.bus);
}

/** Builds the noise and the hall when the page is next idle, before a cutscene needs them. */
export function prepareCinemaSound(): void {
  prepareSingularitySound();
  const build = () => {
    const out = AudioSystem.effectsOutput();
    if (out) theHall(out.ctx, out.bus);
  };
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(build, { timeout: 4000 });
  else globalThis.setTimeout(build, 300);
}

/** Rigs still sounding: a scene cut short takes its sounds with it. */
const playing = new Set<{ c: AudioContext; gains: AudioParam[] }>();
export function hushCinema(seconds = 0.18): void {
  for (const { c, gains } of playing) for (const g of gains) g.setTargetAtTime(0, c.currentTime, seconds / 3);
  if (!hallOf || !playing.size) return;
  // What is still going round the hall, too; and the hall is there again once that has died.
  const { c, back } = hallOf;
  back.cancelScheduledValues(c.currentTime);
  back.setTargetAtTime(0, c.currentTime, seconds / 3);
  back.setTargetAtTime(HALL.level, c.currentTime + HALL.rings, 0.2);
}

/** Opens a rig for an event `seconds` long, its hall's tail included; null while there is no sound. */
export function openRig(seconds: number, level = 1): CinemaRig | null {
  const out = AudioSystem.eventOutput();
  if (!out) return null;
  const { ctx: c, bus } = out;
  const { white, brown } = buffers(c);

  const master = c.createGain();
  master.gain.value = level;
  master.connect(bus);
  const glue = c.createDynamicsCompressor();
  glue.threshold.value = -16;
  glue.ratio.value = 5;
  glue.attack.value = 0.004;
  glue.release.value = 0.3;
  glue.connect(master);
  const dry = c.createGain();
  dry.connect(glue);
  const send = c.createGain();
  send.gain.value = level;
  send.connect(theHall(c, bus));
  const open = { c, gains: [master.gain, send.gain] };
  playing.add(open);
  const end = c.currentTime + seconds + 0.5;
  const over = () => {
    const left = end - c.currentTime;
    if (left > 0) {
      window.setTimeout(over, Math.max(0.1, left) * 1000);
      return;
    }
    playing.delete(open);
    master.disconnect();
    send.disconnect();
  };
  window.setTimeout(over, (seconds + 0.5) * 1000);

  /** Out through its place in the stereo field, and some of it to the hall. */
  const route = (from: AudioNode, t0: number, end: number, pan = 0, panTo = pan, wet = 0) => {
    const p = c.createStereoPanner();
    p.pan.setValueAtTime(pan, t0);
    if (panTo !== pan) p.pan.linearRampToValueAtTime(panTo, end);
    from.connect(p);
    p.connect(dry);
    if (wet > 0) {
      const w = c.createGain();
      w.gain.value = wet;
      p.connect(w);
      w.connect(send);
    }
  };
  const envelope = (t0: number, length: number, vol: number, attack: number, hold: number) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    if (hold > attack) g.gain.setValueAtTime(vol, t0 + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
    return g;
  };

  return {
    noise(v) {
      const t0 = c.currentTime + 0.005 + (v.at ?? 0);
      const end = t0 + v.seconds;
      const s = c.createBufferSource();
      s.buffer = v.low ? brown : white;
      s.loop = true;
      const f = c.createBiquadFilter();
      f.type = v.type ?? 'bandpass';
      f.Q.value = v.q ?? 1;
      f.frequency.setValueAtTime(v.from, t0);
      if (v.to) f.frequency.exponentialRampToValueAtTime(v.to, end);
      const g = envelope(t0, v.seconds, v.vol, Math.min(v.attack ?? 0.008, v.seconds * 0.95), 0);
      s.connect(f);
      if (v.tear) {
        const shaper = c.createWaveShaper();
        shaper.curve = tearCurve();
        f.connect(shaper);
        shaper.connect(g);
      } else f.connect(g);
      route(g, t0, end, v.pan, v.panTo, v.wet);
      s.start(t0, Math.random() * 1.5);
      s.stop(end + 0.05);
    },
    tone(v) {
      const t0 = c.currentTime + 0.005 + (v.at ?? 0);
      const end = t0 + v.seconds;
      const o = c.createOscillator();
      o.type = v.type ?? 'sine';
      o.detune.value = v.detune ?? 0;
      o.frequency.setValueAtTime(v.from, t0);
      if (v.to) o.frequency.exponentialRampToValueAtTime(v.to, t0 + v.seconds * (v.slide ?? 0.7));
      if (v.shake) {
        const lfo = c.createOscillator();
        lfo.frequency.value = v.shake[1];
        const depth = c.createGain();
        depth.gain.value = v.shake[0];
        lfo.connect(depth);
        depth.connect(o.detune);
        lfo.start(t0);
        lfo.stop(end + 0.05);
      }
      const g = envelope(t0, v.seconds, v.vol, Math.min(v.attack ?? 0.008, v.seconds * 0.95), (v.hold ?? 0) * v.seconds);
      o.connect(g);
      route(g, t0, end, v.pan, v.pan, v.wet);
      o.start(t0);
      o.stop(end + 0.05);
    },
  };
}
