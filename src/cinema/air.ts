import * as THREE from 'three';
import { mulberry32 } from '../core/rng';
import { HASH } from './glsl';
import { unbounded } from './unbounded';

/** How many beams can light the dust. */
export const BEAMS = 4;

/** A lamp's beam, as the air shows it: a cone from `at` toward `to`, `spread` its half angle's tangent. */
export interface Beam {
  at: THREE.Vector3;
  to: THREE.Vector3;
  /** The cone's radius where it leaves the lamp, and where it ends (metres). */
  from: number;
  spread: number;
  color: THREE.Color;
  /** Its strength now: the scene drives it. */
  level: number;
}

const SHAFT_VERTEX = /* glsl */ `
  attribute vec3 iAt;
  attribute vec3 iTo;
  attribute vec4 iColor;
  attribute vec2 iWidth;
  varying float vAlong;
  varying vec3 vNormalV;
  varying vec3 vView;
  varying vec3 vWorld;
  varying vec3 vColor;
  void main() {
    vec3 axis = iTo - iAt;
    float len = length(axis);
    vec3 d = axis / len;
    vec3 side = normalize(abs(d.y) < 0.9 ? cross(d, vec3(0.0, 1.0, 0.0)) : cross(d, vec3(1.0, 0.0, 0.0)));
    vec3 other = cross(d, side);
    // The unit cylinder: position.y runs 0 at the lamp to 1 at the end.
    float r = mix(iWidth.x, iWidth.y, position.y);
    vec3 out1 = side * position.x + other * position.z;
    vec3 world = iAt + axis * position.y + out1 * r;
    vAlong = position.y;
    vWorld = world;
    vec4 mv = viewMatrix * vec4(world, 1.0);
    vView = mv.xyz;
    vec3 n = normalize(out1 * len - d * (iWidth.y - iWidth.x));
    vNormalV = mat3(viewMatrix) * n;
    vColor = iColor.rgb * iColor.a;
    gl_Position = iColor.a > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
  }
`;
const SHAFT_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uTime;
  varying float vAlong;
  varying vec3 vNormalV;
  varying vec3 vView;
  varying vec3 vWorld;
  varying vec3 vColor;
  ${HASH}
  void main() {
    // Thick through its middle, thin at its edge: as a cone of lit air looks from outside.
    float face = abs(dot(normalize(vNormalV), normalize(vView)));
    float along = clamp(vAlong, 0.0, 1.0);
    float k = face * face * face * (1.0 - along) * (1.0 - along) * smoothstep(0.0, 0.03, along);
    k *= smoothstep(0.2, 1.4, length(vView));
    // Slow smoke in it.
    float smoke = cNoise(vWorld.xz * 1.9 + vec2(uTime * 0.09, vWorld.y * 1.3 - uTime * 0.06)) * 0.6 + cNoise(vWorld.xy * 4.1 - uTime * 0.11) * 0.4;
    gl_FragColor = vec4(vColor * k * (0.45 + 0.9 * smoke) + (cDither(gl_FragCoord.xy) - 0.5) / 510.0, 1.0);
  }
`;

const MOTE_VERTEX = /* glsl */ `
  attribute vec2 aSeed;
  uniform float uTime;
  uniform vec3 uEye;
  uniform vec3 uHalf;
  uniform vec3 uDrifted;
  uniform vec3 uJolt;
  uniform float uPixelRatio;
  uniform vec3 uAmbient;
  uniform vec3 uBeamAt[${BEAMS}];
  uniform vec3 uBeamDir[${BEAMS}];
  uniform vec3 uBeamColor[${BEAMS}];
  uniform vec3 uBeamShape[${BEAMS}];
  varying vec3 vLit;
  void main() {
    vec3 curl = vec3(sin(uTime * 0.31 + aSeed.x * 40.0), cos(uTime * 0.23 + aSeed.y * 30.0) * 0.6, sin(uTime * 0.19 + aSeed.x * 70.0)) * 0.12;
    vec3 p = position * uHalf + uDrifted * (0.5 + aSeed.x) + uJolt * (0.4 + 1.2 * aSeed.y) + curl;
    // The same dust everywhere: what drifts out of one side of the box round the eye comes in at the other.
    vec3 rel = mod(p - uEye + uHalf, uHalf * 2.0) - uHalf;
    vec3 world = uEye + rel;
    vec3 lit = uAmbient;
    for (int i = 0; i < ${BEAMS}; i++) {
      vec3 d = world - uBeamAt[i];
      float along = dot(d, uBeamDir[i]);
      float k = clamp(along / uBeamShape[i].z, 0.0, 1.0);
      float r = length(d - uBeamDir[i] * along) / mix(uBeamShape[i].x, uBeamShape[i].y, k);
      lit += uBeamColor[i] * step(0.0, along) * (1.0 - smoothstep(0.55, 1.05, r)) * (1.0 - k) * (1.0 - k * 0.5);
    }
    vec3 e = abs(rel) / uHalf;
    float edge = 1.0 - smoothstep(0.75, 1.0, max(e.x, max(e.y, e.z)));
    vec4 mv = viewMatrix * vec4(world, 1.0);
    float dist = max(-mv.z, 0.01);
    float glint = 0.55 + 0.45 * sin(uTime * (0.9 + aSeed.x * 2.0) + aSeed.y * 50.0);
    vLit = lit * edge * glint * smoothstep(0.12, 0.6, dist);
    gl_PointSize = clamp((5.0 + 9.0 * aSeed.x * aSeed.x) / dist, 1.0, 9.0) * uPixelRatio;
    gl_Position = projectionMatrix * mv;
  }
`;
const MOTE_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec3 vLit;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    gl_FragColor = vec4(vLit * exp(-r * r * 4.0) * (1.0 - smoothstep(0.7, 1.0, r)), 1.0);
  }
`;

/**
 * The air of a room as a camera sees it: up to four beams of lit haze, and dust that shows where they
 * fall and is dark where they do not. Two draws, moved by the card; the beams' strengths are the scene's,
 * so a lamp that comes on lights its shaft and its dust with it.
 */
const STILL_AIR = new THREE.Vector3(0.012, -0.02, 0.008);

export class Air {
  readonly group = new THREE.Group();
  readonly beams: Beam[];
  /** Metres a second the dust drifts. */
  readonly drift = STILL_AIR.clone();
  /** How far it has drifted by now: added up as it goes, so a scene may change `drift` without moving the dust. */
  private readonly drifted = new THREE.Vector3();
  /** What the dust catches where no beam falls. */
  readonly ambient = new THREE.Color(0, 0, 0);
  /** How far a knock has thrown the dust (metres): the scene eases it. */
  readonly jolt = new THREE.Vector3();
  /** How much of the light the haze itself shows, against the dust. */
  haze = 1;
  private readonly shafts: THREE.Mesh;
  private readonly motes: THREE.Points;
  private readonly time = { value: 0 };
  private readonly at: THREE.InstancedBufferAttribute;
  private readonly to: THREE.InstancedBufferAttribute;
  private readonly color: THREE.InstancedBufferAttribute;
  private readonly width: THREE.InstancedBufferAttribute;
  private readonly u;

  constructor(motes: number, half = new THREE.Vector3(5, 2.6, 5)) {
    this.group.name = 'cinema-air';
    this.beams = Array.from({ length: BEAMS }, () => ({ at: new THREE.Vector3(), to: new THREE.Vector3(0, -1, 0), from: 0.2, spread: 1, color: new THREE.Color(1, 1, 1), level: 0 }));

    const tube = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = tube.index;
    geo.setAttribute('position', tube.getAttribute('position'));
    geo.instanceCount = BEAMS;
    const attr = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(BEAMS * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.at = attr(3);
    this.to = attr(3);
    this.color = attr(4);
    this.width = attr(2);
    geo.setAttribute('iAt', this.at);
    geo.setAttribute('iTo', this.to);
    geo.setAttribute('iColor', this.color);
    geo.setAttribute('iWidth', this.width);
    this.shafts = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: SHAFT_VERTEX, fragmentShader: SHAFT_FRAGMENT, uniforms: { uTime: this.time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.shafts.name = 'cinema-shafts';
    this.shafts.renderOrder = 5;

    const rand = mulberry32(0xd057);
    const pos = new Float32Array(motes * 3);
    const seed = new Float32Array(motes * 2);
    for (let i = 0; i < motes * 3; i++) pos[i] = rand() * 2 - 1;
    for (let i = 0; i < motes * 2; i++) seed[i] = rand();
    const dust = new THREE.BufferGeometry();
    dust.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dust.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
    const vectors = () => Array.from({ length: BEAMS }, () => new THREE.Vector3());
    this.u = {
      uTime: this.time,
      uEye: { value: new THREE.Vector3() },
      uHalf: { value: half },
      uDrifted: { value: this.drifted },
      uJolt: { value: this.jolt },
      uPixelRatio: { value: 1 },
      uAmbient: { value: this.ambient },
      uBeamAt: { value: vectors() },
      uBeamDir: { value: vectors().map((v) => v.set(0, -1, 0)) },
      uBeamColor: { value: Array.from({ length: BEAMS }, () => new THREE.Color(0, 0, 0)) },
      uBeamShape: { value: vectors().map((v) => v.set(0.2, 1, 3)) },
    };
    this.motes = new THREE.Points(dust, new THREE.ShaderMaterial({ vertexShader: MOTE_VERTEX, fragmentShader: MOTE_FRAGMENT, uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.motes.name = 'cinema-motes';
    this.motes.renderOrder = 6;
    this.motes.onBeforeRender = (r) => {
      this.u.uPixelRatio.value = r.getPixelRatio();
    };
    this.group.add(unbounded(this.shafts), unbounded(this.motes));
    this.show(false);
  }

  /** Each part is hidden itself, not the group: the engine's warm-up draws hidden parts, not hidden groups. */
  show(on: boolean): void {
    this.shafts.visible = this.motes.visible = on;
  }

  /** How much of the dust is drawn, 0 to 1: less on a weak machine. */
  share(k: number): void {
    this.motes.geometry.setDrawRange(0, Math.round(this.motes.geometry.getAttribute('position').count * k));
  }

  update(dt: number, camera: THREE.Camera): void {
    this.time.value += dt;
    this.drifted.addScaledVector(this.drift, dt);
    camera.getWorldPosition(this.u.uEye.value);
    let lit = false;
    this.beams.forEach((b, i) => {
      this.at.setXYZ(i, b.at.x, b.at.y, b.at.z);
      this.to.setXYZ(i, b.to.x, b.to.y, b.to.z);
      this.color.setXYZW(i, b.color.r, b.color.g, b.color.b, b.level * this.haze);
      this.width.setXY(i, b.from, b.from + b.spread);
      lit ||= b.level > 0.001;
      const dir = this.u.uBeamDir.value[i].subVectors(b.to, b.at);
      const length = dir.length();
      dir.divideScalar(length || 1);
      this.u.uBeamAt.value[i].copy(b.at);
      this.u.uBeamColor.value[i].copy(b.color).multiplyScalar(b.level * 2.2);
      this.u.uBeamShape.value[i].set(b.from, b.from + b.spread, length);
    });
    this.at.needsUpdate = this.to.needsUpdate = this.color.needsUpdate = this.width.needsUpdate = true;
    this.shafts.visible = lit;
    this.motes.visible = lit || this.ambient.r + this.ambient.g + this.ambient.b > 0.001;
  }

  off(): void {
    for (const b of this.beams) b.level = 0;
    this.ambient.setRGB(0, 0, 0);
    this.jolt.set(0, 0, 0);
    this.drift.copy(STILL_AIR);
    this.show(false);
  }

  dispose(): void {
    for (const o of [this.shafts, this.motes]) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  }
}
