/**
 * The beats of the game, in order (DECISIONS D-64, from the story bible): what the player is doing, the
 * objective each one shows, and where a save resumes. A prologue, seven levels in three acts, and an
 * epilogue. The director (WakeDirector.ts) and the chapters in ship/story play them; this file only
 * names them.
 *
 * Plain data with no imports, so the tools in tools/ can load it straight into Node.
 */
export type Beat =
  // ---- Prologue: the last quiet night.
  /** Coffee in the Commons with the crew. */
  | 'coffee'
  /** The signal: the drill, the crew running, the course change. */
  | 'strike'
  /** Forward through the failing ship to the helm. */
  | 'dark'
  // ---- Act 1, level 1: Blackout.
  /** On the deck in the dark: the eyes open, the head turns to the console, the player stands. */
  | 'wake'
  /** Walk through the dark ship to Electrical and route the power at its board (Relink). */
  | 'console'
  /** Every light in the ship comes back at once. */
  | 'lights'
  // ---- Level 2: Turret.
  /** Walk to the Turret Bay and try one of its two doors. */
  | 'doorA'
  /** The Turret Bay is locked: hotwire the box beside either door (Bypass). Both doors open. */
  | 'bypassA'
  /** The Turret Bay is open: go in and take the gunner's seat. */
  | 'turretSeat'
  /** Clear the debris off the hull (Clearance). */
  | 'clearance'
  // ---- Level 3: Bridge.
  /** Walk to the Bridge door and try it. */
  | 'doorB'
  /** The Bridge is locked: hotwire its burned box (Bypass, the harder board). */
  | 'bypassB'
  /** The Bridge is open: play the log waiting on the helm. */
  | 'helmLog'
  /** The Med Bay: the pods, and what MEND has to say about them. Ends in the pull-out and the act card. */
  | 'pods'
  // ---- Act 2, level 4: Cold Restart (Quill).
  /** Life Support: turn the coolant loop's pipes back into a loop. */
  | 'loop'
  /** Quill's pod: hold the thaw on its curve. */
  | 'thaw'
  // ---- Level 5: Dead Weight (Carrow).
  /** The suit locker on the Bridge. */
  | 'suit'
  /** Across the tether to the Meridian. */
  | 'eva'
  /** Inside the Meridian: its last log, and a power cell. */
  | 'wreck'
  /** Back aboard: the cell into Carrow's pod. */
  | 'cell'
  // ---- Level 6: The Price (Mbeki).
  /** Take the Wren in to the Anchorage, from the helm. */
  | 'dock'
  /** Vessek Anchorage: the harbourmaster, the bargain, Teo. */
  | 'anchorage'
  /** Back aboard: the stabiliser into Mbeki's pod. */
  | 'stabiliser'
  // ---- Act 3, level 7: Run.
  /** Carrow's workbench: build the kit. Then the goodbye. */
  | 'plan'
  /** The run, from each of its three starts: the first is the plan's end, the others its checkpoints. */
  | 'run'
  | 'run2'
  | 'run3'
  /** The last twenty seconds: the drive lever on the Bridge. */
  | 'lever'
  // ---- Epilogue.
  /** Home: to the Commons, and the crew at the round table. */
  | 'home';

export const BEAT_ORDER: Beat[] = [
  'coffee', 'strike', 'dark',
  'wake', 'console', 'lights',
  'doorA', 'bypassA', 'turretSeat', 'clearance',
  'doorB', 'bypassB', 'helmLog', 'pods',
  'loop', 'thaw',
  'suit', 'eva', 'wreck', 'cell',
  'dock', 'anchorage', 'stabiliser',
  'plan', 'run', 'run2', 'run3', 'lever',
  'home',
];

/**
 * The checkpoints: the flag that marks each one reached, the beat a save resumes at, and the stat what
 * came before it raised (the theme layer, THEME_STATS in content/tuning.ts). In order; the last flag a
 * save holds decides. The five of the old three levels keep their names, so a save from before the story
 * resumes where it stood.
 */
export const CHECKPOINTS: { flag: string; beat: Beat; award?: 'engineering' | 'perception' }[] = [
  { flag: 'night', beat: 'coffee' },
  { flag: 'helm_locked', beat: 'wake' },
  { flag: 'awake', beat: 'console' },
  { flag: 'lights_restored', beat: 'doorA', award: 'engineering' },
  { flag: 'door_a_open', beat: 'turretSeat', award: 'perception' },
  { flag: 'hull_clear', beat: 'doorB', award: 'engineering' },
  { flag: 'door_b_open', beat: 'helmLog' },
  { flag: 'log_played', beat: 'pods' },
  { flag: 'act2', beat: 'loop' },
  { flag: 'loop_fixed', beat: 'thaw', award: 'engineering' },
  { flag: 'quill_awake', beat: 'suit' },
  { flag: 'crossed', beat: 'wreck' },
  { flag: 'cell_found', beat: 'cell' },
  { flag: 'carrow_awake', beat: 'dock' },
  { flag: 'docked', beat: 'anchorage' },
  { flag: 'deal_done', beat: 'stabiliser' },
  { flag: 'mbeki_awake', beat: 'plan' },
  { flag: 'run_start', beat: 'run' },
  { flag: 'run_2', beat: 'run2' },
  { flag: 'run_3', beat: 'run3' },
  { flag: 'home', beat: 'home' },
];

/** The beat a save resumes at, or null for a save that has nothing in it yet (a new game). */
export function beatFromSave(hasFlag: (flag: string) => boolean): Beat | null {
  let beat: Beat | null = null;
  for (const c of CHECKPOINTS) if (hasFlag(c.flag)) beat = c.beat;
  return beat;
}

/** The seven levels (content/strings.ts, level.1 to level.7), and the beat each one starts at. */
export type Level = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const LEVELS_ALL: readonly Level[] = [1, 2, 3, 4, 5, 6, 7];
export const LEVEL_STARTS: Record<Level, Beat> = { 1: 'wake', 2: 'doorA', 3: 'doorB', 4: 'loop', 5: 'suit', 6: 'dock', 7: 'plan' };

/** Which level a beat belongs to: 0 for the prologue; the epilogue counts as the last. */
export function levelOf(beat: Beat): 0 | Level {
  let level: 0 | Level = 0;
  for (const n of LEVELS_ALL) if (reached(beat, LEVEL_STARTS[n])) level = n;
  return level;
}

/** Whether `beat` is at or past `other` in the game's order. */
export function reached(beat: Beat, other: Beat): boolean {
  return BEAT_ORDER.indexOf(beat) >= BEAT_ORDER.indexOf(other);
}

/** Whether the ship is on emergency power at `beat`: from the strike until Relink is solved, and for a moment of the run's own making. */
export function darkAt(beat: Beat): boolean {
  return reached(beat, 'strike') && !reached(beat, 'lights');
}

/** The beats that are not aboard the Wren: ORION's frame, the ship's map and its rooms are elsewhere. */
export function aboard(beat: Beat): boolean {
  return beat !== 'eva' && beat !== 'wreck' && beat !== 'anchorage';
}

/** The run through the debris field, from the Bridge's clear to the lever. */
export function running(beat: Beat): boolean {
  return beat === 'run' || beat === 'run2' || beat === 'run3' || beat === 'lever';
}
