import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { InteriorCtx } from './ctx';

/**
 * The drive throttle at the helm and the four pod lamps beside it: a lever the player holds forward
 * to relight the engines. It moves, so it stays out of the room's static batching.
 */
export interface Throttle {
  group: THREE.Group;
  /** Where the camera looks to hold on the lever. */
  focus: THREE.Vector3;
  /** 0 = back at idle, 1 = full forward. */
  setLever(k: number): void;
  /** Glow of the grip's amber rim, 0 to 1; lit while the lever can be used. */
  setRim(k: number): void;
  /** Pod lamp `i`: 0 dark, 1 armed (amber), 2 lit (white). */
  setPod(i: number, state: 0 | 1 | 2): void;
}

/** Beside the chart on the deck's right, within a seated pilot's reach. */
const AT = { x: 0.62, y: 1.02, z: -4.49 };
/** How bright a lit pod lamp glows; an armed one is a third of it, in amber. */
const LIT = 2.4;

export function buildThrottle(ctx: InteriorCtx): Throttle {
  const group = new THREE.Group();
  group.name = 'drive-throttle';
  group.position.set(AT.x, AT.y, AT.z);

  const steel = new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.45, metalness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6, metalness: 0.4 });
  const rim = new THREE.MeshStandardMaterial({ color: 0x2a2118, emissive: 0xd9a441, emissiveIntensity: 0, roughness: 0.4 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.24), dark);
  base.position.y = 0.017;
  group.add(base);
  // The two rails are one mesh, and so are the arm and its grip: each pair is one material and never
  // moves apart, and the room this stands in has few draw calls to spare on the Performance tier.
  group.add(new THREE.Mesh(mergeGeometries([-0.055, 0.055].map((x) => new THREE.BoxGeometry(0.012, 0.05, 0.2).translate(x, 0.055, 0))), steel));
  const pivot = new THREE.Group();
  pivot.position.set(0, 0.05, 0.04);
  group.add(pivot);
  pivot.add(new THREE.Mesh(mergeGeometries([new THREE.CylinderGeometry(0.011, 0.013, 0.17, 10).translate(0, 0.085, 0), new THREE.BoxGeometry(0.075, 0.04, 0.05).translate(0, 0.18, 0)]), steel));
  // A band round the grip's middle, proud of it by 2 mm: a ring of light from any side. On the grip's
  // top it read, from above, as a flat amber square.
  const rimBand = new THREE.Mesh(new THREE.BoxGeometry(0.079, 0.008, 0.054), rim);
  rimBand.position.y = 0.18;
  pivot.add(rimBand);

  // Four pod lamps in a row along the base: one per group of engines. They are one mesh and one material, each
  // lamp reading its glow from its own texel of a 4 x 1 texture: four materials were four draw calls.
  const texels = new Uint8Array(16);
  const glow = new THREE.DataTexture(texels, 4, 1);
  glow.colorSpace = THREE.SRGBColorSpace;
  glow.needsUpdate = true;
  const pods = new THREE.MeshStandardMaterial({ color: 0x1a1612, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: LIT, roughness: 0.3 });
  const lamps = [0, 1, 2, 3].map((i) => {
    const lamp = new THREE.CylinderGeometry(0.009, 0.009, 0.006, 12).translate(-0.105, 0.036, -0.075 + i * 0.05);
    const uv = lamp.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + 0.5) / 4, 0.5);
    return lamp;
  });
  group.add(new THREE.Mesh(mergeGeometries(lamps), pods));

  ctx.scene.add(group);
  group.traverse((o) => ctx.noMerge.add(o));
  for (const m of [steel, dark, rim, pods]) ctx.animatedMaterials.add(m);

  const white = new THREE.Color(0xfff4e0).getHex();
  const amber = new THREE.Color(0xd9a441).multiplyScalar(0.8 / LIT).getHex();
  const set = (k: number) => (pivot.rotation.x = THREE.MathUtils.lerp(-0.55, 0.6, k));
  set(0);
  return {
    group,
    focus: new THREE.Vector3(AT.x, AT.y + 0.12, AT.z),
    setLever: set,
    setRim(k) {
      rim.emissiveIntensity = 1.6 * k;
    },
    setPod(i, state) {
      const hex = state === 0 ? 0 : state === 1 ? amber : white;
      texels.set([hex >> 16, (hex >> 8) & 255, hex & 255], i * 4);
      glow.needsUpdate = true;
    },
  };
}
