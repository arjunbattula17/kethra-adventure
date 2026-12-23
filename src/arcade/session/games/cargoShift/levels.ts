import type { CargoLevel } from './rules.ts';
import { starsFor } from './rules.ts';

/**
 * CARGO SHIFT's eight holds, easiest first (DECISIONS D-55). Laid out by hand from layouts a
 * solver-guided search turned up, chosen for a steady climb in length. `best` is the fewest moves
 * that solve each, found by solveCargo; tools/test-arcade-rules.mjs solves every hold again and fails
 * if any number here is wrong.
 */
export interface CargoHold extends CargoLevel {
  best: number;
}

export const CARGO_LEVELS: CargoHold[] = [
  { name: 'LOOSE LOAD', best: 3, rows: ['########', '#CC....#', '#......#', '#.C....#', '#PC....#', '#...CSS#', '###L####'] },
  { name: 'TWO STACKS', best: 4, rows: ['######L#', '#....C.#', '#...SC.#', '#....C.#', '#.SCPS.#', '#.....C#', '########'] },
  { name: 'POST ROW', best: 6, rows: ['########', '#....CP#', '#...S.C#', '#.S.CSS#', '#.S.C.C#', '#....C.#', '######L#'] },
  { name: 'GALLEY STORES', best: 7, rows: ['########', '#C.....#', '#.....S#', '#C...C.L', '#S.S..C#', '#S.PS.C#', '########'] },
  { name: 'THE DRIFT', best: 9, rows: ['####L####', '#.......#', '#S.C....#', '#.S.C...#', '#.......#', '#PSC....#', '#########'] },
  { name: 'COLD STORE', best: 11, rows: ['#########', '#.CS....#', '#SCS....#', '#.......#', '#.S..S..#', '#C.S.CP.#', '##L######'] },
  { name: 'SURVEY KIT', best: 13, rows: ['#########', '#.....S.L', '#.S...SC#', '#......C#', '#......S#', '#.S.....#', '#...C.SP#', '#########'] },
  { name: 'FULL HOLD', best: 15, rows: ['#########', '#..P....#', '#S..S...#', '#..S.S..#', 'L..SC...#', '#.......#', '#..S....#', '#########'] },
];

export const CARGO_MAX_STARS = CARGO_LEVELS.length * 3;

/** Total stars from the fewest moves the player has solved each hold in (null for unsolved). */
export function cargoStars(bests: (number | null)[]): number {
  let n = 0;
  CARGO_LEVELS.forEach((lv, i) => {
    const b = bests[i];
    if (b !== null && b !== undefined) n += starsFor(b, lv.best);
  });
  return n;
}
