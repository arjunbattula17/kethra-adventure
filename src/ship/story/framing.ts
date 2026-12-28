import * as THREE from 'three';
import type { PersonId } from '../crew/looks';
import type { Pose, WakeDirector } from '../wake/WakeDirector';
import { SPEECH } from '../../content/tuning';
import { ease, motion } from '../../motion';
import type { Framed } from './talk';

const F = SPEECH.FRAME;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const DEG = Math.PI / 180;
const L = THREE.MathUtils.lerp;

/** Somebody to be looked at while they are spoken to. */
export interface Face {
  /** Where their face is, now, left in `out`. */
  at(out: THREE.Vector3): THREE.Vector3;
  /** How near and how far off they are comfortably looked at from, across the deck in metres. */
  from: readonly [number, number];
  /** How much of them is in the picture, up and down, in metres. */
  tall: number;
  /** How high the eye is for them, if not standing. */
  eye?: number;
}

/** How somebody is seen from a place: a little to the left of the middle, and as large in the picture whether they are near or farther off. */
export function view(from: { x: number; z: number; eye: number }, at: THREE.Vector3, tall: number, aspect: number): { yaw: number; pitch: number; lens: number } {
  const dx = at.x - from.x;
  const dz = at.z - from.z;
  const far = Math.max(0.5, Math.hypot(dx, dz));
  const lens = THREE.MathUtils.clamp((2 * Math.atan(tall / 2 / far)) / DEG, ...F.LENS);
  const high = Math.tan((lens * DEG) / 2);
  return { yaw: Math.atan2(-dx, -dz) - Math.atan(F.LEFT * high * aspect), pitch: Math.atan2(at.y - from.eye, far) - Math.atan(F.UP * high), lens };
}

/** How much of a person is in the picture in a scene of theirs, up and down, in metres. */
export const PERSON = 1.35;

/**
 * In a scene that has the eye already: turns it to one of the people in it, to talk to them, from where it is or from
 * `from`. If they are on their way somewhere it goes with them, until `there`.
 */
export async function regard(d: WakeDirector, who: PersonId, seconds: number, { from = d.pose(), there }: { from?: Pose; there?: Promise<unknown> } = {}): Promise<void> {
  const was = d.pose();
  const wide = d.scene.camera.fov;
  const face = new THREE.Vector3();
  const seen = () => view(from, d.cast.get(who).eye(face), PERSON, d.scene.camera.aspect);
  let walking = there !== undefined;
  void there?.then(() => (walking = false));
  if (motion.reduced) {
    while (walking && !d.disposed) await d.play(0.1, () => {});
    if (d.disposed) return;
    const { yaw, pitch, lens } = seen();
    return d.look(was, { ...from, yaw, pitch }, seconds, lens);
  }
  const to = seen();
  let last = 0;
  const go = (k: number, elapsed: number) => {
    const now = seen();
    const f = 1 - Math.exp((last - elapsed) * F.FOLLOW);
    last = elapsed;
    to.yaw += wrap(now.yaw - to.yaw) * f;
    to.pitch += (now.pitch - to.pitch) * f;
    to.lens += (now.lens - to.lens) * f;
    const e = ease.standard(k);
    d.standAt({ x: L(was.x, from.x, e), z: L(was.z, from.z, e), eye: L(was.eye, from.eye, e), yaw: was.yaw + wrap(to.yaw - was.yaw) * e, pitch: L(was.pitch, to.pitch, e) });
    d.lens(L(wide, to.lens, e));
  };
  await d.play(seconds, go);
  while (walking && !d.disposed) {
    last = 0;
    await d.play(0.2, (_, elapsed) => go(1, elapsed));
  }
}

/**
 * The eye while the player talks to somebody: half a second to where they are well seen, a little to the left of the
 * middle, with room beside them for what can be said; with them, if they move; and half a second back to where it was.
 * The player's feet are still meanwhile. Under reduced motion it is there and back in a cut.
 */
export class Framing implements Framed {
  private readonly d: WakeDirector;
  private readonly face: Face;
  /** Stays where it is, and only turns: a seat. The hands are the scene's to give back. */
  private readonly seated: boolean;
  private was!: Pose;
  private to!: Pose;
  private lens = 0;
  private wide = 0;
  private k = 0;
  private way: 1 | -1 = 1;
  private held = -1;
  private arrived: (() => void) | null = null;
  private readonly look = new THREE.Vector3();

  constructor(d: WakeDirector, face: Face, seated = false) {
    this.d = d;
    this.face = face;
    this.seated = seated;
  }

  begin(): Promise<void> {
    const { d } = this;
    d.takeControl(false);
    this.held = d.held;
    this.was = d.pose();
    this.wide = d.scene.camera.fov;
    this.to = { ...this.was };
    this.k = 0;
    this.way = 1;
    this.stand();
    this.aim(1);
    return this.go();
  }

  end(): Promise<void> {
    const { d } = this;
    if (d.disposed) return Promise.resolve();
    if (d.held !== this.held) {
      // Another scene has the eye by now: it has its own lens back, and that is all.
      d.lens(this.wide);
      return Promise.resolve();
    }
    this.way = -1;
    return this.go().then(() => {
      if (d.disposed || d.held !== this.held) return;
      d.scene.onTick = null;
      if (!this.seated) d.handControl();
    });
  }

  private go(): Promise<void> {
    if (motion.reduced) this.k = this.way > 0 ? 1 : 0;
    this.reach();
    return new Promise((resolve) => {
      this.arrived = resolve;
      this.d.scene.onTick = (dt) => this.tick(dt);
      if (motion.reduced) this.tick(0);
    });
  }

  /** Where to stand for them: as near as is comfortable, on the line to them, and never through anything. */
  private stand(): void {
    const { was, to, face, look } = this;
    face.at(look);
    to.eye = this.seated ? was.eye : (face.eye ?? was.eye);
    if (this.seated) return;
    const dx = was.x - look.x;
    const dz = was.z - look.z;
    const far = Math.hypot(dx, dz) || 1;
    const want = THREE.MathUtils.clamp(far, ...face.from);
    // No farther than a step or two in the time there is.
    const step = THREE.MathUtils.clamp(want - far, -F.STEP, F.STEP);
    for (let share = 1; share > 0.05; share -= 0.2) {
      const x = look.x + (dx / far) * (far + step * share);
      const z = look.z + (dz / far) * (far + step * share);
      if (!this.d.scene.player.fits(x, z)) continue;
      to.x = x;
      to.z = z;
      return;
    }
  }

  /** Turns to where their face is by now: all the way, or `k` of it. */
  private aim(k: number): void {
    const { to, face } = this;
    const { yaw, pitch, lens } = view(to, face.at(this.look), face.tall, this.d.scene.camera.aspect);
    this.lens += (lens - this.lens) * k;
    to.yaw += wrap(yaw - to.yaw) * k;
    to.pitch += (pitch - to.pitch) * k;
  }

  private tick(dt: number): void {
    const { d, was, to } = this;
    if (d.held !== this.held) return this.reach();
    this.k = THREE.MathUtils.clamp(this.k + (this.way * dt) / F.SECONDS, 0, 1);
    this.aim(1 - Math.exp(-dt * F.FOLLOW));
    const e = ease.standard(this.k);
    d.standAt({ x: L(was.x, to.x, e), z: L(was.z, to.z, e), eye: L(was.eye, to.eye, e), yaw: was.yaw + wrap(to.yaw - was.yaw) * e, pitch: L(was.pitch, to.pitch, e) });
    d.lens(L(this.wide, this.lens, e));
    if (this.k === (this.way > 0 ? 1 : 0)) this.reach();
  }

  private reach(): void {
    const { arrived } = this;
    this.arrived = null;
    arrived?.();
  }
}
