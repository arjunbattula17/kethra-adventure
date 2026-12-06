/**
 * Where everything aboard the Wren is, in metres: the cabin, the two doors in its aft wall, the
 * hotwire box beside each, and the gunner room and pilot room behind them (DECISIONS D-44).
 *
 * These numbers drive the geometry (aftWall.ts, gunnerRoom.ts, pilotRoom.ts), the colliders
 * (roomColliders in each), the objective arrow's targets and the minimap (ui/Minimap.ts), so the
 * map and the walls cannot disagree. +Z is aft, the wall the doors are in; the navigation console
 * is at the -Z end. Standing at the console and turning round, door A is on the right (-X).
 *
 * Plain data with no imports, so the tools in tools/ can load it straight into Node.
 */

/** The cabin's room-facing wall surfaces (docs/interior-room-contract.md). */
export const CABIN = { x0: -5.565, x1: 5.565, z0: -7.565, z1: 7.565, height: 5 } as const;

/** The aft wall: its room-facing face, and its far side, which is the side rooms' near wall. The
 * 1.2 m between them is each doorway's short entry. Above y = 3 the wall steps back to `upper`. */
export const AFT_WALL = { face: 7.565, upper: 7.914, back: 8.77, step: 3.02 } as const;

/** A doorway's clear opening and the frame round it. */
export const DOOR = { half: 0.9, height: 2.6, jamb: 0.1, header: 0.12, leaf: 0.1 } as const;

export type DoorId = 'A' | 'B';
export type RoomId = 'gunner' | 'pilot';

/**
 * The two doors: the centre of each opening, which way its leaf slides into the wall (`slide`,
 * toward the middle of the ship so it passes behind the centre bay), and the hotwire box on its
 * outer side, at hand height on the lower wall. `outer` is the sign of x on the box's side.
 */
export const DOORS: Record<DoorId, { x: number; slide: 1 | -1; room: RoomId; box: { x: number; y: number }; outer: 1 | -1 }> = {
  A: { x: -3, slide: 1, room: 'gunner', box: { x: -4.62, y: 1.3 }, outer: -1 },
  B: { x: 3, slide: -1, room: 'pilot', box: { x: 4.62, y: 1.3 }, outer: 1 },
};

/** A hotwire box, wall-mounted: width, height, depth. */
export const BOX = { w: 0.5, h: 0.7, d: 0.15 } as const;

/** A side room's inner surfaces. Both are 5.6 m wide, 5.7 m deep and 4 m high, mirrored about x = 0. */
export const ROOMS: Record<RoomId, { x0: number; x1: number; z0: number; z1: number; height: number }> = {
  gunner: { x0: -5.8, x1: -0.2, z0: 8.77, z1: 14.47, height: 4 },
  pilot: { x0: 0.2, x1: 5.8, z0: 8.77, z1: 14.47, height: 4 },
};

/**
 * The two seats: where the chair stands, the eye of someone settled in it, and where a player
 * stands again on getting up. Both face aft (+Z), out through the glass.
 */
export const SEATS: Record<RoomId, { x: number; z: number; eyeY: number; standZ: number }> = {
  // The gunner's seat is in the mouth of the glass bay, so the whole of the turret's 140 degree
  // sweep is glass: from further back, the room's side walls would hide the widest rocks.
  gunner: { x: -3, z: 13.9, eyeY: 1.32, standZ: 12.4 },
  pilot: { x: 3, z: 12.6, eyeY: 1.26, standZ: 11.2 },
};

/**
 * The gunner room's glass bay, in plan: the two points where it leaves the room's far wall and
 * how far out its flat centre pane stands. The sill's height and the glass's top are shared with
 * the pilot's canopy.
 */
export const BAY = { halfMouth: 2.8, halfCentre: 1.5, depth: 0.98, sill: 0.45, top: 3.3 } as const;

/** The navigation console (console.ts places it; this is the same point, for the map and the arrow). */
export const CONSOLE = { x: 0, z: -4.8, approachZ: -3.0 } as const;

/** Where the player wakes, lying on the deck, and stands. */
export const WAKE_SPOT = { x: 0.4, z: 0.6 } as const;

/** A point is inside a doorway's entry: between the aft wall's two faces, within the opening. */
export function inDoorway(x: number, z: number): DoorId | null {
  if (z < AFT_WALL.face || z > AFT_WALL.back) return null;
  for (const id of ['A', 'B'] as const) if (Math.abs(x - DOORS[id].x) <= DOOR.half) return id;
  return null;
}

/** Which space a point on the deck is in, for the minimap and for what is drawn. */
export function spaceAt(x: number, z: number): 'cabin' | RoomId | DoorId | null {
  if (x >= CABIN.x0 && x <= CABIN.x1 && z >= CABIN.z0 && z <= CABIN.z1) return 'cabin';
  const door = inDoorway(x, z);
  if (door) return door;
  for (const id of ['gunner', 'pilot'] as const) {
    const r = ROOMS[id];
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return id;
  }
  return null;
}
