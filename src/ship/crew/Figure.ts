import * as THREE from 'three';
import { fusedMaterial } from '../interior/fittings';
import { BONES, SKELETON, coarsely } from './body';
import type { BoneName } from './body';
import { LOOKS } from './looks';
import type { PersonId } from './looks';

type Turn = [number, number, number];
/** A way to hold the body: each bone's turn, how far the hips drop, and whether the hands are full. */
interface Pose {
  bones: Partial<Record<BoneName, Turn>>;
  /** How far the hips are lowered and set back, in metres. */
  drop?: number;
  back?: number;
  holds?: boolean;
  /** Both feet stay where they stand: no weight shifting. */
  still?: boolean;
}

const D = Math.PI / 180;
const t = (x: number, y = 0, z = 0): Turn => [x * D, y * D, z * D];

/** Forward is a negative turn about X for arms and thighs; a knee bends with a positive one. */
export const POSES = {
  stand: { bones: { armL: t(4, 0, 2.5), armR: t(3, 0, -2.5), foreL: t(-16, 0, -4), foreR: t(-13, 0, 4), legL: t(-2, 5, 1.5), legR: t(1, -4, -1.5), shinL: t(3) } },
  /** Weight on one leg, arms crossed. */
  crossed: { bones: { armL: t(-34, 24, 12), armR: t(-36, -24, -12), foreL: t(-88, 0, -62), foreR: t(-80, 0, 66), chest: t(2), legL: t(-3, 6, 3), legR: t(3, -4, -2), shinL: t(6) } },
  /** A mug held at the chest in the right hand. */
  mug: { bones: { armL: t(6, 0, 7), foreL: t(-16), armR: t(-16, 10, -7), foreR: t(-92, 0, 18), handR: t(4, 0, 2), legL: t(-2, 5, 3), legR: t(2, -3, -2) }, holds: true },
  /** Reading a tablet held in front. */
  tablet: { bones: { armL: t(-14, 0, 5), foreL: t(-92, 0, -34), handL: t(0, 0, -8), armR: t(-18, 12, -5), foreR: t(-74, 0, 20), handR: t(-10, 74, 8), neck: t(14), head: t(12), legL: t(-2, 4, 2), legR: t(2, -4, -2) }, holds: true },
  /** At a machine, both hands at work at chest height. */
  fix: { bones: { spine: t(9), chest: t(7), armL: t(-52, 8, 8), armR: t(-58, -8, -8), foreL: t(-52, 0, -12), foreR: t(-46, 0, 14), handL: t(-8), handR: t(-8), neck: t(10), legL: t(-10, 5, 3), legR: t(7, -4, -3), shinL: t(8) }, drop: 0.012 },
  /** Sitting at a table, hands on it. */
  table: { bones: { hips: t(-2), spine: t(5), chest: t(4), legL: t(-86, 9, 4), legR: t(-86, -9, -4), shinL: t(84), shinR: t(84), armL: t(-34, 6, 9), armR: t(-36, -6, -9), foreL: t(-62, 0, -28), foreR: t(-62, 0, 28), handL: t(10), handR: t(10) }, drop: 0.395, still: true },
  /** The same with a mug between the hands. */
  tableMug: { bones: { hips: t(-2), spine: t(7), chest: t(5), legL: t(-86, 9, 4), legR: t(-86, -9, -4), shinL: t(84), shinR: t(84), armL: t(-38, 4, 8), armR: t(-40, -2, -6), foreL: t(-70, 0, -34), foreR: t(-76, 0, 18), handL: t(4, 0, -6), handR: t(2) }, drop: 0.395, holds: true, still: true },
  /** Leaning back in a chair. */
  lounge: { bones: { hips: t(-14), spine: t(-4), chest: t(4), legL: t(-72, 8, 5), legR: t(-70, -10, -6), shinL: t(66), shinR: t(70), armL: t(-14, 0, 12), armR: t(-18, 0, -10), foreL: t(-58, 0, -40), foreR: t(-62, 0, 38), neck: t(8) }, drop: 0.43, still: true },
  /** At the helm: hands forward on the yoke. */
  helm: { bones: { hips: t(-6), spine: t(2), chest: t(4), legL: t(-80, 6, 4), legR: t(-80, -6, -4), shinL: t(70), shinR: t(70), armL: t(-52, 4, 7), armR: t(-52, -4, -7), foreL: t(-32, 0, -8), foreR: t(-32, 0, 8), neck: t(2) }, drop: 0.36, still: true },
  /** Lying back in an opened pod, and then sitting up in it. */
  lying: { bones: { armL: t(2, 0, 10), armR: t(2, 0, -10), foreL: t(-22, 0, -14), foreR: t(-22, 0, 14), neck: t(12), legL: t(-3, 6, 2), legR: t(-3, -6, -2) }, still: true },
  situp: { bones: { spine: t(44), chest: t(28), neck: t(-10), head: t(-8), legL: t(-9, 8, 3), legR: t(-3, -8, -3), shinL: t(14), shinR: t(4), armL: t(16, 0, 15), armR: t(-14, 0, -8), foreL: t(-10), foreR: t(-58, 0, 22) }, still: true },
  /** Off balance as the deck tilts, one arm out. */
  brace: { bones: { spine: t(10, 0, -5), chest: t(6), armL: t(-30, 0, 48), armR: t(12, 0, -34), foreL: t(-26), foreR: t(-38), legL: t(-20, 0, 8), legR: t(12, 0, -6), shinL: t(28), shinR: t(16) }, drop: 0.06 },
  /** One arm out, showing the way. */
  point: { bones: { armL: t(4, 0, 6), foreL: t(-14), armR: t(-82, 0, -8), foreR: t(-10), handR: t(0), chest: t(0, 8), legL: t(-3), legR: t(3) } },
  hug: { bones: { spine: t(5), armL: t(-66, 26, 14), armR: t(-58, -26, -14), foreL: t(-46, 0, -52), foreR: t(-52, 0, 52), neck: t(8, 14) } },
} satisfies Record<string, Pose>;
export type PoseName = keyof typeof POSES;

let shared: ReturnType<typeof fusedMaterial> | null = null;
/** The one material everybody is drawn with. */
export function crewMaterial(): THREE.MeshStandardMaterial {
  shared ??= fusedMaterial();
  return shared.material;
}
export function forgetCrewMaterial(): void {
  shared?.material.dispose();
  shared = null;
}

/** Each person's body, and the simpler one they are drawn with from across a room. */
const geometries = { near: new Map<PersonId, THREE.BufferGeometry>(), far: new Map<PersonId, THREE.BufferGeometry>() };
function bodyOf(id: PersonId, which: 'near' | 'far'): THREE.BufferGeometry {
  let geo = geometries[which].get(id);
  if (!geo) {
    geo = which === 'far' ? coarsely(LOOKS[id].geometry) : LOOKS[id].geometry();
    // Whatever the pose, they stay inside this: worked out once, not from the bones every frame.
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5);
    geometries[which].set(id, geo);
  }
  return geo;
}

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

/**
 * A person: a skinned mesh, held in one of the poses above, that breathes, blinks, looks at things, walks
 * and runs, and moves its mouth and hands while it speaks. Everything is worked out from angles here; there
 * are no recorded animations.
 */
export class Figure {
  readonly id: PersonId;
  /** Where they stand and which way they face (+Z of this). */
  readonly object = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly bones = {} as Record<BoneName, THREE.Bone>;
  /** Their mouth moves and they gesture. */
  talking = false;
  /** How fast they are moving, in m/s, for the legs; set by whoever moves them. */
  speed = 0;
  /** 0 calm to 1 alarmed: brows and breath. */
  worry = 0;
  /** The eyes: 1 open, 0 shut. */
  awake = 1;
  private pose: Pose = POSES.stand;
  poseName: PoseName = 'stand';
  private blend = 9;
  private readonly now = {} as Record<BoneName, Turn>;
  private readonly rest = new Map<BoneName, THREE.Vector3>();
  private drop = 0;
  private back = 0;
  private holding = 0;
  private look: THREE.Vector3 | null = null;
  private lookYaw = 0;
  private lookPitch = 0;
  private stride = 0;
  private gait = 0;
  private time: number;
  private blinkAt = 1.5;
  private mouth = 0;
  private gesture = 0;
  private away = false;

  constructor(id: PersonId) {
    this.id = id;
    const list: THREE.Bone[] = [];
    for (const name of BONES) {
      const bone = new THREE.Bone();
      bone.name = name;
      const { parent, at } = SKELETON[name];
      const p = parent ? SKELETON[parent].at : [0, 0, 0];
      bone.position.set(at[0] - p[0], at[1] - p[1], at[2] - p[2]);
      this.rest.set(name, bone.position.clone());
      if (parent) this.bones[parent].add(bone);
      this.bones[name] = bone;
      this.now[name] = [0, 0, 0];
      list.push(bone);
    }
    this.mesh = new THREE.SkinnedMesh(bodyOf(id, 'near'), crewMaterial());
    this.mesh.add(this.bones.hips);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.name = `crew-${id}`;
    this.object.name = id;
    this.object.scale.setScalar(LOOKS[id].scale);
    this.object.add(this.mesh);
    // Everybody out of step with everybody else.
    this.time = [...id].reduce((n, c) => n * 1.7 + c.charCodeAt(0) * 0.13, 0) % 20;
  }

  /** Takes up a pose over about `seconds`; at once for 0. */
  setPose(name: PoseName, seconds = 0.45): void {
    this.poseName = name;
    this.pose = POSES[name];
    this.blend = seconds <= 0 ? Infinity : 3.2 / seconds;
    if (seconds <= 0) this.update(0);
  }

  /** Makes their simpler body, ahead of its being wanted. */
  prepareFar(): void {
    bodyOf(this.id, 'far');
  }

  /** Whether they are drawn with it: they are across a room. */
  get far(): boolean {
    return this.away;
  }
  set far(on: boolean) {
    if (on === this.away) return;
    this.away = on;
    this.mesh.geometry = bodyOf(this.id, on ? 'far' : 'near');
  }

  /** Looks at a point in the world, or ahead again with null. */
  lookAt(point: THREE.Vector3 | null): void {
    this.look = point;
  }

  /** Where their eyes are, in the world. */
  eye(out: THREE.Vector3): THREE.Vector3 {
    return this.bones.lids.getWorldPosition(out);
  }

  place(x: number, z: number, yaw: number, y = 0): this {
    this.object.position.set(x, y, z);
    this.object.rotation.set(0, yaw, 0);
    return this;
  }

  update(dt: number): void {
    this.time += dt;
    const { bones, now, pose, time } = this;
    const k = this.blend === Infinity || dt === 0 ? 1 : 1 - Math.exp(-this.blend * dt);
    const going = THREE.MathUtils.clamp(this.speed / 0.9, 0, 1);
    this.gait += (going - this.gait) * (dt === 0 ? 1 : 1 - Math.exp(-9 * dt));
    const g = this.gait;
    const run = THREE.MathUtils.smoothstep(this.speed, 2.2, 4.2);
    this.stride += dt * (this.speed <= 0.02 ? 0 : THREE.MathUtils.lerp(4.4 + this.speed * 1.45, 11.2, run));

    const turn = (name: BoneName, x: number, y: number, z: number): void => {
      const a = now[name];
      a[0] += (x - a[0]) * k;
      a[1] += (y - a[1]) * k;
      a[2] += (z - a[2]) * k;
    };
    for (const name of BONES) {
      const p = (pose.bones as Partial<Record<BoneName, Turn>>)[name];
      turn(name, p?.[0] ?? 0, p?.[1] ?? 0, p?.[2] ?? 0);
    }
    this.drop += ((pose.drop ?? 0) - this.drop) * k;
    this.back += ((pose.back ?? 0) - this.back) * k;
    this.holding += ((pose.holds ? 1 : 0) - this.holding) * k;

    // Breathing, and the weight going from one foot to the other.
    const fast = 1 + this.worry * 1.4 + run * 1.2;
    const breath = Math.sin(time * 1.5 * fast);
    const sway = pose.still ? 0 : Math.sin(time * 0.43) * (1 - g);
    const s = this.stride;
    const sin = Math.sin(s);
    const swing = THREE.MathUtils.lerp(0.44, 0.86, run) * g;
    const knee = (p: number): number => THREE.MathUtils.lerp(0.95, 1.75, run) * Math.max(0, Math.cos(p + 0.35)) ** 1.4 * g + 0.1 * g;
    const set = (name: BoneName, x: number, y: number, z: number, keep = 1): void => {
      const a = now[name];
      bones[name].quaternion.setFromEuler(_e.set(a[0] * keep + x, a[1] * keep + y, a[2] * keep + z));
    };
    const calm = 1 - g;

    // Speaking: small, uneven, and never quite the same twice.
    this.gesture += ((this.talking ? 1 : 0) - this.gesture) * (dt === 0 ? 1 : 1 - Math.exp(-4 * dt));
    const say = this.gesture;
    const beat = Math.sin(time * 2.3) * 0.6 + Math.sin(time * 3.7 + 1) * 0.4;
    const beat2 = Math.sin(time * 1.9 + 2) * 0.6 + Math.sin(time * 3.1) * 0.4;

    // Looking: the head takes most of it, the chest a little, no further than a neck goes.
    let yaw = 0;
    let pitch = 0;
    if (this.look) {
      this.object.updateWorldMatrix(true, false);
      _v.copy(this.look);
      this.object.worldToLocal(_v);
      _w.copy(_v).sub(this.rest.get('hips')!);
      _w.y = _v.y - (1.655 - this.drop);
      const flat = Math.hypot(_w.x, _w.z);
      yaw = Math.atan2(_w.x, _w.z);
      pitch = -Math.atan2(_w.y, Math.max(0.25, flat));
      // Behind them: they do not wring their necks.
      if (Math.abs(yaw) > 1.9) yaw = pitch = 0;
      yaw = THREE.MathUtils.clamp(yaw, -1.25, 1.25);
      pitch = THREE.MathUtils.clamp(pitch, -0.5, 0.6);
    }
    const slow = dt === 0 ? 1 : 1 - Math.exp(-4.5 * dt);
    this.lookYaw += (yaw - this.lookYaw) * slow;
    this.lookPitch += (pitch - this.lookPitch) * slow;
    const seeing = this.look ? 1 : 0;

    set('hips', 0, -0.07 * sin * g, sway * 0.02 + 0.03 * Math.cos(s) * g);
    set('spine', run * 0.2 * g + breath * 0.004, this.lookYaw * 0.1 + 0.05 * sin * g, -sway * 0.018);
    set('chest', breath * 0.012 * fast ** 0.4 + run * 0.06 * g, this.lookYaw * 0.14 + 0.09 * sin * g + say * beat * 0.03, -sway * 0.012);
    set('neck', this.lookPitch * 0.35 - run * 0.1 * g, this.lookYaw * 0.3, 0, 1 - seeing * 0.75);
    set('head', this.lookPitch * 0.6 + say * beat * 0.045 - run * 0.1 * g + Math.sin(time * 0.61) * 0.012 * calm, this.lookYaw * 0.42 + Math.sin(time * 0.37) * 0.02 * calm, say * beat2 * 0.035 + sway * 0.012, 1 - seeing * 0.75);

    const elbow = THREE.MathUtils.lerp(-0.2, -1.62, run) * g;
    const full = pose.holds ? 0.35 : 1;
    // While they walk, a full hand stays up and only the other arm swings.
    set('armL', sin * swing * 0.8 + run * 0.12 * g + say * (-0.1 + beat * 0.07) * calm, 0, breath * 0.006 + say * 0.05 * calm, 1 - g * 0.75);
    set('foreL', elbow + say * (-0.42 + beat2 * 0.2) * calm * (pose.still ? 0.35 : 1), 0, say * beat * 0.1 * calm, 1 - g * 0.75);
    set('handL', say * beat * 0.12 * calm, 0, 0);
    set('armR', -sin * swing * 0.8 * full + run * 0.12 * g + say * (-0.08 + beat2 * 0.06) * calm * full, 0, -breath * 0.006, 1 - g * 0.75 * full);
    set('foreR', elbow * full + say * (-0.34 + beat * 0.2) * calm * full * (pose.still ? 0.35 : 1), 0, -say * beat2 * 0.08 * calm * full, 1 - g * 0.75 * full);
    set('handR', 0, 0, 0);

    const legs = 1 - g * 0.9;
    const thighL = -sin * swing - 0.08 * g - run * 0.18 * g;
    const thighR = sin * swing - 0.08 * g - run * 0.18 * g;
    const kneeL = knee(s);
    const kneeR = knee(s + Math.PI);
    set('legL', thighL, 0, -sway * 0.02, legs);
    set('legR', thighR, 0, -sway * 0.02, legs);
    set('shinL', kneeL, 0, 0, legs);
    set('shinR', kneeR, 0, 0, legs);
    // Feet flat while they stand or sit, toes down as they leave the deck.
    const sole = (leg: BoneName, shin: BoneName, l: number, n: number): number => -(now[leg][0] + now[shin][0] + now.hips[0]) * legs - (l + n) * 0.55 * g;
    set('footL', sole('legL', 'shinL', thighL, kneeL), 0, 0, 0);
    set('footR', sole('legR', 'shinR', thighR, kneeR), 0, 0, 0);
    if (this.poseName === 'lying' || this.poseName === 'situp') {
      set('footL', 0.5, 0, 0, 0);
      set('footR', 0.5, 0, 0, 0);
    }

    const hips = this.rest.get('hips')!;
    const bob = (Math.abs(Math.cos(s)) - 0.6) * THREE.MathUtils.lerp(0.022, 0.05, run) * g - run * 0.05 * g;
    bones.hips.position.set(hips.x + sway * 0.012, hips.y - this.drop + bob - Math.abs(sway) * 0.002, hips.z - this.back);

    // The face.
    this.blinkAt -= dt;
    let lid = 1;
    if (this.blinkAt < 0.16) {
      lid = Math.abs(this.blinkAt - 0.08) / 0.08;
      if (this.blinkAt <= 0) this.blinkAt = 1.6 + ((time * 7.31) % 1) * 3.6;
    }
    const open = Math.min(lid, this.awake);
    bones.lids.quaternion.setFromEuler(_e.set(THREE.MathUtils.lerp(0.78, -0.52 - this.worry * 0.14, open), 0, 0));
    const ex = THREE.MathUtils.clamp(this.lookPitch * 0.35 + Math.sin(time * 0.9) * 0.01, -0.3, 0.3);
    const ey = THREE.MathUtils.clamp(yaw - this.lookYaw * 0.86, -0.4, 0.4) + Math.sin(time * 0.53) * 0.03;
    bones.eyeL.quaternion.setFromEuler(_e.set(ex, ey, 0));
    bones.eyeR.quaternion.setFromEuler(_e.set(ex, ey, 0));
    const lift = 0.0035 * this.worry + say * 0.0016 * beat2;
    bones.browL.position.copy(this.rest.get('browL')!).y += lift;
    bones.browR.position.copy(this.rest.get('browR')!).y += lift;
    bones.browL.quaternion.setFromEuler(_e.set(0, 0, -0.2 * this.worry));
    bones.browR.quaternion.setFromEuler(_e.set(0, 0, 0.2 * this.worry));
    const words = this.talking ? Math.max(0, Math.sin(time * 13.5) * 0.55 + Math.sin(time * 8.1 + 1.3) * 0.45 + 0.25) * (Math.sin(time * 2.05) > -0.8 ? 1 : 0.15) : 0;
    this.mouth += (words - this.mouth) * (dt === 0 ? 1 : 1 - Math.exp(-22 * dt));
    bones.mouth.scale.set(1 - this.mouth * 0.16, 1 + this.mouth * 2.6, 1);
    bones.mouth.position.copy(this.rest.get('mouth')!).y -= this.mouth * 0.0045;
    bones.prop.scale.setScalar(Math.max(0.0001, this.holding));
    if (this.holding > 0.01) {
      // Level, whatever the arm does: everything the arm has turned it by, taken back.
      _q.copy(bones.hips.quaternion).multiply(bones.spine.quaternion).multiply(bones.chest.quaternion).multiply(bones.armR.quaternion).multiply(bones.foreR.quaternion).multiply(bones.handR.quaternion);
      bones.prop.quaternion.copy(_q).invert();
    }
  }

  dispose(): void {
    this.object.removeFromParent();
    this.mesh.skeleton.dispose();
  }
}

/** The bodies built so far go with the ship. */
export function forgetBodies(): void {
  for (const bodies of Object.values(geometries)) {
    for (const g of bodies.values()) g.dispose();
    bodies.clear();
  }
}
