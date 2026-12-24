/**
 * How the player did at each puzzle, and what follows from it: the line ORION says before the next
 * puzzle, and which ending the game closes on. The record itself is kept in the game state
 * (core/GameState.ts, `performance`) so it is saved with the checkpoints; this file is the one
 * place that reads meaning into it.
 *
 * Plain data and pure functions with no imports, so the tools in tools/ can load it straight into
 * Node (tools/test-endings.mjs).
 */
export type PuzzleId = 'relink' | 'bypassA' | 'approach' | 'bypassB';

/** The four puzzles, in the order they are played. */
export const PUZZLE_ORDER: PuzzleId[] = ['relink', 'bypassA', 'approach', 'bypassB'];

/**
 * Every hint a puzzle can give, by name. A hint is used once the game has shown it (the timed ones)
 * or the player has asked for it (Relink's button, ORION's guidance on the flight).
 *
 * - relink: ORION's line, the ghost wire, and the "Show me one wire" button.
 * - bypass: the feed plate's pulse, and the glint on the correct wire's end.
 * - approach: ORION's guidance, the one piece of help on the flight to Kethra.
 */
export const HINTS: Record<PuzzleId, readonly string[]> = {
  relink: ['orion', 'ghost', 'button'],
  bypassA: ['sticker', 'glint'],
  approach: ['guide'],
  bypassB: ['sticker', 'glint'],
};

export interface PuzzleRecord {
  /** Relink: a move the board refused. Bypass: a wrong feed or a spark outside the band. Approach: a rock that hit the ship. */
  mistakes: number;
  /** Names from HINTS, each at most once. */
  hintsUsed: string[];
  /** How many hints this puzzle has to give. */
  hintsOffered: number;
  solved: boolean;
}

export type Performance = Record<PuzzleId, PuzzleRecord>;

export function newPerformance(): Performance {
  const record = (id: PuzzleId): PuzzleRecord => ({ mistakes: 0, hintsUsed: [], hintsOffered: HINTS[id].length, solved: false });
  return { relink: record('relink'), bypassA: record('bypassA'), approach: record('approach'), bypassB: record('bypassB') };
}

/** How one puzzle went, for the line said before the next: any hint counts first, then any mistake. */
export type Rating = 'clean' | 'mistakes' | 'hints';

export function rate(record: PuzzleRecord): Rating {
  if (record.hintsUsed.length > 0) return 'hints';
  return record.mistakes > 0 ? 'mistakes' : 'clean';
}

export function totalMistakes(p: Performance): number {
  return PUZZLE_ORDER.reduce((sum, id) => sum + p[id].mistakes, 0);
}

export function usedEveryHint(p: Performance): boolean {
  return PUZZLE_ORDER.every((id) => p[id].hintsUsed.length >= p[id].hintsOffered);
}

/** The endings, numbered as the end screen shows them ("Ending #4 of 3" is the secret one). */
export type EndingId = 'rough' | 'smooth' | 'noHints' | 'stranded';
export const ENDING_NUMBER: Record<EndingId, number> = { rough: 1, smooth: 2, noHints: 3, stranded: 4 };
export const ENDINGS_COUNTED = 3;

/**
 * The ending a run closes on, checked in this order with the first match taken: the secret one (the
 * player gave no input for the idle time), No Hints Left (every hint of every puzzle used), Smooth
 * Ride (no more than `smoothMaxMistakes` mistakes in the whole run), and Rough Trip for every other run.
 */
export function chooseEnding(p: Performance, stranded: boolean, smoothMaxMistakes: number): EndingId {
  if (stranded) return 'stranded';
  if (usedEveryHint(p)) return 'noHints';
  if (totalMistakes(p) <= smoothMaxMistakes) return 'smooth';
  return 'rough';
}

/**
 * How many mistakes Smooth Ride allows: `base`, and `forgiven` more once all of the aft has been
 * checked (DECISIONS D-51). With the engines and the core looked over, ORION trims the drive, and
 * one slip no longer shows on the way home.
 */
export function smoothAllowance(base: number, aftChecked: boolean, forgiven: number): number {
  return base + (aftChecked ? forgiven : 0);
}

/** The state of one line of the ship's status readout: its colour and its word both say it. */
export type SystemState = 'ok' | 'warning' | 'manual' | 'damaged' | 'offline' | 'failed';

export interface SystemLine {
  system: 'engine' | 'hull' | 'power' | 'doors' | 'guidance';
  state: SystemState;
}

/**
 * The status readout for an ending. Each system but the engine is one a puzzle put right, and shows
 * how that went: on a rough trip the ones whose puzzle had mistakes read as warnings (and the engine
 * too once the run reaches `roughMistakes`); with no hints left ORION's guidance is on manual; stranded,
 * the engine has failed and the rest are damaged or offline.
 */
export function shipStatus(ending: EndingId, p: Performance, roughMistakes: number): SystemLine[] {
  if (ending === 'stranded') {
    return [
      { system: 'engine', state: 'failed' },
      { system: 'hull', state: 'damaged' },
      { system: 'power', state: 'offline' },
      { system: 'doors', state: 'offline' },
      { system: 'guidance', state: 'offline' },
    ];
  }
  const rough = ending === 'rough';
  const warn = (bad: boolean): SystemState => (rough && bad ? 'warning' : 'ok');
  return [
    { system: 'engine', state: warn(totalMistakes(p) >= roughMistakes) },
    { system: 'hull', state: warn(p.approach.mistakes > 0) },
    { system: 'power', state: warn(p.relink.mistakes > 0) },
    { system: 'doors', state: warn(p.bypassA.mistakes + p.bypassB.mistakes > 0) },
    { system: 'guidance', state: ending === 'noHints' ? 'manual' : 'ok' },
  ];
}

/** A record that produces `ending`, for the ending shortcuts (debug/endings.ts). */
export function performanceFor(ending: EndingId): Performance {
  const p = newPerformance();
  for (const id of PUZZLE_ORDER) p[id].solved = true;
  if (ending === 'noHints') for (const id of PUZZLE_ORDER) p[id].hintsUsed = [...HINTS[id]];
  if (ending === 'rough') {
    p.relink.mistakes = 3;
    p.bypassA.mistakes = 2;
    p.approach.mistakes = 4;
  }
  return p;
}
