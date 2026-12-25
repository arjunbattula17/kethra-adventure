import type * as THREE from 'three';

/**
 * Leaves a part of the ship where it is for as long as it is out of sight. three.js works out the place
 * of every object in a scene again on every frame, drawn or not: some 2,800 aboard, four fifths of them in
 * rooms nobody can see, and the largest single thing the page did in a frame. A hidden group is passed
 * over, and everything under it is placed afresh the first time it is to be drawn again, so nothing in
 * view is treated differently. Whatever asks for one object's place (getWorldPosition, updateWorldMatrix)
 * still gets it worked out on the spot.
 */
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
