import * as THREE from 'three';
import { COFFEE } from '../interior/shipLayout';
import { Fused, bar, cable, chamferBox, fusedMaterial } from '../interior/fittings';
import type { Finishes } from '../interior/fittings';
import { aimTarget, block, box3 } from '../interior/zoneKit';
import type { ZoneBuild } from '../interior/zoneKit';
import { motion } from '../../motion';

/**
 * The Wren's helpers (the story bible's robots): small, plain machines of the ship's own materials, each
 * with one job it has not been able to finish since the surge. They go about it while their room is in view,
 * and turn to whoever speaks to them; what they say is ship/story/robots.ts's.
 */
export interface Robot {
  /** What the crosshair finds. */
  target: THREE.Object3D;
  /** Turns to a point while it is being spoken to; null goes back to its work. */
  attend(to: { x: number; z: number } | null): void;
  /** Where its face is, for the eye of whoever speaks to it. */
  face(out: THREE.Vector3): THREE.Vector3;
}

type F = Finishes;
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const fold = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** A moving part: drawn by itself, out of the batches. */
function part(z: ZoneBuild, geo: THREE.BufferGeometry, material: THREE.Material, name: string, parent: THREE.Object3D): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  parent.add(mesh);
  z.kit.noMerge.add(mesh);
  return mesh;
}
const _eye = new THREE.Vector3();
const _own = new THREE.Vector3();
/** Draws `parts` only while the eye is within `metres` of `body`: from farther off they are a few pixels, and a call each all the same. */
function fromNear(body: THREE.Mesh, parts: THREE.Mesh[], metres: number): void {
  body.onBeforeRender = (_r, _s, camera) => {
    const near = _eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(_own.setFromMatrixPosition(body.matrixWorld)) < metres;
    for (const p of parts) p.visible = near;
  };
}
const lathe = (points: [number, number][], sides = 28): THREE.BufferGeometry => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), sides);

// ------------------------------------------------------------------------------------ SWEEP-3

/** SWEEP-3: a low round cleaning puck with one brush and one blue light, going round and round a coffee stain. */
export function buildSweep(z: ZoneBuild): Robot & { show(on: boolean): void } {
  const { f } = z.kit;
  const { material } = fusedMaterial();
  z.kit.animated.add(material);
  const g = new THREE.Group();
  g.name = 'sweep-3';
  z.group.add(g);
  const body = new Fused()
    .add(lathe([[0.02, 0.012], [0.16, 0.012], [0.183, 0.03], [0.185, 0.058], [0.17, 0.078], [0.12, 0.09], [0.0001, 0.094]]), f.enamel)
    .add(new THREE.TorusGeometry(0.182, 0.0075, 6, 34), f.amber, 0, 0.042, 0, Math.PI / 2)
    .add(new THREE.CylinderGeometry(0.075, 0.08, 0.016, 24), f.greyDark, 0, 0.096, 0)
    .add(new THREE.SphereGeometry(0.021, 14, 8), f.ledBlue, 0, 0.102, 0.05)
    .add(chamferBox(0.14, 0.03, 0.03, 0.008), f.rubber, 0, 0.034, 0.178)
    .add(chamferBox(0.05, 0.006, 0.03, 0.002), f.black, -0.03, 0.103, -0.035)
    .add(chamferBox(0.05, 0.006, 0.03, 0.002), f.black, 0.035, 0.103, -0.035);
  for (const s of [-1, 1]) body.add(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12), f.rubber, s * 0.13, 0.03, -0.03, 0, 0, Math.PI / 2);
  const puck = part(z, body.geometry(), material, 'sweep-body', g);
  const bristles = new Fused().add(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 12), f.steelDark, 0, 0.014, 0);
  for (let i = 0; i < 9; i++) bristles.add(bar(V(0.02, 0.012, 0), V(0.09, 0.004, 0.012), 0.004, 4), f.clothSand, 0, 0, 0, 0, (i / 9) * TAU, 0);
  const brush = part(z, bristles.geometry(), material, 'sweep-brush', g);
  brush.position.set(0.14, 0, 0.12);
  fromNear(puck, [brush], 6);
  const target = aimTarget(z, 'sweep-target', 0.5, 0.45, 0.5, 0, 0.15, 0);
  target.removeFromParent();
  g.add(target);

  const C = COFFEE.spill;
  let a = 0;
  let yaw = 0;
  let to: { x: number; z: number } | null = null;
  const put = () => {
    // Round the stain and a little into it, and out again.
    const r = 0.56 + 0.09 * Math.sin(a * 2.7);
    g.position.set(C.x + Math.cos(a) * r, 0, C.z + Math.sin(a) * r);
  };
  z.ticks.push((dt) => {
    if (!g.visible) return;
    if (to) {
      const want = Math.atan2(to.x - g.position.x, to.z - g.position.z);
      yaw += fold(want - yaw) * Math.min(1, dt * 5);
      brush.rotation.y += dt * 1.2;
    } else {
      a += dt * 0.62;
      put();
      yaw += fold(-a - yaw) * Math.min(1, dt * 6);
      brush.rotation.y += dt * 9;
    }
    g.rotation.y = yaw;
  });
  put();
  return {
    target,
    attend: (at) => (to = at),
    face: (out) => out.set(0, 0.07, 0).applyMatrix4(g.matrixWorld),
    show(on) {
      g.visible = on;
    },
  };
}

// ------------------------------------------------------------------------------------ BREW

/** BREW: a galley unit that slides along a rail over the aisle behind the serving counter, with two arms, a steam nozzle and two dials for eyes. */
export function buildBrew(z: ZoneBuild): Robot {
  const { f } = z.kit;
  const RAIL = { x0: -10.4, x1: -3.2, y: 2.62, z: 34.18 } as const;
  for (const dz of [-0.07, 0.07]) block(z.group, bar(V(RAIL.x0, RAIL.y, RAIL.z + dz), V(RAIL.x1, RAIL.y, RAIL.z + dz), 0.018, 8), f.bright, 0, 0, 0);
  for (let x = RAIL.x0 + 0.2; x <= RAIL.x1; x += 1.7) {
    block(z.group, bar(V(x, RAIL.y, RAIL.z), V(x, 6.3, RAIL.z), 0.014, 6), f.steelDark, 0, 0, 0);
    block(z.group, chamferBox(0.06, 0.05, 0.24, 0.01), f.steelDark, x, RAIL.y + 0.02, RAIL.z);
  }
  const { material } = fusedMaterial();
  z.kit.animated.add(material);
  const g = new THREE.Group();
  g.name = 'brew';
  z.group.add(g);
  const body = new Fused()
    // The trolley, the neck, and the body: a boiler in an enamel jacket.
    .add(chamferBox(0.24, 0.07, 0.24, 0.015), f.steelDark, 0, 0.02, 0)
    .add(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 12), f.bright, 0, -0.1, 0)
    .add(lathe([[0.0001, -0.6], [0.09, -0.59], [0.155, -0.54], [0.175, -0.45], [0.175, -0.29], [0.15, -0.21], [0.08, -0.175], [0.0001, -0.17]], 26), f.enamel)
    .add(new THREE.CylinderGeometry(0.179, 0.179, 0.028, 26, 1, true), f.amber, 0, -0.475, 0)
    .add(new THREE.CylinderGeometry(0.178, 0.178, 0.014, 26, 1, true), f.copper, 0, -0.27, 0)
    // Its face, toward the counter: two dials, a grille.
    .add(chamferBox(0.23, 0.115, 0.05, 0.022), f.greyDark, 0, -0.35, -0.155)
    .add(chamferBox(0.12, 0.022, 0.012, 0.004), f.black, 0, -0.428, -0.178)
    // The nozzle it pours and steams from.
    .add(cable([V(0, -0.58, -0.04), V(0, -0.64, -0.05), V(0, -0.67, -0.11), V(0, -0.71, -0.13)], 0.012, 8, 4), f.copper)
    .add(new THREE.CylinderGeometry(0.012, 0.017, 0.03, 10), f.steel, 0, -0.722, -0.131);
  for (const s of [-1, 1]) {
    body.add(new THREE.CylinderGeometry(0.041, 0.041, 0.018, 22), f.bright, s * 0.056, -0.35, -0.182, Math.PI / 2);
    body.add(new THREE.CylinderGeometry(0.034, 0.034, 0.02, 22), f.lensWarm, s * 0.056, -0.35, -0.1835, Math.PI / 2);
    body.add(chamferBox(0.006, 0.03, 0.006, 0.001), f.black, s * 0.056, -0.341, -0.196, 0, 0, s * 0.5);
    body.add(new THREE.SphereGeometry(0.03, 12, 8), f.steelDark, s * 0.178, -0.4, 0);
  }
  const boiler = part(z, body.geometry(), material, 'brew-body', g);
  const armShape = new Fused()
    .add(bar(V(0, 0, 0), V(0, -0.2, -0.05), 0.014, 8), f.bright)
    .add(new THREE.SphereGeometry(0.021, 10, 8), f.steelDark, 0, -0.2, -0.05)
    .add(bar(V(0, -0.2, -0.05), V(0, -0.27, -0.25), 0.012, 8), f.bright)
    .add(chamferBox(0.05, 0.034, 0.04, 0.008), f.black, 0, -0.272, -0.262)
    .add(chamferBox(0.01, 0.045, 0.075, 0.004), f.amber, 0.022, -0.275, -0.31)
    .add(chamferBox(0.01, 0.045, 0.075, 0.004), f.amber, -0.022, -0.275, -0.31)
    .geometry();
  const arms = [-1, 1].map((s) => {
    const arm = part(z, armShape, material, 'brew-arm', g);
    arm.position.set(s * 0.19, -0.4, 0);
    return arm;
  });
  fromNear(boiler, arms, 11);
  const target = aimTarget(z, 'brew-target', 0.7, 0.9, 0.8, 0, -0.45, -0.15);
  target.removeFromParent();
  g.add(target);

  // From the machine to where the mugs stand, and back: four coffees, and then they are poured away.
  const stops = [-3.35, -4.62, -5.0, -5.4, -9.4];
  let at = 0;
  let wait = 2;
  let x: number = stops[0];
  let speed = 0;
  let to: { x: number; z: number } | null = null;
  let yaw = 0;
  z.ticks.push((dt, elapsed) => {
    const goal = to ? THREE.MathUtils.clamp(to.x, RAIL.x0 + 0.3, RAIL.x1 - 0.3) : stops[at];
    const left = goal - x;
    const want = Math.abs(left) < 0.01 ? 0 : THREE.MathUtils.clamp(left * 2.4, -0.62, 0.62);
    speed += (want - speed) * Math.min(1, dt * 5);
    x += speed * dt;
    if (!to && Math.abs(left) < 0.03 && (wait -= dt) <= 0) {
      at = (at + 1) % stops.length;
      wait = 2.2 + (at % 2) * 1.4;
    }
    yaw += ((to ? THREE.MathUtils.clamp(Math.atan2(-(to.x - x), RAIL.z - to.z), -0.7, 0.7) : 0) - yaw) * Math.min(1, dt * 4);
    g.position.set(x, RAIL.y, RAIL.z);
    g.rotation.set(0, yaw, motion.reduced ? 0 : -speed * 0.1);
    const busy = !to && Math.abs(speed) < 0.05;
    arms.forEach((arm, i) => {
      const s = Math.sin(elapsed * (busy ? 2.4 : 1.1) + i * 2.1);
      arm.rotation.x = (to ? 0.35 : busy ? 0.12 : 0.3) + s * (busy ? 0.24 : 0.05);
      arm.rotation.z = (i ? 1 : -1) * (0.1 + 0.05 * s);
    });
  });
  g.position.set(x, RAIL.y, RAIL.z);
  return { target, attend: (t) => (to = t), face: (out) => out.set(0, -0.36, -0.1).applyMatrix4(g.matrixWorld) };
}

// ------------------------------------------------------------------------------------ HAUL-9

export interface Hauler extends Robot {
  /** Held fast with its load in the air, or put down and free. */
  free(at: 'stuck' | 'letting-go' | 'free'): void;
  /** The jammed clamp. */
  clamp: THREE.Vector3;
}

/** HAUL-9: a tall cargo lifter on tracks with two forks, a yellow beacon and no cab, held mid-lift by its own clamp. */
export function buildHaul(z: ZoneBuild): Hauler {
  const { f } = z.kit;
  const AT = { x: -12.75, z: 54.55, yaw: -Math.PI / 2 } as const;
  const { material } = fusedMaterial();
  z.kit.animated.add(material);
  const g = new THREE.Group();
  g.name = 'haul-9';
  g.position.set(AT.x, 0, AT.z);
  g.rotation.y = AT.yaw;
  z.group.add(g);
  const base = new Fused().add(chamferBox(0.62, 0.34, 0.86, 0.05), f.amber, 0, 0.4, -0.16).add(chamferBox(0.5, 0.05, 0.62, 0.012), f.black, 0, 0.6, -0.16);
  for (const s of [-1, 1]) {
    // A track: a flat loop round two wheels.
    base.add(chamferBox(0.17, 0.27, 0.96, 0.1), f.rubber, s * 0.4, 0.15, -0.12);
    base.add(chamferBox(0.18, 0.12, 0.74, 0.03), f.steelDark, s * 0.4, 0.15, -0.12);
    for (let i = 0; i < 4; i++) base.add(new THREE.CylinderGeometry(0.052, 0.052, 0.19, 14), f.steel, s * 0.4, 0.12, -0.42 + i * 0.2, 0, 0, Math.PI / 2);
    for (let i = 0; i < 9; i++) base.add(new THREE.BoxGeometry(0.175, 0.016, 0.03), f.black, s * 0.4, 0.288, -0.5 + i * 0.095);
    // The mast.
    base.add(chamferBox(0.085, 1.95, 0.1, 0.016), f.greyDark, s * 0.2, 1.4, 0.2);
    base.add(new THREE.BoxGeometry(0.02, 1.8, 0.012), f.bright, s * 0.2, 1.42, 0.256);
  }
  base
    .add(chamferBox(0.52, 0.09, 0.14, 0.02), f.steelDark, 0, 2.37, 0.2)
    .add(chamferBox(0.44, 0.62, 0.34, 0.06), f.enamelDim, 0, 0.94, -0.1)
    .add(chamferBox(0.3, 0.13, 0.03, 0.01), f.black, 0, 1.04, 0.085)
    .add(chamferBox(0.36, 0.05, 0.36, 0.015), f.amber, 0, 1.27, -0.1);
  part(z, base.geometry(), material, 'haul-base', g);
  // Its head: a flat lamp of a face on a short neck, over the mast's back.
  const head = part(z, new Fused()
    .add(new THREE.CylinderGeometry(0.04, 0.05, 0.1, 14), f.steelDark, 0, -0.08, 0)
    .add(chamferBox(0.34, 0.16, 0.2, 0.045), f.enamelDim, 0, 0.04, 0)
    .add(chamferBox(0.27, 0.075, 0.03, 0.012), f.black, 0, 0.045, 0.094)
    .add(chamferBox(0.055, 0.028, 0.012, 0.005), f.lensAmber, 0.065, 0.047, 0.108)
    .add(chamferBox(0.055, 0.028, 0.012, 0.005), f.lensAmber, -0.065, 0.047, 0.108)
    .geometry(), material, 'haul-head', g);
  head.position.set(0, 1.44, -0.1);
  // The beacon, turning whether anybody is looking or not.
  const { material: beaconMat, glow } = fusedMaterial();
  z.kit.animated.add(beaconMat);
  z.kit.ownLight.add(beaconMat);
  const beacon = part(z, new Fused().add(new THREE.CylinderGeometry(0.055, 0.062, 0.035, 18), f.black, 0, 0, 0).add(new THREE.SphereGeometry(0.052, 16, 8, 0, TAU, 0, Math.PI / 2), f.lensAmber, 0, 0.016, 0).add(new THREE.BoxGeometry(0.1, 0.05, 0.006), f.black, 0, 0.04, 0).geometry(), beaconMat, 'haul-beacon', g);
  beacon.position.set(0, 2.43, 0.2);
  // The carriage: forks, a crate of Carrow's on them, and the clamp that has shut on the mast.
  const crate = new Fused()
    .add(chamferBox(0.62, 0.1, 0.07, 0.014), f.steelDark, 0, 0.0, 0.29)
    .add(chamferBox(0.56, 0.34, 0.05, 0.014), f.steelDark, 0, 0.16, 0.29)
    .add(chamferBox(0.1, 0.035, 0.86, 0.01), f.steel, 0.2, -0.04, 0.72)
    .add(chamferBox(0.1, 0.035, 0.86, 0.01), f.steel, -0.2, -0.04, 0.72)
    .add(chamferBox(0.8, 0.56, 0.72, 0.035), f.clothRust, 0, 0.27, 0.76)
    .add(chamferBox(0.83, 0.06, 0.75, 0.014), f.steelDark, 0, 0.5, 0.76)
    .add(chamferBox(0.83, 0.05, 0.75, 0.014), f.steelDark, 0, 0.03, 0.76)
    .add(new THREE.BoxGeometry(0.82, 0.062, 0.02), f.amber, 0, 0.3, 1.115)
    .add(new THREE.BoxGeometry(0.02, 0.5, 0.74), f.amber, 0.405, 0.28, 0.76)
    .add(new THREE.BoxGeometry(0.02, 0.5, 0.74), f.amber, -0.405, 0.28, 0.76);
  const lift = part(z, crate.geometry(), material, 'haul-lift', g);
  const jaw = part(z, new Fused()
    .add(chamferBox(0.16, 0.13, 0.2, 0.025), f.red, 0, 0, 0)
    .add(new THREE.CylinderGeometry(0.035, 0.035, 0.19, 12), f.bright, 0, 0.02, 0.05, 0, 0, Math.PI / 2)
    .add(bar(V(0, 0.02, 0.08), V(0, 0.18, 0.2), 0.016, 8), f.bright)
    .add(new THREE.SphereGeometry(0.03, 12, 8), f.amber, 0, 0.19, 0.21)
    .geometry(), material, 'haul-clamp', g);
  jaw.position.set(0.27, 1.36, 0.22);
  z.colliders.push(box3(AT.x - 0.55, 0, AT.z - 0.55, AT.x + 0.62, 2.4, AT.z + 0.55));
  // The crate, in the air: it is walked under by nobody.
  z.colliders.push(box3(AT.x - 1.25, 0, AT.z - 0.45, AT.x - 0.5, 2.4, AT.z + 0.45));

  const HIGH = 1.32;
  const LOW = 0.12;
  let state: 'stuck' | 'letting-go' | 'free' = 'stuck';
  let y = HIGH;
  let to: { x: number; z: number } | null = null;
  let face = 0;
  z.ticks.push((dt, elapsed) => {
    beacon.rotation.y += dt * (state === 'stuck' ? 5 : 1.6);
    glow.value = state === 'stuck' ? 0.7 + 0.7 * Math.max(0, Math.sin(elapsed * 5)) : 0.6;
    const want = state === 'stuck' ? HIGH : LOW;
    if (y > want) y = Math.max(want, y - dt * 0.42);
    // Straining, in small shivers, while it is held.
    const strain = state === 'stuck' && !motion.reduced && Math.sin(elapsed * 0.9) > 0.55 ? Math.sin(elapsed * 47) * 0.004 : 0;
    lift.position.set(0, y + strain, 0);
    jaw.rotation.z = THREE.MathUtils.damp(jaw.rotation.z, state === 'stuck' ? 0.12 + strain * 6 : -0.7, 5, dt);
    const yaw = to ? fold(Math.atan2(to.x - AT.x, to.z - AT.z) - AT.yaw) : 0;
    face += (THREE.MathUtils.clamp(yaw, -1.2, 1.2) - face) * Math.min(1, dt * 2);
    head.rotation.set(state === 'stuck' ? 0.16 : 0.02, face, state === 'free' ? Math.sin(elapsed * 0.6) * 0.03 : 0);
  });
  return {
    target: aimTarget(z, 'haul-target', 1.5, 2.3, 1.2, AT.x - 0.2, 1.15, AT.z),
    clamp: new THREE.Vector3(AT.x - 0.25, 1.36, AT.z + 0.27),
    attend: (t) => (to = t),
    face: (out) => out.set(0, 0.1, 0).applyMatrix4(head.matrixWorld),
    free(next) {
      state = next === 'letting-go' ? 'free' : next;
      if (next === 'free') y = LOW;
      if (next === 'stuck') y = HIGH;
    },
  };
}

// ------------------------------------------------------------------------------------ MEND

/** MEND: a slim orderly on one column, with a soft white panel of a face, two dots for eyes and careful arms, going from pod to pod. */
export function buildMend(z: ZoneBuild): Robot & { calm(on: boolean): void; stay(at: { x: number; z: number } | null): void } {
  const { f } = z.kit;
  const { material } = fusedMaterial();
  z.kit.animated.add(material);
  const g = new THREE.Group();
  g.name = 'mend';
  z.group.add(g);
  part(z, new Fused()
    .add(lathe([[0.03, 0.012], [0.2, 0.014], [0.225, 0.045], [0.2, 0.09], [0.11, 0.12], [0.06, 0.15]], 30), f.enamel)
    .add(new THREE.TorusGeometry(0.217, 0.007, 6, 34), f.teal, 0, 0.05, 0, Math.PI / 2)
    .add(new THREE.CylinderGeometry(0.036, 0.046, 0.62, 18), f.enamelDim, 0, 0.44, 0)
    .add(new THREE.CylinderGeometry(0.047, 0.047, 0.03, 18), f.bright, 0, 0.5, 0)
    .add(lathe([[0.036, 0.72], [0.1, 0.76], [0.125, 0.85], [0.12, 0.98], [0.085, 1.07], [0.035, 1.1]], 26), f.enamel)
    .add(new THREE.TorusGeometry(0.03, 0.009, 7, 20), f.red, 0, 0.93, 0.1215)
    .add(chamferBox(0.09, 0.12, 0.05, 0.012), f.teal, 0, 0.83, -0.115)
    .add(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 12), f.steelDark, 0, 1.13, 0)
    .geometry(), material, 'mend-body', g);
  // The face is a soft lamp, and the dots are the only dark things on it.
  const { material: faceMat, glow } = fusedMaterial();
  z.kit.animated.add(faceMat);
  const white = new THREE.MeshStandardMaterial({ color: 0xe9f1f2, roughness: 0.5, metalness: 0, emissive: 0xdff2f4, emissiveIntensity: 0.55 });
  const head = part(z, new Fused()
    .add(chamferBox(0.29, 0.21, 0.09, 0.043), f.enamel, 0, 0.1, 0)
    .add(chamferBox(0.245, 0.165, 0.02, 0.0095), white, 0, 0.1, 0.0405)
    .add(new THREE.SphereGeometry(0.0145, 12, 8), f.black, 0.05, 0.108, 0.05, 0, 0, 0)
    .add(new THREE.SphereGeometry(0.0145, 12, 8), f.black, -0.05, 0.108, 0.05, 0, 0, 0)
    .geometry(), faceMat, 'mend-face', g);
  head.position.set(0, 1.17, 0);
  const armShape = new Fused()
    .add(new THREE.SphereGeometry(0.024, 12, 8), f.bright)
    .add(bar(V(0, 0, 0), V(0, -0.2, 0.02), 0.0125, 8), f.enamelDim)
    .add(new THREE.SphereGeometry(0.018, 10, 8), f.bright, 0, -0.2, 0.02)
    .add(bar(V(0, -0.2, 0.02), V(0, -0.27, 0.2), 0.011, 8), f.enamelDim)
    .add(new THREE.SphereGeometry(0.022, 12, 8), f.teal, 0, -0.272, 0.21)
    .add(bar(V(0, -0.272, 0.21), V(0.018, -0.275, 0.262), 0.006, 6), f.enamel)
    .add(bar(V(0, -0.272, 0.21), V(-0.018, -0.275, 0.262), 0.006, 6), f.enamel)
    .geometry();
  const arms = [-1, 1].map((s) => {
    const arm = part(z, armShape, material, 'mend-arm', g);
    arm.position.set(s * 0.135, 1.0, 0);
    return arm;
  });
  const target = aimTarget(z, 'mend-target', 0.6, 1.4, 0.6, 0, 0.75, 0);
  target.removeFromParent();
  g.add(target);

  // Its round: the foot of each pod in turn, and a look at each.
  const X = -26.75;
  const round = [45.35, 42.65, 39.95, 42.65];
  let at = 0;
  let wait = 3;
  let calm = false;
  let to: { x: number; z: number } | null = null;
  let stay: { x: number; z: number } | null = null;
  let yaw = -Math.PI / 2;
  let speed = 0;
  g.position.set(X, 0, round[0]);
  z.ticks.push((dt, elapsed) => {
    const goal = to ? g.position : (stay ?? { x: X, z: round[at] });
    const dx = goal.x - g.position.x;
    const dz = goal.z - g.position.z;
    const d = Math.hypot(dx, dz);
    const want = d < 0.02 ? 0 : Math.min(0.55, d * 1.6);
    speed += (want - speed) * Math.min(1, dt * 4);
    if (d > 0.005) {
      g.position.x += (dx / d) * Math.min(d, speed * dt);
      g.position.z += (dz / d) * Math.min(d, speed * dt);
    }
    if (!to && !stay && d < 0.05 && (wait -= dt) <= 0) {
      at = (at + 1) % round.length;
      wait = 3.4 + (at % 2) * 1.6;
    }
    const facing = to ? Math.atan2(to.x - g.position.x, to.z - g.position.z) : d > 0.3 ? Math.atan2(dx, dz) : -Math.PI / 2;
    yaw += fold(facing - yaw) * Math.min(1, dt * 3);
    g.rotation.y = yaw;
    // It frets: small, quick looks, and its hands together; less once there is something to be glad of.
    const fret = motion.reduced ? 0 : calm ? 0.25 : 1;
    head.rotation.set(0.1 + Math.sin(elapsed * 1.7) * 0.03 * fret, Math.sin(elapsed * 0.83) * 0.16 * fret * (to ? 0.3 : 1), Math.sin(elapsed * 1.1) * 0.05 * fret);
    head.position.y = 1.17 + Math.sin(elapsed * 1.4) * 0.006;
    arms.forEach((arm, i) => {
      const s = i ? 1 : -1;
      arm.rotation.set(-0.42 + Math.sin(elapsed * 2.3 + i) * 0.07 * fret, -s * 0.42, s * 0.05);
    });
    glow.value = 0.9 + 0.12 * Math.sin(elapsed * 1.6);
  });
  return {
    target,
    attend: (t) => (to = t),
    face: (out) => out.set(0, 0.06, 0).applyMatrix4(head.matrixWorld),
    calm: (on) => (calm = on),
    stay: (p) => (stay = p),
  };
}

// ------------------------------------------------------------------------------------ TICK

/** TICK: a hull crawler no bigger than a hand, six magnetic legs and a headlamp. Its body, and one leg to be set down six times. Its own +Z is forward. */
export function tickShapes(f: F): { body: THREE.BufferGeometry; leg: THREE.BufferGeometry } {
  const body = new Fused()
    .add(lathe([[0.0001, 0.018], [0.05, 0.02], [0.074, 0.034], [0.072, 0.056], [0.05, 0.072], [0.0001, 0.078]], 22), f.amber)
    .add(new THREE.TorusGeometry(0.073, 0.0055, 6, 26), f.steelDark, 0, 0.041, 0, Math.PI / 2)
    .add(chamferBox(0.062, 0.03, 0.05, 0.01), f.greyDark, 0, 0.05, 0.062)
    .add(new THREE.CylinderGeometry(0.0185, 0.0185, 0.018, 18), f.bright, 0, 0.052, 0.09, Math.PI / 2)
    .add(new THREE.SphereGeometry(0.0165, 14, 8), f.lensWarm, 0, 0.052, 0.094)
    .add(bar(V(-0.02, 0.07, -0.02), V(-0.032, 0.125, -0.045), 0.0022, 5), f.steelDark)
    .add(new THREE.SphereGeometry(0.0055, 8, 6), f.ledRed, -0.032, 0.127, -0.046)
    .add(chamferBox(0.03, 0.008, 0.045, 0.003), f.black, 0.016, 0.077, -0.012)
    .geometry();
  const leg = new Fused()
    .add(new THREE.SphereGeometry(0.0085, 8, 6), f.steel)
    .add(bar(V(0, 0, 0), V(0.055, 0.032, 0), 0.0048, 6), f.steelDark)
    .add(new THREE.SphereGeometry(0.0068, 8, 6), f.steel, 0.055, 0.032, 0)
    .add(bar(V(0.055, 0.032, 0), V(0.088, -0.034, 0), 0.0042, 6), f.steelDark)
    .add(new THREE.CylinderGeometry(0.0095, 0.013, 0.008, 10), f.black, 0.088, -0.036, 0)
    .geometry();
  return { body, leg };
}

/** TICK as something that can be put anywhere: call `walk` with how fast it is going. */
export class Tick {
  readonly object = new THREE.Group();
  private readonly legs: THREE.Mesh[] = [];
  private stride = 0;

  constructor(f: F, material: THREE.Material) {
    const { body, leg } = tickShapes(f);
    const shell = new THREE.Mesh(body, material);
    shell.name = 'tick';
    this.object.add(shell);
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? 1 : -1;
      const mesh = new THREE.Mesh(leg, material);
      mesh.position.set(side * 0.06, 0.04, 0.045 - (i % 3) * 0.045);
      mesh.rotation.y = side > 0 ? ((i % 3) - 1) * 0.5 : Math.PI - ((i % 3) - 1) * 0.5;
      mesh.userData.yaw = mesh.rotation.y;
      this.legs.push(mesh);
      this.object.add(mesh);
    }
  }

  walk(dt: number, speed: number): void {
    this.stride += dt * speed * 26;
    this.legs.forEach((leg, i) => {
      const p = this.stride + (i % 2 ? Math.PI : 0) + (i % 3) * 0.3;
      const k = Math.min(1, speed * 4);
      leg.rotation.y = (leg.userData.yaw as number) + Math.sin(p) * 0.36 * k * (i < 3 ? 1 : -1);
      leg.rotation.z = Math.max(0, Math.cos(p)) * 0.34 * k;
    });
  }

  dispose(): void {
    this.object.removeFromParent();
    const [shell] = this.object.children as THREE.Mesh[];
    shell.geometry.dispose();
    this.legs[0].geometry.dispose();
  }
}
