import * as THREE from 'three';
import { SKY_ORDER } from '../galaxy/spaceSky';
import { bakeInto } from '../galaxy/title/bake';
import { unbounded } from './unbounded';

/**
 * Deep sky for the cutscenes outside: clouds of gas, dark lanes and filaments right round the ship,
 * worked out once on the card into one map (noise in three dimensions, so it has no seam and no pinch
 * at the poles) and read once a pixel from then on. The map holds shapes only; the colours are the
 * scene's, so one bake serves the sky before the white sky and the strange one after it, and each of
 * the four endings its own.
 */
const BAKE = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform int uLoop;
  uniform vec3 uSeed;
  float h31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float n3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fbm3(vec3 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < uLoop; i++) {
      s += a * n3(p);
      p = p * 2.03 + vec3(17.1, 9.3, 5.7);
      a *= 0.5;
    }
    return s / 0.97;
  }
  void main() {
    float lon = (vUv.x - 0.5) * 6.28318531;
    float lat = (vUv.y - 0.5) * 3.14159265;
    vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
    vec3 p = d * 1.7 + uSeed + 20.0;
    vec3 warp = vec3(fbm3(p), fbm3(p + 5.2), fbm3(p + 9.7)) - 0.5;
    float gas = fbm3(p * 1.25 + warp * 2.4);
    float lanes = fbm3(p * 2.3 + warp * 3.6 + 3.0);
    float ridge = 1.0 - abs(fbm3(p * 2.9 + warp * 4.4 + 7.0) * 2.0 - 1.0);
    float veil = fbm3(p * 5.5 + warp * 5.0 + 13.0);
    gl_FragColor = vec4(smoothstep(0.36, 0.78, gas), smoothstep(0.48, 0.7, lanes), pow(clamp(ridge, 0.0, 1.0), 5.0) * smoothstep(0.42, 0.66, gas), veil);
  }
`;

const VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position.z = gl_Position.w;
  }
`;
const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform vec3 uFar;
  uniform vec3 uGas;
  uniform vec3 uHot;
  uniform vec3 uStar;
  uniform vec3 uStarDir;
  uniform float uGain;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    vec2 uv = vec2(atan(d.z, d.x) / 6.28318531 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5);
    // One level only: at the seam the map's own coordinate jumps, and a mip picked from that is a line.
    vec4 s = textureLod(uMap, uv, 0.0);
    float body = s.r * (0.35 + 0.9 * s.a);
    // The star lights the gas round it from inside.
    float near = max(dot(d, uStarDir), 0.0);
    float glow = pow(near, 6.0) * 0.5 + pow(near, 40.0) * 0.8;
    vec3 col = uFar * (0.35 + 0.65 * s.a) + uGas * body * body * (1.0 + 2.2 * glow);
    col += uHot * s.b * body * (0.6 + 2.0 * glow);
    col += uStar * glow * (0.25 + 0.9 * body);
    col *= 1.0 - 0.8 * s.g * smoothstep(0.02, 0.4, body);
    // Dithered: a gradient this dark bands in eight bits.
    float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    gl_FragColor = vec4(max(col * uGain + (n - 0.5) * 0.0016, 0.0), 1.0);
  }
`;

/** A sky's colours, all linear and dim: this is what is behind everything else. */
export interface NebulaLook {
  /** Where there is nothing. */
  far: THREE.ColorRepresentation;
  gas: THREE.ColorRepresentation;
  /** The filaments. */
  hot: THREE.ColorRepresentation;
  /** What the star adds to the gas about it. */
  star: THREE.ColorRepresentation;
}

export interface Nebula {
  /** Turn it to put another part of the sky in view. */
  mesh: THREE.Mesh;
  /** Toward the star, in the world. */
  star: THREE.Vector3;
  look(l: NebulaLook, gains?: [far: number, gas: number, hot: number, star: number]): void;
  setGain(k: number): void;
  update(camera: THREE.Camera): void;
  dispose(): void;
}

export async function buildNebula(renderer: THREE.WebGLRenderer, o: { seed: number; low: boolean; pace?: () => Promise<void> }): Promise<Nebula> {
  const width = o.low ? 1024 : 2048;
  const target = new THREE.WebGLRenderTarget(width, width / 2, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  target.texture.name = 'cinema-nebula';
  await bakeInto(renderer, target, BAKE, { uLoop: { value: 5 }, uSeed: { value: new THREE.Vector3(o.seed * 1.37, o.seed * 0.71, o.seed * 2.13) } }, { strips: o.low ? 4 : 10, pace: o.pace });
  const star = new THREE.Vector3(0, 0, -1);
  const starLocal = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const uniforms = {
    uMap: { value: target.texture },
    uFar: { value: new THREE.Color() },
    uGas: { value: new THREE.Color() },
    uHot: { value: new THREE.Color() },
    uStar: { value: new THREE.Color() },
    uStarDir: { value: starLocal },
    uGain: { value: 1 },
  };
  const mesh = unbounded(new THREE.Mesh(new THREE.SphereGeometry(9.5, 32, 16), new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending })));
  mesh.name = 'cinema-nebula';
  // Over the dark dome, under the stars, and like them behind all that is solid (spaceSky.ts). Not marked
  // transparent: it would then be sorted among the lights and the air of the scene.
  mesh.renderOrder = SKY_ORDER + 1;
  return {
    mesh,
    star,
    look(l, [far, gas, hot, glow] = [1, 1, 1, 1]) {
      uniforms.uFar.value.set(l.far).multiplyScalar(far);
      uniforms.uGas.value.set(l.gas).multiplyScalar(gas);
      uniforms.uHot.value.set(l.hot).multiplyScalar(hot);
      uniforms.uStar.value.set(l.star).multiplyScalar(glow);
    },
    setGain(k) {
      uniforms.uGain.value = k;
      mesh.visible = k > 0;
    },
    update(camera) {
      camera.getWorldPosition(mesh.position);
      starLocal.copy(star).applyQuaternion(turn.copy(mesh.quaternion).invert());
    },
    dispose() {
      target.dispose();
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    },
  };
}
