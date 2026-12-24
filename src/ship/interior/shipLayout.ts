/**
 * The whole ship, in metres (DECISIONS D-50): every room and hallway a player can stand in, every
 * opening between them, and which of those openings is a plain doorway, a locked door or a door
 * that never opens. One table drives the walls (zoneShell.ts), the colliders, what is drawn from
 * where (zoneSight.ts), the minimap (ui/Minimap.ts), Relink's board and the tools in tools/, so the
 * map, the walls and the checks cannot disagree.
 *
 * The bow is -Z, the way the Watch Room's console faces; port is -X. The Watch Room is the cabin
 * the game always had, and still stands on the origin: everything else hangs off the doorway in
 * its aft wall. Away from the Watch Room the ship is on a 2 m grid that starts at x = -1.2, which
 * is where that doorway puts it.
 *
 * The plan is this game's own (the brief's floor plan, section 3): a hub with a spine running fore
 * and aft through it, the bridge across the bow, the engines either side of a hold with the drive
 * core behind them.
 *
 *                  +-----------+
 *                  |  BRIDGE   |
 *     Comms S======+----L------+=S Deflectors
 *       +----L---+   |fore
 *       | FLIGHT |   |spine    +---------+
 *       +----L---+   |         |  WATCH  |
 *     S==port====+---+------+--+   ROOM  |
 *       +--------+          |pass--------+
 *       | ELECT.  =  COMMONS |
 *       +--------+          S Survey
 *                +----+-----+
 *        Infirm. S    |aft    S Security
 *                     |spine
 *       +--------+----+-----+--------+
 *       |  PORT  =  CARGO   = STBD   |
 *       | ENGINE |   HOLD   | ENGINE |
 *       +-----+--+----+-----+--+-----+
 *             |  | DRIVE    |  |
 *             +--=  CORE    =--+
 *                +----------+
 *
 * Plain data with no imports, so the tools load it straight into Node.
 */

export type ZoneId =
  | 'watch'
  | 'watchPass'
  | 'commons'
  | 'foreSpine'
  | 'foreCorridor'
  | 'bridge'
  | 'turret'
  | 'portPassage'
  | 'electrical'
  | 'aftSpine'
  | 'cargo'
  | 'portEngine'
  | 'stbdEngine'
  | 'portLink'
  | 'stbdLink'
  | 'driveCore';

export interface Zone {
  id: ZoneId;
  /** A room has a name on the map and a sound of its own; a hall is a way between rooms. */
  kind: 'room' | 'hall';
  /** The room's name as the player reads it: a key in content/strings.ts. */
  name: string;
  /** Its footprint: the room-facing wall surfaces. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Deck to ceiling. */
  height: number;
}

/** The Watch Room: the cabin's room-facing wall surfaces (docs/interior-room-contract.md). */
export const CABIN = { x0: -5.565, x1: 5.565, z0: -7.565, z1: 7.565, height: 5 } as const;

/** The Watch Room's aft wall: its room-facing face and its far side, where the ship beyond begins.
 * Above y = 3 the wall steps back to `upper`. */
export const AFT_WALL = { face: 7.565, upper: 7.914, back: 8.77, step: 3.02 } as const;

const HALL_H = 4;

/** `turret` is the Flight Bay: its id is from when it had a turret (until D-58), and saves and the tools hold it. */
export const ZONES: Record<ZoneId, Zone> = {
  watch: { id: 'watch', kind: 'room', name: 'room.watch', x0: CABIN.x0, x1: CABIN.x1, z0: CABIN.z0, z1: CABIN.z1, height: CABIN.height },
  watchPass: { id: 'watchPass', kind: 'hall', name: 'room.hall', x0: -5.2, x1: -1.2, z0: AFT_WALL.back, z1: 12, height: HALL_H },
  commons: { id: 'commons', kind: 'room', name: 'room.commons', x0: -25.2, x1: -1.2, z0: 12, z1: 36, height: 9 },
  foreSpine: { id: 'foreSpine', kind: 'hall', name: 'room.hall', x0: -17.2, x1: -13.2, z0: 4, z1: 12, height: HALL_H },
  foreCorridor: { id: 'foreCorridor', kind: 'hall', name: 'room.hall', x0: -33.2, x1: -9.2, z0: 0, z1: 4, height: HALL_H },
  bridge: { id: 'bridge', kind: 'room', name: 'room.bridge', x0: -23.2, x1: -7.2, z0: -12, z1: 0, height: 5 },
  turret: { id: 'turret', kind: 'room', name: 'room.turret', x0: -33.2, x1: -21.2, z0: 4, z1: 12, height: 6 },
  portPassage: { id: 'portPassage', kind: 'hall', name: 'room.hall', x0: -33.2, x1: -25.2, z0: 12, z1: 16, height: HALL_H },
  electrical: { id: 'electrical', kind: 'room', name: 'room.electrical', x0: -33.2, x1: -25.2, z0: 16, z1: 28, height: 5 },
  aftSpine: { id: 'aftSpine', kind: 'hall', name: 'room.hall', x0: -17.2, x1: -13.2, z0: 36, z1: 52, height: HALL_H },
  cargo: { id: 'cargo', kind: 'room', name: 'room.cargo', x0: -23.2, x1: -7.2, z0: 52, z1: 68, height: 6 },
  portEngine: { id: 'portEngine', kind: 'room', name: 'room.portEngine', x0: -39.2, x1: -23.2, z0: 52, z1: 64, height: 8 },
  stbdEngine: { id: 'stbdEngine', kind: 'room', name: 'room.stbdEngine', x0: -7.2, x1: 8.8, z0: 52, z1: 64, height: 8 },
  portLink: { id: 'portLink', kind: 'hall', name: 'room.hall', x0: -27.2, x1: -23.2, z0: 64, z1: 76, height: HALL_H },
  stbdLink: { id: 'stbdLink', kind: 'hall', name: 'room.hall', x0: -7.2, x1: -3.2, z0: 64, z1: 76, height: HALL_H },
  driveCore: { id: 'driveCore', kind: 'room', name: 'room.driveCore', x0: -23.2, x1: -7.2, z0: 68, z1: 80, height: 10 },
};

export const ZONE_IDS = Object.keys(ZONES) as ZoneId[];

/** The ship's centreline: the spine's middle, which the bridge, the hold and the drive core sit on. */
export const CENTRELINE_X = -15.2;

/**
 * What stands in an opening.
 *   open    a framed doorway with nothing in it
 *   wide    two hallways meeting: no frame at all
 *   locked  a door that opens once its lock is hotwired (Bypass)
 *   sealed  a door that never opens; there is no room behind it
 */
export type PortalKind = 'open' | 'wide' | 'locked' | 'sealed';

/** The six doors that never open. */
export type SealedId = 'comms' | 'deflectors' | 'lifeSupport' | 'survey' | 'infirmary' | 'security';
/** The three that open to Bypass. The Flight Bay's two doors share one lock circuit. */
export type LockedId = 'turretFore' | 'turretPort' | 'bridge';

export interface Portal {
  id: string;
  kind: PortalKind;
  /**
   * Which way through it runs. 'z': the wall lies along X at z = `at`, and the opening is
   * `width` of x about `centre`. 'x': the wall lies along Z at x = `at`, the opening along z.
   */
  axis: 'x' | 'z';
  at: number;
  centre: number;
  width: number;
  height: number;
  /** The zone on the low side of `at`, and the one on the high side. Null: nothing is built there. */
  low: ZoneId | null;
  high: ZoneId | null;
  /** A locked door's hotwire box: which side it is on, and which way along the wall from the door. */
  box?: { side: 'low' | 'high'; along: 1 | -1 };
}

/** A framed doorway's clear opening; a door's; the frame round either. */
export const DOORWAY = { width: 3.2, height: 2.8 } as const;
export const DOOR = { width: 2.0, height: 2.6, jamb: 0.1, header: 0.12, leaf: 0.1, lining: 0.6 } as const;
/** A hotwire box, wall-mounted: width, height, depth, and how far its centre is from its door's. */
export const BOX = { w: 0.5, h: 0.7, d: 0.15, y: 1.3, offset: 1.62 } as const;

const open = (id: string, axis: 'x' | 'z', at: number, centre: number, low: ZoneId, high: ZoneId, width: number = DOORWAY.width, height: number = DOORWAY.height): Portal => ({ id, kind: 'open', axis, at, centre, width, height, low, high });
const sealed = (id: SealedId, at: number, centre: number, low: ZoneId | null, high: ZoneId | null): Portal => ({ id, kind: 'sealed', axis: 'x', at, centre, width: DOOR.width, height: DOOR.height, low, high });
const locked = (id: LockedId, at: number, centre: number, low: ZoneId, high: ZoneId, box: Portal['box']): Portal => ({ id, kind: 'locked', axis: 'z', at, centre, width: DOOR.width, height: DOOR.height, low, high, box });

export const PORTALS: Portal[] = [
  // The Watch Room's own doorway, through its 1.2 m aft wall, where door A used to be.
  open('watchDoor', 'z', (AFT_WALL.face + AFT_WALL.back) / 2, -3.2, 'watch', 'watchPass', 2.2, 2.6),
  open('passCommons', 'z', 12, -3.2, 'watchPass', 'commons'),
  open('commonsFore', 'z', 12, CENTRELINE_X, 'foreSpine', 'commons'),
  { id: 'spineCorridor', kind: 'wide', axis: 'z', at: 4, centre: CENTRELINE_X, width: 4, height: HALL_H, low: 'foreCorridor', high: 'foreSpine' },
  locked('bridge', 0, CENTRELINE_X, 'bridge', 'foreCorridor', { side: 'high', along: 1 }),
  locked('turretFore', 4, -29.2, 'foreCorridor', 'turret', { side: 'low', along: 1 }),
  locked('turretPort', 12, -29.2, 'turret', 'portPassage', { side: 'high', along: 1 }),
  open('commonsPort', 'x', -25.2, 14, 'portPassage', 'commons'),
  open('commonsElec', 'x', -25.2, 22, 'electrical', 'commons'),
  open('commonsAft', 'z', 36, CENTRELINE_X, 'commons', 'aftSpine'),
  open('aftCargo', 'z', 52, CENTRELINE_X, 'aftSpine', 'cargo'),
  open('cargoPort', 'x', -23.2, 58, 'portEngine', 'cargo'),
  open('cargoStbd', 'x', -7.2, 58, 'cargo', 'stbdEngine'),
  open('cargoCore', 'z', 68, CENTRELINE_X, 'cargo', 'driveCore'),
  open('portEngineLink', 'z', 64, -25.2, 'portEngine', 'portLink'),
  open('portLinkCore', 'x', -23.2, 74, 'portLink', 'driveCore'),
  open('stbdEngineLink', 'z', 64, -5.2, 'stbdEngine', 'stbdLink'),
  open('stbdLinkCore', 'x', -7.2, 74, 'driveCore', 'stbdLink'),
  sealed('comms', -33.2, 2, null, 'foreCorridor'),
  sealed('deflectors', -9.2, 2, 'foreCorridor', null),
  sealed('lifeSupport', -33.2, 14, null, 'portPassage'),
  sealed('survey', -1.2, 26, 'commons', null),
  sealed('infirmary', -17.2, 44, null, 'aftSpine'),
  sealed('security', -13.2, 44, 'aftSpine', null),
];

export const SEALED_IDS: SealedId[] = ['comms', 'deflectors', 'lifeSupport', 'survey', 'infirmary', 'security'];
export const LOCKED_IDS: LockedId[] = ['turretFore', 'turretPort', 'bridge'];

export function portal(id: string): Portal {
  const p = PORTALS.find((q) => q.id === id);
  if (!p) throw new Error(`shipLayout: no opening called ${id}`);
  return p;
}

/** The middle of an opening, on the deck. */
export function portalPoint(p: Portal): { x: number; z: number } {
  return p.axis === 'z' ? { x: p.centre, z: p.at } : { x: p.at, z: p.centre };
}

/** A point `d` metres out of an opening into the zone on its low (-1) or high (+1) side. */
export function portalApproach(p: Portal, side: -1 | 1, d: number): { x: number; z: number } {
  return p.axis === 'z' ? { x: p.centre, z: p.at + side * d } : { x: p.at + side * d, z: p.centre };
}

/** Where a locked door's hotwire box hangs: its centre on the wall, and the way it faces (into its zone). */
export function boxPoint(p: Portal): { x: number; z: number; nx: number; nz: number } {
  const box = p.box!;
  const side = box.side === 'high' ? 1 : -1;
  const along = p.centre + box.along * BOX.offset;
  return p.axis === 'z' ? { x: along, z: p.at, nx: 0, nz: side } : { x: p.at, z: along, nx: side, nz: 0 };
}

/** Which zone a point on the deck is in, or null in a wall or outside the ship. */
export function zoneAt(x: number, z: number): ZoneId | null {
  for (const id of ZONE_IDS) {
    const r = ZONES[id];
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return id;
  }
  // The Watch Room's doorway runs through its thick aft wall, which neither footprint covers.
  if (z > AFT_WALL.face && z < AFT_WALL.back && Math.abs(x - PORTALS[0].centre) <= PORTALS[0].width / 2) return 'watch';
  return null;
}

/** The openings in a zone's walls. */
export function portalsOf(id: ZoneId): Portal[] {
  return PORTALS.filter((p) => p.low === id || p.high === id);
}

/** The zone through an opening from `from`, or null (a sealed door). */
export function across(p: Portal, from: ZoneId): ZoneId | null {
  return p.low === from ? p.high : p.low;
}

// ------------------------------------------------------------------------------- fittings

/** The Watch Room's navigation console (console.ts places it; this is the same point). */
export const CONSOLE = { x: 0, z: -4.8, approachZ: -3.0 } as const;

/** Where the player wakes, lying on the deck, and stands. */
export const WAKE_SPOT = { x: 0.4, z: 0.6 } as const;

/**
 * A seat a player takes: where the chair stands, which way it faces (PlayerController's yaw: 0
 * looks down -Z, PI/2 down -X), the eye of someone settled in it, and where they stand on rising.
 */
export interface Seat {
  x: number;
  z: number;
  yaw: number;
  eyeY: number;
  stand: { x: number; z: number };
}

/** The flight seat looks out to port through the Flight Bay's dome; the helm looks over the bow. */
export const SEATS: { turret: Seat; helm: Seat } = {
  turret: { x: -32.63, z: 8, yaw: Math.PI / 2, eyeY: 1.32, stand: { x: -31.1, z: 8 } },
  helm: { x: CENTRELINE_X, z: -10.13, yaw: 0, eyeY: 1.26, stand: { x: CENTRELINE_X, z: -8.7 } },
};

/** The Flight Bay's dome, in plan, as the old gunner room's bay was: where it leaves the port wall
 * and how far out its flat centre pane stands. */
export const DOME = { halfMouth: 2.8, halfCentre: 1.5, depth: 0.98, sill: 0.45, top: 4.4 } as const;

/** The bridge's bow: how far each forward corner is cut back, which makes the room a wedge. */
export const BOW = { cut: 4, sill: 1.0, top: 3.3 } as const;

/** Relink's terminal: a wall panel on Electrical's port wall, facing the doorway. */
export const RELINK_TERMINAL = { x: ZONES.electrical.x0, z: 22, y: 1.6, approachX: ZONES.electrical.x0 + 2.2 } as const;

/** The ship status column, in the middle of the Commons. */
export const STATUS_COLUMN = { x: -13.2, z: 24, radius: 1.1 } as const;

/**
 * OFF-WATCH, the crew's arcade cabinet (DECISIONS D-55): in the Commons' cafeteria, on the starboard
 * wall between the Survey door and the water station, facing the mess tables (yaw as the zones'
 * own: 0 faces +Z, -PI/2 faces -X). `x` is the middle of its footprint, 0.45 m out from the wall.
 */
export const ARCADE = { x: ZONES.commons.x1 - 0.1 - 0.45, z: 28.2, yaw: -Math.PI / 2 } as const;
