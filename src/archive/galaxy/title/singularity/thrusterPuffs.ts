import * as THREE from 'three';
import { mulberry32 } from '../../../core/rng';
import { PUSH } from './shipPull';
import type { Puff } from './shipPull';

/**
 * The gas of the ship's attitude thrusters as they fail to hold it (shipPull.ts): each push is a handful of soft
 * grains thrown from its port and carried on with the ship's own way as it was then. One draw, hidden until the
 * fight. The grains are placed in the shader from when each was let go, so nothing is written from frame to frame.
 */
export interface ThrusterPuffs {
  points: THREE.Points;
  load(puffs: readonly Puff[]): void;
  /** Shows them as they are `t` seconds into the event. */
  set(t: number): void;
  dispose(): void;
}

const GRAINS = 30;

const VERTEX = /* glsl */ `
  attribute vec3 aJet;
  attribute vec3 aCarried;
  // When it is let go, how long it lasts, how big it is, how much of it there is.
  attribute vec4 aGrain;
  uniform float uNow;
  uniform float uHalf;
  varying float vThere;
  void main() {
    float age = max(uNow - aGrain.x, 0.0);
    float k = age / max(aGrain.y, 0.01);
    vec3 world = position + aCarried * age + aJet * (1.0 - exp(-5.0 * age)) / 5.0;
    vThere = uNow < aGrain.x || k >= 1.0 ? 0.0 : (1.0 - k) * (1.0 - k) * min(1.0, k * 14.0) * aGrain.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    gl_PointSize = clamp(uHalf * projectionMatrix[1][1] * aGrain.z * (0.3 + 1.7 * sqrt(k)) / max(gl_Position.w, 0.5), 1.0, 90.0);
    if (vThere <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  varying float vThere;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float d = dot(c, c);
    if (d > 1.0) discard;
    float a = (1.0 - d) * (1.0 - d) * vThere;
    gl_FragColor = vec4(vec3(0.74, 0.86, 1.0) * (0.8 + 1.2 * vThere), a);
  }
`;

export function buildThrusterPuffs(puffs: number): ThrusterPuffs {
  const n = puffs * GRAINS;
  const attribute = (size: number) => new THREE.BufferAttribute(new Float32Array(n * size), size);
  const geometry = new THREE.BufferGeometry();
  const from = attribute(3);
  const jet = attribute(3);
  const carried = attribute(3);
  const grain = attribute(4);
  geometry.setAttribute('position', from);
  geometry.setAttribute('aJet', jet);
  geometry.setAttribute('aCarried', carried);
  geometry.setAttribute('aGrain', grain);
  const now = { value: 0 };
  const half = { value: 400 };
  const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uNow: now, uHalf: half }, transparent: true, depthWrite: false });
  const points = new THREE.Points(geometry, material);
  points.name = 'title-ship-thruster-puffs';
  points.frustumCulled = false;
  points.renderOrder = 5;
  points.visible = false;
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer) => {
    half.value = (renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(size).y) / 2;
  };
  let last = 0;

  return {
    points,
    load(list) {
      const rand = mulberry32(0x9a55);
      const v = new THREE.Vector3();
      const aside = new THREE.Vector3();
      list.slice(0, puffs).forEach((p, i) => {
        for (let g = 0; g < GRAINS; g++) {
          const at = i * GRAINS + g;
          // Let go over the first moments of the push, the first of them fastest and straightest.
          const late = g / GRAINS;
          aside.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.34 + 0.5 * late);
          v.copy(p.jet).add(aside).normalize().multiplyScalar((15 - 11 * late) * (0.55 + 0.45 * p.strength) * (0.6 + 0.6 * rand()));
          p.from.toArray(from.array as Float32Array, at * 3);
          v.toArray(jet.array as Float32Array, at * 3);
          p.carried.toArray(carried.array as Float32Array, at * 3);
          grain.setXYZW(at, p.at + late * PUSH, p.seconds * (0.7 + 0.3 * rand()), (0.24 + 0.34 * rand()) * (0.7 + 0.5 * p.strength), 0.36 * p.strength);
        }
        last = Math.max(last, p.at + PUSH + p.seconds);
      });
      for (const a of [from, jet, carried, grain]) a.needsUpdate = true;
    },
    set(t) {
      now.value = t;
      points.visible = last > 0 && t < last;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
