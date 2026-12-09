import * as THREE from 'three';
import type { InteriorCtx } from './ctx';
import { CABIN, AFT_WALL, DOOR, portal } from './shipLayout';
import { shipMaterials, metricBox, block } from './roomKit';
import { buildChevronTexture, buildStencilTextTexture, buildGrungeRoughTexture } from './wallsTextures';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';

/**
 * The Watch Room's aft (+Z) wall, and the one way out of the room: an open doorway on the port
 * side, where door A used to be, into the passage to the Commons (DECISIONS D-50). Door B's place
 * is plain wall. The centre bay is a kit wall bay (walls.ts); everything else on this wall is here,
 * built to measure in the kit's own materials.
 *
 * The wall is 1.2 m thick, so the doorway is a short tunnel: a steel lining right through it, a
 * threshold plate of its own (the deck slab stops at the wall's face) and the name of the room
 * beyond over it. Every number comes from shipLayout.ts.
 */
export interface AftWall {
  /** The wall itself, either side of and above the doorway: what a player cannot walk through. */
  colliders: THREE.Box3[];
}

const FACE = AFT_WALL.face;
const BACK = AFT_WALL.back;
const THICK = BACK - FACE;
/** How far the doorway's lining stands proud of the wall on both sides. */
const PROUD = 0.06;
/** The kit's centre bay covers the wall's middle 4 m. */
const BAY = 2;

export async function buildAftWall(ctx: InteriorCtx): Promise<AftWall> {
  const m = await shipMaterials();
  const scene = ctx.scene;
  const dark = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.7, metalness: 0.35, roughnessMap: buildGrungeRoughTexture() });
  const hazard = new THREE.MeshStandardMaterial({ map: buildChevronTexture(), roughness: 0.7, metalness: 0.1, transparent: true });
  const d = portal('watchDoor');
  const half = d.width / 2;
  const mid = FACE + THICK / 2;

  const colliders: THREE.Box3[] = [];
  const solid = (x0: number, x1: number, y0: number, y1: number) => colliders.push(new THREE.Box3(new THREE.Vector3(x0, y0, FACE - 0.05), new THREE.Vector3(x1, y1, BACK)));
  const sign = (key: StringKey, w: number, x: number, y: number, z: number, opacity = 0.8) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, w * (192 / 1024)),
      new THREE.MeshBasicMaterial({ map: buildStencilTextTexture(t(key)), transparent: true, opacity, depthWrite: false }),
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.PI;
    mesh.renderOrder = 1;
    scene.add(mesh);
  };

  // The lower band, to the wall's step at 3.02 m: port of the doorway, over it, and the whole
  // starboard end.
  const jamb = half + DOOR.jamb;
  for (const [x0, x1] of [[CABIN.x0, d.centre - jamb], [BAY, CABIN.x1]]) {
    block(scene, metricBox(x1 - x0, AFT_WALL.step, THICK), m.panel, (x0 + x1) / 2, AFT_WALL.step / 2, mid);
    solid(x0, x1, 0, AFT_WALL.step);
  }
  const over = AFT_WALL.step - d.height;
  block(scene, metricBox(jamb * 2, over, THICK), m.panel, d.centre, d.height + over / 2, mid);
  solid(d.centre - jamb, d.centre + jamb, d.height, AFT_WALL.step);
  // The centre bay is the kit's piece; it needs no box here, but it does need a collider.
  solid(d.centre + jamb, BAY, 0, AFT_WALL.step);
  // The upper band steps back, as it does round the rest of the room; the kit's cap covers the
  // centre bay, and these cover the rest of the wall's width.
  const lip = AFT_WALL.upper - FACE;
  for (const [x0, x1] of [[CABIN.x0 - lip, -BAY], [BAY, CABIN.x1 + lip]]) {
    block(scene, metricBox(x1 - x0, CABIN.height - 3, 0.3, [4, 2]), m.recess, (x0 + x1) / 2, 3 + (CABIN.height - 3) / 2, AFT_WALL.upper + 0.15);
  }

  // The doorway: a steel lining right through the wall.
  const lining = THICK + PROUD * 2;
  for (const side of [-1, 1]) {
    block(scene, metricBox(DOOR.jamb, d.height, lining, [1, 1]), m.rail, d.centre + side * (half + DOOR.jamb / 2), d.height / 2, mid);
    colliders.push(new THREE.Box3(new THREE.Vector3(d.centre + side * half - (side < 0 ? DOOR.jamb : 0), 0, FACE - PROUD), new THREE.Vector3(d.centre + side * half + (side > 0 ? DOOR.jamb : 0), d.height, BACK + PROUD)));
  }
  block(scene, metricBox(jamb * 2, DOOR.header, lining, [1, 1]), m.rail, d.centre, d.height + DOOR.header / 2, mid);
  // Two ribs round the inside of the tunnel, so its 1.2 m is not one flat plate.
  for (const z of [FACE + THICK * 0.33, FACE + THICK * 0.67]) {
    for (const side of [-1, 1]) block(scene, metricBox(0.03, d.height, 0.06, [1, 1]), dark, d.centre + side * (half - 0.015), d.height / 2, z);
    block(scene, metricBox(d.width, 0.03, 0.06, [1, 1]), dark, d.centre, d.height - 0.015, z);
  }

  // The threshold: the deck slab stops at z = 8, so the doorway has its own plate, level with it,
  // which the player's ground ray must find. Its top is 4 mm proud of the deck: the cabin's slab
  // runs under the wall as far as z = 8, and two surfaces at one height there would flicker.
  const sill = block(scene, new THREE.BoxGeometry(d.width, 0.2, THICK + 0.3), dark, d.centre, -0.096, mid);
  sill.castShadow = false;
  ctx.floorMeshes.push(sill);
  ctx.noMerge.add(sill);
  for (const z of [FACE + 0.08, BACK - 0.08]) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(d.width, 0.12), hazard);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(d.centre, 0.004, z);
    stripe.renderOrder = 1;
    scene.add(stripe);
  }

  // Over the doorway, where it leads; on the centre bay's cap, which deck this is; and on the
  // starboard end, where door B was, the room's own name.
  sign('room.commons', 1.5, d.centre, d.height + DOOR.header + 0.14, FACE - 0.012, 0.85);
  sign('sign.deck.label', 2.2, 0, 4.1, AFT_WALL.upper - 0.012);
  sign('sign.deck.code', 1.1, 0, 3.62, AFT_WALL.upper - 0.012);
  sign('room.watch', 1.6, (BAY + CABIN.x1) / 2, 2.3, FACE - 0.012, 0.7);
  // That end is otherwise bare: a kick rail, a chest-height rail and two ribs, as the rest of the hull has.
  const sx = (BAY + CABIN.x1) / 2;
  const sw = CABIN.x1 - BAY - 0.9;
  for (const y of [0.3, 1.15]) block(scene, metricBox(sw, 0.06, 0.05, [1, 1]), m.rail, sx, y, FACE - 0.025);
  for (const x of [BAY + 0.5, CABIN.x1 - 0.5]) block(scene, metricBox(0.1, AFT_WALL.step, 0.07, [1, 1]), m.recess, x, AFT_WALL.step / 2, FACE - 0.035);

  return { colliders };
}
