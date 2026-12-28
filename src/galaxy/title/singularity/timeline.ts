/**
 * The black hole's beats, in seconds since New game was clicked (singularity.ts tells the story). Kept
 * apart, with no imports, so the menu (ui/titleDevour.ts) and the sound (audio/singularitySound.ts)
 * can share it without pulling the 3D code into the page's first download.
 */
export const TIMELINE = {
  warn: 0.15,
  haze: 0.2,
  implode: 0.32,
  birth: 0.8,
  /** The title's UI begins to go in, the piece nearest the hole first (ui/titleDevour.ts)... */
  devour: 0.95,
  /** ...and the last of it is gone: 1.6 s later, just before the ship starts to fight. */
  devoured: 2.55,
  /** The ship lights everything it has and tries to get away. */
  fight: 2.6,
  /** The pull wins: she tumbles. */
  shipLost: 4.1,
  /** Falling in for good. */
  capture: 6.6,
  /** The ship is gone, in one last flash. */
  vanish: 8.1,
  /** The hole swallows the picture. */
  plunge: 8.2,
  horizon: 9.05,
  end: 9.6,
} as const;

export type Cue = keyof typeof TIMELINE;

/** What the page needs each frame to move the menu with the picture (CSS pixels, from the top left). */
export interface SingularityFrame {
  t: number;
  /** The hole's place on the screen, and its shadow's radius. */
  x: number;
  y: number;
  horizon: number;
}

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (x: number) => {
  const k = clamp01(x);
  return k * k * (3 - 2 * k);
};
/** Where t is between a and b, 0..1. */
export const range = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
