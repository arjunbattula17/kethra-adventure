import * as THREE from 'three';
import { kitPiece } from './kit';
import { groundKitPiece } from './walls';

/**
 * Shared parts for what the redesign builds to measure (DECISIONS D-44): the aft wall's doorways
 * and the two rooms behind it. None of it falls on the kit's 4 m bays, so it is built from boxes
 * in the cabin's own materials: the kit's painted plate, its dark recess plate, its satin rail
 * steel and its polished bolt steel, taken off a kit wall bay after walls.ts has grounded them.
 * Sharing those four objects is the point: the batching merges by material, so the new walls join
 * the cabin's existing draw calls and compile no shader the cabin has not already compiled.
 */
export interface ShipMats {
  /** The painted bolted-plate face that covers most of every wall bay (MI_Trim_03). */
  panel: THREE.MeshStandardMaterial;
  /** The darker recessed plate (MI_Trim_03_Dark). */
  recess: THREE.MeshStandardMaterial;
  /** Satin brushed steel: rails, frames (MI_Trim_01). */
  rail: THREE.MeshStandardMaterial;
  /** Polished fastener steel (MI_Trim_02). */
  bolt: THREE.MeshStandardMaterial;
}

let mats: Promise<ShipMats> | null = null;

/** The cabin's four kit materials, grounded as walls.ts grounds them. */
export function shipMaterials(): Promise<ShipMats> {
  mats ??= Promise.all([kitPiece('WallAstra_Straight'), kitPiece('TopCables_Corner_Square_Inner')]).then((pieces) => {
    const found = new Map<string, THREE.MeshStandardMaterial>();
    for (const piece of pieces) {
      groundKitPiece(piece);
      piece.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) found.set(m.name, m as THREE.MeshStandardMaterial);
      });
    }
    const get = (name: string) => {
      const m = found.get(name);
      if (!m) throw new Error(`roomKit: the kit has no material named ${name}`);
      return m;
    };
    return { panel: get('MI_Trim_03'), recess: get('MI_Trim_03_Dark'), rail: get('MI_Trim_01'), bolt: get('MI_Trim_02') };
  });
  return mats;
}

/**
 * A box whose texture coordinates are in metres over `tile`, so a tiling plate texture keeps one
 * size on every face whatever the box's proportions. A plain BoxGeometry stretches the whole
 * texture over each face, which turns a 4 m plate set into slivers on a door jamb.
 */
export function metricBox(w: number, h: number, d: number, tile: [number, number] = [4, 3]): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  // BoxGeometry's faces, four vertices each: +x, -x (d by h), +y, -y (w by d), +z, -z (w by h).
  const spans: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let face = 0; face < 6; face++) {
    const [su, sv] = spans[face];
    for (let v = face * 4; v < face * 4 + 4; v++) uv.setXY(v, (uv.getX(v) * su) / tile[0], (uv.getY(v) * sv) / tile[1]);
  }
  return geo;
}

/** A box mesh at a point, shadowed like the kit's own pieces. */
export function block(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * A small light: a lens that glows with nothing lit by it (no point light, so no shader changes when
 * it switches). `set` picks its colour, or null for dark. Its material is the caller's to register
 * in ctx.ownLight, so the ship's power stages leave it alone.
 */
export interface Lamp {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  set(color: number | null, intensity?: number): void;
}

export function lamp(parent: THREE.Object3D, geo: THREE.BufferGeometry, x: number, y: number, z: number): Lamp {
  const material = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.35, metalness: 0, emissive: 0x000000, emissiveIntensity: 0 });
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return {
    mesh,
    material,
    set(color, intensity = 2.2) {
      material.emissive.setHex(color ?? 0x000000);
      material.emissiveIntensity = color === null ? 0 : intensity;
    },
  };
}

/** Lamp colours: a sealed lock, an open one. Red and green are told apart by more than colour on
 * the minimap (a lock glyph and an open one); in the room they are also high and low on the frame. */
export const LAMP_RED = 0xe5484d;
export const LAMP_GREEN = 0x46c27a;
