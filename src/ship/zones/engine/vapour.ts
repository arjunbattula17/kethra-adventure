import * as THREE from 'three';
import { PAINT_CONTEXT } from '../../../core/paintCanvas';
import { mulberry32 } from '../../../core/rng';

/**
 * Steam, haze and drifting dust as soft sprites that face the camera (DECISIONS D-58): a fixed pool,
 * drawn in one call with the shader the ship's tinted decals already use, moved and turned to the
 * camera here. Nothing is made or thrown away in play, and nothing moves while its room is out of
 * sight (the room's own tick drives it).
 */
export interface Puff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Seconds it lives. */
  life: number;
  /** Its width as it starts and as it goes (metres). */
  from: number;
  to: number;
  /** Its thickest, 0 to 1. */
  alpha: number;
  /** How fast it loses its speed (per second), and gains height (metres a second a second). */
  drag: number;
  lift: number;
  /** Steam takes the light of the core; dust does not. */
  dust?: boolean;
}

/** Four soft clouds, two by two. */
function cloudTexture(): THREE.CanvasTexture {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S * 2;
  const g = canvas.getContext('2d', PAINT_CONTEXT)!;
  const rng = mulberry32(0x57ea);
  for (let i = 0; i < 4; i++) {
    const cx = (i % 2) * S + S / 2;
    const cy = Math.floor(i / 2) * S + S / 2;
    for (let k = 0; k < 26; k++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * S * 0.24;
      const r = S * (0.1 + rng() * 0.14);
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      const soft = g.createRadialGradient(x, y, 0, x, y, r);
      soft.addColorStop(0, 'rgba(255,255,255,0.17)');
      soft.addColorStop(0.5, 'rgba(255,255,255,0.08)');
      soft.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = soft;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _eye = new THREE.Vector3();

export class Vapour {
  readonly mesh: THREE.Mesh;
  private readonly max: number;
  private readonly puffs: (Puff & { age: number; turn: number; spin: number; tile: number })[] = [];
  private readonly spare: (Puff & { age: number; turn: number; spin: number; tile: number })[] = [];
  private readonly position: THREE.BufferAttribute;
  private readonly color: THREE.BufferAttribute;
  private readonly uv: THREE.BufferAttribute;
  /** Nothing rises past this: it spreads under it. */
  private readonly ceiling: number;

  constructor(max: number, ceiling: number) {
    this.max = max;
    this.ceiling = ceiling;
    const geo = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(max * 12), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    this.color = new THREE.BufferAttribute(new Float32Array(max * 16), 4).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    this.uv = new THREE.BufferAttribute(new Float32Array(max * 8), 2).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    geo.setAttribute('position', this.position);
    geo.setAttribute('color', this.color);
    geo.setAttribute('uv', this.uv);
    const index = new Uint16Array(max * 6);
    for (let i = 0; i < max; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: cloudTexture(), transparent: true, depthWrite: false, vertexColors: true }));
    this.mesh.name = 'vapour';
    // The room's tick only runs while the room is in sight, which is all the culling it needs.
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  get alive(): number {
    return this.puffs.length;
  }

  /** None left. */
  clear(): void {
    this.spare.push(...this.puffs);
    this.puffs.length = 0;
    this.mesh.geometry.setDrawRange(0, 0);
  }

  add(p: Puff): void {
    if (this.puffs.length >= this.max) return;
    const puff = this.spare.pop() ?? ({} as (typeof this.puffs)[number]);
    Object.assign(puff, { dust: false }, p, { age: 0, turn: Math.random() * Math.PI * 2, spin: (Math.random() - 0.5) * 0.9, tile: Math.floor(Math.random() * 4) });
    this.puffs.push(puff);
  }

  /**
   * @param light how bright the room's own lamps leave steam, and how much of the core's colour each
   *   puff takes: called with a puff's place, writes red, green and blue
   */
  update(dt: number, camera: THREE.Camera, light: (x: number, y: number, z: number, out: THREE.Color) => void, out: THREE.Color): void {
    const { puffs } = this;
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.spare.push(p);
        puffs[i] = puffs[puffs.length - 1];
        puffs.pop();
        continue;
      }
      const slow = Math.exp(-p.drag * dt);
      p.vx *= slow;
      p.vy = p.vy * slow + p.lift * dt;
      p.vz *= slow;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.turn += p.spin * dt;
      if (p.y > this.ceiling) {
        // Pooling under the ceiling: what was rising spreads.
        const push = Math.max(0, p.vy) * 0.8;
        const a = p.turn * 7.3;
        p.vx += Math.cos(a) * push;
        p.vz += Math.sin(a) * push;
        p.vy = 0;
        p.y = this.ceiling;
      }
    }
    _right.setFromMatrixColumn(camera.matrixWorld, 0);
    _up.setFromMatrixColumn(camera.matrixWorld, 1);
    _eye.setFromMatrixPosition(camera.matrixWorld);
    const pos = this.position.array as Float32Array;
    const col = this.color.array as Float32Array;
    const uv = this.uv.array as Float32Array;
    puffs.forEach((p, i) => {
      const k = p.age / p.life;
      const half = (p.from + (p.to - p.from) * Math.sqrt(k)) / 2;
      // A puff about to swallow the eye thins out and is gone: it would only be a grey sheet over the
      // whole view, and a dozen of those at once is the dearest thing in the room to draw.
      const clear = Math.min(1, Math.max(0, (Math.hypot(p.x - _eye.x, p.y - _eye.y, p.z - _eye.z) - 0.5) / (0.7 + half)));
      // Quickly there, slowly gone.
      const alpha = p.alpha * Math.min(1, k / 0.12) * (1 - k) ** 1.4 * clear;
      const c = clear === 0 ? 0 : Math.cos(p.turn) * half;
      const s = clear === 0 ? 0 : Math.sin(p.turn) * half;
      const u0 = (p.tile % 2) * 0.5;
      const v0 = p.tile > 1 ? 0 : 0.5;
      if (p.dust) out.setRGB(0.55, 0.5, 0.42);
      else light(p.x, p.y, p.z, out);
      for (let v = 0; v < 4; v++) {
        const a = v === 0 || v === 3 ? -1 : 1;
        const b = v < 2 ? -1 : 1;
        const across = a * c - b * s;
        const up = a * s + b * c;
        const o = (i * 4 + v) * 3;
        pos[o] = p.x + _right.x * across + _up.x * up;
        pos[o + 1] = p.y + _right.y * across + _up.y * up;
        pos[o + 2] = p.z + _right.z * across + _up.z * up;
        const at = (i * 4 + v) * 4;
        col[at] = out.r;
        col[at + 1] = out.g;
        col[at + 2] = out.b;
        col[at + 3] = alpha;
        uv[(i * 4 + v) * 2] = u0 + (a > 0 ? 0.5 : 0);
        uv[(i * 4 + v) * 2 + 1] = v0 + (b > 0 ? 0.5 : 0);
      }
    });
    const n = puffs.length;
    this.mesh.geometry.setDrawRange(0, n * 6);
    if (n === 0) return;
    for (const [attr, per] of [[this.position, 12], [this.color, 16], [this.uv, 8]] as const) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, n * per);
      attr.needsUpdate = true;
    }
  }
}
