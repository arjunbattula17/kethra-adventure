import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { InteriorCtx } from './ctx';
import { atlasCanvasMaterials, copyBuffers, mergeSurfaces, mergeTints, shareTiledTextures, surfaceLooseFields, surfaceRoles } from './materialMerge';
import { inSteps } from '../../core/prepare';

/**
 * Collapses draw calls for the room's static geometry. Six rounds of "increase prop density" left
 * the scene at ~1800 individual meshes across ~400 materials for one room — every bolt, cable and
 * LED is its own THREE.Mesh, so the renderer pays a full draw call (and driver-side state change)
 * per prop regardless of how small it is. Meshes that already share the exact same material object
 * (the common pattern here: `const mat = new THREE.MeshStandardMaterial(...)` hoisted once, reused
 * across a loop of rivets/cables/etc.) are bit-for-bit safe to merge into one BufferGeometry per
 * material: merging bakes each mesh's world transform into its own vertex data first, so the merged
 * result is visually identical, just one draw call instead of many.
 *
 * Call once, after every buildXxx(ctx) has finished adding its geometry and before the scene is
 * handed to the player/collision setup. Anything that must keep its own identity — the three
 * console interaction targets, the floor's raycast-target slab, and the couple of props that
 * animate their own position/rotation per frame rather than just a material property — registers
 * itself in ctx.noMerge and is left untouched.
 */
/**
 * Makes a group of geometries mergeable. mergeGeometries requires every input to agree on two
 * things, and refuses the whole group otherwise — which it did 13 times on this scene, silently
 * leaving those groups as individual draw calls and partly defeating the point of batching.
 *
 * The first is the index attribute: it has to be present on all of them or none. Meshes sharing a
 * material here come from a mix of sources — chamferBox and the various Extrude/Lathe helpers
 * produce non-indexed geometry, while BoxGeometry and friends are indexed — so a group holding both
 * was rejected. Dropping the index off the indexed ones is the cheap direction: the reverse would
 * mean deduplicating vertices, and the merged result is drawn as one non-indexed buffer either way.
 *
 * The second is the attribute set. A geometry carrying a `uv` its neighbours lack fails the same
 * way, so anything not present on every member is dropped — a merged batch could not have used it
 * consistently regardless.
 */
async function normalizeForMerge(geometries: THREE.BufferGeometry[], pause: () => Promise<void>): Promise<THREE.BufferGeometry[]> {
  let out = geometries;

  const indexed = geometries.filter((g) => g.index !== null).length;
  if (indexed > 0 && indexed < geometries.length) {
    out = [];
    for (const g of geometries) {
      await pause();
      out.push(g.index !== null ? g.toNonIndexed() : g);
    }
  }

  let common: string[] = Object.keys(out[0].attributes);
  for (const g of out) common = common.filter((name) => name in g.attributes);
  for (const g of out) {
    for (const name of Object.keys(g.attributes)) {
      if (!common.includes(name)) g.deleteAttribute(name);
    }
  }
  return out;
}

const MAP_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'lightMap', 'envMap'] as const;

/**
 * Everything about a material that changes how it draws. Two materials with the same signature are
 * interchangeable, so their meshes can share one and merge. Custom shaders never match anything, except,
 * with `surfaces`, one of mergeSurfaces' another of the same role: what each part looks like is in its
 * geometry, and the material's own glow is only what the power stages dim it by.
 * `textureKey` says when two textures count as one: by default only the same texture object.
 */
export function materialSignature(mat: THREE.Material, textureKey: (tex: THREE.Texture) => string = (tex) => tex.uuid, surfaces = false): string | null {
  const role = surfaces ? surfaceRoles.get(mat) : undefined;
  if (role === undefined && mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return null;
  if (role === undefined && mat.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) return null;
  const m = mat as THREE.MeshStandardMaterial & THREE.MeshPhysicalMaterial;
  const parts: unknown[] = [
    mat.type, mat.transparent, mat.opacity, mat.side, mat.blending, mat.depthWrite, mat.depthTest, mat.alphaTest,
    mat.vertexColors, mat.toneMapped, mat.polygonOffset, mat.polygonOffsetFactor, mat.polygonOffsetUnits,
    mat.premultipliedAlpha, mat.visible, mat.colorWrite, mat.forceSinglePass,
    m.color?.getHex(), ...(role === undefined ? [m.emissive?.getHex(), m.emissiveIntensity] : ['surfaces', role]), m.roughness, m.metalness, m.flatShading,
    // Without an env map of its own, a lit material draws with the scene's environmentIntensity and
    // its own envMapIntensity is never read (three.js WebGLRenderer setProgram).
    m.envMap ? m.envMapIntensity : null, m.normalScale?.x, m.normalScale?.y, m.aoMapIntensity, m.clearcoat, m.clearcoatRoughness, m.fog,
  ];
  for (const slot of MAP_SLOTS) {
    const tex = (m as unknown as Record<string, THREE.Texture | null>)[slot];
    parts.push(tex ? textureKey(tex) : '-');
  }
  return JSON.stringify(parts);
}

/**
 * Points meshes with identical materials at one shared material object, since batching only merges
 * meshes that share the object. Skips ctx.animatedMaterials. Also sets forceSinglePass on
 * double-sided transparent materials; for thin glows and decals one pass looks the same as two.
 */
/** The context fields batching needs; InteriorCtx satisfies it, and so can any scene's own object. */
export type BatchCtx = Pick<InteriorCtx, 'noMerge' | 'animatedMaterials'> & {
  /** What to batch: the whole scene, or one group of it (a side room), which must sit at the origin
   * unturned, since each mesh's world transform is baked into what replaces it. */
  scene: THREE.Object3D;
};

function shareIdenticalMaterials(ctx: BatchCtx, meshes: THREE.Mesh[]): number {
  const canonical = new Map<string, THREE.Material>();
  const signatures = new Map<THREE.Material, string | null>();
  let replaced = 0;
  for (const mesh of meshes) {
    if (Array.isArray(mesh.material)) continue;
    const mat = mesh.material;
    if (mat.transparent && mat.side === THREE.DoubleSide) mat.forceSinglePass = true;
    if (ctx.animatedMaterials.has(mat)) continue;
    let sig = signatures.get(mat);
    if (sig === undefined) signatures.set(mat, (sig = materialSignature(mat)));
    if (sig === null) continue;
    const first = canonical.get(sig);
    if (!first) canonical.set(sig, mat);
    else if (first !== mat) {
      mesh.material = first;
      replaced++;
    }
  }
  return replaced;
}

/** One geometry per instance, with the instance's transform baked in (for folding into a batch). */
function expandInstances(mesh: THREE.InstancedMesh): THREE.BufferGeometry[] {
  mesh.updateWorldMatrix(true, false);
  const out: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    m.premultiply(mesh.matrixWorld);
    const g = copyBuffers(mesh.geometry);
    g.applyMatrix4(m);
    out.push(g);
  }
  return out;
}

export interface BatchOptions {
  /**
   * Whether the renderer will draw shadows (Engine.willDrawShadows: off on Performance unless the
   * player switches them on). Without them a mesh's shadow flags change nothing on screen, so meshes
   * batch whatever their flags; a batch casts and receives if any of its parts did, which is what a
   * later switch to a preset with shadows shows.
   */
  shadows?: boolean;
  /** Also merge opaque lit surfaces that differ in colour, roughness, metalness or glow, and atlas
   * canvases across those differences (materialMerge.ts, mergeSurfaces). Every material changed
   * after the build must be in ctx.animatedMaterials first: a merged one is replaced. */
  surfaces?: boolean;
}

/**
 * `pause` (Pacer.pause) is waited on between meshes, for a scene built while another is moving on screen:
 * the Watch Room's merge is 230-300 ms in one piece on an Intel UHD laptop, and the opening plays over it.
 */
export async function batchStaticGeometry(ctx: BatchCtx, pause: () => Promise<void> = async () => {}, opts: BatchOptions = {}): Promise<void> {
  const shadows = opts.shadows ?? true;
  // `?nobatch=1` leaves every source mesh as its own scene node, which is what tools/interior-audit
  // .mjs needs: a merged batch's bounding box is the union of every mesh sharing that material, so
  // per-object overlap/containment checks are meaningless against the batched scene.
  if (new URLSearchParams(location.search).has('nobatch')) return;

  await pause();
  const allMeshes: THREE.Mesh[] = [];
  const instanced: THREE.InstancedMesh[] = [];
  ctx.scene.traverse((o) => {
    // An InstancedMesh's .geometry is only the base shape; its placements live in instanceMatrix.
    // It is folded into a batch below (instances expanded) only when that saves a draw call, and
    // never when its instances carry their own colours.
    if ((o as THREE.InstancedMesh).isInstancedMesh) {
      const im = o as THREE.InstancedMesh;
      if (!ctx.noMerge.has(im) && !im.instanceColor && !Array.isArray(im.material)) instanced.push(im);
      return;
    }
    if ((o as THREE.Mesh).isMesh) allMeshes.push(o as THREE.Mesh);
  });
  await pause();
  const retiled = shareTiledTextures(allMeshes, ctx.animatedMaterials, ctx.noMerge);
  await pause();
  const shared = shareIdenticalMaterials(ctx, [...allMeshes, ...instanced]);
  await pause();
  const atlased = await inSteps(atlasCanvasMaterials(allMeshes, ctx.animatedMaterials, ctx.noMerge, opts.surfaces ? surfaceLooseFields : undefined), pause);
  const surfaced = opts.surfaces ? await inSteps(mergeSurfaces([...allMeshes, ...instanced], ctx.animatedMaterials, ctx.noMerge, shadows), pause) : 0;
  const tinted = await inSteps(mergeTints(allMeshes, ctx.animatedMaterials, ctx.noMerge, shadows), pause);

  // Multiple original meshes can already share one geometry object (a hoisted `const someGeo = new
  // THREE.PlaneGeometry(...)` reused across many `new THREE.Mesh(someGeo, ...)` calls). Track total
  // usage so a geometry is only disposed once nothing in the scene references it anymore.
  const geomUseCount = new Map<string, number>();
  for (const m of allMeshes) {
    if (Array.isArray(m.material)) continue; // multi-material (face-array) meshes: skip, see below
    geomUseCount.set(m.geometry.uuid, (geomUseCount.get(m.geometry.uuid) ?? 0) + 1);
  }

  const groups = new Map<string, THREE.Mesh[]>();
  const keyOf = (m: THREE.Mesh) => `${(m.material as THREE.Material).uuid}|${shadows ? `${m.castShadow}|${m.receiveShadow}` : ''}|${m.renderOrder}`;
  for (const m of allMeshes) {
    if (ctx.noMerge.has(m)) continue;
    if (Array.isArray(m.material)) continue; // per-face materials need grouped merge ranges; not worth the complexity here
    if (!m.parent) continue;
    const key = keyOf(m);
    const list = groups.get(key);
    if (list) list.push(m);
    else groups.set(key, [m]);
  }
  // An instanced mesh joins a group only if that yields two or more members; on its own it is
  // already one draw call, and expanding it would only cost memory.
  const instancedByKey = new Map<string, THREE.InstancedMesh[]>();
  for (const im of instanced) {
    const key = keyOf(im);
    const list = instancedByKey.get(key);
    if (list) list.push(im);
    else instancedByKey.set(key, [im]);
  }
  for (const [key, ims] of instancedByKey) {
    if ((groups.get(key)?.length ?? 0) + ims.length < 2) continue;
    const list = groups.get(key) ?? [];
    list.push(...ims);
    groups.set(key, list);
  }

  let merged = 0;
  let removed = 0;
  for (const group of groups.values()) {
    if (group.length < 2) continue;

    const baked: THREE.BufferGeometry[] = [];
    for (const m of group) {
      await pause();
      if ((m as THREE.InstancedMesh).isInstancedMesh) {
        baked.push(...expandInstances(m as THREE.InstancedMesh));
        continue;
      }
      m.updateWorldMatrix(true, false);
      const g = copyBuffers(m.geometry);
      g.applyMatrix4(m.matrixWorld);
      baked.push(g);
    }

    const normalized = await normalizeForMerge(baked, pause);
    await pause();
    const result = mergeGeometries(normalized, false);
    for (const g of baked) g.dispose(); // the temporary baked clones, not the originals
    for (const g of normalized) if (!baked.includes(g)) g.dispose(); // toNonIndexed() copies
    if (!result) continue; // still incompatible — leave these meshes as-is

    const first = group[0];
    const combined = new THREE.Mesh(result, first.material);
    combined.castShadow = group.some((m) => m.castShadow);
    combined.receiveShadow = group.some((m) => m.receiveShadow);
    combined.renderOrder = first.renderOrder;
    ctx.scene.add(combined);

    for (const m of group) {
      m.parent?.remove(m);
      const remaining = (geomUseCount.get(m.geometry.uuid) ?? 1) - 1;
      geomUseCount.set(m.geometry.uuid, remaining);
      if (remaining <= 0) m.geometry.dispose();
      removed++;
    }
    merged++;
  }

  console.log(`[batchStaticGeometry] ${allMeshes.length} meshes + ${instanced.length} instanced; ${retiled} retiled, ${shared} materials shared, ${atlased} atlased, ${surfaced} surface-merged, ${tinted} tint-merged; merged ${removed} into ${merged} batches`);
}
