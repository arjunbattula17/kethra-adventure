import type { Glyph } from './glyphs';

/**
 * Where everything the player walks up to on Kethra stands: the three machines, the four tenders,
 * the standing stones and the two finds off the roads. Kept apart from the code that builds them,
 * and free of anything but numbers, so tools/test-kethra-land.mjs can check in Node that each one
 * can be reached on foot (land.ts).
 */

/** Where each task's machine stands, and which way a person using it faces (a unit vector). */
export const STATIONS = {
  roots: { x: -47.6, z: -2.6, face: [-0.94, -0.34], glyph: 'leaf' },
  sluice: { x: 43.4, z: 2.9, face: [-0.45, 0.89], glyph: 'wave' },
  rite: { x: 0, z: -46.6, face: [0, -1], glyph: 'sun' },
} satisfies Record<string, { x: number; z: number; face: [number, number]; glyph: Glyph }>;

export type StationId = keyof typeof STATIONS;

/** The Heart's basin, at the north end of its terrace. */
export const HEART_AT = { x: 0, z: -55.5 };

/**
 * The standing stones the Kindling cut their words into, and where each stands. The first three
 * are beside the roads; the last is by the Heart's ring.
 */
export const STELES = {
  water: { x: 4.6, z: 29.4, turn: -1.9, scale: 1 },
  light: { x: -42.2, z: 4.6, turn: 2.6, scale: 1 },
  breath: { x: 5.4, z: -7.2, turn: -2.2, scale: 1 },
  last: { x: 7.6, z: -50.6, turn: -2.5, scale: 1.45 },
} satisfies Record<string, { x: number; z: number; turn: number; scale: number }>;

export type SteleId = keyof typeof STELES;

/** Where each tender stands, and which way it faces when nobody is near. */
export const ROBOT_AT = {
  pip: { x: -2.3, z: 38.4, yaw: 0.5 },
  moss: { x: -42.8, z: -8.4, yaw: 0.9 },
  tally: { x: 39.2, z: -3.8, yaw: -1.2 },
  vesper: { x: -4.3, z: -45.2, yaw: 0.5 },
} satisfies Record<string, { x: number; z: number; yaw: number }>;

/** The tender that ran dry, at the pond's edge. */
export const SLEEPER_AT = { x: -26.6, z: 25.4, yaw: 2.3 };

/** The skiff's pad on the landing, as an offset from the landing's middle. */
export const SKIFF_OFFSET = { x: 3.4, z: 1 };

/**
 * How near the player's eyes must come to each kind of thing to use it, in metres. The scene
 * registers its interactions with these, and the land test checks them against where a person can stand.
 */
export const REACH = { station: 3.4, robot: 3.6, stele: 3.6, find: 3, sleeper: 4.4, skiff: 3.4 };
