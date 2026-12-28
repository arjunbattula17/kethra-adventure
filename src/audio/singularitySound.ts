import { AudioSystem } from './AudioSystem';
import { SIGNAL } from '../content/tuning';
import { CATCHES, TIMELINE, range, shipEffort, shipLamps } from '../galaxy/title/singularity/timeline';
import type { Cue } from '../galaxy/title/singularity/timeline';

/**
 * The black hole's sound (galaxy/title/singularity/singularity.ts), synthesized like everything else
 * in the game. It follows the event's own clock: the beds are set from it every frame (frame), the hits
 * play on its cues (cue), so when a slow frame or a hurry changes the pace the sound keeps step.
 *
 * Click: the music stops dead (TitleScreen) and a dull thunk is all that answers. A thin ringing and a
 * sub-bass fade up in the quiet; the corner readouts glitch out. The point inhales (a rising band of
 * noise), then the birth: a falling sub drop and a roar of saturated noise into a long, dark reverb.
 * Under the feeding, a rumble that opens up, a saw cluster climbing an octave and more, and sparks of
 * accretion crackling across the stereo field. Then the ship: a blow through the hull as she is first tugged,
 * what is loose aboard rattling after it, her lights cutting out and in, three puffs that hold her;
 * its engines straining up in pitch until they cough and die, the hull groaning, closer together and higher
 * as it is pulled about, and over it the story's own signal, its phrase climbing two octaves to the moment the
 * ship is gone, which is one deep whoomp. A high blue-shifted shimmer in the fall; at the horizon every layer
 * cuts at once. A quarter of a second of silence, then one deep, soft impact that rings out in the dark while
 * the game loads.
 */
export interface SingularitySound {
  cue(c: Cue): void;
  frame(t: number): void;
  /** Lets the tail ring out, then frees everything. Before the horizon (the stall watchdog) the beds cut first. */
  stop(): void;
}

const SILENT: SingularitySound = { cue() {}, frame() {}, stop() {} };

function noiseBuffer(c: AudioContext, seconds: number, brown: boolean): AudioBuffer {
  const length = Math.floor(c.sampleRate * seconds);
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * w) / 1.02;
      data[i] = last * 3.5;
    } else data[i] = w;
  }
  return buffer;
}

/** A dark hall: stereo noise under an exponential decay (-60 dB over its length), the high end dying first. */
function impulse(c: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(c.sampleRate * seconds);
  const buffer = c.createBuffer(2, length, c.sampleRate);
  const fall = Math.pow(0.001, 1 / length);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    let env = 1;
    for (let i = 0; i < length; i++) {
      lp += (Math.random() * 2 - 1 - lp) * (0.5 - (0.42 * i) / length);
      data[i] = lp * env;
      env *= fall;
    }
  }
  return buffer;
}

/**
 * The buffers, made once per page while the title waits (prepareSingularitySound): ~0.6 M samples. The
 * other cutscenes' sounds play through the same ones (cinemaRig.ts).
 */
let made: { ctx: AudioContext; white: AudioBuffer; brown: AudioBuffer; hall: AudioBuffer } | null = null;
export function buffers(c: AudioContext) {
  if (made?.ctx !== c) made = { ctx: c, white: noiseBuffer(c, 2.5, false), brown: noiseBuffer(c, 3, true), hall: impulse(c, 3.8) };
  return made;
}

let echo: ConvolverNode | null = null;
function takeEcho(c: AudioContext): ConvolverNode {
  const ready = echo;
  echo = null;
  if (ready?.context === c) return ready;
  const verb = c.createConvolver();
  verb.buffer = buffers(c).hall;
  return verb;
}

/**
 * Makes the noise and the reverb ahead, when the browser is idle, once sound is on (the title's first
 * gesture): made at the click they were ~60 ms of the click's frame on an Intel UHD laptop.
 */
export function prepareSingularitySound(ahead = false): void {
  const run = () => {
    const out = AudioSystem.effectsOutput();
    if (!out) return;
    buffers(out.ctx);
    if (ahead) echo = takeEcho(out.ctx);
  };
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 500);
}

export function startSingularitySound(): SingularitySound {
  const out = AudioSystem.effectsOutput();
  if (!out) return SILENT;
  const { ctx: c, bus } = out;
  const T = TIMELINE;
  const nodes: AudioScheduledSourceNode[] = [];

  const master = c.createGain();
  master.connect(bus);
  const glue = c.createDynamicsCompressor();
  glue.threshold.value = -16;
  glue.ratio.value = 5;
  glue.attack.value = 0.004;
  glue.release.value = 0.3;
  glue.connect(master);
  const dry = c.createGain();
  dry.connect(glue);
  const { white, brown } = buffers(c);
  const verb = takeEcho(c);
  const verbOut = c.createGain();
  verbOut.gain.value = 0.6;
  verb.connect(verbOut);
  verbOut.connect(glue);
  const send = c.createGain();
  send.connect(verb);

  const loop = (buffer: AudioBuffer) => {
    const s = c.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.start();
    nodes.push(s);
    return s;
  };
  const osc = (type: OscillatorType, freq: number) => {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.start();
    nodes.push(o);
    return o;
  };
  const gain = (to: AudioNode | AudioParam, value = 0) => {
    const g = c.createGain();
    g.gain.value = value;
    g.connect(to as AudioNode);
    return g;
  };
  const filter = (type: BiquadFilterType, freq: number, q = 0.7) => {
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  };

  // The beds, all silent until frame() raises them.
  const sub = gain(dry);
  osc('sine', 34).connect(sub);
  const rumbleLp = filter('lowpass', 70);
  const rumble = gain(dry);
  loop(brown).connect(rumbleLp);
  rumbleLp.connect(rumble);
  const rumbleSend = gain(send, 0.25);
  rumble.connect(rumbleSend);
  const riseLp = filter('lowpass', 300, 1.2);
  const rise = gain(dry);
  riseLp.connect(rise);
  rise.connect(gain(send, 0.5));
  const riserBase = [55, 82.4, 110.6, 164.8];
  const risers = riserBase.map((f, i) => {
    const o = osc('sawtooth', f);
    o.detune.value = (i - 1.5) * 7;
    o.connect(riseLp);
    return o;
  });
  const tinnitus = gain(dry);
  osc('sine', 3150).connect(tinnitus);
  const groanLp = filter('lowpass', 190);
  const groan = gain(dry);
  osc('sawtooth', 41).connect(groanLp);
  osc('sawtooth', 43.7).connect(groanLp);
  groanLp.connect(groan);
  const shimmer = gain(dry);
  shimmer.connect(gain(send, 0.8));
  for (const f of [1760, 2349.3, 2637]) osc('sine', f).connect(shimmer);
  const engineBand = filter('bandpass', 900, 0.9);
  const enginePan = c.createStereoPanner();
  enginePan.pan.value = 0.45;
  const engine = gain(dry);
  loop(white).connect(engineBand);
  engineBand.connect(enginePan);
  enginePan.connect(engine);
  // What the engines are putting out, under the roar: a note driven harder than it is meant to go.
  const strainLp = filter('lowpass', 420, 2.2);
  const strain = gain(dry);
  strainLp.connect(strain);
  strain.connect(gain(send, 0.35));
  const strainBase = [58, 58.9, 87.6];
  const strainers = strainBase.map((f) => {
    const o = osc('sawtooth', f);
    o.connect(strainLp);
    return o;
  });
  // The story's signal (ShipSounds.startSignal): two voices an octave apart, saying its phrase.
  const signal = gain(dry);
  signal.connect(gain(send, 0.7));
  const signalVoices = [osc('sine', 329.6), osc('sine', 659.3)];
  signalVoices.forEach((o, i) => o.connect(gain(signal, i ? 0.45 : 1)));
  // Her lamps' supply, heard only as it fails: a buzz, louder the darker they are.
  const buzzLp = filter('lowpass', 1500, 1);
  const buzz = gain(dry);
  osc('sawtooth', 100).connect(buzzLp);
  buzzLp.connect(buzz);

  /** A one-shot noise burst through a filter whose frequency sweeps, panned. */
  const burst = (at: number, dur: number, opts: { from: number; to: number; type?: BiquadFilterType; q?: number; vol: number; attack?: number; pan?: number; wet?: number; shape?: boolean }) => {
    const s = c.createBufferSource();
    s.buffer = white;
    const f = filter(opts.type ?? 'bandpass', opts.from, opts.q ?? 1);
    f.frequency.setValueAtTime(opts.from, at);
    f.frequency.exponentialRampToValueAtTime(opts.to, at + dur);
    const g = c.createGain();
    const attack = opts.attack ?? 0.01;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(opts.vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    let node: AudioNode = f;
    s.connect(f);
    if (opts.shape) {
      const ws = c.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * 2 - 1;
        curve[i] = Math.tanh(x * 3);
      }
      ws.curve = curve;
      f.connect(ws);
      node = ws;
    }
    const p = c.createStereoPanner();
    p.pan.value = opts.pan ?? 0;
    node.connect(g);
    g.connect(p);
    p.connect(dry);
    if (opts.wet) p.connect(gain(send, opts.wet));
    s.start(at, Math.random() * 1.5);
    s.stop(at + dur + 0.05);
  };
  /** A one-shot tone with a pitch sweep. */
  const sweep = (at: number, dur: number, from: number, to: number, vol: number, opts: { type?: OscillatorType; attack?: number; wet?: number } = {}) => {
    const o = c.createOscillator();
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + dur * 0.7);
    const g = c.createGain();
    const attack = opts.attack ?? 0.008;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    g.connect(dry);
    if (opts.wet) g.connect(gain(send, opts.wet));
    o.start(at);
    o.stop(at + dur + 0.05);
  };

  // The click: a dull thunk.
  const now0 = c.currentTime;
  sweep(now0, 0.5, 90, 46, 0.22);
  burst(now0, 0.09, { from: 1800, to: 300, type: 'lowpass', vol: 0.05 });

  /** The hull giving: a low cry of metal that bends as it goes, `k` 0 to 1 over the ship's fall. */
  const cry = (at: number, k: number, pan: number) => {
    const p = c.createStereoPanner();
    p.pan.value = pan;
    p.connect(dry);
    p.connect(gain(send, 0.9));
    const seconds = 1.5 - 0.6 * k;
    for (const [from, to, type, vol] of [[92, 61, 'sawtooth', 0.075], [139, 104, 'triangle', 0.2], [233, 171, 'triangle', 0.055]] as const) {
      const o = c.createOscillator();
      o.type = type;
      const lift = 1 + 0.9 * k;
      o.frequency.setValueAtTime(from * lift * 0.82, at);
      o.frequency.exponentialRampToValueAtTime(from * lift, at + seconds * 0.35);
      o.frequency.exponentialRampToValueAtTime(to * lift, at + seconds);
      const shudder = c.createOscillator();
      shudder.frequency.value = 5 + 7 * k;
      const depth = gain(o.detune, 55);
      shudder.connect(depth);
      const lp = filter('lowpass', 900 + 900 * k);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(vol * (0.7 + 0.5 * k), at + seconds * 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
      o.connect(lp);
      lp.connect(g);
      g.connect(p);
      for (const n of [o, shudder]) {
        n.start(at);
        n.stop(at + seconds + 0.05);
      }
    }
  };
  /** When the hull gives, on the event's clock: closer together as it goes. */
  const cries = [T.budge + 0.14, T.fight + 0.9, T.shipLost + 0.1, T.shipLost + 0.95, T.shipLost + 1.65, T.capture - 0.3, T.capture + 0.15, T.capture + 0.55, T.capture + 0.9];
  let cried = 0;

  let lastTime = c.currentTime;
  let cut = false;
  let stopped = false;
  const set = (p: AudioParam, v: number, tc = 0.05) => p.setTargetAtTime(v, c.currentTime, tc);
  /** Every bed at once. */
  const cutBeds = (at: number) => {
    cut = true;
    for (const g of [sub, rumble, rise, tinnitus, groan, shimmer, engine, strain, signal, buzz]) {
      g.gain.cancelScheduledValues(at);
      g.gain.setTargetAtTime(0, at, 0.006);
    }
  };

  return {
    cue(cue) {
      if (stopped) return;
      const at = c.currentTime + 0.005;
      switch (cue) {
        case 'warn':
          // The readouts lose the signal: three glitches of static.
          for (const [d, f] of [[0, 2400], [0.12, 1500], [0.27, 3100]]) burst(at + d, 0.06, { from: f, to: f * 0.7, q: 6, vol: 0.035, pan: 0.6 });
          break;
        case 'implode': {
          // The inhale: noise and a tone rising into the point.
          const dur = T.birth - T.implode;
          burst(at, dur, { from: 220, to: 5200, q: 1.4, vol: 0.12, attack: dur * 0.95, wet: 0.6 });
          sweep(at, dur, 160, 1500, 0.035, { attack: dur * 0.9, wet: 0.4 });
          break;
        }
        case 'birth':
          // The drop and the roar.
          sweep(at, 3.0, 130, 26, 0.7, { wet: 0.9 });
          sweep(at, 1.2, 62, 31, 0.35, { type: 'triangle' });
          burst(at, 1.8, { from: 2200, to: 140, type: 'lowpass', vol: 0.5, shape: true, wet: 1.1 });
          burst(at, 0.07, { from: 6000, to: 2500, type: 'highpass', vol: 0.18 });
          break;
        case 'budge':
          // Something takes hold of her: a blow through the hull, which rings with it, what is loose in it rattling until it lies still,
          // and the puffs that catch her. All of it over the hole's own roar, which is still dying away.
          sweep(at, 1.2, 96, 38, 0.6, { type: 'triangle', attack: 0.02, wet: 0.6 });
          burst(at, 0.75, { from: 1900, to: 130, type: 'lowpass', vol: 0.5, attack: 0.015, pan: 0.35, wet: 0.6, shape: true });
          for (const [f, vol] of [[146, 0.26], [219, 0.2], [347, 0.13], [561, 0.08]]) sweep(at + 0.02, 1.5, f * 1.05, f * 0.94, vol, { type: 'triangle', attack: 0.012, wet: 0.7 });
          for (let i = 0; i < 16; i++) {
            const late = 0.06 + i * 0.065 + Math.random() * 0.05;
            const f = 700 + Math.random() * 2300;
            burst(at + late, 0.035 + Math.random() * 0.05, { from: f, to: f * 0.8, q: 5, vol: 0.42 * Math.exp(-late * 1.9), pan: 0.1 + Math.random() * 0.5, wet: 0.35 });
          }
          for (const late of CATCHES) burst(at + late, 0.34, { from: 2900, to: 1500, type: 'highpass', vol: 0.09, attack: 0.02, pan: 0.15, wet: 0.25 });
          break;
        case 'vanish':
          // The last of the ship: a deep whoomp, and the air going out of everything else for a moment.
          sweep(at, 2.6, 98, 23, 0.8, { attack: 0.018, wet: 1.2 });
          sweep(at, 1.5, 49, 25, 0.4, { type: 'triangle', attack: 0.02 });
          burst(at, 1.1, { from: 620, to: 48, type: 'lowpass', vol: 0.42, attack: 0.015, wet: 1 });
          break;
        case 'horizon': {
          // Everything stops; then one impact in the dark.
          cutBeds(at);
          const hit = at + 0.26;
          sweep(hit, 4.2, 54, 22, 0.55, { attack: 0.03, wet: 1.4 });
          burst(hit, 1.4, { from: 400, to: 60, type: 'lowpass', vol: 0.14, attack: 0.02, wet: 1.2 });
          break;
        }
        default:
          break;
      }
    },

    frame(t) {
      if (cut) return;
      const now = c.currentTime;
      const dt = Math.min(now - lastTime, 0.1);
      lastTime = now;
      const born = t >= T.birth;
      const grow = range(t, T.birth, T.plunge);
      const plunge = range(t, T.plunge, T.horizon);
      set(sub.gain, born ? 0.12 + 0.08 * grow + 0.1 * plunge : 0.06 * range(t, 0, 1));
      set(rumbleLp.frequency, 70 + 520 * grow + 2600 * Math.pow(plunge, 1.5));
      set(rumble.gain, born ? 0.08 + 0.22 * grow + 0.3 * plunge : 0.02 * range(t, 0.3, 1.1));
      const octaves = 1.1 * grow + 1.3 * plunge;
      risers.forEach((o, i) => set(o.frequency, riserBase[i] * Math.pow(2, octaves), 0.08));
      set(riseLp.frequency, 300 + 1600 * grow + 5200 * plunge);
      set(rise.gain, born ? 0.006 + 0.035 * Math.pow(grow, 1.3) + 0.05 * plunge : 0);
      set(tinnitus.gain, born ? 0 : 0.007 * range(t, 0.1, 0.9), born ? 0.02 : 0.1);
      set(groan.gain, 0.09 * range(t, T.capture, T.capture + 1) * (1 - 0.4 * plunge));
      set(shimmer.gain, 0.022 * plunge * plunge);
      // The ship: over on the right as it fights, then across under the hole.
      const effort = shipEffort(t);
      const held = range(t, T.fight, T.shipLost);
      set(enginePan.pan, 0.45 - 0.6 * range(t, T.fight + 0.5, T.capture), 0.1);
      set(engine.gain, 0.032 * effort, 0.015);
      set(engineBand.frequency, 650 + 1250 * held - 700 * range(t, T.shipLost, T.capture));
      const drive = 2 ** (1.15 * held - 1.6 * range(t, T.shipLost + 0.2, T.shipLost + 2.1));
      strainers.forEach((o, i) => set(o.frequency, strainBase[i] * drive * (1 + 0.012 * Math.sin(t * 23 + i)), 0.04));
      set(strainLp.frequency, 260 + 520 * held);
      set(strain.gain, 0.021 * Math.min(effort, 2.7), 0.03);
      set(buzz.gain, 0.075 * (1 - shipLamps(t)), 0.008);
      while (cried < cries.length && t >= cries[cried]) {
        const k = cried / (cries.length - 1);
        if (t < T.vanish) cry(now, k, 0.35 - 0.6 * k);
        cried++;
      }
      // The signal, there from the first tug, climbing with the ship's fall, and gone with it.
      const climb = range(t, T.budge, T.vanish);
      const says = SIGNAL.STEPS[Math.floor(t / SIGNAL.SECONDS) % SIGNAL.STEPS.length] === '1';
      signalVoices.forEach((o, i) => set(o.frequency, (i ? 659.3 : 329.6) * 2 ** (2 * climb ** 1.6), 0.05));
      set(signal.gain, t < T.vanish && says ? 0.05 * climb ** 0.7 : 0, 0.018);
      // Accretion sparks: more and more, across the field.
      if (born && dt > 0) {
        const rate = 5 + 45 * grow + 90 * plunge;
        let n = rate * dt;
        while (n > 0) {
          if (Math.random() < n) {
            const f = 900 + Math.random() * 4200;
            burst(now + Math.random() * dt, 0.012 + Math.random() * 0.03, { from: f, to: f * 0.6, q: 4, vol: 0.012 + 0.025 * Math.random() * (0.5 + grow), pan: Math.random() * 2 - 1, wet: 0.3 });
          }
          n -= 1;
        }
      }
    },

    stop() {
      if (stopped) return;
      stopped = true;
      // Stopped short of the horizon (TitleScreen's watchdog): the picture has gone, so the beds go too.
      if (!cut) cutBeds(c.currentTime);
      // The impact's tail rings for about four seconds after the horizon.
      const end = c.currentTime + 5;
      master.gain.setTargetAtTime(0, end - 0.5, 0.15);
      for (const n of nodes) n.stop(end);
      window.setTimeout(() => master.disconnect(), 5200);
    },
  };
}
