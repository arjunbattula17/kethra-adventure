/**
 * The furthest of the three levels the player has ever reached, for the title screen's level select
 * (ui/TitleScreen.ts). Kept apart from the save (SaveSystem), under its own key: a new game clears the
 * save, and the levels a player has reached stay reached.
 */
const LEVELS_KEY = 'kethra_levels_v1';

export type Level = 1 | 2 | 3;

export const LevelsReached = {
  /** 0 before the player has ever been aboard. */
  highest(): 0 | Level {
    try {
      const n = Number(localStorage.getItem(LEVELS_KEY));
      return n === 1 || n === 2 || n === 3 ? n : 0;
    } catch {
      return 0;
    }
  },

  mark(level: Level): void {
    if (level <= this.highest()) return;
    try {
      localStorage.setItem(LEVELS_KEY, String(level));
    } catch {
      // Storage blocked or full: the level select stays as it was.
    }
  },
};
