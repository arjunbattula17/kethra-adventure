import * as THREE from 'three';
import { motion, stepSpring } from '../motion';
import type { SpringConfig } from '../motion';
import { PlayerController } from '../player/PlayerController';
import { drift } from './timing';

/** A knock's own motion: how hard it throws the view, in radians and metres a second. */
export interface Knock {
  yaw?: number;
  pitch?: number;
  roll?: number;
  x?: number;
  y?: number;
  z?: number;
}

const AXES = ['yaw', 'pitch', 'roll', 'x', 'y', 'z'] as const;
type Axis = (typeof AXES)[number];
/** The most the shaking adds at full trauma. */
const SHAKE: Record<Axis, number> = { yaw: 0.022, pitch: 0.026, roll: 0.034, x: 0.03, y: 0.03, z: 0.012 };
/** Below 10 Hz: at 30 frames a second a faster shake is only noise. */
const RATE = 8.5;
const RECOIL: SpringConfig = { omega: 9, zeta: 0.36 };

/**
 * The weight of a camera, on top of wherever the scene has put it: a breath of handheld drift, a knock
 * that throws it one way and lets it swing back on a spring, and a shaking that dies with the square of
 * its cause (Squirrel Eiserloh's "trauma": a small hit barely shows, a big one is violent). Offsets are
 * in the camera's own axes, applied after the shot's own move, so they never disturb it.
 *
 * All of it obeys the Camera shake setting, and there is none under reduced motion.
 */
export class CameraRig {
  /** Slow unsteadiness, in degrees; 0 is a tripod. */
  handheld = 0;
  /** How fast the shaking dies, per second. */
  settle = 0.9;
  /** The unsteadiness as it is now, on its way to `handheld`: it comes and goes, and is never switched. */
  private hand = 0;
  private trauma = 0;
  private clock = 0;
  private readonly recoil = Object.fromEntries(AXES.map((a) => [a, { x: 0, v: 0 }])) as Record<Axis, { x: number; v: number }>;
  private readonly spring: SpringConfig;

  constructor(spring: SpringConfig = RECOIL) {
    this.spring = spring;
  }

  private get strength(): number {
    return motion.reduced ? 0 : PlayerController.shake / 0.6;
  }

  /** Shaking of `trauma` (0 to 1, added to what is left), and a throw. */
  hit(trauma: number, knock: Knock = {}): void {
    this.trauma = Math.min(1, this.trauma + trauma);
    for (const a of AXES) this.recoil[a].v += knock[a] ?? 0;
  }

  /** Holds the shaking at no less than this: an engine straining, a hull under load. */
  rumble(level: number): void {
    this.trauma = Math.max(this.trauma, level);
  }

  apply(camera: THREE.PerspectiveCamera, dt: number): void {
    this.clock += dt;
    this.trauma = Math.max(0, this.trauma - this.settle * dt);
    this.hand += (this.handheld - this.hand) * (1 - Math.exp(-3.5 * dt));
    for (const a of AXES) stepSpring(this.recoil[a], 0, this.spring, dt);
    const k = this.strength;
    if (k === 0) return;
    const hand = (this.hand * Math.PI) / 180;
    const slow = this.clock * 0.42;
    camera.rotateY(this.at('yaw', 1, k) + drift(slow, 21) * hand * k);
    camera.rotateX(this.at('pitch', 2, k) + drift(slow * 1.13, 22) * hand * 0.8 * k);
    camera.rotateZ(this.at('roll', 3, k) + drift(slow * 0.71, 23) * hand * 0.5 * k);
    camera.translateX(this.at('x', 4, k));
    camera.translateY(this.at('y', 5, k));
    camera.translateZ(this.at('z', 6, k));
  }

  /** One axis's knock and shaking, as they are now; `i` picks its noise. */
  private at(a: Axis, i: number, k: number): number {
    const t = this.clock * RATE;
    return (this.recoil[a].x + this.trauma * this.trauma * SHAKE[a] * (drift(t, i) * 0.7 + drift(t * 2.1, i + 9) * 0.3)) * k;
  }

  /** Still, at once. */
  rest(): void {
    this.trauma = 0;
    this.handheld = this.hand = 0;
    for (const a of AXES) this.recoil[a].x = this.recoil[a].v = 0;
  }
}
