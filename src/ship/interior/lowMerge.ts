import * as THREE from 'three';
import { ZONES } from './shipLayout';
import type { ZoneId } from './shipLayout';
import { materialSignature } from './batchStaticGeometry';
import { samplingKey } from './materialMerge';

/** A heavy mesh is cut into plan squares this wide (metres), so that only the squares in view are drawn. */
const CELL = 4;
/** Meshes with more triangles than this are cut into plan squares; lighter ones are one part each. */
const SPLIT_ABOVE = 1500;
/** A one-off thing wider than this is left alone: the stars beyond the window, the sheet of status lamps. */
const ROOM_WIDE = 8;
/** A part that moves (a door leaf) stays within this of where it was built. */
const TRAVEL = 1.5;
/**
 * The camera's view is widened by this (metres at a part's edge) before a part is left out, so that
 * a slow turn does not move a part in or out, and its list to the graphics card, on every frame.
 */
const VIEW_MARGIN = 1;
/**
 * A part this far (metres) inside its zone's walls on every side is seen from another zone only
 * through a doorway. One that reaches a wall or stands in a doorway (a door's frame, a beam that
 * runs on into the next room) can show beside the doorway too, and is drawn whenever its zone is.
 */
const WALL_CLEAR = 0.05;
/**
 * A zone's window is widened by this on each side (radians) before a part is left out. ZoneSight
 * works from a doorway's width in the floor plan; the hole in the wall is a few centimetres wider
 * than that in places (a frame's chamfer, the gap beside a door leaf), and a pixel of the room
 * behind shows there.
 */
const WINDOW_MARGIN = 0.03;

/** A group of the ship that is drawn or not as one: a zone, a door between two, the Watch Room. */
export interface MergeOwner {
  /** Seen whenever any of these is. */
  zones: ZoneId[];
  root: THREE.Object3D;
  /** Drawn only while the eye is within this many metres of it, in plan: a zone's small parts (zoneKit.ts, `lod`). */
  within?: number;
  /** Also leave what is not merged (its moving and one-off things) undrawn thing by thing, by where each is. */
  loose?: boolean;
}

/** A part of the ship that is drawn or left out as one. */
interface Part {
  zones: ZoneId[];
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** How near the eye has to be, in plan. */
  within: number;
  /** Whether it is clear of its zone's walls: only then is it left out for being outside the zone's window. */
  enclosed: boolean;
  /** The ball around a merged part, tested against the camera's view here. A loose thing is left to three.js. */
  ball: THREE.Sphere | null;
  on: boolean;
}

/** A merged part: a run of its mesh's triangles. */
interface Run extends Part {
  start: number;
  count: number;
}

/** A thing left as it was, taken off the camera's layer when out of view. */
interface Loose extends Part {
  drawn: THREE.Object3D;
}

/** One material's static triangles from the whole ship, and which of them are being drawn. */
interface Merged {
  mesh: THREE.Mesh;
  /** Every part's triangles, part after part. */
  all: Uint16Array | Uint32Array;
  /** The triangles being drawn: the parts in view, closed up. */
  index: THREE.BufferAttribute;
  runs: Run[];
}

/**
 * A zone's window (ZoneSight.windows) as its two edges: the cosine and sine of each edge's bearing.
 * Null where the window is half a turn wide or more, which leaves nothing out.
 */
type Edges = [number, number, number, number] | null;

/**
 * Performance tier only (DECISIONS D-54): the ship's static meshes merged so that a material is
 * one draw call for the whole ship, not one per zone, and so that only the parts in view are drawn.
 *
 * Each zone is batched on its own so it can be left undrawn (zoneKit.ts), which leaves the same
 * dozen kit materials drawn once for every zone in view: 171 calls from the middle of the Commons,
 * looking forward through seven zones. And the Watch Room is 130 meshes that each span the room,
 * drawn whole (142k triangles) for a strip of it seen through its doorway. Here every static,
 * solid mesh of one material, from every zone, becomes one mesh with its places baked in. The
 * mesh keeps the list of all its triangles part by part: a part is a source mesh, or one plan
 * square of a source mesh of more than SPLIT_ABOVE triangles. Each frame the parts in view are
 * found (inside the camera's view, and inside the part of the view their zone is seen through:
 * ZoneSight.windows), and when that set changes the mesh's index list is rewritten with those
 * parts only. So a material is one real draw of exactly the triangles in view.
 *
 * This replaces an earlier version built on three.js BatchedMesh (branch perf/low-regroup, D-52).
 * A BatchedMesh is counted as one call, but the graphics driver still draws its pieces one by one
 * and reads each piece's place from a texture; the count fell and the worst frames got slower.
 *
 * Before merging, materials that draw the same become one: every kit file brings its own copy of
 * the kit's materials and textures. A material that changes after the build (`animated`) or keeps
 * its own light through a power cut (`ownLight`) is left as it is. See-through materials are not
 * merged: their meshes are drawn back to front, zone by zone, and stay that way.
 *
 * Nothing drawn changes: the same triangles with the same materials, in the same places.
 */
export class LowMerge {
  readonly group = new THREE.Group();
  private readonly merged: Merged[] = [];
  private readonly loose: Loose[] = [];
  private readonly edges = new Map<ZoneId, Edges>();

  /**
   * @param noMerge what moves or is found again by identity (ctx.ts): left where it is
   * @param floors the decks, which are in noMerge because the player's feet are found by a ray
   *   against them: a deck is drawn from its merged mesh and stays in the scene, hidden, for the ray
   * @param shadows whether shadows are drawn; without them meshes merge whatever their shadow flags
   */
  constructor(owners: MergeOwner[], noMerge: Set<THREE.Object3D>, floors: Set<THREE.Object3D>, animated: Set<THREE.Material>, ownLight: Set<object>, shadows: boolean) {
    this.group.name = 'low-merge';
    // Two textures are one where they show the same image the same way, laid out the same.
    const sameTexture = (tex: THREE.Texture): string => [samplingKey(tex), tex.repeat.x, tex.repeat.y, tex.offset.x, tex.offset.y, tex.rotation, tex.center.x, tex.center.y, tex.channel].join('|');
    const shared = new Map<string, THREE.Material>();
    const groups = new Map<string, { mesh: THREE.Mesh; owner: MergeOwner }[]>();
    for (const owner of owners) {
      owner.root.updateWorldMatrix(true, true);
      owner.root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!isStatic(mesh, noMerge, floors, owner.root)) return;
        const own = mesh.material as THREE.Material;
        const signature = animated.has(own) || ownLight.has(own) ? null : materialSignature(own, sameTexture);
        if (signature !== null) {
          const first = shared.get(signature);
          if (first) mesh.material = first;
          else shared.set(signature, own);
        }
        const geo = mesh.geometry;
        const attributes = Object.keys(geo.attributes)
          .sort()
          .map((name) => {
            const attr = geo.attributes[name];
            return `${name}:${attr.itemSize}:${attr.normalized}:${attr.array.constructor.name}`;
          });
        const key = [(mesh.material as THREE.Material).uuid, attributes.join(','), mesh.renderOrder, shadows ? `${mesh.castShadow}|${mesh.receiveShadow}` : ''].join('|');
        const list = groups.get(key);
        if (list) list.push({ mesh, owner });
        else groups.set(key, [{ mesh, owner }]);
      });
    }

    for (const sources of groups.values()) {
      if (sources.length < 2 && triangles(sources[0].mesh.geometry) <= SPLIT_ABOVE) continue;
      this.merge(sources);
      for (const { mesh } of sources) {
        if (floors.has(mesh)) {
          mesh.visible = false;
          continue;
        }
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
    }

    for (const owner of owners) if (owner.loose) this.gatherLoose(owner, noMerge, floors);
    console.log(`[lowMerge] ${this.merged.length} merged meshes of ${this.merged.reduce((sum, merged) => sum + merged.runs.length, 0)} parts; ${this.loose.length} loose things`);
  }

  /** One mesh from every source, each baked where it stands, with its triangles listed part by part. */
  private merge(sources: { mesh: THREE.Mesh; owner: MergeOwner }[]): void {
    const first = sources[0].mesh;
    const baked = sources.map(({ mesh }) => new THREE.BufferGeometry().copy(mesh.geometry).applyMatrix4(mesh.matrixWorld));
    const vertexCount = baked.reduce((sum, geo) => sum + geo.getAttribute('position').count, 0);
    const geometry = new THREE.BufferGeometry();
    for (const name of Object.keys(baked[0].attributes)) {
      const like = baked[0].attributes[name] as THREE.BufferAttribute;
      const Typed = like.array.constructor as new (length: number) => THREE.TypedArray;
      const array = new Typed(vertexCount * like.itemSize);
      let at = 0;
      for (const geo of baked) {
        array.set(valuesOf(geo.attributes[name]), at);
        at += geo.attributes[name].count * like.itemSize;
      }
      geometry.setAttribute(name, new THREE.BufferAttribute(array, like.itemSize, like.normalized));
    }
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;

    const total = baked.reduce((sum, geo) => sum + triangles(geo) * 3, 0);
    const all = vertexCount > 65535 ? new Uint32Array(total) : new Uint16Array(total);
    const runs: Run[] = [];
    let base = 0;
    let at = 0;
    for (let s = 0; s < sources.length; s++) {
      const geo = baked[s];
      const index = geo.getIndex();
      const count = triangles(geo) * 3;
      // A mirrored mesh's triangles face the other way once its place is baked in: wound back.
      const mirrored = sources[s].mesh.matrixWorld.determinant() < 0;
      const from = at;
      for (let i = 0; i < count; i += 3) {
        const a = base + (index ? index.getX(i) : i);
        const b = base + (index ? index.getX(i + 1) : i + 1);
        const c = base + (index ? index.getX(i + 2) : i + 2);
        all[at++] = a;
        all[at++] = mirrored ? c : b;
        all[at++] = mirrored ? b : c;
      }
      base += geo.getAttribute('position').count;
      const { zones, within = Infinity } = sources[s].owner;
      if (count / 3 > SPLIT_ABOVE) for (const [start, length] of sortByCell(all, position, from, count)) runs.push(runOf(all, position, start, length, zones, within));
      else runs.push(runOf(all, position, from, count, zones, within));
      geo.dispose();
    }

    const index = new THREE.BufferAttribute(all.slice(), 1);
    index.setUsage(THREE.DynamicDrawUsage);
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, first.material);
    mesh.name = `low-merge-${(first.material as THREE.Material).name}`;
    // The parts in view are found here, part by part; the whole is as wide as the ship.
    mesh.frustumCulled = false;
    mesh.castShadow = sources.some((source) => source.mesh.castShadow);
    mesh.receiveShadow = sources.some((source) => source.mesh.receiveShadow);
    mesh.renderOrder = first.renderOrder;
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    this.merged.push({ mesh, all, index, runs });
  }

  /**
   * What is left of an owner and is drawn: each thing with the plan box it stays inside. Not the
   * decks: the ray that finds the player's feet asks the camera's layer too, and a deck taken off it
   * is a deck nobody can stand on.
   */
  private gatherLoose(owner: MergeOwner, noMerge: Set<THREE.Object3D>, floors: Set<THREE.Object3D>): void {
    owner.root.traverse((o) => {
      for (let up: THREE.Object3D | null = o; up && up !== owner.root; up = up.parent) if (floors.has(up)) return;
      const drawn = o as THREE.Mesh;
      if (!drawn.isMesh && !(o as THREE.Points).isPoints && !(o as THREE.Line).isLine) return;
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) return;
      // An instanced mesh's own box holds every copy; its geometry's holds only the one shape.
      const instanced = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh) : null;
      if (instanced) instanced.computeBoundingBox();
      else if (!drawn.geometry.boundingBox) drawn.geometry.computeBoundingBox();
      const box = new THREE.Box3().copy(instanced ? instanced.boundingBox! : drawn.geometry.boundingBox!).applyMatrix4(drawn.matrixWorld);
      if (box.isEmpty() || box.max.x - box.min.x > ROOM_WIDE || box.max.z - box.min.z > ROOM_WIDE) return;
      let moves = false;
      for (let up: THREE.Object3D | null = o; up && up !== owner.root; up = up.parent) moves ||= noMerge.has(up);
      if (moves) box.expandByScalar(TRAVEL);
      this.loose.push({ zones: owner.zones, within: owner.within ?? Infinity, x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z, enclosed: enclosed(owner.zones, box), ball: null, on: true, drawn: o });
    });
  }

  /**
   * Draws each part only where its zone is in view, and a merged part only inside the camera's view.
   * @param windows ZoneSight's, or null to draw everything
   * @param x, z, yaw the eye, as ZoneSight.update takes them
   * @param view the camera's view
   */
  update(windows: Map<ZoneId, [number, number]> | null, x: number, z: number, yaw: number, view: THREE.Frustum): void {
    this.edges.clear();
    if (windows) {
      for (const [zone, [from, to]] of windows) this.edges.set(zone, to - from + 2 * WINDOW_MARGIN >= Math.PI ? null : [Math.cos(yaw + from - WINDOW_MARGIN), Math.sin(yaw + from - WINDOW_MARGIN), Math.cos(yaw + to + WINDOW_MARGIN), Math.sin(yaw + to + WINDOW_MARGIN)]);
    }
    const edges = windows ? this.edges : null;
    for (const merged of this.merged) {
      let changed = false;
      for (const run of merged.runs) {
        const on = inView(run, edges, x, z, view);
        if (on === run.on) continue;
        run.on = on;
        changed = true;
      }
      if (changed) list(merged);
    }
    for (const thing of this.loose) {
      const on = inView(thing, edges, x, z, view);
      if (on === thing.on) continue;
      thing.on = on;
      // Off the camera's layer, which leaves the scene's own tree and the thing's own `visible` alone.
      if (on) thing.drawn.layers.enable(0);
      else thing.drawn.layers.disable(0);
    }
  }
}

const _box = new THREE.Box3();
const _corner = new THREE.Vector3();
const _ball = new THREE.Sphere();

const triangles = (geo: THREE.BufferGeometry): number => Math.floor((geo.index ? geo.index.count : geo.getAttribute('position').count) / 3);

/** An attribute's values one after another; a kit file's are laid out in between its other attributes'. */
function valuesOf(attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): ArrayLike<number> {
  if (!(attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) return (attr.array as THREE.TypedArray).subarray(0, attr.count * attr.itemSize);
  const { data, offset, itemSize, count } = attr as THREE.InterleavedBufferAttribute;
  const out = new (data.array.constructor as new (length: number) => THREE.TypedArray)(count * itemSize);
  for (let i = 0; i < count; i++) for (let k = 0; k < itemSize; k++) out[i * itemSize + k] = data.array[i * data.stride + offset + k];
  return out;
}

const cellOf = (x: number, z: number): number => (Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;

/** Whether a mesh can be merged: drawn, solid, one material, and never moved or looked up again. */
function isStatic(mesh: THREE.Mesh, noMerge: Set<THREE.Object3D>, floors: Set<THREE.Object3D>, root: THREE.Object3D): boolean {
  if (!mesh.isMesh || (noMerge.has(mesh) && !floors.has(mesh)) || Array.isArray(mesh.material)) return false;
  if ((mesh as THREE.InstancedMesh).isInstancedMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return false;
  if (!mesh.material.visible || mesh.material.transparent) return false;
  const geo = mesh.geometry;
  if (!geo.getAttribute('position') || Object.keys(geo.morphAttributes).length) return false;
  // The owner's own group is not asked: it is hidden whenever its zone is out of sight.
  for (let o: THREE.Object3D | null = mesh; o && o !== root; o = o.parent) if (!o.visible) return false;
  return true;
}

/**
 * Sorts a stretch of a triangle list by the plan square each triangle's middle is in.
 * @returns each square's stretch as [start, length]
 */
function sortByCell(all: Uint16Array | Uint32Array, position: THREE.BufferAttribute, start: number, count: number): [number, number][] {
  const cells = new Map<number, number[]>();
  for (let i = start; i < start + count; i += 3) {
    let x = 0;
    let z = 0;
    for (let k = 0; k < 3; k++) {
      x += position.getX(all[i + k]) / 3;
      z += position.getZ(all[i + k]) / 3;
    }
    const key = cellOf(x, z);
    const list = cells.get(key);
    if (list) list.push(all[i], all[i + 1], all[i + 2]);
    else cells.set(key, [all[i], all[i + 1], all[i + 2]]);
  }
  const out: [number, number][] = [];
  let at = start;
  for (const corners of cells.values()) {
    all.set(corners, at);
    out.push([at, corners.length]);
    at += corners.length;
  }
  return out;
}

/** A stretch of a triangle list as a part: its plan box and the ball around it. */
function runOf(all: Uint16Array | Uint32Array, position: THREE.BufferAttribute, start: number, count: number, zones: ZoneId[], within: number): Run {
  _box.makeEmpty();
  for (let i = start; i < start + count; i++) _box.expandByPoint(_corner.fromBufferAttribute(position, all[i]));
  return { zones, within, x0: _box.min.x, x1: _box.max.x, z0: _box.min.z, z1: _box.max.z, enclosed: enclosed(zones, _box), ball: _box.getBoundingSphere(new THREE.Sphere()), on: true, start, count };
}

/** Whether a box is clear of the walls of the one zone it belongs to. A door between two zones never is. */
function enclosed(zones: ZoneId[], box: THREE.Box3): boolean {
  if (zones.length !== 1) return false;
  const zone = ZONES[zones[0]];
  return box.min.x > zone.x0 + WALL_CLEAR && box.max.x < zone.x1 - WALL_CLEAR && box.min.z > zone.z0 + WALL_CLEAR && box.max.z < zone.z1 - WALL_CLEAR;
}

/** Rewrites a merged mesh's index list with the parts in view, closed up, and sends it to the graphics card. */
function list(merged: Merged): void {
  const array = merged.index.array as Uint16Array | Uint32Array;
  let at = 0;
  for (const run of merged.runs) {
    if (!run.on) continue;
    array.set(merged.all.subarray(run.start, run.start + run.count), at);
    at += run.count;
  }
  merged.mesh.visible = at > 0;
  if (at === 0) return;
  merged.mesh.geometry.setDrawRange(0, at);
  merged.index.clearUpdateRanges();
  merged.index.addUpdateRange(0, at);
  merged.index.needsUpdate = true;
}

function inView(part: Part, edges: Map<ZoneId, Edges> | null, x: number, z: number, view: THREE.Frustum): boolean {
  if (edges === null) return true;
  let seen = false;
  for (const zone of part.zones) seen ||= edges.has(zone);
  if (!seen) return false;
  if (part.within < Infinity && Math.hypot(Math.max(part.x0 - x, 0, x - part.x1), Math.max(part.z0 - z, 0, z - part.z1)) > part.within) return false;
  if (part.ball) {
    _ball.copy(part.ball).radius += VIEW_MARGIN;
    if (!view.intersectsSphere(_ball)) return false;
  }
  for (const zone of part.zones) {
    const window = edges.get(zone);
    if (window === null || (window && (!part.enclosed || inWindow(part, window, x, z)))) return true;
  }
  return false;
}

/**
 * Whether a part's plan box shows inside a window of the view. The window is the wedge between two
 * bearings from the eye; a box is outside it when all four corners are beyond the same edge. A
 * bearing b looks along (-sin b, -cos b), so a point at (dx, dz) from the eye is to the left of it
 * (a greater bearing) when dz sin b - dx cos b is positive.
 */
function inWindow(part: Part, [cosFrom, sinFrom, cosTo, sinTo]: [number, number, number, number], x: number, z: number): boolean {
  const x0 = part.x0 - x;
  const x1 = part.x1 - x;
  const z0 = part.z0 - z;
  const z1 = part.z1 - z;
  if (z0 * sinFrom - x0 * cosFrom < 0 && z0 * sinFrom - x1 * cosFrom < 0 && z1 * sinFrom - x0 * cosFrom < 0 && z1 * sinFrom - x1 * cosFrom < 0) return false;
  if (z0 * sinTo - x0 * cosTo > 0 && z0 * sinTo - x1 * cosTo > 0 && z1 * sinTo - x0 * cosTo > 0 && z1 * sinTo - x1 * cosTo > 0) return false;
  return true;
}
