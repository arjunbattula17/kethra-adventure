import * as THREE from 'three';
import { rockGeometry } from '../../galaxy/title/asteroids';
import type { RockShape } from '../../galaxy/title/asteroids';
import { getPointSprite } from '../../galaxy/spaceDressing';

/**
 * What the flight to Kethra draws many of (ApproachScene.ts): rocks, in batches of one model each, and
 * specks of dust and spark from fixed pools. Neither allocates once built.
 */

/** A rock model of mean radius 1: drawn at a scale of `r`, it is as big as the rules' rock of radius `r`. */
export function unitRock(detail: number, seed: number, shape: RockShape, stretch: THREE.Vector3): THREE.BufferGeometry {
  // Nearly round: the rules meet a rock as a sphere, and a long thin one would be met where it isn't.
  const geo = rockGeometry(detail, seed, shape, { stretch });
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  let mean = 0;
  for (let i = 0; i < pos.count; i++) mean += p.fromBufferAttribute(pos, i).length();
  geo.scale(pos.count / mean, pos.count / mean, pos.count / mean);
  return geo;
}

/**
 * One rock model drawn many times: each instance has a place (centre and radius, in world space) and a
 * spin (axis and angle), written here every frame and applied on the GPU (title/asteroids.ts,
 * PLACED_VERTEX). Drawn with the title screen's stone, so a rock looks the same wherever the game shows
 * one.
 */
export class RockBatch {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly spin: THREE.InstancedBufferAttribute;
  private readonly seed: THREE.InstancedBufferAttribute;
  private readonly capacity: number;
  private used = 0;

  constructor(model: THREE.BufferGeometry, material: THREE.ShaderMaterial, capacity: number) {
    this.capacity = capacity;
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = model.index;
    for (const name of ['position', 'normal', 'aCavity']) geo.setAttribute(name, model.getAttribute(name));
    // All zero to start with: every slot is drawn at no size, so the scene's warm-up frame uploads the
    // whole of each buffer and the first real frame has nothing left to send.
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.spin = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.seed = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < capacity; i++) this.spin.setXYZW(i, 0, 1, 0, 0);
    geo.setAttribute('aPlace', this.place);
    geo.setAttribute('aSpin', this.spin);
    geo.setAttribute('aSeed', this.seed);
    geo.instanceCount = capacity;
    this.mesh = new THREE.Mesh(geo, material);
    // Instances are anywhere in the sky; the mesh's own bounds mean nothing.
    this.mesh.frustumCulled = false;
  }

  begin(): void {
    this.used = 0;
  }

  /** `seed` (0 to 1) picks the rock's tumble axis and its tint. A full batch drops the rock. */
  add(x: number, y: number, z: number, radius: number, turn: number, seed: number): void {
    const i = this.used;
    if (i >= this.capacity) return;
    this.used++;
    this.place.setXYZW(i, x, y, z, radius);
    const ax = Math.sin(seed * 40);
    const ay = Math.cos(seed * 23);
    const az = Math.sin(seed * 71);
    const n = Math.hypot(ax, ay, az) || 1;
    this.spin.setXYZW(i, ax / n, ay / n, az / n, turn);
    this.seed.setX(i, seed);
  }

  end(): void {
    this.mesh.geometry.instanceCount = this.used;
    this.mesh.visible = this.used > 0;
    this.place.needsUpdate = true;
    this.spin.needsUpdate = true;
    this.seed.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}

/**
 * A fixed pool of additive specks: the dust off a struck rock, or its sparks. Each fades by dimming its
 * colour (the blend is additive, so black is gone). The oldest is reused when the pool is full, so a
 * burst never allocates and never fails.
 */
export class Motes {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly position: THREE.BufferAttribute;
  private readonly colour: THREE.BufferAttribute;
  private readonly velocity: Float32Array;
  private readonly base: Float32Array;
  private readonly life: Float32Array;
  private readonly span: Float32Array;
  private readonly capacity: number;
  private readonly drag: number;
  private next = 0;
  private live = 0;

  constructor(capacity: number, size: number, drag: number) {
    this.capacity = capacity;
    this.drag = drag;
    this.position = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.colour = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.velocity = new Float32Array(capacity * 3);
    this.base = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.span = new Float32Array(capacity).fill(1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', this.position);
    geo.setAttribute('color', this.colour);
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ vertexColors: true, size, map: getPointSprite(), sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    );
    this.points.frustumCulled = false;
  }

  /** Throws `count` specks out from a point at up to `speed`, on top of a drift down +Z, in a colour. */
  burst(x: number, y: number, z: number, count: number, speed: number, drift: number, seconds: number, r: number, g: number, b: number): void {
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % this.capacity;
      if (this.life[i] <= 0) this.live++;
      this.position.setXYZ(i, x, y, z);
      // A direction and a speed, cheaply: three throws, not normalised (it is dust).
      this.velocity[i * 3] = (Math.random() * 2 - 1) * speed;
      this.velocity[i * 3 + 1] = (Math.random() * 2 - 1) * speed;
      this.velocity[i * 3 + 2] = (Math.random() * 2 - 1) * speed + drift;
      const k = 0.5 + Math.random() * 0.5;
      this.base[i * 3] = r * k;
      this.base[i * 3 + 1] = g * k;
      this.base[i * 3 + 2] = b * k;
      this.life[i] = this.span[i] = seconds * (0.6 + Math.random() * 0.6);
    }
  }

  update(dt: number): void {
    this.points.visible = this.live > 0;
    if (this.live === 0) return;
    const pos = this.position.array as Float32Array;
    const col = this.colour.array as Float32Array;
    const slow = Math.max(0, 1 - this.drag * dt);
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue;
      const j = i * 3;
      this.life[i] -= dt;
      const k = this.life[i] <= 0 ? 0 : this.life[i] / this.span[i];
      if (k === 0) this.live--;
      // Fast to dim, slow to go: the eye reads it as cooling.
      const glow = k * k;
      for (let a = 0; a < 3; a++) {
        this.velocity[j + a] *= slow;
        pos[j + a] += this.velocity[j + a] * dt;
        col[j + a] = this.base[j + a] * glow;
      }
    }
    this.position.needsUpdate = true;
    this.colour.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
