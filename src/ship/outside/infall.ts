import * as THREE from 'three';
import { mulberry32 } from '../../core/rng';
import { unbounded } from '../../cinema/unbounded';
import { range, smooth } from '../../cinema/timing';
import { PLACED_VERTEX, rockMaterial, rockTextures } from '../../galaxy/title/asteroids';
import type { RockLight, RockShape } from '../../galaxy/title/asteroids';
import { SKY_LAYER } from './bentSky';
import { breakRock, breakingVertex } from './breaking';
import { RockBatch, unitRock } from './rocks';

/**
 * Everything on its way into the hole that comes for the Wren in the opening (OutsideScene.ts, `cruise`): the gas of the
 * nebula wound into a wheel, dust streaming in along it, rocks, and asteroids that go by the eye, whole, and are taken apart.
 *
 * Nothing here is simulated. What falls to a hole from rest a long way off is, for as long as it falls, at r^1.5 = q - K,
 * where q is where it began and K grows evenly with time: slow far out, and faster and faster near. So where each thing is
 * comes straight from the clock, a slow frame puts nothing out of its place, and what is taken in comes in again at the
 * edge, unseen. From far out it comes all but straight; inside NEAR it is wound round, more and more, the way the disk turns
 * (`wound`), and settles into the disk's plane.
 *
 * Lengths are in the hole's own radius unless they say otherwise. The hole itself, and what it does to the light of what is
 * round it, is the title's lens. The gas, the dust and the rocks on the wheel are for that (bentSky.ts, SKY_LAYER); whatever comes
 * by the eye is nearer than the hole all the way in, and is seen as it is.
 */
const REACH = 28;
const NEAR = 11;
const WIND = 1.25;
const FULL = REACH ** 1.5;
/** Taken in: a little inside the disk's inner edge. */
const GONE = 3.2;
/** How fast K grows, a second. */
const RATE = 24;
/** How far round something has gone by the time it is `r` out. What has come straight by the eye goes round only when it is nearly there. */
const wound = (r: number, near: number = NEAR): number => WIND * Math.log(1 + (near / Math.max(r, 0.5)) ** 2);
const NEARLY = 5.5;
/** Seconds between a rock's going by the eye and its going by again, if the shot is held: it has been taken in long before. */
const AGAIN = 16;

const WOUND = /* glsl */ `
  float wound(float r) {
    float k = ${NEAR.toFixed(1)} / max(r, 0.5);
    return ${WIND.toFixed(2)} * log(1.0 + k * k);
  }
`;
const FLOW = /* glsl */ `
  ${WOUND}
  uniform vec3 uAt;
  uniform vec3 uX;
  uniform vec3 uZ;
  uniform vec3 uN;
  uniform float uRs;
  const float REACH = ${REACH.toFixed(1)};
  vec3 along(float q, float start, float height, out float r) {
    r = pow(max(q, 0.0), 2.0 / 3.0);
    float a = start - wound(r);
    return uAt + uRs * r * (uX * cos(a) + uZ * sin(a) + uN * height * pow(r / REACH, 0.8));
  }
`;

/** A speck of dust, drawn out along its way: a ribbon a pixel or two wide with soft sides, which the lens can enlarge and it is still a line. */
const DUST_VERTEX = /* glsl */ `
  attribute vec4 aSeed;
  uniform vec2 uView;
  uniform float uFed;
  uniform float uTrail;
  uniform float uGain;
  varying vec3 vColor;
  varying vec2 vOn;
  ${FLOW}
  void main() {
    const float FULL = ${FULL.toFixed(3)};
    float q = mod(aSeed.x - uFed, FULL);
    float r;
    float past;
    vec4 a = projectionMatrix * viewMatrix * vec4(along(q, aSeed.y, aSeed.z, r), 1.0);
    vec4 b = projectionMatrix * viewMatrix * vec4(along(q + uTrail * (0.5 + aSeed.w), aSeed.y, aSeed.z, past), 1.0);
    // In at the edge out of nothing, and out of sight in the disk.
    float k = smoothstep(FULL, FULL * 0.72, q) * smoothstep(6.0, 22.0, q) * (0.25 + 0.75 * aSeed.w * aSeed.w);
    vec3 cool = vec3(0.42, 0.6, 0.95);
    vec3 warm = vec3(1.0, 0.86, 0.68);
    vColor = mix(warm, cool, smoothstep(7.0, 15.0, r)) * k * uGain * smoothstep(0.6, 3.0, min(a.w, b.w));
    vOn = position.xy;
    if (min(a.w, b.w) < 0.6) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vec2 way = (a.xy / a.w - b.xy / b.w) * uView;
    float l = length(way);
    vec2 side = l > 1e-3 ? vec2(-way.y, way.x) / l : vec2(0.0, 1.0);
    vec4 p = mix(a, b, position.x);
    p.xy += side * position.y * clamp(26.0 / p.w, 1.5, 3.2) / uView * p.w;
    gl_Position = p;
  }
`;
const DUST_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  varying vec2 vOn;
  void main() {
    float along = 1.0 - clamp(vOn.x, 0.0, 1.0);
    gl_FragColor = vec4(vColor * exp(-vOn.y * vOn.y * 3.2) * along * along * 1.7, 1.0);
  }
`;

const GAS_VERTEX = /* glsl */ `
  varying vec2 vP;
  ${FLOW}
  void main() {
    vP = position.xy * REACH;
    gl_Position = projectionMatrix * viewMatrix * vec4(uAt + uRs * (uX * vP.x + uZ * vP.y), 1.0);
  }
`;
const GAS_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uFed;
  uniform float uGain;
  uniform vec3 uGas;
  uniform vec3 uHot;
  varying vec2 vP;
  const float REACH = ${REACH.toFixed(1)};
  ${WOUND}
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
  void main() {
    float r = length(vP);
    if (r > REACH || r < 4.0) discard;
    // The spiral it is on, and how far along it: the noise lies long that way and fine across it, and goes in with the rest.
    float a = atan(vP.y, vP.x) + wound(r);
    float q = pow(r, 1.5) + uFed;
    // Not on rails: it wavers a little across its way.
    a += (n3(vec3(vP * 0.16, uFed * 0.012)) - 0.5) * 0.5;
    vec2 on = vec2(cos(a), sin(a));
    float body = n3(vec3(on * 2.2 + 9.0, q * 0.024));
    float wisps = n3(vec3(on * 7.0 + 21.0, q * 0.036));
    float threads = n3(vec3(on * 21.0 + 40.0, q * 0.055));
    float d = smoothstep(0.3, 0.8, body) * (0.25 + 0.75 * smoothstep(0.3, 0.85, wisps)) * (0.45 + 0.8 * threads);
    float k = d * smoothstep(REACH, REACH * 0.4, r) * smoothstep(4.0, 9.5, r);
    vec3 col = mix(uGas, uHot, smoothstep(13.0, 5.5, r) * 0.6 + 0.2 * threads * d);
    gl_FragColor = vec4(col * k * uGain, 1.0);
  }
`;

/** A rock's near side falls faster than its far side: it is drawn out toward the hole, and thinner across. On the card, and here (`drawn`). */
const DRAWN = /* glsl */ `
  uniform vec3 uAt;
  uniform float uRs;
  vec3 drawn(vec3 v, vec3 c) {
    vec3 to = uAt - c;
    float d = length(to);
    to /= d;
    float near = min(uRs * 7.0 / d, 1.3);
    float k = 1.0 + 0.7 * near * near * near;
    float far = dot(v, to);
    return (v - to * far) / sqrt(k) + to * far * k;
  }
`;
const DRAWN_VERTEX = PLACED_VERTEX.replace('void main() {', `${DRAWN}
  void main() {`).replace('spin(position * aPlace.w, aSpin.xyz, aSpin.w)', 'drawn(spin(position * aPlace.w, aSpin.xyz, aSpin.w), aPlace.xyz)');

/** The hole as a shot has it: its place, and the axis and the plane of its disk. */
export interface Hole {
  at: THREE.Vector3;
  axis: THREE.Vector3;
  diskX: THREE.Vector3;
  diskZ: THREE.Vector3;
}

/** A rock on the wheel, going round and in; its size is in the hole's radius. */
interface Wheeling {
  q: number;
  start: number;
  height: number;
  size: number;
  spin: number;
  seed: number;
  shape: number;
}

/** A rock that comes from behind the eye and goes by it on its way to the hole: how far off to the right and up, when, how big, how fast (the scene's units). */
export interface Passing {
  right: number;
  up: number;
  at: number;
  size: number;
  speed: number;
  spin: number;
  seed: number;
}

/** An asteroid: a rock that goes by, `size` its radius; how many pieces it is in, and when it begins to come apart (the shot's clock). */
export interface Asteroid extends Passing {
  pieces: number;
  breaks: number;
}
interface Coming {
  of: Asteroid;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  middles: THREE.Vector3[];
  skin: number;
  axis: THREE.Vector3;
  at: THREE.Vector3[];
  turn: THREE.Vector4[];
  /** For each piece: how much later than the first of them it goes, and what it turns about. */
  late: number[];
  about: THREE.Vector3[];
  /** What comes out of the cracks. */
  crumbs: { of: number; late: number; out: THREE.Vector3; size: number; spin: number; seed: number; shape: number }[];
}

const SHAPES: readonly (readonly [RockShape, number, THREE.Vector3])[] = [
  ['chunky', 0x51, new THREE.Vector3(1.15, 0.86, 1)],
  ['angular', 0x7c, new THREE.Vector3(1.2, 0.8, 0.95)],
  ['elongated', 0x2d, new THREE.Vector3(1.4, 0.75, 0.8)],
];

/** `v`, about `c`, as DRAWN has it. */
function drawn(v: THREE.Vector3, c: THREE.Vector3, hole: THREE.Vector3, rs: number): THREE.Vector3 {
  _pull.copy(hole).sub(c);
  const d = _pull.length();
  _pull.divideScalar(d);
  const k = 1 + 0.7 * Math.min((rs * 7) / d, 1.3) ** 3;
  const far = v.dot(_pull);
  return v.addScaledVector(_pull, -far).divideScalar(Math.sqrt(k)).addScaledVector(_pull, far * k);
}

/** A turn as the card takes it: about what, and how far. */
function asTurn(q: THREE.Quaternion, out: THREE.Vector4): THREE.Vector4 {
  const s = Math.sqrt(Math.max(0, 1 - q.w * q.w));
  const side = q.w < 0 ? -1 : 1;
  return s < 1e-4 ? out.set(0, 1, 0, 0) : out.set((side * q.x) / s, (side * q.y) / s, (side * q.z) / s, 2 * Math.acos(Math.min(1, Math.abs(q.w))));
}

/** The light of the disk on what is near it, and as much of that as edges a rock with the disk behind it. */
const SHINE = new THREE.Color(2.0, 1.86, 1.66);
const EDGE = 0.8;

/** What is left to be seen of something `r` from the hole (the scene's units): none, once it is taken in. */
const taken = (r: number, rs: number): number => smooth(range(r, GONE * rs, GONE * 1.6 * rs));

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _to = new THREE.Vector3();
const _o = new THREE.Vector3();
const _ahead = new THREE.Vector3();
const _at = new THREE.Vector3();
const _pull = new THREE.Vector3();
const _whole = new THREE.Quaternion();
const _own = new THREE.Quaternion();

export interface InfallFrame {
  hole: Hole;
  /** The way to it from the eye. */
  way: THREE.Vector3;
  /** The hole's own radius, in the scene's units. */
  rs: number;
  /** The shot's clock, and how long things have been falling. */
  t: number;
  falling: number;
  /** How much of the dust and the gas there is to be seen, and how much of the hole's light there is on the rocks. */
  dust: number;
  gas: number;
  light: number;
}

export class Infall {
  readonly group = new THREE.Group();
  /** Toward the light the rocks have on them, and toward the hole, which edges them. */
  private readonly lightDir = new THREE.Vector3(0, 1, 0);
  private readonly edgeDir = new THREE.Vector3(1, 0, 0);
  private readonly shine = SHINE.clone();
  private readonly edge = SHINE.clone();
  /** What the rocks are lit by: the hole's own light, before them, and the blue of the night from behind the eye. */
  private readonly light: RockLight = {
    sunDir: this.lightDir,
    rimDir: this.edgeDir,
    bounceDir: new THREE.Vector3(0, -1, 0),
    sunColor: this.shine,
    bounceColor: new THREE.Color(0x2c62a0).multiplyScalar(1.1),
    fillColor: new THREE.Color(0.5, 0.67, 0.96),
  };
  private readonly shared = {
    uAt: { value: new THREE.Vector3() },
    uX: { value: new THREE.Vector3(1, 0, 0) },
    uZ: { value: new THREE.Vector3(0, 0, 1) },
    uN: { value: new THREE.Vector3(0, 1, 0) },
    uRs: { value: 1 },
    uFed: { value: 0 },
  };
  private readonly dustGain = { value: 0 };
  private readonly gasGain = { value: 0 };
  private readonly dust: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly gas: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly stone: THREE.ShaderMaterial;
  private readonly models: THREE.BufferGeometry[] = [];
  /** The rocks on the wheel, and those that come by the eye: a batch for each model. And all of them. */
  private readonly far: RockBatch[] = [];
  private readonly near: RockBatch[] = [];
  private readonly batches: RockBatch[] = [];
  private readonly wheeling: Wheeling[] = [];
  private readonly passing: (Passing & { shape: number })[] = [];
  private readonly asteroids: Coming[] = [];
  private readonly eye = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  constructor(o: { low: boolean; asteroids: readonly Asteroid[] }) {
    const { low } = o;
    const rand = mulberry32(0x51f7);
    this.group.name = 'infall';
    /** Whichever of the models is next: a rock keeps the one it is given. */
    let rocks = 0;
    const shape = () => rocks++ % SHAPES.length;

    const specks = low ? 420 : 900;
    const seeds = new Float32Array(specks * 4);
    for (let i = 0; i < specks; i++) seeds.set([rand() * FULL, rand() * Math.PI * 2, (rand() - 0.5) * 0.8, rand()], i * 4);
    const ribbon = new THREE.InstancedBufferGeometry();
    ribbon.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 0, 1, 0, 1, 1, 0, 1, -1, 0]), 3));
    ribbon.setIndex([0, 1, 2, 0, 2, 3]);
    ribbon.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    ribbon.instanceCount = specks;
    const view = new THREE.Vector2(1, 1);
    this.dust = unbounded(
      new THREE.Mesh(
        ribbon,
        new THREE.ShaderMaterial({ vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT, uniforms: { ...this.shared, uView: { value: view }, uTrail: { value: 3.4 }, uGain: this.dustGain }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
      ),
    );
    // Half the picture, in its own pixels: so that a ribbon is as wide on any screen.
    this.dust.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(view).multiplyScalar(0.5 / renderer.getPixelRatio());
    };
    this.dust.name = 'infall-dust';
    this.dust.renderOrder = 4;

    this.gas = unbounded(
      new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          vertexShader: GAS_VERTEX,
          fragmentShader: GAS_FRAGMENT,
          uniforms: { ...this.shared, uGain: this.gasGain, uGas: { value: new THREE.Color(0x2c62a0) }, uHot: { value: new THREE.Color(0xc9dcff) } },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      ),
    );
    this.gas.name = 'infall-gas';
    this.gas.renderOrder = 3;
    for (const o of [this.gas, this.dust]) o.layers.set(SKY_LAYER);
    this.group.add(this.gas, this.dust);

    this.stone = this.lit(rockMaterial(DRAWN_VERTEX, this.light, { uAt: this.shared.uAt, uRs: this.shared.uRs }, { value: 1 }));
    const many = low ? 40 : 72;
    for (let i = 0; i < many; i++) this.wheeling.push({ q: rand() * FULL, start: rand() * Math.PI * 2, height: (rand() - 0.5) * 0.7, size: 0.05 + 0.24 * rand() ** 2.6, spin: (rand() - 0.5) * 3, seed: rand(), shape: shape() });
    // What goes by the eye: never through it, nor through her, off to its left.
    const by = low ? 12 : 20;
    for (let i = 0; i < by; i++) {
      let right = 0;
      let up = 0;
      do {
        right = -6.5 + 9 * rand();
        up = -3.6 + 7 * rand();
      } while (Math.hypot(right, up) < 1.1 || (right < -3.6 && up > -3 && up < 0.8));
      this.passing.push({ right, up, at: 9.5 + (i + rand() * 0.8) * (13 / by), size: 0.05 + 0.3 * rand() ** 2.2, speed: 8 + 7 * rand(), spin: (rand() - 0.5) * 2.4, seed: rand(), shape: shape() });
    }
    // One program for all of them: it has room for as many pieces as the most of them has.
    const most = Math.max(...o.asteroids.map((a) => a.pieces));
    const filled = <T>(list: T[], more: () => T): T[] => Array.from({ length: most }, (_, i) => list[i] ?? more());
    for (const of of o.asteroids) {
      const { geometry, middles, skin } = breakRock(low ? 6 : 10, 0x3c1 + Math.round(of.seed * 100), of.pieces, new THREE.Vector3(1.25, 0.86, 1));
      const n = middles.length;
      const at = middles.map(() => new THREE.Vector3());
      const turn = middles.map(() => new THREE.Vector4(0, 1, 0, 0));
      const stone = this.lit(
        rockMaterial(breakingVertex(most, DRAWN), this.light, { uAt: this.shared.uAt, uRs: this.shared.uRs, uPieceAt: { value: filled(at, () => new THREE.Vector3()) }, uPieceTurn: { value: filled(turn, () => new THREE.Vector4(0, 1, 0, 0)) }, uMiddle: { value: filled(middles, () => new THREE.Vector3()) }, uSize: { value: of.size }, uWholeAt: { value: new THREE.Vector3() }, uWholeTurn: { value: new THREE.Vector4(0, 1, 0, 0) }, uOpen: { value: 0 } }, { value: 1 }, 1.1),
      );
      const mesh = unbounded(new THREE.Mesh(geometry, stone));
      mesh.name = 'infall-asteroid';
      this.group.add(mesh);
      this.asteroids.push({
        of,
        mesh,
        middles,
        skin,
        axis: new THREE.Vector3(rand() - 0.5, 1, rand() - 0.5).normalize(),
        at,
        turn,
        late: middles.map(() => rand()),
        about: middles.map(() => new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()),
        crumbs: Array.from({ length: low ? 16 : 34 }, () => ({ of: Math.floor(rand() * n), late: rand(), out: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5), size: of.size * (0.03 + 0.1 * rand() ** 2), spin: (rand() - 0.5) * 6, seed: rand(), shape: shape() })),
      });
    }
    SHAPES.forEach(([kind, seed, stretch], i) => {
      const model = unitRock(low || i ? 3 : 4, seed, kind, stretch);
      this.models.push(model);
      this.far.push(new RockBatch(model, this.stone, Math.ceil(many / SHAPES.length)));
      this.near.push(new RockBatch(model, this.stone, Math.ceil((rocks - many) / SHAPES.length)));
      this.far[i].mesh.layers.set(SKY_LAYER);
      this.far[i].mesh.name = `infall-wheel-${i}`;
      this.near[i].mesh.name = `infall-rocks-${i}`;
      this.batches.push(this.far[i], this.near[i]);
      this.group.add(this.far[i].mesh, this.near[i].mesh);
    });
  }

  /** Stone lit as it is here: the blue of the night is near the eye; by the hole there is its light, and what is turned from that is black. */
  private lit(m: THREE.ShaderMaterial): THREE.ShaderMaterial {
    m.uniforms.uRimColor.value = this.edge;
    m.fragmentShader = m.fragmentShader.replace('vec3 fill = uFill', 'vec3 fill = uFill * mix(1.0, 0.16, smoothstep(9.0, 46.0, distance(cameraPosition, vPosW)))');
    return m;
  }

  /** The rocks' stone: their pictures are the title's, and there already as a rule. */
  ready(): Promise<void> {
    return rockTextures().ready;
  }

  /** Where the eye will be when it has turned, and which way right and up are for it: what goes by it is laid out from there. */
  stage(eye: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3): void {
    this.eye.copy(eye);
    this.right.copy(right);
    this.up.copy(up);
  }

  private put(batch: RockBatch, at: THREE.Vector3, size: number, turn: number, seed: number): void {
    if (size > 0) batch.add(at.x, at.y, at.z, size, turn, seed);
  }

  /**
   * Where something is (`_v`) `since` seconds after it goes by the eye as `p` does: straight for the hole, faster and faster, and round with the
   * rest of it once it is near. Returns how far from the hole that is; or 0 if it has been taken in, and then `_v` is where that was.
   */
  private fallen(p: Passing, since: number, hole: Hole, rs: number): number {
    _w.copy(this.eye).addScaledVector(this.right, p.right).addScaledVector(this.up, p.up);
    _to.copy(hole.at).sub(_w);
    const d = _to.length();
    const left = d ** 1.5 - 1.5 * p.speed * Math.sqrt(d) * since;
    const last = (GONE * rs) ** 1.5;
    const r = Math.max(left, last) ** (2 / 3);
    _v.copy(_to).multiplyScalar(-r / d).applyAxisAngle(hole.axis, wound(r / rs, NEARLY) - wound(d / rs, NEARLY)).add(hole.at);
    return left > last ? r : 0;
  }

  /**
   * An asteroid on its way: all of a piece, turning; and then the side toward the hole goes first, and the rest after it, each piece turning for itself,
   * and small stuff out of the cracks between them.
   */
  private breakUp(a: Coming, t: number, hole: Hole, rs: number): void {
    const { of, middles } = a;
    const since = t - of.at;
    a.mesh.visible = since > -4;
    if (!a.mesh.visible) return;
    const loose = Math.max(0, t - of.breaks);
    const apart = loose ** 1.6;
    _whole.setFromAxisAngle(a.axis, of.seed * 6 + of.spin * t);
    _ahead.copy(hole.at).sub(this.eye).normalize();
    const u = a.mesh.material.uniforms;
    u.uOpen.value = smooth(loose / 0.7);
    a.mesh.geometry.setDrawRange(0, loose > 0 ? Infinity : a.skin);
    asTurn(_whole, u.uWholeTurn.value as THREE.Vector4);
    // Where it is, or would be if it had held.
    this.fallen(of, since, hole, rs);
    (u.uWholeAt.value as THREE.Vector3).copy(_at.copy(_v));
    let any = false;
    for (let i = 0; i < middles.length; i++) {
      _o.copy(middles[i]).multiplyScalar(of.size).applyQuaternion(_whole);
      const behind = 0.5 - (0.5 * _o.dot(_ahead)) / of.size;
      drawn(_o, _at, hole.at, rs);
      const r = this.fallen(of, since + apart * (0.95 - 0.7 * behind - 0.35 * a.late[i]), hole, rs);
      const left = r > 0 ? taken(r, rs) : 0;
      any ||= left > 0;
      // Taken in: out of the picture altogether.
      if (left === 0) a.at[i].set(0, 0, 1e6);
      else a.at[i].copy(_v).addScaledVector(_o, 1 + 0.12 * Math.min(loose, 1) + 0.32 * apart);
      asTurn(_own.setFromAxisAngle(a.about[i], apart * (0.5 + a.late[i])).multiply(_whole), a.turn[i]);
    }
    a.mesh.visible = any;
    if (loose === 0) return;
    for (const c of a.crumbs) {
      _o.copy(middles[c.of]).multiplyScalar(of.size * 1.05).applyQuaternion(_whole);
      const behind = 0.5 - (0.5 * _o.dot(_ahead)) / of.size;
      drawn(_o, _at, hole.at, rs);
      const r = this.fallen(of, since + apart * (1.15 - 0.6 * behind - 0.75 * c.late), hole, rs);
      if (r === 0) continue;
      _v.addScaledVector(_o, 1 + 0.4 * apart).addScaledVector(c.out, of.size * 1.5 * Math.min(apart, 1.6));
      this.put(this.near[c.shape], _v, c.size * smooth(loose / 0.5) * taken(r, rs), c.spin * loose + c.seed * 6, c.seed);
    }
  }

  update(o: InfallFrame): void {
    const { hole, rs, t, falling } = o;
    const u = this.shared;
    u.uAt.value.copy(hole.at);
    u.uX.value.copy(hole.diskX);
    u.uZ.value.copy(hole.diskZ);
    u.uN.value.copy(hole.axis);
    u.uRs.value = rs;
    // From behind them, and from the side of the disk that is coming this way, which is the bright one: above the hole, and left of it.
    _v.copy(this.up).multiplyScalar(0.6).addScaledVector(this.right, -0.5);
    this.edgeDir.copy(o.way).add(_v).normalize();
    this.lightDir.copy(o.way).multiplyScalar(0.85).add(_v).normalize();
    this.shine.copy(SHINE).multiplyScalar(o.light);
    this.edge.copy(this.shine).multiplyScalar(EDGE);
    const fed = falling * RATE;
    u.uFed.value = fed % (FULL * 64);
    this.dustGain.value = o.dust;
    this.gasGain.value = o.gas;
    this.dust.visible = o.dust > 0.001;
    this.gas.visible = o.gas > 0.001;

    for (const b of this.batches) b.begin();
    if (o.dust > 0.001) {
      for (const w of this.wheeling) {
        const q = (((w.q - fed * 0.8) % FULL) + FULL) % FULL;
        const r = q ** (2 / 3);
        const a = w.start - wound(r);
        const grown = smooth(range(q, FULL, FULL * 0.86)) * smooth(range(r, GONE, GONE * 1.5));
        _v.copy(hole.at).addScaledVector(hole.diskX, Math.cos(a) * r * rs).addScaledVector(hole.diskZ, Math.sin(a) * r * rs).addScaledVector(hole.axis, w.height * r * (r / REACH) ** 0.8 * rs);
        this.put(this.far[w.shape], _v, w.size * rs * grown, t * w.spin + w.seed * 6, w.seed);
      }
    }
    for (const p of this.passing) {
      let since = t - p.at;
      if (since < -4) continue;
      // Taken in long since: it comes by again, for as long as there is anybody looking.
      if (since > AGAIN - 4) since = ((since + 4) % AGAIN) - 4;
      const r = this.fallen(p, since, hole, rs);
      if (r > 0) this.put(this.near[p.shape], _v, p.size * taken(r, rs), t * p.spin + p.seed * 6, p.seed);
    }
    for (const a of this.asteroids) this.breakUp(a, t, hole, rs);
    for (const b of this.batches) b.end();
  }

  dispose(): void {
    this.group.removeFromParent();
    this.dust.geometry.dispose();
    this.dust.material.dispose();
    this.gas.geometry.dispose();
    this.gas.material.dispose();
    this.stone.dispose();
    for (const { mesh } of this.asteroids) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const b of this.batches) b.dispose();
    for (const m of this.models) m.dispose();
  }
}
