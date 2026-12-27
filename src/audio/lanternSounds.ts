import { AudioSystem } from './AudioSystem';
import { LANTERN } from '../content/tuning';

/**
 * The sounds of ORION's Lantern: a faint hum while it is about, a breath of air as it sets off or turns,
 * and two soft notes as it speaks or is asked something. Synthesized like the rest of the game's sound (no
 * files), on the effects bus, so the volume sliders and the sound button apply.
 *
 * Nothing is made while it plays. A handful of voices are built once, the first time a sound is
 * wanted with the audio running, and left running silent; a sound is an envelope written onto the
 * next voice in turn. Every voice goes out through one gain and one pan, set each frame from
 * where the Lantern is relative to the listener, so it is heard where it is and fades with
 * distance.
 */

const NOISE_VOICES = 3;
const TONE_VOICES = 2;
const SILENT = 0.0001;

interface NoiseVoice {
  filter: BiquadFilterNode;
  gain: GainNode;
}

interface ToneVoice {
  osc: OscillatorNode;
  gain: GainNode;
}

export class LanternSounds {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private pan: StereoPannerNode | null = null;
  private hum: GainNode | null = null;
  private readonly noises: NoiseVoice[] = [];
  private readonly tones: ToneVoice[] = [];
  private readonly sources: AudioScheduledSourceNode[] = [];
  private noiseTurn = 0;
  private toneTurn = 0;
  private level = -1;
  private side = 0;
  private humming = false;

  /** The voices, built the first time one is wanted with the audio running. False while there is no sound to make. */
  private ready(): boolean {
    if (this.ctx) return true;
    if (!AudioSystem.running()) return false;
    const output = AudioSystem.effectsOutput();
    if (!output) return false;
    const { ctx, bus } = output;
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.pan = ctx.createStereoPanner();
    this.out.connect(this.pan);
    this.pan.connect(bus);

    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    for (let k = 0; k < NOISE_VOICES; k++) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.out);
      source.start(0, k * 0.31);
      this.sources.push(source);
      this.noises.push({ filter, gain });
    }
    for (let k = 0; k <= TONE_VOICES; k++) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain);
      gain.connect(this.out);
      osc.start();
      this.sources.push(osc);
      if (k < TONE_VOICES) this.tones.push({ osc, gain });
      else {
        // The hum: D2, with the game's other tones in A minor pentatonic.
        osc.frequency.value = 73.42;
        this.hum = gain;
      }
    }
    return true;
  }

  /** A burst of filtered noise on the next noise voice, `at` seconds from now. */
  private burst(from: number, to: number, q: number, volume: number, seconds: number, at = 0): void {
    const voice = this.noises[this.noiseTurn++ % NOISE_VOICES];
    const t0 = this.ctx!.currentTime + at;
    voice.filter.Q.setValueAtTime(q, t0);
    voice.filter.frequency.cancelScheduledValues(t0);
    voice.filter.frequency.setValueAtTime(from, t0);
    voice.filter.frequency.exponentialRampToValueAtTime(to, t0 + seconds);
    voice.gain.gain.cancelScheduledValues(t0);
    voice.gain.gain.setValueAtTime(SILENT, t0);
    voice.gain.gain.linearRampToValueAtTime(volume, t0 + 0.004);
    voice.gain.gain.exponentialRampToValueAtTime(SILENT, t0 + 0.004 + seconds);
    voice.gain.gain.setValueAtTime(0, t0 + 0.01 + seconds);
  }

  /** A tone that slides from one pitch to another on the next tone voice, `at` seconds from now. */
  private sweep(from: number, to: number, type: OscillatorType, volume: number, seconds: number, at = 0): void {
    const voice = this.tones[this.toneTurn++ % TONE_VOICES];
    const t0 = this.ctx!.currentTime + at;
    voice.osc.type = type;
    voice.osc.frequency.cancelScheduledValues(t0);
    voice.osc.frequency.setValueAtTime(from, t0);
    voice.osc.frequency.exponentialRampToValueAtTime(to, t0 + seconds);
    voice.gain.gain.cancelScheduledValues(t0);
    voice.gain.gain.setValueAtTime(SILENT, t0);
    voice.gain.gain.linearRampToValueAtTime(volume, t0 + Math.min(0.03, seconds * 0.3));
    voice.gain.gain.exponentialRampToValueAtTime(SILENT, t0 + seconds);
    voice.gain.gain.setValueAtTime(0, t0 + seconds + 0.01);
  }

  /**
   * Where the Lantern is from the listener: `distance` metres off, and `side` from -1 (hard to the
   * listener's left) to 1. `awake` lets the hum be heard.
   */
  place(distance: number, side: number, awake: boolean): void {
    if (!this.ready()) return;
    const s = LANTERN.SOUND;
    const level = distance >= s.HEAR_FAR ? 0 : (1 / (1 + (distance / s.HEAR_HALF) ** 2)) * Math.min(1, (s.HEAR_FAR - distance) / 4);
    const now = this.ctx!.currentTime;
    if (Math.abs(level - this.level) > 0.01) {
      this.level = level;
      this.out!.gain.setTargetAtTime(level, now, 0.08);
    }
    if (Math.abs(side - this.side) > 0.02) {
      this.side = side;
      this.pan!.pan.setTargetAtTime(side * s.PAN, now, 0.08);
    }
    if (awake !== this.humming) {
      this.humming = awake;
      this.hum!.gain.setTargetAtTime(awake ? s.HUM : 0, now, 0.6);
    }
  }

  /** It sets off, or comes round: a short breath of air. */
  puff(): void {
    if (!this.ready()) return;
    this.burst(1500, 700, 1.4, LANTERN.SOUND.PUFF, 0.16);
  }

  /** It is waiting for somebody: one low note, in time with its light. */
  wait(): void {
    if (!this.ready()) return;
    this.sweep(440, 440, 'sine', LANTERN.SOUND.CHIRP * 0.55, 0.22);
  }

  /** It has been hailed, or is about to speak: two soft rising notes. */
  chirp(): void {
    if (!this.ready()) return;
    this.sweep(880, 880, 'sine', LANTERN.SOUND.CHIRP, 0.08);
    this.sweep(1174.66, 1174.66, 'sine', LANTERN.SOUND.CHIRP, 0.11, 0.09);
  }

  dispose(): void {
    for (const source of this.sources) {
      source.stop();
      source.disconnect();
    }
    this.out?.disconnect();
    this.pan?.disconnect();
    this.ctx = null;
  }
}
