import { clamp01, range, smooth } from '../galaxy/title/singularity/timeline';

/**
 * Shapes in time shared by every cutscene. All of them are functions of the scene's own clock, never
 * of wall-clock timers, so a slow frame slows the whole event together and nothing drifts out of step
 * (the rule New game's black hole set, galaxy/title/singularity).
 */
export { clamp01, range, smooth };

export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

/** Nothing before `at`, then a jump to 1 that dies away `rate` times a second (e-folds). */
export const decay = (t: number, at: number, rate: number): number => (t < at ? 0 : Math.exp(-(t - at) * rate));

/** Up over `rise` seconds from `at`, held for `hold`, and down over `fall`: smooth at every corner. */
export function swell(t: number, at: number, rise: number, hold: number, fall: number): number {
  const up = smooth((t - at) / Math.max(rise, 1e-4));
  return up * (1 - smooth((t - at - rise - hold) / Math.max(fall, 1e-4)));
}

const hash = (n: number): number => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** Smooth noise along a line, -1 to 1: a hand's unsteadiness, a failing lamp. `seed` picks the line. */
export function drift(t: number, seed: number): number {
  const x = t + seed * 57.31;
  const i = Math.floor(x);
  const f = x - i;
  const k = f * f * f * (f * (f * 6 - 15) + 10);
  return mix(hash(i + seed * 13.7), hash(i + 1 + seed * 13.7), k) * 2 - 1;
}

/**
 * A progress curve for a camera that is already moving when the shot begins and comes to rest at its
 * end: `start` is its speed at the cut, as a multiple of the shot's average (0 is from rest). Used
 * where a cut lands in the middle of a move, so the two shots share their momentum.
 */
export function glideOut(k: number, start: number): number {
  const x = clamp01(k);
  // The cubic with f(0) = 0, f(1) = 1, f'(0) = start, f'(1) = 0.
  return x * (start + x * (3 - 2 * start + x * (start - 2)));
}

/**
 * A value through a set of keys ([seconds, value], in order) as one continuous move: it eases toward
 * each key and is already leaving it, never overshoots, and starts and ends at rest (a monotone cubic;
 * the wake's camera is paced the same way).
 */
export function track(t: number, keys: readonly (readonly [at: number, value: number])[]): number {
  const n = keys.length - 1;
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[n][0]) return keys[n][1];
  let i = 0;
  while (t >= keys[i + 1][0]) i++;
  const slope = (j: number): number => {
    if (j === 0 || j === n) return 0;
    const before = (keys[j][1] - keys[j - 1][1]) / (keys[j][0] - keys[j - 1][0]);
    const after = (keys[j + 1][1] - keys[j][1]) / (keys[j + 1][0] - keys[j][0]);
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  };
  const span = keys[i + 1][0] - keys[i][0];
  const k = (t - keys[i][0]) / span;
  const k2 = k * k;
  const k3 = k2 * k;
  return (2 * k3 - 3 * k2 + 1) * keys[i][1] + (k3 - 2 * k2 + k) * slope(i) * span + (3 * k2 - 2 * k3) * keys[i + 1][1] + (k3 - k2) * slope(i + 1) * span;
}
