import type * as THREE from 'three';

export function restUnseen(group: THREE.Object3D): void {
  const place = group.updateMatrixWorld;
  let rested = false;
  group.updateMatrixWorld = (force) => {
    if (!group.visible) {
      rested = true;
      return;
    }
    place.call(group, force || rested);
    rested = false;
  };
}
