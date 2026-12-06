import * as THREE from 'three';
import type { InteriorCtx } from './ctx';
import { CABIN, AFT_WALL, DOOR, DOORS, BOX } from './layout';
import type { DoorId } from './layout';
import { shipMaterials, metricBox, block, lamp } from './roomKit';
import type { Lamp, ShipMats } from './roomKit';
import { SlidingDoor } from './slidingDoor';
import { buildChevronTexture, buildStencilTextTexture, buildGrungeRoughTexture } from './wallsTextures';
import { t } from '../../content/strings';

/**
 * The cabin's aft (+Z) wall: two doors side by side, so that turning round from the navigation
 * console shows both, with a hotwire box beside each on its outer side (DECISIONS D-44). Door A,
 * to the gunner room, is on the right as the player faces the wall (-X); door B, to the pilot room,
 * on the left, with its box to its left again.
 *
 * The airlock that stood in the middle of this wall is not built (airlock.ts is kept, unused). The
 * kit's door frame is 4.85 m wide with a 3.5 m opening, too wide for two side by side with a wall
 * bay between them, and scaled to fit it would have needed 0.37x: so each doorway is a steel portal
 * built to measure, 1.8 m by 2.6 m clear, lining the 1.2 m the wall is thick. The centre bay is a
 * kit wall bay (walls.ts); everything else on this wall is here, in the kit's own materials.
 *
 * Every number comes from layout.ts.
 */
export interface HotwireBox {
  /** What the crosshair aims at. */
  target: THREE.Object3D;
  lamp: Lamp;
  /** Where the objective arrow points. */
  anchor: THREE.Vector3;
}

export interface AftDoor {
  door: SlidingDoor;
  /** What the crosshair aims at while the door is shut. */
  target: THREE.Object3D;
  /** The status lamp above the frame: dark until the lights return, then red, then green. */
  lamp: Lamp;
  anchor: THREE.Vector3;
}

export interface AftWall {
  doors: Record<DoorId, AftDoor>;
  boxes: Record<DoorId, HotwireBox>;
  /** The wall itself, either side of and above the doorways: what a player cannot walk through. */
  colliders: THREE.Box3[];
}

const FACE = AFT_WALL.face;
const BACK = AFT_WALL.back;
const THICK = BACK - FACE;
/** The leaf's plane, in the middle of the wall's thickness, and the slot it slides through. */
const LEAF_Z = FACE + THICK * 0.5;
const SLOT = 0.07;
/** How far the portal's lining stands proud of the wall on both sides. */
const PROUD = 0.06;

export async function buildAftWall(ctx: InteriorCtx): Promise<AftWall> {
  const m = await shipMaterials();
  const scene = ctx.scene;
  const dark = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.7, metalness: 0.35, roughnessMap: buildGrungeRoughTexture() });
  const hazard = new THREE.MeshStandardMaterial({ map: buildChevronTexture(), roughness: 0.7, metalness: 0.1, transparent: true });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.55, metalness: 0.6, roughnessMap: buildGrungeRoughTexture() });
  // The leaves move, so the batching must leave their material to them.
  ctx.animatedMaterials.add(leafMat);

  const colliders: THREE.Box3[] = [];
  const solid = (x0: number, x1: number, y0: number, y1: number) => colliders.push(new THREE.Box3(new THREE.Vector3(x0, y0, FACE - 0.05), new THREE.Vector3(x1, y1, BACK)));

  // The lower band, to the wall's step at 3.02 m: the two outer ends, and over each doorway.
  const outerEdge = DOOR.half + DOOR.jamb;
  for (const id of ['A', 'B'] as const) {
    const d = DOORS[id];
    const wallEnd = d.outer * CABIN.x1;
    const jambOuter = d.x + d.outer * outerEdge;
    const w = Math.abs(wallEnd - jambOuter);
    block(scene, metricBox(w, AFT_WALL.step, THICK), m.panel, (wallEnd + jambOuter) / 2, AFT_WALL.step / 2, FACE + THICK / 2);
    solid(Math.min(wallEnd, jambOuter), Math.max(wallEnd, jambOuter), 0, AFT_WALL.step);
    const over = AFT_WALL.step - DOOR.height;
    block(scene, metricBox(outerEdge * 2, over, THICK), m.panel, d.x, DOOR.height + over / 2, FACE + THICK / 2);
    solid(d.x - outerEdge, d.x + outerEdge, DOOR.height, AFT_WALL.step);
    // The upper band steps back, as it does round the rest of the room; the kit's cap covers the
    // centre bay, and these cover the rest of the wall's width.
    const inner = d.x - d.outer * outerEdge;
    const capEnd = d.outer * (CABIN.x1 + (AFT_WALL.upper - FACE));
    block(scene, metricBox(Math.abs(capEnd - inner), CABIN.height - 3, 0.3, [4, 2]), m.recess, (capEnd + inner) / 2, 3 + (CABIN.height - 3) / 2, AFT_WALL.upper + 0.15);
  }
  // The centre bay is the kit's piece; it needs no box here, but it does need a collider.
  solid(DOORS.A.x + outerEdge, DOORS.B.x - outerEdge, 0, AFT_WALL.step);

  const doors = {} as Record<DoorId, AftDoor>;
  const boxes = {} as Record<DoorId, HotwireBox>;
  for (const id of ['A', 'B'] as const) {
    doors[id] = buildDoorway(ctx, m, id, dark, hazard, leafMat, colliders);
    boxes[id] = buildHotwireBox(ctx, m, id, dark, hazard);
  }

  // Between the doors, high on the centre bay's cap: which deck this is, stencilled.
  for (const [key, y, w] of [['sign.deck.label', 4.1, 2.2], ['sign.deck.code', 3.62, 1.1]] as const) {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(w, w * (192 / 1024)),
      new THREE.MeshBasicMaterial({ map: buildStencilTextTexture(t(key)), transparent: true, opacity: 0.8, depthWrite: false }),
    );
    sign.position.set(0, y, AFT_WALL.upper - 0.012);
    sign.rotation.y = Math.PI;
    sign.renderOrder = 1;
    scene.add(sign);
  }
  return { doors, boxes, colliders };
}

function buildDoorway(
  ctx: InteriorCtx,
  m: ShipMats,
  id: DoorId,
  dark: THREE.Material,
  hazard: THREE.Material,
  leafMat: THREE.Material,
  colliders: THREE.Box3[],
): AftDoor {
  const scene = ctx.scene;
  const d = DOORS[id];
  const lining = THICK + PROUD * 2;
  const mid = FACE + THICK / 2;

  // The portal: a steel lining right through the wall. The jamb on the side the leaf slides to is
  // in two pieces, with the slot between them that the leaf passes through.
  const fixed = d.x - d.slide * (DOOR.half + DOOR.jamb / 2);
  block(scene, metricBox(DOOR.jamb, DOOR.height, lining, [1, 1]), m.rail, fixed, DOOR.height / 2, mid);
  const slotted = d.x + d.slide * (DOOR.half + DOOR.jamb / 2);
  const near = LEAF_Z - SLOT - (FACE - PROUD);
  block(scene, metricBox(DOOR.jamb, DOOR.height, near, [1, 1]), m.rail, slotted, DOOR.height / 2, FACE - PROUD + near / 2);
  const far = BACK + PROUD - (LEAF_Z + SLOT);
  block(scene, metricBox(DOOR.jamb, DOOR.height, far, [1, 1]), m.rail, slotted, DOOR.height / 2, LEAF_Z + SLOT + far / 2);
  block(scene, metricBox((DOOR.half + DOOR.jamb) * 2, DOOR.header, lining, [1, 1]), m.rail, d.x, DOOR.height + DOOR.header / 2, mid);
  for (const side of [-1, 1]) colliders.push(new THREE.Box3(new THREE.Vector3(d.x + side * DOOR.half - (side < 0 ? DOOR.jamb : 0), 0, FACE - PROUD), new THREE.Vector3(d.x + side * DOOR.half + (side > 0 ? DOOR.jamb : 0), DOOR.height, BACK + PROUD)));

  // The threshold: the deck slab stops at z = 8, so the doorway has its own plate, level with it,
  // which the player's ground ray must find.
  // Its top is 4 mm proud of the deck: the cabin's slab runs under the wall as far as z = 8, and two
  // surfaces at one height there would flicker.
  const sill = block(scene, new THREE.BoxGeometry(DOOR.half * 2, 0.2, THICK + 0.3), dark, d.x, -0.096, mid);
  sill.castShadow = false;
  ctx.floorMeshes.push(sill);
  ctx.noMerge.add(sill);
  for (const z of [FACE + 0.08, BACK - 0.08]) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.half * 2, 0.12), hazard);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(d.x, 0.004, z);
    stripe.renderOrder = 1;
    scene.add(stripe);
  }

  // The leaf: one slab with a raised lower panel, a grab rail and its room's name. It moves, so
  // it and its parts stay out of the batches.
  const leaf = new THREE.Group();
  leaf.name = `door-${id}`;
  leaf.position.set(d.x, 0, LEAF_Z);
  const w = DOOR.half * 2 + 0.04;
  block(leaf, metricBox(w, DOOR.height, DOOR.leaf, [1, 1]), leafMat, 0, DOOR.height / 2, 0);
  for (const face of [-1, 1]) {
    block(leaf, metricBox(w - 0.3, 0.95, 0.02, [1, 1]), dark, 0, 0.62, face * (DOOR.leaf / 2 + 0.01));
    block(leaf, metricBox(w - 0.3, 0.06, 0.04, [1, 1]), m.rail, 0, 1.32, face * (DOOR.leaf / 2 + 0.02));
    const name = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 1.2 * (192 / 1024)),
      new THREE.MeshBasicMaterial({ map: buildStencilTextTexture(t(d.room === 'gunner' ? 'sign.door.gunner' : 'sign.door.pilot')), transparent: true, opacity: 0.85, depthWrite: false }),
    );
    name.position.set(0, 1.85, face * (DOOR.leaf / 2 + 0.003));
    if (face < 0) name.rotation.y = Math.PI;
    name.renderOrder = 1;
    leaf.add(name);
  }
  scene.add(leaf);
  leaf.traverse((o) => {
    ctx.noMerge.add(o);
    // The door's own collider stands in for the leaf (collision.ts).
    o.userData.ownCollider = true;
  });

  const doorway = new THREE.Box3(new THREE.Vector3(d.x - DOOR.half, 0, LEAF_Z - 0.2), new THREE.Vector3(d.x + DOOR.half, DOOR.height, LEAF_Z + 0.2));
  const door = new SlidingDoor(leaf, doorway, d.slide * (DOOR.half * 2 + 0.02));
  colliders.push(door.collider);

  // The status lamp, in a small housing over the frame.
  block(scene, metricBox(0.5, 0.16, 0.08, [1, 1]), dark, d.x, DOOR.height + DOOR.header + 0.1, FACE - 0.04);
  const status = lamp(scene, new THREE.BoxGeometry(0.34, 0.07, 0.03), d.x, DOOR.height + DOOR.header + 0.1, FACE - 0.09);
  ctx.noMerge.add(status.mesh);
  ctx.ownLight.add(status.material);
  ctx.animatedMaterials.add(status.material);

  // What the crosshair finds: the doorway's own area, a little proud of the leaf.
  const target = new THREE.Mesh(new THREE.BoxGeometry(DOOR.half * 2, DOOR.height, 0.5), new THREE.MeshBasicMaterial({ visible: false }));
  target.name = `door-${id}-target`;
  target.position.set(d.x, DOOR.height / 2, FACE + 0.2);
  scene.add(target);
  ctx.noMerge.add(target);

  return { door, target, lamp: status, anchor: new THREE.Vector3(d.x, DOOR.height + 0.25, FACE - 0.25) };
}

function buildHotwireBox(ctx: InteriorCtx, m: ShipMats, id: DoorId, dark: THREE.Material, hazard: THREE.Material): HotwireBox {
  const scene = ctx.scene;
  const d = DOORS[id];
  const { x, y } = d.box;
  const front = FACE - BOX.d;
  const g = new THREE.Group();
  g.name = `hotwire-box-${id}`;
  g.position.set(x, y, FACE);
  scene.add(g);

  // The body, a flange behind it, and the cover standing a little open on its hinge.
  block(g, metricBox(BOX.w + 0.08, BOX.h + 0.08, 0.03, [1, 1]), m.rail, 0, 0, -0.015);
  block(g, metricBox(BOX.w, BOX.h, BOX.d - 0.03, [1, 1]), dark, 0, 0, -(BOX.d - 0.03) / 2 - 0.03);
  const cover = new THREE.Group();
  // Hinged on the side away from the door, so the open cover does not hide the box from it.
  cover.position.set(d.outer * (BOX.w / 2), 0, -BOX.d);
  cover.rotation.y = d.outer * 0.42;
  block(cover, metricBox(BOX.w, BOX.h, 0.018, [1, 1]), m.panel, -d.outer * (BOX.w / 2), 0, -0.009);
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(BOX.w - 0.06, 0.1), hazard);
  stripe.position.set(-d.outer * (BOX.w / 2), -BOX.h / 2 + 0.1, -0.02);
  stripe.rotation.y = Math.PI;
  stripe.renderOrder = 1;
  cover.add(stripe);
  g.add(cover);
  for (const hy of [-0.22, 0.22]) block(g, new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8), m.bolt, d.outer * (BOX.w / 2 + 0.012), hy, -BOX.d + 0.01);

  // Conduits from the box into the door frame: this box powers that lock.
  const jamb = d.x + d.outer * (DOOR.half + DOOR.jamb);
  const run = Math.abs(x - d.outer * (BOX.w / 2) - jamb);
  for (const cy of [0.2, -0.14]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, run, 8), m.rail);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(-d.outer * (BOX.w / 2 + run / 2), cy, -0.05);
    pipe.castShadow = true;
    g.add(pipe);
    block(g, new THREE.CylinderGeometry(0.034, 0.034, 0.05, 8), m.bolt, -d.outer * (BOX.w / 2 + run - 0.03), cy, -0.05).rotation.z = Math.PI / 2;
  }
  // And one up the wall to the trunking above the step.
  const riser = AFT_WALL.step - (y + BOX.h / 2);
  block(g, new THREE.CylinderGeometry(0.024, 0.024, riser, 8), m.rail, d.outer * 0.12, BOX.h / 2 + riser / 2, -0.05);

  // Its label plate, on the wall above it, and its own small status lamp.
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.62 * (192 / 1024)),
    new THREE.MeshBasicMaterial({ map: buildStencilTextTexture(t('sign.box.label')), transparent: true, opacity: 0.85, depthWrite: false }),
  );
  label.position.set(-d.outer * 0.1, BOX.h / 2 + 0.16, -0.012);
  label.rotation.y = Math.PI;
  label.renderOrder = 1;
  g.add(label);
  const status = lamp(g, new THREE.SphereGeometry(0.022, 10, 8), -d.outer * (BOX.w / 2 - 0.07), BOX.h / 2 - 0.07, -BOX.d - 0.004);
  ctx.noMerge.add(status.mesh);
  ctx.ownLight.add(status.material);
  ctx.animatedMaterials.add(status.material);

  // What the crosshair finds: a box over the whole fixture, proud of it.
  const target = new THREE.Mesh(new THREE.BoxGeometry(BOX.w + 0.3, BOX.h + 0.3, BOX.d + 0.25), new THREE.MeshBasicMaterial({ visible: false }));
  target.name = `hotwire-box-${id}-target`;
  target.position.set(x, y, front);
  scene.add(target);
  ctx.noMerge.add(target);

  return { target, lamp: status, anchor: new THREE.Vector3(x, y + BOX.h / 2 + 0.05, front - 0.1) };
}
