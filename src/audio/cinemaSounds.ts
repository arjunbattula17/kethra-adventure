import { openRig } from './cinemaRig';

/**
 * The cutscenes' sounds, one call a beat: each scene plays them on its own clock's cues, so the hit is
 * heard on the frame it is seen. Synthesized like everything else in the game, no files.
 */
const between = (a: number, b: number) => a + Math.random() * (b - a);

export const CinemaSounds = {
  // ---- the asteroid strike
  /** Something large, close: the hull starts to hum before anything is seen. */
  approach(seconds: number): void {
    const r = openRig(seconds + 1);
    r?.tone({ seconds, from: 31, to: 46, vol: 0.24, attack: seconds * 0.9 });
    r?.noise({ seconds, from: 70, to: 340, low: true, type: 'lowpass', vol: 0.26, attack: seconds * 0.95, wet: 0.3 });
  },
  /** The hit: a crack, the drop, the hull ringing, and what it shakes loose. `pan` is the side it comes from. */
  impact(pan: number): void {
    const r = openRig(8);
    if (!r) return;
    r.noise({ seconds: 0.09, from: 5200, to: 1800, type: 'highpass', vol: 0.3, pan });
    r.noise({ seconds: 1.5, from: 2600, to: 110, type: 'lowpass', vol: 0.62, tear: true, pan: pan * 0.7, panTo: 0, wet: 0.9 });
    r.tone({ seconds: 2.6, from: 118, to: 27, slide: 0.35, vol: 0.75, wet: 0.7 });
    r.tone({ seconds: 0.7, from: 64, to: 38, type: 'triangle', vol: 0.4 });
    // The hull as a bell: inharmonic, and a long time dying.
    for (const [f, v, s] of [[143, 0.07, 3.4], [211, 0.05, 2.8], [347, 0.035, 2.2], [562, 0.02, 1.5]]) r.tone({ seconds: s, from: f * 1.03, to: f, slide: 0.1, type: 'triangle', vol: v, pan: pan * 0.5, wet: 0.9 });
    for (let i = 0; i < 14; i++) r.noise({ at: 0.12 + between(0, 1.5), seconds: between(0.03, 0.12), from: between(900, 4200), q: 5, vol: between(0.015, 0.06), pan: between(-1, 1), wet: 0.4 });
  },
  /** Steel taking up a new shape, some way off. */
  groan(pan = 0, vol = 0.09): void {
    const r = openRig(5, 1.6);
    r?.tone({ seconds: 2.4, from: 74, to: 52, type: 'sawtooth', vol: vol * 0.35, attack: 0.5, pan, wet: 1.2, shake: [38, 5.3] });
    r?.tone({ seconds: 2.1, from: 113, to: 88, type: 'triangle', vol, attack: 0.6, pan, wet: 1.4, shake: [55, 3.1] });
  },
  /** The drives and the vents running down, `seconds` long, to nothing. */
  windDown(seconds: number): void {
    const r = openRig(seconds + 3);
    r?.tone({ seconds, from: 196, to: 24, slide: 0.95, type: 'sawtooth', vol: 0.045, hold: 0.3, wet: 0.5 });
    r?.tone({ seconds, from: 98, to: 20, slide: 0.95, type: 'triangle', vol: 0.12, hold: 0.3 });
    r?.noise({ seconds, from: 1900, to: 90, type: 'lowpass', vol: 0.06, attack: 0.02, wet: 0.4 });
  },
  /** A broken cable spitting: a few cracks close together. */
  spit(pan: number, strength: number): void {
    const r = openRig(2, 3);
    if (!r) return;
    const n = 3 + Math.round(strength * 4);
    for (let i = 0; i < n; i++) r.noise({ at: between(0, 0.22), seconds: between(0.015, 0.06), from: between(2400, 6800), type: 'highpass', vol: between(0.03, 0.09) * strength, pan, wet: 0.25 });
    r.tone({ seconds: 0.16, from: 104, type: 'sawtooth', vol: 0.03 * strength, pan });
  },

  // ---- every light returning
  /** One row of breakers thrown: a heavy relay, and the hum it lets through. `k` runs 0 to 1 over the rows. */
  breaker(k: number, pan: number): void {
    const r = openRig(3, 2.2);
    r?.noise({ seconds: 0.05, from: 1500, q: 1.6, vol: 0.2, pan, wet: 0.4 });
    r?.noise({ seconds: 0.16, from: 420, to: 140, type: 'lowpass', vol: 0.22, pan, wet: 0.5 });
    r?.tone({ seconds: 0.4, from: 78 + 26 * k, to: 60 + 22 * k, vol: 0.22, pan });
    r?.tone({ seconds: 1.1, from: 110 * (1 + k * 0.5), type: 'sawtooth', vol: 0.012, attack: 0.05, pan, wet: 0.5 });
  },
  /** The surge: everything in the ship climbing to one chord over `seconds`, and landing on it. */
  surge(seconds: number): void {
    const r = openRig(seconds + 6);
    if (!r) return;
    [55, 82.41, 110, 164.81].forEach((f, i) => r.tone({ seconds: seconds + 0.25, from: f * 0.5, to: f, slide: 0.95, type: 'sawtooth', vol: 0.03, attack: seconds * 0.9, detune: (i - 1.5) * 8, wet: 0.5 }));
    r.noise({ seconds: seconds + 0.1, from: 200, to: 5200, q: 1.2, vol: 0.1, attack: seconds * 0.95, wet: 0.5 });
    // It lands: the drop, and the chord opened out over it.
    r.tone({ at: seconds, seconds: 1.8, from: 92, to: 41, slide: 0.4, vol: 0.5, wet: 0.5 });
    r.noise({ at: seconds, seconds: 0.5, from: 3200, to: 260, type: 'lowpass', vol: 0.24, wet: 0.8 });
    for (const [i, f] of [220, 329.63, 440, 659.25].entries()) r.tone({ at: seconds + i * 0.035, seconds: 3.2, from: f, vol: 0.042, attack: 0.03, pan: (i - 1.5) * 0.35, wet: 0.9 });
  },
  /** A bank of lamps striking, further off as `k` goes to 1. */
  lampBank(k: number, pan: number): void {
    const r = openRig(3, 2 - 1.1 * k);
    r?.noise({ seconds: 0.07, from: 900 - 300 * k, q: 1.2, vol: 0.2, pan, wet: 0.5 + k });
    r?.tone({ seconds: 0.35, from: 70, to: 52, vol: 0.24, pan, wet: 0.4 + k });
  },

  // ---- the seats and the helm
  /** The chair's springs taking the weight, and its runners locking. */
  settle(): void {
    const r = openRig(2, 2);
    r?.noise({ seconds: 0.28, from: 340, to: 130, type: 'lowpass', vol: 0.12, attack: 0.05 });
    r?.tone({ seconds: 0.3, from: 82, to: 58, vol: 0.12 });
    r?.noise({ at: 0.24, seconds: 0.04, from: 1300, q: 2.4, vol: 0.09, wet: 0.2 });
  },
  /** One of the helm's screens waking: `i` 0 to 2, each a step up. */
  screen(i: number, pan: number): void {
    const r = openRig(3, 1.8);
    const f = [329.63, 440, 659.25][i] ?? 440;
    r?.noise({ seconds: 0.03, from: 2600, q: 2, vol: 0.06, pan });
    r?.tone({ seconds: 0.9, from: f, vol: 0.055, pan, wet: 0.6 });
    r?.tone({ at: 0.03, seconds: 0.5, from: f * 2.76, vol: 0.012, pan, wet: 0.6 });
  },
  /** The push toward the glass: a breath drawn in over `seconds`, the pane passing, and then no air to carry anything. */
  throughGlass(seconds: number): void {
    const r = openRig(seconds + 5);
    if (!r) return;
    r.noise({ seconds, from: 180, to: 2600, q: 0.9, vol: 0.16, attack: seconds * 0.97, wet: 0.3 });
    r.tone({ seconds, from: 41, to: 82, slide: 1, vol: 0.2, attack: seconds * 0.9 });
    r.tone({ at: seconds, seconds: 2.4, from: 74, to: 26, slide: 0.4, vol: 0.5, wet: 0.8 });
    r.noise({ at: seconds, seconds: 0.5, from: 1800, to: 120, type: 'lowpass', vol: 0.24, wet: 0.7 });
    for (const [i, f] of [1318.5, 1975.5, 2637].entries()) r.tone({ at: seconds + i * 0.02, seconds: 1.6, from: f, vol: 0.01, wet: 1.2, pan: (i - 1) * 0.5 });
  },

  // ---- outside
  /** The sky drawing breath before it goes white. */
  inhale(seconds: number): void {
    const r = openRig(seconds + 1, 1.8);
    r?.noise({ seconds, from: 260, to: 6200, q: 1.4, vol: 0.14, attack: seconds * 0.95, wet: 0.7 });
    r?.tone({ seconds, from: 140, to: 1320, slide: 1, vol: 0.03, attack: seconds * 0.9, wet: 0.5 });
  },
  /** The white sky: not a bang but a pressure, with a high ringing that outlasts it. */
  whiteSky(): void {
    const r = openRig(9);
    if (!r) return;
    r.tone({ seconds: 3.6, from: 96, to: 24, slide: 0.5, vol: 0.66, wet: 0.9 });
    r.noise({ seconds: 2.6, from: 3400, to: 90, type: 'lowpass', vol: 0.42, attack: 0.05, tear: true, wet: 1 });
    for (const [i, f] of [1760, 2349.3, 2637, 3520].entries()) r.tone({ at: 0.05, seconds: 4.2 + i * 0.4, from: f, vol: 0.013, attack: 0.4, pan: (i - 1.5) * 0.5, wet: 0.9 });
  },
  /** Emergency power finding its way along the hull, a relay at a time, for `seconds`. */
  relays(seconds: number): void {
    const r = openRig(seconds + 3);
    if (!r) return;
    r.tone({ seconds: seconds + 0.6, from: 55, to: 73.4, vol: 0.12, attack: 0.4, hold: 0.7 });
    r.tone({ seconds: seconds + 0.6, from: 110, to: 146.8, type: 'triangle', vol: 0.035, attack: 0.6, hold: 0.7, wet: 0.4 });
    const n = 11;
    for (let i = 0; i < n; i++) {
      // Slow, then quicker, then slow: the front's own pace (easeInOutSine).
      const at = (Math.acos(1 - (2 * (i + 0.5)) / n) / Math.PI) * seconds;
      r.noise({ at, seconds: 0.05, from: between(900, 1500), q: 2.6, vol: 0.11, pan: 0.7 - (1.4 * i) / n, wet: 0.5 });
      r.tone({ at, seconds: 0.18, from: 92, to: 66, vol: 0.1, pan: 0.7 - (1.4 * i) / n });
    }
  },
  /** An engine that catches and does not hold: weaker each time (`strength` 0 to 1). */
  cough(strength: number, pan: number): void {
    const r = openRig(3);
    r?.noise({ seconds: 0.36, from: 1700, to: 150, type: 'lowpass', vol: 0.34 * strength, tear: true, pan, wet: 0.7 });
    r?.tone({ seconds: 0.5, from: 88, to: 36, slide: 0.5, vol: 0.42 * strength, pan });
  },
  /** The main drives lighting, clean: a swell over `seconds` and a long roar going away to the right. */
  ignite(seconds: number): void {
    const r = openRig(seconds + 8);
    if (!r) return;
    r.noise({ seconds, from: 120, to: 1400, low: true, type: 'lowpass', vol: 0.4, attack: seconds * 0.9 });
    r.tone({ seconds, from: 36, to: 74, slide: 1, vol: 0.3, attack: seconds * 0.9 });
    r.tone({ at: seconds, seconds: 3.4, from: 104, to: 30, slide: 0.5, vol: 0.5, wet: 0.7 });
    r.noise({ at: seconds, seconds: 4.4, from: 2400, to: 130, type: 'lowpass', vol: 0.36, attack: 0.03, tear: true, pan: -0.1, panTo: 0.9, wet: 0.8 });
    for (const [i, f] of [220, 277.18, 329.63, 440].entries()) r.tone({ at: seconds + i * 0.04, seconds: 4.4, from: f, vol: 0.03, attack: 0.25, pan: (i - 1.5) * 0.4, wet: 1 });
  },
  /** The ship going from a standing start to a point of light. */
  leap(): void {
    const r = openRig(6);
    r?.tone({ seconds: 1.8, from: 220, to: 28, slide: 0.35, vol: 0.44, pan: 0.5, wet: 1 });
    r?.noise({ seconds: 0.9, from: 7000, to: 220, q: 0.8, vol: 0.24, pan: 0.2, panTo: 0.95, wet: 0.9 });
    for (const f of [880, 1318.5]) r?.tone({ at: 0.05, seconds: 2.8, from: f, vol: 0.016, pan: 0.5, wet: 1.2 });
  },
  /** One lamp's blink, a long way off, with nobody near to hear it. */
  distress(): void {
    const r = openRig(5);
    r?.tone({ seconds: 0.5, from: 587.33, vol: 0.026, attack: 0.02, wet: 1.4 });
    r?.tone({ seconds: 1.8, from: 73.4, vol: 0.07, attack: 0.1, wet: 0.8 });
  },
  /** A star gone behind something, for `seconds`: a held breath, two notes, and nothing in a hurry. */
  transit(seconds: number): void {
    const r = openRig(seconds + 3);
    r?.tone({ seconds, from: 73.42, vol: 0.13, attack: seconds * 0.4, hold: 0.6, wet: 0.4 });
    r?.tone({ seconds, from: 293.66, vol: 0.022, attack: seconds * 0.45, hold: 0.6, pan: -0.4, wet: 1 });
    r?.tone({ seconds, from: 440, vol: 0.018, attack: seconds * 0.5, hold: 0.6, pan: 0.4, wet: 1 });
    r?.noise({ seconds, from: 900, to: 2600, q: 2, vol: 0.016, attack: seconds * 0.5, wet: 0.9 });
  },
  /** Cold metal, turning. */
  hollow(): void {
    const r = openRig(9);
    r?.tone({ seconds: 6, from: 49, to: 43, vol: 0.16, attack: 1.6, hold: 0.5, wet: 0.7, shake: [16, 0.6] });
    r?.noise({ seconds: 6, from: 240, to: 170, q: 3, vol: 0.05, attack: 2, wet: 1 });
  },

  /** A mountain going by, close: more felt than heard, from one side of the eye to the other. `size` 0 to 1. */
  boulder(size: number, pan: number, panTo: number): void {
    const r = openRig(5);
    r?.noise({ seconds: 3.4, from: 210, to: 62, low: true, type: 'lowpass', vol: 0.2 + 0.24 * size, attack: 1.2, pan, panTo, wet: 0.35 });
    r?.tone({ seconds: 3, from: 52, to: 33, slide: 0.9, vol: 0.1 + 0.12 * size, attack: 1.1, pan });
    r?.noise({ seconds: 1.9, from: 900, to: 260, q: 0.8, vol: 0.02 * size, attack: 0.8, pan, panTo, wet: 0.6 });
  },
  /** Stone coming apart, some way off: the first crack, others after it, and the weight of it letting go. */
  sunder(size: number, pan: number): void {
    const r = openRig(5);
    if (!r) return;
    r.noise({ seconds: 0.22, from: 1500, to: 240, type: 'lowpass', vol: 0.2 * size, tear: true, pan, wet: 0.8 });
    r.tone({ seconds: 1.8, from: 74, to: 29, slide: 0.5, vol: 0.3 * size, pan, wet: 0.5 });
    for (let i = 0; i < 9; i++) r.noise({ at: 0.1 + between(0, 1.9) * (0.3 + i / 9), seconds: between(0.05, 0.2), from: between(280, 1300), to: between(120, 260), q: 1.6, vol: between(0.03, 0.09) * size, pan: pan + between(-0.25, 0.25), wet: 0.7 });
  },

  // ---- waking
  /** A pulse in the ears: `times` slow beats, each softer. */
  heartbeat(times: number, every: number): void {
    const r = openRig(times * every + 1);
    if (!r) return;
    for (let i = 0; i < times; i++) {
      const v = 0.3 * (1 - i / (times + 1));
      r.tone({ at: i * every, seconds: 0.2, from: 58, to: 38, vol: v });
      r.tone({ at: i * every + 0.2, seconds: 0.24, from: 50, to: 34, vol: v * 0.7 });
    }
  },
  /** The ringing that is there on coming to, and fades. */
  ringing(seconds: number): void {
    const r = openRig(seconds + 1);
    r?.tone({ seconds, from: 3150, vol: 0.011, attack: 0.3 });
    r?.tone({ seconds, from: 3190, vol: 0.006, attack: 0.3 });
    r?.noise({ seconds, from: 130, to: 420, low: true, type: 'lowpass', vol: 0.1, attack: seconds * 0.4 });
  },
};
