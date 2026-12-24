import * as THREE from 'three';

/** The least width of view for its height that a shot is composed for. */
const LEAST_ASPECT = 1.6;

/**
 * The vertical field of view (degrees) that keeps a wide shot's width in a window narrower than it was
 * composed for: it sees more above and below instead of losing its sides. A widescreen window has `fov`.
 */
export function fitFov(fov: number, aspect: number, least = LEAST_ASPECT): number {
  if (aspect >= least) return fov;
  return 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * (least / aspect)));
}

/** Points a camera's lens at `fov` for a wide window, fitted to the one there is. */
export function setLens(camera: THREE.PerspectiveCamera, fov: number): void {
  const wanted = fitFov(fov, camera.aspect);
  if (Math.abs(camera.fov - wanted) < 1e-3) return;
  camera.fov = wanted;
  camera.updateProjectionMatrix();
}
