/**
 * The whole ship, in metres (DECISIONS D-50): every room and hallway a player can stand in, every
 * opening between them, and which of those openings is a plain doorway, a locked door or a door that
 * opens as you walk up to it. One table drives the walls (zoneShell.ts), the colliders, what is drawn from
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
 *   +-------+      |  BRIDGE   |
 *   | COMMS A======+----L----A-+
 *   +-------+----L---+   |fore| DEFLECTORS
 *           | TURRET |   |spine--+  +---------+
 *   +-------+----L---+   |          |  WATCH  |
 *   | LIFE  A==port====+-+------+---+   ROOM  |
 *   |SUPPORT|          |        |pass+-------+
 *   +-------+ ELECT.   = COMMONS A STAFF     |
 *           +----------+        +------------+
 *     | CREW QUARTERS A         A SURVEY     |
 *     +----------------+--+-----+------------+
 *           | MED BAY   A |aft   A SECURITY |
 *           +-----------+ |spine +----------+
 *       +--------+----+-----+--------+
 *       |  PORT  =  CARGO   = STBD   |
 *       | ENGINE |   HOLD   | ENGINE |
 *       +-----+--+----+-----+--+-----+
 *             |  | DRIVE    |  |
 *             +--=  CORE    =--+
 *                +----------+
 *
 * L is a locked door, A one that opens by itself once the ship has power, = a plain doorway.
 *
 * Two other places are built the same way, a long way off to starboard where nothing of the Wren can see
 * them (DECISIONS D-64): what is left of the freighter Meridian, and the docking hall of Vessek Anchorage. The
 * player gets to either through a scene of its own, never on foot. WREN_IDS leaves them out: the ship's
 * map, its plans, its status board and ORION's way-finding are the Wren's alone.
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
  | 'driveCore'
  | 'medBay'
  | 'security'
  | 'staffRoom'
  | 'crewQuarters'
  | 'survey'
  | 'lifeSupport'
  | 'comms'
  | 'deflectors'
  | 'meridianSpine'
  | 'meridianBerths'
  | 'meridianBridge'
  | 'anchorageLock'
  | 'anchorage';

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
  medBay: { id: 'medBay', kind: 'room', name: 'room.medBay', x0: -31.2, x1: -17.2, z0: 38, z1: 50, height: 5 },
  security: { id: 'security', kind: 'room', name: 'room.security', x0: -13.2, x1: -1.2, z0: 40, z1: 48, height: HALL_H },
  staffRoom: { id: 'staffRoom', kind: 'room', name: 'room.staffRoom', x0: -1.2, x1: 10.8, z0: 12, z1: 22, height: HALL_H },
  crewQuarters: { id: 'crewQuarters', kind: 'room', name: 'room.crewQuarters', x0: -39.2, x1: -25.2, z0: 28, z1: 36, height: HALL_H },
  survey: { id: 'survey', kind: 'room', name: 'room.survey', x0: -1.2, x1: 10.8, z0: 22, z1: 32, height: HALL_H },
  lifeSupport: { id: 'lifeSupport', kind: 'room', name: 'room.lifeSupport', x0: -45.2, x1: -33.2, z0: 12, z1: 20, height: 6 },
  comms: { id: 'comms', kind: 'room', name: 'room.comms', x0: -41.2, x1: -33.2, z0: -4, z1: 4, height: 5 },
  deflectors: { id: 'deflectors', kind: 'room', name: 'room.deflectors', x0: -13.2, x1: -6.8, z0: 4, z1: 12, height: 6 },
  // The Meridian, bow to -Z: in at the hatch in its spine, through the berths, to its bridge.
  meridianSpine: { id: 'meridianSpine', kind: 'hall', name: 'room.meridianSpine', x0: 82, x1: 86, z0: 20, z1: 28, height: HALL_H },
  meridianBerths: { id: 'meridianBerths', kind: 'room', name: 'room.meridianBerths', x0: 78, x1: 90, z0: 12, z1: 20, height: HALL_H },
  meridianBridge: { id: 'meridianBridge', kind: 'room', name: 'room.meridianBridge', x0: 78, x1: 90, z0: 4, z1: 12, height: HALL_H },
  // Vessek Anchorage: the lock the Wren is moored at, and the hall it opens into.
  anchorageLock: { id: 'anchorageLock', kind: 'hall', name: 'room.hall', x0: 120, x1: 124, z0: 20, z1: 28, height: HALL_H },
  anchorage: { id: 'anchorage', kind: 'room', name: 'room.anchorage', x0: 110, x1: 134, z0: 0, z1: 20, height: 8 },
};

export const ZONE_IDS = Object.keys(ZONES) as ZoneId[];
/** The places that are not the Wren's. */
export const AWAY_IDS: readonly ZoneId[] = ['meridianSpine', 'meridianBerths', 'meridianBridge', 'anchorageLock', 'anchorage'];
export const WREN_IDS = ZONE_IDS.filter((id) => !AWAY_IDS.includes(id));

/** The whole ship's extent in plan: the Wren's. */
export const EXTENT = {
  x0: Math.min(...WREN_IDS.map((id) => ZONES[id].x0)),
  x1: Math.max(...WREN_IDS.map((id) => ZONES[id].x1)),
  z0: Math.min(...WREN_IDS.map((id) => ZONES[id].z0)),
  z1: Math.max(...WREN_IDS.map((id) => ZONES[id].z1)),
};

/** The ship's centreline: the spine's middle, which the bridge, the hold and the drive core sit on. */
export const CENTRELINE_X = -15.2;

/**
 * What stands in an opening.
 *   open    a framed doorway with nothing in it
 *   wide    two hallways meeting: no frame at all
 *   locked  a door that opens once its lock is hotwired (Bypass)
 *   auto    a door that slides open as a player walks up, once the ship has power (autoDoor.ts)
 */
export type PortalKind = 'open' | 'wide' | 'locked' | 'auto';

/** The doors that open by themselves, each called after the room behind it. */
export type AutoId = 'comms' | 'deflectors' | 'lifeSupport' | 'staffRoom' | 'survey' | 'crewQuarters' | 'medBay' | 'security';
/** The three that open to Bypass. The Turret Bay's two doors share one lock circuit. */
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
  /** The zone on the low side of `at`, and the one on the high side. */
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
const auto = (id: AutoId, axis: 'x' | 'z', at: number, centre: number, low: ZoneId, high: ZoneId): Portal => ({ id, kind: 'auto', axis, at, centre, width: DOOR.width, height: DOOR.height, low, high });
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
  auto('comms', 'x', -33.2, 2, 'comms', 'foreCorridor'),
  auto('deflectors', 'z', 4, -11.2, 'foreCorridor', 'deflectors'),
  auto('lifeSupport', 'x', -33.2, 14, 'lifeSupport', 'portPassage'),
  auto('staffRoom', 'x', -1.2, 17, 'commons', 'staffRoom'),
  auto('survey', 'x', -1.2, 26, 'commons', 'survey'),
  auto('crewQuarters', 'x', -25.2, 30.2, 'crewQuarters', 'commons'),
  auto('medBay', 'x', -17.2, 44, 'medBay', 'aftSpine'),
  auto('security', 'x', -13.2, 44, 'aftSpine', 'security'),
  open('meridianAft', 'z', 20, 84, 'meridianBerths', 'meridianSpine', 2.4, 2.6),
  open('meridianFore', 'z', 12, 84, 'meridianBridge', 'meridianBerths', 2.4, 2.6),
  open('anchorageLock', 'z', 20, 122, 'anchorage', 'anchorageLock'),
];

export const AUTO_IDS: AutoId[] = ['comms', 'deflectors', 'lifeSupport', 'staffRoom', 'survey', 'crewQuarters', 'medBay', 'security'];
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

const FOOTPRINTS = ZONE_IDS.map((id) => ZONES[id]);

/** Which zone a point on the deck is in, or null in a wall or outside the ship. */
export function zoneAt(x: number, z: number): ZoneId | null {
  for (let i = 0; i < FOOTPRINTS.length; i++) {
    const r = FOOTPRINTS[i];
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return ZONE_IDS[i];
  }
  // The Watch Room's doorway runs through its thick aft wall, which neither footprint covers.
  if (z > AFT_WALL.face && z < AFT_WALL.back && Math.abs(x - PORTALS[0].centre) <= PORTALS[0].width / 2) return 'watch';
  return null;
}

/** The openings in a zone's walls. */
export function portalsOf(id: ZoneId): Portal[] {
  return PORTALS.filter((p) => p.low === id || p.high === id);
}

/** The zone through an opening from `from`. */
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

/** The gunner's seat looks out to port through the Turret Bay's dome; the helm looks over the bow. */
export const SEATS: { turret: Seat; helm: Seat } = {
  turret: { x: -32.63, z: 8, yaw: Math.PI / 2, eyeY: 1.32, stand: { x: -31.1, z: 8 } },
  helm: { x: CENTRELINE_X, z: -10.13, yaw: 0, eyeY: 1.26, stand: { x: CENTRELINE_X, z: -8.7 } },
};

/** The Turret Bay's dome, in plan: where it leaves the port wall
 * and how far out its flat centre pane stands. */
export const DOME = { halfMouth: 2.8, halfCentre: 1.5, depth: 0.98, sill: 0.45, top: 4.4 } as const;

/** The bridge's bow: how far each forward corner is cut back, which makes the room a wedge. */
export const BOW = { cut: 4, sill: 1.0, top: 3.3 } as const;

/** Relink's terminal: a wall panel on Electrical's port wall, facing the doorway. */
export const RELINK_TERMINAL = { x: ZONES.electrical.x0, z: 22, y: 1.6, approachX: ZONES.electrical.x0 + 2.2 } as const;

/** The Med Bay's four cryo pods, side by side along its port wall: where each one's middle is. The player's own, then Quill's, Carrow's and Mbeki's. */
export const CAPSULES = { x: -29.05, z: [48.05, 45.35, 42.65, 39.95] } as const;
/** The Security desk: the middle of its curve, which its sitter is near, and how far out the desk's far edge is. */
export const SECURITY_DESK = { x: -5.7, z: 44, radius: 2.15 } as const;
/** The Staff Room's sofa, looking out of its window. */
export const SOFA = { x: 5.7, z: 17, length: 3.2 } as const;
/** The three cabins of the Crew Quarters, from the door inward: their middles along the corridor, and the wall between them and it. */
export const CABINS = { x: [-27.6, -32.2, -36.8], front: 32.1, width: 4.6 } as const;
/** The Survey Office's chart table. */
export const CHART_TABLE = { x: 4.2, z: 27, radius: 1.3 } as const;
/** Life Support's four scrubber tanks, across its port end. */
export const TANKS = { x: -43.1, z: [13.35, 15.15, 16.95, 18.75], radius: 0.68 } as const;
/** The radio rack in Comms, against its port wall. */
export const RADIO_RACK = { x: -40.55, z: 0.6, length: 3.6 } as const;
/** The deflector field's emitter: a ring standing across the room. */
export const EMITTER = { x: -10, z: 9.5, radius: 2.05 } as const;

/**
 * What each of those rooms is known by, as the map draws it: boxes (`w` along X, `d` along Z) and
 * circles, in metres.
 */
export type Mark = { x: number; z: number; w: number; d: number } | { x: number; z: number; r: number };
export const LANDMARKS: Partial<Record<ZoneId, readonly Mark[]>> = {
  medBay: CAPSULES.z.map((z) => ({ x: CAPSULES.x, z, w: 2.4, d: 1.1 })),
  security: [{ x: SECURITY_DESK.x + 1.65, z: SECURITY_DESK.z, w: 0.8, d: 3.4 }],
  staffRoom: [{ x: SOFA.x, z: SOFA.z, w: 1.1, d: SOFA.length }],
  crewQuarters: CABINS.x.map((x) => ({ x, z: 35.35, w: 2.1, d: 1 })),
  survey: [{ x: CHART_TABLE.x, z: CHART_TABLE.z, r: CHART_TABLE.radius }],
  lifeSupport: TANKS.z.map((z) => ({ x: TANKS.x, z, r: TANKS.radius })),
  comms: [{ x: RADIO_RACK.x, z: RADIO_RACK.z, w: 0.9, d: RADIO_RACK.length }],
  deflectors: [{ x: EMITTER.x, z: EMITTER.z, w: EMITTER.radius * 2, d: 0.7 }],
};

/** The ship status column, in the middle of the Commons. */
export const STATUS_COLUMN = { x: -13.2, z: 24, radius: 1.1 } as const;

/**
 * OFF-WATCH, the crew's arcade cabinet (DECISIONS D-55): in the Commons' cafeteria, on the starboard
 * wall between the Survey door and the water station, facing the mess tables (yaw as the zones'
 * own: 0 faces +Z, -PI/2 faces -X). `x` is the middle of its footprint, 0.45 m out from the wall.
 */
export const ARCADE = { x: ZONES.commons.x1 - 0.1 - 0.45, z: 28.2, yaw: -Math.PI / 2 } as const;

/** The crew's round table in the Commons, and its four chairs: whose each is, by where it is round the table (0 toward +X, a quarter turn toward +Z). */
export const ROUND_TABLE = { x: -9.0, z: 28.6, radius: 0.78, seat: 1.02 } as const;
export const TABLE_SEATS = { player: 2.62, mbeki: 5.5, quill: 4.05, carrow: 0.95 } as const;
export type TableSeat = keyof typeof TABLE_SEATS;
/** Where somebody at the table sits, and the way they face (0 looks down +Z, as the ship's furniture does). */
export function tableSeat(who: TableSeat): { x: number; z: number; yaw: number } {
  const a = TABLE_SEATS[who];
  const { x, z, seat } = ROUND_TABLE;
  return { x: x + Math.cos(a) * seat, z: z + Math.sin(a) * seat, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) };
}
/** The big screen on the Commons' starboard wall, between the staff and survey doors: its middle along the wall and up it, and its size. */
export const WALL_SCREEN = { z: 21.5, y: 2.55, w: 3.7, h: 1.72 } as const;
/** The player's mug, under the coffee machine's spout at the mess end of the galley's serving counter (zones/coffeeMachine.ts); where they stand to take it; and where it ends up on the deck. */
export const COFFEE = { x: -4.62, y: 1.08, z: 33.035, stand: { x: -4.62, z: 32.1 }, spill: { x: -5.35, z: 31.6 } } as const;
/** Life Support's coolant manifold, on its starboard wall beside the door. */
export const MANIFOLD = { x: ZONES.lifeSupport.x1, y: 1.62, z: 15.95, stand: { x: -34.5, z: 15.95 } } as const;
/** The suit locker on the Bridge's aft wall. */
export const SUIT_LOCKER = { x: -19.6, z: -0.36, stand: { x: -19.0, z: -1.35 } } as const;
/** The drive lever, on the helm's starboard side, and where somebody stands to pull it. */
export const DRIVE_LEVER = { x: -13.55, z: -10.12, stand: { x: -13.75, z: -9.2 } } as const;
/** Carrow's workbench in Electrical, where the breaker is being mended, and where she stands at it. */
export const WORKBENCH = { x: -29.3, y: 0.9, z: 24.75, stand: { x: -29.3, z: 23.7 }, hers: { x: -28.75, z: 25.62 } } as const;
/**
 * What breaks in the run (ship/story/run.ts), and where somebody stands to mend it: a torn seal on the hold's
 * loading door, the vents and then the breakers in Electrical, a coolant main in the Drive Core, and a fuse
 * box in each of two passages.
 */
export const RUN_SPOTS = {
  breach: { zone: 'cargo', x: -7.5, y: 1.4, z: 61.75, stand: { x: -8.25, z: 61.7 } },
  vents: { zone: 'electrical', x: -25.32, y: 1.4, z: 19.25, stand: { x: -26.3, z: 19.3 } },
  breakers: { zone: 'electrical', x: RELINK_TERMINAL.x + 0.6, y: 1.5, z: RELINK_TERMINAL.z, stand: { x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z } },
  coolant: { zone: 'driveCore', x: -22.85, y: 1.35, z: 71.4, stand: { x: -21.75, z: 71.3 } },
  dark: { zone: 'portPassage', x: -30.55, y: 1.5, z: 15.86, stand: { x: -30.5, z: 14.85 } },
} as const;
export type RunSpot = keyof typeof RUN_SPOTS;
