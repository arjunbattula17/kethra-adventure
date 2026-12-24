import * as THREE from 'three';

/**
 * For things whose shaders put them somewhere other than where their vertices say (billboards, sparks,
 * lens light): never culled, and their bounds say they may be anywhere, as they may.
 */
export function unbounded<T extends THREE.Object3D>(root: T): T {
  root.traverse((o) => {
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (!g) return;
    o.frustumCulled = false;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  });
  return root;
}
