import * as THREE from 'three';
import { PORTALS, DOOR } from './shipLayout';
import type { Portal, Zone } from './shipLayout';
import { block, box3, metricBox, place } from './zoneKit';
import type { ZoneBuild } from './zoneKit';

/**
 * A zone's shell, raised from its row in the layout table (shipLayout.ts): the deck and its light
 * strips, the four walls with the table's openings cut out of them, the ceiling with its beams and
 * lamps. What stands in an opening (a frame, a door) is doorway.ts's; what stands in the room is
 * that room's own file in ship/zones.
 *
 * The walls are the kit's flat bay (the thin version of the Watch Room's own) on a 4 m pitch, with
 * the kit's cap and short panels above it up to the zone's height; where an opening leaves less
 * than a bay, a plate cut to measure in the kit's own materials. A wall is 0.1 m thick and stands
 * just inside its zone's edge, so two zones side by side have their walls back to back, 0.2 m in
 * all, and neither shows in the other's room.
 */

/** A wall's thickness: its face is this far inside the zone's edge. */
export const SKIN = 0.1;

export type Side = 'n' | 's' | 'w' | 'e';

/** One wall of a zone: the line it stands on, its two ends along that line, and the way into the room. */
export interface WallLine {
  side: Side;
  along: 'x' | 'z';
  line: number;
  lo: number;
  hi: number;
  inward: 1 | -1;
  /** The yaw that turns the kit's bays (authored as a -X wall) onto this wall. */
  yaw: number;
}

export function wallLines(r: Zone): Record<Side, WallLine> {
  return {
    n: { side: 'n', along: 'x', line: r.z0, lo: r.x0, hi: r.x1, inward: 1, yaw: -Math.PI / 2 },
    s: { side: 's', along: 'x', line: r.z1, lo: r.x0, hi: r.x1, inward: -1, yaw: Math.PI / 2 },
    w: { side: 'w', along: 'z', line: r.x0, lo: r.z0, hi: r.z1, inward: 1, yaw: 0 },
    e: { side: 'e', along: 'z', line: r.x1, lo: r.z0, hi: r.z1, inward: -1, yaw: Math.PI },
  };
}

/** A point on a wall: `a` along it, `y` up, `n` metres out of its face into the room. */
export function wallPoint(w: WallLine, a: number, y: number, n: number): THREE.Vector3 {
  const off = w.line + w.inward * (n + SKIN);
  return w.along === 'x' ? new THREE.Vector3(a, y, off) : new THREE.Vector3(off, y, a);
}

/** The yaw of a flat thing hung on a wall so that it faces into the room. */
export function wallFacing(w: WallLine): number {
  return w.along === 'x' ? (w.inward > 0 ? 0 : Math.PI) : w.inward > 0 ? Math.PI / 2 : -Math.PI / 2;
}

/** A box lying along a wall: `len` along it, `h` high, `d` out of it. */
export function wallBox(w: WallLine, len: number, h: number, d: number, tile: [number, number] = [4, 3]): THREE.BufferGeometry {
  return w.along === 'x' ? metricBox(len, h, d, tile) : metricBox(d, h, len, tile);
}

/** The openings in one wall of a zone. */
export function openingsIn(zone: Zone, w: WallLine): Portal[] {
  return PORTALS.filter((p) => p.axis !== w.along && (w.inward > 0 ? p.high : p.low) === zone.id && Math.abs(p.at - w.line) < 0.7);
}

/** What is left of [lo, hi] once each [a, b] in `cuts` is taken out. */
function minus(lo: number, hi: number, cuts: [number, number][]): [number, number][] {
  let spans: [number, number][] = [[lo, hi]];
  for (const [a, b] of cuts) {
    const next: [number, number][] = [];
    for (const [s0, s1] of spans) {
      if (b <= s0 || a >= s1) next.push([s0, s1]);
      else {
        if (a > s0) next.push([s0, a]);
        if (b < s1) next.push([b, s1]);
      }
    }
    spans = next;
  }
  return spans.filter(([a, b]) => b - a > 0.02);
}

/** The kit's pieces above 3 m, bottom to top, for a wall of each height: a piece and how tall it is. */
const UPPER: Record<number, [string, number][]> = {
  4: [['ShortWall_Simple1_Straight', 1]],
  5: [['TopAstra_Straight', 2]],
  6: [['TopAstra_Straight', 2], ['ShortWall_MetalPlates_Straight', 1]],
  8: [['TopAstra_Straight', 2], ['ShortWall_DarkMetal2_Straight', 2], ['ShortWall_AccentStrip_Straight', 1]],
  9: [['TopAstra_Straight', 2], ['ShortWall_Simple2_Straight', 1], ['WallAstra_Straight_Flat_Window', 3]],
  10: [['TopAstra_Straight', 2], ['ShortWall_DarkMetal2_Straight', 2], ['ShortWall_Metal2_Straight', 2], ['ShortWall_AccentStrip_Straight', 1]],
};

/** Every kit piece a shell can use (fetched early, from the title screen). */
export const SHELL_KIT_PIECES = ['WallAstra_Straight_Flat', 'Prop_Light_Wide', ...new Set(Object.values(UPPER).flatMap((stack) => stack.map(([name]) => name)))];

/**
 * Where a ceiling lamp's light stands: well below the lamp itself. A point light close under a
 * ceiling rakes it and the tops of the walls at a grazing angle, which the kit's metal throws back
 * as white streaks; a room's worth lower, it lights the deck and the walls evenly.
 */
export const lampLightY = (height: number): number => Math.min(height - 1, 3.3);

const BAY = 4;
const LOWER = 3;
/** How far behind its face a wall is solid to the player: its own thickness and its neighbour's. */
const THICK = SKIN * 2;

export interface ShellOptions {
  /** Ceiling lamps on the 4 m grid, each a fixture for the light pool. Off for a room that hangs its own. */
  lamps?: boolean;
  /** A tread-plate lane down the middle (hallways). */
  lane?: boolean;
  /** Plate seams across the deck on the 4 m grid. Off for a room that is not its whole rectangle. */
  seams?: boolean;
  /** Lengths of wall left out from deck to ceiling, for what the room builds there itself (glass). */
  cuts?: { side: Side; lo: number; hi: number }[];
  /** The room's outline in plan, as [x, z] corners, when it is not its whole rectangle (the bridge's bow). */
  plan?: [number, number][];
}

/** A flat plate cut to an outline in plan, `thick` deep with its top at `top`; texture coordinates in metres over `tile`. */
function planPlate(plan: [number, number][], top: number, thick: number, tile: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(plan.map(([x, zz]) => new THREE.Vector2(x, -zz)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  // Extruded along +Z from the XY plane: stood up so the shape lies in XZ and the depth goes down.
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, top - thick, 0);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
  return geo;
}

export async function buildShell(z: ZoneBuild, opts: ShellOptions = {}): Promise<void> {
  const { zone: r, kit, group } = z;
  const { m } = kit;
  const H = r.height;
  const hall = r.kind === 'hall';
  const lamps = opts.lamps ?? true;
  const lane = opts.lane ?? hall;
  const W = r.x1 - r.x0;
  const D = r.z1 - r.z0;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  const jobs: Promise<unknown>[] = [];

  // ---- deck: one slab, which is also what the player's ground ray finds.
  const slab = opts.plan ? block(group, planPlate(opts.plan, 0, 0.2, 4), kit.deck, 0, 0, 0) : block(group, metricBox(W, 0.2, D, [4, 4]), kit.deck, cx, -0.1, cz);
  slab.castShadow = false;
  slab.name = `deck-${r.id}`;
  kit.noMerge.add(slab);
  z.floors.push(slab);
  if (lane) {
    // The lane runs the way the hall is walked, its edges painted amber: through its openings when
    // they all face one way (the Watch Room's passage is wider than it is long), else its length.
    const ways = new Set(PORTALS.filter((p) => p.low === r.id || p.high === r.id).map((p) => p.axis));
    const alongX = ways.size === 1 ? ways.has('x') : W > D;
    const len = (alongX ? W : D) - 0.1;
    block(group, alongX ? metricBox(len, 0.012, 1.8, [4, 4]) : metricBox(1.8, 0.012, len, [4, 4]), kit.tread, cx, 0.006, cz).castShadow = false;
    for (const side of [-1, 1]) block(group, alongX ? new THREE.BoxGeometry(len, 0.004, 0.06) : new THREE.BoxGeometry(0.06, 0.004, len), kit.paint, cx + (alongX ? 0 : side * 0.93), 0.008, cz + (alongX ? side * 0.93 : 0)).castShadow = false;
  } else if (opts.seams ?? true) {
    // Plate seams on the 4 m grid.
    for (let x = r.x0 + BAY; x < r.x1 - 0.01; x += BAY) block(group, new THREE.BoxGeometry(0.035, 0.004, D - 0.2), m.recess, x, 0.002, cz).castShadow = false;
    for (let zz = r.z0 + BAY; zz < r.z1 - 0.01; zz += BAY) block(group, new THREE.BoxGeometry(W - 0.2, 0.004, 0.035), m.recess, cx, 0.002, zz).castShadow = false;
  }

  // ---- ceiling: a slab, beams across the short way on the bay lines, lamps between them.
  if (opts.plan) block(group, planPlate(opts.plan, H + 0.15, 0.15, 2), m.recess, 0, 0, 0);
  else block(group, metricBox(W, 0.15, D, [2, 2]), m.recess, cx, H + 0.075, cz);
  const beam = H >= 8 ? 0.3 : 0.16;
  if (W >= D) for (let x = r.x0 + BAY; x < r.x1 - 0.01; x += BAY) block(group, metricBox(0.14, beam, D, [1, 1]), m.rail, x, H - beam / 2, cz);
  else for (let zz = r.z0 + BAY; zz < r.z1 - 0.01; zz += BAY) block(group, metricBox(W, beam, 0.14, [1, 1]), m.rail, cx, H - beam / 2, zz);
  if (lamps) {
    for (let x = r.x0 + BAY / 2; x < r.x1; x += BAY) {
      for (let zz = r.z0 + BAY / 2; zz < r.z1; zz += BAY) {
        // The kit's light bar hangs from its own end: half its length back puts its middle on the bay's.
        jobs.push(place(group, 'Prop_Light_Wide', x + 0.66, H - 0.03, zz, 0));
        kit.fixtures.push({ zone: r.id, x, y: lampLightY(H), z: zz, color: 0xffe2b8, intensity: hall ? 1.1 : 1.5, distance: 9 });
      }
    }
  }

  // ---- walls
  const lines = wallLines(r);
  for (const w of Object.values(lines)) {
    const openings = openingsIn(r, w);
    const framed = openings.filter((p) => p.kind !== 'wide');
    const wide = openings.filter((p) => p.kind === 'wide');
    // What the lower band leaves out: each framed opening with its jambs, each wide one exactly.
    const lowerCuts: [number, number][] = [
      ...framed.map((p): [number, number] => [p.centre - p.width / 2 - DOOR.jamb, p.centre + p.width / 2 + DOOR.jamb]),
      ...wide.map((p): [number, number] => [p.centre - p.width / 2, p.centre + p.width / 2]),
    ];
    const own = (opts.cuts ?? []).filter((c) => c.side === w.side).map((c): [number, number] => [c.lo, c.hi]);
    lowerCuts.push(...own);
    const upperCuts = [...wide.map((p): [number, number] => [p.centre - p.width / 2, p.centre + p.width / 2]), ...own];
    const at = (a: number, y: number, n: number) => wallPoint(w, a, y, n);
    const plate = (a0: number, a1: number, y0: number, y1: number, mat: THREE.Material) => {
      const p = at((a0 + a1) / 2, (y0 + y1) / 2, -0.05);
      block(group, wallBox(w, a1 - a0, y1 - y0, 0.1), mat, p.x, p.y, p.z);
    };

    for (let c0 = w.lo; c0 < w.hi - 0.01; c0 += BAY) {
      const c1 = Math.min(w.hi, c0 + BAY);
      const mid = (c0 + c1) / 2;
      const whole = c1 - c0 > BAY - 0.01;
      const bay = at(mid, 0, 2);
      // The lower band, to 3 m.
      const lower = minus(c0, c1, lowerCuts);
      if (whole && lower.length === 1 && lower[0][1] - lower[0][0] > BAY - 0.01) jobs.push(place(group, 'WallAstra_Straight_Flat', bay.x, 0, bay.z, w.yaw));
      else {
        for (const [a0, a1] of lower) {
          plate(a0, a1, 0, 0.8, m.recess);
          plate(a0, a1, 0.8, LOWER, m.panel);
        }
      }
      // The upper band, to the ceiling.
      const upper = minus(c0, c1, upperCuts);
      if (whole && upper.length === 1 && upper[0][1] - upper[0][0] > BAY - 0.01) {
        let y = LOWER;
        for (const [name, tall] of UPPER[H] ?? []) {
          // The caps are authored standing on 3 m; the short panels and the window bay on the deck.
          jobs.push(place(group, name, bay.x, name.startsWith('Top') ? 0 : y, bay.z, w.yaw));
          y += tall;
        }
      } else for (const [a0, a1] of upper) plate(a0, a1, LOWER, H, m.panel);
    }
    // Over each framed opening, from its header to the lower band's top.
    for (const p of framed) {
      const top = p.height + DOOR.header;
      if (top < LOWER - 0.01) plate(p.centre - p.width / 2 - DOOR.jamb, p.centre + p.width / 2 + DOOR.jamb, top, LOWER, m.panel);
    }

    // A rib on every bay line, and a post in each corner.
    const clearOf = (a: number) => !lowerCuts.some(([c0, c1]) => a > c0 - 0.25 && a < c1 + 0.25);
    const ribH = hall ? H : LOWER;
    for (let a = w.lo + BAY; a < w.hi - 0.01; a += BAY) {
      if (!clearOf(a)) continue;
      const p = at(a, ribH / 2, 0.04);
      block(group, wallBox(w, 0.2, ribH, 0.08, [1, 1]), m.recess, p.x, p.y, p.z);
      const q = at(a, ribH / 2, 0.095);
      block(group, wallBox(w, 0.05, ribH, 0.03, [1, 1]), m.rail, q.x, q.y, q.z);
    }
    if (w.along === 'x') for (const a of [w.lo, w.hi]) if (!own.some(([c0, c1]) => a >= c0 - 0.01 && a <= c1 + 0.01)) block(group, metricBox(0.16, H, 0.16, [1, 1]), m.rail, a + (a === w.lo ? SKIN + 0.08 : -SKIN - 0.08), H / 2, w.line + w.inward * (SKIN + 0.08));

    // A wide opening has no frame to cover where this wall ends and the next hall's side wall begins: each
    // is faced a skin's depth in from the line, and space showed through the slot between them. Once, from the low side.
    for (const p of wide) {
      if (p.low !== r.id) continue;
      for (const side of [-1, 1]) {
        const c = at(p.centre + (side * p.width) / 2, H / 2, 0);
        block(group, metricBox(SKIN * 2 + 0.04, H, SKIN * 2 + 0.04, [1, 1]), m.rail, c.x, c.y, c.z);
      }
    }

    // What the player cannot walk through: the wall, and over each opening.
    const solidCuts = [...openings.map((p): [number, number] => [p.centre - p.width / 2, p.centre + p.width / 2]), ...own];
    for (const [a0, a1] of minus(w.lo, w.hi, solidCuts)) {
      const a = at(a0, 0, -THICK);
      const b = at(a1, 0, 0);
      z.colliders.push(box3(a.x, 0, a.z, b.x, 3.2, b.z));
    }
    for (const p of framed) {
      const a = at(p.centre - p.width / 2, 0, -THICK);
      const b = at(p.centre + p.width / 2, 0, 0);
      z.colliders.push(box3(a.x, p.height, a.z, b.x, 3.2, b.z));
    }

    // The deck's light strip, 0.35 m off the wall, broken at each opening.
    for (const [a0, a1] of minus(w.lo + 0.35, w.hi - 0.35, lowerCuts.map(([c0, c1]): [number, number] => [c0 - 0.2, c1 + 0.2]))) {
      const len = a1 - a0;
      const c = at((a0 + a1) / 2, 0.017, 0.35);
      block(group, w.along === 'x' ? new THREE.BoxGeometry(len, 0.035, 0.11) : new THREE.BoxGeometry(0.11, 0.035, len), kit.dark, c.x, c.y, c.z).castShadow = false;
      block(group, w.along === 'x' ? new THREE.BoxGeometry(len - 0.1, 0.012, 0.045) : new THREE.BoxGeometry(0.045, 0.012, len - 0.1), kit.led, c.x, 0.036, c.z).castShadow = false;
    }

    // A hallway carries two conduits along the top of each long wall.
    if (hall && w.hi - w.lo > BAY + 0.01) {
      for (const [a0, a1] of minus(w.lo, w.hi, upperCuts)) {
        for (const [y, rad] of [[H - 0.3, 0.035], [H - 0.44, 0.022]] as const) {
          const c = at((a0 + a1) / 2, y, 0.12);
          const pipe = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, a1 - a0 - 0.2, 8), m.rail);
          if (w.along === 'x') pipe.rotation.z = Math.PI / 2;
          else pipe.rotation.x = Math.PI / 2;
          pipe.position.copy(c);
          group.add(pipe);
        }
      }
    }
  }

  // ---- a long hallway is broken by a bulkhead frame every second bay, so it is never an empty tube.
  if (hall) {
    const alongX = W > D;
    const [lo, hi] = alongX ? [r.x0, r.x1] : [r.z0, r.z1];
    const walls = alongX ? [lines.n, lines.s] : [lines.w, lines.e];
    if (hi - lo >= 3 * BAY - 0.01) {
      for (let a = lo + 2 * BAY; a < hi - BAY + 0.01; a += 2 * BAY) {
        let posts = 0;
        for (const w of walls) {
          const blockedBy = openingsIn(r, w).some((p) => a > p.centre - p.width / 2 - 0.4 && a < p.centre + p.width / 2 + 0.4);
          if (blockedBy) continue;
          posts++;
          const p = wallPoint(w, a, H / 2, 0.13);
          block(group, wallBox(w, 0.3, H, 0.26, [1, 1]), m.recess, p.x, p.y, p.z);
          const q = wallPoint(w, a, H / 2, 0.275);
          block(group, wallBox(w, 0.12, H, 0.03, [1, 1]), m.rail, q.x, q.y, q.z);
          const c0 = wallPoint(w, a - 0.15, 0, 0);
          const c1 = wallPoint(w, a + 0.15, 0, 0.26);
          z.colliders.push(box3(c0.x, 0, c0.z, c1.x, 3.2, c1.z));
        }
        if (posts === 2) block(group, alongX ? metricBox(0.3, 0.3, D, [1, 1]) : metricBox(W, 0.3, 0.3, [1, 1]), m.recess, alongX ? a : cx, H - 0.15, alongX ? cz : a);
      }
    }
  }

  await Promise.all(jobs);
  z.shell = new Set(group.children);
}

/**
 * A dark plate behind a zone's walls, as a box from corner to corner. Walls meet with a hair between them here and
 * there, and only black space was behind it (a room behind a shut door is not drawn); Kethra hangs to port once the
 * ship is there, and would show as a line of light.
 */
export function backing(z: ZoneBuild, [x0, x1]: [number, number], [y0, y1]: [number, number], [z0, z1]: [number, number]): void {
  const plate = block(z.group, metricBox(x1 - x0, y1 - y0, z1 - z0, [1, 1]), z.kit.m.recess, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  plate.castShadow = false;
  z.shell?.add(plate);
}
