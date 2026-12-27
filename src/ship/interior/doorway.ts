import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BOX, DOOR, ZONES } from './shipLayout';
import type { Portal } from './shipLayout';
import { lamp } from './roomKit';
import type { Lamp } from './roomKit';
import { SlidingDoor } from './slidingDoor';
import { block, box3, fuse, metricBox, nameplate, stencil } from './zoneKit';
import { SKIN } from './zoneShell';
import type { ShipKit, ZoneBuild } from './zoneKit';
import { buildStencilTextTexture } from './wallsTextures';
import { mergeSurfaces } from './materialMerge';
import { buildFloorStainTexture } from '../ShipTextures';
import { atOnce } from '../../core/prepare';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';

/**
 * What stands in an opening between two zones (shipLayout.ts, PORTALS): a steel frame for a plain
 * doorway; a sliding door with a status lamp on each side and a hotwire box beside it for a locked
 * one; the frame of a door that opens by itself (its leaves are autoDoor.ts's). The same steel portal,
 * leaf, lamp and box the Watch Room's aft wall had (DECISIONS D-44), built so they can stand in a
 * wall running either way.
 *
 * Everything is placed in the opening's own axes: `u` along the wall from the opening's middle, `n`
 * through the wall toward its high side.
 */
export class Through {
  readonly p: Portal;
  constructor(p: Portal) {
    this.p = p;
  }
  at(u: number, y: number, n: number): THREE.Vector3 {
    const { p } = this;
    return p.axis === 'z' ? new THREE.Vector3(p.centre + u, y, p.at + n) : new THREE.Vector3(p.at + n, y, p.centre + u);
  }
  box(us: number, ys: number, ns: number, tile: [number, number] = [1, 1]): THREE.BufferGeometry {
    return this.p.axis === 'z' ? metricBox(us, ys, ns, tile) : metricBox(ns, ys, us, tile);
  }
  /** The yaw of a flat thing facing out of the wall on the low (-1) or high (+1) side. */
  facing(side: 1 | -1): number {
    return this.p.axis === 'z' ? (side > 0 ? 0 : Math.PI) : side > 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  aabb(u0: number, u1: number, y0: number, y1: number, n0: number, n1: number): THREE.Box3 {
    const a = this.at(u0, y0, n0);
    const b = this.at(u1, y1, n1);
    return box3(a.x, y0, a.z, b.x, y1, b.z);
  }
  /** The world axis a leaf slides along. */
  get slideAxis(): 'x' | 'z' {
    return this.p.axis === 'z' ? 'x' : 'z';
  }
  /** Its two sides: the low one and the high one. */
  readonly sides: readonly (1 | -1)[] = [-1, 1];
}

const HALF_LINING = DOOR.lining / 2;
const JAMB = 0.16;

/** The steel lining of an opening: two jambs and a header through the wall, with their colliders. */
function lining(parent: THREE.Object3D, kit: ShipKit, th: Through, colliders: THREE.Box3[], depth = DOOR.lining): void {
  const { p } = th;
  const half = p.width / 2;
  for (const side of [-1, 1]) {
    const c = th.at(side * (half + JAMB / 2), p.height / 2, 0);
    block(parent, th.box(JAMB, p.height, depth), kit.m.rail, c.x, c.y, c.z);
    colliders.push(th.aabb(side * half, side * (half + JAMB), 0, p.height, -depth / 2, depth / 2));
  }
  const h = th.at(0, p.height + DOOR.header / 2, 0);
  block(parent, th.box(p.width + JAMB * 2, DOOR.header, depth), kit.m.rail, h.x, h.y, h.z);
}

/** Hazard bands across the deck on both thresholds, and a tread plate between them. */
function threshold(parent: THREE.Object3D, kit: ShipKit, th: Through): void {
  const { p } = th;
  const plate = th.at(0, 0.004, 0);
  block(parent, th.box(p.width, 0.008, DOOR.lining, [4, 4]), kit.tread, plate.x, plate.y, plate.z).castShadow = false;
  for (const side of th.sides) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(p.width, 0.12), kit.hazard);
    stripe.rotation.set(-Math.PI / 2, 0, p.axis === 'z' ? 0 : Math.PI / 2);
    stripe.position.copy(th.at(0, 0.012, side * (HALF_LINING + 0.08)));
    stripe.renderOrder = 1;
    parent.add(stripe);
  }
}

/** The name of what lies through an opening, stencilled over it on the side it is read from. */
function nameOver(parent: THREE.Object3D, kit: ShipKit, th: Through, side: 1 | -1, key: string, y: number, w = 1.5): void {
  const c = th.at(0, y, side * (SKIN + 0.012));
  nameplate(parent, kit, t(key as StringKey), w, c.x, c.y, c.z, th.facing(side));
}

/**
 * A plain framed doorway. It goes into one zone's group: whenever the frame is in view from the
 * other side, so is that zone, through it.
 */
export function buildFrame(z: ZoneBuild, p: Portal): void {
  const th = new Through(p);
  lining(z.group, z.kit, th, z.colliders);
  threshold(z.group, z.kit, th);
  // Each side reads the name of the room it leads into.
  for (const side of th.sides) {
    const beyond = side < 0 ? p.high : p.low;
    if (beyond && ZONES[beyond].kind === 'room') nameOver(z.group, z.kit, th, side, ZONES[beyond].name, Math.min(p.height + 0.5, ZONES[(side < 0 ? p.low : p.high)!].height - 0.3), 1.8);
  }
}

/**
 * One side of a door that opens by itself (autoDoor.ts): half the depth of its frame, its threshold and
 * the name of what lies through it. Each side is its own zone's, because while the door is shut the
 * zone beyond it is not drawn, and a frame standing in that one would go with it.
 */
export function buildAutoFrame(z: ZoneBuild, p: Portal, side: 1 | -1): void {
  const th = new Through(p);
  const { kit, group } = z;
  const half = p.width / 2;
  const deep = HALF_LINING;
  const mid = (side * deep) / 2;
  for (const s of [-1, 1]) {
    const c = th.at(s * (half + JAMB / 2), p.height / 2, mid);
    block(group, th.box(JAMB, p.height, deep), kit.m.rail, c.x, c.y, c.z);
    z.colliders.push(th.aabb(s * half, s * (half + JAMB), 0, p.height, 0, side * deep));
    // An amber edge up each jamb, so that the doorway is found in a dim hall.
    const edge = th.at(s * (half + 0.03), p.height / 2, side * (deep + 0.004));
    block(group, th.box(0.02, p.height - 0.3, 0.012), kit.f.amber, edge.x, edge.y, edge.z);
  }
  const h = th.at(0, p.height + DOOR.header / 2, mid);
  block(group, th.box(p.width + JAMB * 2, DOOR.header, deep), kit.m.rail, h.x, h.y, h.z);
  // The eye that sees a player coming.
  const eye = th.at(0, p.height + DOOR.header * 0.5, side * (deep + 0.02));
  block(group, th.box(0.34, 0.07, 0.05), kit.f.black, eye.x, eye.y, eye.z);
  const lens = th.at(0, p.height + DOOR.header * 0.5, side * (deep + 0.046));
  block(group, th.box(0.05, 0.03, 0.01), kit.f.ledCyan, lens.x, lens.y, lens.z);
  const plate = th.at(0, 0.004, mid);
  block(group, th.box(p.width, 0.008, deep, [4, 4]), kit.tread, plate.x, plate.y, plate.z).castShadow = false;
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(p.width, 0.12), kit.hazard);
  stripe.rotation.set(-Math.PI / 2, 0, p.axis === 'z' ? 0 : Math.PI / 2);
  stripe.position.copy(th.at(0, 0.012, side * (HALF_LINING + 0.08)));
  stripe.renderOrder = 1;
  group.add(stripe);
  const beyond = ZONES[(side < 0 ? p.high : p.low)!];
  if (beyond.kind === 'room') nameOver(group, kit, th, side, beyond.name, Math.min(p.height + 0.5, z.zone.height - 0.3), 1.8);
}

export interface ShipDoor {
  id: string;
  portal: Portal;
  door: SlidingDoor;
  /** What the crosshair aims at while the door is shut, from either side. */
  target: THREE.Object3D;
  /** The status lamp over the frame, one on each side that has a zone: dark until power returns. */
  setLamp(color: number | null, intensity?: number): void;
  /** The tape somebody put across it, or null: the story says when it is there. */
  tape: THREE.Object3D | null;
  /** Where the objective is marked, on the low side and the high side. */
  anchors: { low: THREE.Vector3; high: THREE.Vector3 };
}

/**
 * Two meshes that show the same thing on a door's two sides (its name, its tape, its lamp), drawn as
 * one: the second's geometry joins the first's and the second, with its material and picture, goes.
 */
function join(a: THREE.Mesh, b: THREE.Mesh): void {
  a.updateMatrix();
  b.updateMatrix();
  const merged = mergeGeometries([a.geometry, b.geometry.clone().applyMatrix4(a.matrix.clone().invert().multiply(b.matrix))], false);
  const [ma, mb] = [a.material, b.material] as THREE.MeshBasicMaterial[];
  if (mb !== ma) {
    if (mb.map && mb.map !== ma.map) mb.map.dispose();
    mb.dispose();
  }
  b.removeFromParent();
  a.geometry = merged;
}

function leafAndLamps(parent: THREE.Object3D, kit: ShipKit, th: Through, nameKey: string, travel: number, tape: { side: 1 | -1; text: string } | null = null): Omit<ShipDoor, 'id' | 'portal'> {
  const { p } = th;
  const leaf = new THREE.Group();
  leaf.name = `door-${p.id}`;
  leaf.position.copy(th.at(0, 0, 0));
  const w = p.width + 0.04;
  const local = (u: number, y: number, n: number) => (p.axis === 'z' ? new THREE.Vector3(u, y, n) : new THREE.Vector3(n, y, u));
  const part = (us: number, ys: number, ns: number, mat: THREE.Material, u: number, y: number, n: number) => {
    const c = local(u, y, n);
    return block(leaf, th.box(us, ys, ns), mat, c.x, c.y, c.z);
  };
  part(w, p.height, DOOR.leaf, kit.leaf, 0, p.height / 2, 0);
  // The leaf's own steel in a lighter, smoother finish for its rail: it differs from the leaf and
  // its inset only in colour and finish, so the three draw as one mesh (mergeSurfaces, below).
  const strip = kit.leaf.clone();
  strip.color.setHex(0xa3a8ae);
  strip.roughness = 0.4;
  strip.metalness = 0.75;
  const names: THREE.Mesh[] = [];
  for (const side of th.sides) {
    part(w - 0.3, 0.95, 0.02, kit.dark, 0, 0.62, side * (DOOR.leaf / 2 + 0.01));
    part(w - 0.3, 0.06, 0.04, strip, 0, 1.32, side * (DOOR.leaf / 2 + 0.02));
    const name = stencil(leaf, t(nameKey as StringKey), 1.4, 0, 0, 0, th.facing(side));
    name.position.copy(local(0, 1.85, side * (DOOR.leaf / 2 + 0.003)));
    name.userData.keepApart = true;
    names.push(name);
  }
  if (names.length === 2) join(names[0], names[1]);
  let bandsMesh: THREE.Object3D | null = null;
  if (tape) {
    // Two bands of amber tape across the leaf, crossed, with the words along each.
    const material = new THREE.MeshBasicMaterial({ map: tapeTexture(tape.text), transparent: true, depthWrite: false });
    const bands = [-1, 1].map((lean) => {
      const band = new THREE.Mesh(new THREE.PlaneGeometry(p.width * 1.12, 0.17), material);
      band.position.copy(local(0, 1.45, tape.side * (DOOR.leaf / 2 + 0.026)));
      band.rotation.set(0, th.facing(tape.side), lean * 0.42, 'YXZ');
      band.renderOrder = 2;
      band.userData.keepApart = true;
      leaf.add(band);
      return band;
    });
    join(bands[0], bands[1]);
    bandsMesh = bands[0];
  }
  parent.add(leaf);
  atOnce(mergeSurfaces(leaf.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh && !o.userData.keepApart), kit.animated, kit.noMerge, false));
  strip.dispose();
  fuse(leaf);
  leaf.traverse((o) => {
    kit.noMerge.add(o);
    // The door's own collider stands in for the leaf (collision.ts).
    o.userData.ownCollider = true;
  });
  const door = new SlidingDoor(leaf, th.aabb(-p.width / 2, p.width / 2, 0, p.height, -0.2, 0.2), travel, th.slideAxis);

  // A status lamp in a small housing over the frame, on each side.
  const lamps: Lamp[] = [];
  const y = p.height + DOOR.header + 0.1;
  for (const side of th.sides) {
    const house = th.at(0, y, side * (HALF_LINING + 0.03));
    block(parent, th.box(0.5, 0.16, 0.08), kit.dark, house.x, house.y, house.z);
    const c = th.at(0, y, side * (HALF_LINING + 0.08));
    lamps.push(lamp(parent, th.box(0.34, 0.07, 0.03), c.x, c.y, c.z));
  }
  // The two sides' lamps always show the same: one lamp, in two places.
  if (lamps.length === 2) join(lamps[0].mesh, lamps.pop()!.mesh);
  for (const status of lamps) {
    kit.noMerge.add(status.mesh);
    kit.ownLight.add(status.material);
    kit.animated.add(status.material);
  }

  const target = new THREE.Mesh(th.box(p.width, p.height, 0.5), new THREE.MeshBasicMaterial({ visible: false }));
  target.name = `door-${p.id}-target`;
  target.position.copy(th.at(0, p.height / 2, 0));
  parent.add(target);
  kit.noMerge.add(target);

  return {
    door,
    tape: bandsMesh,
    target,
    setLamp: (color, intensity) => {
      for (const l of lamps) l.set(color, intensity);
    },
    anchors: { low: th.at(0, p.height + 0.3, -(HALF_LINING + 0.25)), high: th.at(0, p.height + 0.3, HALF_LINING + 0.25) },
  };
}

export interface HotwireBox {
  /** What the crosshair aims at. */
  target: THREE.Object3D;
  lamp: Lamp;
  /** Where the objective is marked. */
  anchor: THREE.Vector3;
}

/**
 * A locked door: the frame, the leaf, a pocket on each side that the leaf slides into, and the
 * hotwire box on the wall beside it. The door is its own group, drawn whenever the zone on either
 * side is, and batched by the caller; the box belongs to the zone it hangs in. `burned` is the bridge's box: scorched, its
 * cover hanging open.
 */
export function buildLockedDoor(kit: ShipKit, p: Portal, boxZone: ZoneBuild, colliders: THREE.Box3[], nameKey: string, burned = false, tape: string | null = null): { door: ShipDoor; box: HotwireBox; group: THREE.Group } {
  const th = new Through(p);
  const group = new THREE.Group();
  group.name = `portal-${p.id}`;
  const box = p.box!;
  // The leaf slides away from its box.
  const slide = -box.along;
  lining(group, kit, th, colliders);
  threshold(group, kit, th);
  // The pocket: a housing proud of the wall on both sides, which the open leaf stands behind.
  const pocketU = slide * (p.width / 2 + JAMB + (p.width + 0.1) / 2);
  for (const side of th.sides) {
    const c = th.at(pocketU, p.height / 2, side * (SKIN + 0.03));
    block(group, th.box(p.width + 0.1, p.height, 0.06, [2, 2]), kit.m.panel, c.x, c.y, c.z);
    for (const y of [0.05, p.height - 0.05]) {
      const r = th.at(pocketU, y, side * (SKIN + 0.075));
      block(group, th.box(p.width + 0.1, 0.1, 0.03), kit.m.rail, r.x, r.y, r.z);
    }
    const e = th.at(pocketU + slide * (p.width / 2 + 0.02), p.height / 2, side * (SKIN + 0.04));
    block(group, th.box(0.06, p.height, 0.08), kit.m.rail, e.x, e.y, e.z);
  }
  const built = leafAndLamps(group, kit, th, nameKey, slide * (p.width + 0.02), tape ? { side: box.side === 'high' ? 1 : -1, text: tape } : null);
  colliders.push(built.door.collider);
  for (const side of th.sides) nameOver(group, kit, th, side, nameKey, p.height + 0.62);
  return { door: { id: p.id, portal: p, door: built.door, target: built.target, setLamp: built.setLamp, tape: built.tape, anchors: built.anchors }, box: hotwireBox(boxZone, th, burned), group };
}

function tapeTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 64;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#d9a441';
  g.fillRect(0, 0, 1024, 64);
  g.fillStyle = '#17130a';
  g.fillRect(0, 0, 1024, 5);
  g.fillRect(0, 59, 1024, 5);
  g.font = '700 40px Rajdhani, sans-serif';
  g.textBaseline = 'middle';
  const w = g.measureText(text).width + 70;
  for (let x = 24; x < 1024; x += w) g.fillText(text, x, 33);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function hotwireBox(z: ZoneBuild, th: Through, burned: boolean): HotwireBox {
  const { p } = th;
  const { kit } = z;
  const { m, dark, hazard } = kit;
  const spec = p.box!;
  const side: 1 | -1 = spec.side === 'high' ? 1 : -1;
  const g = new THREE.Group();
  g.name = `hotwire-box-${p.id}`;
  g.position.copy(th.at(spec.along * BOX.offset, BOX.y, side * SKIN));
  // Built as the Watch Room's boxes were: out of the wall is the group's -Z, and `outer` is the
  // sign of its x on the side away from the door.
  g.rotation.y = th.facing(side) + Math.PI;
  const outer = -spec.along * (p.axis === 'z' ? side : -side);
  z.group.add(g);

  block(g, metricBox(BOX.w + 0.08, BOX.h + 0.08, 0.03, [1, 1]), m.rail, 0, 0, -0.015);
  block(g, metricBox(BOX.w, BOX.h, BOX.d - 0.03, [1, 1]), dark, 0, 0, -(BOX.d - 0.03) / 2 - 0.03);
  const cover = new THREE.Group();
  // Hinged on the side away from the door, so the open cover does not hide the box from it.
  cover.position.set(outer * (BOX.w / 2), 0, -BOX.d);
  // It swings out into the room.
  cover.rotation.y = -outer * (burned ? 1.15 : 0.42);
  block(cover, metricBox(BOX.w, BOX.h, 0.018, [1, 1]), burned ? dark : m.panel, -outer * (BOX.w / 2), 0, -0.009);
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(BOX.w - 0.06, 0.1), hazard);
  stripe.position.set(-outer * (BOX.w / 2), -BOX.h / 2 + 0.1, -0.02);
  stripe.rotation.y = Math.PI;
  stripe.renderOrder = 1;
  cover.add(stripe);
  g.add(cover);
  for (const hy of [-0.22, 0.22]) block(g, new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8), m.bolt, outer * (BOX.w / 2 + 0.012), hy, -BOX.d + 0.01);

  // Conduits from the box into the door frame: this box powers that lock.
  const run = BOX.offset - BOX.w / 2 - p.width / 2 - JAMB;
  for (const cy of [0.2, -0.14]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, run, 8), m.rail);
    tube.rotation.z = Math.PI / 2;
    tube.position.set(-outer * (BOX.w / 2 + run / 2), cy, -0.05);
    tube.castShadow = true;
    g.add(tube);
    block(g, new THREE.CylinderGeometry(0.034, 0.034, 0.05, 8), m.bolt, -outer * (BOX.w / 2 + run - 0.03), cy, -0.05).rotation.z = Math.PI / 2;
  }
  // And one up the wall to the trunking.
  const riser = 3 - (BOX.y + BOX.h / 2);
  block(g, new THREE.CylinderGeometry(0.024, 0.024, riser, 8), m.rail, outer * 0.12, BOX.h / 2 + riser / 2, -0.05);

  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.62 * (192 / 1024)),
    new THREE.MeshBasicMaterial({ map: buildStencilTextTexture(t('sign.box.label')), transparent: true, opacity: 0.85, depthWrite: false }),
  );
  label.position.set(-outer * 0.1, BOX.h / 2 + 0.16, -0.012);
  label.rotation.y = Math.PI;
  label.renderOrder = 1;
  g.add(label);
  if (burned) {
    // The surge came out through this box: soot up the wall round it.
    const soot = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.9), new THREE.MeshBasicMaterial({ map: buildFloorStainTexture('scorch'), transparent: true, opacity: 0.9, depthWrite: false }));
    soot.position.set(0, 0.35, -0.006);
    soot.rotation.y = Math.PI;
    soot.renderOrder = 1;
    g.add(soot);
  }
  const status = lamp(g, new THREE.SphereGeometry(0.022, 10, 8), -outer * (BOX.w / 2 - 0.07), BOX.h / 2 - 0.07, -BOX.d - 0.004);
  kit.noMerge.add(status.mesh);
  kit.ownLight.add(status.material);
  kit.animated.add(status.material);

  const out = th.at(spec.along * BOX.offset, BOX.y, side * (SKIN + BOX.d));
  const target = new THREE.Mesh(th.box(BOX.w + 0.3, BOX.h + 0.3, BOX.d + 0.25), new THREE.MeshBasicMaterial({ visible: false }));
  target.name = `hotwire-box-${p.id}-target`;
  target.position.copy(out);
  z.group.add(target);
  kit.noMerge.add(target);

  const anchor = th.at(spec.along * BOX.offset, BOX.y + BOX.h / 2 + 0.05, side * (SKIN + BOX.d + 0.1));
  return { target, lamp: status, anchor };
}
