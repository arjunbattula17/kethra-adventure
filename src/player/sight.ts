import * as THREE from 'three';

const _way = new THREE.Vector3();

/**
 * Whether anything solid stands between two points: the straight line from one to the other against the same boxes
 * the player walks into. A box round either end does not count, so a thing is not hidden by itself.
 */
export function clearSight(from: THREE.Vector3, to: THREE.Vector3, solids: readonly { box: THREE.Box3 }[]): boolean {
  _way.subVectors(to, from);
  for (const { box } of solids) {
    if (box.isEmpty() || box.containsPoint(to) || box.containsPoint(from)) continue;
    let near = 0;
    let far = 1;
    for (const axis of ['x', 'y', 'z'] as const) {
      const d = _way[axis];
      const a = box.min[axis] - from[axis];
      const b = box.max[axis] - from[axis];
      if (Math.abs(d) < 1e-9) {
        if (a > 0 || b < 0) near = Infinity;
        continue;
      }
      near = Math.max(near, Math.min(a / d, b / d));
      far = Math.min(far, Math.max(a / d, b / d));
      if (near > far) break;
    }
    if (near <= far) return false;
  }
  return true;
}
