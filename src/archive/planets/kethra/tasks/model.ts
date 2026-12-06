/**
 * The rules of Kethra's three tasks, with nothing drawn: what the panels (roots.ts, sluice.ts,
 * rite.ts) show and what tools/test-kethra-tasks.mjs checks. No imports, so Node loads it as it is.
 *
 * Each task is one quick action with one way to be wrong:
 *   light roots   join each of four roots to the socket with its own sign.
 *   sluice gates  press the ten gate-keys in order, one to ten.
 *   the Rite      give back the pattern the Heart shows, which grows by one note a round.
 */

export type Sign = 'wave' | 'sun' | 'leaf' | 'ring';
export const SIGNS: Sign[] = ['wave', 'sun', 'leaf', 'ring'];

/** A repeatable random stream. */
export function stream(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// --- Light roots ------------------------------------------------------------------------------------

export class RootsGame {
  /** The sign on each root coming from the tree, top to bottom. */
  readonly from: Sign[];
  /** The sign on each socket leading to the lamps, top to bottom. */
  readonly to: Sign[];
  /** For each root, the socket it is joined to, or -1. */
  readonly joined: number[];

  constructor(rand: () => number) {
    this.from = shuffled(SIGNS, rand);
    // Never straight across: four level lines would be no task at all.
    do this.to = shuffled(SIGNS, rand);
    while (this.to.every((sign, i) => sign === this.from[i]));
    this.joined = this.from.map(() => -1);
  }

  /** The socket a root belongs in. */
  matchFor(root: number): number {
    return this.to.indexOf(this.from[root]);
  }

  /** Joins a root to a socket if their signs agree. A joined root or socket stays as it is. */
  join(root: number, socket: number): 'joined' | 'wrong' | 'taken' {
    if (this.joined[root] !== -1 || this.joined.includes(socket)) return 'taken';
    if (this.from[root] !== this.to[socket]) return 'wrong';
    this.joined[root] = socket;
    return 'joined';
  }

  get done(): boolean {
    return this.joined.every((socket) => socket !== -1);
  }
}

// --- Sluice gates -----------------------------------------------------------------------------------

export const GATES = 10;

export class SluiceGame {
  /** The number on each key, in the order the keys are laid out. */
  readonly keys: number[];
  /** The number that must be pressed next. */
  next = 1;

  constructor(rand: () => number) {
    const numbers = Array.from({ length: GATES }, (_, i) => i + 1);
    // Never already in order.
    do this.keys = shuffled(numbers, rand);
    while (this.keys.every((n, i) => n === i + 1));
  }

  /**
   * Presses the key carrying `number`. Out of turn, every gate drops shut and the count starts
   * again from one. A key already opened does nothing.
   */
  press(number: number): 'opened' | 'done' | 'reset' | 'ignored' {
    if (number < this.next) return 'ignored';
    if (number !== this.next) {
      this.next = 1;
      return 'reset';
    }
    this.next++;
    return this.next > GATES ? 'done' : 'opened';
  }

  get done(): boolean {
    return this.next > GATES;
  }
}

// --- The Rite ---------------------------------------------------------------------------------------

export const PETALS = 6;

export class RiteGame {
  /** The whole pattern: round n shows and asks for its first n notes. */
  readonly pattern: number[];
  /** The round being played, from 1. */
  round = 1;
  /** How many notes of this round have been given back. */
  given = 0;

  constructor(rand: () => number, rounds: number) {
    this.pattern = [];
    while (this.pattern.length < rounds) {
      const petal = Math.floor(rand() * PETALS);
      // No note twice running: two flashes of one petal are hard to tell from one.
      if (petal !== this.pattern[this.pattern.length - 1]) this.pattern.push(petal);
    }
  }

  get rounds(): number {
    return this.pattern.length;
  }

  /** The notes the Heart shows this round. */
  get shown(): number[] {
    return this.pattern.slice(0, this.round);
  }

  /**
   * Gives back one note. A wrong note starts this round's answer again (the Heart shows the round
   * once more); the rounds already sung are kept.
   */
  press(petal: number): 'good' | 'round' | 'done' | 'wrong' {
    if (this.done) return 'done';
    if (petal !== this.pattern[this.given]) {
      this.given = 0;
      return 'wrong';
    }
    this.given++;
    if (this.given < this.round) return 'good';
    this.given = 0;
    this.round++;
    return this.done ? 'done' : 'round';
  }

  get done(): boolean {
    return this.round > this.pattern.length;
  }
}
