/**
 * Relink's board: the cabin power bus inside the navigation console, drawn as a blueprint of the
 * cabin. An even grid of 6 columns by 7 rows; cells are [row, column], counted from the top left.
 *
 *        c0 c1 c2 c3 c4 c5          the stored solution
 *   r0    .  .  S  .  .  .          .  .  G  G  G  .
 *   r1    .  .  .  .  .  A          .  .  .  .  G  R
 *   r2    R  .  .  v  .  .          V  V  V  V  G  R
 *   r3    .  b  J  J  g  .          .  B  J  J  G  R
 *   r4    #  .  y  r  #  .          #  B  Y  R  #  R
 *   r5    L  .  .  .  .  .          B  B  Y  R  R  R
 *   r6    .  .  .  D  .  .          .  .  Y  Y  .  .
 *
 *   J  the sub-deck junction, (3,2) and (3,3): the breakers' housing, never a wire
 *   #  scorched cells, (4,0) and (4,4): burnt through, never a wire
 *   lower case: the breaker taps, where each wire leaves the junction
 *     g green (3,4)  v violet (2,3)  b blue (3,1)  y yellow (4,2)  r red (4,3)
 *   upper case: the systems, where each wire lands
 *     S SCREENS (0,2)  R RADIO (2,0)  L LIGHTS (5,0)  A AIR PLANT (1,5)  D DOORS (6,3)
 *
 * The board is solved when every breaker reaches its system, no wire crossing or overlapping another,
 * entering the junction, a scorched cell or another wire's port; empty cells may stay empty. There is
 * no limit on a wire's length. Red's only ways up are round the scorch by the right-hand column, so
 * green must stay out of that column and yellow out of (5,3); the board has 112 answers, every one of
 * them sharing yellow's route. tools/test-relink.mjs checks the board with the solver in rules.ts and
 * must be run after any change here. The stored paths are what the hints show; the rules accept any
 * joined board.
 *
 * A breaker's port and its system's port are drawn identically (art.ts): the same round connector,
 * the same colour ring, the same symbol, so a player sees two matching ports. Every wire has a symbol
 * as well as a colour, so the board reads without colour vision.
 *
 * Plain data with no imports, so the test loads it straight into Node.
 */
export type WireId = 'R' | 'G' | 'B' | 'Y' | 'V';
export type WireSymbol = 'triangle' | 'circle' | 'square' | 'star' | 'diamond';
/** The hardware a wire powers, which decides how the panel draws it. */
export type SystemKind = 'screens' | 'radio' | 'lights' | 'air' | 'doors';
/** A cell as [row, column]. */
export type Cell = readonly [number, number];

export interface WireDef {
  id: WireId;
  /** The wire's colour, as a CSS hex colour. */
  color: string;
  symbol: WireSymbol;
  /** The breaker's stencilled number, as on its tag. */
  breaker: string;
  system: SystemKind;
  /** Its two terminals: the breaker's tap first, then the system. */
  ends: readonly [Cell, Cell];
  /** Its path in the stored solution, from the tap to the system. */
  solution: readonly Cell[];
}

export interface Board {
  rows: number;
  cols: number;
  /** The junction's cells: the breakers' housing. */
  junction: readonly Cell[];
  /** Burnt-through cells. */
  scorched: readonly Cell[];
  /** In breaker order, CB-1 first. */
  wires: readonly WireDef[];
  /** The order the hints offer wires in: the screens first (ORION's hint names them), then the rest. */
  hintOrder: readonly WireId[];
}

export const BOARD: Board = {
  rows: 7,
  cols: 6,
  junction: [[3, 2], [3, 3]],
  scorched: [[4, 0], [4, 4]],
  wires: [
    {
      id: 'G',
      color: '#46c27a',
      symbol: 'circle',
      breaker: 'CB-1',
      system: 'screens',
      ends: [[3, 4], [0, 2]],
      solution: [[3, 4], [2, 4], [1, 4], [0, 4], [0, 3], [0, 2]],
    },
    {
      id: 'V',
      color: '#a78bfa',
      symbol: 'diamond',
      breaker: 'CB-2',
      system: 'radio',
      ends: [[2, 3], [2, 0]],
      solution: [[2, 3], [2, 2], [2, 1], [2, 0]],
    },
    {
      id: 'B',
      color: '#3d8bfd',
      symbol: 'square',
      breaker: 'CB-3',
      system: 'lights',
      ends: [[3, 1], [5, 0]],
      solution: [[3, 1], [4, 1], [5, 1], [5, 0]],
    },
    {
      id: 'Y',
      color: '#f5c518',
      symbol: 'star',
      breaker: 'CB-4',
      system: 'doors',
      ends: [[4, 2], [6, 3]],
      solution: [[4, 2], [5, 2], [6, 2], [6, 3]],
    },
    {
      id: 'R',
      color: '#e5484d',
      symbol: 'triangle',
      breaker: 'CB-5',
      system: 'air',
      ends: [[4, 3], [1, 5]],
      solution: [[4, 3], [5, 3], [5, 4], [5, 5], [4, 5], [3, 5], [2, 5], [1, 5]],
    },
  ],
  hintOrder: ['G', 'R', 'Y', 'B', 'V'],
};
