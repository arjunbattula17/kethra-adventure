/**
 * How the player did at each of the first act's puzzles, and what follows from it: the line ORION says
 * before the next one. The record itself is kept in the game state (core/GameState.ts, `performance`) so
 * it is saved with the checkpoints; this file is the one place that reads meaning into it.
 *
 * Plain data and pure functions with no imports, so the tools in tools/ can load it straight into
 * Node (tools/test-story.mjs).
 */
export type PuzzleId = 'relink' | 'bypassA' | 'clearance' | 'bypassB';

/** The four puzzles, in the order they are played. */
export const PUZZLE_ORDER: PuzzleId[] = ['relink', 'bypassA', 'clearance', 'bypassB'];

/**
 * Every hint a puzzle can give, by name. A hint is used once the game has shown it (the timed ones)
 * or the player has asked for it (Relink's button, the turret's aim assist).
 *
 * - relink: ORION's line, the ghost wire, and the "Show me one wire" button.
 * - bypass: the feed plate's pulse, and the glint on the correct wire's end.
 * - clearance: aim assist, the one piece of help at the debris laser.
 */
export const HINTS: Record<PuzzleId, readonly string[]> = {
  relink: ['orion', 'ghost', 'button'],
  bypassA: ['sticker', 'glint'],
  clearance: ['assist'],
  bypassB: ['sticker', 'glint'],
};

export interface PuzzleRecord {
  /** Relink: a move the board refused. Bypass: a wrong feed or a spark outside the band. Clearance: a rock that reached the shield. */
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
  return { relink: record('relink'), bypassA: record('bypassA'), clearance: record('clearance'), bypassB: record('bypassB') };
}

/** How one puzzle went, for the line said before the next: any hint counts first, then any mistake. */
export type Rating = 'clean' | 'mistakes' | 'hints';

export function rate(record: PuzzleRecord): Rating {
  if (record.hintsUsed.length > 0) return 'hints';
  return record.mistakes > 0 ? 'mistakes' : 'clean';
}

