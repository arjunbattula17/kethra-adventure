import type { Board, Cell, WireId } from './board';

/**
 * Relink's rules, with nothing drawn (DECISIONS D-44): the wires' paths on the board, which moves
 * are allowed, when the board is solved, a solver that counts a board's solutions, and the ladder
 * of hints. The panel (RelinkPanel.ts) draws these and turns the mouse and the keys into moves.
 *
 * The only import is a type, which the compiler erases, so tools/test-relink.mjs loads this file
 * straight into Node.
 *
 * The rules, from the brief:
 *   - a wire starts at one of its terminals and runs through neighbouring cells (no diagonals);
 *   - it may not enter another wire's cell or another wire's terminal: the move is refused, and
 *     nothing is overwritten;
 *   - moving back along itself shortens it;
 *   - it is connected when it reaches its other terminal;
 *   - the board is solved when every wire is connected and every cell is used. Any board like that
 *     counts, not only the stored solution.
 */

/** Why a move was refused: the panel flashes `cell` for 'occupied' and 'terminal'. */
export type RefusalReason =
  /** Another wire runs through the cell. */
  | 'occupied'
  /** The cell is another wire's terminal. */
  | 'terminal'
  /** The cell is not next to the wire's end, or is off the board. */
  | 'far'
  /** The wire is already connected: it can only be shortened. */
  | 'done';

export type MoveResult =
  | { ok: true; kind: 'extended' | 'retraced' | 'connected' | 'none' }
  | { ok: false; reason: RefusalReason; cell: Cell };

const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const adjacent = (a: Cell, b: Cell) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;

export class RelinkGame {
  readonly board: Board;
  private readonly paths = new Map<WireId, Cell[]>();
  /** Which wire's path runs through each cell, row by row. */
  private readonly owner: (WireId | null)[];
  /** Which wire's terminal each cell is. */
  private readonly terminals: (WireId | null)[];

  constructor(board: Board) {
    this.board = board;
    this.owner = new Array<WireId | null>(board.size * board.size).fill(null);
    this.terminals = new Array<WireId | null>(board.size * board.size).fill(null);
    for (const wire of board.wires) {
      this.paths.set(wire.id, []);
      for (const end of wire.ends) this.terminals[this.index(end)] = wire.id;
    }
  }

  private index(cell: Cell): number {
    return cell[0] * this.board.size + cell[1];
  }

  private inside(cell: Cell): boolean {
    return cell[0] >= 0 && cell[1] >= 0 && cell[0] < this.board.size && cell[1] < this.board.size;
  }

  /** The wire whose path runs through a cell, or null. */
  wireAt(row: number, col: number): WireId | null {
    return this.inside([row, col]) ? this.owner[this.index([row, col])] : null;
  }

  /** The wire a cell is a terminal of, or null. */
  terminalAt(row: number, col: number): WireId | null {
    return this.inside([row, col]) ? this.terminals[this.index([row, col])] : null;
  }

  /** A wire's path as drawn so far, from the terminal it started at. */
  path(id: WireId): readonly Cell[] {
    return this.paths.get(id)!;
  }

  /** The end of a wire's path that can be extended, or null if nothing is drawn. */
  head(id: WireId): Cell | null {
    const path = this.paths.get(id)!;
    return path.length ? path[path.length - 1] : null;
  }

  /** Whether a wire runs from one of its terminals to the other. */
  isConnected(id: WireId): boolean {
    const path = this.paths.get(id)!;
    if (path.length < 2) return false;
    const [a, b] = this.board.wires.find((w) => w.id === id)!.ends;
    const first = path[0];
    const last = path[path.length - 1];
    return (same(first, a) && same(last, b)) || (same(first, b) && same(last, a));
  }

  get connectedCount(): number {
    return this.board.wires.filter((w) => this.isConnected(w.id)).length;
  }

  /** Whether every cell carries a wire. */
  get filled(): boolean {
    return this.owner.every((o) => o !== null);
  }

  get solved(): boolean {
    return this.connectedCount === this.board.wires.length && this.filled;
  }

  /** The cells no wire runs through. */
  emptyCells(): Cell[] {
    const out: Cell[] = [];
    for (let r = 0; r < this.board.size; r++) {
      for (let c = 0; c < this.board.size; c++) if (this.owner[r * this.board.size + c] === null) out.push([r, c]);
    }
    return out;
  }

  /**
   * Takes hold of a wire at a cell, and says which. On a terminal the wire starts again from there,
   * whatever was drawn before (so a press and release on a terminal clears its wire: putDown drops
   * a wire that went nowhere). On the loose end of an unfinished wire, that wire carries on. Any
   * other cell holds nothing.
   */
  pickUp(row: number, col: number): WireId | null {
    const cell: Cell = [row, col];
    if (!this.inside(cell)) return null;
    const terminal = this.terminals[this.index(cell)];
    if (terminal) {
      this.clear(terminal);
      this.paths.get(terminal)!.push(cell);
      this.owner[this.index(cell)] = terminal;
      return terminal;
    }
    const wire = this.owner[this.index(cell)];
    if (wire && same(this.head(wire)!, cell)) return wire;
    return null;
  }

  /** Lets go of a wire. One that never left its terminal is not a wire: it is removed. */
  putDown(id: WireId): void {
    if (this.paths.get(id)!.length < 2) this.clear(id);
  }

  /**
   * Moves a wire's end into a neighbouring cell. Into its own path, it is cut back to there
   * (retracing); into a free cell or its own far terminal, it grows; anywhere else it is refused
   * and nothing changes.
   */
  extend(id: WireId, row: number, col: number): MoveResult {
    const cell: Cell = [row, col];
    const path = this.paths.get(id)!;
    const head = this.head(id);
    if (!head || !this.inside(cell)) return { ok: false, reason: 'far', cell };
    if (same(head, cell)) return { ok: true, kind: 'none' };
    if (!adjacent(head, cell)) return { ok: false, reason: 'far', cell };
    const at = path.findIndex((p) => same(p, cell));
    if (at >= 0) {
      for (const dropped of path.splice(at + 1)) this.owner[this.index(dropped)] = null;
      return { ok: true, kind: 'retraced' };
    }
    if (this.isConnected(id)) return { ok: false, reason: 'done', cell };
    const terminal = this.terminals[this.index(cell)];
    if (terminal && terminal !== id) return { ok: false, reason: 'terminal', cell };
    if (this.owner[this.index(cell)]) return { ok: false, reason: 'occupied', cell };
    path.push(cell);
    this.owner[this.index(cell)] = id;
    return { ok: true, kind: terminal === id ? 'connected' : 'extended' };
  }

  /** Removes a wire from the board. */
  clear(id: WireId): void {
    const path = this.paths.get(id)!;
    for (const cell of path) this.owner[this.index(cell)] = null;
    path.length = 0;
  }

  reset(): void {
    for (const wire of this.board.wires) this.clear(wire.id);
  }

  /** Whether a wire is drawn exactly as the stored solution has it, in either direction. */
  isCorrect(id: WireId): boolean {
    const path = this.paths.get(id)!;
    const solution = this.board.wires.find((w) => w.id === id)!.solution;
    if (path.length !== solution.length) return false;
    return path.every((p, i) => same(p, solution[i])) || path.every((p, i) => same(p, solution[solution.length - 1 - i]));
  }

  /** The next wire the hints would show: the first in the board's hint order not yet correct. */
  nextHintWire(): WireId | null {
    return this.board.hintOrder.find((id) => !this.isCorrect(id)) ?? null;
  }

  /**
   * Draws one wire as the stored solution has it ("Show me one wire"). Any other wire lying across
   * its path is cleared first, since a wire may never cross another. Returns the wires it cleared.
   */
  drawSolution(id: WireId): WireId[] {
    const solution = this.board.wires.find((w) => w.id === id)!.solution;
    const cleared: WireId[] = [];
    for (const cell of solution) {
      const other = this.owner[this.index(cell)];
      if (other && other !== id) {
        this.clear(other);
        cleared.push(other);
      }
    }
    this.clear(id);
    const path = this.paths.get(id)!;
    for (const cell of solution) {
      path.push(cell);
      this.owner[this.index(cell)] = id;
    }
    return cleared;
  }

  /** The whole stored solution, for the debug solver. */
  drawEverySolution(): void {
    this.reset();
    for (const wire of this.board.wires) this.drawSolution(wire.id);
  }
}

/**
 * Counts the ways to join every pair on a board with every cell used and no wire crossing another,
 * stopping at `limit`. Brute force with two cuts: a free cell needs two neighbours a wire could
 * still come and go by, and a terminal not yet reached needs one. That is what keeps a 6 x 6 board
 * to a few milliseconds.
 */
export function countSolutions(board: Board, limit = 2): number {
  const n = board.size;
  const FREE = -1;
  const grid = new Int8Array(n * n).fill(FREE);
  /** The terminal each cell is, as wire index * 2 + which end, or -1. */
  const terminalOf = new Int8Array(n * n).fill(-1);
  board.wires.forEach((wire, w) => {
    wire.ends.forEach((end, e) => {
      grid[end[0] * n + end[1]] = w;
      terminalOf[end[0] * n + end[1]] = w * 2 + e;
    });
  });
  const STEPS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
  let count = 0;

  /** Whether the board can still be finished with wire `w` at `head`, going to its second terminal. */
  function viable(w: number, head: number): boolean {
    const target = board.wires[w].ends[1][0] * n + board.wires[w].ends[1][1];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const i = r * n + c;
        const isFree = grid[i] === FREE;
        const t = terminalOf[i];
        // A terminal still waiting for its wire: the current wire's target, or either end of a
        // wire not started yet.
        const waiting = t >= 0 && ((i === target && i !== head) || t >> 1 > w);
        if (!isFree && !waiting) continue;
        let ways = 0;
        for (const [dr, dc] of STEPS) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
          const j = rr * n + cc;
          const tj = terminalOf[j];
          if (grid[j] === FREE || j === head || (j === target && j !== head) || (tj >= 0 && tj >> 1 > w)) ways++;
        }
        if (ways < (isFree ? 2 : 1)) return false;
      }
    }
    return true;
  }

  function route(w: number, r: number, c: number): void {
    if (count >= limit) return;
    const [tr, tc] = board.wires[w].ends[1];
    for (const [dr, dc] of STEPS) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
      const j = rr * n + cc;
      if (rr === tr && cc === tc) {
        // This wire is joined: on to the next, or count the board if it is full.
        if (w + 1 === board.wires.length) {
          if (grid.every((g) => g !== FREE)) count++;
        } else {
          const [sr, sc] = board.wires[w + 1].ends[0];
          if (viable(w + 1, sr * n + sc)) route(w + 1, sr, sc);
        }
        if (count >= limit) return;
        continue;
      }
      if (grid[j] !== FREE) continue;
      grid[j] = w;
      if (viable(w, j)) route(w, rr, cc);
      grid[j] = FREE;
      if (count >= limit) return;
    }
  }

  const [r0, c0] = board.wires[0].ends[0];
  route(0, r0, c0);
  return count;
}

/** How often a ghost wire comes back after the first, in seconds: the brief names the first only. */
export const GHOST_EVERY = 10;

export interface HintTimes {
  /** Seconds of open panel before ORION's line. */
  orionAt: number;
  /** Before the first ghost wire, how long each one shows, and how long until the next. */
  ghostAt: number;
  ghostSeconds: number;
  ghostEvery: number;
  /** Before "Show me one wire" is offered. */
  buttonAt: number;
}

/** The numbers the ladder reads from content/tuning.ts (RELINK), named here so this file imports nothing. */
export interface HintTuning {
  HINT_ORION: number;
  HINT_GHOST: number;
  HINT_BUTTON: number;
  GHOST_SECONDS: number;
  ENGINEERING_HINT: number;
}

/**
 * The ladder's times for a player. Engineering 2 or more brings the first hint sooner (the theme
 * layer: a stat changes how a puzzle plays); the later rungs stay where they are.
 */
export function hintTimes(tuning: HintTuning, engineering: number): HintTimes {
  return {
    orionAt: tuning.HINT_ORION * (engineering >= 2 ? tuning.ENGINEERING_HINT : 1),
    ghostAt: tuning.HINT_GHOST,
    ghostSeconds: tuning.GHOST_SECONDS,
    ghostEvery: GHOST_EVERY,
    buttonAt: tuning.HINT_BUTTON,
  };
}

export interface HintEvents {
  /** ORION's line, and the first wire's terminals pulse. */
  orion(): void;
  /** A ghost of the next wire appears (true) or fades (false). */
  ghost(showing: boolean): void;
  /** "Show me one wire" is offered from now on. */
  button(): void;
}

/**
 * The hint ladder: help that arrives by itself, so nobody is stuck at the board for good. It only
 * counts the time it is ticked, and the panel ticks it only while it is open and unsolved.
 */
export class HintLadder {
  /** Seconds of open panel so far. */
  elapsed = 0;
  private readonly times: HintTimes;
  private readonly events: HintEvents;
  private saidOrion = false;
  private offeredButton = false;
  private nextGhostAt: number;
  private ghostUntil = -1;

  constructor(times: HintTimes, events: HintEvents) {
    this.times = times;
    this.events = events;
    this.nextGhostAt = times.ghostAt;
  }

  tick(dt: number): void {
    this.elapsed += dt;
    const t = this.elapsed;
    if (!this.saidOrion && t >= this.times.orionAt) {
      this.saidOrion = true;
      this.events.orion();
    }
    // In order, so one long step (a tab left in the background) shows a ghost and fades it again
    // rather than leaving it up.
    for (;;) {
      if (this.ghostUntil >= 0 && t >= this.ghostUntil) {
        this.ghostUntil = -1;
        this.events.ghost(false);
      } else if (this.ghostUntil < 0 && t >= this.nextGhostAt) {
        this.ghostUntil = this.nextGhostAt + this.times.ghostSeconds;
        this.nextGhostAt += this.times.ghostEvery;
        this.events.ghost(true);
      } else break;
    }
    if (!this.offeredButton && t >= this.times.buttonAt) {
      this.offeredButton = true;
      this.events.button();
    }
  }
}
