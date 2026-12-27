import * as THREE from 'three';
import { CAPSULES } from '../../interior/shipLayout';
import { buildShell, wallLines } from '../../interior/zoneShell';
import { block, chair, glazed } from '../../interior/zoneKit';
import type { ZoneBuild } from '../../interior/zoneKit';
import { Fused, bar, cable, chamferBox, decal, fusedMaterial, lettering, paintedLight, piping, print, stillScreen } from '../../interior/fittings';
import { bin, bottleRack, cart, clipboard, drumOf, mount, mug, onDeck, onWall, rod, screenGround, slab, stand, stripLamp } from '../../interior/furniture';
import { Vapour } from '../engine/vapour';
import { PAINT_CONTEXT } from '../../../core/paintCanvas';
import { motion } from '../../../motion';
import { t } from '../../../content/strings';
import { Frost, HINGE, blanketShape, buildCapsule, canopyShape, canopySteel, sleeper } from './capsule';
import { LivePicture, V, ceilingLight, deckPaint, finish, hangingCloth, plate, seat, solid, tiles, use, wallPanels, wallRun, wash } from './common';

/**
 * The Med Bay (DECISIONS D-58, D-64), off the aft spine: a pale, quiet, cool-lit room, and across its far
 * end the four cryo pods. Quill, Carrow and Mbeki are in theirs, under frosted glass, from the surge until
 * each is woken (ship/story); the fourth is the player's own, and empty.
 *
 * It is told gently. The three are shapes under a blanket that rises and falls every eight seconds, with no
 * faces and no injuries, and the amber lamp over each breathes rather than flashes.
 */
export const MED_KIT_PIECES: string[] = [];

export type Sleeper = 'quill' | 'carrow' | 'mbeki';
export const SLEEPERS: readonly Sleeper[] = ['quill', 'carrow', 'mbeki'];
/** Whoever is in a pod is in danger, is being thawed, or has got up out of it. */
export type PodState = 'critical' | 'thawing' | 'awake';

export interface MedBay {
  /** What a pod's panel says, and whether there is anybody under its canopy. */
  setPod(who: Sleeper, state: PodState): void;
  /** Swings a pod's canopy up: 0 shut, 1 as far as it goes. */
  open(who: Sleeper, k: number): void;
  /** The bed in a pod, in the world: its middle, head toward its own -X. For a figure to lie on. */
  bed(who: Sleeper): THREE.Matrix4;
  /** What the crosshair finds of a pod. */
  target(who: Sleeper | 'lead'): THREE.Object3D;
}

const CREW = ['lead', 'quill', 'carrow', 'mbeki'] as const;
/** The capsules are built at life size and stood a little over it: they are what is seen from the far end of the room. */
const SIZE = 1.1;
/** What each capsule's panel reads: the reserve left in it, a cold body's temperature, and how slowly the heart goes. */
const VITALS = { quill: { reserve: 37, temp: '8.8 °C', beat: 2.9, off: 0.7 }, carrow: { reserve: 40, temp: '9.4 °C', beat: 2.7, off: 0 }, mbeki: { reserve: 34, temp: '10.1 °C', beat: 3.1, off: 1.3 } } as const;
/** The frost's canvas. */
const ICE = { w: 512, h: 272 } as const;
/** The live picture: four panels side by side, and the clock along the bottom. */
const PANEL = { w: 336, h: 408 } as const;
const SHEET = { w: 1366, h: 512 } as const;

export async function buildMedBay(z: ZoneBuild): Promise<MedBay> {
  const { zone: r, kit, group } = z;
  const { f, s } = kit;
  // The band of glass high over the capsules: the stars, for people who are not awake to see them.
  const BAND = { z0: 40, z1: 48, sill: 3.4, top: 4.4 };
  await buildShell(z, { lamps: false, seams: false, cuts: [{ side: 'w', lo: BAND.z0, hi: BAND.z1 }] });
  glazed(z, r.x0, BAND.z1, r.x0, BAND.z0, BAND.sill, BAND.top, r.height);
  solid(z, r.x0 - 0.4, BAND.z0, r.x0 + 0.12, BAND.z1, r.height);
  const L = wallLines(r);
  const pale = finish(0xb4bcc0, 0.6);
  const board = plate(kit, 3.1, 3.05, 2.9);
  const skirt = plate(kit, 1.9, 1.95, 1.95);
  const floor = [deckPaint(kit, 0xb4d2f4, 1.05), deckPaint(kit, 0xb4d0f0, 1.13)];
  const teal = finish(0x3f7679, 0.85);

  await z.kit.pause();
  // ---- the room itself: a pale floor as far as the capsules' own dark pad, and pale boards round the walls.
  tiles(z, -27.2, r.z0 + 0.5, r.x1 - 0.5, r.z1 - 0.5, 1.6, floor);
  for (const [w, a0, a1] of [[L.n, r.x0 + 0.3, r.x1 - 0.3], [L.s, r.x0 + 0.3, r.x1 - 0.3], [L.e, r.z0 + 0.3, 42.6], [L.e, 45.4, r.z1 - 0.3]] as const) {
    wallPanels(z, w, a0, a1, 0.95, 2.75, board, 1.3);
    wallRun(z, w, a0, a1, 0.86, 0.07, 0.05, f.steelDark);
    wallRun(z, w, a0, a1, 2.82, 0.05, 0.045, f.amber, 0.004);
    wallPanels(z, w, a0, a1, 0.1, 0.52, skirt, 2.6);
  }
  await z.kit.pause();
  for (const [x, zz] of [[-19.9, 41.2], [-19.9, 46.8], [-24.4, 41.2], [-24.4, 46.8]] as const) {
    ceilingLight(z, x, zz, 1.7, 0.5, { lens: f.lensCool, color: 0xe4f0ff, intensity: 1.75, distance: 8, pool: [4.4, 0.2] });
  }

  await z.kit.pause();
  // ---- the capsules.
  const beds = CREW.map((who, i) => {
    const { g, bed } = buildCapsule(kit, { name: t(`sign.med.${who}`), number: i + 1, empty: who === 'lead' });
    g.position.set(CAPSULES.x, 0, CAPSULES.z[i]);
    g.scale.setScalar(SIZE);
    group.add(g);
    z.props.push({ x0: CAPSULES.x - 1.4, x1: CAPSULES.x + 1.2, y0: 0, y1: 1.9, z0: CAPSULES.z[i] - 0.6, z1: CAPSULES.z[i] + 0.6 });
    // Solid from the wall to its foot: nobody goes behind one.
    solid(z, r.x0, CAPSULES.z[i] - 0.74, CAPSULES.x + 1.32, CAPSULES.z[i] + 0.74, 2.1);
    const cold = paintedLight(s, 'pool', 4.6, 3.1, 0x5ea8ff, 0.3);
    onDeck(z, cold, CAPSULES.x + 0.5, CAPSULES.z[i], 0, 0.019);
    return bed;
  });
  const zLead = CAPSULES.z[0];
  await z.kit.pause();
  for (const zz of [42.4, 45.6]) kit.fixtures.push({ zone: r.id, x: -28.1, y: 2.9, z: zz, color: 0x8cc2ff, intensity: 2.3, distance: 7, keep: zz < 44 ? 7 : 6 });
  await z.kit.pause();
  // Each stands in an alcove of its own: dark ribbed plate between deep fins, a line of cold light down
  // each fin, so that the four are what the room is seen to be about from its door.
  const night = plate(kit, 0.8, 0.95, 1.15, true);
  wallPanels(z, L.w, r.z0 + 0.3, r.z1 - 0.3, 0.08, 3.28, night, 1.55, 0.035);
  for (const zz of [38.6, 41.3, 44, 46.7, 49.4]) {
    slab(group, 0.62, 3.36, 0.2, f.steelDark, -30.79, 1.68, zz, 0.03);
    slab(group, 0.1, 3.36, 0.26, f.grey, -30.44, 1.68, zz, 0.024);
    slab(group, 0.02, 2.9, 0.05, f.ledBlue, -30.384, 1.72, zz, 0.004);
    slab(group, 0.03, 0.05, 0.27, f.amber, -30.44, 0.14, zz, 0.006);
    const sheen = paintedLight(s, 'bar', 1.7, 3.4, 0x4f9dff, 0.34);
    sheen.position.set(-30.37, 1.72, zz);
    sheen.rotation.y = Math.PI / 2;
    group.add(sheen);
  }
  await z.kit.pause();
  // A lintel across them all, under the glass, with the name on it.
  slab(group, 0.5, 0.26, 11.1, f.steelDark, -30.85, 3.24, 44, 0.03);
  slab(group, 0.03, 0.03, 11, f.amber, -30.595, 3.13, 44, 0.005);
  for (const zz of CAPSULES.z) wash(z, L.w, zz, 1.9, 2.9, 2.7, 0x4f9dff, 0.3, 0.05);
  // The pad they stand on, edged and marked.
  slab(group, 3.6, 0.012, 11.2, f.greyDark, -29.3, 0.006, 44, 0.004);
  slab(group, 0.07, 0.006, 11.2, f.amber, -27.46, 0.014, 44, 0.002);
  await z.kit.pause();
  for (const [zz, w] of [[46.7, 1.05], [44, 1.05], [41.3, 1.05]] as const) {
    const mark = lettering(s, t('sign.med.cryo'), 0.085, { color: 0xe0a63a, opacity: 0.85 });
    mark.scale.setScalar(Math.min(1, w / 1.25));
    onDeck(z, mark, -27.72, zz, Math.PI / 2, 0.02);
  }
  for (let i = 0; i < 28; i++) {
    const dash = slab(group, 0.13, 0.004, 0.055, i % 2 ? f.amber : f.black, -27.32, 0.012, 38.7 + i * 0.392, 0.001);
    dash.rotation.y = 0.75;
  }

  await z.kit.pause();
  // The coolant main along the wall behind them, tapped once for each.
  for (const [y, rad, mat] of [[0.34, 0.095, f.enamelDim], [0.62, 0.07, f.steel]] as const) {
    block(group, bar(V(-30.78, y, 38.7), V(-30.78, y, 49.3), rad, 10), mat, 0, 0, 0);
    for (let zz = 39.1; zz < 49.4; zz += 1.35) block(group, new THREE.CylinderGeometry(rad + 0.022, rad + 0.022, 0.08, 10).rotateX(Math.PI / 2), f.steelDark, -30.78, y, zz);
  }
  for (const zz of [38.7, 49.3]) for (const [y, rad] of [[0.34, 0.095], [0.62, 0.07]] as const) block(group, piping([V(-30.78, y, zz), V(-30.78, y, zz + (zz < 44 ? -0.25 : 0.25)), V(-30.78, 0, zz + (zz < 44 ? -0.25 : 0.25))], rad, 0.14, 8), f.steel, 0, 0, 0);
  for (const zz of CAPSULES.z) {
    for (const side of [-1, 1]) block(group, piping([V(-30.78, 0.62, zz + side * 0.24), V(-30.78, 1.34, zz + side * 0.24), V(-30.36, 1.34, zz + side * 0.24)], 0.042, 0.13, 8), side < 0 ? f.wire.B : f.enamelDim, 0, 0, 0);
    block(group, new THREE.TorusGeometry(0.075, 0.014, 5, 12).rotateY(Math.PI / 2), f.red, -30.62, 0.98, zz + 0.24);
    drumOf(group, 0.02, 0.16, f.brass, -30.7, 0.98, zz + 0.24, 8).rotation.z = Math.PI / 2;
  }
  solid(z, r.x0, r.z0, -30.6, r.z1, 1.2);
  z.props.push({ x0: -30.9, x1: -30.6, y0: 0.2, y1: 0.8, z0: 38.5, z1: 49.5 });
  await z.kit.pause();
  // The name of the place, a word either side of the middle lamp.
  t('sign.med.sleep').split(' ').forEach((word, i) => {
    const sign = lettering(s, word, 0.12, { opacity: 0.85, px: 60 });
    sign.position.set(-30.594, 3.255, 44 + (i ? -0.78 : 0.72));
    sign.rotation.y = Math.PI / 2;
    group.add(sign);
  });

  // ---- what lives: the three canopies and the frost on them, breath under the blankets, the lamps over them.
  const frost = new Frost(ICE.w, ICE.h);
  const ice = document.createElement('canvas');
  ice.width = ICE.w;
  ice.height = ICE.h;
  const iceG = ice.getContext('2d', PAINT_CONTEXT)!;
  const iceTex = new THREE.CanvasTexture(ice);
  iceTex.colorSpace = THREE.SRGBColorSpace;
  const iceMat = new THREE.MeshBasicMaterial({ map: iceTex, transparent: true, opacity: 0.85, depthWrite: false });
  const n = SLEEPERS.length;
  const iceMesh = new THREE.InstancedMesh(canopyShape(14, 1, 0.006), iceMat, n);
  iceMesh.name = 'frost';
  iceMesh.renderOrder = 4;
  const { material: cloth } = fusedMaterial();
  await z.kit.pause();
  // Seen by the cold light it lies in.
  cloth.color.setRGB(0.66, 0.84, 1.05);
  const blankets = new THREE.InstancedMesh(blanketShape(kit), cloth, n);
  blankets.name = 'blankets';
  const { material: plain } = fusedMaterial();
  const steel = new THREE.InstancedMesh(canopySteel(kit), plain, n);
  steel.name = 'canopies';
  const panes = new THREE.InstancedMesh(canopyShape(), kit.glass, n);
  panes.name = 'canopy-glass';
  panes.renderOrder = 3;
  await z.kit.pause();
  group.updateWorldMatrix(true, true);
  // Each of the three: where their bed is, their head on its pillow, and how far their canopy is up.
  const pods = SLEEPERS.map((who, i) => {
    const bed = beds[i + 1];
    const shape = sleeper(kit, who === 'carrow' ? f.compositeDark : who === 'quill' ? f.black : f.enamelDim);
    shape.updateMatrixWorld(true);
    const all = new Fused();
    shape.traverse((o) => {
      const part = o as THREE.Mesh;
      if (!part.isMesh) return;
      const geo = part.geometry.clone().applyMatrix4(part.matrixWorld);
      all.add(geo, part.material as THREE.MeshStandardMaterial);
      geo.dispose();
      part.geometry.dispose();
    });
    const head = new THREE.Mesh(all.geometry(), cloth);
    head.name = `asleep-${who}`;
    head.matrixAutoUpdate = false;
    head.matrix.copy(bed.matrixWorld);
    group.add(head);
    kit.noMerge.add(head);
    return { who, rest: bed.matrixWorld.clone(), head, up: 0, state: 'critical' as PodState };
  });
  await z.kit.pause();
  for (const mesh of [iceMesh, blankets, steel, panes]) {
    mesh.frustumCulled = false;
    group.add(mesh);
    kit.noMerge.add(mesh);
    if (mesh !== panes) kit.animated.add(mesh.material as THREE.Material);
  }
  kit.withLamps.push((level) => iceMat.color.setRGB(0.68, 0.86, 1).multiplyScalar(0.35 + 0.65 * level));

  const alarm = new THREE.MeshStandardMaterial({ color: 0x2a1c08, roughness: 0.35, metalness: 0, emissive: 0xffa024, emissiveIntensity: 0.6 });
  const domes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2), alarm, n);
  domes.name = 'alarm-lamps';
  const halo = new THREE.MeshBasicMaterial({ map: s.lightMat.map, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true });
  const haloShape = paintedLight(s, 'halo', 2.6, 1.7, 0xffa838, 0.7).geometry.rotateY(Math.PI / 2);
  const halos = new THREE.InstancedMesh(haloShape, halo, n);
  halos.name = 'alarm-halos';
  halos.renderOrder = 2;
  SLEEPERS.forEach((_who, i) => (drumOf(group, 0.12, 0.05, f.black, -30.6, 3.27, CAPSULES.z[i + 1], 14).rotation.z = Math.PI / 2));
  await z.kit.pause();
  for (const mesh of [domes, halos]) {
    mesh.frustumCulled = false;
    group.add(mesh);
    kit.noMerge.add(mesh);
    kit.animated.add(mesh.material as THREE.Material);
    kit.ownLight.add(mesh.material as THREE.Material);
  }
  /** Puts a pod's canopy, frost, sleeper and lamp where its state has them. */
  const settle = (i: number): void => {
    const pod = pods[i];
    const here = pod.state !== 'awake';
    _m.copy(pod.rest).multiply(_scale.makeTranslation(HINGE.x, HINGE.y * pod.up, 0)).multiply(_turn.makeRotationZ(HINGE.angle * pod.up)).multiply(_scale.makeTranslation(-HINGE.x, 0, 0));
    steel.setMatrixAt(i, _m);
    panes.setMatrixAt(i, _m);
    // The frost goes as the canopy lifts: cracked off it, and gone.
    iceMesh.setMatrixAt(i, here && pod.up < 0.04 ? _m : _gone);
    pod.head.visible = here && pod.up < 0.5;
    const zz = CAPSULES.z[i + 1];
    domes.setMatrixAt(i, here ? _m.makeTranslation(-30.57, 3.27, zz) : _gone);
    halos.setMatrixAt(i, here ? _m.makeTranslation(-30.56, 3.2, zz) : _gone);
    for (const mesh of [steel, panes, iceMesh, domes, halos]) mesh.instanceMatrix.needsUpdate = true;
  };
  pods.forEach((_pod, i) => settle(i));
  await z.kit.pause();
  // The empty one's is a plain green light: ready.
  drumOf(group, 0.12, 0.05, f.black, -30.6, 3.27, zLead, 14).rotation.z = Math.PI / 2;
  slab(group, 0.03, 0.07, 0.07, f.ledGreen, -30.57, 3.27, zLead, 0.004);

  // Cold air spilling out from under them and along the deck.
  const mist = new Vapour(36, 1.2);
  mist.mesh.name = 'mist';
  group.add(mist.mesh);
  kit.noMerge.add(mist.mesh);
  kit.animated.add(mist.mesh.material as THREE.Material);
  kit.ownLight.add(mist.mesh.material as THREE.Material);
  let camera: THREE.Camera | null = null;
  mist.mesh.onBeforeRender = (_r, _s, cam) => {
    camera = cam;
  };
  const tint = new THREE.Color();
  const mistLight = (_x: number, y: number, _z: number, out: THREE.Color) => out.setRGB(0.42 + y * 0.1, 0.58 + y * 0.1, 0.8);
  const rnd = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

  let frosted = 1;
  let puff = 0;
  z.ticks.push((dt, elapsed) => {
    frosted += dt;
    if (frosted > 0.34) {
      frosted = 0;
      frost.paint(iceG, elapsed, motion.reduced);
      iceTex.needsUpdate = true;
    }
    pods.forEach((pod, i) => {
      if (!pod.head.visible) {
        // Thrown back, once they are up.
        blankets.setMatrixAt(i, _m.copy(pod.rest).multiply(_scale.makeTranslation(0.36, 0, 0)).multiply(_turn.makeScale(0.55, 0.5, 1)));
        return;
      }
      // One breath every eight seconds: in over three, out over the rest.
      const k = ((elapsed + i * 3.1) % 8) / 8;
      const breath = k < 0.38 ? THREE.MathUtils.smoothstep(k, 0, 0.38) : 1 - THREE.MathUtils.smoothstep(k, 0.38, 1);
      blankets.setMatrixAt(i, _m.copy(pod.rest).multiply(_scale.makeScale(1, 1 + (motion.reduced ? 0.02 : 0.075 * breath), 1)));
    });
    blankets.instanceMatrix.needsUpdate = true;
    // A lamp that breathes once in four seconds. Never quicker, never off.
    const glow = 0.5 - 0.5 * Math.cos((elapsed / 4) * Math.PI * 2);
    alarm.emissiveIntensity = motion.reduced ? 1.2 : 0.55 + 1.15 * glow;
    halo.color.setScalar(motion.reduced ? 0.6 : 0.3 + 0.6 * glow);
    puff += dt;
    if (puff > 0.42 && camera) {
      puff = 0;
      const zz = CAPSULES.z[Math.floor(Math.random() * 4)];
      mist.add({ x: rnd(-29.4, -28.4), y: rnd(0.12, 0.22), z: zz + (Math.random() < 0.5 ? -1 : 1) * rnd(0.45, 0.6), vx: rnd(0.05, 0.22), vy: 0, vz: rnd(-0.12, 0.12), life: rnd(4, 6.5), from: 0.3, to: rnd(0.9, 1.4), alpha: 0.13, drag: 0.15, lift: -0.004 });
    }
    if (camera) mist.update(dt, camera, mistLight, tint);
  });
  frost.paint(iceG, 0, false);

  await z.kit.pause();
  // ---- the panels, and the same four pictures large at the workstation.
  const vitals = paintVitals();
  const live = new LivePicture(z, SHEET.w, SHEET.h, 4, vitals.paint);
  CREW.forEach((_who, i) => {
    const arm = new THREE.Group();
    arm.position.set(CAPSULES.x - 0.86, 0, CAPSULES.z[i] - 0.8);
    group.add(arm);
    // A post off the head end, two links, and the screen turned to the room.
    rod(arm, V(-0.12, 1.1, 0.2), V(-0.12, 1.72, 0.06), 0.026, f.steelDark, 8);
    drumOf(arm, 0.045, 0.07, f.bright, -0.12, 1.74, 0.06, 12);
    rod(arm, V(-0.12, 1.76, 0.06), V(0.16, 1.98, -0.12), 0.02, f.steel, 8);
    drumOf(arm, 0.04, 0.06, f.bright, 0.16, 1.98, -0.12, 12);
    const head = new THREE.Group();
    head.position.set(0.24, 2.02, -0.12);
    head.rotation.set(0, Math.PI / 2, 0.0);
    arm.add(head);
    slab(head, 0.5, 0.59, 0.045, f.black, 0, 0, -0.03, 0.014);
    slab(head, 0.2, 0.2, 0.05, f.steelDark, 0, 0, -0.07, 0.012);
    slab(head, 0.5, 0.03, 0.03, i === 0 ? f.ledGreen : f.ledAmber, 0, 0.312, -0.03, 0.006);
    live.quad(head, 0.45, 0.45 * (PANEL.h / PANEL.w), 2 + i * 341, 0, PANEL.w, PANEL.h);
    z.props.push({ x0: CAPSULES.x - 1, x1: CAPSULES.x - 0.5, y0: 1.1, y1: 2.3, z0: CAPSULES.z[i] - 1.2, z1: CAPSULES.z[i] - 0.6 });
  });

  await z.kit.pause();
  // ---- the medical workstation, against the after wall, where all of them can be watched from one chair.
  const desk = new THREE.Group();
  slab(desk, 2.9, 0.05, 0.78, pale, 0, 0.765, 0.39, 0.016);
  slab(desk, 2.84, 0.05, 0.7, f.steelDark, 0, 0.72, 0.37, 0.01);
  for (const x of [-1.1, 1.1]) {
    slab(desk, 0.56, 0.62, 0.66, f.enamelDim, x, 0.37, 0.36, 0.018);
    for (let k = 0; k < 3; k++) {
      slab(desk, 0.5, 0.17, 0.02, pale, x, 0.17 + k * 0.19, 0.7, 0.006);
      slab(desk, 0.16, 0.016, 0.03, f.bright, x, 0.21 + k * 0.19, 0.715, 0.004);
    }
    slab(desk, 0.5, 0.06, 0.6, f.black, x, 0.03, 0.34, 0.006);
  }
  slab(desk, 2.7, 1.36, 0.06, f.steelDark, 0, 1.5, 0.03, 0.014);
  const lean = 0.6;
  [-1.5, -0.5, 0.5, 1.5].forEach((k, i) => {
    const head = new THREE.Group();
    const wide = Math.abs(k) > 1;
    head.position.set(k * 0.655, 1.4, wide ? 0.36 : 0.25);
    head.rotation.y = -k * 0.19;
    desk.add(head);
    slab(head, lean + 0.05, lean * (PANEL.h / PANEL.w) + 0.05, 0.05, f.black, 0, 0, -0.03, 0.014);
    rod(head, V(0, 0, -0.05), V(0, 0, wide ? -0.3 : -0.19), 0.035, f.steelDark, 8);
    live.quad(head, lean, lean * (PANEL.h / PANEL.w), 2 + i * 341, 0, PANEL.w, PANEL.h);
  });
  slab(desk, 1.36, 0.24, 0.06, f.black, 0, 2.02, 0.09, 0.012);
  live.quad(desk, 1.28, 1.28 * (92 / 1000), 12, 416, 1000, 92).position.set(0, 2.02, 0.123);
  await z.kit.pause();
  // On it: keys, a mug, a pad of notes, a lamp.
  slab(desk, 0.62, 0.02, 0.2, f.black, -0.02, 0.8, 0.56, 0.006);
  for (let row = 0; row < 4; row++) for (let c = 0; c < 13; c++) block(desk, new THREE.BoxGeometry(0.032, 0.01, 0.032), f.grey, -0.28 + c * 0.043, 0.814, 0.495 + row * 0.042);
  const note = clipboard(kit, 4);
  note.position.set(0.72, 0.79, 0.5);
  note.rotation.y = -0.25;
  desk.add(note);
  const cup = mug(f.ceramic);
  cup.position.set(-0.86, 0.79, 0.5);
  desk.add(cup);
  mount(z, L.s, desk, -25, 0);
  const stoolSeat = chair(kit);
  stand(z, stoolSeat, -22.95, 48.5, -2.5);
  live.finish();

  await z.kit.pause();
  // ---- the diagnostic table under its scanner, inside a curtain rail.
  const T = { x: -23.6, z: 40.55 };
  stand(z, table(z, teal, pale), T.x, T.z, 0);
  scanner(z, T.x, T.z, pale);
  const railY = 2.55;
  const rail = [V(-26.2, railY, r.z0 + 0.2), V(-26.2, railY, 42.4), V(-21.1, railY, 42.4), V(-21.1, railY, r.z0 + 0.2)];
  block(group, piping(rail, 0.02, 0.3, 8), f.bright, 0, 0, 0);
  await z.kit.pause();
  for (const [x, zz] of [[-26.2, 40.2], [-26.2, 42.1], [-23.6, 42.4], [-21.1, 42.1], [-21.1, 40.2]] as const) rod(group, V(x, railY, zz), V(x, r.height, zz), 0.009, f.steelDark, 6);
  block(group, hangingCloth(V(-21.1, 0, r.z0 + 0.22), V(-21.1, 0, 39.5), railY - 0.05, 0.34, 7, 0.085), teal, 0, 0, 0);
  block(group, hangingCloth(V(-26.2, 0, r.z0 + 0.22), V(-26.2, 0, 38.9), railY - 0.05, 0.34, 4, 0.08), teal, 0, 0, 0);
  z.props.push({ x0: -21.2, x1: -21, y0: 0.3, y1: 2.5, z0: 38.3, z1: 39.5 }, { x0: -26.3, x1: -26.1, y0: 0.3, y1: 2.5, z0: 38.3, z1: 38.9 });
  const trolley = cart(kit, pale, 0.68, 0.44);
  slab(trolley, 0.2, 0.05, 0.13, f.bright, -0.16, 0.845, 0.06, 0.02);
  for (const [x, zz, h, mat] of [[0.08, -0.08, 0.13, f.teal], [0.17, -0.1, 0.1, f.enamel], [0.25, -0.06, 0.15, f.wire.B], [0.12, 0.08, 0.08, f.enamel]] as const) {
    drumOf(trolley, 0.03, h, mat, x, 0.82 + h / 2, zz, 10);
    drumOf(trolley, 0.014, 0.03, f.black, x, 0.82 + h + 0.012, zz, 8);
  }
  await z.kit.pause();
  for (let i = 0; i < 3; i++) slab(trolley, 0.2, 0.028, 0.16, f.pillow, -0.16, 0.25 + i * 0.03, -0.02, 0.008);
  slab(trolley, 0.22, 0.1, 0.13, f.enamel, 0.16, 0.285, 0, 0.01);
  stand(z, trolley, -21.95, 41.7, 0.35);

  await z.kit.pause();
  // ---- the forward wall: the scan on its light box over the table, and somewhere to wash.
  const box = new THREE.Group();
  slab(box, 1.34, 0.86, 0.07, f.steelDark, 0, 0, 0.035, 0.014);
  const scan = stillScreen(s, 'med:scan', 1.24, 0.76, 320, paintScan);
  scan.position.z = 0.0725;
  box.add(scan);
  mount(z, L.n, box, T.x, 1.95, { ghost: true, bare: true });
  mount(z, L.n, washStand(z, pale), -19.35, 0);
  const waste = bin(kit, pale, f.amber);
  const wasteSign = lettering(s, t('sign.med.waste'), 0.035, { color: 0x22252a, opacity: 0.9, plain: true });
  wasteSign.position.set(0, 0.42, 0.163);
  waste.add(wasteSign);
  stand(z, waste, -17.95, 38.42, 0);

  await z.kit.pause();
  // ---- the after wall: glass-fronted cabinets, then oxygen.
  mount(z, L.s, medicines(z, 1.25, 11, pale), -21.55, 0);
  mount(z, L.s, medicines(z, 1.25, 23, pale), -20.22, 0);
  const supplies = lettering(s, t('sign.med.supplies'), 0.075, { opacity: 0.8 });
  onWall(z, L.s, supplies, -20.9, 2.35, 0.036);
  mount(z, L.s, bottleRack(kit, 4, t('sign.med.oxygen'), f.enamel), -18.5, 0, { out: 0.22 });

  // ---- standing about: a drip stand by the table, and the ward's own console on its castors.
  const drip = new THREE.Group();
  await z.kit.pause();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    rod(drip, V(0, 0.07, 0), V(Math.cos(a) * 0.27, 0.06, Math.sin(a) * 0.27), 0.013, f.bright, 6);
    drumOf(drip, 0.03, 0.03, f.rubber, Math.cos(a) * 0.27, 0.03, Math.sin(a) * 0.27, 8);
  }
  rod(drip, V(0, 0.06, 0), V(0, 1.95, 0), 0.013, f.bright, 8);
  rod(drip, V(-0.14, 1.95, 0), V(0.14, 1.95, 0), 0.009, f.bright, 6);
  slab(drip, 0.13, 0.22, 0.05, f.enamel, -0.12, 1.79, 0, 0.02);
  slab(drip, 0.12, 0.16, 0.09, pale, 0.02, 1.2, 0.05, 0.014);
  slab(drip, 0.08, 0.05, 0.004, f.ledGreen, 0.02, 1.22, 0.097, 0.001);
  block(drip, cable([V(-0.12, 1.68, 0), V(-0.05, 1.42, 0.05), V(0.02, 1.29, 0.05)], 0.005, 5, 3), f.pillow, 0, 0, 0);
  stand(z, drip, -22.15, 39.35, 0.4, { bare: true });
  await z.kit.pause();
  const ward = new THREE.Group();
  slab(ward, 0.62, 0.84, 0.54, pale, 0, 0.52, 0, 0.04);
  slab(ward, 0.66, 0.05, 0.58, f.steelDark, 0, 0.96, 0, 0.014);
  for (let i = 0; i < 3; i++) {
    slab(ward, 0.54, 0.2, 0.02, f.enamelDim, 0, 0.27 + i * 0.235, 0.275, 0.008);
    slab(ward, 0.2, 0.018, 0.03, f.bright, 0, 0.32 + i * 0.235, 0.295, 0.005);
  }
  for (const x of [-0.24, 0.24]) for (const zz of [-0.2, 0.2]) block(ward, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10).rotateZ(Math.PI / 2), f.rubber, x, 0.05, zz);
  const pic = stillScreen(s, 'med:wave', 0.42, 0.28, 192, (g, w, h) => {
    screenGround(g, w, h, '#6fd0c0');
    g.strokeStyle = '#6fd0c0';
    g.lineWidth = 2;
    for (let row = 0; row < 3; row++) {
      g.beginPath();
      for (let x = 12; x < w - 12; x += 3) {
        const y = h * (0.24 + row * 0.26) + Math.sin(x * (0.09 + row * 0.05)) * (9 - row * 2) * (row === 1 ? Math.max(0.2, Math.sin(x * 0.021)) : 1);
        if (x === 12) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
  });
  slab(ward, 0.48, 0.34, 0.05, f.black, 0, 1.3, -0.08, 0.014).rotation.x = -0.16;
  pic.position.set(0, 1.304, -0.0525);
  pic.rotation.x = -0.16;
  ward.add(pic);
  rod(ward, V(0, 0.96, -0.1), V(0, 1.2, -0.1), 0.03, f.steelDark, 8);
  rod(ward, V(-0.26, 0.86, 0.34), V(0.26, 0.86, 0.34), 0.016, f.bright, 8);
  await z.kit.pause();
  for (const x of [-0.24, 0.24]) rod(ward, V(x, 0.86, 0.26), V(x, 0.86, 0.34), 0.012, f.bright, 6);
  stand(z, ward, -22.5, 46.4, -0.7);

  await z.kit.pause();
  // ---- by the door: the heart kit, and a stretcher clipped to the wall.
  mount(z, L.e, heartKit(z), 41.75, 1.45, { ghost: true, bare: true });
  const heart = lettering(s, t('sign.med.defib'), 0.06, { opacity: 0.85 });
  onWall(z, L.e, heart, 41.75, 1.98, 0.036);
  mount(z, L.e, stretcher(z), 47.4, 1.25, { ghost: true, bare: true });
  for (const [w, a] of [[L.n, -28.4], [L.n, -26.9], [L.s, -28.4]] as const) wash(z, w, a, 1.9, 2.2, 2.2, 0x7ab8ff, 0.14);
  for (const [w, a, len] of [[L.n, -19.35, 1.4], [L.s, -20.9, 2.4], [L.s, -25, 2.4]] as const) mount(z, w, stripLamp(kit, len, f.lensCool), a, 2.66, { ghost: true, bare: true });
  await z.kit.pause();
  for (const [w, a, len] of [[L.n, -19.35, 1.9], [L.s, -20.9, 3.0], [L.s, -25, 3.0]] as const) onWall(z, w, paintedLight(s, 'cone', len, 1.7, 0xdcecff, 0.26), a, 1.78, 0.045);
  // Lines on the floor from the door, as a ward has them: teal to the table, blue to the pods, amber to the desk.
  const line = (mat: THREE.Material, pts: [number, number][]) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [[ax, az], [bx, bz]] = [pts[i], pts[i + 1]];
      const long = Math.abs(bx - ax) + Math.abs(bz - az) + 0.07;
      block(group, new THREE.PlaneGeometry(ax === bx ? 0.07 : long, ax === bx ? long : 0.07).rotateX(-Math.PI / 2), mat, (ax + bx) / 2, 0.0085, (az + bz) / 2).castShadow = false;
    }
  };
  line(teal, [[-17.9, 43.72], [-20.6, 43.72], [-20.6, 42.75], [-23.6, 42.75], [-23.6, 41.4]]);
  line(f.wire.B, [[-17.9, 44], [-27.25, 44]]);
  line(f.amber, [[-17.9, 44.28], [-25, 44.28], [-25, 48.2]]);
  await z.kit.pause();
  // The way in, read as you walk at the capsules.
  onDeck(z, decal(s, 'med:cross', 0.9, 0.9, 96, 96, (g, w, h) => {
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.fillRect(w * 0.38, h * 0.12, w * 0.24, h * 0.76);
    g.fillRect(w * 0.12, h * 0.38, w * 0.76, h * 0.24);
  }, 0xc9d3d6, 0.5), -18.7, 45.35, 0, 0.014);

  // ---- what E does here.
  const targets = CREW.map((who, i) =>
    use(z, `med-${who}`, V(CAPSULES.x + 0.05, 1.1, CAPSULES.z[i]), [2.5, 1.9, 1.35], {
      prompt: 'prompt.med.pod',
      range: 2.7,
      lines: [`orion.med.${who}`],
      again: who === 'lead' ? undefined : { group: 'pods', line: 'orion.med.again' },
      press: () => {},
    }),
  );
  use(z, 'med-table', V(T.x, 0.9, T.z), [2.1, 0.7, 0.9], { prompt: 'prompt.med.table', settle: seat(-24.35, T.z, 1.5, Math.PI / 2, [-25.45, 41.3], { pitch: -0.06 }) });
  await z.kit.pause();
  // Leaning in until the four of them fill the view.
  use(z, 'med-station', V(-25, 1.35, 49.6), [2.6, 1.3, 0.5], { prompt: 'prompt.med.station', range: 2.4, settle: seat(-25, 48.26, 1.45, Math.PI, [-25, 48.05], { reach: 0.6 }) });

  return {
    setPod(who, state) {
      const i = SLEEPERS.indexOf(who);
      pods[i].state = state;
      pods[i].up = state === 'awake' ? 1 : 0;
      settle(i);
      vitals.set(who, state);
      const u = targets[i + 1];
      u.lines = [state === 'awake' ? 'orion.med.empty' : `orion.med.${who}`];
      u.again = state === 'awake' ? undefined : { group: 'pods', line: 'orion.med.again' };
    },
    open(who, k) {
      const i = SLEEPERS.indexOf(who);
      pods[i].up = k;
      settle(i);
    },
    bed: (who) => pods[SLEEPERS.indexOf(who)].rest,
    target: (who) => targets[CREW.indexOf(who)].target,
  };
}

const _m = new THREE.Matrix4();
const _scale = new THREE.Matrix4();
const _turn = new THREE.Matrix4();
const _gone = new THREE.Matrix4().makeScale(0, 0, 0);

/** The four pods' readouts and the clock, on one canvas. What does not move is drawn once for each state and kept. */
function paintVitals(): { paint: (g: CanvasRenderingContext2D, seconds: number) => void; set: (who: Sleeper, state: PodState) => void } {
  const states: Record<Sleeper, PodState> = { quill: 'critical', carrow: 'critical', mbeki: 'critical' };
  const still = document.createElement('canvas');
  still.width = SHEET.w;
  still.height = SHEET.h;
  const g = still.getContext('2d', PAINT_CONTEXT)!;
  g.fillStyle = '#02070a';
  g.fillRect(0, 0, SHEET.w, SHEET.h);
  const CALM = '#6fd0c0';
  const RED = '#ff5f52';
  const AMBER = '#f0b040';
  const draw = (who: (typeof CREW)[number], i: number): void => {
    const x = 2 + i * 341;
    const { w, h } = PANEL;
    const up = who === 'lead' || states[who] === 'awake';
    g.save();
    g.translate(x, 0);
    g.fillStyle = '#02070a';
    g.fillRect(0, 0, w, h);
    screenGround(g, w, h, up ? CALM : '#7fb4d8');
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    const text = (words: string, px: number, tx: number, ty: number, colour: string, align: CanvasTextAlign = 'left') => {
      g.fillStyle = colour;
      g.textAlign = align;
      g.font = `700 ${px}px Rajdhani, sans-serif`;
      while (g.measureText(words).width > w - 36 && px > 12) g.font = `700 ${--px}px Rajdhani, sans-serif`;
      g.fillText(words, tx, ty);
    };
    text(t(`sign.med.${who}`), 30, 18, 32, '#e6f2f6');
    g.fillStyle = '#7fb4d8';
    g.fillRect(18, 54, w - 36, 2);
    if (up) {
      text(`${t('med.occupant')}:`, 24, 18, 88, CALM);
      text(t(who === 'lead' ? 'med.none' : 'med.awake'), 40, 18, 128, '#e6f2f6');
      // The outline of nobody.
      g.strokeStyle = 'rgba(111,208,192,0.5)';
      g.lineWidth = 3;
      g.setLineDash([8, 7]);
      g.beginPath();
      g.arc(w / 2, 196, 22, 0, Math.PI * 2);
      g.moveTo(w / 2 - 46, 318);
      g.bezierCurveTo(w / 2 - 50, 226, w / 2 + 50, 226, w / 2 + 46, 318);
      g.stroke();
      g.setLineDash([]);
      text(t('med.ready'), 28, w / 2, 366, CALM, 'center');
    } else {
      const v = VITALS[who];
      const thaw = states[who] === 'thawing';
      text(t('med.pulse'), 18, 18, 76, '#7fb4d8');
      g.strokeStyle = 'rgba(127,180,216,0.35)';
      g.lineWidth = 1;
      g.strokeRect(18, 88, w - 36, 78);
      text(t('med.temp'), 20, 18, 190, '#7fb4d8');
      text(v.temp, 34, w - 18, 192, '#bfe0ff', 'right');
      g.fillStyle = thaw ? 'rgba(240,176,64,0.2)' : 'rgba(255,70,56,0.2)';
      g.fillRect(12, 214, w - 24, 44);
      text(`${t('med.condition')}: ${t(thaw ? 'med.thawing' : 'med.critical')}`, 30, w / 2, 237, thaw ? AMBER : RED, 'center');
      text(t('med.damaged'), 24, w / 2, 282, AMBER, 'center');
      text(t('med.reserve'), 20, 18, 312, '#7fb4d8');
      text(`${v.reserve} %`, 24, w - 18, 312, AMBER, 'right');
      g.strokeStyle = '#7fb4d8';
      g.lineWidth = 2;
      g.strokeRect(18, 326, w - 36, 22);
      g.fillStyle = AMBER;
      const cells = 20;
      for (let k = 0; k < Math.round((cells * v.reserve) / 100); k++) g.fillRect(22 + k * ((w - 44) / cells), 330, (w - 44) / cells - 3, 14);
      text(t('med.shut'), 28, w / 2, 378, '#e6f2f6', 'center');
    }
    g.restore();
  };
  CREW.forEach(draw);
  g.fillStyle = '#04141a';
  g.fillRect(12, 416, 1000, 92);
  g.strokeStyle = CALM;
  g.lineWidth = 3;
  g.strokeRect(15, 419, 994, 86);
  g.fillStyle = CALM;
  g.font = '700 46px Rajdhani, sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(t('med.clock'), 48, 464);

  /** One slow heartbeat, 0 to 1 through it: a small rise, the beat, a small one after. */
  const beat = (k: number): number => 0.09 * Math.exp(-(((k - 0.12) / 0.025) ** 2)) - 0.14 * Math.exp(-(((k - 0.185) / 0.009) ** 2)) + Math.exp(-(((k - 0.205) / 0.011) ** 2)) - 0.24 * Math.exp(-(((k - 0.228) / 0.01) ** 2)) + 0.17 * Math.exp(-(((k - 0.36) / 0.04) ** 2));
  const paint = (out: CanvasRenderingContext2D, seconds: number): void => {
    out.drawImage(still, 0, 0);
    const WINDOW = 7;
    CREW.forEach((who, i) => {
      if (who === 'lead' || states[who] === 'awake') return;
      const v = VITALS[who];
      const x0 = 2 + i * 341 + 20;
      const w = PANEL.w - 40;
      // The trace is written left to right and starts over; what is left of the last pass fades out ahead of the pen.
      const now = (seconds + v.off) % WINDOW;
      out.lineWidth = 2.5;
      out.lineJoin = 'round';
      for (const [from, to, colour] of [[0, now, '#bfe6ff'], [now + 0.5, WINDOW, 'rgba(127,180,216,0.4)']] as const) {
        out.strokeStyle = colour;
        out.beginPath();
        let begun = false;
        for (let s = from; s < to; s += 0.022) {
          const at = s <= now ? seconds + v.off - now + s : seconds + v.off - now + s - WINDOW;
          const y = 138 - 40 * beat((((at / v.beat) % 1) + 1) % 1);
          if (begun) out.lineTo(x0 + (s / WINDOW) * w, y);
          else out.moveTo(x0 + (s / WINDOW) * w, y);
          begun = true;
        }
        out.stroke();
      }
    });
    // Ship time runs on from where it stood when the power came back.
    const T = 11 * 3600 + 41 * 60 + Math.floor(seconds);
    const two = (n: number) => String(n).padStart(2, '0');
    out.fillStyle = '#d8fff4';
    out.font = '700 60px Rajdhani, sans-serif';
    out.textAlign = 'right';
    out.textBaseline = 'middle';
    out.fillText(`23 · ${two(Math.floor(T / 3600) % 24)}:${two(Math.floor(T / 60) % 60)}:${two(T % 60)}`, 976, 466);
  };
  return {
    paint,
    set(who, state) {
      if (states[who] === state) return;
      states[who] = state;
      draw(who, CREW.indexOf(who));
    },
  };
}

/** A body scan: an outline standing in a grid, sliced and measured. */
function paintScan(g: CanvasRenderingContext2D, w: number, h: number): void {
  screenGround(g, w, h, '#6fb8d8');
  g.strokeStyle = 'rgba(111,184,216,0.2)';
  g.lineWidth = 1;
  for (let x = 16; x < w; x += 16) g.strokeRect(x, 8, 0.01, h - 16);
  for (let y = 16; y < h; y += 16) g.strokeRect(8, y, w - 16, 0.01);
  const body = (cx: number, k: number, colour: string) => {
    g.strokeStyle = colour;
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(cx, h * 0.18, 9 * k, 11, 0, 0, Math.PI * 2);
    g.moveTo(cx - 20 * k, h * 0.88);
    g.bezierCurveTo(cx - 14 * k, h * 0.6, cx - 26 * k, h * 0.42, cx - 20 * k, h * 0.3);
    g.bezierCurveTo(cx - 10 * k, h * 0.25, cx + 10 * k, h * 0.25, cx + 20 * k, h * 0.3);
    g.bezierCurveTo(cx + 26 * k, h * 0.42, cx + 14 * k, h * 0.6, cx + 20 * k, h * 0.88);
    g.moveTo(cx, h * 0.52);
    g.lineTo(cx, h * 0.88);
    g.stroke();
  };
  body(w * 0.24, 1, '#9fdcf0');
  body(w * 0.5, 0.6, '#9fdcf0');
  g.fillStyle = '#9fdcf0';
  for (let i = 0; i < 6; i++) {
    g.globalAlpha = 0.8;
    g.fillRect(w * 0.68, h * (0.2 + i * 0.11), w * (0.08 + ((i * 37) % 13) / 90), 4);
    g.globalAlpha = 0.3;
    g.fillRect(w * 0.68, h * (0.2 + i * 0.11) + 7, w * 0.24, 2);
  }
  g.globalAlpha = 1;
}

/** The table: a padded top on a column, a paper sheet run down it, rails, a step. Head to -X. */
function table(z: ZoneBuild, pad: THREE.MeshStandardMaterial, shell: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { f } = z.kit;
  slab(g, 1.1, 0.08, 0.62, f.black, 0, 0.04, 0, 0.02);
  slab(g, 0.52, 0.5, 0.36, f.steelDark, 0, 0.33, 0, 0.04);
  slab(g, 0.36, 0.2, 0.28, f.bright, 0, 0.64, 0, 0.02);
  slab(g, 2.06, 0.08, 0.76, shell, 0, 0.76, 0, 0.025);
  slab(g, 0.52, 0.09, 0.7, pad, -0.76, 0.86, 0, 0.03).rotation.z = 0.14;
  slab(g, 0.72, 0.09, 0.7, pad, -0.12, 0.84, 0, 0.03);
  slab(g, 0.76, 0.09, 0.7, pad, 0.64, 0.84, 0, 0.03);
  block(g, chamferBox(1.9, 0.008, 0.44, 0.002), f.paper, 0.06, 0.892, 0);
  drumOf(g, 0.055, 0.5, f.paper, 1.08, 0.82, 0, 12).rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    rod(g, V(-0.4, 0.98, side * 0.41), V(0.5, 0.98, side * 0.41), 0.016, f.bright, 8);
    for (const x of [-0.36, 0.46]) rod(g, V(x, 0.78, side * 0.41), V(x, 0.98, side * 0.41), 0.014, f.bright, 6);
    slab(g, 1.7, 0.02, 0.014, f.amber, 0, 0.76, side * 0.386, 0.004);
  }
  slab(g, 0.5, 0.05, 0.28, f.grey, -0.1, 0.24, 0.52, 0.012);
  slab(g, 0.42, 0.18, 0.05, f.steelDark, -0.1, 0.12, 0.52, 0.01);
  return g;
}

/** The scanner over it: a column from the ceiling, two jointed links, and a wide lamp of a head. */
function scanner(z: ZoneBuild, x: number, zz: number, shell: THREE.MeshStandardMaterial): void {
  const { group: g, kit } = z;
  const { f, s } = kit;
  const H = z.zone.height;
  const top = V(x + 1.35, 3.5, zz - 1.35);
  const elbow = V(x + 0.55, 3.42, zz - 0.95);
  const wrist = V(x - 0.15, 2.62, zz - 0.1);
  slab(g, 0.62, 0.08, 0.62, f.steelDark, top.x, H - 0.04, top.z, 0.02);
  drumOf(g, 0.085, H - 3.5, shell, top.x, (H + 3.5) / 2, top.z, 14);
  drumOf(g, 0.14, 0.24, f.steelDark, top.x, 3.5, top.z, 16);
  drumOf(g, 0.145, 0.03, f.amber, top.x, 3.56, top.z, 16);
  for (const dy of [-0.05, 0.05]) rod(g, top.clone().add(V(0, dy, 0)), elbow.clone().add(V(0, dy, 0)), 0.034, shell, 8);
  drumOf(g, 0.1, 0.26, f.steelDark, elbow.x, elbow.y, elbow.z, 14);
  for (const d of [-0.05, 0.05]) rod(g, elbow.clone().add(V(d, 0, -d)), wrist.clone().add(V(d, 0.12, -d)), 0.028, shell, 8);
  block(g, cable([top.clone().add(V(0.08, 0.1, 0)), V((top.x + elbow.x) / 2, 3.16, (top.z + elbow.z) / 2 + 0.12), elbow.clone().add(V(0.05, 0.05, 0.08)), V((elbow.x + wrist.x) / 2 + 0.12, 2.86, (elbow.z + wrist.z) / 2 + 0.1), wrist.clone().add(V(0.05, 0.1, 0))], 0.017, 6, 4), f.rubber, 0, 0, 0);
  // The head: a shallow dish of light in a heavy ring, with a grip on each side and a small screen of its own.
  const head = new THREE.Group();
  head.position.copy(wrist);
  head.rotation.set(0.1, 0.4, 0.12);
  g.add(head);
  drumOf(head, 0.09, 0.16, f.steelDark, 0, 0.1, 0, 14);
  drumOf(head, 0.4, 0.09, shell, 0, -0.02, 0, 28, 0.3);
  block(head, new THREE.TorusGeometry(0.395, 0.035, 8, 28).rotateX(Math.PI / 2), f.steelDark, 0, -0.06, 0);
  drumOf(head, 0.34, 0.012, f.lensCool, 0, -0.076, 0, 28);
  for (const a of [0.6, 2.7, 4.8]) block(head, new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), f.black, Math.cos(a) * 0.2, -0.084, Math.sin(a) * 0.2);
  for (const side of [-1, 1]) {
    rod(head, V(side * 0.42, -0.03, -0.1), V(side * 0.42, -0.03, 0.1), 0.018, f.rubber, 8);
    for (const dz of [-0.1, 0.1]) rod(head, V(side * 0.36, -0.03, dz), V(side * 0.42, -0.03, dz), 0.012, f.bright, 6);
  }
  const beam = paintedLight(s, 'pool', 1.7, 1.2, 0xdff0ff, 0.42);
  beam.rotation.set(-Math.PI / 2, 0, 0);
  beam.position.set(x - 0.1, 0.9, zz);
  g.add(beam);
  z.props.push({ x0: x - 0.6, x1: x + 1.5, y0: 2.4, y1: H, z0: zz - 1.5, z1: zz + 0.4 });
}

/** A cabinet with glass doors and labelled bins behind them. */
function medicines(z: ZoneBuild, w: number, seed: number, shell: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { f, s, glass } = z.kit;
  const H = 2.05;
  const D = 0.42;
  slab(g, w, H - 0.12, 0.03, shell, 0, H / 2 + 0.05, 0.02, 0.006);
  for (const side of [-1, 1]) slab(g, 0.04, H - 0.1, D, shell, side * (w / 2 - 0.02), H / 2 + 0.05, D / 2, 0.01);
  slab(g, w, 0.05, D + 0.02, shell, 0, H - 0.01, D / 2, 0.014);
  slab(g, w - 0.06, 0.1, D - 0.06, f.black, 0, 0.05, D / 2 - 0.02, 0.006);
  slab(g, w - 0.04, 0.6, 0.03, shell, 0, 0.42, D - 0.01, 0.01);
  for (const side of [-1, 1]) slab(g, 0.02, 0.3, 0.03, f.bright, side * 0.05, 0.5, D + 0.02, 0.005);
  slab(g, 0.012, 0.58, 0.008, f.steelDark, 0, 0.42, D + 0.006, 0.002);
  const colours = [f.teal, f.enamel, f.wire.B, f.enamelDim, f.bone, f.clothSand];
  let n = seed;
  for (let i = 0; i < 4; i++) {
    const y = 0.76 + i * 0.32;
    slab(g, w - 0.08, 0.02, D - 0.06, f.steelDark, 0, y, D / 2, 0.004);
    for (let x = -w / 2 + 0.15; x < w / 2 - 0.1; x += 0.2) {
      n = (n * 73 + 41) % 997;
      const kind = n % 3;
      const mat = colours[n % colours.length];
      if (kind < 2) {
        // A bin, its label on the front.
        slab(g, 0.17, 0.15, 0.26, mat, x, y + 0.086, D / 2 - 0.02, 0.012);
        slab(g, 0.1, 0.045, 0.004, f.paper, x, y + 0.1, D / 2 + 0.112, 0.001);
        slab(g, 0.06, 0.012, 0.003, f.black, x - 0.01, y + 0.106, D / 2 + 0.115, 0.001);
      } else {
        for (const [dx, h] of [[-0.05, 0.15], [0.02, 0.12], [0.075, 0.17]] as const) {
          drumOf(g, 0.028, h, mat, x + dx, y + 0.01 + h / 2, D / 2 + 0.04, 8);
          drumOf(g, 0.016, 0.03, f.enamel, x + dx, y + 0.02 + h, D / 2 + 0.04, 6);
        }
      }
    }
  }
  slab(g, w - 0.1, 0.014, 0.02, f.lensCool, 0, H - 0.05, D - 0.05, 0.003);
  for (const side of [-1, 1]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w / 2 - 0.05, H - 0.86), glass);
    pane.position.set((side * w) / 4, 1.39, D - 0.004);
    pane.renderOrder = 3;
    g.add(pane);
    for (const [px, ph, pw] of [[side * 0.02, H - 0.8, 0.028], [side * (w / 2 - 0.035), H - 0.8, 0.028]] as const) slab(g, pw, ph, 0.024, f.steel, px, 1.39, D, 0.006);
    for (const y of [0.76, 2.0]) slab(g, w / 2 - 0.03, 0.028, 0.024, f.steel, (side * w) / 4, y, D, 0.006);
  }
  const inside = paintedLight(s, 'bar', w, 1.1, 0xdcecff, 0.2);
  inside.position.set(0, 1.6, D - 0.2);
  g.add(inside);
  return g;
}

/** A counter with a basin, a tap, soap and a mirror. */
function washStand(z: ZoneBuild, shell: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { f, s } = z.kit;
  slab(g, 1.7, 0.74, 0.5, shell, 0, 0.47, 0.26, 0.02);
  slab(g, 1.64, 0.1, 0.44, f.black, 0, 0.05, 0.24, 0.006);
  slab(g, 1.76, 0.05, 0.56, f.enamel, 0, 0.865, 0.28, 0.014);
  for (const x of [-0.42, 0.42]) {
    slab(g, 0.78, 0.62, 0.02, f.enamelDim, x, 0.47, 0.515, 0.008);
    slab(g, 0.02, 0.2, 0.03, f.bright, x + (x < 0 ? 0.32 : -0.32), 0.6, 0.535, 0.005);
  }
  // The basin: a dark well with a bright rim.
  slab(g, 0.56, 0.012, 0.36, f.bright, -0.2, 0.893, 0.28, 0.005);
  slab(g, 0.5, 0.01, 0.3, f.steelDark, -0.2, 0.897, 0.28, 0.003);
  drumOf(g, 0.024, 0.012, f.black, -0.2, 0.904, 0.28, 10);
  block(g, piping([V(-0.2, 0.89, 0.08), V(-0.2, 1.16, 0.08), V(-0.2, 1.16, 0.26), V(-0.2, 1.1, 0.26)], 0.014, 0.06, 8), f.bright, 0, 0, 0);
  for (const dx of [-0.09, 0.09]) slab(g, 0.05, 0.03, 0.02, dx < 0 ? f.wire.B : f.wire.R, -0.2 + dx, 0.93, 0.08, 0.006);
  // Soap, and gloves in three sizes.
  for (const [x, mat] of [[0.34, f.teal], [0.46, f.enamel]] as const) {
    slab(g, 0.09, 0.2, 0.09, mat, x, 1.25, 0.06, 0.016);
    slab(g, 0.05, 0.03, 0.07, f.black, x, 1.14, 0.08, 0.008);
  }
  for (let i = 0; i < 3; i++) slab(g, 0.24, 0.1, 0.13, [f.enamel, f.teal, f.wire.B][i], 0.72, 1.12 + i * 0.12, 0.075, 0.008);
  slab(g, 0.9, 0.66, 0.02, f.steelDark, -0.2, 1.62, 0.012, 0.006);
  const mirror = block(g, new THREE.PlaneGeometry(0.84, 0.6), finish(0x8fa0aa, 0.42, 0.7), -0.2, 1.62, 0.0235);
  mirror.castShadow = false;
  const words = lettering(s, t('sign.med.wash'), 0.045, { opacity: 0.85 });
  words.position.set(-0.2, 2.03, 0.022);
  g.add(words);
  slab(g, 0.3, 0.05, 0.22, f.pillow, 0.62, 0.915, 0.3, 0.014);
  return g;
}

/** The heart-starter in its case on the wall. */
function heartKit(z: ZoneBuild): THREE.Group {
  const g = new THREE.Group();
  const { f, s } = z.kit;
  slab(g, 0.52, 0.62, 0.05, f.steelDark, 0, 0, 0.025, 0.012);
  slab(g, 0.44, 0.44, 0.16, f.amber, 0, -0.03, 0.12, 0.03);
  slab(g, 0.36, 0.3, 0.02, f.enamel, 0, -0.03, 0.205, 0.008);
  const mark = print(s, 'med:heart', 0.22, 0.22, 96, (c, w, h) => {
    c.fillStyle = '#c3c9cc';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#b0322a';
    c.beginPath();
    c.moveTo(w / 2, h * 0.86);
    c.bezierCurveTo(-w * 0.1, h * 0.42, w * 0.2, h * 0.04, w / 2, h * 0.32);
    c.bezierCurveTo(w * 0.8, h * 0.04, w * 1.1, h * 0.42, w / 2, h * 0.86);
    c.fill();
    c.fillStyle = '#f2f4f4';
    c.beginPath();
    for (const [i, [x, y]] of [[0.56, 0.24], [0.4, 0.52], [0.5, 0.52], [0.43, 0.76], [0.62, 0.44], [0.51, 0.44]].entries()) (i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h));
    c.fill();
  });
  mark.position.set(0, -0.03, 0.2165);
  g.add(mark);
  rod(g, V(-0.09, 0.2, 0.13), V(0.09, 0.2, 0.13), 0.014, f.black, 8);
  for (const x of [-0.15, 0.15]) slab(g, 0.05, 0.07, 0.03, f.bright, x, 0.16, 0.2, 0.006);
  slab(g, 0.03, 0.03, 0.02, f.ledGreen, 0.2, 0.25, 0.056, 0.004);
  return g;
}

/** A folding stretcher clipped to the wall along its length, its straps done up. */
function stretcher(z: ZoneBuild): THREE.Group {
  const g = new THREE.Group();
  const { f } = z.kit;
  for (const y of [-0.24, 0.24]) {
    rod(g, V(-1.05, y, 0.12), V(1.05, y, 0.12), 0.022, f.bright, 8);
    for (const x of [-1.05, 1.05]) rod(g, V(x, y, 0.12), V(x + Math.sign(x) * 0.12, y, 0.12), 0.026, f.rubber, 8);
  }
  slab(g, 1.84, 0.44, 0.035, f.clothRust, 0, 0, 0.115, 0.012);
  for (const x of [-0.55, 0.1, 0.65]) {
    slab(g, 0.06, 0.5, 0.045, f.black, x, 0, 0.12, 0.008);
    slab(g, 0.08, 0.05, 0.02, f.bright, x, 0.02, 0.15, 0.005);
  }
  for (const x of [-0.82, 0.86]) {
    slab(g, 0.09, 0.6, 0.03, f.steelDark, x, 0, 0.02, 0.006);
    for (const y of [-0.24, 0.24]) slab(g, 0.09, 0.07, 0.13, f.steelDark, x, y, 0.08, 0.012);
  }
  return g;
}

