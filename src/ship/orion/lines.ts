/**
 * What ORION's walking frame says, and when it may. The words are `orion.*` in content/strings.ts,
 * twelve at most like the rest of ORION's; this file only groups them and gates them. A line that
 * names something is held back until the player has found that thing for themselves, so the frame
 * never gets ahead of the story the director tells (ship/wake/WakeDirector.ts).
 *
 * No imports, so tools/test-orion.mjs loads it straight into Node.
 */
import type { StringKey } from '../../content/strings';
import type { Beat } from '../wake/beats';
import type { Sight } from './mind';

/** What the player has found out so far. */
export interface Known {
  /** Whether the story has come as far as a beat. */
  reached(beat: Beat): boolean;
  /** The rooms the player has seen into (shipLayout's zone ids). */
  seen: ReadonlySet<string>;
}

/** The lines it has more than one way of saying: it takes them in turn and never the same twice running. */
export const ORION_LINES = {
  leadGo: ['orion.lead.go.1', 'orion.lead.go.2', 'orion.lead.go.3'],
  leadWait: ['orion.lead.wait.1', 'orion.lead.wait.2', 'orion.lead.wait.3'],
  leadBarred: ['orion.lead.barred.1', 'orion.lead.barred.2', 'orion.lead.barred.3'],
  withGo: ['orion.with.go.1', 'orion.with.go.2'],
  stay: ['orion.stay.1', 'orion.stay.2'],
  lost: ['orion.lost.1', 'orion.lost.2'],
  door: ['orion.lead.door.1', 'orion.lead.door.2', 'orion.lead.door.3'],
  box: ['orion.lead.box.1', 'orion.lead.box.2', 'orion.lead.box.3'],
  seat: ['orion.lead.seat.1', 'orion.lead.seat.2', 'orion.lead.seat.3'],
} as const satisfies Record<string, readonly StringKey[]>;

export type LineGroup = keyof typeof ORION_LINES;

/** What each room is for, said once: the first time it is asked there, or as it walks the player through. */
export const ROOM_LINES: Record<string, StringKey> = {
  watch: 'orion.room.watch',
  commons: 'orion.room.commons',
  electrical: 'orion.room.electrical',
  turret: 'orion.room.turret',
  bridge: 'orion.room.bridge',
  cargo: 'orion.room.cargo',
  portEngine: 'orion.room.portEngine',
  stbdEngine: 'orion.room.stbdEngine',
  driveCore: 'orion.room.driveCore',
  medBay: 'orion.room.medBay',
  security: 'orion.room.security',
  staffRoom: 'orion.room.staffRoom',
  crewQuarters: 'orion.room.crewQuarters',
  survey: 'orion.room.survey',
  lifeSupport: 'orion.room.lifeSupport',
  comms: 'orion.room.comms',
  deflectors: 'orion.room.deflectors',
  watchPass: 'orion.room.hall',
  foreSpine: 'orion.room.hall',
  foreCorridor: 'orion.room.hall',
  portPassage: 'orion.room.hall',
  aftSpine: 'orion.room.hall',
  portLink: 'orion.room.hall',
  stbdLink: 'orion.room.hall',
};

/** How it names a room in a sentence. */
export const PLACE_NAMES: Record<string, StringKey> = {
  watch: 'orion.place.watch',
  commons: 'orion.place.commons',
  electrical: 'orion.place.electrical',
  turret: 'orion.place.turret',
  bridge: 'orion.place.bridge',
  cargo: 'orion.place.cargo',
  portEngine: 'orion.place.portEngine',
  stbdEngine: 'orion.place.stbdEngine',
  driveCore: 'orion.place.driveCore',
  medBay: 'orion.place.medBay',
  security: 'orion.place.security',
  staffRoom: 'orion.place.staffRoom',
  crewQuarters: 'orion.place.crewQuarters',
  survey: 'orion.place.survey',
  lifeSupport: 'orion.place.lifeSupport',
  comms: 'orion.place.comms',
  deflectors: 'orion.place.deflectors',
  watchPass: 'orion.place.hall',
  foreSpine: 'orion.place.hall',
  foreCorridor: 'orion.place.hall',
  portPassage: 'orion.place.hall',
  aftSpine: 'orion.place.hall',
  portLink: 'orion.place.hall',
  stbdLink: 'orion.place.hall',
};

/** What it says on bringing the player to each kind of thing, taken in turn; for the power board, only the plain line. */
export const ARRIVAL_LINES = {
  door: ORION_LINES.door,
  box: ORION_LINES.box,
  seat: ORION_LINES.seat,
  board: ['orion.lead.here'],
} as const satisfies Record<string, readonly StringKey[]>;

/**
 * What it remarks on in passing, where the layout has it (ship/interior/shipLayout.ts): the status
 * column and the hold's doorway. No door that is locked is among them: that one will not open is the
 * player's to find out by trying it, and the game tells them then.
 */
export function sightsIn(column: { x: number; z: number }, doorway: (id: string) => { x: number; z: number }): Sight[] {
  const hold = doorway('aftCargo');
  return [
    { key: 'orion.note.column', x: column.x, z: column.z, r: 5 },
    { key: 'orion.note.aft', x: hold.x, z: hold.z, r: 6 },
  ];
}

const AFT_ROOMS = ['cargo', 'portEngine', 'stbdEngine', 'portLink', 'stbdLink', 'driveCore'];

/**
 * The lines that wait on something: each with what the player must have found first. A line not
 * listed needs only the power back, which the frame sleeps without.
 */
const GATES: Partial<Record<StringKey, (k: Known) => boolean>> = {
  // The lock's box is found by trying the door, which is what moves the story on to the box.
  'orion.lead.box.1': (k) => k.reached('bypassA'),
  'orion.lead.box.2': (k) => k.reached('bypassA'),
  'orion.lead.box.3': (k) => k.reached('bypassA'),
  'orion.lead.seat.1': (k) => k.reached('flightSeat'),
  'orion.lead.seat.2': (k) => k.reached('flightSeat'),
  'orion.lead.seat.3': (k) => k.reached('flightSeat'),
  // That the ship can be flown from there is the Flight Bay's to show.
  'orion.room.turret': (k) => k.reached('flightSeat') && k.seen.has('turret'),
  'orion.room.bridge': (k) => k.reached('pilot') && k.seen.has('bridge'),
  'orion.room.watch': (k) => k.seen.has('watch'),
  'orion.room.commons': (k) => k.seen.has('commons'),
  'orion.room.electrical': (k) => k.seen.has('electrical'),
  'orion.room.cargo': (k) => k.seen.has('cargo'),
  'orion.room.portEngine': (k) => k.seen.has('portEngine'),
  'orion.room.stbdEngine': (k) => k.seen.has('stbdEngine'),
  'orion.room.driveCore': (k) => k.seen.has('driveCore'),
  // The rooms nobody has to visit (DECISIONS D-58): each is its own to show.
  'orion.room.medBay': (k) => k.seen.has('medBay'),
  'orion.room.security': (k) => k.seen.has('security'),
  'orion.room.staffRoom': (k) => k.seen.has('staffRoom'),
  'orion.room.crewQuarters': (k) => k.seen.has('crewQuarters'),
  'orion.room.survey': (k) => k.seen.has('survey'),
  'orion.room.lifeSupport': (k) => k.seen.has('lifeSupport'),
  'orion.room.comms': (k) => k.seen.has('comms'),
  'orion.room.deflectors': (k) => k.seen.has('deflectors'),
  // ORION's own request about the aft rooms comes first (orion.aft.ask, in the aft passage).
  'orion.note.aft': (k) => k.seen.has('aftSpine') && AFT_ROOMS.some((id) => k.seen.has(id)),
  'orion.note.column': (k) => k.seen.has('commons'),
};

/** Whether a line may be said yet. Nothing may before the lights are back. */
export function allowed(key: StringKey, known: Known): boolean {
  if (!known.reached('doorA')) return false;
  return GATES[key]?.(known) ?? true;
}

/** Every line the frame can say, for the tests: each is checked against every state of the game. */
export function everyLine(): StringKey[] {
  const all = new Set<StringKey>(['orion.body.wake', 'orion.way.far', 'orion.way.far.nomap', 'orion.way.room', 'orion.way.room.nomap', 'orion.way.near', 'orion.way.here', 'orion.way.none', 'orion.way.shut', 'orion.way.lost', 'orion.door.wait', 'orion.note.column', 'orion.note.aft', 'orion.note.self']);
  for (const group of Object.values(ORION_LINES)) for (const key of group) all.add(key);
  for (const key of Object.values(ROOM_LINES)) all.add(key);
  for (const key of ARRIVAL_LINES.board) all.add(key);
  return [...all];
}

export class OrionLines {
  /** The lines said once and not again: the caller may fill it from a save and read it back. */
  readonly said = new Set<StringKey>();
  private readonly turn: Record<LineGroup, number> = { leadGo: 0, leadWait: 0, leadBarred: 0, withGo: 0, stay: 0, lost: 0, door: 0, box: 0, seat: 0 };
  private readonly rand: () => number;
  private readonly keep: (key: StringKey) => void;

  /**
   * @param keep told each line as it is marked as said, for the caller to keep
   */
  constructor(rand: () => number, keep: (key: StringKey) => void = () => {}) {
    this.rand = rand;
    this.keep = keep;
    for (const group of Object.keys(this.turn) as LineGroup[]) this.turn[group] = Math.floor(rand() * ORION_LINES[group].length);
  }

  /** The next way of saying one of the lines it has several of. It is the next until it has been said (`hear`). */
  next(group: LineGroup): StringKey {
    const lines = ORION_LINES[group];
    return lines[this.turn[group] % lines.length];
  }

  /** Told each line as it is said: one of several gives up its turn to the next of them. */
  hear(key: StringKey): void {
    for (const group of Object.keys(this.turn) as LineGroup[]) if (this.next(group) === key) this.turn[group]++;
  }

  /** Marks a once-only line as said, the first time telling the caller to keep it, and gives it back. */
  use(key: StringKey): StringKey {
    if (!this.said.has(key)) {
      this.said.add(key);
      this.keep(key);
    }
    return key;
  }

  /** Whether a once-only line is still to be said and may be. */
  due(key: StringKey, known: Known): boolean {
    return !this.said.has(key) && allowed(key, known);
  }

  /** A room's line, if the player has seen the room and the line is still to be said and may be. */
  room(zone: string, known: Known): StringKey | null {
    const key = ROOM_LINES[zone];
    return key && known.seen.has(zone) && this.due(key, known) ? key : null;
  }

  /** A room's name for a sentence, once the player has seen the room for themselves. */
  place(zone: string, known: Known): StringKey | null {
    return known.seen.has(zone) ? (PLACE_NAMES[zone] ?? null) : null;
  }

  /** What to say on bringing the player to a kind of thing, the next of its lines; the plain one where those may not be said yet. */
  arrival(kind: keyof typeof ARRIVAL_LINES, known: Known): StringKey {
    if (kind === 'board' || !ORION_LINES[kind].every((key) => allowed(key, known))) return ARRIVAL_LINES.board[0];
    return this.next(kind);
  }

  /** How long to leave between two remarks nobody asked for: `gap`, give or take a quarter. */
  spacing(gap: number): number {
    return gap * (0.75 + 0.5 * this.rand());
  }
}
