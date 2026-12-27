import * as THREE from 'three';
import { MANIFOLD, RUN_SPOTS, SUIT_LOCKER, WORKBENCH, ZONES, portal } from '../interior/shipLayout';
import type { RunSpot, ZoneId } from '../interior/shipLayout';
import { Fused, bar, chamferBox, fusedMaterial, lettering, paintedLight, piping } from '../interior/fittings';
import { drumOf, rod, slab } from '../interior/furniture';
import { aimTarget, block, box3, screen } from '../interior/zoneKit';
import type { Fixture, Screen, ShipKit, ZoneBuild } from '../interior/zoneKit';
import { SKIN } from '../interior/zoneShell';
import { Vapour } from './engine/vapour';
import { signalAt } from './roundTable';
import { V } from './rooms/common';
import type { LogId } from '../../content/logs';
import { t } from '../../content/strings';
import { motion } from '../../motion';

/**
 * What the story needs of the ship that is nobody's furniture (DECISIONS D-64): the coolant manifold, the
 * places that break in the run and how they look broken, the bulkheads that drop in the prologue, the small
 * screens with the time on them, and the datapads. Built with the zones they stand in and batched with them,
 * except for what moves.
 */
export interface Spot {
  /** What the crosshair finds, and where it is. */
  target: THREE.Object3D;
  anchor: THREE.Vector3;
}

/** One of the things that breaks. */
export interface Broken extends Spot {
  /** 0 whole, 1 as bad as it gets. */
  set(k: number): void;
}

export type BulkheadId = 'fore' | 'watch' | 'aft' | 'electrical' | 'port' | 'spine';

export interface Bulkheads {
  /** Drops one, or draws it back up; `now` with no fall. Resolves nothing: listen for `onSlam`. */
  drop(id: BulkheadId, now?: boolean): void;
  /** Draws them all up, out of sight: as the ship is for all but a minute of the game. */
  clear(): void;
  onSlam: ((id: BulkheadId) => void) | null;
}

export interface Pad {
  id: LogId;
  target: THREE.Object3D;
  at: THREE.Vector3;
  zone: ZoneId;
}

export interface StoryPieces {
  manifold: Spot & { mended(on: boolean): void };
  bench: Spot;
  suit: Spot;
  broken: Record<RunSpot, Broken>;
  bulkheads: Bulkheads;
  /** The little screens along the way forward: dark, or the signal and the time. */
  clocks(on: boolean): void;
  pads: Pad[];
  /** Which pads are there to be picked up. */
  showPads(there: (id: LogId) => boolean): void;
  /** What is in no one room: for the scene to add. */
  loose: THREE.Object3D[];
  /** Whether the player is in Electrical: the lever by its door is on a wall nobody sees from outside it. */
  near(electrical: boolean): void;
  /** Once a frame: the bulkheads falling, and the pads' slow pulse. */
  update(dt: number, elapsed: number): void;
}

/** The datapads: which room each is in, where it is let fall from onto whatever is there, and which way it lies. */
const PADS: { id: LogId; zone: ZoneId; x: number; y: number; z: number; yaw: number }[] = [
  { id: 'tape', zone: 'electrical', x: -28.55, y: 1.3, z: 24.6, yaw: 0.5 },
  { id: 'grammar', zone: 'comms', x: -39.95, y: 1.4, z: 1.9, yaw: 1.2 },
  { id: 'manifest', zone: 'survey', x: 4.95, y: 1.6, z: 27.7, yaw: -0.6 },
  { id: 'drawing', zone: 'crewQuarters', x: -36.3, y: 1.4, z: 35.1, yaw: 2.9 },
  { id: 'drill', zone: 'security', x: -4.7, y: 1.4, z: 44.8, yaw: -1.2 },
  { id: 'controllers', zone: 'medBay', x: -22.35, y: 1.14, z: 46.55, yaw: -0.7 },
  { id: 'coffees', zone: 'commons', x: -10.6, y: 1.3, z: 33.2, yaw: 2.8 },
  { id: 'thaw', zone: 'medBay', x: -23.95, y: 1.2, z: 49.4, yaw: 3.4 },
  { id: 'spares', zone: 'cargo', x: -8.55, y: 1.5, z: 66.3, yaw: -1.4 },
  { id: 'cold', zone: 'portEngine', x: -23.68, y: 1.3, z: 61.0, yaw: 1.3 },
  { id: 'no', zone: 'bridge', x: -19.35, y: 1.5, z: -3.15, yaw: 0.7 },
  { id: 'last', zone: 'thrushBridge', x: 84.7, y: 1.6, z: 5.6, yaw: 0.2 },
  { id: 'attempts', zone: 'anchorage', x: 118.6, y: 1.6, z: 15.4, yaw: 0.4 },
  { id: 'brask', zone: 'anchorage', x: 121.2, y: 1.3, z: 0.38, yaw: 0.3 },
  { id: 'gap', zone: 'anchorage', x: 128.6, y: 1.6, z: 8.6, yaw: -0.6 },
];

export function buildStoryPieces(zones: Record<Exclude<ZoneId, 'watch'>, ZoneBuild>, kit: ShipKit, colliders: THREE.Box3[]): StoryPieces {
  const { f, s } = kit;
  const { material: plain } = fusedMaterial();
  kit.animated.add(plain);

  // ---- the coolant manifold by Life Support's door: a frame of pipe sections behind a hatch, and its lamp.
  const M = MANIFOLD;
  const life = zones.lifeSupport;
  const panel = new THREE.Group();
  panel.position.set(M.x - SKIN, M.y, M.z);
  panel.rotation.y = -Math.PI / 2;
  life.group.add(panel);
  slab(panel, 1.24, 1.16, 0.08, f.steelDark, 0, 0, 0.04, 0.02);
  slab(panel, 1.06, 0.92, 0.03, f.black, 0, -0.03, 0.09, 0.01);
  for (let i = 0; i < 5; i++) {
    const y = -0.4 + i * 0.18;
    block(panel, piping([V(-0.44, y, 0.15), V(-0.14 + (i % 2) * 0.2, y, 0.15), V(-0.14 + (i % 2) * 0.2, y + 0.18, 0.15), V(0.44, y + 0.18, 0.15)], 0.027, 0.06, 8), i % 2 ? f.wire.B : f.enamelDim, 0, 0, 0);
    drumOf(panel, 0.042, 0.03, f.brass, -0.14 + (i % 2) * 0.2, y + 0.09, 0.15, 12);
  }
  for (const x of [-0.56, 0.56]) rod(panel, V(x, -0.52, 0.1), V(x, 0.52, 0.1), 0.014, f.bright, 8);
  const label = lettering(s, t('sign.core.coolant'), 0.07, { opacity: 0.9 });
  label.position.set(-0.1, 0.5, 0.082);
  panel.add(label);
  const { material: lampMat, glow: lampGlow } = fusedMaterial();
  kit.animated.add(lampMat);
  kit.ownLight.add(lampMat);
  const bulb = new THREE.SphereGeometry(0.035, 14, 10);
  const leakLamp = new THREE.Mesh(new Fused().add(bulb, f.ledRed).geometry(), lampMat);
  const goodLamp = new THREE.Mesh(new Fused().add(bulb, f.ledGreen).geometry(), lampMat);
  for (const lamp of [leakLamp, goodLamp]) {
    lamp.position.set(0.48, 0.5, 0.09);
    panel.add(lamp);
    kit.noMerge.add(lamp);
  }
  leakLamp.name = 'manifold-lamp';
  goodLamp.visible = false;
  life.ticks.push((_dt, elapsed) => (lampGlow.value = leakLamp.visible && !motion.reduced ? 0.6 + 0.8 * Math.max(0, Math.sin(elapsed * 4)) : 1.2));
  const manifold = {
    target: aimTarget(life, 'manifold-target', 0.4, 1.4, 1.4, M.x - 0.2, M.y, M.z),
    anchor: new THREE.Vector3(M.x - 0.3, M.y + 0.5, M.z),
    mended(on: boolean) {
      leakLamp.visible = !on;
      goodLamp.visible = on;
    },
  };

  const bench: Spot = { target: aimTarget(zones.electrical, 'bench-target', 2.1, 0.9, 0.9, WORKBENCH.x, 1.05, WORKBENCH.z), anchor: new THREE.Vector3(WORKBENCH.x, 1.35, WORKBENCH.z) };
  const suit: Spot = { target: aimTarget(zones.bridge, 'suit-target', 1.8, 2.1, 0.7, SUIT_LOCKER.x, 1.1, SUIT_LOCKER.z), anchor: new THREE.Vector3(SUIT_LOCKER.x, 1.7, SUIT_LOCKER.z - 0.2) };

  // ---- what breaks. Each has something to see from the door, a light of its own, and a cloud.
  const cloud = (z: ZoneBuild, name: string, n: number, ceiling = z.zone.height - 0.6): { v: Vapour; camera: () => THREE.Camera | null } => {
    const v = new Vapour(n, ceiling);
    v.mesh.name = name;
    z.group.add(v.mesh);
    kit.noMerge.add(v.mesh);
    kit.animated.add(v.mesh.material as THREE.Material);
    kit.ownLight.add(v.mesh.material as THREE.Material);
    let camera: THREE.Camera | null = null;
    v.mesh.onBeforeRender = (_r, _s, cam) => (camera = cam);
    // Drawn only while there is something of it: an empty one is a call all the same.
    v.mesh.visible = false;
    return { v, camera: () => camera };
  };
  const rnd = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
  const tint = new THREE.Color();
  const lightAt = (zone: ZoneId, x: number, y: number, z: number, color: number, distance: number): Fixture => ({ zone, x, y, z, color, intensity: 0, distance, own: true, cue: true, keep: 4 });
  const lit = (fixture: Fixture, on: boolean) => {
    const i = kit.fixtures.indexOf(fixture);
    if (on && i < 0) kit.fixtures.push(fixture);
    else if (!on && i >= 0) kit.fixtures.splice(i, 1);
  };
  const spot = (id: RunSpot, size: [number, number, number]): Spot => {
    const at = RUN_SPOTS[id];
    return { target: aimTarget(zones[at.zone], `run-${id}`, size[0], size[1], size[2], at.x, at.y, at.z), anchor: new THREE.Vector3(at.x, at.y + 0.35, at.z) };
  };

  // The torn seal on the loading door: a slit with the dark beyond it, air going out through it, and frost round it.
  const B = RUN_SPOTS.breach;
  const cargo = zones.cargo;
  const tear = new THREE.Shape([[-0.5, 0], [-0.3, 0.07], [-0.12, 0.03], [0.05, 0.11], [0.24, 0.05], [0.52, 0.02], [0.3, -0.05], [0.1, -0.1], [-0.06, -0.03], [-0.27, -0.08]].map(([x, y]) => new THREE.Vector2(x, y)));
  const gash = new THREE.Mesh(new Fused().add(new THREE.ShapeGeometry(tear), new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 1 })).add(new THREE.ShapeGeometry(tear).scale(1.16, 1.5, 1), new THREE.MeshStandardMaterial({ color: 0xbfd6e6, roughness: 0.8, emissive: 0x88b8dd, emissiveIntensity: 0.5 }), 0, 0, -0.004).geometry(), plain);
  gash.name = 'breach';
  gash.position.set(B.x + 0.06, B.y, B.z);
  gash.rotation.set(0, -Math.PI / 2, 0.5, 'YXZ');
  cargo.group.add(gash);
  kit.noMerge.add(gash);
  const breachLight = lightAt('cargo', B.x - 0.9, B.y + 0.5, B.z, 0x9fd0ff, 9);
  const air = cloud(cargo, 'breach-air', 40);
  let tornBy = 0;
  let puff = 0;
  cargo.ticks.push((dt) => {
    const cam = air.camera();
    if (tornBy > 0) {
      puff += dt;
      while (puff > 0.03 && cam) {
        puff -= 0.03;
        // From out in the hold, in to the tear, faster as it nears it.
        const a = rnd(0, 6.28);
        const r = rnd(0.7, 1.9);
        const from = V(B.x - rnd(1.2, 2.8), B.y + Math.sin(a) * r * 0.7, B.z + Math.cos(a) * r);
        const life = rnd(0.45, 0.75);
        air.v.add({ x: from.x, y: from.y, z: from.z, vx: (B.x + 0.05 - from.x) / life, vy: (B.y - from.y) / life, vz: (B.z - from.z) / life, life, from: 0.32, to: 0.05, alpha: 0.2 * tornBy, drag: 0, lift: 0 });
      }
    }
    if (cam) air.v.update(dt, cam, (_x, _y, _z, out) => out.setRGB(0.75, 0.88, 1), tint);
    air.v.mesh.visible = tornBy > 0 || air.v.alive > 0;
  });

  // Electrical on fire along the fore row, from the burnt cabinet.
  const elec = zones.electrical;
  const fireLight = lightAt('electrical', -29.4, 1.9, 18.0, 0xff7a2a, 13);
  const flames = cloud(elec, 'fire', 170);
  /** Where along the row it has hold, and how high it stands there. */
  const HEARTHS = [[-31.1, 0.75], [-29.9, 1.15], [-28.5, 1]] as const;
  let burning = 0;
  let spark = 0;
  elec.ticks.push((dt, elapsed) => {
    const cam = flames.camera();
    if (burning > 0) {
      spark += dt;
      while (spark > 0.0055 && cam) {
        spark -= 0.0055;
        const [mid, tall] = HEARTHS[Math.floor(Math.random() * HEARTHS.length)];
        const x = mid + (rnd(-0.34, 0.34) + rnd(-0.34, 0.34)) * tall;
        flames.v.add(Math.random() < 0.1
          ? { x, y: rnd(2.3, 2.7), z: 16.95 + rnd(-0.1, 0.4), vx: rnd(-0.2, 0.3), vy: rnd(0.7, 1.3), vz: rnd(0.05, 0.5), life: rnd(1.2, 2.2), from: 0.6, to: rnd(1.5, 2.4), alpha: 0.2 * burning, drag: 0.3, lift: 0.1 }
          : { x, y: rnd(0.3, 0.95), z: 17.0 + rnd(0, 0.22), vx: (mid - x) * 0.9, vy: rnd(1.4, 2.9) * tall, vz: rnd(0, 0.2), life: rnd(0.42, 0.78), from: rnd(0.75, 1.15) * tall, to: 0.16, alpha: 0.95 * burning, drag: 0.4, lift: 1.2 });
      }
      fireLight.intensity = burning * (24 + 8 * Math.sin(elapsed * 17) * Math.sin(elapsed * 7.3));
    }
    // Nearly white at its root, orange, and then a dull red: over that it is smoke.
    if (cam) flames.v.update(dt, cam, (_x, y, _z, out) => {
      const k = Math.min(1, Math.max(0, (y - 0.7) / 1.6));
      return y > 2.45 ? out.setRGB(0.2, 0.17, 0.16) : out.setRGB(3.6 - 1.7 * k, 1.75 - 1.45 * k ** 0.6, 0.42 * (1 - k) ** 2 + 0.03);
    }, tint);
    flames.v.mesh.visible = burning > 0 || flames.v.alive > 0;
  });
  // The lever that seals its vents.
  const lever = new THREE.Group();
  const Vn = RUN_SPOTS.vents;
  lever.position.set(ZONES.electrical.x1 - SKIN, Vn.y, Vn.z);
  lever.rotation.y = -Math.PI / 2;
  elec.group.add(lever);
  slab(lever, 0.36, 0.56, 0.08, f.steelDark, 0, 0, 0.04, 0.02);
  slab(lever, 0.26, 0.4, 0.03, f.amber, 0, 0, 0.09, 0.008);
  const handle = new THREE.Mesh(new Fused().add(bar(V(0, 0, 0), V(0, 0.2, 0.09), 0.015, 8), f.bright).add(new THREE.SphereGeometry(0.03, 12, 8), f.red, 0, 0.21, 0.095).geometry(), plain);
  handle.name = 'vent-lever';
  handle.position.set(0, -0.08, 0.1);
  lever.add(handle);
  kit.noMerge.add(handle);

  // The coolant main in the Drive Core: a white jet from a split joint, and frost.
  const K = RUN_SPOTS.coolant;
  const core = zones.driveCore;
  const leakLight = lightAt('driveCore', K.x + 1.2, K.y + 0.4, K.z, 0xbfe8ff, 8);
  const jet = cloud(core, 'coolant-jet', 70);
  let leaking = 0;
  let drip = 0;
  core.ticks.push((dt) => {
    const cam = jet.camera();
    if (leaking > 0) {
      drip += dt;
      while (drip > 0.02 && cam) {
        drip -= 0.02;
        jet.v.add({ x: K.x + 0.05, y: K.y, z: K.z, vx: rnd(3, 4.6), vy: rnd(-0.2, 0.9), vz: rnd(-0.6, 0.6), life: rnd(0.5, 1.1), from: 0.08, to: rnd(0.7, 1.2), alpha: 0.32 * leaking, drag: 2.6, lift: -0.3 });
      }
    }
    if (cam) jet.v.update(dt, cam, (_x, _y, _z, out) => out.setRGB(0.86, 0.95, 1), tint);
    jet.v.mesh.visible = leaking > 0 || jet.v.alive > 0;
  });
  block(core.group, chamferBox(0.3, 0.2, 0.3, 0.03), f.red, K.x - 0.1, K.y, K.z);

  // The fuse box in the port passage, its lid off; while the passage is dark another hangs from it.
  const D = RUN_SPOTS.dark;
  const pass = zones.portPassage;
  const box = new THREE.Group();
  box.position.set(D.x, D.y, ZONES.portPassage.z1 - SKIN);
  box.rotation.y = Math.PI;
  pass.group.add(box);
  slab(box, 0.52, 0.66, 0.12, f.greyDark, 0, 0, 0.06, 0.02);
  slab(box, 0.44, 0.58, 0.02, f.black, 0, 0, 0.122, 0.006);
  for (let i = 0; i < 6; i++) slab(box, 0.055, 0.15, 0.05, i === 3 ? f.red : f.ceramic, -0.17 + (i % 3) * 0.17, 0.12 - Math.floor(i / 3) * 0.24, 0.145, 0.01);
  const lid = new THREE.Mesh(new Fused().add(chamferBox(0.52, 0.66, 0.02, 0.008), f.amber, 0.26, 0, 0).add(chamferBox(0.03, 0.12, 0.03, 0.006), f.black, 0.46, 0, 0.02).geometry(), plain);
  lid.name = 'fuse-lid';
  lid.position.set(-0.26, 0, 0.14);
  lid.visible = false;
  box.add(lid);
  kit.noMerge.add(lid);
  const sparkLight = lightAt('portPassage', D.x, D.y + 0.2, D.z - 0.7, 0xffc060, 5);
  let dark = 0;
  pass.ticks.push((dt, elapsed) => {
    lid.rotation.y = THREE.MathUtils.damp(lid.rotation.y, dark > 0 ? -2.1 : 0, 6, dt);
    if (dark > 0) sparkLight.intensity = Math.sin(elapsed * 31) * Math.sin(elapsed * 5.7) > 0.45 ? 9 : 2.4;
  });

  const broken: StoryPieces['broken'] = {
    breach: {
      ...spot('breach', [0.7, 1.3, 1.5]),
      set(k) {
        tornBy = k;
        gash.visible = k > 0;
        breachLight.intensity = 9 * k;
        lit(breachLight, k > 0);
      },
    },
    vents: {
      ...spot('vents', [0.5, 0.9, 0.8]),
      set(k) {
        handle.rotation.x = k > 0 ? 0 : 1.5;
      },
    },
    breakers: {
      ...spot('breakers', [0.8, 2, 2.6]),
      set(k) {
        burning = k;
        lit(fireLight, k > 0);
        if (k <= 0) fireLight.intensity = 0;
      },
    },
    coolant: {
      ...spot('coolant', [0.8, 1.2, 1.2]),
      set(k) {
        leaking = k;
        leakLight.intensity = 7 * k;
        lit(leakLight, k > 0);
      },
    },
    dark: {
      ...spot('dark', [0.8, 1, 0.6]),
      set(k) {
        dark = k;
        lid.visible = k > 0;
        lit(sparkLight, k > 0);
        if (k <= 0) sparkLight.intensity = 0;
      },
    },
  };
  broken.breach.set(0);

  // ---- the bulkheads: ribbed steel that drops out of the head of a doorway. Kept in one mesh, and out of the way.
  const openings: Record<BulkheadId, string> = { fore: 'commonsFore', watch: 'passCommons', aft: 'commonsAft', electrical: 'commonsElec', port: 'commonsPort', spine: 'spineCorridor' };
  const ids = Object.keys(openings) as BulkheadId[];
  const leaf = new Fused().add(chamferBox(3.24, 2.84, 0.1, 0.02), f.greyDark, 0, 1.42, 0);
  for (let i = 0; i < 6; i++) leaf.add(chamferBox(3.1, 0.12, 0.17, 0.03), f.steelDark, 0, 0.42 + i * 0.44, 0);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) leaf.add(new THREE.BoxGeometry(0.2, 0.17, 0.004).applyMatrix4(new THREE.Matrix4().makeShear(0.9, 0, 0, 0, 0, 0)), i % 2 ? f.amber : f.black, -1.44 + i * 0.36, 0.17, side * 0.054);
    leaf.add(new THREE.BoxGeometry(3.1, 0.02, 0.01), f.ledAmber, 0, 2.6, side * 0.09);
  }
  const shutters = new THREE.InstancedMesh(leaf.geometry(), plain, ids.length);
  shutters.name = 'bulkheads';
  shutters.frustumCulled = false;
  kit.noMerge.add(shutters);
  const loose: THREE.Object3D[] = [shutters];
  const falls = ids.map((id) => {
    const p = portal(openings[id]);
    const wide = p.width / 3.2;
    const tall = p.height / 2.8;
    const at = p.axis === 'z' ? V(p.centre, 0, p.at) : V(p.at, 0, p.centre);
    const shut = p.axis === 'z' ? box3(p.centre - p.width / 2, 0, p.at - 0.15, p.centre + p.width / 2, p.height, p.at + 0.15) : box3(p.at - 0.15, 0, p.centre - p.width / 2, p.at + 0.15, p.height, p.centre + p.width / 2);
    const collider = shut.clone().makeEmpty();
    colliders.push(collider);
    return { id, at, scale: V(wide, tall, 1), turn: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), p.axis === 'z' ? 0 : Math.PI / 2), tall: p.height, k: 0, want: 0, speed: 0, shut, collider };
  });
  const m4 = new THREE.Matrix4();
  const place = (i: number) => {
    const fall = falls[i];
    // Up, it is not drawn at all: there is nothing in the ship over the doorways for it to be in.
    if (fall.k <= 0) m4.makeScale(0, 0, 0);
    else m4.compose(V(fall.at.x, fall.tall * (1 - fall.k), fall.at.z), fall.turn, V(fall.scale.x, fall.scale.y * Math.max(0.02, fall.k), 1));
    shutters.setMatrixAt(i, m4);
    shutters.instanceMatrix.needsUpdate = true;
    shutters.visible = falls.some((f2) => f2.k > 0);
  };
  falls.forEach((_f, i) => place(i));
  const bulkheads: Bulkheads = {
    onSlam: null,
    drop(id, now = false) {
      const i = ids.indexOf(id);
      const fall = falls[i];
      fall.want = 1;
      fall.collider.copy(fall.shut);
      if (now) {
        fall.k = 1;
        place(i);
      }
    },
    clear() {
      falls.forEach((fall, i) => {
        fall.k = fall.want = fall.speed = 0;
        fall.collider.makeEmpty();
        place(i);
      });
    },
  };
  const falling = (dt: number) => {
    falls.forEach((fall, i) => {
      if (fall.k >= fall.want) return;
      fall.speed += dt * 7;
      fall.k = Math.min(1, fall.k + fall.speed * dt);
      if (fall.k >= 1) bulkheads.onSlam?.(fall.id);
      place(i);
    });
  };
  // ---- the time, on a small screen in each of the rooms on the way forward.
  let clocksOn = false;
  const clockAt: [Exclude<ZoneId, 'watch'>, number, number, number, number, string][] = [
    ['portPassage', -31.3, 1.95, ZONES.portPassage.z0 + SKIN, 0, '02:12'],
    ['turret', ZONES.turret.x1 - SKIN, 2.0, 5.2, -Math.PI / 2, '02:13'],
    ['foreCorridor', -19.6, 1.95, ZONES.foreCorridor.z1 - SKIN, Math.PI, '02:14'],
  ];
  const clockScreens: Screen[] = clockAt.map(([zone, x, y, z, yaw, time]) => {
    const host = new THREE.Group();
    host.position.set(x, y, z);
    host.rotation.y = yaw;
    zones[zone].group.add(host);
    slab(host, 1.02, 0.62, 0.07, f.steelDark, 0, 0, 0.035, 0.016);
    let phase = 0;
    const sc = screen(zones[zone], host, 0.92, 0.52, (g, w, h) => {
      g.fillStyle = clocksOn ? '#170506' : '#030506';
      g.fillRect(0, 0, w, h);
      if (!clocksOn) return;
      g.strokeStyle = g.fillStyle = '#ff5a4f';
      g.lineWidth = 6;
      g.beginPath();
      for (let px = 0; px <= w; px += 5) {
        const v = h * 0.4 - signalAt((px / w) * 8 + phase) * h * 0.28;
        if (px === 0) g.moveTo(px, v);
        else g.lineTo(px, v);
      }
      g.stroke();
      g.font = '700 84px Rajdhani, sans-serif';
      g.textAlign = 'right';
      g.textBaseline = 'alphabetic';
      g.fillText(time, w - 18, h - 18);
    }, { live: true, px: 384 });
    sc.mesh.position.z = 0.073;
    let since = 0;
    zones[zone].ticks.push((dt) => {
      if (!clocksOn) return;
      phase += dt * 3.4;
      if ((since += dt) < 0.1) return;
      since = 0;
      sc.repaint();
    });
    return sc;
  });

  // ---- the datapads, each with an amber mark hanging over it: one mesh for all of them.
  const padShape = new Fused()
    .add(chamferBox(0.17, 0.013, 0.235, 0.005), f.black, 0, 0.0065, 0)
    .add(new THREE.BoxGeometry(0.145, 0.002, 0.18), f.ledAmber, 0, 0.0135, -0.012)
    .add(new THREE.BoxGeometry(0.1, 0.0022, 0.01), f.black, -0.012, 0.0138, -0.06)
    .add(new THREE.BoxGeometry(0.12, 0.0022, 0.007), f.black, 0, 0.0138, -0.035)
    .add(new THREE.BoxGeometry(0.11, 0.0022, 0.007), f.black, -0.005, 0.0138, -0.015)
    .add(new THREE.BoxGeometry(0.118, 0.0022, 0.007), f.black, 0, 0.0138, 0.005)
    .add(new THREE.BoxGeometry(0.03, 0.004, 0.012), f.steel, 0, 0.0135, 0.1)
    .add(new THREE.OctahedronGeometry(0.024, 0).scale(0.8, 1.25, 0.8), f.lensAmber, 0, 0.2, 0)
    .geometry();
  const { material: padMat, glow: padGlow } = fusedMaterial();
  kit.animated.add(padMat);
  kit.ownLight.add(padMat);
  const all = new THREE.InstancedMesh(padShape, padMat, PADS.length + 1);
  all.name = 'datapads';
  all.frustumCulled = false;
  kit.noMerge.add(all);
  loose.push(all);
  const ray = new THREE.Raycaster();
  const down = V(0, -1, 0);
  const pads: Pad[] = [];
  const padAt: { at: THREE.Vector3; yaw: number }[] = [];
  const lay = (id: LogId, zone: ZoneId, x: number, y: number, z: number, yaw: number, host: ZoneBuild) => {
    const at = V(x, y, z);
    pads.push({ id, zone, at, target: aimTarget(host, `pad-${id}`, 0.36, 0.34, 0.4, x, y + 0.1, z) });
    padAt.push({ at, yaw });
  };
  for (const p of PADS) {
    const z = zones[p.zone as Exclude<ZoneId, 'watch'>];
    z.group.updateMatrixWorld(true);
    ray.set(V(p.x, p.y, p.z), down);
    ray.far = p.y;
    const hit = ray.intersectObject(z.group, true).find((h) => (h.object as THREE.Mesh).material !== s.lightMat && !(h.object as THREE.Mesh).name.endsWith('target') && (h.face?.normal.y ?? 0) !== 0);
    lay(p.id, p.zone, p.x, (hit?.point.y ?? 0) + 0.002, p.z, p.yaw, z);
  }
  // The Watch Room is built apart from the other rooms: its pad is put where its console's shelf is.
  lay('day1', 'watch', 1.22, 1.02, -4.62, 0.35, zones.watchPass);
  let there = pads.map(() => false);
  const showPads: StoryPieces['showPads'] = (on) => {
    there = pads.map((p) => on(p.id));
    pads.forEach((_p, i) => {
      const { at, yaw } = padAt[i];
      if (there[i]) m4.makeRotationY(yaw).setPosition(at);
      else m4.makeScale(0, 0, 0);
      all.setMatrixAt(i, m4);
    });
    all.instanceMatrix.needsUpdate = true;
    all.visible = there.some(Boolean);
  };
  showPads(() => false);

  // A pool of light for whoever comes at the bench: it is where the last act begins.
  const pool = paintedLight(s, 'pool', 2.6, 2, 0xffd9a0, 0.3);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(WORKBENCH.x, 0.02, WORKBENCH.z - 0.2);
  elec.group.add(pool);

  return {
    manifold,
    bench,
    suit,
    broken,
    bulkheads,
    clocks(on) {
      clocksOn = on;
      for (const sc of clockScreens) {
        sc.mesh.visible = on;
        sc.material.emissiveIntensity = on ? 1.1 : 0.2;
        sc.repaint();
      }
    },
    pads,
    showPads,
    loose,
    near(electrical) {
      handle.visible = electrical;
    },
    update(dt, elapsed) {
      falling(dt);
      if (all.visible) padGlow.value = motion.reduced ? 1 : 1 + 0.35 * Math.sin(elapsed * 2.6);
    },
  };
}
