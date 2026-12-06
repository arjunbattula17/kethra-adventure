import * as THREE from 'three';
import { AFT_WALL, BAY, DOOR, DOORS, ROOMS, SEATS } from './layout';
import type { RoomId } from './layout';
import { kitPiece } from './kit';
import { groundKitPiece } from './walls';
import { shipMaterials, metricBox, block, lamp } from './roomKit';
import type { Lamp, ShipMats } from './roomKit';
import { buildChevronTexture, buildStencilTextTexture, buildGrungeRoughTexture } from './wallsTextures';
import { batchStaticGeometry } from './batchStaticGeometry';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAINT_CONTEXT } from '../../core/paintCanvas';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import type { TurretMount } from '../clearance/ClearanceGame';

/**
 * The two rooms behind the cabin's aft wall (DECISIONS D-44): the gunner room behind door A, with a
 * seat in a glass bay and a debris laser outside it, and the pilot room behind door B, with a chair
 * at a wide low console under a canopy. Neither existed anywhere in the old game.
 *
 * Both are built on the cabin's kit and in its materials: the kit's flat wall bays (the thin
 * version of the cabin's own) with its 1 m panels above them to make 4 m, and boxes in the kit's
 * four materials for whatever does not fall on its 4 m grid (roomKit.ts). Every size comes from
 * layout.ts, which is also what the colliders here and the minimap are drawn from.
 *
 * Each room is one group, batched on its own, so it can be left undrawn while its door is shut.
 * Its one point light is not in that group: three.js compiles the number of lights into every
 * shader, so a light that appeared with the room would recompile the whole ship as the door
 * opened. The light is always there, and dark until the door moves.
 */
export interface SideRoom {
  id: RoomId;
  group: THREE.Group;
  /** Walls, the seat and the fittings a player cannot walk through. */
  colliders: THREE.Box3[];
  /** The deck, for the player's ground ray. */
  floor: THREE.Mesh;
  seat: { target: THREE.Object3D; anchor: THREE.Vector3 };
  light: THREE.PointLight;
  /** The light's full strength; the scene scales it by how far the door has opened. */
  lightBase: number;
  update(dt: number, elapsed: number): void;
}

export interface GunnerRoom extends SideRoom {
  mount: TurretMount;
  /** The red DEBRIS PROXIMITY screen beside the seat, pulsing while the rocks wait to be cleared. */
  setWarning(on: boolean): void;
}

export interface PilotRoom extends SideRoom {
  /** The console's screens: 0 reads HELM LOCKED, and they come alive one by one as k goes to 1. */
  setHelm(k: number): void;
  /** The middle of the canopy glass, which the last shot pushes out through. */
  canopy: THREE.Vector3;
}

const H = 4;
/** How far the pilasters and the kit bays stand off the room's own wall line. */
const SKIN = 0.1;

interface Shell {
  group: THREE.Group;
  colliders: THREE.Box3[];
  floor: THREE.Mesh;
  m: ShipMats;
  dark: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  noMerge: Set<THREE.Object3D>;
  animated: Set<THREE.Material>;
  cx: number;
}

const box3 = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => new THREE.Box3(new THREE.Vector3(Math.min(x0, x1), y0, Math.min(z0, z1)), new THREE.Vector3(Math.max(x0, x1), y1, Math.max(z0, z1)));

function stencil(parent: THREE.Object3D, key: StringKey, w: number, x: number, y: number, z: number, yaw: number): void {
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(w, w * (192 / 1024)),
    new THREE.MeshBasicMaterial({ map: buildStencilTextTexture(t(key)), transparent: true, opacity: 0.85, depthWrite: false }),
  );
  sign.position.set(x, y, z);
  sign.rotation.y = yaw;
  sign.renderOrder = 1;
  parent.add(sign);
}

/** The kit pieces both rooms are dressed with (fetched with the walls', from the title screen). */
export const ROOM_KIT_PIECES = [
  'WallAstra_Straight_Flat', 'ShortWall_Simple1_Straight', 'ShortWall_Triangles_Straight', 'Prop_Vent_Big', 'Prop_Fan_Small',
  'Prop_Fan_Small_Propeller', 'Prop_Light_Wide', 'Prop_Cable_1', 'Prop_Computer', 'Prop_Rail_3', 'Prop_Crate4', 'Prop_Chest',
];

async function place(parent: THREE.Object3D, name: string, x: number, y: number, z: number, yaw = 0, scale = 1): Promise<THREE.Object3D> {
  const piece = groundKitPiece(await kitPiece(name));
  piece.position.set(x, y, z);
  piece.rotation.y = yaw;
  if (scale !== 1) piece.scale.setScalar(scale);
  parent.add(piece);
  return piece;
}

/**
 * The room itself: deck, ceiling, the two side walls, the cabin-side wall round the doorway, the
 * ceiling's lights, vent and beams, and a fan. The far wall (the glass) is each room's own.
 */
async function buildShell(id: RoomId, noMerge: Set<THREE.Object3D>, animated: Set<THREE.Material>): Promise<Shell> {
  const m = await shipMaterials();
  const r = ROOMS[id];
  const cx = (r.x0 + r.x1) / 2;
  const depth = r.z1 - r.z0;
  const cz = (r.z0 + r.z1) / 2;
  const group = new THREE.Group();
  group.name = `${id}-room`;
  const colliders: THREE.Box3[] = [];
  const dark = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.7, metalness: 0.35, roughnessMap: buildGrungeRoughTexture() });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false });

  // Deck: one slab out to the glass, its top at the cabin's deck level, with a raised walkway of
  // lighter plate from the door to the seat.
  const zFar = r.z1 + BAY.depth + 0.2;
  const floor = block(group, metricBox(r.x1 - r.x0 + 0.4, 0.2, zFar - r.z0, [2, 2]), m.recess, cx, -0.1, (r.z0 + zFar) / 2);
  floor.castShadow = false;
  noMerge.add(floor);
  block(group, metricBox(1.5, 0.012, depth - 0.3, [1.5, 1.5]), m.panel, cx, 0.006, cz).castShadow = false;
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(depth - 0.3, 0.09), new THREE.MeshStandardMaterial({ map: buildChevronTexture(), roughness: 0.7, metalness: 0.1, transparent: true }));
    edge.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    edge.position.set(cx + side * 0.8, 0.014, cz);
    edge.renderOrder = 1;
    group.add(edge);
  }

  // Ceiling, and three beams across it.
  block(group, metricBox(r.x1 - r.x0 + 0.4, 0.15, zFar - r.z0, [2, 2]), m.recess, cx, H + 0.075, (r.z0 + zFar) / 2);
  for (const z of [r.z0 + 1.0, cz, r.z1 - 1.0]) block(group, metricBox(r.x1 - r.x0, 0.16, 0.14, [1, 1]), m.rail, cx, H - 0.08, z);

  // The side walls. Each is a pilaster, one 4 m kit bay with a 1 m panel above it, and a pilaster.
  const bay = 4;
  const pier = (depth - bay) / 2;
  for (const [wallX, into] of [[r.x0, 1], [r.x1, -1]] as const) {
    // The kit's flat bay is authored as a -X wall with its face at local x = -2.
    const yaw = into > 0 ? 0 : Math.PI;
    await place(group, 'WallAstra_Straight_Flat', wallX + into * 2, 0, cz, yaw);
    const upper = await place(group, id === 'gunner' ? 'ShortWall_Triangles_Straight' : 'ShortWall_Simple1_Straight', wallX + into * 2, 3, cz, yaw);
    upper.position.x += into * 0.005;
    for (const z of [r.z0 + pier / 2, r.z1 - pier / 2]) {
      block(group, metricBox(SKIN, H, pier, [2, 2]), m.recess, wallX + into * (SKIN / 2), H / 2, z);
      block(group, metricBox(0.05, H, 0.07, [1, 1]), m.rail, wallX + into * (SKIN + 0.025), H / 2, z + (z < cz ? pier / 2 - 0.035 : -pier / 2 + 0.035));
    }
    // Behind the kit bay and above it, so nothing shows through at the seams.
    block(group, metricBox(0.08, H, depth, [2, 2]), m.recess, wallX - into * 0.14, H / 2, cz);
    colliders.push(box3(wallX - into * 0.4, 0, r.z0, wallX + into * SKIN, H, zFar));
    // A conduit along the top of the bay, and a handhold at chest height by the door end.
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, depth - 0.1, 8), m.rail);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(wallX + into * 0.16, 3.72, cz);
    group.add(pipe);
    const hold = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), m.bolt);
    hold.position.set(wallX + into * 0.17, 1.25, r.z0 + pier * 0.5);
    group.add(hold);
    for (const hy of [1.02, 1.48]) block(group, metricBox(0.07, 0.03, 0.03, [1, 1]), m.rail, wallX + into * 0.135, hy, r.z0 + pier * 0.5);
  }

  // The cabin-side wall: clad either side of the doorway and over it.
  const door = id === 'gunner' ? DOORS.A : DOORS.B;
  const jamb = DOOR.half + DOOR.jamb;
  for (const [x0, x1] of [[r.x0, door.x - jamb], [door.x + jamb, r.x1]]) {
    block(group, metricBox(x1 - x0, H, 0.06, [4, 3]), m.panel, (x0 + x1) / 2, H / 2, AFT_WALL.back + 0.03);
    colliders.push(box3(x0, 0, AFT_WALL.back - 0.3, x1, H, AFT_WALL.back + 0.06));
  }
  const over = H - (DOOR.height + DOOR.header);
  block(group, metricBox(jamb * 2, over, 0.06, [4, 3]), m.panel, door.x, H - over / 2, AFT_WALL.back + 0.03);

  // Ceiling fittings: two of the kit's light bars (their lens glows on its own material), a vent.
  for (const z of [cz - 1.5, cz + 0.9]) await place(group, 'Prop_Light_Wide', cx + 0.66, H - 0.03, z, 0);
  const vent = await place(group, 'Prop_Vent_Big', cx - 1.7, H - 0.002, cz - 0.4, Math.PI / 2);
  vent.rotation.x = Math.PI;

  // A fan on the cabin-side wall, turning; its rotor is the one thing in the shell that moves.
  const fanAt = new THREE.Vector3(door.x + (id === 'gunner' ? 1.75 : -1.75), 3.05, AFT_WALL.back + 0.07);
  const housing = await place(group, 'Prop_Fan_Small', fanAt.x, fanAt.y, fanAt.z, 0, 0.55);
  housing.rotation.x = Math.PI / 2;
  const rotor = await place(group, 'Prop_Fan_Small_Propeller', fanAt.x, fanAt.y, fanAt.z + 0.03, 0, 0.55);
  rotor.rotation.x = Math.PI / 2;
  rotor.name = 'fan-rotor';
  rotor.traverse((o) => noMerge.add(o));

  return { group, colliders, floor, m, dark, glass, noMerge, animated, cx };
}

/** A straight run of the glass wall between two points in plan: sill below, pane, header above. */
function glazed(s: Shell, ax: number, az: number, bx: number, bz: number, sill: number, tilt = 0): void {
  const len = Math.hypot(bx - ax, bz - az);
  const run = new THREE.Group();
  run.position.set((ax + bx) / 2, 0, (az + bz) / 2);
  // The run's local x lies along it; its local +z faces out of the room.
  run.rotation.y = -Math.atan2(bz - az, bx - ax);
  s.group.add(run);
  block(run, metricBox(len, sill, 0.22, [2, 2]), s.m.panel, 0, sill / 2, 0);
  block(run, metricBox(len, 0.06, 0.3, [1, 1]), s.m.rail, 0, sill + 0.03, 0);
  block(run, metricBox(len, H - BAY.top, 0.22, [2, 2]), s.m.recess, 0, (H + BAY.top) / 2, 0);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.08, BAY.top - sill - 0.06), s.glass);
  pane.position.set(0, (BAY.top + sill) / 2 + 0.03, 0);
  pane.rotation.x = tilt;
  pane.renderOrder = 3;
  run.add(pane);
  for (const x of [-len / 2 + 0.04, len / 2 - 0.04]) block(run, metricBox(0.08, BAY.top - sill, 0.12, [1, 1]), s.m.rail, x, (BAY.top + sill) / 2, 0);
}

/** A screen: a canvas that glows by its own picture, redrawn by `paint`. */
function screen(parent: THREE.Object3D, w: number, h: number, paint: (g: CanvasRenderingContext2D, cw: number, ch: number) => void): { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial; repaint(): void } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.round((512 * h) / w);
  const g = canvas.getContext('2d', PAINT_CONTEXT)!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.4, metalness: 0 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  parent.add(mesh);
  const repaint = () => {
    paint(g, canvas.width, canvas.height);
    texture.needsUpdate = true;
  };
  repaint();
  return { mesh, material, repaint };
}

/**
 * Fuses a moving assembly's parts into one mesh per material, in the assembly's own space, so the
 * turret is a handful of draw calls instead of one per plate, rail and grip. `keep` is a child
 * assembly that moves on its own pivot and is left as it is.
 */
function fuse(group: THREE.Group, keep?: THREE.Object3D): void {
  group.updateMatrixWorld(true);
  const toLocal = group.matrixWorld.clone().invert();
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const parts: THREE.Mesh[] = [];
  const under = (o: THREE.Object3D): boolean => !!keep && (o === keep || (o.parent !== null && under(o.parent)));
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || under(mesh)) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.applyMatrix4(toLocal.clone().multiply(mesh.matrixWorld));
    const list = byMaterial.get(mesh.material) ?? [];
    list.push(g);
    byMaterial.set(mesh.material, list);
    parts.push(mesh);
  });
  for (const mesh of parts) mesh.removeFromParent();
  for (const [material, list] of byMaterial) {
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

/** A chair facing +Z: seat, back, headrest and arms, on a pedestal. Returns the group. */
function chair(s: Shell): THREE.Group {
  const g = new THREE.Group();
  block(g, new THREE.CylinderGeometry(0.09, 0.14, 0.42, 12), s.m.rail, 0, 0.21, 0);
  block(g, metricBox(0.56, 0.1, 0.54, [1, 1]), s.dark, 0, 0.47, 0.02);
  block(g, metricBox(0.52, 0.78, 0.1, [1, 1]), s.dark, 0, 0.9, -0.26).rotation.x = -0.12;
  block(g, metricBox(0.3, 0.2, 0.09, [1, 1]), s.dark, 0, 1.38, -0.31);
  for (const side of [-1, 1]) {
    block(g, metricBox(0.07, 0.05, 0.42, [1, 1]), s.m.rail, side * 0.32, 0.68, 0.02);
    block(g, metricBox(0.05, 0.2, 0.05, [1, 1]), s.m.rail, side * 0.32, 0.58, -0.14);
  }
  return g;
}

/** An invisible box round a seat for the crosshair to find. */
function seatTarget(s: Shell, x: number, z: number): THREE.Mesh {
  const target = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.6, 1.1), new THREE.MeshBasicMaterial({ visible: false }));
  target.position.set(x, 0.8, z);
  s.group.add(target);
  s.noMerge.add(target);
  return target;
}

function extinguisher(s: Shell, x: number, z: number, into: 1 | -1): void {
  const red = new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.45, metalness: 0.3 });
  block(s.group, new THREE.CylinderGeometry(0.07, 0.07, 0.42, 12), red, x + into * 0.11, 0.62, z);
  block(s.group, new THREE.CylinderGeometry(0.03, 0.05, 0.1, 10), s.dark, x + into * 0.11, 0.88, z);
  block(s.group, metricBox(0.05, 0.3, 0.2, [1, 1]), s.m.rail, x + into * 0.025, 0.66, z);
}

async function finish(s: Shell, shadows: boolean): Promise<void> {
  // Batched on its own: the room's meshes merge with each other, not with the cabin's, so the
  // whole room can be left undrawn behind a shut door.
  await batchStaticGeometry({ scene: s.group, noMerge: s.noMerge, animatedMaterials: s.animated }, undefined, { shadows, surfaces: true });
  s.group.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh || s.noMerge.has(o)) return;
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
}

// ------------------------------------------------------------------------------------ gunner

export async function buildGunnerRoom(noMerge: Set<THREE.Object3D>, animated: Set<THREE.Material>, ownLight: Set<object>, shadows: boolean): Promise<GunnerRoom> {
  const s = await buildShell('gunner', noMerge, animated);
  const { group, colliders, m, cx } = s;
  const r = ROOMS.gunner;
  const seat = SEATS.gunner;

  // The glass bay: two angled panes and a flat one between them, so the gunner sits in glass.
  const zc = r.z1 + BAY.depth;
  glazed(s, cx + BAY.halfMouth, r.z1, cx + BAY.halfCentre, zc, BAY.sill);
  glazed(s, cx + BAY.halfCentre, zc, cx - BAY.halfCentre, zc, BAY.sill);
  glazed(s, cx - BAY.halfCentre, zc, cx - BAY.halfMouth, r.z1, BAY.sill);
  // Nobody walks into the bay: the turret's ring fills its mouth.
  colliders.push(box3(r.x0, 0, seat.z + 0.55, r.x1, H, zc + 0.3), box3(cx - 0.75, 0, seat.z - 0.6, cx + 0.75, 1.4, seat.z + 0.55));

  // The turret: a ring let into the deck, and on it the base that turns with the aim, carrying the
  // seat, the two grips and their column. The barrels are outside the glass, on the same pivot.
  block(group, new THREE.CylinderGeometry(1.15, 1.15, 0.03, 40), m.rail, cx, 0.015, seat.z).castShadow = false;
  const hazard = new THREE.MeshStandardMaterial({ map: buildChevronTexture(), roughness: 0.7, metalness: 0.1, transparent: true });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.13, 40), hazard);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(cx, 0.032, seat.z);
  ring.renderOrder = 1;
  group.add(ring);

  const base = new THREE.Group();
  base.name = 'turret-base';
  base.position.set(cx, 0, seat.z);
  group.add(base);
  block(base, new THREE.CylinderGeometry(0.85, 0.9, 0.09, 32), s.dark, 0, 0.075, 0);
  const seatGroup = chair(s);
  seatGroup.position.set(0, 0.1, -0.12);
  base.add(seatGroup);
  // The grip column and yoke, in front of the seat.
  block(base, metricBox(0.1, 0.72, 0.1, [1, 1]), m.rail, 0, 0.46, 0.5).rotation.x = -0.3;
  block(base, metricBox(0.62, 0.05, 0.06, [1, 1]), m.rail, 0, 0.86, 0.6);
  for (const side of [-1, 1]) block(base, new THREE.CylinderGeometry(0.024, 0.024, 0.2, 10), s.dark, side * 0.28, 0.95, 0.6);

  // The debris laser: twin barrels on a yoke outside the glass, further out than any pane, so they
  // swing clear of the bay through the whole sweep, and low, so from the seat they sit along the
  // bottom of the view and never under the crosshair. They pitch on their own pivot.
  const gun = new THREE.Group();
  gun.position.set(0, 0.02, 3.0);
  base.add(gun);
  block(gun, metricBox(0.7, 0.3, 0.5, [1, 1]), s.dark, 0, 0, 0);
  const tip = new THREE.MeshStandardMaterial({ color: 0x2a2118, emissive: 0xd9a441, emissiveIntensity: 1.6, roughness: 0.4 });
  for (const side of [-1, 1]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.9, 12), m.rail);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(side * 0.2, 0, 1.15);
    gun.add(barrel);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.07, 12), tip);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(side * 0.2, 0, 2.1);
    gun.add(cap);
  }
  // The arm that carries the barrels out under the bay, from the turret's own axis.
  block(base, metricBox(0.3, 0.16, 2.6, [1, 1]), s.dark, 0, -0.12, 1.7);
  fuse(gun);
  fuse(base, gun);
  base.traverse((o) => noMerge.add(o));
  ownLight.add(tip);

  // The proximity screen, on a post beside the seat, facing the door: red, and pulsing while the
  // rocks are still out there.
  const post = new THREE.Group();
  post.position.set(cx + 1.55, 0, seat.z - 1.2);
  post.rotation.y = Math.PI + 0.5;
  group.add(post);
  block(post, metricBox(0.08, 1.25, 0.08, [1, 1]), m.rail, 0, 0.625, 0);
  block(post, metricBox(0.66, 0.44, 0.06, [1, 1]), s.dark, 0, 1.45, 0);
  const warn = screen(post, 0.58, 0.36, (g, w, h) => {
    g.fillStyle = '#1a0406';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ff3b30';
    g.lineWidth = 6;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#ff3b30';
    g.font = '700 54px Rajdhani, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t('clearance.proximity').toUpperCase(), w / 2, h * 0.36);
    // A sweep arc with three blips: rocks, closing.
    g.beginPath();
    g.arc(w / 2, h * 0.98, h * 0.42, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
    for (const [a, d] of [[1.3, 0.3], [1.52, 0.36], [1.7, 0.26]]) g.fillRect(w / 2 + Math.cos(Math.PI * a) * h * d - 5, h * 0.98 + Math.sin(Math.PI * a) * h * d - 5, 10, 10);
  });
  warn.mesh.position.set(0, 1.45, 0.034);
  noMerge.add(warn.mesh);
  animated.add(warn.material);
  ownLight.add(warn.material);
  let warning = false;

  // Dressing: a wall computer, a chest and a crate by the door, cables on the deck, signs.
  await place(group, 'Prop_Computer', r.x0 + 0.42, 0, r.z0 + 2.9, Math.PI / 2);
  await place(group, 'Prop_Chest', r.x1 - 0.5, 0, r.z0 + 3.2, -Math.PI / 2);
  await place(group, 'Prop_Crate4', r.x0 + 0.72, 0.56, r.z0 + 0.72, 0.3, 0.9);
  await place(group, 'Prop_Cable_1', cx - 1.6, 0.004, seat.z - 1.9, 0.6, 0.8);
  await place(group, 'Prop_Rail_3', cx - 1.25, 0, seat.z + 0.5, 0);
  await place(group, 'Prop_Rail_3', cx + 1.25, 0, seat.z + 0.5, 0);
  colliders.push(box3(r.x0, 0, r.z0 + 0.15, r.x0 + 1.3, 1.1, r.z0 + 1.3), box3(r.x0, 0, r.z0 + 2.5, r.x0 + 0.75, 1.6, r.z0 + 3.3), box3(r.x1 - 0.9, 0, r.z0 + 2.4, r.x1, 0.8, r.z0 + 4.0));
  extinguisher(s, r.x1 - SKIN, r.z0 + 0.45, -1);
  stencil(group, 'sign.gunner.laser', 1.5, cx, 3.62, zc - 0.13, Math.PI);
  stencil(group, 'sign.gunner.traverse', 0.8, r.x0 + SKIN + 0.012, 2.1, r.z0 + 0.43, Math.PI / 2);

  const light = new THREE.PointLight(0xbfd4ff, 0, 8.5, 2);
  light.position.set(cx, 3.5, r.z0 + 3.2);
  ownLight.add(light);

  const rotor = group.getObjectByName('fan-rotor');
  await finish(s, shadows);

  const eye = new THREE.Vector3(seat.x, seat.eyeY, seat.z);
  const mount: TurretMount = {
    space: group,
    camera: null as unknown as THREE.PerspectiveCamera,
    eye,
    // Straight ahead is +Z: a yaw of PI for a camera that looks down -Z at yaw 0.
    ahead: Math.PI,
    // Yaw is positive to the gunner's right, which facing +Z is toward -X: a negative turn about +Y.
    // The scene adds the view to this (ShipInteriorScene), since the camera is the player's.
    aim(yaw, pitch) {
      base.rotation.y = -yaw;
      gun.rotation.x = -pitch;
    },
  };

  return {
    id: 'gunner',
    group,
    colliders,
    floor: s.floor,
    seat: { target: seatTarget(s, seat.x, seat.z), anchor: new THREE.Vector3(seat.x, 1.5, seat.z) },
    light,
    lightBase: 1.5,
    mount,
    setWarning(on) {
      warning = on;
      warn.material.emissiveIntensity = on ? 1 : 0.12;
    },
    update(dt, elapsed) {
      if (rotor) rotor.rotation.z += dt * 5;
      if (warning) warn.material.emissiveIntensity = 0.75 + 0.35 * Math.sin(elapsed * 4.2);
    },
  };
}

// ------------------------------------------------------------------------------------ pilot

export async function buildPilotRoom(noMerge: Set<THREE.Object3D>, animated: Set<THREE.Material>, ownLight: Set<object>, shadows: boolean): Promise<PilotRoom> {
  const s = await buildShell('pilot', noMerge, animated);
  const { group, colliders, m, cx } = s;
  const r = ROOMS.pilot;
  const seat = SEATS.pilot;

  // The canopy: three panes across the whole far wall over a waist-high sill, leaning back.
  const zc = r.z1 + BAY.depth * 0.55;
  const sill = 1.0;
  const third = (r.x1 - r.x0) / 3;
  for (let i = 0; i < 3; i++) glazed(s, r.x1 - i * third, zc, r.x1 - (i + 1) * third, zc, sill, -0.1);
  colliders.push(box3(r.x0, 0, r.z1 - 0.1, r.x1, H, zc + 0.3));

  // The helm: a wide low desk under the glass, a raised bank of three screens along its back, and
  // key banks on its sloped top. The pilot's chair faces it.
  const desk = new THREE.Group();
  desk.position.set(cx, 0, r.z1 - 0.62);
  group.add(desk);
  block(desk, metricBox(3.6, 0.78, 0.9, [2, 2]), m.panel, 0, 0.39, 0);
  block(desk, metricBox(3.7, 0.05, 1.0, [1, 1]), m.rail, 0, 0.8, 0);
  const top = new THREE.Group();
  top.position.set(0, 0.86, -0.12);
  top.rotation.x = -0.32;
  desk.add(top);
  block(top, metricBox(3.5, 0.06, 0.62, [1, 1]), s.dark, 0, 0, 0);
  const keyGeo = new THREE.BoxGeometry(0.05, 0.018, 0.05);
  const keys = new THREE.InstancedMesh(keyGeo, m.rail, 3 * 4 * 12);
  const at = new THREE.Matrix4();
  let n = 0;
  for (const bank of [-1.15, 0, 1.15]) for (let row = 0; row < 4; row++) for (let col = 0; col < 12; col++) keys.setMatrixAt(n++, at.makeTranslation(bank - 0.36 + col * 0.066, 0.04, -0.2 + row * 0.07));
  top.add(keys);
  for (const side of [-1, 1]) {
    block(desk, metricBox(0.5, 1.05, 0.9, [2, 2]), m.recess, side * 2.1, 0.525, 0);
    block(desk, new THREE.CylinderGeometry(0.03, 0.03, 0.26, 10), m.bolt, side * 0.5, 0.98, -0.3).rotation.x = -0.4;
  }
  colliders.push(box3(cx - 2.4, 0, r.z1 - 1.12, cx + 2.4, 1.3, r.z1));

  // The three screens. Locked, they read HELM LOCKED in amber; live, each draws its own readout.
  const live = [false, false, false];
  const screens = [-1.15, 0, 1.15].map((x, i) => {
    const back = block(desk, metricBox(1.0, 0.6, 0.07, [1, 1]), s.dark, x, 1.34, 0.32);
    back.rotation.x = -0.16;
    const sc = screen(desk, 0.9, 0.5, (g, w, h) => {
      const on = live[i];
      g.fillStyle = on ? '#04141a' : '#1a1206';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = on ? '#5cd1b0' : '#d9a441';
      g.lineWidth = 4;
      g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = on ? '#5cd1b0' : '#d9a441';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 50px Rajdhani, sans-serif';
      g.fillText(t(on ? 'helm.live' : 'helm.locked').toUpperCase(), w / 2, h * 0.3);
      if (!on) {
        // A closed padlock.
        g.strokeRect(w / 2 - 34, h * 0.56, 68, 52);
        g.beginPath();
        g.arc(w / 2, h * 0.56, 22, Math.PI, 0);
        g.stroke();
        return;
      }
      // Each live screen draws something of its own: a horizon, bars, a course.
      g.lineWidth = 3;
      if (i === 0) {
        g.beginPath();
        g.arc(w / 2, h * 0.66, 60, 0, Math.PI * 2);
        g.moveTo(w / 2 - 90, h * 0.66);
        g.lineTo(w / 2 + 90, h * 0.66);
        g.stroke();
      } else if (i === 1) {
        for (let b = 0; b < 9; b++) g.fillRect(70 + b * 44, h * 0.9 - (30 + ((b * 37) % 70)), 26, 30 + ((b * 37) % 70));
      } else {
        g.beginPath();
        g.moveTo(60, h * 0.86);
        g.bezierCurveTo(w * 0.35, h * 0.4, w * 0.6, h * 0.9, w - 60, h * 0.52);
        g.stroke();
        g.fillRect(w - 68, h * 0.52 - 8, 16, 16);
      }
    });
    sc.mesh.position.set(x, 1.34, 0.28);
    sc.mesh.rotation.set(-0.16, Math.PI, 0);
    noMerge.add(sc.mesh);
    animated.add(sc.material);
    ownLight.add(sc.material);
    sc.material.emissiveIntensity = 0.7;
    return sc;
  });

  const seatGroup = chair(s);
  seatGroup.position.set(seat.x, 0, seat.z - 0.1);
  group.add(seatGroup);
  block(group, new THREE.CylinderGeometry(0.42, 0.46, 0.06, 24), s.dark, seat.x, 0.03, seat.z - 0.1).castShadow = false;
  colliders.push(box3(seat.x - 0.42, 0, seat.z - 0.55, seat.x + 0.42, 1.5, seat.z + 0.32));

  // Dressing: a wall computer, a chest and a crate, cables, signs.
  await place(group, 'Prop_Computer', r.x1 - 0.42, 0, r.z0 + 2.9, -Math.PI / 2);
  await place(group, 'Prop_Crate4', r.x0 + 0.72, 0.5, r.z0 + 3.3, -0.2, 0.9);
  await place(group, 'Prop_Chest', r.x1 - 0.95, 0, r.z0 + 0.55, 0);
  await place(group, 'Prop_Cable_1', cx + 1.5, 0.004, seat.z - 1.6, -0.5, 0.8);
  colliders.push(box3(r.x1 - 1.75, 0, r.z0 + 0.1, r.x1, 0.8, r.z0 + 1.0), box3(r.x1 - 0.75, 0, r.z0 + 2.5, r.x1, 1.6, r.z0 + 3.3), box3(r.x0, 0, r.z0 + 2.7, r.x0 + 1.3, 1.1, r.z0 + 3.9));
  extinguisher(s, r.x0 + SKIN, r.z0 + 0.45, 1);
  stencil(group, 'sign.pilot.helm', 1.5, cx, 3.62, zc - 0.13, Math.PI);
  stencil(group, 'sign.pilot.attitude', 0.8, r.x1 - SKIN - 0.012, 2.1, r.z0 + 0.43, -Math.PI / 2);

  const light = new THREE.PointLight(0xffe2b8, 0, 8.5, 2);
  light.position.set(cx, 3.5, r.z0 + 3.0);
  ownLight.add(light);

  const rotor = group.getObjectByName('fan-rotor');
  await finish(s, shadows);

  let shown = -1;
  // The helm's own lamp, on the canopy's header under its name: amber while locked, sea-green once live.
  const helmLamp: Lamp = lamp(group, new THREE.BoxGeometry(0.3, 0.05, 0.03), cx, 3.44, zc - 0.13);
  noMerge.add(helmLamp.mesh);
  ownLight.add(helmLamp.material);

  return {
    id: 'pilot',
    group,
    colliders,
    floor: s.floor,
    seat: { target: seatTarget(s, seat.x, seat.z), anchor: new THREE.Vector3(seat.x, 1.5, seat.z) },
    light,
    lightBase: 1.6,
    canopy: new THREE.Vector3(cx, (BAY.top + sill) / 2, zc),
    setHelm(k) {
      // Light travels: the screens come alive left to right, a third of the way apart.
      const lit = Math.min(3, Math.floor(k * 3 + 1e-6));
      if (lit === shown) return;
      shown = lit;
      screens.forEach((sc, i) => {
        live[i] = i < lit;
        sc.material.emissiveIntensity = live[i] ? 1.25 : 0.7;
        sc.repaint();
      });
      helmLamp.set(lit >= 3 ? 0x5cd1b0 : 0xd9a441, lit >= 3 ? 2.4 : 1.2);
    },
    update(dt) {
      if (rotor) rotor.rotation.z += dt * 5;
    },
  };
}
