import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyPbr } from '../../core/TextureLibrary';
import { damp, motion } from '../../motion';

/**
 * The tenders: the machines the Kindling left to keep the grove. They run on water, not light, which
 * is why the white sky that put out every Kindling lamp did not stop them (LORE.md, "The tenders").
 * Four are still working, each built for one job and shaped by it, so each is told from the others by
 * its outline alone:
 *
 *   Pip     a lantern-finder, the size of a melon, that floats: it meets whoever lands.
 *   Moss    the gardener of the lantern tree: squat, wide-armed, with things growing on it.
 *   Tally   the sluice-keeper: tall and thin on three legs, with a ring of counting beads.
 *   Vesper  the Heart's cantor: a bell with a ringed head, that does not touch the ground.
 */
export type RobotId = 'pip' | 'moss' | 'tally' | 'vesper';

export interface Robot {
  id: RobotId;
  group: THREE.Group;
  /** Height of the part a person talks to, above the robot's foot: where the prompt is aimed. */
  headHeight: number;
  /** Half the width it blocks. */
  girth: number;
  /** The colour of the light it throws on the ground. */
  colour: number;
  setTalking(on: boolean): void;
  /** A short show of delight: when its work is mended. */
  cheer(): void;
  /** How bright its lights are, 0 to 1: a tender that has run dry is dark. */
  setPower(level: number): void;
  /** `eye` is where the player's eyes are; the robot turns to them when they are near. */
  update(dt: number, time: number, eye: THREE.Vector3): void;
}

const lathe = (profile: [number, number][], segments = 32) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);

interface Kit {
  shell: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  pale: THREE.MeshStandardMaterial;
  moss: THREE.MeshStandardMaterial;
}

/** The tenders' materials: green bronze plate, a darker bronze for joints, and a pale glaze for faces. */
function kit(): Kit {
  // Little of the plate's look comes from reflection: under the canopy there is almost nothing to
  // reflect, and a mirror-like metal there is simply black. Each tender also glows faintly in its own
  // lamps' colour (lit, below), which is what lets it be found from across a clearing.
  const shell = new THREE.MeshStandardMaterial({ color: 0x9fd6c0, metalness: 0.3, roughness: 0.6, emissive: 0x5f9483, emissiveIntensity: 0.2 });
  applyPbr(shell, 'lichen_rock', [1.4, 1.4]);
  shell.emissiveMap = shell.map;
  const dark = new THREE.MeshStandardMaterial({ color: 0x4a6a60, metalness: 0.35, roughness: 0.55, emissive: 0x24403a, emissiveIntensity: 0.25 });
  const pale = new THREE.MeshStandardMaterial({ color: 0xdfe6d8, metalness: 0.05, roughness: 0.5, emissive: 0x8a9488, emissiveIntensity: 0.3 });
  const moss = new THREE.MeshStandardMaterial({ color: 0x3f7a4c, roughness: 1, emissive: 0x16301c, emissiveIntensity: 0.4 });
  return { shell, dark, pale, moss };
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

/** A lit eye: unlit glass, so it shows through the fog and takes the bloom. */
function eyeMaterial(colour: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(1.7), fog: false });
}

interface Rig {
  group: THREE.Group;
  /** Turns to face the player. */
  turn: THREE.Object3D;
  /** Nods and tilts. */
  head: THREE.Object3D;
  eyes: THREE.MeshBasicMaterial[];
  eyeMeshes: THREE.Mesh[];
  headHeight: number;
  girth: number;
  colour: number;
  /** Idle motion special to this robot. `lively` is 0 at rest, 1 while cheering. */
  idle(time: number, dt: number, lively: number): void;
}

function buildPip(k: Kit): Rig {
  const colour = 0x7df0d0;
  const group = new THREE.Group();
  const turn = new THREE.Group();
  turn.position.y = 1.45;
  group.add(turn);
  const head = new THREE.Group();
  head.scale.setScalar(1.5);
  turn.add(head);
  mesh(lathe([[0, -0.2], [0.16, -0.17], [0.25, -0.04], [0.26, 0.08], [0.2, 0.2], [0.08, 0.26], [0, 0.27]], 28), k.shell, head);
  mesh(new THREE.TorusGeometry(0.262, 0.018, 6, 36).rotateX(Math.PI / 2), k.dark, head, 0, 0.02, 0);
  // One wide eye in a pale face.
  mesh(new THREE.CircleGeometry(0.13, 28), k.pale, head, 0, 0.03, 0.235).rotation.x = -0.08;
  const eyeMat = eyeMaterial(colour);
  const eye = mesh(new THREE.CircleGeometry(0.075, 24), eyeMat, head, 0, 0.03, 0.242);
  eye.castShadow = false;
  // Two leaf vanes on top that turn like a seed falling, and a lamp hanging underneath.
  const vanes = new THREE.Group();
  vanes.position.y = 0.3;
  head.add(vanes);
  const vane = new THREE.Shape();
  vane.moveTo(0, 0);
  vane.bezierCurveTo(0.1, 0.07, 0.3, 0.07, 0.42, 0);
  vane.bezierCurveTo(0.3, -0.05, 0.1, -0.05, 0, 0);
  const vaneGeo = new THREE.ShapeGeometry(vane, 8).rotateX(-Math.PI / 2);
  for (const a of [0, Math.PI]) {
    const v = mesh(vaneGeo, k.dark, vanes);
    v.rotation.set(0.18, a, 0);
    (v.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  }
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 5), k.dark, head, 0, -0.3, 0);
  const lampMat = eyeMaterial(colour);
  const lamp = mesh(new THREE.SphereGeometry(0.05, 12, 8), lampMat, head, 0, -0.42, 0);
  lamp.castShadow = false;
  return {
    group, turn, head, eyes: [eyeMat, lampMat], eyeMeshes: [eye], headHeight: 1.45, girth: 0.4, colour,
    idle(time, dt, lively) {
      turn.position.y = 1.45 + Math.sin(time * 1.7) * 0.07 + lively * Math.abs(Math.sin(time * 9)) * 0.25;
      vanes.rotation.y += dt * (5 + lively * 18);
      head.rotation.z = Math.sin(time * 1.1) * 0.06;
    },
  };
}

function buildMoss(k: Kit): Rig {
  const colour = 0xffc27a;
  const group = new THREE.Group();
  const turn = new THREE.Group();
  group.add(turn);
  // Two short legs, a wide barrel, and a low dome of a head set straight into the shoulders.
  for (const side of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.42, 14), k.dark, turn, side * 0.3, 0.21, 0);
    mesh(new THREE.SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1.25), k.shell, turn, side * 0.3, 0, 0.05);
  }
  mesh(lathe([[0, 0.36], [0.5, 0.38], [0.66, 0.6], [0.7, 0.95], [0.62, 1.22], [0.42, 1.34], [0, 1.36]]), k.shell, turn);
  mesh(new THREE.TorusGeometry(0.69, 0.035, 8, 40).rotateX(Math.PI / 2), k.dark, turn, 0, 0.82, 0);
  const head = new THREE.Group();
  head.position.y = 1.32;
  turn.add(head);
  mesh(new THREE.SphereGeometry(0.33, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), k.shell, head);
  mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.1, 28, 1, true, -0.9, 1.8), k.pale, head, 0, 0.1, 0.02);
  const eyeMat = eyeMaterial(colour);
  const eyeMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const e = mesh(new THREE.SphereGeometry(0.045, 12, 8), eyeMat, head, side * 0.13, 0.11, 0.3);
    e.castShadow = false;
    eyeMeshes.push(e);
  }
  // Arms that reach nearly to the ground, each ending in a spade of a hand.
  const arms: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.72, 1.12, 0);
    turn.add(arm);
    mesh(new THREE.SphereGeometry(0.13, 14, 10), k.dark, arm);
    mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.72, 10), k.shell, arm, side * 0.05, -0.38, 0.03);
    const hand = new THREE.Shape();
    hand.moveTo(-0.11, 0);
    hand.lineTo(0.11, 0);
    hand.bezierCurveTo(0.13, -0.16, 0.06, -0.3, 0, -0.32);
    hand.bezierCurveTo(-0.06, -0.3, -0.13, -0.16, -0.11, 0);
    const spade = mesh(new THREE.ExtrudeGeometry(hand, { depth: 0.04, bevelEnabled: false }), k.dark, arm, side * 0.07, -0.72, 0.01);
    spade.rotation.x = 0.2;
    arms.push(arm);
  }
  // What has taken root on it: moss over one shoulder, and a lantern lily in the crown of its head.
  mesh(new THREE.SphereGeometry(0.3, 12, 8).scale(1.2, 0.35, 1), k.moss, turn, -0.38, 1.3, -0.1);
  mesh(new THREE.SphereGeometry(0.2, 12, 8).scale(1, 0.4, 1), k.moss, head, 0.12, 0.3, -0.1);
  const stalk = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.12, 0.32, -0.1), new THREE.Vector3(0.14, 0.72, -0.1), new THREE.Vector3(0.32, 0.66, -0.06)), 8, 0.012, 5);
  mesh(stalk, k.moss, head);
  const bulbMat = eyeMaterial(0x7df0d0);
  mesh(new THREE.SphereGeometry(0.05, 10, 8).scale(1, 1.3, 1), bulbMat, head, 0.32, 0.59, -0.06).castShadow = false;
  return {
    group, turn, head, eyes: [eyeMat], eyeMeshes, headHeight: 1.45, girth: 0.8, colour,
    idle(time, _dt, lively) {
      turn.rotation.z = Math.sin(time * 0.6) * 0.025;
      arms[0].rotation.x = Math.sin(time * 0.7) * 0.08 - lively * (1.6 + Math.sin(time * 8) * 0.3);
      arms[1].rotation.x = Math.sin(time * 0.7 + 1.4) * 0.08 - lively * (1.6 + Math.sin(time * 8 + 1) * 0.3);
    },
  };
}

function buildTally(k: Kit): Rig {
  const colour = 0x8fd0ff;
  const group = new THREE.Group();
  const turn = new THREE.Group();
  group.add(turn);
  // Three thin legs to a hip, a narrow column of a body, a long neck and a small flat head.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const leg = mesh(new THREE.CylinderGeometry(0.028, 0.04, 1.02, 8), k.dark, turn, Math.sin(a) * 0.2, 0.48, Math.cos(a) * 0.2);
    leg.rotation.set(Math.cos(a) * 0.38, 0, -Math.sin(a) * 0.38);
    mesh(new THREE.SphereGeometry(0.06, 10, 6).scale(1.3, 0.5, 1.3), k.dark, turn, Math.sin(a) * 0.39, 0.03, Math.cos(a) * 0.39);
  }
  mesh(lathe([[0, 0.9], [0.17, 0.92], [0.22, 1.05], [0.2, 1.5], [0.24, 1.72], [0.15, 1.84], [0, 1.86]], 24), k.shell, turn);
  // The counting ring: ten beads on a hoop round its chest, pushed along one at a time.
  const ring = new THREE.Group();
  ring.position.y = 1.36;
  ring.rotation.x = 0.16;
  turn.add(ring);
  mesh(new THREE.TorusGeometry(0.36, 0.012, 6, 40).rotateX(Math.PI / 2), k.dark, ring);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    mesh(new THREE.SphereGeometry(0.042, 10, 8), i === 0 ? k.pale : k.shell, ring, Math.sin(a) * 0.36, 0, Math.cos(a) * 0.36);
  }
  mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.36, 8), k.dark, turn, 0, 2.0, 0);
  const head = new THREE.Group();
  head.position.y = 2.2;
  turn.add(head);
  mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.13, 28).scale(1, 1, 0.72), k.shell, head);
  mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 28).scale(1, 1, 0.74), k.dark, head, 0, 0.075, 0);
  // Its eye is a slot: a lit bar across the face.
  const eyeMat = eyeMaterial(colour);
  const eye = mesh(new THREE.PlaneGeometry(0.24, 0.035), eyeMat, head, 0, 0, 0.146);
  eye.castShadow = false;
  // One long arm, and in its hand a measuring rod as tall as it is, notched in tens.
  const arm = new THREE.Group();
  arm.position.set(0.24, 1.66, 0);
  turn.add(arm);
  mesh(new THREE.SphereGeometry(0.055, 10, 8), k.dark, arm);
  mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.62, 7), k.shell, arm, 0.16, -0.26, 0.1).rotation.set(0.35, 0, -0.55);
  const rod = new THREE.Group();
  rod.position.set(0.36, 0, 0.22);
  turn.add(rod);
  mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.5, 7), k.dark, rod, 0, 1.25, 0);
  for (let i = 1; i <= 9; i++) mesh(new THREE.TorusGeometry(0.03, 0.007, 4, 12).rotateX(Math.PI / 2), k.pale, rod, 0, i * 0.25, 0);
  const tipMat = eyeMaterial(colour);
  mesh(new THREE.OctahedronGeometry(0.05, 0).scale(1, 1.6, 1), tipMat, rod, 0, 2.58, 0).castShadow = false;
  let beat = 0;
  let ringTurn = 0;
  return {
    group, turn, head, eyes: [eyeMat, tipMat], eyeMeshes: [eye], headHeight: 2.2, girth: 0.42, colour,
    idle(time, dt, lively) {
      // Counts: every second and a bit, the ring clicks round by one bead.
      beat += dt * (1 + lively * 5);
      if (beat > 1.3) {
        beat = 0;
        ringTurn += (Math.PI * 2) / 10;
      }
      ring.rotation.y = damp(ring.rotation.y, ringTurn, 14, dt);
      head.rotation.z = Math.sin(time * 0.5) * 0.05;
      rod.rotation.z = Math.sin(time * 0.8) * 0.012 + lively * Math.sin(time * 10) * 0.08;
    },
  };
}

function buildVesper(k: Kit): Rig {
  const colour = 0xf6cf6a;
  const group = new THREE.Group();
  const turn = new THREE.Group();
  group.add(turn);
  // A bell that hangs a hand above the ground, a slim neck, and a head that is a ring round a gold face.
  const bell = mesh(lathe([[0.62, 0], [0.66, 0.05], [0.6, 0.2], [0.42, 0.75], [0.3, 1.25], [0.22, 1.5], [0.12, 1.58], [0, 1.6]], 40), k.shell, turn, 0, 0.14, 0);
  (bell.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  mesh(new THREE.TorusGeometry(0.64, 0.03, 8, 48).rotateX(Math.PI / 2), k.dark, turn, 0, 0.2, 0);
  mesh(new THREE.TorusGeometry(0.44, 0.016, 6, 40).rotateX(Math.PI / 2), k.dark, turn, 0, 0.84, 0);
  // The clapper shows below the rim, lit.
  const clapMat = eyeMaterial(colour);
  mesh(new THREE.SphereGeometry(0.09, 14, 10), clapMat, turn, 0, 0.16, 0).castShadow = false;
  mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.24, 10), k.dark, turn, 0, 1.84, 0);
  const head = new THREE.Group();
  head.position.y = 2.16;
  turn.add(head);
  mesh(new THREE.TorusGeometry(0.25, 0.035, 10, 48), k.shell, head);
  mesh(new THREE.CircleGeometry(0.2, 32), k.pale, head, 0, 0, 0.012);
  mesh(new THREE.CircleGeometry(0.2, 32).rotateY(Math.PI), k.dark, head, 0, 0, -0.012);
  const eyeMat = eyeMaterial(colour);
  const eyeMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const e = mesh(new THREE.CircleGeometry(0.032, 16), eyeMat, head, side * 0.075, 0.025, 0.02);
    e.castShadow = false;
    eyeMeshes.push(e);
  }
  // Rays round the ring: the sun's sign, worn as a crown.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ray = mesh(new THREE.ConeGeometry(0.022, 0.13, 5), k.dark, head, Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0);
    ray.rotation.z = a - Math.PI / 2;
  }
  // Two thin arms folded in front, holding a chime bar.
  const arms = new THREE.Group();
  arms.position.y = 1.5;
  turn.add(arms);
  for (const side of [-1, 1]) {
    const arm = mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.56, 7), k.dark, arms, side * 0.2, -0.16, 0.2);
    arm.rotation.set(-0.9, 0, side * 0.5);
  }
  const chimeMat = eyeMaterial(colour);
  const chime = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8).rotateZ(Math.PI / 2), chimeMat, arms, 0, -0.33, 0.4);
  chime.castShadow = false;
  return {
    group, turn, head, eyes: [eyeMat, clapMat, chimeMat], eyeMeshes, headHeight: 2.15, girth: 0.68, colour,
    idle(time, _dt, lively) {
      turn.position.y = Math.sin(time * 0.9) * 0.035 + lively * Math.abs(Math.sin(time * 6)) * 0.12;
      turn.rotation.z = Math.sin(time * 0.9 + 1) * 0.02 + lively * Math.sin(time * 6) * 0.1;
      head.rotation.z = Math.sin(time * 0.45) * 0.08;
    },
  };
}

/**
 * Joins the pieces of each moving part that share a material. A tender is described as fifty small
 * shapes and has six parts that move; drawn as described it costs fifty draw calls, joined it costs
 * a dozen. `keep` are the meshes moved on their own (the eyes, which blink).
 */
function fuseRig(node: THREE.Object3D, keep: Set<THREE.Object3D>): void {
  const byMaterial = new Map<THREE.Material, THREE.Mesh[]>();
  for (const child of [...node.children]) {
    const part = child as THREE.Mesh;
    if (!part.isMesh || part.children.length > 0 || keep.has(part)) {
      if (!part.isMesh) fuseRig(child, keep);
      continue;
    }
    const list = byMaterial.get(part.material as THREE.Material);
    if (list) list.push(part);
    else byMaterial.set(part.material as THREE.Material, [part]);
  }
  for (const [material, parts] of byMaterial) {
    if (parts.length < 2) continue;
    const baked = parts.map((part) => {
      part.updateMatrix();
      const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
      return g.applyMatrix4(part.matrix);
    });
    const merged = new THREE.Mesh(mergeGeometries(baked, false)!, material);
    merged.castShadow = parts[0].castShadow;
    node.add(merged);
    for (const g of baked) g.dispose();
    for (const part of parts) {
      part.removeFromParent();
      part.geometry.dispose();
    }
  }
}

const BUILDERS: Record<RobotId, (k: Kit) => Rig> = { pip: buildPip, moss: buildMoss, tally: buildTally, vesper: buildVesper };

/** How near the player must be before a tender turns to look. */
const NOTICE = 9;

const _to = new THREE.Vector3();
const _local = new THREE.Vector3();

export function buildRobot(id: RobotId): Robot {
  const rig = BUILDERS[id](kit());
  rig.group.name = `robot-${id}`;
  fuseRig(rig.group, new Set(rig.eyeMeshes));
  const baseEye = rig.eyes.map((m) => m.color.clone());
  let talking = false;
  let lively = 0;
  let cheerFor = 0;
  let blinkIn = 2 + Math.random() * 3;
  let blink = 0;
  let yaw = 0;
  let spin = 0;
  let power = 1;
  return {
    id,
    group: rig.group,
    headHeight: rig.headHeight,
    girth: rig.girth,
    colour: rig.colour,
    setTalking(on) {
      talking = on;
    },
    cheer() {
      cheerFor = 2.4;
    },
    setPower(level) {
      power = level;
      rig.eyes.forEach((m, i) => m.color.copy(baseEye[i]).multiplyScalar(level));
    },
    update(dt, time, eye) {
      cheerFor = Math.max(0, cheerFor - dt);
      lively = damp(lively, cheerFor > 0 && !motion.reduced ? 1 : 0, 6, dt);
      rig.idle(time, dt, lively);

      // Turn the body, then the head a little further and up or down, toward the player's eyes.
      _to.copy(eye);
      rig.group.worldToLocal(_local.copy(_to));
      const dist = Math.hypot(_local.x, _local.z);
      const near = dist < NOTICE;
      const want = near ? Math.atan2(_local.x, _local.z) : Math.sin(time * 0.23 + rig.headHeight) * 0.5;
      yaw = damp(yaw, want, near ? 4.5 : 1.2, dt);
      // Cheering, it spins; after, the spin runs out at a whole turn so it faces the player again.
      if (lively > 0.02) spin += dt * lively * 9;
      else spin = damp(spin, Math.round(spin / (Math.PI * 2)) * Math.PI * 2, 8, dt);
      rig.turn.rotation.y = yaw + spin;
      const pitch = near ? THREE.MathUtils.clamp(Math.atan2(rig.headHeight - _local.y, Math.max(dist, 0.5)), -0.5, 0.5) : 0;
      rig.head.rotation.x = damp(rig.head.rotation.x, pitch + (talking ? Math.sin(time * 5.5) * 0.045 : 0), 6, dt);

      // Eyes: a blink now and then, and a quick pulse while speaking.
      blinkIn -= dt;
      if (blinkIn <= 0) {
        blinkIn = 2.5 + Math.random() * 4;
        blink = 1;
      }
      blink = Math.max(0, blink - dt * 7);
      const lid = 1 - Math.sin(Math.min(1, blink) * Math.PI) * 0.92;
      for (const e of rig.eyeMeshes) e.scale.y = lid;
      const speak = talking ? 0.8 + 0.35 * Math.sin(time * 11) * Math.sin(time * 3.3) : 1;
      rig.eyes.forEach((m, i) => m.color.copy(baseEye[i]).multiplyScalar((speak + lively * 0.6) * power));
    },
  };
}
