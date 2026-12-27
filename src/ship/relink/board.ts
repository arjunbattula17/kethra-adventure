/**
 * Relink's board: the ship's power bus, on the wall panel in Electrical. An even grid of 6 columns by 8
 * rows, laid out as the ship is with the bow at the top; cells are [row, column], counted from the top left.
 *
 *        c0 c1 c2 c3 c4 c5          the stored solution
 *   r0    R  .  .  .  C  .          V  V  V  .  G  G
 *   r1    .  D  .  .  .  .          .  Y  V  .  .  G
 *   r2    A  .  .  L  .  .          R  Y  V  B  B  G
 *   r3    .  .  v  .  .  .          R  Y  V  .  B  G
 *   r4    .  y  J  J  b  .          R  Y  J  J  B  G
 *   r5    .  #  r  g  #  .          R  #  R  G  #  G
 *   r6    .  .  .  .  .  .          R  R  R  G  G  G
 *   r7    .  .  .  .  .  .          .  .  .  .  .  .
 *
 *   J  the engineering bus, (4,2) and (4,3), on the aft spine behind the Commons and beside
 *      Electrical: the breakers' housing, never a wire
 *   #  scorched cells, (5,1) and (5,4): burnt through, never a wire
 *   lower case: the breaker taps, where each wire leaves the bus
 *     g green (5,3)  v violet (3,2)  b blue (4,4)  y yellow (4,1)  r red (5,2)
 *   upper case: the systems, each where it is in the ship
 *     C CONSOLES (0,4), the Watch Room        R RADIO (0,0), Comms, off the fore corridor
 *     L COMMONS LIGHTS (2,3), the Commons     D DOOR LOCKS (1,1), the Flight Bay's doors
 *     A AIR PLANT (2,0), Life Support, off the port passage
 *
 * The board is solved when every breaker reaches its system, no wire crossing or overlapping another,
 * entering the bus, a scorched cell or another wire's port; empty cells may stay empty. There is no
 * limit on a wire's length. The two scorched cells send red and green aft and round the outside of
 * the ship; yellow has one way up, between the air plant and the Commons, and violet goes over the
 * top of it to the radio. Red cutting inside takes yellow's way, and green cutting inside takes
 * blue's. The board has 256 answers. tools/test-relink.mjs checks the board with the solver in
 * rules.ts and must be run after any change here. The stored paths are what the hints show; the
 * rules accept any joined board.
 *
 * A breaker's port and its system's port are drawn by the same call (art.ts), so a player sees two
 * matching ports. Each has its circuit's one word under it as well as its colour, so the board reads
 * without colour vision; the five colours are apart in lightness too.
 *
 * Plain data with no imports, so the test loads it straight into Node.
 */
export type WireId = 'R' | 'G' | 'B' | 'Y' | 'V';
/** What a circuit powers: the word under its two ports. */
export type SystemKind = 'consoles' | 'radio' | 'lights' | 'air' | 'doors';
/** A cell as [row, column]. */
export type Cell = readonly [number, number];

export interface WireDef {
  id: WireId;
  /** The wire's colour, as a CSS hex colour. */
  color: string;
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
  /** In breaker order. */
  wires: readonly WireDef[];
  /** The order the hints offer wires in, the wire with the least room first: the door locks (ORION's hint names them). */
  hintOrder: readonly WireId[];
}

export const BOARD: Board = {
  rows: 8,
  cols: 6,
  junction: [[4, 2], [4, 3]],
  scorched: [[5, 1], [5, 4]],
  wires: [
    {
      id: 'G',
      color: '#3ddc84',
      system: 'consoles',
      ends: [[5, 3], [0, 4]],
      solution: [[5, 3], [6, 3], [6, 4], [6, 5], [5, 5], [4, 5], [3, 5], [2, 5], [1, 5], [0, 5], [0, 4]],
    },
    {
      id: 'V',
      color: '#b388ff',
      system: 'radio',
      ends: [[3, 2], [0, 0]],
      solution: [[3, 2], [2, 2], [1, 2], [0, 2], [0, 1], [0, 0]],
    },
    {
      id: 'B',
      color: '#3fa7ff',
      system: 'lights',
      ends: [[4, 4], [2, 3]],
      solution: [[4, 4], [3, 4], [2, 4], [2, 3]],
    },
    {
      id: 'Y',
      color: '#ffd23f',
      system: 'doors',
      ends: [[4, 1], [1, 1]],
      solution: [[4, 1], [3, 1], [2, 1], [1, 1]],
    },
    {
      id: 'R',
      color: '#ff5a5f',
      system: 'air',
      ends: [[5, 2], [2, 0]],
      solution: [[5, 2], [6, 2], [6, 1], [6, 0], [5, 0], [4, 0], [3, 0], [2, 0]],
    },
  ],
  hintOrder: ['Y', 'V', 'B', 'R', 'G'],
};
