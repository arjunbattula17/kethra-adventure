import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { kitPiece } from './kit';
import { groundKitPiece } from './walls';
import { shipMaterials, metricBox, block } from './roomKit';
import type { ShipMats } from './roomKit';
import { buildChevronTexture, buildStencilTextTexture, buildGrungeRoughTexture } from './wallsTextures';
import { buildPaintedDeckTexture, buildDeckNormalTexture, buildDeckRoughnessTexture, buildTreadPlateTexture, buildTreadNormalTexture, buildTreadRoughnessTexture } from './floorTextures';
import { batchStaticGeometry } from './batchStaticGeometry';
import { copyBuffers } from './materialMerge';
import { PAINT_CONTEXT } from '../../core/paintCanvas';
import type { StringKey } from '../../content/strings';
import type { Zone, ZoneId } from './shipLayout';
import { buildFinishes, buildSheets } from './fittings';
import type { Finishes, Sheets } from './fittings';

/**
 * What every zone of the ship beyond the Watch Room is built with (DECISIONS D-50): the kit's four
 * materials and the handful made to sit beside them, shared by every zone so that no room compiles
 * a shader another has not; the three sets the batching and the power stages read; and the small
 * parts more than one room uses (a kit piece set on the deck, a stencilled sign, a screen, a chair,
 * a run of glass).
 *
 * A zone is one group, batched on its own (finishZone), so it can be left undrawn when it is out
 * of sight (zoneSight.ts). Nothing in a zone is a light: three.js compiles the number of lights
 * into every shader, so the ship has a fixed pool of them that moves between the fixtures the zones
 * name here (lightPool.ts).
 */

/** A lamp a pool light can stand in: where it is, its colour, and how strong and far it reaches. */
export interface Fixture {
  zone: ZoneId;
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
  /**
   * Counts as this many metres nearer than it is when the pool picks which fixtures to light: for the
   * one light a room is about (an engine's core, the capsules in the Med Bay), so that it is not
   * dropped for a ceiling lamp the player happens to stand under.
   */
  keep?: number;
  /** Lit by itself, whatever the ship's power (an engine's core): the room sets its strength, and the pool leaves it alone. */
  own?: true;
  /** A cutscene's lamp (wake/cine/shipStage.ts): a light is on it from the frame it is asked for, with no fade in. */
  cue?: true;
}

export interface ShipKit {
  m: ShipMats;
  /** Plain finishes and shared sheets for the engine rooms and the rooms behind the doors (fittings.ts). */
  f: Finishes;
  s: Sheets;
  /** Dark coated steel: door leaves' insets, housings, chair shells. */
  dark: THREE.MeshStandardMaterial;
  /** A door leaf. */
  leaf: THREE.MeshStandardMaterial;
  /** Window glass. */
  glass: THREE.MeshStandardMaterial;
  /** Amber hazard chevrons, on a transparent ground. */
  hazard: THREE.MeshStandardMaterial;
  /** The painted deck, and the bare tread plate of its walkways. Texture coordinates in metres over 4. */
  deck: THREE.MeshStandardMaterial;
  tread: THREE.MeshStandardMaterial;
  /** The deck's light strips: cool at full power, amber in the emergency stage (power.ts). */
  led: THREE.MeshStandardMaterial;
  /** Amber deck paint: lane edges, keep-clear marks. */
  paint: THREE.MeshStandardMaterial;
  /** A ceiling lamp's lens. */
  lens: THREE.MeshStandardMaterial;
  /** The zones' own polished fastener steel, put in place of m.bolt when a zone is batched. */
  bolt: THREE.MeshStandardMaterial;
  noMerge: Set<THREE.Object3D>;
  animated: Set<THREE.Material>;
  ownLight: Set<object>;
  /** Waited on between the pieces of a zone, so a frame gets through (ctx.ts, pause). */
  pause: () => Promise<void>;
  fixtures: Fixture[];
  /** What follows the ship's lamps up and down with its power by itself: called with 0 to 1 of full (power.ts, follow). */
  withLamps: ((level: number) => void)[];
}

/** Where the player settles to use something: a seat, or leaning over a table or up to a screen. */
export interface Settle {
  x: number;
  z: number;
  /** The eye's height, and the way it faces (PlayerController's yaw and pitch) once settled. */
  eye: number;
  yaw: number;
  pitch: number;
  /** How far to each side the head turns, in radians. */
  reach: number;
  /** Where they stand on getting up. */
  stand: { x: number; z: number };
}

/**
 * Something in one of the ship's optional rooms that E does something with, once there is power
 * (ship/rooms/RoomActions.ts): ORION says a line, the player sits, the thing itself reacts, or all three.
 */
export interface Use {
  id: string;
  /** What the crosshair finds. */
  target: THREE.Object3D;
  prompt: StringKey;
  range?: number;
  /** ORION's line for each press: the first, the second, and so on; the last is said from then on. */
  lines?: StringKey[];
  /** Said by the third press of any use in the same group, however they were shared out. */
  third?: { group: string; line: StringKey };
  settle?: Settle;
  /** What it does, as it is pressed; for something to sit at, once the player is settled. */
  press?: () => void;
}

/** One zone while it is being built, and what the scene keeps of it afterwards. */
export interface ZoneBuild {
  zone: Zone;
  kit: ShipKit;
  group: THREE.Group;
  /** What a player cannot walk through. */
  colliders: THREE.Box3[];
  /** The deck, for the player's ground ray. */
  floors: THREE.Object3D[];
  /** Per-frame work, run only while the zone is drawn. */
  ticks: ((dt: number, elapsed: number) => void)[];
  /** Ladder shafts a player can climb, and which way they face to go up (PlayerController.ladders). */
  ladders: { shaft: THREE.Box3; yaw: number }[];
  /**
   * Draws the zone's small parts only from near by: every piece of it under `size` metres across goes
   * into a group of its own (`detail`), drawn while the eye is within `within` metres of the zone. For
   * a room seen down the length of the ship, where such a part is a pixel or two (the engine rooms).
   */
  lod?: { size: number; within: number };
  detail?: THREE.Group;
  /** Where each piece of furniture stands, as it was set down (furniture.ts): tools/room-density.mjs counts them. */
  props: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }[];
  /** What E does something with here. */
  uses: Use[];
  /** The shell's own pieces, once it is raised (zoneShell.ts): what is added after them is what furnishes the zone. */
  shell?: Set<THREE.Object3D>;
}

/**
 * How many separate things furnish a zone, for tools/room-density.mjs: everything added to it since its
 * shell, pieces that touch counted as one thing. Paint, lettering and light on a surface are not
 * things, nor is anything under LEAST across (a mug, a bolt, a bubble). A run longer than LONG (a
 * counter, a duct, a tray) is one thing, and what is only a fixing on it (a post, a bracket, a strip) is
 * part of it. One shape set out many times (the mess stools) is as many things as there are of it.
 */
export function countThings(z: ZoneBuild): number {
  const LONG = 5;
  const LEAST = 0.3;
  const GAP = 0.012;
  z.group.updateMatrixWorld(true);
  const size = new THREE.Vector3();
  const dims = (b: THREE.Box3): number[] => b.getSize(size).toArray().sort((p, q) => p - q);
  const runs: THREE.Box3[] = [];
  const single: THREE.Box3[] = [];
  const many: THREE.Box3[] = [];
  const one = new THREE.Box3();
  const m = new THREE.Matrix4();
  const add = (box: THREE.Box3, to: THREE.Box3[]) => {
    if (box.isEmpty()) return;
    const [thin, , long] = dims(box);
    if (thin < 0.02) return;
    (long > LONG ? runs : to).push(box.clone());
  };
  for (const child of z.group.children) {
    if (z.shell?.has(child) || child.name.endsWith('-target')) continue;
    const set = child as THREE.InstancedMesh;
    if (set.isInstancedMesh) {
      set.geometry.computeBoundingBox();
      for (let i = 0; i < set.count; i++) {
        set.getMatrixAt(i, m);
        add(one.copy(set.geometry.boundingBox!).applyMatrix4(m.premultiply(set.matrixWorld)), many);
      }
    } else add(one.setFromObject(child), single);
  }
  /** Boxes that touch, each set of them as the one box round it. */
  const joined = (boxes: THREE.Box3[]): THREE.Box3[] => {
    const grown = boxes.map((b) => b.clone().expandByScalar(GAP));
    const parent = boxes.map((_, i) => i);
    const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
    for (let i = 0; i < grown.length; i++) for (let k = i + 1; k < grown.length; k++) if (grown[i].intersectsBox(grown[k])) parent[root(i)] = root(k);
    const whole = new Map<number, THREE.Box3>();
    boxes.forEach((b, i) => {
      const had = whole.get(root(i));
      if (had) had.union(b);
      else whole.set(root(i), b.clone());
    });
    return [...whole.values()];
  };
  // Only a run that is slender either way fills its own box: a pipe with a bend in it does not.
  const slender = runs.filter((b) => dims(b)[1] < 1.3);
  const things = [...joined(single), ...joined(many)].filter((b) => {
    const [thin, , long] = dims(b);
    return long >= LEAST && !(thin < 0.08 && slender.some((run) => run.intersectsBox(b)));
  });
  return things.length + joined(runs).length;
}

export const box3 = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): THREE.Box3 =>
  new THREE.Box3(new THREE.Vector3(Math.min(x0, x1), y0, Math.min(z0, z1)), new THREE.Vector3(Math.max(x0, x1), y1, Math.max(z0, z1)));

export async function buildShipKit(sets: Pick<ShipKit, 'noMerge' | 'animated' | 'ownLight' | 'pause'>, floorLedMats: THREE.MeshStandardMaterial[]): Promise<ShipKit> {
  const m = await shipMaterials();
  const rough = buildGrungeRoughTexture();
  const dark = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.7, metalness: 0.35, roughnessMap: rough });
  const leaf = new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.55, metalness: 0.6, roughnessMap: rough });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false });
  const hazard = new THREE.MeshStandardMaterial({ map: buildChevronTexture(), roughness: 0.7, metalness: 0.1, transparent: true });
  // The Watch Room's three directional lights (its key, its bounce, the starlight through its
  // window) reach every zone, since three.js lights are not kept to a room. On anything polished
  // each one made a patch bright enough to bloom into what looked like a lamp, the starlight's
  // in the blackout too. So nothing the zones are built of is smoother than about 0.3 to 0.5: the
  // glass here, the deck's burnished patches, and the fastener steel.
  const bolt = m.bolt.clone();
  // A flat map in place of the kit's, not none, so it stays the shader the cabin's steel compiled.
  bolt.roughnessMap = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  bolt.roughnessMap.needsUpdate = true;
  bolt.roughness = 0.5;
  // The Watch Room's deck, at one repeat per 2.4 m as there: the boxes carry metres over 4 (metricBox).
  const deck = new THREE.MeshStandardMaterial({
    color: 0x8d9096,
    map: buildPaintedDeckTexture(4 / 2.4, 4 / 2.4),
    roughnessMap: buildDeckRoughnessTexture(4 / 2.4, 4 / 2.4, 0.5),
    normalMap: buildDeckNormalTexture(4 / 1.2, 4 / 1.2),
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 1,
    metalness: 0,
  });
  const tread = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: buildTreadPlateTexture(8, 8),
    normalMap: buildTreadNormalTexture(8, 8),
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: buildTreadRoughnessTexture(8, 8),
    roughness: 1,
    metalness: 0.3,
  });
  const led = new THREE.MeshStandardMaterial({ color: 0x0e2028, emissive: 0x2f8bad, emissiveIntensity: 0.9, roughness: 0.5, metalness: 0.1 });
  // ShipPower patches the strips' shader once the ship is built: it must stay this object.
  floorLedMats.push(led);
  sets.animated.add(led);
  const paint = new THREE.MeshStandardMaterial({ color: 0xb98a2c, roughness: 0.8, metalness: 0.05 });
  const lens = new THREE.MeshStandardMaterial({ color: 0x2a2620, emissive: 0xffe2b8, emissiveIntensity: 1.5, roughness: 0.4, metalness: 0 });
  const s = buildSheets();
  // Painted light carries its colours in its corners, which the power stages do not read: it is dimmed here.
  sets.animated.add(s.lightMat);
  const withLamps: ((level: number) => void)[] = [(level) => s.lightMat.color.setScalar(level)];
  return { m, f: buildFinishes(), s, dark, leaf, glass, hazard, deck, tread, led, paint, lens, bolt, fixtures: [], withLamps, ...sets };
}

export function startZone(zone: Zone, kit: ShipKit): ZoneBuild {
  const group = new THREE.Group();
  group.name = `zone-${zone.id}`;
  return { zone, kit, group, colliders: [], floors: [], ticks: [], ladders: [], props: [], uses: [] };
}

/**
 * Batches a zone on its own: its meshes merge with each other and with no other zone's, so the
 * whole zone can be left undrawn. Everything left is static unless it is in kit.noMerge.
 */
export async function finishZone(z: ZoneBuild, shadows: boolean): Promise<void> {
  if (z.lod) {
    const detail = new THREE.Group();
    detail.name = `detail-${z.zone.id}`;
    z.group.updateMatrixWorld(true);
    const small: THREE.Mesh[] = [];
    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    z.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || z.kit.noMerge.has(mesh) || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
      box.setFromObject(mesh).getSize(size);
      if (Math.max(size.x, size.y, size.z) < z.lod!.size) small.push(mesh);
    });
    for (const mesh of small) detail.attach(mesh);
    z.detail = detail;
    await batchGroup(detail, z.kit, shadows);
  }
  await batchGroup(z.group, z.kit, shadows);
}

/** Batches one group on its own (a zone, a door), and freezes the matrices of what is left. */
export async function batchGroup(group: THREE.Group, kit: ShipKit, shadows: boolean): Promise<void> {
  // By name: each kit file brings its own copy of the fastener steel.
  const zoneBolt = (mat: THREE.Material) => (mat.name === kit.m.bolt.name ? kit.bolt : mat);
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(zoneBolt) : zoneBolt(mesh.material);
  });
  await batchStaticGeometry({ scene: group, noMerge: kit.noMerge, animatedMaterials: kit.animated }, kit.pause, { shadows, surfaces: true });
  group.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh || kit.noMerge.has(o)) return;
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
}

// ------------------------------------------------------------------------------------ parts

const groundedGlass = new WeakSet<THREE.Material>();

/** A kit piece, with its feet on y and its materials grounded as the Watch Room's are. */
export async function place(parent: THREE.Object3D, name: string, x: number, y: number, z: number, yaw = 0, scale = 1): Promise<THREE.Object3D> {
  const piece = groundKitPiece(await kitPiece(name));
  piece.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      // The kit ships its glass as opaque grey.
      if (mat.name !== 'M_Glass' || groundedGlass.has(mat)) continue;
      groundedGlass.add(mat);
      const std = mat as THREE.MeshStandardMaterial;
      std.color.set(0x9fc4d8);
      std.roughness = 0.06;
      std.metalness = 0;
      std.transparent = true;
      std.opacity = 0.12;
      std.depthWrite = false;
    }
  });
  piece.position.set(x, y, z);
  piece.rotation.y = yaw;
  if (scale !== 1) piece.scale.setScalar(scale);
  parent.add(piece);
  return piece;
}

/**
 * The words stencilled so far in the ship being built: COMMONS stands over the inside of nearly every
 * door off it. Forgotten once the ship is up (forgetStencils), when its signs have been packed together
 * into shared pages and nothing needs the canvases any more.
 */
const stencilled = new Map<string, THREE.CanvasTexture>();
export const forgetStencils = (): void => stencilled.clear();

/**
 * Stencilled lettering on a wall, `w` metres wide, facing along `yaw` (0 faces +Z, PI/2 faces +X).
 * `text` is the words themselves, already looked up in content/strings.ts.
 */
export function stencil(parent: THREE.Object3D, text: string, w: number, x: number, y: number, z: number, yaw: number, opacity = 0.85): THREE.Mesh {
  let map = stencilled.get(text);
  if (!map) stencilled.set(text, (map = buildStencilTextTexture(text)));
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(w, w * (192 / 1024)),
    new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false }),
  );
  sign.position.set(x, y, z);
  sign.rotation.y = yaw;
  sign.renderOrder = 1;
  parent.add(sign);
  return sign;
}

/**
 * A name over a doorway, on a dark plate standing 0.1 m off the wall. The upper wall bays carry a
 * strap down their middle that stands 0.08 m proud, and a doorway is often under the middle of a
 * bay: stencilled flat on the wall there, the name was cut in two by the strap. `x, y, z` is the
 * point a flat stencil would take, just off the wall's face.
 */
export function nameplate(parent: THREE.Object3D, kit: ShipKit, text: string, w: number, x: number, y: number, z: number, yaw: number): THREE.Mesh {
  const ox = Math.sin(yaw);
  const oz = Math.cos(yaw);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, w * (192 / 1024) + 0.04, 0.1), kit.dark);
  plate.position.set(x + ox * 0.038, y, z + oz * 0.038);
  plate.rotation.y = yaw;
  parent.add(plate);
  return stencil(parent, text, w, x + ox * 0.1, y, z + oz * 0.1, yaw);
}

/** A hazard-chevron band lying on the deck, `len` long and `w` wide, turned by `yaw`. */
export function deckStripe(z: ZoneBuild, x: number, zz: number, len: number, w: number, yaw = 0, y = 0.014): void {
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(len, w), z.kit.hazard);
  stripe.rotation.set(-Math.PI / 2, 0, yaw);
  stripe.position.set(x, y, zz);
  stripe.renderOrder = 1;
  z.group.add(stripe);
}

export interface Screen {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  repaint(): void;
}

/**
 * A screen: a canvas that glows by its own picture, redrawn by `paint`. It keeps its own material
 * and stays out of the batches, so it can be repainted and dimmed; `live` screens keep their own
 * light whatever the ship's power stage, and the rest follow the stage as the Watch Room's do.
 */
export function screen(z: ZoneBuild, parent: THREE.Object3D, w: number, h: number, paint: (g: CanvasRenderingContext2D, cw: number, ch: number) => void, opts: { live?: boolean; px?: number } = {}): Screen {
  const canvas = document.createElement('canvas');
  canvas.width = opts.px ?? 512;
  canvas.height = Math.round((canvas.width * h) / w);
  const g = canvas.getContext('2d', PAINT_CONTEXT)!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.4, metalness: 0 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  parent.add(mesh);
  z.kit.noMerge.add(mesh);
  z.kit.animated.add(material);
  if (opts.live) z.kit.ownLight.add(material);
  const repaint = () => {
    paint(g, canvas.width, canvas.height);
    texture.needsUpdate = true;
  };
  repaint();
  return { mesh, material, repaint };
}

/**
 * Fuses a moving assembly's parts into one mesh per material, in the assembly's own space, so a
 * door leaf is a handful of draw calls instead of one per plate, rail and grip.
 */
export function fuse(group: THREE.Object3D): void {
  group.updateMatrixWorld(true);
  const toLocal = group.matrixWorld.clone().invert();
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const parts: THREE.Mesh[] = [];
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || mesh.userData.keepApart) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : copyBuffers(mesh.geometry);
    g.applyMatrix4(toLocal.clone().multiply(mesh.matrixWorld));
    const list = byMaterial.get(mesh.material) ?? [];
    list.push(g);
    byMaterial.set(mesh.material, list);
    parts.push(mesh);
  });
  for (const mesh of parts) mesh.removeFromParent();
  for (const [material, list] of byMaterial) {
    let common = Object.keys(list[0].attributes);
    for (const g of list) common = common.filter((name) => name in g.attributes);
    for (const g of list) for (const name of Object.keys(g.attributes)) if (!common.includes(name)) g.deleteAttribute(name);
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

/** A chair facing its own +Z: seat, back, headrest and arms, on a pedestal. */
export function chair(kit: ShipKit): THREE.Group {
  const g = new THREE.Group();
  block(g, new THREE.CylinderGeometry(0.09, 0.14, 0.42, 12), kit.m.rail, 0, 0.21, 0);
  block(g, metricBox(0.56, 0.1, 0.54, [1, 1]), kit.dark, 0, 0.47, 0.02);
  block(g, metricBox(0.52, 0.78, 0.1, [1, 1]), kit.dark, 0, 0.9, -0.26).rotation.x = -0.12;
  block(g, metricBox(0.3, 0.2, 0.09, [1, 1]), kit.dark, 0, 1.38, -0.31);
  for (const side of [-1, 1]) {
    block(g, metricBox(0.07, 0.05, 0.42, [1, 1]), kit.m.rail, side * 0.32, 0.68, 0.02);
    block(g, metricBox(0.05, 0.2, 0.05, [1, 1]), kit.m.rail, side * 0.32, 0.58, -0.14);
  }
  return g;
}

/** An invisible box for the crosshair to find, out of the batches. */
export function aimTarget(z: ZoneBuild, name: string, w: number, h: number, d: number, x: number, y: number, zz: number): THREE.Mesh {
  const target = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  target.name = name;
  target.position.set(x, y, zz);
  z.group.add(target);
  z.kit.noMerge.add(target);
  return target;
}

/**
 * Something aft for the player to look over (ship/wake/beats.ts, AFT_CHECKS): what the crosshair
 * finds, and where it stands on the map. Each is a fixture its room already had; nothing is drawn
 * for it.
 */
export interface AftCheck {
  targets: THREE.Object3D[];
  x: number;
  z: number;
}

/**
 * A straight run of glass wall between two points in plan: a sill below, a pane, a header above up
 * to `ceiling`.
 */
export function glazed(z: ZoneBuild, ax: number, az: number, bx: number, bz: number, sill: number, top: number, ceiling: number, tilt = 0): void {
  const { m, glass } = z.kit;
  const len = Math.hypot(bx - ax, bz - az);
  const run = new THREE.Group();
  run.position.set((ax + bx) / 2, 0, (az + bz) / 2);
  run.rotation.y = -Math.atan2(bz - az, bx - ax);
  z.group.add(run);
  block(run, metricBox(len, sill, 0.22, [2, 2]), m.panel, 0, sill / 2, 0);
  block(run, metricBox(len, 0.06, 0.3, [1, 1]), m.rail, 0, sill + 0.03, 0);
  block(run, metricBox(len, ceiling - top, 0.22, [2, 2]), m.recess, 0, (ceiling + top) / 2, 0);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.08, top - sill - 0.06), glass);
  pane.position.set(0, (top + sill) / 2 + 0.03, 0);
  pane.rotation.x = tilt;
  pane.renderOrder = 3;
  run.add(pane);
  for (const x of [-len / 2 + 0.04, len / 2 - 0.04]) block(run, metricBox(0.08, top - sill, 0.12, [1, 1]), m.rail, x, (top + sill) / 2, 0);
}

/** A wall-hung fire extinguisher: `nx`, `nz` is the way out of the wall. */
export function extinguisher(z: ZoneBuild, x: number, zz: number, nx: number, nz: number): void {
  const red = extinguisherRed;
  block(z.group, new THREE.CylinderGeometry(0.07, 0.07, 0.42, 12), red, x + nx * 0.11, 0.62, zz + nz * 0.11);
  block(z.group, new THREE.CylinderGeometry(0.03, 0.05, 0.1, 10), z.kit.dark, x + nx * 0.11, 0.88, zz + nz * 0.11);
  block(z.group, metricBox(nx ? 0.05 : 0.2, 0.3, nx ? 0.2 : 0.05, [1, 1]), z.kit.m.rail, x + nx * 0.025, 0.66, zz + nz * 0.025);
}
const extinguisherRed = new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.45, metalness: 0.3 });

/** A pipe between two points. */
export function pipe(parent: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, radius = 0.03, sides = 8): THREE.Mesh {
  const d = b.clone().sub(a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, d.length(), sides), mat);
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, d.normalize());
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
const UP = new THREE.Vector3(0, 1, 0);

export { block, metricBox };
