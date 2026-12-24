import { SaveSystem } from '../core/SaveSystem';
import { parseArcadeData, insertScore, rankFor, stampNow } from './scoreRules';
import type { ArcadeData, GameId } from './scoreRules';

/** CARGO SHIFT's level count, fixed here so the attract screen need not load the levels. */
export const CARGO_LEVELS = 8;

let data: ArcadeData | null = null;
const listeners = new Set<() => void>();

/**
 * The arcade's saved state (high scores, CARGO SHIFT's best moves, the last initials). Kept with the
 * save system's own guards under its own key, so it survives a new game: the scores are the
 * machine's, not the playthrough's. A browser that blocks storage plays with the crew's tables.
 */
export const ArcadeScores = {
  get(): ArcadeData {
    data ??= parseArcadeData(SaveSystem.readArcade(), CARGO_LEVELS);
    return data;
  },

  save(): void {
    SaveSystem.writeArcade(JSON.stringify(this.get()));
    for (const fn of listeners) fn();
  },

  onChange(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  /** Where a score would rank in a game's table, or -1. */
  rank(game: GameId, score: number): number {
    return rankFor(this.get().tables[game], score);
  },

  /** Whether the player has an entry of their own in a game's table (CARGO SHIFT keeps one, and raises it). */
  hasOwn(game: GameId): boolean {
    return this.get().tables[game].some((e) => !e.crew);
  },

  /**
   * CARGO SHIFT's one entry for the player: the old one, if any, taken out and the new score put in
   * its place. Returns its rank, or -1 if it no longer makes the table.
   */
  recordOwn(game: GameId, score: number, initials: string): number {
    const d = this.get();
    d.initials = initials;
    d.tables[game] = d.tables[game].filter((e) => e.crew);
    const rank = insertScore(d.tables[game], { initials, score, when: stampNow(new Date()) });
    this.save();
    return rank;
  },

  /** Records a score under `initials` and saves; returns its rank. */
  record(game: GameId, score: number, initials: string): number {
    const d = this.get();
    d.initials = initials;
    const rank = insertScore(d.tables[game], { initials, score, when: stampNow(new Date()) });
    this.save();
    return rank;
  },
};
