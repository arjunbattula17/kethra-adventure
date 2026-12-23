import { PORTALS, ZONE_IDS, zoneAt } from './shipLayout';
import type { Portal, ZoneId } from './shipLayout';

/**
 * Which zones can be seen from where the player stands (DECISIONS D-50). The ship is rooms joined
 * by openings and nothing else, so another zone is in view only through an opening, and only
 * through the part of the view that opening takes up. Starting from the player's own zone, each
 * opening in view narrows the view to itself and passes it on to the zone behind, up to
 * `reach.depth` openings deep; a shut door passes nothing on.
 *
 * Worked in plan: the angles of an opening's two jambs from the eye. A zone is a few merged meshes
 * the size of its whole room, which the renderer cannot cull piece by piece, so this is what keeps
 * a ship of two dozen zones at the cost of the two or three in view.
 *
 * Plain arithmetic with no three.js.
 */
/**
 * How far sight is followed: how many openings deep, and the least of the view (radians) an opening
 * past the first must take up to pass it on. A jamb is upright, so in plan its bearing from the eye
 * is exact, and the view passed on is the exact one. A margin used to be added at every opening
 * instead, and four openings deep that let in rooms no pixel of which was on screen
 * (docs/PERF_LOG.md, 2026-12-09).
 *
 * Quality and Balanced: four deep, and a sliver under about eight pixels of a 1280-wide screen.
 * Performance: three deep and a sliver under 2 degrees, so the Watch Room is not drawn for a crack
 * of its doorway seen from across the Commons, nor the Bridge from the Commons. What is left out
 * shows as the dark beyond a far doorway.
 */
export const REACH = { full: { depth: 4, sliver: 0.01 }, low: { depth: 3, sliver: 0.035 } } as const;
/**
 * An opening this close is in view whichever way the eye faces: the player is in it, or near enough to
 * see its frame, which belongs to the zone on one side of it (doorway.ts).
 *
 * A door that opens by itself has half its frame in each zone, so there the jambs' bearings are used as
 * soon as the eye is back out of the frame (IN_FRAME). Without that, a step inside the Staff Room the
 * whole Commons was drawn, and the Watch Room beyond it, for someone who could see a third of it.
 */
const NEAR = 1.8;
const IN_FRAME = 0.95;
/** Added to each side of the eye's own view: looking up or down widens what the screen's corners take in. */
const MARGIN = 0.12;

const byZone = new Map<ZoneId, Portal[]>();
for (const id of ZONE_IDS) byZone.set(id, PORTALS.filter((p) => p.low === id || p.high === id));

/** An angle folded into -PI..PI. */
const fold = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class ZoneSight {
  readonly visible = new Set<ZoneId>();
  /**
   * For each zone in view, the part of the view it is seen through: two bearings from the way the
   * eye faces (radians, positive to the left). The eye's own zone is seen all round. Where a zone
   * shows through two openings this is the span that holds both.
   */
  readonly windows = new Map<ZoneId, [number, number]>();
  /** The zone the player is in; kept through the instant between two footprints. */
  here: ZoneId = 'watch';
  /** Set by the scene for its quality tier. */
  reach: { readonly depth: number; readonly sliver: number } = REACH.full;

  /**
   * @param x, z where the eye is: the camera itself, not the player's feet
   * @param yaw the way it faces (PlayerController's: 0 looks down -Z, a positive turn is to the left)
   * @param halfFov half the view's width, in radians; PI or more looks every way at once
   * @param isOpen whether a door passes sight (it has begun to open)
   */
  update(x: number, z: number, yaw: number, halfFov: number, isOpen: (id: string) => boolean): Set<ZoneId> {
    this.here = zoneAt(x, z) ?? this.here;
    this.visible.clear();
    this.visible.add(this.here);
    this.windows.clear();
    this.windows.set(this.here, [-Math.PI, Math.PI]);
    this.look(this.here, x, z, yaw, -halfFov - MARGIN, halfFov + MARGIN, isOpen, null, 0);
    return this.visible;
  }

  private look(zone: ZoneId, x: number, z: number, yaw: number, lo: number, hi: number, isOpen: (id: string) => boolean, through: Portal | null, depth: number): void {
    if (depth >= this.reach.depth) return;
    for (const p of byZone.get(zone)!) {
      if (p === through) continue;
      if ((p.kind === 'locked' || p.kind === 'auto') && !isOpen(p.id)) continue;
      const next = p.low === zone ? p.high : p.low;
      if (!next) continue;
      const half = p.width / 2;
      const [ax, az, bx, bz] = p.axis === 'z' ? [p.centre - half, p.at, p.centre + half, p.at] : [p.at, p.centre - half, p.at, p.centre + half];
      // The player's own zone only: standing in or beside an opening sees through all of it.
      let a0 = lo;
      let a1 = hi;
      const inIt = p.kind !== 'auto' || Math.abs(p.axis === 'z' ? z - p.at : x - p.at) < IN_FRAME;
      const near = depth === 0 && inIt && distanceToSegment(x, z, ax, az, bx, bz) < NEAR;
      if (!near) {
        // The jambs' bearings from the eye, measured from the way it faces (positive to the left).
        const ta = fold(Math.atan2(-(ax - x), -(az - z)) - yaw);
        const tb = fold(Math.atan2(-(bx - x), -(bz - z)) - yaw);
        // An opening spanning the point dead behind is behind: its two jambs are more than PI apart.
        if (Math.abs(ta - tb) > Math.PI) continue;
        a0 = Math.max(lo, Math.min(ta, tb));
        a1 = Math.min(hi, Math.max(ta, tb));
        if (a1 - a0 < (depth === 0 ? 0 : this.reach.sliver)) continue;
      }
      this.visible.add(next);
      const window = this.windows.get(next);
      if (window) {
        window[0] = Math.min(window[0], a0);
        window[1] = Math.max(window[1], a1);
      } else this.windows.set(next, [a0, a1]);
      this.look(next, x, z, yaw, a0, a1, isOpen, p, depth + 1);
    }
  }
}

function distanceToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const k = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - dx * k, pz - az - dz * k);
}
