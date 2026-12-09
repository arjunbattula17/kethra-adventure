import { PORTALS, ZONE_IDS, zoneAt } from './shipLayout';
import type { Portal, ZoneId } from './shipLayout';

/**
 * Which zones can be seen from where the player stands (DECISIONS D-50). The ship is rooms joined
 * by openings and nothing else, so another zone is in view only through an opening, and only
 * through the part of the view that opening takes up. Starting from the player's own zone, each
 * opening in view narrows the view to itself and passes it on to the zone behind, up to
 * `MAX_DEPTH` openings deep; a shut door passes nothing on.
 *
 * Worked in plan: the angles of an opening's two jambs from the eye. A zone is a few merged meshes
 * the size of its whole room, which the renderer cannot cull piece by piece, so this is what keeps
 * a ship of sixteen zones at the cost of the two or three in view.
 *
 * Plain arithmetic with no three.js, so tools can run it in Node.
 */
const MAX_DEPTH = 4;
/** An opening this close is in view whichever way the eye faces: the player is in it. */
const NEAR = 1.8;
/** Added to each side of every view, for the eye's height above the plan and the frame's own width. */
const MARGIN = 0.12;

const byZone = new Map<ZoneId, Portal[]>();
for (const id of ZONE_IDS) byZone.set(id, PORTALS.filter((p) => p.kind !== 'sealed' && (p.low === id || p.high === id)));

/** An angle folded into -PI..PI. */
const fold = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class ZoneSight {
  readonly visible = new Set<ZoneId>();
  /** The zone the player is in; kept through the instant between two footprints. */
  here: ZoneId = 'watch';

  /**
   * @param x, z where the eye is
   * @param yaw the way it faces (PlayerController's: 0 looks down -Z, a positive turn is to the left)
   * @param halfFov half the view's width, in radians; PI or more looks every way at once
   * @param isOpen whether a locked door passes sight (it has begun to open)
   */
  update(x: number, z: number, yaw: number, halfFov: number, isOpen: (id: string) => boolean): Set<ZoneId> {
    this.here = zoneAt(x, z) ?? this.here;
    this.visible.clear();
    this.visible.add(this.here);
    this.look(this.here, x, z, yaw, -halfFov - MARGIN, halfFov + MARGIN, isOpen, null, 0);
    return this.visible;
  }

  private look(zone: ZoneId, x: number, z: number, yaw: number, lo: number, hi: number, isOpen: (id: string) => boolean, through: Portal | null, depth: number): void {
    if (depth >= MAX_DEPTH) return;
    for (const p of byZone.get(zone)!) {
      if (p === through) continue;
      if (p.kind === 'locked' && !isOpen(p.id)) continue;
      const next = p.low === zone ? p.high : p.low;
      if (!next) continue;
      const half = p.width / 2;
      const [ax, az, bx, bz] = p.axis === 'z' ? [p.centre - half, p.at, p.centre + half, p.at] : [p.at, p.centre - half, p.at, p.centre + half];
      // The player's own zone only: standing in or beside an opening sees through all of it.
      let a0 = lo;
      let a1 = hi;
      const near = depth === 0 && distanceToSegment(x, z, ax, az, bx, bz) < NEAR;
      if (!near) {
        // The jambs' bearings from the eye, measured from the way it faces (positive to the left).
        const ta = fold(Math.atan2(-(ax - x), -(az - z)) - yaw);
        const tb = fold(Math.atan2(-(bx - x), -(bz - z)) - yaw);
        // An opening spanning the point dead behind is behind: its two jambs are more than PI apart.
        if (Math.abs(ta - tb) > Math.PI) continue;
        a0 = Math.max(lo, Math.min(ta, tb) - MARGIN);
        a1 = Math.min(hi, Math.max(ta, tb) + MARGIN);
        if (a0 >= a1) continue;
      }
      this.visible.add(next);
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
