import * as THREE from 'three';
import type { InteriorCtx } from './ctx';
import { Fused, fusedMaterial } from './fittings';

/** Beside the chart on the deck's right, within a seated pilot's reach. */
const AT = { x: 0.62, y: 1.02, z: -4.49 };
/** The lever leans this far back, at idle. */
const LEAN = -0.55;

/**
 * The drive throttle at the helm, and the four pod lamps beside it. Set dressing: nothing has moved it since the
 * ship redesign (D-44), so all of it is one mesh, and the room it stands in has few draw calls to spare on the
 * Performance tier.
 */
export function buildThrottle(ctx: InteriorCtx): void {
  const steel = new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.45, metalness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6, metalness: 0.4 });
  const rim = new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.4 });
  const pods = new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.3 });
  const a = new Fused();
  a.add(new THREE.BoxGeometry(0.16, 0.035, 0.24), dark, 0, 0.017, 0);
  for (const x of [-0.055, 0.055]) a.add(new THREE.BoxGeometry(0.012, 0.05, 0.2), steel, x, 0.055, 0);
  // The arm, its grip, and the band round the grip's middle, all about the pivot between the rails.
  const lean = (geo: THREE.BufferGeometry, mat: THREE.MeshStandardMaterial, up: number) => a.add(geo.translate(0, up, 0), mat, 0, 0.05, 0.04, LEAN);
  lean(new THREE.CylinderGeometry(0.011, 0.013, 0.17, 10), steel, 0.085);
  lean(new THREE.BoxGeometry(0.075, 0.04, 0.05), steel, 0.18);
  lean(new THREE.BoxGeometry(0.079, 0.008, 0.054), rim, 0.18);
  for (let i = 0; i < 4; i++) a.add(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 12), pods, -0.105, 0.036, -0.075 + i * 0.05);

  const { material } = fusedMaterial();
  const mesh = new THREE.Mesh(a.geometry(), material);
  mesh.name = 'drive-throttle';
  mesh.position.set(AT.x, AT.y, AT.z);
  ctx.scene.add(mesh);
  ctx.noMerge.add(mesh);
  ctx.animatedMaterials.add(material);
}
