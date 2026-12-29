/**
 * The black hole's beats, in seconds since New game was clicked (singularity.ts tells the story). Kept
 * apart, with no imports, so the page (ui/TitleScreen.ts) and the sound (audio/singularitySound.ts)
 * can share it without pulling the 3D code into the page's first download.
 */
export const TIMELINE = {
  warn: 0.35,
  haze: 0.45,
  implode: 0.62,
  birth: 1.15,
  /** The title's UI has gone (ui/titleFade.ts), and the ship lights its engines and comes about to run. */
  fight: 1.3,
  /** The explosion at its height: the disk at full light, 1.5 s after the birth. Only from here is the ship dragged toward the hole. */
  peak: 2.65,
  /** The ship's engines start to fail. */
  shipLost: 3.25,
  capture: 3.7,
  plunge: 4.85,
  horizon: 6.05,
  end: 6.75,
} as const;

export type Cue = keyof typeof TIMELINE;

/** Any key or click once the hole is open: the rest plays out so many times as fast. */
export const HURRY = 3;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (x: number) => {
  const k = clamp01(x);
  return k * k * (3 - 2 * k);
};
/** Where t is between a and b, 0..1. */
export const range = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
