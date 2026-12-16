/**
 * CARGO SHIFT's rules (DECISIONS D-55): the hold's crates shifted in the blackout, and the PRIORITY
 * crate has to reach the loading lift. A crate moves only by sliding: chosen, given a direction, it
 * slides until a wall, a stanchion or another crate stops it, never halfway. The lift is floor to
 * every crate but the PRIORITY one, which it catches: that crate stops on the lift tile.
 *
 * Plain data and pure functions with no imports, so tools/test-arcade-rules.mjs runs it in Node,
 * with the solver that proves every level solvable and finds its fewest moves.
 *
 * A level is rows of characters: '#' hull wall, 'S' stanchion (fixed, drawn as a post), '.' deck,
 * 'L' the lift, 'P' the PRIORITY crate, 'C' a crate.
 */
export type Dir = 0 | 1 | 2 | 3;
/** Up, right, down, left. */
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;

export interface CargoLevel {
  name: string;
  rows: string[];
}

export interface Move {
  crate: number;
  dir: Dir;
}

export class CargoBoard {
  readonly w: number;
  readonly h: number;
  /** 1 for hull wall, 2 for a stanchion, 0 for deck. */
  readonly fixed: Uint8Array;
  readonly lift: number;
  /** Cell index of each crate; crates[0] is the PRIORITY crate. */
  crates: number[];

  constructor(level: CargoLevel) {
    this.h = level.rows.length;
    this.w = Math.max(...level.rows.map((r) => r.length));
    this.fixed = new Uint8Array(this.w * this.h);
    let lift = -1;
    let priority = -1;
    const others: number[] = [];
    level.rows.forEach((row, y) => {
      for (let x = 0; x < this.w; x++) {
        const ch = row[x] ?? '#';
        const i = y * this.w + x;
        if (ch === '#') this.fixed[i] = 1;
        else if (ch === 'S') this.fixed[i] = 2;
        if (ch === 'L') lift = i;
        if (ch === 'P') priority = i;
        if (ch === 'C') others.push(i);
      }
    });
    if (lift < 0 || priority < 0) throw new Error(`level "${level.name}" needs a lift and a PRIORITY crate`);
    this.lift = lift;
    this.crates = [priority, ...others];
  }

  clone(): CargoBoard {
    const b = Object.create(CargoBoard.prototype) as CargoBoard;
    Object.assign(b, { w: this.w, h: this.h, fixed: this.fixed, lift: this.lift, crates: this.crates.slice() });
    return b;
  }

  crateAt(cell: number): number {
    return this.crates.indexOf(cell);
  }

  /** Where crate `c` would come to rest sliding `dir`, or -1 if it cannot move at all. */
  target(c: number, dir: Dir): number {
    let at = this.crates[c];
    let x = at % this.w;
    let y = (at - x) / this.w;
    let moved = false;
    for (;;) {
      const nx = x + DX[dir];
      const ny = y + DY[dir];
      if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h) break;
      const next = ny * this.w + nx;
      if (this.fixed[next] || this.crates.includes(next)) break;
      x = nx;
      y = ny;
      at = next;
      moved = true;
      // The lift catches the PRIORITY crate.
      if (c === 0 && at === this.lift) break;
    }
    return moved ? at : -1;
  }

  /** Slides crate `c`; returns [from, to] cells, or null if it cannot move that way. */
  slide(c: number, dir: Dir): [number, number] | null {
    const to = this.target(c, dir);
    if (to < 0) return null;
    const from = this.crates[c];
    this.crates[c] = to;
    return [from, to];
  }

  get solved(): boolean {
    return this.crates[0] === this.lift;
  }

  /** The position as a key: the PRIORITY crate's cell, then the others' sorted (they are alike). */
  key(): string {
    const rest = this.crates.slice(1).sort((a, b) => a - b);
    return `${this.crates[0]}|${rest.join(',')}`;
  }
}

/**
 * The fewest moves that solve `level`, and one such sequence, by breadth-first search over
 * positions; null if it cannot be solved (within `limit` positions).
 */
export function solveCargo(level: CargoLevel, limit = 2_000_000): { moves: number; path: Move[]; explored: number } | null {
  const start = new CargoBoard(level);
  if (start.solved) return { moves: 0, path: [], explored: 1 };
  const seen = new Map<string, { prev: string | null; move: Move | null }>();
  seen.set(start.key(), { prev: null, move: null });
  let frontier: CargoBoard[] = [start];
  let depth = 0;
  while (frontier.length && seen.size < limit) {
    depth++;
    const next: CargoBoard[] = [];
    for (const b of frontier) {
      const from = b.key();
      for (let c = 0; c < b.crates.length; c++) {
        for (let d = 0; d < 4; d++) {
          const to = b.target(c, d as Dir);
          if (to < 0) continue;
          const n = b.clone();
          n.crates[c] = to;
          const k = n.key();
          if (seen.has(k)) continue;
          seen.set(k, { prev: from, move: { crate: c, dir: d as Dir } });
          if (n.solved) {
            const path: Move[] = [];
            let at: string | null = k;
            while (at) {
              const s: { prev: string | null; move: Move | null } = seen.get(at)!;
              if (s.move) path.unshift(s.move);
              at = s.prev;
            }
            return { moves: depth, path, explored: seen.size };
          }
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return null;
}

/** Stars for solving in `moves` against the level's fewest `best`: 3 at the minimum, 2 within three more, else 1. */
export function starsFor(moves: number, best: number): 1 | 2 | 3 {
  return moves <= best ? 3 : moves <= best + 3 ? 2 : 1;
}
