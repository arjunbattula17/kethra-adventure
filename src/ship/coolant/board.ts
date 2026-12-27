/**
 * The coolant loop in Life Support (the story bible, level 4): a grid of pipe sections, each of which can be
 * turned a quarter at a time. Out of the pump, round through Pod 2, and back into the pump: the board is
 * solved when the coolant runs all the way round. The sections off that way are spares, and do nothing.
 *
 * Plain data and rules with no imports, so tools/test-coolant.mjs loads it straight into Node.
 */
/** Openings, clockwise from the top: north 1, east 2, south 4, west 8. */
export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;
export const COLS = 7;
export const ROWS = 5;

export const at = (c: number, r: number): number => r * COLS + c;
export const STEP: Record<number, [number, number]> = { [N]: [0, -1], [E]: [1, 0], [S]: [0, 1], [W]: [-1, 0] };
export const opposite = (d: number): number => (d === N ? S : d === S ? N : d === E ? W : E);

/** The way round, a cell at a time from the pump: the pump first, Pod 2 where the way turns for home. */
export const LOOP: readonly [number, number][] = [
  [0, 2], [0, 1], [1, 1], [2, 1], [2, 0], [3, 0], [4, 0], [4, 1], [5, 1], [6, 1],
  [6, 2], [6, 3], [5, 3], [5, 4], [4, 4], [3, 4], [3, 3], [2, 3], [1, 3], [0, 3],
];
export const PUMP = at(0, 2);
export const POD = at(6, 2);
/** The two that do not turn. */
export const FIXED: ReadonlySet<number> = new Set([PUMP, POD]);

const between = (a: readonly [number, number], b: readonly [number, number]): number => (b[0] > a[0] ? E : b[0] < a[0] ? W : b[1] > a[1] ? S : N);

/** Each section's openings as the loop needs them; 0 for a cell with nothing in it. */
export const SOLVED: readonly number[] = (() => {
  const cells = new Array<number>(COLS * ROWS).fill(0);
  LOOP.forEach((cell, i) => {
    const next = LOOP[(i + 1) % LOOP.length];
    const last = LOOP[(i + LOOP.length - 1) % LOOP.length];
    cells[at(...cell)] = between(cell, next) | between(cell, last);
  });
  // Spares, where the way does not go.
  for (const [c, r, open] of [[1, 0, E | S], [5, 0, W | E], [3, 1, N | S], [2, 2, N | E], [4, 2, E | S], [1, 4, W | N], [4, 3, N | S], [6, 4, N | W]] as const) cells[at(c, r)] = open;
  return cells;
})();

/** A quarter turn to the right. */
export const turned = (open: number): number => ((open << 1) & 15) | (open >> 3);

/** How each section stands to begin with: quarter turns to the right from where the loop needs it. Those at 0 are right already. */
const FIRST: Record<number, number> = {
  [at(0, 1)]: 1, [at(1, 1)]: 1, [at(2, 1)]: 2, [at(2, 0)]: 0, [at(3, 0)]: 1, [at(4, 0)]: 3, [at(4, 1)]: 0, [at(5, 1)]: 1, [at(6, 1)]: 2,
  [at(6, 3)]: 0, [at(5, 3)]: 1, [at(5, 4)]: 3, [at(4, 4)]: 0, [at(3, 4)]: 2, [at(3, 3)]: 0, [at(2, 3)]: 1, [at(1, 3)]: 0, [at(0, 3)]: 3,
  [at(1, 0)]: 2, [at(5, 0)]: 1, [at(3, 1)]: 1, [at(2, 2)]: 3, [at(4, 2)]: 2, [at(1, 4)]: 1, [at(4, 3)]: 1, [at(6, 4)]: 2,
};

export function deal(): number[] {
  return SOLVED.map((open, i) => {
    let o = open;
    for (let k = FIRST[i] ?? 0; k > 0; k--) o = turned(o);
    return o;
  });
}

/** Follows the coolant out of the pump: every cell it reaches, in order; `whole` when it comes back in at the other side. */
export function flow(cells: readonly number[]): { reached: number[]; whole: boolean } {
  const reached = [PUMP];
  let i = PUMP;
  // Out of the top of the pump.
  let out = N;
  for (let guard = 0; guard < COLS * ROWS; guard++) {
    const [dc, dr] = STEP[out];
    const c = (i % COLS) + dc;
    const r = Math.floor(i / COLS) + dr;
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) break;
    const next = at(c, r);
    const back = opposite(out);
    if ((cells[next] & back) === 0) break;
    if (next === PUMP) return { reached, whole: reached.includes(POD) };
    reached.push(next);
    out = cells[next] & ~back;
    i = next;
    // A spare could be a cross or an end: only a section with one other way on carries it on.
    if (out !== N && out !== E && out !== S && out !== W) break;
  }
  return { reached, whole: false };
}

/** The first section of the way round that is not as the loop needs it, or -1. A straight one is right either way up. */
export function firstWrong(cells: readonly number[]): number {
  for (const cell of LOOP) {
    const i = at(...cell);
    if (cells[i] !== SOLVED[i]) return i;
  }
  return -1;
}
