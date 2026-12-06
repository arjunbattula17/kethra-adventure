/**
 * Relink's board (DECISIONS D-44): the lighting bus inside the navigation console. A 6 x 6 grid
 * and five wires, each a pair of terminals to join. Rows count from the top, columns from the left.
 *
 *        c0 c1 c2 c3 c4 c5          the one solution
 *   r0    .  .  R  .  .  .          R  R  R  G  G  G
 *   r1    .  V  .  G  B  .          R  V  V  G  B  G
 *   r2    .  Y  .  .  .  .          R  Y  V  B  B  G
 *   r3    .  .  V  B  Y  .          R  Y  V  B  Y  G
 *   r4    .  .  .  .  .  .          R  Y  Y  Y  Y  G
 *   r5    .  .  .  R  G  .          R  R  R  R  G  G
 *
 * With every cell used and no wire crossing another there is exactly one way to join them all:
 * tools/test-relink.mjs proves it with the solver in rules.ts, and must be run after any change
 * here. The stored paths are what the hints show; the rules accept any board that is joined and
 * full, so they never need to know these.
 *
 * Every wire has a symbol as well as a colour, so the board reads without colour vision.
 *
 * Plain data with no imports, so the test loads it straight into Node.
 */
export type WireId = 'R' | 'G' | 'B' | 'Y' | 'V';
export type WireSymbol = 'triangle' | 'circle' | 'square' | 'star' | 'diamond';
/** A cell as [row, column]. */
export type Cell = readonly [number, number];

export interface WireDef {
  id: WireId;
  /** The wire's colour, as a CSS hex colour. */
  color: string;
  symbol: WireSymbol;
  /** Its two terminals. */
  ends: readonly [Cell, Cell];
  /** Its path in the one solution, from the first terminal to the second. */
  solution: readonly Cell[];
}

export interface Board {
  /** Cells along a side. */
  size: number;
  wires: readonly WireDef[];
  /** The order the hints offer wires in: the one with the fewest options first. */
  hintOrder: readonly WireId[];
}

export const BOARD: Board = {
  size: 6,
  wires: [
    {
      id: 'R',
      color: '#e5484d',
      symbol: 'triangle',
      ends: [[0, 2], [5, 3]],
      solution: [[0, 2], [0, 1], [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [5, 1], [5, 2], [5, 3]],
    },
    {
      id: 'G',
      color: '#46c27a',
      symbol: 'circle',
      ends: [[1, 3], [5, 4]],
      solution: [[1, 3], [0, 3], [0, 4], [0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [5, 5], [5, 4]],
    },
    {
      id: 'B',
      color: '#3d8bfd',
      symbol: 'square',
      ends: [[1, 4], [3, 3]],
      solution: [[1, 4], [2, 4], [2, 3], [3, 3]],
    },
    {
      id: 'Y',
      color: '#f5c518',
      symbol: 'star',
      ends: [[2, 1], [3, 4]],
      solution: [[2, 1], [3, 1], [4, 1], [4, 2], [4, 3], [4, 4], [3, 4]],
    },
    {
      id: 'V',
      color: '#a78bfa',
      symbol: 'diamond',
      ends: [[1, 1], [3, 2]],
      solution: [[1, 1], [1, 2], [2, 2], [3, 2]],
    },
  ],
  hintOrder: ['B', 'V', 'Y', 'G', 'R'],
};
