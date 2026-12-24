import * as THREE from 'three';
import { mulberry32 } from '../core/rng';
import { unbounded } from './unbounded';

const VERTEX = /* glsl */ `
  attribute vec3 iFrom;
  attribute vec3 iSpeed;
  attribute vec4 iLife;
  uniform float uTime;
  uniform vec3 uGravity;
  uniform float uDrag;
  uniform float uFloor;
  uniform float uShutter;
  uniform float uPixel;
  varying vec2 vP;
  varying float vHeat;
  varying float vGain;
  varying float vHue;
  // Where a spark is t seconds after it flew: thrown, slowed by the air, falling, and skipping off the deck.
  vec3 place(float t) {
    float k = max(uDrag, 0.001);
    float e = exp(-k * t);
    vec3 fall = uGravity / k;
    vec3 p = iFrom + (iSpeed - fall) * (1.0 - e) / k + fall * t;
    float under = uFloor - p.y;
    if (under > 0.0) p.y = uFloor + 0.012 + 0.09 * abs(sin(under * 2.6)) * exp(-under * 1.6);
    return p;
  }
  void main() {
    float t = uTime - iLife.x;
    float k = t / iLife.y;
    if (k < 0.0 || k > 1.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vec4 a = viewMatrix * vec4(place(t), 1.0);
    vec4 b = viewMatrix * vec4(place(max(t - uShutter, 0.0)), 1.0);
    // An end that is behind the lens is taken as just before it.
    vec2 along = a.xy / max(-a.z, 0.01) - b.xy / max(-b.z, 0.01);
    float len = length(along);
    along = len > 1e-5 ? along / len : vec2(0.0, 1.0);
    vec4 mv = mix(b, a, position.y + 0.5);
    // Never thinner than a pixel: a thinner one is drawn a pixel wide and dimmer, so it does not crawl.
    float width = iLife.z * (1.0 - 0.6 * k);
    float least = uPixel * max(-mv.z, 0.01);
    vGain = min(width / max(least, 1e-6), 1.0);
    // Nor so near that it is a bar across the lens.
    width = clamp(width, least, least * 3.2);
    mv.xy += vec2(-along.y, along.x) * position.x * width * 2.0 + along * (position.y) * width * 1.5;
    vP = position.xy * 2.0;
    vHeat = 1.0 - k;
    vHue = iLife.w;
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uGain;
  varying vec2 vP;
  varying float vHeat;
  varying float vGain;
  varying float vHue;
  void main() {
    // A bright head and a tail that thins to nothing behind it.
    float along = clamp(vP.y * 0.5 + 0.5, 0.0, 1.0);
    float across = vP.x / (0.25 + 0.75 * along);
    float body = exp(-across * across * 3.5) * (1.0 - smoothstep(0.86, 1.0, along)) * along * (0.35 + 0.65 * along);
    float h = clamp(vHeat, 0.0, 1.0);
    // White-hot as it leaves, through yellow and orange to a dull red; or the blue-white of an arc.
    vec3 iron = mix(vec3(0.9, 0.12, 0.02), vec3(1.0, 0.5, 0.12), smoothstep(0.1, 0.5, h));
    iron = mix(iron, vec3(1.0, 0.86, 0.62), smoothstep(0.55, 1.0, h));
    vec3 ice = mix(vec3(0.12, 0.26, 0.5), vec3(0.75, 0.9, 1.0), h);
    vec3 col = mix(iron, ice, vHue);
    gl_FragColor = vec4(col * body * h * h * vGain * uGain, 1.0);
  }
`;

export interface Burst {
  at: THREE.Vector3;
  /** The way they are thrown, and how wide about it (0 a jet, 1 every way). */
  toward: THREE.Vector3;
  spread: number;
  count: number;
  /** Metres a second, slowest and fastest; most are slow. */
  speed: readonly [number, number];
  life: readonly [number, number];
  /** Half their width, in metres. */
  size?: number;
  /** How far apart they start. */
  scatter?: number;
  /** Seconds over which they leave. */
  over?: number;
  /** 0 hot metal, 1 the blue-white of an arc or of ice. */
  hue?: number;
}

/**
 * Sparks: each is given its start once and flown by the card from there (thrown, slowed, falling,
 * skipping off the deck), drawn as a streak as long as the distance it covers while a shutter is open.
 * One draw; nothing is worked out for them on the processor after they leave.
 */
export class Sparks {
  readonly mesh: THREE.Mesh;
  private readonly from: THREE.InstancedBufferAttribute;
  private readonly speed: THREE.InstancedBufferAttribute;
  private readonly life: THREE.InstancedBufferAttribute;
  readonly count: number;
  private next = 0;
  private time = 0;
  private until = -1;
  private readonly rand = mulberry32(0x5ba4c);
  private readonly uniforms;

  constructor(count: number, world: { gravity?: number; drag?: number; floor?: number; shutter?: number; gain?: number } = {}) {
    this.count = count;
    const plane = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = plane.index;
    geo.setAttribute('position', plane.getAttribute('position'));
    geo.instanceCount = count;
    const attr = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.from = attr(3);
    this.speed = attr(3);
    this.life = attr(4);
    for (let i = 0; i < count; i++) this.life.setXYZW(i, -1e3, 1, 0, 0);
    geo.setAttribute('iFrom', this.from);
    geo.setAttribute('iSpeed', this.speed);
    geo.setAttribute('iLife', this.life);
    this.uniforms = {
      uTime: { value: 0 },
      uGravity: { value: new THREE.Vector3(0, -(world.gravity ?? 0), 0) },
      uDrag: { value: world.drag ?? 0 },
      uFloor: { value: world.floor ?? -1e6 },
      uShutter: { value: world.shutter ?? 1 / 45 },
      uPixel: { value: 0.0012 },
      uGain: { value: world.gain ?? 6 },
    };
    this.mesh = unbounded(
      new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })),
    );
    this.mesh.name = 'cinema-sparks';
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
    this.mesh.onBeforeRender = (renderer, _scene, camera) => {
      const p = camera as THREE.PerspectiveCamera;
      // Half a pixel, per metre of distance.
      this.uniforms.uPixel.value = Math.tan(THREE.MathUtils.degToRad(p.fov / 2)) / Math.max(renderer.getDrawingBufferSize(_size).y, 1);
    };
  }

  /** How brightly all of them burn. */
  set gain(k: number) {
    this.uniforms.uGain.value = k;
  }

  burst(b: Burst): void {
    const { rand } = this;
    const [s0, s1] = b.speed;
    const [l0, l1] = b.life;
    for (let n = 0; n < Math.min(b.count, this.count); n++) {
      const i = this.next;
      this.next = (this.next + 1) % this.count;
      // A direction anywhere on the sphere, drawn toward `toward` by how narrow the throw is.
      const z = rand() * 2 - 1;
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      _dir.set(Math.cos(a) * r, z, Math.sin(a) * r).multiplyScalar(b.spread).addScaledVector(b.toward, 1 + 0.2 * rand()).normalize();
      const speed = s0 + (s1 - s0) * Math.pow(rand(), 1.7);
      const scatter = b.scatter ?? 0.03;
      this.from.setXYZ(i, b.at.x + (rand() - 0.5) * scatter, b.at.y + (rand() - 0.5) * scatter, b.at.z + (rand() - 0.5) * scatter);
      this.speed.setXYZ(i, _dir.x * speed, _dir.y * speed, _dir.z * speed);
      const life = l0 + (l1 - l0) * rand();
      const born = this.time + rand() * (b.over ?? 0.05);
      this.life.setXYZW(i, born, life, (b.size ?? 0.006) * (0.6 + 0.8 * rand()), b.hue ?? 0);
      this.until = Math.max(this.until, born + life);
    }
    this.from.needsUpdate = this.speed.needsUpdate = this.life.needsUpdate = true;
  }

  update(dt: number): void {
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    this.mesh.visible = this.time < this.until;
  }

  off(): void {
    this.until = -1;
    this.mesh.visible = false;
    for (let i = 0; i < this.count; i++) this.life.setX(i, -1e3);
    this.life.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

const _dir = new THREE.Vector3();
const _size = new THREE.Vector2();
