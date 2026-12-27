import type { Level } from '../ship/wake/beats';

/**
 * The furthest of the seven levels the player has ever reached, for the title screen's level select
 * (ui/TitleScreen.ts). Kept apart from the save (SaveSystem), under its own key: a new game clears the
 * save, and the levels a player has reached stay reached.
 */
const LEVELS_KEY = 'kethra_levels_v1';

export type { Level };

export const LevelsReached = {
  /** 0 before the player has ever been past the prologue. */
  highest(): 0 | Level {
    try {
      const n = Number(localStorage.getItem(LEVELS_KEY));
      return Number.isInteger(n) && n >= 1 && n <= 7 ? (n as Level) : 0;
    } catch {
      return 0;
    }
  },

  mark(level: 0 | Level): void {
    if (level <= this.highest()) return;
    try {
      localStorage.setItem(LEVELS_KEY, String(level));
    } catch {
      // Storage blocked or full: the level select stays as it was.
    }
  },
};
