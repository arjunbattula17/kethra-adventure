/**
 * The beats of the game aboard the Wren, in order (DECISIONS D-44; D-50 spread them over the whole
 * ship and grouped them into three levels): what the player is doing, the objective each one
 * shows, and where a save resumes. The director (WakeDirector.ts) plays them;
 * this file only names them.
 *
 * Plain data with no imports, so the tools in tools/ can load it straight into Node.
 */
export type Beat =
  /** On the deck in the dark: the eyes open, the head turns to the console, the player stands. */
  | 'wake'
  /** Walk through the dark ship to Electrical and route the power at its board (Relink). */
  | 'console'
  /** Every light in the ship comes back at once. */
  | 'lights'
  /** Walk to the Flight Bay and try one of its two doors. */
  | 'doorA'
  /** The Flight Bay is locked: hotwire the box beside either door (Bypass). Both doors open. */
  | 'bypassA'
  /** The Flight Bay is open: go in and take the flight seat. */
  | 'flightSeat'
  /** Fly the ship through the asteroids to Kethra (Approach, a scene of its own: GameFlow.takeOff). */
  | 'approach'
  /** Walk to the Bridge door and try it. */
  | 'doorB'
  /** The Bridge is locked: hotwire its burned box (Bypass, the harder board). */
  | 'bypassB'
  /** The Bridge is open: go in and take the pilot's seat, which ends the game aboard. */
  | 'pilot';

export const BEAT_ORDER: Beat[] = ['wake', 'console', 'lights', 'doorA', 'bypassA', 'flightSeat', 'approach', 'doorB', 'bypassB', 'pilot'];

/**
 * The checkpoints: the flag that marks each one reached, the beat a save resumes at, and the stat
 * the puzzle before it raised (the theme layer, THEME_STATS in content/tuning.ts). In order; the
 * last flag a save holds decides. `hull_clear` is Kethra reached: the flight took the place of a game that
 * cleared rocks off the hull (D-58), and saves from before it hold the flag by that name.
 */
export const CHECKPOINTS: { flag: string; beat: Beat; award?: 'engineering' | 'perception' }[] = [
  { flag: 'awake', beat: 'console' },
  { flag: 'lights_restored', beat: 'doorA', award: 'engineering' },
  { flag: 'door_a_open', beat: 'flightSeat', award: 'perception' },
  { flag: 'hull_clear', beat: 'doorB', award: 'engineering' },
  { flag: 'door_b_open', beat: 'pilot' },
];

/** The beat a save resumes at, or null for a save that has not woken yet (a new game). */
export function beatFromSave(hasFlag: (flag: string) => boolean): Beat | null {
  let beat: Beat | null = null;
  for (const c of CHECKPOINTS) if (hasFlag(c.flag)) beat = c.beat;
  return beat;
}

/**
 * The aft check (DECISIONS D-51), the one thing aboard that is not on the way to the helm: four
 * things in the rooms aft of the Commons that ORION cannot see since the event, each looked over
 * with E once the power is back. The flag each one sets is saved with the rest, so a checkpoint
 * reloaded keeps what was checked before it.
 */
export type AftCheckId = 'cargo' | 'portEngine' | 'stbdEngine' | 'driveCore';
export const AFT_CHECKS: AftCheckId[] = ['cargo', 'portEngine', 'stbdEngine', 'driveCore'];

export function aftFlag(id: AftCheckId): string {
  return `aft_${id}`;
}

/** How many of the four have been checked. */
export function aftChecked(hasFlag: (flag: string) => boolean): number {
  return AFT_CHECKS.filter((id) => hasFlag(aftFlag(id))).length;
}

/** The three levels (content/strings.ts, level.1 to level.3), and the beat each one starts at. */
export const LEVEL_STARTS: Record<1 | 2 | 3, Beat> = { 1: 'wake', 2: 'doorA', 3: 'doorB' };

/** Which level a beat belongs to: Blackout to the lights' return, Flight to Kethra, Bridge after. */
export function levelOf(beat: Beat): 1 | 2 | 3 {
  return reached(beat, 'doorB') ? 3 : reached(beat, 'doorA') ? 2 : 1;
}

/** Whether `beat` is at or past `other` in the game's order. */
export function reached(beat: Beat, other: Beat): boolean {
  return BEAT_ORDER.indexOf(beat) >= BEAT_ORDER.indexOf(other);
}
