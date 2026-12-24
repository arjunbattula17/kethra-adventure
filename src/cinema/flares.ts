import * as THREE from 'three';
import { unbounded } from './unbounded';

const VERTEX = /* glsl */ `
  attribute vec3 iAt;
  attribute vec4 iLight;
  attribute vec3 iShape;
  varying vec2 vP;
  varying vec3 vColor;
  varying float vStreak;
  void main() {
    vP = position.xy * 2.0;
    vColor = iLight.rgb * iLight.a;
    vStreak = iShape.y / max(iShape.x, 1e-4);
    vec4 mv = modelViewMatrix * vec4(iAt, 1.0);
    // Drawn a little toward the eye, clear of the surface its lamp is on.
    mv.xyz *= 1.0 - iShape.z / max(length(mv.xyz), 1e-3);
    // As wide as the longer of its halo and its streak, as tall as its halo.
    mv.xy += vP * vec2(max(iShape.x, iShape.y), iShape.x);
    gl_Position = iLight.a > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vP;
  varying vec3 vColor;
  varying float vStreak;
  void main() {
    float wide = max(vStreak, 1.0);
    vec2 h = vec2(vP.x * wide, vP.y);
    float r2 = dot(h, h);
    float r = sqrt(r2);
    float halo = exp(-r2 * 26.0) * 1.6 + exp(-r * 5.5) * 0.34 + exp(-r2 * 260.0) * 3.0;
    halo *= 1.0 - smoothstep(0.7, 1.0, r);
    // The lens's own mark: a hair of light along the horizontal, as an anamorphic glass draws it.
    float x = min(abs(vP.x), 1.0);
    float line = vStreak > 1.0 ? exp(-vP.y * vP.y * 900.0) * (1.0 - x) * (1.0 - x) * 0.6 + exp(-abs(vP.y) * 16.0) * pow(1.0 - x, 5.0) * 0.12 : 0.0;
    vec3 cool = mix(vColor, vec3(dot(vColor, vec3(0.33))) * vec3(0.7, 0.88, 1.2), 0.45);
    gl_FragColor = vec4(vColor * halo + cool * line, 1.0);
  }
`;

/**
 * Lamps bright enough to mark the lens: a hot core, a halo, and a thin horizontal streak, all in one
 * draw however many there are. Each is a place in the parent's space with a colour and a strength; a
 * scene moves and dims them as it likes. Hidden by what is in front of them, like any light.
 */
export class Flares {
  readonly mesh: THREE.Mesh;
  private readonly at: THREE.InstancedBufferAttribute;
  private readonly light: THREE.InstancedBufferAttribute;
  private readonly shape: THREE.InstancedBufferAttribute;
  private readonly count: number;

  constructor(count: number) {
    this.count = count;
    const plane = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = plane.index;
    geo.setAttribute('position', plane.getAttribute('position'));
    geo.instanceCount = count;
    const attr = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.at = attr(3);
    this.light = attr(4);
    this.shape = attr(3);
    geo.setAttribute('iAt', this.at);
    geo.setAttribute('iLight', this.light);
    geo.setAttribute('iShape', this.shape);
    this.mesh = unbounded(
      new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })),
    );
    this.mesh.name = 'cinema-flares';
    this.mesh.renderOrder = 8;
    this.mesh.visible = false;
  }

  /** Lamp `i`: `size` its halo's radius and `streak` its streak's half length, in metres; `clear` how far toward the eye it is drawn. */
  set(i: number, p: THREE.Vector3, color: THREE.Color, strength: number, size: number, streak = 0, clear = 0.12): void {
    this.at.setXYZ(i, p.x, p.y, p.z);
    this.light.setXYZW(i, color.r, color.g, color.b, strength);
    this.shape.setXYZ(i, size, streak, clear);
  }

  /** Every lamp's strength times `k`: to let a finished scene's go together. */
  fade(k: number): void {
    for (let i = 0; i < this.count; i++) this.light.setW(i, this.light.getW(i) * k);
  }

  dim(i: number): void {
    this.light.setW(i, 0);
  }

  /** Sends this frame's lamps to the card; draws nothing while they are all out. */
  update(): void {
    let any = false;
    for (let i = 0; i < this.count; i++) any ||= this.light.getW(i) > 0;
    this.mesh.visible = any;
    if (!any) return;
    this.at.needsUpdate = this.light.needsUpdate = this.shape.needsUpdate = true;
  }

  off(): void {
    (this.light.array as Float32Array).fill(0);
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
