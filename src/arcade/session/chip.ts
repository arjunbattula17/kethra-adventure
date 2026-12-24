import { AudioSystem } from '../../audio/AudioSystem';

/**
 * OFF-WATCH's sound (DECISIONS D-55): chip-style square, triangle and noise voices made with Web
 * Audio, effects on the game's effects bus and the music on the arcade's own bus (AudioSystem), so
 * both sliders apply. The four tunes are a few bars each, written here for this cabinet.
 */
type Wave = OscillatorType;

function out() {
  return AudioSystem.arcadeOutput();
}

function tone(freq: number, start: number, dur: number, type: Wave, vol: number, toMusic = false, slideTo = 0): void {
  const o = out();
  if (!o) return;
  const { ctx } = o;
  const t0 = Math.max(ctx.currentTime, start);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.005);
  gain.gain.setValueAtTime(vol, t0 + Math.max(0.006, dur * 0.7));
  gain.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
  osc.connect(gain);
  gain.connect(toMusic ? o.music : o.effects);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function noise(start: number, dur: number, vol: number, cutoff: number, falling = true): void {
  const o = out();
  if (!o) return;
  const { ctx } = o;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    // Chip noise: held for a few samples at a time, so it crunches rather than hisses.
    let v = 0;
    for (let i = 0; i < d.length; i++) {
      if (i % 6 === 0) v = Math.random() * 2 - 1;
      d[i] = v;
    }
  }
  const t0 = Math.max(ctx.currentTime, start);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(cutoff, t0);
  if (falling) f.frequency.exponentialRampToValueAtTime(Math.max(80, cutoff * 0.15), t0 + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
  src.connect(f);
  f.connect(gain);
  gain.connect(o.effects);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

const now = () => out()?.ctx.currentTime ?? 0;

/** Note name to frequency: 'A4' is 440, sharps as 'C#5'. */
const SEMI: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
function freqOf(name: string): number {
  const m = /^([A-G])(#?)(\d)$/.exec(name);
  if (!m) return 0;
  const n = SEMI[m[1]] + (m[2] ? 1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * Math.pow(2, n / 12);
}

export type TuneId = 'menu' | 'perimeter' | 'hull' | 'cargo';

interface Tune {
  bpm: number;
  lead: string;
  bass: string;
}

/** Eighth notes; '.' a rest, '-' holds the last note. Bars are separated by '|' for reading only. */
const TUNES: Record<TuneId, Tune> = {
  menu: {
    bpm: 104,
    lead: 'A4 . C5 E5 . D5 C5 . | G4 . A4 C5 . E5 D5 . | A4 . C5 E5 . G5 E5 D5 | C5 . D5 . A4 - - .',
    bass: 'A2 - - - A2 - - - | F2 - - - F2 - - - | C3 - - - C3 - - - | G2 - - - E2 - - -',
  },
  perimeter: {
    bpm: 150,
    lead: 'E5 . E5 G5 . E5 D5 . | B4 . D5 E5 . . . . | E5 . G5 A5 . G5 E5 . | D5 . B4 . D5 - E5 .',
    bass: 'E2 E3 E2 E3 E2 E3 E2 E3 | C2 C3 C2 C3 C2 C3 C2 C3 | D2 D3 D2 D3 D2 D3 D2 D3 | B1 B2 B1 B2 B1 B2 D2 D3',
  },
  hull: {
    bpm: 132,
    lead: 'C5 . E5 . G5 . E5 . | F5 . A5 . G5 E5 C5 . | D5 . F5 . A5 . G5 . | E5 . D5 . C5 - - .',
    bass: 'C3 . G2 . C3 . G2 . | F2 . C3 . F2 . C3 . | G2 . D3 . G2 . D3 . | C3 . G2 . C3 . . .',
  },
  cargo: {
    bpm: 92,
    lead: 'A4 - . C5 . . E5 - | D5 - . . C5 . . . | F4 - . A4 . . C5 - | B4 - . . G4 . . .',
    bass: 'A2 - - - - - - - | F2 - - - - - - - | D2 - - - - - - - | E2 - - - - - - -',
  },
};

interface Voice {
  notes: { f: number; len: number }[];
}

function parse(line: string): Voice {
  const steps = line.replace(/\|/g, ' ').trim().split(/\s+/);
  const notes: { f: number; len: number }[] = [];
  for (const s of steps) {
    if (s === '-' && notes.length) notes[notes.length - 1].len++;
    else notes.push({ f: s === '.' || s === '-' ? 0 : freqOf(s), len: 1 });
  }
  return { notes };
}

/** The tune playing: scheduled a quarter of a second ahead from a timer, looped. */
class Player {
  private id: TuneId | null = null;
  private timer: number | null = null;
  private voices: { v: Voice; type: Wave; vol: number; i: number; at: number }[] = [];
  private step = 0;

  play(id: TuneId | null): void {
    if (id === this.id) return;
    this.stop();
    this.id = id;
    if (!id || !out()) return;
    const tune = TUNES[id];
    this.step = 60 / tune.bpm / 2;
    const start = now() + 0.08;
    this.voices = [
      { v: parse(tune.lead), type: 'square', vol: 0.028, i: 0, at: start },
      { v: parse(tune.bass), type: 'triangle', vol: 0.07, i: 0, at: start },
    ];
    this.timer = window.setInterval(() => this.schedule(), 60);
    this.schedule();
  }

  private schedule(): void {
    const horizon = now() + 0.25;
    for (const voice of this.voices) {
      while (voice.at < horizon) {
        const n = voice.v.notes[voice.i];
        const len = n.len * this.step;
        if (n.f) tone(n.f, voice.at, len * 0.92, voice.type, voice.vol, true);
        voice.at += len;
        voice.i = (voice.i + 1) % voice.v.notes.length;
      }
    }
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.id = null;
  }
}

const player = new Player();

export const Chip = {
  music(id: TuneId | null): void {
    player.play(id);
  },
  /** Menu cursor moved. */
  blip(): void {
    tone(880, now(), 0.04, 'square', 0.03);
  },
  confirm(): void {
    const t = now();
    tone(660, t, 0.06, 'square', 0.035);
    tone(990, t + 0.06, 0.1, 'square', 0.035);
  },
  back(): void {
    const t = now();
    tone(660, t, 0.06, 'square', 0.03);
    tone(440, t + 0.06, 0.08, 'square', 0.03);
  },
  deny(): void {
    tone(140, now(), 0.12, 'square', 0.03);
  },
  crtOn(): void {
    const t = now();
    noise(t, 0.12, 0.05, 5000);
    tone(60, t, 0.35, 'sawtooth', 0.025, false, 15000);
  },
  crtOff(): void {
    const t = now();
    tone(9000, t, 0.3, 'sine', 0.01, false, 200);
    noise(t + 0.05, 0.18, 0.04, 2500);
  },
  shoot(): void {
    tone(1400, now(), 0.07, 'square', 0.02, false, 500);
  },
  crack(): void {
    noise(now(), 0.12, 0.08, 3000);
  },
  split(): void {
    noise(now(), 0.2, 0.09, 1800);
    tone(200, now(), 0.12, 'triangle', 0.05, false, 90);
  },
  segmentHit(): void {
    tone(180, now(), 0.18, 'square', 0.04, false, 70);
    noise(now(), 0.15, 0.06, 900);
  },
  segmentBreak(): void {
    const t = now();
    tone(300, t, 0.08, 'square', 0.04);
    tone(220, t + 0.09, 0.08, 'square', 0.04);
    tone(150, t + 0.18, 0.2, 'square', 0.04, false, 60);
  },
  repair(): void {
    const t = now();
    [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.06, 0.1, 'square', 0.03));
  },
  wave(): void {
    const t = now();
    tone(440, t, 0.08, 'square', 0.03);
    tone(660, t + 0.09, 0.14, 'square', 0.03);
  },
  bounce(): void {
    tone(520, now(), 0.04, 'square', 0.025);
  },
  plate(kind: 'corroded' | 'armoured' | 'crack' | 'conduit' | 'bolted'): void {
    if (kind === 'bolted') tone(1200, now(), 0.05, 'triangle', 0.04);
    else if (kind === 'crack') tone(300, now(), 0.06, 'square', 0.03);
    else if (kind === 'conduit') {
      noise(now(), 0.1, 0.05, 6000, false);
      tone(1800, now(), 0.08, 'square', 0.02, false, 700);
    } else noise(now(), 0.08, 0.06, kind === 'armoured' ? 1400 : 2600);
  },
  lose(): void {
    tone(400, now(), 0.4, 'square', 0.035, false, 80);
  },
  stageClear(): void {
    const t = now();
    [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.08, 0.12, 'square', 0.03));
  },
  slide(): void {
    noise(now(), 0.14, 0.035, 700, false);
  },
  stop(): void {
    tone(90, now(), 0.08, 'triangle', 0.08);
  },
  solved(): void {
    const t = now();
    [392, 523, 659, 784].forEach((f, i) => tone(f, t + i * 0.09, 0.16, 'square', 0.03));
  },
  gameOver(): void {
    const t = now();
    [392, 330, 262, 196].forEach((f, i) => tone(f, t + i * 0.16, 0.2, 'square', 0.035));
  },
  tick(): void {
    tone(1320, now(), 0.025, 'square', 0.02);
  },
};
