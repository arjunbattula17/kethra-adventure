/**
 * OFF-WATCH's high-score tables (DECISIONS D-55): a top five per game, pre-filled with the crew's
 * own scores. Plain data and pure functions, no imports, so tools/test-arcade-rules.mjs loads it in
 * Node. Storage is scores.ts's.
 *
 * The crew's initials: SVL is the survey lead (the player, LORE.md "The player"), MBK and CAR the two
 * crew in cold sleep. SVL's PERIMETER run, set at 02:09 on Day 23, five minutes before the doors
 * were locked, is a clue nothing on screen explains.
 */
export type GameId = 'perimeter' | 'hullBreaker' | 'cargoShift';
export const GAME_IDS: GameId[] = ['perimeter', 'hullBreaker', 'cargoShift'];

export interface ScoreEntry {
  initials: string;
  score: number;
  /** In-fiction time stamp, e.g. "D23 · 02:09". */
  when: string;
  /** A score the crew set before the player played: never the player's to overwrite. */
  crew?: boolean;
}

export const TABLE_SIZE = 5;

export const CREW_SCORES: Record<GameId, ScoreEntry[]> = {
  perimeter: [
    { initials: 'SVL', score: 6840, when: 'D23 · 02:09', crew: true },
    { initials: 'MBK', score: 5210, when: 'D21 · 22:40', crew: true },
    { initials: 'CAR', score: 4475, when: 'D18 · 19:05', crew: true },
    { initials: 'SVL', score: 3960, when: 'D16 · 01:52', crew: true },
    { initials: 'MBK', score: 2730, when: 'D12 · 23:15', crew: true },
  ],
  hullBreaker: [
    { initials: 'CAR', score: 4620, when: 'D19 · 20:31', crew: true },
    { initials: 'MBK', score: 3350, when: 'D15 · 21:08', crew: true },
    { initials: 'SVL', score: 2190, when: 'D09 · 00:47', crew: true },
  ],
  cargoShift: [
    { initials: 'MBK', score: 22, when: 'D11 · 13:02', crew: true },
    { initials: 'CAR', score: 17, when: 'D14 · 21:47', crew: true },
  ],
};

/** What the arcade keeps between visits. */
export interface ArcadeData {
  v: 1;
  tables: Record<GameId, ScoreEntry[]>;
  /** CARGO SHIFT: the fewest moves the player has solved each level in, or null. */
  cargoBest: (number | null)[];
  /** The initials last entered, offered first next time. */
  initials: string;
}

export function freshArcadeData(cargoLevels: number): ArcadeData {
  return {
    v: 1,
    tables: { perimeter: CREW_SCORES.perimeter.map((e) => ({ ...e })), hullBreaker: CREW_SCORES.hullBreaker.map((e) => ({ ...e })), cargoShift: CREW_SCORES.cargoShift.map((e) => ({ ...e })) },
    cargoBest: new Array(cargoLevels).fill(null),
    initials: 'YOU',
  };
}

/** Reads saved data, falling back to a fresh table for anything missing or malformed. */
export function parseArcadeData(raw: string | null, cargoLevels: number): ArcadeData {
  const fresh = freshArcadeData(cargoLevels);
  if (!raw) return fresh;
  try {
    const d = JSON.parse(raw) as Partial<ArcadeData>;
    if (d.v !== 1) return fresh;
    for (const id of GAME_IDS) {
      const t = d.tables?.[id];
      if (Array.isArray(t) && t.every((e) => typeof e?.initials === 'string' && Number.isFinite(e.score) && typeof e.when === 'string')) fresh.tables[id] = t.slice(0, TABLE_SIZE);
    }
    if (Array.isArray(d.cargoBest)) for (let i = 0; i < cargoLevels; i++) fresh.cargoBest[i] = Number.isFinite(d.cargoBest[i]) ? (d.cargoBest[i] as number) : null;
    if (typeof d.initials === 'string' && /^[A-Z0-9]{3}$/.test(d.initials)) fresh.initials = d.initials;
  } catch {
    return fresh;
  }
  return fresh;
}

/** Where `score` would stand in `table` (0 is first), or -1 if it does not make the top five. Ties go below. */
export function rankFor(table: ScoreEntry[], score: number): number {
  if (score <= 0) return -1;
  let rank = table.length;
  for (let i = 0; i < table.length; i++) {
    if (score > table[i].score) {
      rank = i;
      break;
    }
  }
  return rank < TABLE_SIZE ? rank : -1;
}

/** `entry` placed in `table` at its rank, the table cut to five. Returns the rank, or -1. */
export function insertScore(table: ScoreEntry[], entry: ScoreEntry): number {
  const rank = rankFor(table, entry.score);
  if (rank < 0) return -1;
  table.splice(rank, 0, entry);
  table.length = Math.min(table.length, TABLE_SIZE);
  return rank;
}

/** The best score in a table, 0 if it is empty. */
export function best(table: ScoreEntry[]): number {
  return table.reduce((m, e) => Math.max(m, e.score), 0);
}

/** Moves the initials' letter at `slot` by `dir` through A-Z then 0-9. */
export function stepInitial(initials: string, slot: number, dir: 1 | -1): string {
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const chars = initials.padEnd(3, 'A').slice(0, 3).split('');
  const i = ABC.indexOf(chars[slot]);
  chars[slot] = ABC[(((i < 0 ? 0 : i) + dir) % ABC.length + ABC.length) % ABC.length];
  return chars.join('');
}

/** The time stamp for a score the player sets: Day 24 (the day after the event, LORE.md) at the clock's hour. */
export function stampNow(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `D24 · ${hh}:${mm}`;
}
