/**
 * The beats of the game aboard the Wren, in order (DECISIONS D-44): what the player is doing, the
 * objective each one shows, and where a save resumes. The director (WakeDirector.ts) plays them;
 * this file only names them.
 *
 * Plain data with no imports, so the tools in tools/ can load it straight into Node.
 */
export type Beat =
  /** On the deck in the dark: the eyes open, the head turns to the console, the player stands. */
  | 'wake'
  /** Walk to the navigation console and mend its lighting board (Relink). */
  | 'console'
  /** The lights come back along the cabin and the view turns to the two doors. */
  | 'lights'
  /** Walk to door A and try it. */
  | 'doorA'
  /** Door A is sealed: hotwire its lock at the box beside it (Bypass). */
  | 'bypassA'
  /** Door A is open: go in and take the gunner's seat. */
  | 'gunner'
  /** Clear the rocks off the hull from the turret (Clearance). */
  | 'clearance'
  /** Walk to door B and try it. */
  | 'doorB'
  /** Door B is sealed: hotwire its lock (Bypass, the harder box). */
  | 'bypassB'
  /** Door B is open: go in and take the pilot's seat, which ends the game aboard. */
  | 'pilot';

export const BEAT_ORDER: Beat[] = ['wake', 'console', 'lights', 'doorA', 'bypassA', 'gunner', 'clearance', 'doorB', 'bypassB', 'pilot'];

/**
 * The checkpoints: the flag that marks each one reached, the beat a save resumes at, and the stat
 * the puzzle before it raised (the theme layer, THEME_STATS in content/tuning.ts). In order; the
 * last flag a save holds decides.
 */
export const CHECKPOINTS: { flag: string; beat: Beat; award?: 'engineering' | 'perception' }[] = [
  { flag: 'awake', beat: 'console' },
  { flag: 'lights_restored', beat: 'doorA', award: 'engineering' },
  { flag: 'door_a_open', beat: 'gunner', award: 'perception' },
  { flag: 'hull_clear', beat: 'doorB', award: 'engineering' },
  { flag: 'door_b_open', beat: 'pilot' },
];

/** The beat a save resumes at, or null for a save that has not woken yet (a new game). */
export function beatFromSave(hasFlag: (flag: string) => boolean): Beat | null {
  let beat: Beat | null = null;
  for (const c of CHECKPOINTS) if (hasFlag(c.flag)) beat = c.beat;
  return beat;
}

/** Whether `beat` is at or past `other` in the game's order. */
export function reached(beat: Beat, other: Beat): boolean {
  return BEAT_ORDER.indexOf(beat) >= BEAT_ORDER.indexOf(other);
}
