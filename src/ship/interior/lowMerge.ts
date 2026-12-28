import * as THREE from 'three';
import type { Steps } from '../../core/prepare';
import { ZONES, ZONE_IDS } from './shipLayout';
import type { ZoneId } from './shipLayout';
import type { ZoneSight } from './zoneSight';
import { materialSignature } from './batchStaticGeometry';
import { samplingKey } from './materialMerge';

/** A heavy mesh is cut into plan squares this wide (metres), so that only the squares in view are drawn. */
const CELL = 4;
/** Meshes with more triangles than this are cut into plan squares; lighter ones are one part each. */
const SPLIT_ABOVE = 1500;
/** What moves is found where it was when last drawn: it may have gone this much further since (metres). */
const LAG = 0.25;
/**
 * A part is drawn from when it comes this near (metres) to the camera's view. The player's camera is
 * already where it will be drawn from when the parts in view are found; one moved by a scene
 * (a cinematic) moves after that, and is a frame ahead.
 */
const VIEW_MARGIN = 0.3;
/**
 * A part this far (metres) inside its zone's walls on every side is seen from another zone only
 * through a doorway. One that reaches the wall that doorway is in, or stands in the doorway (its
 * frame), can show beside it too, and is drawn whenever its zone is seen in through that wall
 * (ZoneSight.entries). On any other wall it can only be seen through the doorway, like the rest: the
 * Watch Room is nearly all wall, and all of it used to be drawn for the strip of it that shows across
 * the Commons.
 */
const WALL_CLEAR = 0.05;
/**
 * A part that runs on into another room by more than this (a beam, a frame) shows there as well: drawn
 * whenever its zone is. Not a door between two zones: it belongs to both, and shows only in the part of
 * the view that one or the other is seen through.
 */
const RUNS_ON = 0.02;
const ALWAYS = 16;
/** A single thing smaller than this across for each metre it is off is left out: under two pixels of a screen 768 high. */
const SPECK = 0.003;
/** Shapes of up to this many triangles are looked at for being flat. */
const FLAT_UP_TO = 64;

/** A group of the ship that is drawn or not as one: a zone, a door between two, the Watch Room. */
export interface MergeOwner {
  /** Seen whenever any of these is. */
  zones: ZoneId[];
  root: THREE.Object3D;
  /** Drawn only while the eye is within this many metres of it, in plan: a zone's small parts (zoneKit.ts, `lod`). */
  within?: number;
}

/** What ZoneSight found in view, and how much of each opening it is seen through. */
export type Seen = Pick<ZoneSight, 'windows' | 'tops' | 'entries'>;

/** Where a part of the ship is, which decides whether it can be seen. */
interface Part {
  zones: ZoneId[];
  x0: number;
  x1: number;
  /** Its lowest point: whether it shows under the head of a doorway. */
  y0: number;
  z0: number;
  z1: number;
  /** How near the eye has to be, in plan. */
  within: number;
  /** The walls of its zone it reaches, as ZoneSight.entries has them; or ALWAYS. It is left out for being outside the zone's window only where the zone is not seen in through one of them. */
  walls: number;
  /** The plane of a flat thing with one side to it (a sign, a page, a screen), facing out: from behind there is nothing to see. */
  flat: THREE.Plane | null;
  /**
   * A merged part's box, VIEW_MARGIN larger, tested against the camera's view here. (A ball round it, for a
   * wall 5 m high, takes in a fifth to a quarter more triangles.) A loose thing is left to three.js.
   */
  box: THREE.Box3 | null;
}

/** A merged part: a run of its mesh's triangles. */
interface Run extends Part {
  start: number;
  count: number;
  on: boolean;
}

/** A thing left as it was, and taken off the camera's layer while none of its parts can be seen. */
interface Loose {
  drawn: THREE.Object3D;
  zones: ZoneId[];
  /** Where it is, plan square by plan square; one part, found again each time, for what moves. */
  parts: Part[];
  /** For what moves: the ball round it as it was built, which goes where it goes. */
  carried: THREE.Sphere | null;
  /** How big it is across (metres); Infinity for one in many places, which has no one size. */
  across: number;
  on: boolean;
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
 * ZoneSight.windows and tops), and when that set changes the mesh's index list is rewritten with
 * those parts only. So a material is one real draw of exactly the triangles in view.
 *
 * This replaces an earlier version built on three.js BatchedMesh (branch perf/low-regroup, D-52).
 * A BatchedMesh is counted as one call, but the graphics driver still draws its pieces one by one
 * and reads each piece's place from a texture; the count fell and the worst frames got slower.
 *
 * Before merging, materials that draw the same become one: every kit file brings its own copy of
 * the kit's materials and textures, and every zone its own of the plain painted surfaces
 * (materialMerge.ts, mergeSurfaces). A material that changes after the build (`animated`) or keeps
 * its own light through a power cut (`ownLight`) is left as it is. See-through materials are not
 * merged: their meshes are drawn back to front, zone by zone, and stay that way. What is left as it
 * is, is drawn only while a part of it can be seen: from across the Commons a sliver of the Watch
 * Room shows, and its hundred one-off things, most of them as wide as the room, are 60 draws (D-58).
 *
 * Nothing drawn changes: the same triangles with the same materials, in the same places.
 *
 * The other tiers have the last of it without the merge (`apart`): the ship as it was built, less every
 * single thing none of which can be seen. The Watch Room is 150 draws on Quality, all of them made wherever
 * a strip of it showed, and six places in the ship went over that tier's 350 for it (docs/PERF_LOG.md, 2026-12-28).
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
  static *steps(owners: MergeOwner[], noMerge: Set<THREE.Object3D>, floors: Set<THREE.Object3D>, animated: Set<THREE.Material>, ownLight: Set<object>, shadows: boolean, undo?: (() => void)[]): Steps<LowMerge> {
    const made = new LowMerge();
    yield* made.build(owners, noMerge, floors, animated, ownLight, shadows, undo);
    return made;
  }

  /**
   * Nothing merged: only what of the ship's single things is drawn is chosen, as `update` goes. A room's small parts
   * are one thing here, drawn whole: from how near (`within`) is for the scene to say, of the room and not of a part.
   */
  static *apart(owners: MergeOwner[], noMerge: Set<THREE.Object3D>, floors: Set<THREE.Object3D>): Steps<LowMerge> {
    const made = new LowMerge();
    yield* made.gather(owners.map(({ zones, root }) => ({ zones, root })), noMerge, floors);
    return made;
  }

  private constructor() {
    this.group.name = 'low-merge';
  }

  /** Every single thing is drawn again, wherever it is. */
  letGo(): void {
    for (const { drawn } of this.loose) drawn.layers.enable(0);
    this.loose.length = 0;
  }

  private *gather(owners: MergeOwner[], noMerge: Set<THREE.Object3D>, floors: Set<THREE.Object3D>): Steps<void> {
    for (const owner of owners) {
      yield;
      owner.root.updateWorldMatrix(true, true);
      yield* this.gatherLoose(owner, noMerge, floors);
    }
  }

  private *build(owners: MergeOwner[], noMerge: Set<THREE.Object3D>, floors: Set<THREE.Object3D>, animated: Set<THREE.Material>, ownLight: Set<object>, shadows: boolean, undo?: (() => void)[]): Steps<void> {
    // Two textures are one where they show the same image the same way, laid out the same.
    const sameTexture = (tex: THREE.Texture): string => [samplingKey(tex), tex.repeat.x, tex.repeat.y, tex.offset.x, tex.offset.y, tex.rotation, tex.center.x, tex.center.y, tex.channel].join('|');
    const shared = new Map<string, THREE.Material>();
    const groups = new Map<string, { mesh: THREE.Mesh; owner: MergeOwner }[]>();
    for (const owner of owners) {
      yield;
      owner.root.updateWorldMatrix(true, true);
      owner.root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!isStatic(mesh, noMerge, floors, owner.root)) return;
        const own = mesh.material as THREE.Material;
        const signature = animated.has(own) || ownLight.has(own) ? null : materialSignature(own, sameTexture, true);
        if (signature !== null) {
          const first = shared.get(signature);
          if (first) {
            mesh.material = first;
            undo?.push(() => (mesh.material = own));
          } else shared.set(signature, own);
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
      yield* this.merge(sources);
      for (const { mesh } of sources) {
        if (floors.has(mesh)) {
          mesh.visible = false;
          undo?.push(() => (mesh.visible = true));
          continue;
        }
        const { parent } = mesh;
        undo?.push(() => parent!.add(mesh));
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
    }

    yield* this.gather(owners, noMerge, floors);
    undo?.push(() => {
      this.group.removeFromParent();
      for (const { mesh } of this.merged) mesh.geometry.dispose();
      this.letGo();
    });
    console.log(`[lowMerge] ${this.merged.length} merged meshes of ${this.merged.reduce((sum, merged) => sum + merged.runs.length, 0)} parts; ${this.loose.length} loose things`);
  }

  /** One mesh from every source, each baked where it stands, with its triangles listed part by part. */
  private *merge(sources: { mesh: THREE.Mesh; owner: MergeOwner }[]): Steps<void> {
    const first = sources[0].mesh;
    const baked: THREE.BufferGeometry[] = [];
    for (const { mesh } of sources) {
      yield;
      baked.push(new THREE.BufferGeometry().copy(mesh.geometry).applyMatrix4(mesh.matrixWorld));
    }
    const vertexCount = baked.reduce((sum, geo) => sum + geo.getAttribute('position').count, 0);
    const geometry = new THREE.BufferGeometry();
    for (const name of Object.keys(baked[0].attributes)) {
      yield;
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
      yield;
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
      const oneSided = (first.material as THREE.Material).side === THREE.FrontSide;
      if (count / 3 > SPLIT_ABOVE) for (const [start, length] of sortByCell(all, position, from, count)) runs.push(runOf(all, position, start, length, zones, within));
      else runs.push({ ...runOf(all, position, from, count, zones, within), flat: oneSided ? planeOf(count, (i, to) => to.fromBufferAttribute(position, all[from + i])) : null });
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
   * What is left of an owner and is drawn, and where each thing is. What stands still is known plan square
   * by plan square; what moves, or is drawn by a shader of its own or as points or in many copies, by the
   * ball three.js goes by when it leaves a thing out of the camera's view. One whose bounds mean nothing
   * (rocks all over the sky) has that switched off (`frustumCulled`), and is left alone here too.
   *
   * Not the decks: the ray that finds the player's feet asks the camera's layer, and a deck taken off it
   * is a deck nobody can stand on. Nor what the camera never draws (an aim box, on a layer of its own).
   */
  private *gatherLoose({ root, zones, within = Infinity }: MergeOwner, noMerge: Set<THREE.Object3D>, floors: Set<THREE.Object3D>): Steps<void> {
    const drawables: THREE.Mesh[] = [];
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) drawables.push(o as THREE.Mesh);
    });
    let looked = 0;
    drawable: for (const drawn of drawables) {
      if ((drawn as unknown as THREE.SkinnedMesh).isSkinnedMesh || !drawn.layers.isEnabled(0)) continue;
      let moves: boolean = !drawn.isMesh || (drawn as unknown as THREE.InstancedMesh).isInstancedMesh || [drawn.material].flat().some((material) => (material as THREE.ShaderMaterial).isShaderMaterial);
      for (let up: THREE.Object3D | null = drawn; up && up !== root; up = up.parent) {
        if (floors.has(up)) continue drawable;
        moves ||= noMerge.has(up);
      }
      if (moves && !drawn.frustumCulled) continue;
      looked += moves ? 0 : triangles(drawn.geometry);
      if (looked > PAUSE_AFTER) {
        looked = 0;
        yield;
      }
      const carried = moves ? ballOf(drawn) : null;
      const boxes = carried ? [_ball.copy(carried).applyMatrix4(drawn.matrixWorld).getBoundingBox(new THREE.Box3())] : squaresOf(drawn);
      if (!boxes.length || boxes.some((box) => box.isEmpty())) continue;
      const parts = boxes.map((box) => partOf(box, zones, within));
      if (!carried && parts.length === 1) parts[0].flat = flatOf(drawn);
      const across = carried ? carried.radius * 2 : boxes.length === 1 ? boxes[0].getSize(_corner).length() : Infinity;
      this.loose.push({ drawn, zones, carried, across, on: true, parts });
    }
  }

  /**
   * Draws each part only where its zone is in view, and a merged part only inside the camera's view.
   * @param seen what is in view, as ZoneSight found it; or null to draw everything
   * @param eye, yaw as ZoneSight.update was given them
   * @param view the camera's view
   */
  update(seen: Seen | null, eye: { readonly x: number; readonly y: number; readonly z: number }, yaw: number, view: THREE.Frustum): void {
    this.edges.clear();
    if (seen) for (const [zone, [from, to]] of seen.windows) this.edges.set(zone, to - from >= Math.PI ? null : [Math.cos(yaw + from), Math.sin(yaw + from), Math.cos(yaw + to), Math.sin(yaw + to)]);
    const inSight = (zones: ZoneId[]): boolean => {
      for (const zone of zones) if (this.edges.has(zone)) return true;
      return false;
    };
    for (const merged of this.merged) {
      let changed = false;
      for (const run of merged.runs) {
        const on = !seen || (inSight(run.zones) && inView(run, this.edges, seen, eye, view));
        if (on === run.on) continue;
        run.on = on;
        changed = true;
      }
      if (changed) list(merged);
    }
    for (const thing of this.loose) {
      // A zone out of sight is not drawn at all: its things stay as they are.
      if (seen && !inSight(thing.zones)) continue;
      let on = !seen;
      if (seen) {
        const { parts } = thing;
        if (thing.carried) follow(parts[0], thing.carried, thing.drawn.matrixWorld);
        for (let i = 0; i < parts.length && !on; i++) on = inView(parts[i], this.edges, seen, eye, view);
        if (on && thing.across < Infinity) on = thing.across > SPECK * Math.hypot((parts[0].x0 + parts[0].x1) / 2 - eye.x, (parts[0].z0 + parts[0].z1) / 2 - eye.z);
      }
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
const _abc = new THREE.Triangle();
const _face = new THREE.Vector3();
/** Triangles looked through before the load is let breathe. */
const PAUSE_AFTER = 12000;

const triangles = (geo: THREE.BufferGeometry): number => Math.floor((geo.index ? geo.index.count : geo.getAttribute('position').count) / 3);

/** An attribute's values one after another; a kit file's are laid out in between its other attributes'. */
function valuesOf(attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): ArrayLike<number> {
  if (!(attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) return (attr.array as THREE.TypedArray).subarray(0, attr.count * attr.itemSize);
  const { data, offset, itemSize, count } = attr as THREE.InterleavedBufferAttribute;
  const out = new (data.array.constructor as new (length: number) => THREE.TypedArray)(count * itemSize);
  for (let i = 0; i < count; i++) for (let k = 0; k < itemSize; k++) out[i * itemSize + k] = data.array[i * data.stride + offset + k];
  return out;
}

/**
 * The plan square a triangle's middle is in. One wider than a square is put with the others like it: a
 * single deck plate as wide as the room, counted into a square, made that square as wide as the room, and
 * the three thousand small triangles in it were drawn wherever the plate was.
 */
const WIDE = -1;
const cellOf = (box: THREE.Box3): number => (box.max.x - box.min.x > CELL || box.max.z - box.min.z > CELL ? WIDE : (Math.floor((box.min.x + box.max.x) / 2 / CELL) + 512) * 1024 + Math.floor((box.min.z + box.max.z) / 2 / CELL) + 512);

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
 * Sorts a stretch of a triangle list by the plan square each triangle is in.
 * @returns each square's stretch as [start, length]
 */
function sortByCell(all: Uint16Array | Uint32Array, position: THREE.BufferAttribute, start: number, count: number): [number, number][] {
  const cells = new Map<number, number[]>();
  for (let i = start; i < start + count; i += 3) {
    _box.makeEmpty();
    for (let k = 0; k < 3; k++) _box.expandByPoint(_corner.fromBufferAttribute(position, all[i + k]));
    const key = cellOf(_box);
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

/** A stretch of a triangle list as a part. */
function runOf(all: Uint16Array | Uint32Array, position: THREE.BufferAttribute, start: number, count: number, zones: ZoneId[], within: number): Run {
  _box.makeEmpty();
  for (let i = start; i < start + count; i++) _box.expandByPoint(_corner.fromBufferAttribute(position, all[i]));
  return { ...partOf(_box, zones, within), box: _box.clone().expandByScalar(VIEW_MARGIN), on: true, start, count };
}

const partOf = ({ min, max }: THREE.Box3, zones: ZoneId[], within: number): Part => ({ zones, within, x0: min.x, x1: max.x, y0: min.y, z0: min.z, z1: max.z, walls: wallsOf(zones, min, max), flat: null, box: null });

/** The plane a run of `corners` lies in, if it is flat and all of it faces one way; `corner` puts the i-th in the world. */
function planeOf(corners: number, corner: (i: number, to: THREE.Vector3) => THREE.Vector3): THREE.Plane | null {
  if (corners < 3 || corners / 3 > FLAT_UP_TO) return null;
  let plane: THREE.Plane | null = null;
  for (let i = 0; i < corners; i += 3) {
    corner(i, _abc.a);
    corner(i + 1, _abc.b);
    corner(i + 2, _abc.c);
    if (_abc.getArea() < 1e-9) continue;
    _abc.getNormal(_face);
    plane ??= new THREE.Plane().setFromNormalAndCoplanarPoint(_face, _abc.a);
    if (_face.dot(plane.normal) < 0.9999 || Math.max(Math.abs(plane.distanceToPoint(_abc.a)), Math.abs(plane.distanceToPoint(_abc.b)), Math.abs(plane.distanceToPoint(_abc.c))) > 0.002) return null;
  }
  return plane;
}
function flatOf(mesh: THREE.Mesh): THREE.Plane | null {
  if ([mesh.material].flat().some((m) => m.side !== THREE.FrontSide) || mesh.matrixWorld.determinant() < 0) return null;
  const position = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.getIndex();
  return planeOf(triangles(mesh.geometry) * 3, (i, to) => to.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld));
}

/** The ball three.js knows a thing by, in the thing's own space. An instanced mesh's own holds every copy; its geometry's holds only the one shape. */
function ballOf(thing: THREE.Mesh): THREE.Sphere {
  const whole = (thing as THREE.InstancedMesh).isInstancedMesh ? (thing as THREE.InstancedMesh) : thing.geometry;
  if (!whole.boundingSphere) whole.computeBoundingSphere();
  return whole.boundingSphere!.clone();
}

/** Moves a part to where the thing it stands for has gone. */
function follow(part: Part, carried: THREE.Sphere, to: THREE.Matrix4): void {
  const { center, radius } = _ball.copy(carried).applyMatrix4(to);
  const reach = radius + LAG;
  part.x0 = center.x - reach;
  part.x1 = center.x + reach;
  part.y0 = center.y - reach;
  part.z0 = center.z - reach;
  part.z1 = center.z + reach;
}

/**
 * Where a thing that stands still is, plan square by plan square: a box round the triangles in each. Most
 * of the Watch Room's things are as wide as the room and nowhere near filling it.
 */
function squaresOf(mesh: THREE.Mesh): THREE.Box3[] {
  const squares = new Map<number, THREE.Box3>();
  const geo = mesh.geometry;
  const position = geo.getAttribute('position');
  const index = geo.getIndex();
  const end = triangles(geo) * 3;
  for (let i = 0; i < end; i += 3) {
    _box.makeEmpty();
    for (let k = 0; k < 3; k++) _box.expandByPoint(_corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
    const key = cellOf(_box);
    const square = squares.get(key);
    if (square) square.union(_box);
    else squares.set(key, _box.clone());
  }
  return [...squares.values()];
}

/** The walls a box reaches of the one zone it belongs to; ALWAYS for what runs on into another; none for a door between two. */
function wallsOf(zones: ZoneId[], min: THREE.Vector3, max: THREE.Vector3): number {
  if (zones.length !== 1) return 0;
  const zone = ZONES[zones[0]];
  for (const id of ZONE_IDS) {
    const other = ZONES[id];
    if (other !== zone && max.x > other.x0 + RUNS_ON && min.x < other.x1 - RUNS_ON && max.z > other.z0 + RUNS_ON && min.z < other.z1 - RUNS_ON) return ALWAYS;
  }
  return (min.x <= zone.x0 + WALL_CLEAR ? 1 : 0) | (max.x >= zone.x1 - WALL_CLEAR ? 2 : 0) | (min.z <= zone.z0 + WALL_CLEAR ? 4 : 0) | (max.z >= zone.z1 - WALL_CLEAR ? 8 : 0);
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

function inView(part: Part, edges: Map<ZoneId, Edges>, seen: Seen, eye: { readonly x: number; readonly y: number; readonly z: number }, view: THREE.Frustum): boolean {
  const { x, y, z } = eye;
  if (part.within < Infinity && Math.hypot(Math.max(part.x0 - x, 0, x - part.x1), Math.max(part.z0 - z, 0, z - part.z1)) > part.within) return false;
  if (part.box && !view.intersectsBox(part.box)) return false;
  if (part.flat && part.flat.normal.x * x + part.flat.normal.y * y + part.flat.normal.z * z + part.flat.constant < -VIEW_MARGIN) return false;
  for (const zone of part.zones) {
    const window = edges.get(zone);
    if (window === undefined) continue;
    if (window === null || (part.walls & (ALWAYS | seen.entries.get(zone)!)) !== 0) return true;
    if (inWindow(part, window, x, z) && underHead(part, seen.tops.get(zone)!, x, y, z)) return true;
  }
  return false;
}

/**
 * Whether any of a part is low enough to show under the head of the opening its zone is seen through:
 * `top` is the rise per metre, in plan, of the line from the eye that clears it. The part's lowest point
 * is tried where that line is highest over it: at its far side, or its near side for a line that falls.
 */
function underHead(part: Part, top: number, x: number, y: number, z: number): boolean {
  const rise = part.y0 - y;
  if (top > 0 && rise <= 0) return true;
  if (top === Infinity) return true;
  const reach = top > 0 ? Math.hypot(Math.max(x - part.x0, part.x1 - x), Math.max(z - part.z0, part.z1 - z)) : Math.hypot(Math.max(part.x0 - x, 0, x - part.x1), Math.max(part.z0 - z, 0, z - part.z1));
  return rise <= top * reach;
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
