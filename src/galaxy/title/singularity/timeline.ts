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

/**
 * How hard the ship's engines burn, `t` seconds in: 1 is flat out; it gives more than that to get away, more than it
 * can keep up, and then they fail in a few last bursts, each weaker and further from the one before. For the plumes
 * and the sound alike.
 */
export function shipEffort(t: number): number {
  const T = TIMELINE;
  if (t < T.fight) return 0;
  if (t < T.shipLost) {
    const strain = range(t, T.fight, T.shipLost);
    return smooth((t - T.fight) / 0.3) * (1.9 + 0.8 * strain) * (1 - 0.08 * strain * (0.5 + 0.5 * Math.sin(t * 17) * Math.sin(t * 9.1 + 1.3)));
  }
  let burn = 0;
  for (const [at, seconds, power] of LAST_BURSTS) {
    const k = (t - T.shipLost - at) / seconds;
    if (k >= 0 && k < 1) burn = Math.max(burn, power * smooth(Math.min(k / 0.18, 1)) * (1 - smooth((k - 0.35) / 0.65)));
  }
  return burn;
}
/** When each last burst begins after the ship is lost, how long it lasts (seconds), and how strong it is. */
const LAST_BURSTS = [
  [-0.05, 0.42, 2.65],
  [0.46, 0.36, 1.8],
  [1.02, 0.3, 1.1],
  [1.75, 0.26, 0.6],
] as const;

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
