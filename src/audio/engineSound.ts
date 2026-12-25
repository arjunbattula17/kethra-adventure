import * as THREE from 'three';
import { AudioSystem } from './AudioSystem';
import { synthesize } from './engineSynth';
import type { EngineSamples } from './engineSynth';
import { ENGINE_SOUND } from '../content/tuning';
import { PORTALS } from '../ship/interior/shipLayout';
import type { ZoneId } from '../ship/interior/shipLayout';
import type { EngineRoom } from '../ship/zones/engines';

/**
 * The two engines heard (DECISIONS D-58): each from where it stands, round a corner or through a
 * doorway as well as beside it. Every piston's landing, clank and vent is played as it happens, off
 * the same clock that moves the pistons (ship/zones/engine/clock.ts), over a turbine's low drone and
 * the hum of the containment rings, with a whine of rising pressure that each heavy landing cuts off.
 *
 * In its own room an engine is all round you. A doorway away it is muffled, two away more so, and by
 * the Commons it is gone: how many doorways lie between decides how much of the top is taken off,
 * and distance how loud it is. The two run out of step (ENGINE.OFFSET), so between them in the hold
 * they beat like a heart.
 *
 * On the effects bus, so the volume sliders and the sound button apply. An engine out of earshot has
 * no nodes at all.
 */

/** How many doorways lie between a zone and each engine's room. */
function doorways(from: ZoneId): Map<ZoneId, number> {
  const steps = new Map<ZoneId, number>([[from, 0]]);
  const queue: ZoneId[] = [from];
  while (queue.length) {
    const zone = queue.shift()!;
    for (const p of PORTALS) {
      // A shut door is not a way for sound; the engines are not behind any.
      if (p.kind !== 'open' && p.kind !== 'wide') continue;
      const next = p.low === zone ? p.high : p.high === zone ? p.low : null;
      if (next && !steps.has(next)) {
        steps.set(next, steps.get(zone)! + 1);
        queue.push(next);
      }
    }
  }
  return steps;
}

type Samples = Record<keyof EngineSamples, AudioBuffer>;
let samples: Samples | null = null;
let asked = false;

/**
 * Has the one-off sounds worked out, once for the session, off the page's thread: nearly six seconds of
 * sound, sample by sample, is a tenth of a second's work here and several times that on a slow laptop, too
 * much for the frame in which the player first comes near an engine. Until they come, an engine is its
 * drone alone.
 */
function makeSamples(ctx: AudioContext): void {
  if (asked) return;
  asked = true;
  const keep = (made: EngineSamples) => {
    const buffers = {} as Samples;
    for (const key of Object.keys(made) as (keyof EngineSamples)[]) {
      const buffer = ctx.createBuffer(1, made[key].length, ctx.sampleRate);
      buffer.getChannelData(0).set(made[key]);
      buffers[key] = buffer;
    }
    samples = buffers;
  };
  try {
    const worker = new Worker(new URL('./engineSynth.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<EngineSamples>) => {
      worker.terminate();
      keep(e.data);
    };
    // No worker to be had: here, then.
    worker.onerror = () => {
      worker.terminate();
      keep(synthesize(ctx.sampleRate));
    };
    worker.postMessage(ctx.sampleRate);
  } catch {
    keep(synthesize(ctx.sampleRate));
  }
}

interface Voice {
  room: EngineRoom;
  steps: Map<ZoneId, number>;
  nodes: null | {
    /** Everything the engine says goes in here... */
    mix: GainNode;
    /** ...through the walls... */
    walls: BiquadFilterNode;
    level: GainNode;
    whine: OscillatorNode;
    whineGain: GainNode;
    hum: GainNode;
    sources: AudioScheduledSourceNode[];
  };
}

const _at = new THREE.Vector3();
const _look = new THREE.Vector3();

export class EngineSounds {
  private readonly voices: Voice[];
  private disposed = false;

  constructor(engines: { port: EngineRoom; stbd: EngineRoom }) {
    // With sound already on (New game), while the opening plays: long before the player is near an engine.
    if (AudioSystem.running()) makeSamples(AudioSystem.effectsOutput()!.ctx);
    this.voices = [
      { room: engines.port, steps: doorways('portEngine'), nodes: null },
      { room: engines.stbd, steps: doorways('stbdEngine'), nodes: null },
    ];
    for (const v of this.voices) {
      v.room.heard = {
        top: (k) => this.play(v, 'clank', (k === 3 ? 0.3 : 0.17) * v.room.clock.power, 0.94 + k * 0.045),
        land: (k) => {
          const { power } = v.room.clock;
          // Idling, a piston only settles: a soft low knock and hardly a breath of steam.
          this.play(v, k === 3 ? 'slam' : 'thud', (k === 3 ? 1 : 0.5) * (0.34 + 0.66 * power), 0.97 + k * 0.02 - 0.16 * (1 - power));
          this.play(v, 'hiss', (k === 3 ? 0.34 : 0.2) * (0.12 + 0.88 * power), 0.92 + ((k * 7) % 4) * 0.06, 0.03);
        },
        release: () => this.play(v, 'roar', 0.95, 1),
      };
    }
  }

  /** Once a frame: `camera` is the listener, `here` the zone it is in. */
  update(camera: THREE.Camera, here: ZoneId): void {
    if (this.disposed) return;
    const out = AudioSystem.running() ? AudioSystem.effectsOutput() : null;
    if (!out) return;
    const { ctx, bus } = out;
    makeSamples(ctx);
    const now = ctx.currentTime;
    let any = false;
    for (const v of this.voices) {
      const steps = v.steps.get(here) ?? 99;
      const heard = steps < ENGINE_SOUND.WALLS.length;
      if (heard && !v.nodes) this.start(ctx, bus, v);
      if (!v.nodes) continue;
      if (!heard) {
        this.stop(ctx, v);
        continue;
      }
      any = true;
      const { cutoff, gain } = ENGINE_SOUND.WALLS[steps];
      const { walls, level, whine, whineGain, hum } = v.nodes;
      const { clock } = v.room;
      walls.frequency.setTargetAtTime(cutoff, now, 0.12);
      level.gain.setTargetAtTime(gain * ENGINE_SOUND.LEVEL, now, 0.12);
      // The whine climbs through each cycle and is cut as the last piston lands. Should the frames stop
      // (a panel opened), it fades by itself rather than hang on one note.
      const build = clock.pressure;
      whine.frequency.setTargetAtTime(150 + 430 * build * build + 60 * clock.power, now, 0.03);
      whineGain.gain.cancelScheduledValues(now);
      whineGain.gain.setTargetAtTime(0.05 * build ** 2.2 * clock.power, now, build < 0.06 ? 0.012 : 0.05);
      whineGain.gain.setTargetAtTime(0, now + 0.2, 0.08);
      hum.gain.setTargetAtTime((0.35 + 0.65 * clock.power) * (0.8 + 0.4 * Math.min(1, clock.flare())), now, 0.05);
    }
    if (!any) return;
    camera.getWorldPosition(_at);
    camera.getWorldDirection(_look);
    const ear = ctx.listener;
    if (ear.positionX) {
      ear.positionX.setTargetAtTime(_at.x, now, 0.02);
      ear.positionY.setTargetAtTime(_at.y, now, 0.02);
      ear.positionZ.setTargetAtTime(_at.z, now, 0.02);
      ear.forwardX.setTargetAtTime(_look.x, now, 0.02);
      ear.forwardY.setTargetAtTime(_look.y, now, 0.02);
      ear.forwardZ.setTargetAtTime(_look.z, now, 0.02);
    } else {
      // Firefox has only the older calls.
      ear.setPosition(_at.x, _at.y, _at.z);
      ear.setOrientation(_look.x, _look.y, _look.z, 0, 1, 0);
    }
  }

  /** What is sounding: for the tools in tools/. */
  probe(): { side: number; on: boolean; cutoff: number; level: number }[] {
    return this.voices.map((v) => ({ side: v.room.side, on: v.nodes !== null, cutoff: v.nodes?.walls.frequency.value ?? 0, level: v.nodes?.level.gain.value ?? 0 }));
  }

  private start(ctx: AudioContext, bus: GainNode, v: Voice): void {
    const mix = ctx.createGain();
    const walls = ctx.createBiquadFilter();
    walls.type = 'lowpass';
    walls.Q.value = 0.4;
    walls.frequency.value = 300;
    const pan = ctx.createPanner();
    pan.panningModel = 'equalpower';
    pan.distanceModel = 'inverse';
    // Full strength within a few metres of the drive's middle: in its own room it is everywhere.
    pan.refDistance = 7;
    pan.rolloffFactor = 1.1;
    pan.maxDistance = 80;
    const { x, y, z } = v.room.centre;
    pan.positionX.value = x;
    pan.positionY.value = y;
    pan.positionZ.value = z;
    const level = ctx.createGain();
    level.gain.value = 0;
    mix.connect(walls);
    walls.connect(pan);
    pan.connect(level);
    level.connect(bus);

    const sources: AudioScheduledSourceNode[] = [];
    const tone = (type: OscillatorType, hz: number, gain: number, to: AudioNode, cut?: number) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = hz;
      const g = ctx.createGain();
      g.gain.value = gain;
      if (cut) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = cut;
        osc.connect(f);
        f.connect(g);
      } else osc.connect(g);
      g.connect(to);
      osc.start();
      sources.push(osc);
      return { osc, g };
    };
    // The turbine: two low notes a fraction apart, beating slowly, and a wash of air through it.
    const tune = v.room.side < 0 ? 1 : 1.03;
    const hum = ctx.createGain();
    hum.connect(mix);
    tone('sawtooth', 41.2 * tune, 0.12, hum, 130);
    tone('sawtooth', 41.75 * tune, 0.12, hum, 130);
    tone('triangle', 82.6 * tune, 0.035, hum);
    // The rings: a cleaner note over it, wavering.
    tone('sine', 220 * tune, 0.017, hum);
    tone('sine', 221.4 * tune, 0.017, hum);
    tone('sine', 329.8 * tune, 0.007, hum);
    const { osc: whine, g: whineGain } = tone('sawtooth', 200, 0, mix, 1500);
    v.nodes = { mix, walls, level, whine, whineGain, hum, sources };
  }

  private play(v: Voice, key: keyof EngineSamples, gain: number, rate: number, after = 0): void {
    if (!v.nodes || !samples || gain < 0.01) return;
    const { mix } = v.nodes;
    const ctx = mix.context as AudioContext;
    const source = ctx.createBufferSource();
    source.buffer = samples[key];
    source.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain * ENGINE_SOUND.STROKE;
    source.connect(g);
    g.connect(mix);
    source.start(ctx.currentTime + after);
  }

  private stop(ctx: AudioContext, v: Voice): void {
    const nodes = v.nodes;
    if (!nodes) return;
    v.nodes = null;
    const now = ctx.currentTime;
    nodes.level.gain.cancelScheduledValues(now);
    nodes.level.gain.setTargetAtTime(0, now, 0.1);
    for (const s of nodes.sources) s.stop(now + 0.7);
    // Out of the graph once it is silent.
    window.setTimeout(() => nodes.level.disconnect(), 900);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const out = AudioSystem.effectsOutput();
    for (const v of this.voices) {
      v.room.heard = {};
      if (out) this.stop(out.ctx, v);
    }
  }
}
