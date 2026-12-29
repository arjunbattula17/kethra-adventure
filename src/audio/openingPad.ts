import { AudioSystem } from './AudioSystem';
import { OPENING, SIGNAL } from '../content/tuning';

/**
 * What is heard under the opening for as long as there is no track for it in public/music (Music.ts, `opening`): calm, and
 * hopeful. Four slow chords, each opening out of the one before, and a few high notes climbing over them. The last chord
 * comes as the eye turns to the right and does not come home: as the hole nears, it sinks, out of tune with itself, and goes
 * dark; and under it, so faint that it might be nothing, the story's signal says its phrase, over and over. The music is the
 * composer's: this only keeps their place, on the music's own slider, and goes the moment there is a track.
 */
export interface OpeningPad {
  stop(seconds: number): void;
}

/** When each chord begins, and its notes (Hz): F with its ninth, C over E, G with a sixth and a ninth, and A minor, left open. */
const LAST = OPENING.GLIDE + OPENING.LOOK * 0.4;
/** When it begins to sink, and by when it has, and how far (hundredths of a semitone). */
const SINKS = [LAST + 1.6, OPENING.GLIDE + OPENING.LOOK + OPENING.COMES] as const;
const DEPTH = 420;
const CHORDS = [
  [0, [87.31, 130.81, 196, 220, 261.63]],
  [LAST * 0.34, [82.41, 130.81, 196, 261.63, 329.63]],
  [LAST * 0.68, [98, 146.83, 220, 246.94, 293.66]],
  [LAST, [110, 164.81, 196, 246.94, 329.63]],
] as const;
/** The high notes: how far through the way to the last chord each falls, and what it is. */
const NOTES = [
  [0.15, 523.25], [0.24, 783.99], [0.41, 659.25], [0.5, 783.99], [0.57, 1046.5], [0.75, 1174.66], [0.86, 987.77], [1.05, 880], [1.16, 1318.51],
] as const;
const VOICE = 0.017;
const NOTE = 0.03;
const WHISPER = 0.0065;
/** Seconds between the signal's phrases. */
const REPEATS = 4.4;

/** From `at` seconds into the shot: a player whose first click comes late hears it from there. */
export function startOpeningPad(at: number): OpeningPad | null {
  const out = AudioSystem.musicOutput();
  if (!out || !AudioSystem.running()) return null;
  const { ctx: c, bus } = out;
  /** When something `t` seconds into the shot is, on the sound's own clock. */
  const when = (t: number) => c.currentTime + 0.02 + Math.max(0, t - at);
  const sources: OscillatorNode[] = [];

  const all = c.createGain();
  all.gain.setValueAtTime(0.0001, c.currentTime);
  all.gain.linearRampToValueAtTime(1, c.currentTime + 2.6);
  all.connect(bus);
  // It opens as the black lifts.
  const air = c.createBiquadFilter();
  air.type = 'lowpass';
  air.Q.value = 0.3;
  air.frequency.setValueAtTime(420, c.currentTime);
  air.frequency.linearRampToValueAtTime(1500, c.currentTime + 5);
  air.frequency.setValueAtTime(1500, Math.max(c.currentTime + 5, when(SINKS[0])));
  air.frequency.exponentialRampToValueAtTime(260, Math.max(c.currentTime + 6, when(SINKS[1])));
  air.connect(all);
  // Room round it: two echoes, one to each side.
  const echo = c.createGain();
  for (const [seconds, side] of [[0.46, -0.5], [0.69, 0.5]] as const) {
    const delay = c.createDelay(1);
    delay.delayTime.value = seconds;
    const again = c.createGain();
    again.gain.value = 0.42;
    const pan = c.createStereoPanner();
    pan.pan.value = side;
    echo.connect(delay);
    delay.connect(again).connect(delay);
    delay.connect(pan).connect(all);
  }

  const voice = (freq: number, type: OscillatorType, from: number, to: AudioNode, cents = 0) => {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.setValueAtTime(cents, c.currentTime);
    o.detune.setValueAtTime(cents, when(SINKS[0]));
    o.detune.linearRampToValueAtTime(cents * 3 - DEPTH, when(SINKS[1]) + 0.05);
    const g = c.createGain();
    g.gain.setValueAtTime(0, c.currentTime);
    o.connect(g).connect(to);
    o.start(from);
    sources.push(o);
    return { o, g };
  };

  CHORDS.forEach(([begins, notes], i) => {
    const ends = CHORDS[i + 1]?.[0] ?? Infinity;
    if (ends + 2 < at) return;
    notes.forEach((freq, k) => {
      for (const cents of [-6, 5]) {
        const { o, g } = voice(freq, k === 0 ? 'sine' : 'triangle', when(begins), air, cents);
        const much = VOICE * (k === 0 ? 1.9 : 1 - k * 0.08);
        // Slowly in, and not gone until the next has come.
        g.gain.setTargetAtTime(much, when(begins), 0.75);
        if (ends === Infinity) continue;
        g.gain.setTargetAtTime(0, when(ends + 0.3), 0.8);
        o.stop(when(ends + 5.5));
      }
    });
  });
  for (const [share, freq] of NOTES) {
    const begins = share * LAST;
    if (begins < at) continue;
    for (const [times, much] of [[1, NOTE], [2.76, NOTE * 0.12]] as const) {
      const { o, g } = voice(freq * times, 'sine', when(begins), all);
      g.connect(echo);
      g.gain.setValueAtTime(0, when(begins));
      g.gain.linearRampToValueAtTime(much, when(begins) + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0002, when(begins) + 2.6);
      o.stop(when(begins) + 2.8);
    }
  }
  // The signal: two voices an octave apart, as it is heard aboard (audio/shipSounds.ts), from a very long way off.
  const said = c.createGain();
  said.gain.value = 0;
  said.connect(all);
  said.connect(echo);
  for (const [freq, much] of [[659.3, 1], [1318.5, 0.35]] as const) voice(freq, 'sine', when(LAST), said).g.gain.setValueAtTime(much, c.currentTime);
  for (let begins = LAST + 0.5; begins < OPENING.LONGEST; begins += REPEATS) {
    if (begins < at) continue;
    [...SIGNAL.STEPS].forEach((step, i) => said.gain.setTargetAtTime(step === '1' ? WHISPER : 0, when(begins + i * SIGNAL.SECONDS), 0.02));
    said.gain.setTargetAtTime(0, when(begins + SIGNAL.STEPS.length * SIGNAL.SECONDS), 0.02);
  }

  let stopped = false;
  return {
    stop(seconds) {
      if (stopped) return;
      stopped = true;
      const now = c.currentTime;
      all.gain.cancelScheduledValues(now);
      all.gain.setValueAtTime(all.gain.value, now);
      all.gain.linearRampToValueAtTime(0, now + seconds);
      for (const o of sources) {
        try {
          o.stop(now + seconds + 0.1);
        } catch {
          // It has rung out by itself.
        }
      }
      window.setTimeout(() => all.disconnect(), (seconds + 0.4) * 1000);
    },
  };
}
