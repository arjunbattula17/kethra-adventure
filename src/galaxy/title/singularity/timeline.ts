/**
 * The black hole's beats, in seconds since New game was clicked (singularity.ts tells the story). Kept
 * apart, with no imports, so the page (ui/TitleScreen.ts) and the sound (audio/singularitySound.ts)
 * can share it without pulling the 3D code into the page's first download.
 */
export const TIMELINE = {
  warn: 0.15,
  haze: 0.2,
  implode: 0.32,
  birth: 0.8,
  /** The title's UI has gone (ui/titleFade.ts), and the ship feels the first tug: it lurches, dips, shudders, and is caught. */
  budge: 1.4,
  /** It lights everything it has and tries to get away. */
  fight: 2.9,
  /** The pull wins: it tumbles. */
  shipLost: 4.4,
  /** Falling in for good. */
  capture: 6.9,
  /** The ship is gone, in one last flash. */
  vanish: 8.4,
  /** The hole swallows the picture. */
  plunge: 8.5,
  horizon: 9.35,
  end: 9.9,
} as const;

export type Cue = keyof typeof TIMELINE;

/** Any key or click once the hole is open: the rest plays out so many times as fast. */
export const HURRY = 3;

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

/**
 * How bright the ship's running lights are, `t` seconds in: steady, but for one flicker as the first tug goes through
 * her, which is out, nearly back, and a last dip. For the lamps and the sound alike.
 */
export function shipLamps(t: number): number {
  const since = t - TIMELINE.budge;
  for (let i = 1; i < FLICKER.length; i++) {
    const [from, a] = FLICKER[i - 1];
    const [to, b] = FLICKER[i];
    if (since >= from && since < to) return a + (b - a) * range(since, from, to);
  }
  return 1;
}
/** Seconds into the tug at which each of the three puffs that catch her goes off. */
export const CATCHES = [0.42, 0.5, 0.66] as const;
/** Seconds into the tug, and how bright. */
const FLICKER = [
  [0.12, 1],
  [0.15, 0.1],
  [0.24, 0.06],
  [0.27, 0.85],
  [0.34, 0.8],
  [0.37, 0.3],
  [0.42, 0.35],
  [0.5, 1],
] as const;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (x: number) => {
  const k = clamp01(x);
  return k * k * (3 - 2 * k);
};
/** Where t is between a and b, 0..1. */
export const range = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
