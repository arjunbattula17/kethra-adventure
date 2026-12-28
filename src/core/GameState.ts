import { bus } from './EventBus';
import { HINTS, PUZZLE_ORDER, newPerformance } from '../ship/wake/performance';
import type { Performance, PuzzleId } from '../ship/wake/performance';

export type AttributeKey =
  | 'insight'
  | 'archaeology'
  | 'engineering'
  | 'traversal'
  | 'persuasion'
  | 'perception';

export type ShipSystemKey =
  | 'navigation'
  | 'communications'
  | 'hyperdrive'
  | 'shields'
  | 'lifeSupport'
  | 'scanner'
  | 'powerDistribution';

export interface ShipSystemState {
  label: string;
  damaged: boolean;
  repaired: boolean;
  progress: number; // 0-100
  requiredResource: string | null;
  requiredAmount: number;
  haveAmount: number;
}

export interface JournalLogEntry {
  id: string;
  title: string;
  body: string;
  corrupted: boolean;
  timestamp: string;
  unlocked: boolean;
}

export interface Clue {
  id: string;
  title: string;
  summary: string;
  source: string;
}

export interface ClueConnection {
  a: string;
  b: string;
  insight: string;
}

export interface SceneId {
  scene:
    | 'ship_interior'
    | 'galaxy_map'
    | 'planet_kethra'
    | 'planet_vessek';
}

export interface GameStateData {
  scene: SceneId['scene'];
  flags: string[];
  attributes: Record<AttributeKey, number>;
  xp: number;
  level: number;
  unspentPoints: number;
  shipSystems: Record<ShipSystemKey, ShipSystemState>;
  inventory: string[];
  journalLogs: JournalLogEntry[];
  clues: Clue[];
  clueConnections: ClueConnection[];
  objective: string;
  /** A quieter second line under the objective: what else is there, if the player wants it. */
  objectiveNote: string;
  planetsUnlocked: string[];
  playerPosition: { x: number; y: number; z: number } | null;
  /** The course locked by Belt Run (MG1), with `points` as flat x,y,z triples in Mkm. */
  course: PlottedCourse | null;
  /** How each puzzle went: mistakes, hints used, hints offered (ship/wake/performance.ts). ORION's lines read this. */
  performance: Performance;
  /** What the story has put in the player's hands (ship/story): the repair kit, the bargain, and the hull in the run. */
  story: StoryState;
}

/** The three things built at Carrow's workbench (ship/craft). */
export type KitPart = 'patch' | 'fuse' | 'sealant';
export const KIT_PARTS: readonly KitPart[] = ['patch', 'fuse', 'sealant'];
/** Not built, built, or built with better salvage. */
export type KitGrade = 0 | 1 | 2;

export interface StoryState {
  kit: Record<KitPart, KitGrade>;
  /** What the stabiliser cost: nothing yet, half of the spare drive core, or all of it. */
  paid: 'none' | 'half' | 'whole';
  /** The hull's strength at the start of the stretch of the run being flown, 0 to 100 and a little over. */
  hull: number;
}

export interface PlottedCourse {
  points: number[];
  days: number;
  cells: number;
}

function defaultShipSystems(): Record<ShipSystemKey, ShipSystemState> {
  return {
    navigation: { label: 'Navigation Array', damaged: true, repaired: false, progress: 0, requiredResource: 'resonant_crystal', requiredAmount: 3, haveAmount: 0 },
    communications: { label: 'Long-Range Comms', damaged: true, repaired: false, progress: 0, requiredResource: 'conduit_alloy', requiredAmount: 2, haveAmount: 0 },
    hyperdrive: { label: 'Hyperdrive Core', damaged: true, repaired: false, progress: 0, requiredResource: 'stellar_core_shard', requiredAmount: 1, haveAmount: 0 },
    shields: { label: 'Deflector Shields', damaged: true, repaired: false, progress: 0, requiredResource: 'conduit_alloy', requiredAmount: 3, haveAmount: 0 },
    lifeSupport: { label: 'Life Support', damaged: false, repaired: true, progress: 100, requiredResource: null, requiredAmount: 0, haveAmount: 0 },
    scanner: { label: 'Deep Scanner', damaged: true, repaired: false, progress: 0, requiredResource: 'resonant_crystal', requiredAmount: 1, haveAmount: 0 },
    powerDistribution: { label: 'Power Distribution', damaged: true, repaired: false, progress: 40, requiredResource: 'conduit_alloy', requiredAmount: 1, haveAmount: 0 },
  };
}

function defaultAttributes(): Record<AttributeKey, number> {
  return { insight: 1, archaeology: 1, engineering: 1, traversal: 1, persuasion: 1, perception: 1 };
}

function defaultState(): GameStateData {
  return {
    scene: 'ship_interior',
    flags: [],
    attributes: defaultAttributes(),
    xp: 0,
    level: 1,
    unspentPoints: 0,
    shipSystems: defaultShipSystems(),
    inventory: [],
    journalLogs: [],
    clues: [],
    clueConnections: [],
    objective: 'Systems rebooting...',
    objectiveNote: '',
    planetsUnlocked: [],
    playerPosition: null,
    course: null,
    performance: newPerformance(),
    story: { kit: { patch: 0, fuse: 0, sealant: 0 }, paid: 'none', hull: 100 },
  };
}

/**
 * How the player did on the flight that stood where the debris laser does (DECISIONS D-59, undone by D-64),
 * from a save made then, under the laser's names. The next lock's line goes by it. One left part-way
 * through has nothing the laser can use, and starts it clean.
 */
function fromFlight(performance: Record<string, unknown>): Record<string, unknown> | undefined {
  const old = performance.approach as Record<string, unknown> | null | undefined;
  if (old?.solved !== true) return undefined;
  // Guidance was its one hint, as aim assist is the laser's.
  const helped = Array.isArray(old.hintsUsed) && old.hintsUsed.includes('guide');
  return { mistakes: old.mistakes, hintsUsed: helped ? ['assist'] : [], solved: true };
}

/**
 * Backfills a parsed save against the current shape.
 *
 * loadFrom used to assign the parsed JSON straight onto `data`, so a save written before a field
 * existed left that field `undefined` and the first read of it threw — and the save shape has kept
 * changing. Starting from the defaults and copying across only what is present and the right type
 * means an old save loads with new fields at their defaults rather than crashing, and a corrupt one
 * degrades to a playable state instead of a TypeError.
 *
 * The two keyed records are merged per key, not wholesale, so an attribute or ship system added
 * after a save was written gets its default entry instead of being missing. Ship systems keep their
 * progress from the save but take `label` from the current code, since that is content rather than
 * player state.
 */
function migrateSave(raw: unknown): GameStateData {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const saved = raw as Record<string, unknown>;

  const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const str = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);
  // Lists keep only elements of the right kind: a null or a number among the journal entries used
  // to reach code that reads their fields, and threw.
  const strs = (v: unknown, d: string[]): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : d);
  const recs = <T,>(v: unknown, d: T[], ...keys: string[]): T[] =>
    Array.isArray(v) ? (v.filter((x) => !!x && typeof x === 'object' && keys.every((k) => typeof (x as Record<string, unknown>)[k] === 'string')) as T[]) : d;

  base.scene = str(saved.scene, base.scene) as GameStateData['scene'];
  base.objective = str(saved.objective, base.objective);
  base.objectiveNote = str(saved.objectiveNote, base.objectiveNote);
  base.xp = Math.max(0, num(saved.xp, base.xp));
  // Clamped to at least 1: gainXp's threshold is level * 100, so a level of 0 from a corrupt save
  // would make its loop never terminate.
  base.level = Math.max(1, Math.floor(num(saved.level, base.level)));
  // gainXp levels up whenever xp reaches level * 100, so a real save never holds more; a huge one
  // (xp 1e20: subtracting 100 doesn't change it) would keep that loop going for good.
  base.xp = Math.min(base.xp, base.level * 100 - 1);
  base.unspentPoints = Math.max(0, Math.floor(num(saved.unspentPoints, base.unspentPoints)));
  base.flags = strs(saved.flags, base.flags);
  // The plate cut clean off the last slab, whichever name of its ship the save has it under.
  base.inventory = strs(saved.inventory, base.inventory).map((id) => (id.endsWith('Plate') ? 'meridianPlate' : id));
  base.journalLogs = recs<JournalLogEntry>(saved.journalLogs, base.journalLogs, 'id');
  base.clues = recs<Clue>(saved.clues, base.clues, 'id');
  base.clueConnections = recs<ClueConnection>(saved.clueConnections, base.clueConnections, 'a', 'b');
  base.planetsUnlocked = strs(saved.planetsUnlocked, base.planetsUnlocked);

  const pos = saved.playerPosition as GameStateData['playerPosition'];
  base.playerPosition =
    pos && typeof pos === 'object' && typeof pos.x === 'number' && typeof pos.y === 'number' && typeof pos.z === 'number'
      ? { x: pos.x, y: pos.y, z: pos.z }
      : null;

  const course = saved.course as Partial<PlottedCourse> | null | undefined;
  base.course =
    course && Array.isArray(course.points) && course.points.every((n) => typeof n === 'number') && course.points.length % 3 === 0
      ? { points: [...course.points], days: num(course.days, 0), cells: num(course.cells, 0) }
      : null;

  const savedAttributes = (saved.attributes ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(base.attributes) as AttributeKey[]) {
    // At least 1, where every attribute starts: nothing in play lowers one.
    base.attributes[key] = Math.max(1, num(savedAttributes[key], base.attributes[key]));
  }

  const savedSystems = (saved.shipSystems ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(base.shipSystems) as ShipSystemKey[]) {
    const entry = savedSystems[key];
    if (entry && typeof entry === 'object') {
      base.shipSystems[key] = { ...base.shipSystems[key], ...(entry as Partial<ShipSystemState>), label: base.shipSystems[key].label };
    }
  }

  const savedPerformance = (saved.performance ?? {}) as Record<string, unknown>;
  for (const id of PUZZLE_ORDER) {
    const entry = (savedPerformance[id] ?? (id === 'clearance' ? fromFlight(savedPerformance) : undefined)) as Record<string, unknown> | undefined;
    if (!entry || typeof entry !== 'object') continue;
    const record = base.performance[id];
    record.mistakes = Math.max(0, Math.floor(num(entry.mistakes, 0)));
    // Only hints this puzzle has, each once: the count offered is the code's, not the save's.
    record.hintsUsed = HINTS[id].filter((name) => strs(entry.hintsUsed, []).includes(name));
    record.solved = entry.solved === true;
  }

  const savedStory = (saved.story ?? {}) as Record<string, unknown>;
  const savedKit = (savedStory.kit ?? {}) as Record<string, unknown>;
  for (const part of KIT_PARTS) if (savedKit[part] === 1 || savedKit[part] === 2) base.story.kit[part] = savedKit[part];
  if (savedStory.paid === 'half' || savedStory.paid === 'whole') base.story.paid = savedStory.paid;
  base.story.hull = Math.min(200, Math.max(1, num(savedStory.hull, base.story.hull)));

  return base;
}

export class GameState {
  data: GameStateData = defaultState();

  hasFlag(flag: string): boolean {
    return this.data.flags.includes(flag);
  }

  setFlag(flag: string): void {
    if (!this.hasFlag(flag)) {
      this.data.flags.push(flag);
      bus.emit('flag:set', flag);
    }
  }

  /** A mistake at a puzzle, as performance.ts defines one for it. */
  noteMistake(puzzle: PuzzleId): void {
    this.data.performance[puzzle].mistakes += 1;
    bus.emit('performance:changed', puzzle);
  }

  /** A hint shown or asked for, by its name in performance.ts's HINTS; counted once. */
  noteHint(puzzle: PuzzleId, hint: string): void {
    const used = this.data.performance[puzzle].hintsUsed;
    if (used.includes(hint) || !HINTS[puzzle].includes(hint)) return;
    used.push(hint);
    bus.emit('performance:changed', puzzle);
  }

  notePuzzleSolved(puzzle: PuzzleId): void {
    this.data.performance[puzzle].solved = true;
  }

  /** Sets the objective and its optional second line; a new objective without one clears the old. */
  setObjective(text: string, note = ''): void {
    this.data.objective = text;
    this.data.objectiveNote = note;
    bus.emit('objective:changed', text);
  }

  addAttributeXp(key: AttributeKey, amount: number): void {
    this.data.attributes[key] += amount;
    bus.emit('attribute:changed', { key, value: this.data.attributes[key] });
    this.gainXp(amount * 10);
  }

  /** Spends one unspent skill point on a stat. No XP: points come from levelling, not from use. */
  spendPoint(key: AttributeKey): boolean {
    if (this.data.unspentPoints <= 0) return false;
    this.data.unspentPoints -= 1;
    this.data.attributes[key] += 1;
    bus.emit('attribute:changed', { key, value: this.data.attributes[key] });
    return true;
  }

  /** A skill point for a level finished. It comes with its rank, so the sheet's bar starts again. */
  grantPoint(): void {
    this.gainXp(this.data.level * 100 - this.data.xp);
  }

  /** Something picked up, traded for or given, by its name in content/strings.ts (`item.*`). True the first time. */
  addItem(id: string): boolean {
    if (this.data.inventory.includes(id)) return false;
    this.data.inventory.push(id);
    bus.emit('item:added', id);
    return true;
  }

  hasItem(id: string): boolean {
    return this.data.inventory.includes(id);
  }

  gainXp(amount: number): void {
    this.data.xp += amount;
    // A loop, not a single check: a grant large enough to cross two thresholds at once used to
    // award one level and carry the rest as xp, quietly under-levelling the player. Terminates
    // because the threshold grows with each level and xp only falls; migrateSave clamps level to
    // at least 1 so the threshold can never be zero.
    for (let nextLevelAt = this.data.level * 100; this.data.xp >= nextLevelAt; nextLevelAt = this.data.level * 100) {
      this.data.xp -= nextLevelAt;
      this.data.level += 1;
      this.data.unspentPoints += 1;
      bus.emit('level:up', this.data.level);
    }
    bus.emit('xp:changed', this.data.xp);
  }

  addClue(clue: Clue): void {
    if (this.data.clues.find((c) => c.id === clue.id)) return;
    this.data.clues.push(clue);
    bus.emit('clue:added', clue);
  }

  connectClues(a: string, b: string, insight: string): void {
    if (this.data.clueConnections.some((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a))) return;
    this.data.clueConnections.push({ a, b, insight });
    bus.emit('clue:connected', { a, b, insight });
  }

  unlockLog(id: string): void {
    const log = this.data.journalLogs.find((l) => l.id === id);
    if (log) {
      log.unlocked = true;
      bus.emit('log:unlocked', log);
    }
  }

  addResource(resource: string, amount: number): void {
    for (const key of Object.keys(this.data.shipSystems) as ShipSystemKey[]) {
      const sys = this.data.shipSystems[key];
      if (sys.requiredResource === resource) {
        sys.haveAmount = Math.min(sys.requiredAmount, sys.haveAmount + amount);
      }
    }
    bus.emit('resource:added', { resource, amount });
  }

  canRepair(key: ShipSystemKey): boolean {
    const sys = this.data.shipSystems[key];
    return sys.damaged && !sys.repaired && sys.haveAmount >= sys.requiredAmount;
  }

  repairSystem(key: ShipSystemKey): boolean {
    if (!this.canRepair(key)) return false;
    const sys = this.data.shipSystems[key];
    sys.repaired = true;
    sys.damaged = false;
    sys.progress = 100;
    sys.haveAmount = 0;
    bus.emit('ship:repaired', key);
    return true;
  }

  toJSON(): string {
    return JSON.stringify(this.data);
  }

  loadFrom(json: string): void {
    this.data = migrateSave(JSON.parse(json));
    bus.emit('state:loaded', this.data);
  }
}

export const gameState = new GameState();
