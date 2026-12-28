import * as THREE from 'three';
import { mulberry32 } from '../../core/rng';

/**
 * Everything built by hands that is out there beside the Wren (DECISIONS D-64): the ships the signal has
 * taken, the Meridian among them; Vessek Anchorage, which is made out of some of them; and the ARK relay at
 * home. All are flat-faced hulls made here, a few hundred triangles each, and share one shader: plates and
 * seams are drawn on in the hull's own space, the light is a key, a fill and the distant glow that every
 * dead ship is turned toward, and what is far off sinks into the haze round it.
 *
 * Hull axes are the Wren's own outside (title/titleShip.ts): +X nose, +Y up, +Z starboard.
 */

const VERTEX = /* glsl */ `
  attribute vec4 aSkin;
  #ifdef USE_INSTANCING
  attribute float aSeed;
  #endif
  varying vec3 vLocal;
  varying vec3 vWorld;
  varying vec4 vSkin;
  varying float vSeed;
  void main() {
    vLocal = position;
    vSkin = aSkin;
    vSeed = 0.0;
    vec4 p = vec4(position, 1.0);
    #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    vSeed = aSeed;
    #endif
    vec4 w = modelMatrix * p;
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform vec3 uKeyDir;
  uniform vec3 uKeyColor;
  uniform vec3 uFillDir;
  uniform vec3 uFillColor;
  uniform vec3 uGlowDir;
  uniform vec3 uGlowColor;
  uniform vec3 uAmbient;
  uniform vec3 uHaze;
  uniform float uHazeFar;
  uniform float uLamps;
  uniform float uPanel;
  uniform float uGain;
  varying vec3 vLocal;
  varying vec3 vWorld;
  varying vec4 vSkin;
  varying float vSeed;
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  void main() {
    vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    vec3 ln = abs(cross(dFdx(vLocal), dFdy(vLocal)));
    vec2 uv = ln.x > ln.y && ln.x > ln.z ? vLocal.zy : (ln.y > ln.z ? vLocal.xz : vLocal.xy);
    uv *= uPanel;
    vec2 w = fwidth(uv);
    // Plates in courses, each course set along from the last; and each plate its own shade.
    uv.x = uv.x * 0.62 + 0.37 * floor(uv.y);
    vec2 id = floor(uv);
    vec2 f = fract(uv);
    float h = hash(id + vSeed * 91.7);
    float fine = 1.0 - smoothstep(0.22, 0.6, max(w.x, w.y));
    vec2 e = min(f, 1.0 - f) / max(w, 1e-5);
    float seam = (1.0 - smoothstep(0.3, 1.5, min(e.x, e.y))) * fine;
    float streak = hash(vec2(floor(uv.x * 7.0), id.y + 7.0));
    float tone = mix(1.0, 0.7 + 0.5 * h + 0.16 * (streak - 0.5), fine) * (0.86 + 0.28 * vSeed);
    vec3 base = vSkin.rgb * tone * (1.0 - 0.6 * seam);
    vec3 v = cameraPosition - vWorld;
    float d = length(v);
    v /= d;
    float facing = max(dot(n, v), 0.0);
    // The light behind it comes round its edges.
    float edge = pow(1.0 - facing, 3.0) * smoothstep(-0.2, 0.9, dot(-v, uGlowDir));
    vec3 col = base * (uAmbient + uKeyColor * max(dot(n, uKeyDir), 0.0) + uFillColor * max(dot(n, uFillDir), 0.0) + uGlowColor * max(dot(n, uGlowDir), 0.0));
    col += uGlowColor * edge * 0.42;
    col += uKeyColor * pow(max(dot(n, normalize(v + uKeyDir)), 0.0), 48.0) * 0.12 * (0.3 + h);
    float lit = vSkin.a * uLamps;
    col = mix(col, vSkin.rgb * lit * (0.7 + 0.6 * h), min(1.0, vSkin.a * step(0.001, uLamps)));
    col = mix(col, uHaze, 1.0 - exp(-d * d / (uHazeFar * uHazeFar)));
    gl_FragColor = vec4(col * uGain, 1.0);
  }
`;

/** The light on a set of hulls: a scene writes to these. */
export interface HulkShade {
  uKeyDir: { value: THREE.Vector3 };
  uKeyColor: { value: THREE.Color };
  uFillDir: { value: THREE.Vector3 };
  uFillColor: { value: THREE.Color };
  uGlowDir: { value: THREE.Vector3 };
  uGlowColor: { value: THREE.Color };
  uAmbient: { value: THREE.Color };
  uHaze: { value: THREE.Color };
  /** How far off a hull has gone two thirds of the way into the haze. */
  uHazeFar: { value: number };
  /** How bright the windows are: 0 for a dead ship. */
  uLamps: { value: number };
  /** Plates to a unit of the hull's own length. */
  uPanel: { value: number };
  uGain: { value: number };
}

export function hulkShade(): HulkShade {
  return {
    uKeyDir: { value: new THREE.Vector3(0.4, 0.8, 0.45).normalize() },
    uKeyColor: { value: new THREE.Color(0.62, 0.7, 0.84) },
    uFillDir: { value: new THREE.Vector3(-0.3, -0.4, 0.86).normalize() },
    uFillColor: { value: new THREE.Color(0.06, 0.08, 0.12) },
    uGlowDir: { value: new THREE.Vector3(1, 0, 0) },
    uGlowColor: { value: new THREE.Color(0.75, 1.0, 0.98) },
    uAmbient: { value: new THREE.Color(0.012, 0.016, 0.024) },
    uHaze: { value: new THREE.Color(0.006, 0.011, 0.016) },
    uHazeFar: { value: 900 },
    uLamps: { value: 0 },
    uPanel: { value: 1.1 },
    uGain: { value: 1 },
  };
}

export function hulkMaterial(shade: HulkShade): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: shade as unknown as Record<string, THREE.IUniform>, side: THREE.DoubleSide });
}

// ---------------------------------------------------------------------------------------------
// Building one

type P = readonly [number, number, number];
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _a = new THREE.Vector3();
const _c = new THREE.Color();

/** Collects flat faces with their paint. */
export class Yard {
  private readonly pos: number[] = [];
  private readonly skin: number[] = [];
  private rgba: [number, number, number, number] = [0.3, 0.3, 0.3, 0];
  private at: THREE.Matrix4 | null = null;

  /** The paint for what follows; `glow` over 0 makes it a window or a lamp. */
  paint(hex: number, glow = 0): this {
    _c.set(hex);
    this.rgba = [_c.r, _c.g, _c.b, glow];
    return this;
  }

  /** What follows is placed by this, in the hull's axes; null for as it is. */
  place(m: THREE.Matrix4 | null): this {
    this.at = m;
    return this;
  }

  tri(a: P, b: P, c: P): this {
    for (const p of [a, b, c]) {
      _a.set(p[0], p[1], p[2]);
      if (this.at) _a.applyMatrix4(this.at);
      this.pos.push(_a.x, _a.y, _a.z);
      this.skin.push(...this.rgba);
    }
    return this;
  }

  quad(a: P, b: P, c: P, d: P): this {
    return this.tri(a, b, c).tri(a, c, d);
  }

  /** A box `l` along X, `h` high and `w` across, its ends as much smaller as `nose` (+X) and `tail` say. */
  box(l: number, h: number, w: number, x = 0, y = 0, z = 0, o: { nose?: number; tail?: number; ry?: number; rz?: number; rx?: number } = {}): this {
    const n = o.nose ?? 1;
    const s = o.tail ?? 1;
    _q.setFromEuler(_e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0));
    const at = (i: number, j: number, k: number): P => {
      const size = i > 0 ? n : s;
      _a.set((i * l) / 2, (j * h * size) / 2, (k * w * size) / 2).applyQuaternion(_q);
      return [_a.x + x, _a.y + y, _a.z + z];
    };
    const [A, B, C, D, E, F, G, H] = [at(-1, -1, -1), at(1, -1, -1), at(1, 1, -1), at(-1, 1, -1), at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1)];
    return this.quad(A, D, C, B).quad(E, F, G, H).quad(A, B, F, E).quad(D, H, G, C).quad(B, C, G, F).quad(A, E, H, D);
  }

  /** A loft along X: rows of [x, half height, half width, y, z], with `sides` faces round it, shut at both ends. */
  loft(rows: readonly (readonly [number, number, number, number?, number?])[], sides: number, turn = 0): this {
    const ring = rows.map(([x, ry, rz, y = 0, z = 0]) =>
      Array.from({ length: sides }, (_, i): P => {
        const a = ((i + turn) / sides) * Math.PI * 2;
        return [x, y + Math.sin(a) * ry, z + Math.cos(a) * rz];
      }),
    );
    for (let r = 0; r < ring.length - 1; r++) for (let i = 0; i < sides; i++) this.quad(ring[r][i], ring[r + 1][i], ring[r + 1][(i + 1) % sides], ring[r][(i + 1) % sides]);
    for (const [r, x] of [[ring[0], rows[0]], [ring[ring.length - 1], rows[rows.length - 1]]] as const) {
      const c: P = [x[0], x[3] ?? 0, x[4] ?? 0];
      for (let i = 0; i < sides; i++) this.tri(c, r[i], r[(i + 1) % sides]);
    }
    return this;
  }

  /** A drum of radius `r` (`r1` at its far end), `l` long, along an axis. */
  drum(r: number, l: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'x', sides = 10, r1 = r): this {
    const ring = (side: number, rad: number) =>
      Array.from({ length: sides }, (_, i): P => {
        const a = (i / sides) * Math.PI * 2;
        const [u, v] = [Math.cos(a) * rad, Math.sin(a) * rad];
        const s = (side * l) / 2;
        return axis === 'x' ? [x + s, y + u, z + v] : axis === 'y' ? [x + u, y + s, z + v] : [x + u, y + v, z + s];
      });
    const A = ring(-1, r);
    const B = ring(1, r1);
    const end = (s: number): P => (axis === 'x' ? [x + (s * l) / 2, y, z] : axis === 'y' ? [x, y + (s * l) / 2, z] : [x, y, z + (s * l) / 2]);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.quad(A[i], B[i], B[j], A[j]).tri(end(-1), A[i], A[j]).tri(end(1), B[i], B[j]);
    }
    return this;
  }

  ball(r: number, x: number, y: number, z: number, detail = 1): this {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const p = g.getAttribute('position');
    const at = (i: number): P => [p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z];
    for (let i = 0; i < p.count; i += 3) this.tri(at(i), at(i + 1), at(i + 2));
    g.dispose();
    return this;
  }

  /** A hoop of boxes round the X axis. */
  hoop(r: number, wide: number, thick: number, x: number, n: number): this {
    const len = 2 * r * Math.sin(Math.PI / n) * 1.04;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.box(wide, thick, len, x, Math.sin(a) * r, Math.cos(a) * r, { rx: -a - Math.PI / 2 });
    }
    return this;
  }

  /** A line of windows along X: `n` of them from x0 to x1, some of them missing. */
  windows(x0: number, x1: number, y: number, z: number, n: number, size: number, rand: () => number, colour = 0xffd49a): this {
    const kept = this.rgba;
    this.paint(colour, 1);
    for (let i = 0; i < n; i++) if (rand() > 0.28) this.box(size * 1.5, size, 0.05, x0 + ((x1 - x0) * (i + 0.5)) / n, y, z);
    this.rgba = kept;
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('aSkin', new THREE.BufferAttribute(new Float32Array(this.skin), 4));
    g.computeBoundingSphere();
    return g;
  }
}

const GREY = 0x737c86;
const PALE = 0xa3abb2;
const DARK = 0x2c3238;
const IRON = 0x474d53;
const CARGO = [0x8a4a34, 0x96742f, 0x5f676d, 0x3e6266, 0x6d5a48] as const;

/** A freighter of the Meridian's class: a spine with boxes hung on it, a house aft, four engines. 24 long. */
export function freighter(y: Yard, rand: () => number, boxes = 0.86): Yard {
  y.paint(IRON).box(21, 0.7, 0.9, 0.5, 0, 0);
  for (let i = 0; i < 9; i++) y.paint(DARK).box(0.24, 1.5, 4.4, -6 + i * 1.9, 0, 0);
  // The boxes, two high and two across, some gone.
  for (let i = 0; i < 8; i++)
    for (const side of [-1, 1])
      for (const up of [-1, 1]) {
        if (rand() > boxes) continue;
        y.paint(CARGO[Math.floor(rand() * CARGO.length)]).box(1.62, 1.28, 1.72, -5.05 + i * 1.9, up * 0.78, side * 1.28);
        if (rand() > 0.6) y.paint(PALE).box(0.5, 0.36, 0.03, -5.05 + i * 1.9 + 0.3, up * 0.78 + 0.2, side * 2.15);
      }
  // The bow: a blunt eight-sided head with a collar.
  y.paint(GREY).loft([[10.4, 1.35, 1.6], [11.0, 1.55, 1.85], [12.4, 1.3, 1.5], [13.3, 0.6, 0.75]], 8, 0.5);
  y.paint(DARK).loft([[10.1, 1.0, 1.2], [10.42, 1.0, 1.2]], 8, 0.5);
  // The house and the engines.
  y.paint(GREY).box(3.4, 3.0, 4.0, -9.0, 0, 0, { tail: 0.84 });
  y.paint(PALE).box(1.9, 1.5, 2.9, -8.3, 2.1, 0, { nose: 0.86 });
  y.paint(DARK).box(0.16, 0.34, 2.5, -7.34, 2.34, 0);
  y.paint(IRON).box(0.5, 2.2, 0.14, -9.0, 3.6, 0.5, { nose: 0.7 }).box(0.1, 1.9, 0.1, -8.5, 3.6, -0.7);
  for (const [ey, ez] of [[0.95, 1.3], [0.95, -1.3], [-0.95, 1.3], [-0.95, -1.3]]) {
    y.paint(DARK).drum(0.66, 1.5, -11.2, ey, ez, 'x', 10, 0.48);
    y.paint(IRON).drum(0.78, 0.3, -11.8, ey, ez, 'x', 10);
  }
  for (const s of [-1, 1]) y.paint(IRON).box(2.6, 0.1, 3.0, -9.2, s * 0.1, s * 3.2, { nose: 0.7 });
  y.windows(-10, -8, 0.7, 2.03, 5, 0.16, rand).windows(-10, -8, 0.7, -2.03, 5, 0.16, rand).windows(-9, -7.6, 2.4, 1.47, 4, 0.15, rand).windows(10.9, 12.2, 0.5, 1.72, 4, 0.13, rand);
  return y;
}

/** A liner: a long smooth hull, tiers of decks, two engines out on arms. 31 long. */
function liner(y: Yard, rand: () => number): Yard {
  y.paint(PALE).loft([[-14, 1.0, 1.4], [-12, 1.9, 2.7], [-4, 2.1, 3.1], [6, 1.9, 2.7], [12, 1.0, 1.5], [16, 0.12, 0.2, -0.2]], 10, 0.5);
  y.paint(GREY).box(13, 1.0, 3.2, -3.4, 2.2, 0, { nose: 0.7, tail: 0.84 }).box(8, 0.9, 2.3, -4.2, 3.1, 0, { nose: 0.66, tail: 0.8 });
  y.paint(DARK).box(3.2, 0.7, 1.4, -5, 3.9, 0, { nose: 0.6 });
  for (const s of [-1, 1]) {
    y.paint(IRON).box(2.2, 0.36, 3.2, -9.4, 0.6, s * 3.6, { rx: s * 0.24 });
    y.paint(GREY).loft([[-13.6, 0.72, 0.72, 0.2, s * 5.1], [-12.6, 0.95, 0.95, 0.2, s * 5.1], [-7.4, 0.85, 0.85, 0.2, s * 5.1], [-5.8, 0.25, 0.25, 0.2, s * 5.1]], 8);
    y.paint(DARK).drum(0.6, 0.6, -13.8, 0.2, s * 5.1, 'x', 8, 0.5);
    for (const [row, h] of [[-0.35, 3.12], [0.35, 3.08]] as const) y.windows(-10, 5, row, s * (h - 0.02), 26, 0.13, rand);
    y.windows(-9, 1.6, 2.3, s * 1.62, 18, 0.13, rand);
  }
  y.paint(IRON).box(3.0, 3.0, 0.16, -11.2, 3.0, 0, { nose: 0.5 });
  return y;
}

/** A miner: a blunt block with two arms and a scoop. 13 long. */
function miner(y: Yard, rand: () => number): Yard {
  y.paint(0x8a7440).box(6.2, 3.2, 3.6, -1.6, 0, 0, { nose: 0.9, tail: 0.86 });
  y.paint(DARK).box(2.6, 1.5, 2.2, 0.8, 2.1, 0, { nose: 0.7 });
  y.paint(IRON).hoop(2.1, 0.9, 0.34, 2.4, 12);
  for (const s of [-1, 1]) {
    y.paint(GREY).box(4.6, 0.6, 0.6, 3.6, -0.6, s * 2.5, { ry: s * -0.1 }).box(2.8, 0.44, 0.44, 6.6, -0.2, s * 2.3, { ry: s * 0.34 });
    y.paint(DARK).box(1.5, 0.3, 0.9, 8.0, -0.1, s * 1.8, { nose: 0.3 }).drum(0.6, 0.9, 1.4, -0.6, s * 2.4, 'z', 8);
    y.paint(IRON).drum(0.8, 1.5, -5.2, 0.2, s * 1.1, 'x', 8, 0.6);
  }
  y.windows(-3.4, 0.6, 0.8, 1.84, 5, 0.18, rand).windows(-3.4, 0.6, 0.8, -1.84, 5, 0.18, rand);
  return y;
}

/** A survey sloop: a needle with a ring round it. 18 long. */
function sloop(y: Yard, rand: () => number): Yard {
  y.paint(PALE).loft([[-7.4, 0.5, 0.5], [-6.4, 1.0, 1.0], [-1, 0.85, 0.85], [5, 0.62, 0.62], [10.2, 0.05, 0.05]], 8);
  y.paint(GREY).hoop(3.5, 1.0, 0.62, 0.4, 18);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    y.paint(IRON).box(0.3, 2.9, 0.3, 0.4, Math.sin(a) * 2.0, Math.cos(a) * 2.0, { rx: Math.PI / 2 - a });
  }
  y.paint(0x35506a).box(3.0, 0.06, 5.2, -4.4, 0, 3.6).box(3.0, 0.06, 5.2, -4.4, 0, -3.6);
  y.paint(DARK).drum(0.7, 1.0, -7.8, 0, 0, 'x', 8, 0.9).drum(1.1, 0.24, 4.6, 1.2, 0, 'y', 10, 0.3);
  y.windows(-0.05, 0.85, 3.86, 0, 3, 0.16, rand);
  return y;
}

/** A tanker: three great balls in a cage. 24 long. */
function tanker(y: Yard, rand: () => number): Yard {
  for (let i = 0; i < 3; i++) y.paint(i === 1 ? 0x8d9296 : 0x7d756a).ball(2.75, -4.4 + i * 5.7, 0, 0, 2);
  y.paint(IRON);
  for (const [a, b] of [[2.5, 1.9], [2.5, -1.9], [-2.5, 1.9], [-2.5, -1.9]]) y.box(18.6, 0.26, 0.26, 1.2, a, b);
  for (let i = 0; i < 4; i++) y.paint(DARK).hoop(3.15, 0.3, 0.3, -7.3 + i * 5.7, 12);
  y.paint(GREY).box(3.0, 2.8, 3.4, -9.4, 0, 0, { tail: 0.8 }).box(1.7, 1.4, 2.2, -8.9, 2.0, 0, { nose: 0.8 });
  y.paint(GREY).loft([[10.2, 1.6, 1.6], [11.2, 1.7, 1.7], [12.6, 0.7, 0.7]], 8, 0.5);
  for (const s of [-1, 1]) y.paint(DARK).drum(0.95, 1.4, -11.4, 0, s * 1.0, 'x', 10, 0.7);
  y.windows(-10.4, -8.4, 0.6, 1.74, 5, 0.16, rand);
  return y;
}

/** Something that carried guns once: a wedge, with its nose broken off. 20 long. */
function wedge(y: Yard, rand: () => number): Yard {
  y.paint(0x59616a).loft([[-9.4, 1.5, 4.6], [-7, 1.7, 4.9], [2, 1.15, 2.9], [6.8, 0.7, 1.5]], 6);
  y.paint(DARK).loft([[6.8, 0.62, 1.35], [7.5, 0.3, 0.9, 0.12, 0.2]], 5, 0.3);
  y.paint(IRON).box(0.2, 0.3, 1.5, 7.9, -0.3, 0.6, { rz: 0.4 }).box(1.4, 0.12, 0.8, 8.4, 0.3, -0.4, { rx: 0.7, rz: 0.3 });
  y.paint(GREY).box(5.4, 0.9, 2.6, -4.4, 1.7, 0, { nose: 0.6 }).box(2.2, 1.7, 1.5, -5.8, 2.7, 0, { nose: 0.7 }).box(0.8, 0.7, 2.6, -5.9, 3.9, 0);
  for (const s of [-1, 1]) {
    y.paint(DARK).drum(0.44, 1.1, -0.4, 1.35, s * 1.5, 'y', 8, 0.34).box(1.9, 0.14, 0.14, 0.9, 1.6, s * 1.5);
    y.paint(IRON).drum(0.9, 1.4, -9.9, 0, s * 2.6, 'x', 8, 0.7);
  }
  y.paint(DARK).drum(1.1, 1.5, -9.9, 0, 0, 'x', 8, 0.8);
  y.windows(-6.6, -5, 3.0, 0.78, 4, 0.13, rand).windows(-8, -2, 0.2, 4.4, 9, 0.12, rand);
  return y;
}

const CLASSES = [freighter, liner, miner, sloop, tanker, wedge] as const;
/** About how long each is, for the size asked of it. */
const LENGTH = [25, 31, 14, 18, 24, 19] as const;

export interface FleetOptions {
  count: number;
  seed: number;
  /** Toward the glow: every one of them is turned to it. */
  glow: THREE.Vector3;
  /** How far off the nearest and the farthest are. */
  near: number;
  far: number;
  /** The length of the smallest and of the largest. */
  size: readonly [number, number];
  /** How far above and below the middle they lie, as a share of their distance. */
  tall?: number;
  /** The share of them that lie ahead, in ranks before the glow, rather than all round. */
  ranks?: number;
  /** Left clear: nothing may be here. */
  clear?: (p: THREE.Vector3, size: number) => boolean;
}

/** The ships the signal has taken: dozens, each turned toward the glow and dead. */
export class Fleet {
  readonly group = new THREE.Group();
  readonly shade = hulkShade();
  /** Where each is, the nearest first. */
  readonly places: THREE.Vector3[] = [];
  private readonly material = hulkMaterial(this.shade);

  constructor(o: FleetOptions) {
    const rand = mulberry32(o.seed);
    this.group.name = 'silent-ships';
    this.shade.uGlowDir.value.copy(o.glow).normalize();
    const face = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), this.shade.uGlowDir.value);
    const all: { kind: number; m: THREE.Matrix4; p: THREE.Vector3; seed: number }[] = [];
    for (let i = 0, tries = 0; i < o.count && tries < o.count * 30; tries++) {
      // More of them far than near.
      const r = o.near + (o.far - o.near) * Math.sqrt((i + rand()) / o.count);
      const a = i * 2.39996 + rand() * 0.9;
      const p = new THREE.Vector3(Math.cos(a) * r, (rand() * 2 - 1) * r * (o.tall ?? 0.3), Math.sin(a) * r);
      if (rand() < (o.ranks ?? 0)) {
        // Somewhere in a widening field before the glow, along the way every one of them was going.
        const x = o.near * 1.4 + (o.far - o.near) * rand() ** 0.8;
        p.set(x, (rand() * 2 - 1) * (5 + x * (o.tall ?? 0.3)), (rand() * 2 - 1) * (14 + x * 0.72)).applyQuaternion(face);
      }
      const kind = Math.floor(rand() * CLASSES.length);
      const size = o.size[0] + (o.size[1] - o.size[0]) * rand() ** 1.4;
      if (o.clear && !o.clear(p, size)) continue;
      if (all.some((other) => other.p.distanceTo(p) < size * 0.9)) continue;
      const q = face.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 0.7, (rand() - 0.5) * 0.14, (rand() - 0.5) * 0.12)));
      all.push({ kind, p, seed: rand(), m: new THREE.Matrix4().compose(p, q, new THREE.Vector3().setScalar(size / LENGTH[kind])) });
      i++;
    }
    CLASSES.forEach((make, kind) => {
      const mine = all.filter((s) => s.kind === kind);
      if (!mine.length) return;
      const geo = make(new Yard(), mulberry32(o.seed + kind * 77)).build();
      geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(mine.map((s) => s.seed)), 1));
      const mesh = new THREE.InstancedMesh(geo, this.material, mine.length);
      mine.forEach((s, i) => mesh.setMatrixAt(i, s.m));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.name = `silent-${make.name}`;
      this.group.add(mesh);
    });
    this.places.push(...all.map((s) => s.p).sort((a, b) => a.length() - b.length()));
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.group.children) {
      (o as THREE.InstancedMesh).geometry.dispose();
      (o as THREE.InstancedMesh).dispose();
    }
    this.material.dispose();
  }
}

/** One hull by itself, with its own light: the Meridian, the Anchorage, the relay. */
export class Hulk {
  readonly shade = hulkShade();
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(name: string, geometry: THREE.BufferGeometry) {
    this.mesh = new THREE.Mesh(geometry, hulkMaterial(this.shade));
    this.mesh.name = name;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/**
 * Vessek Anchorage: a drum with a ring of docks, and lashed to it whatever has drifted in, two liners' worth
 * of decks, boxes from freighters, a tanker's ball. Its windows are lit. About 60 across.
 */
export function anchorageHull(seed = 0x7e55): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const y = new Yard();
  y.paint(0x6c6a62).drum(5.2, 15, 0, 0, 0, 'y', 16).paint(DARK).drum(5.6, 1.2, 0, 5.2, 0, 'y', 16).drum(5.6, 1.2, 0, -5.2, 0, 'y', 16);
  y.paint(GREY).drum(3.4, 5, 0, 9.6, 0, 'y', 12, 2.2).paint(IRON).drum(0.4, 9, 0, 15.6, 0, 'y', 6, 0.12).drum(2.2, 4, 0, -9.2, 0, 'y', 12, 3.2);
  // Lit decks round the drum.
  y.paint(0xffc27a, 1);
  for (const h of [-3.4, -1.6, 0.2, 2.0, 3.6]) for (let i = 0; i < 26; i++) if (rand() > 0.34) {
    const a = (i / 26) * Math.PI * 2;
    y.box(0.06, 0.42, 0.62, Math.cos(a) * 5.24, h, Math.sin(a) * 5.24, { ry: -a });
  }
  // The arms, and what is made fast to each.
  const arm = new THREE.Matrix4();
  const put = new THREE.Matrix4();
  const hulls = [liner, freighter, tanker, freighter, sloop, miner];
  hulls.forEach((make, i) => {
    const a = (i / hulls.length) * Math.PI * 2 + 0.35;
    const h = [-1.5, 1.8, -3.2, 3.4, 0.4, -2.0][i];
    arm.makeRotationY(-a).setPosition(0, h, 0);
    y.place(arm).paint(IRON).box(9.5, 1.1, 1.1, 9.4, 0, 0).paint(0x6c6a62).box(1.6, 2.0, 2.0, 13.6, 0, 0);
    y.paint(0xffc27a, 1).box(0.5, 0.36, 0.05, 8, 0.1, 0.58).box(0.5, 0.36, 0.05, 11, 0.1, 0.58).box(0.5, 0.36, 0.05, 9.6, 0.1, -0.58);
    // Alongside: turned across the arm's end, and none of them quite straight.
    put.makeRotationFromEuler(new THREE.Euler((rand() - 0.5) * 0.5, Math.PI / 2 + (rand() - 0.5) * 0.24, (rand() - 0.5) * 0.2)).setPosition(16.6, (rand() - 0.5) * 2, (rand() - 0.5) * 5);
    y.place(arm.clone().multiply(put));
    make(y, rand);
    y.place(null);
  });
  // Lines of small lamps strung between them.
  y.paint(0xffdca0, 1);
  for (let i = 0; i < 6; i++) {
    const [a, b] = [(i / 6) * Math.PI * 2 + 0.35, ((i + 1) / 6) * Math.PI * 2 + 0.35];
    for (let k = 1; k < 12; k++) {
      const t = k / 12;
      const sag = Math.sin(t * Math.PI) * -1.4;
      y.box(0.16, 0.16, 0.16, THREE.MathUtils.lerp(Math.cos(a), Math.cos(b), t) * 12.6, 2.2 + sag, THREE.MathUtils.lerp(Math.sin(a), Math.sin(b), t) * 12.6);
    }
  }
  return y.build();
}

/** The ARK relay at home: a mast, a dish, two wings of panels. About 26 across. */
export function relayHull(): THREE.BufferGeometry {
  const y = new Yard();
  y.paint(PALE).drum(1.3, 6, 0, 0, 0, 'y', 12).paint(GREY).drum(1.7, 0.7, 0, 2.4, 0, 'y', 12).drum(1.7, 0.7, 0, -2.4, 0, 'y', 12);
  y.paint(IRON).drum(0.32, 7, 0, -6, 0, 'y', 8, 0.14).box(0.3, 0.3, 21, 0, 0.4, 0);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    y.paint(0x22405f).box(3.4, 0.07, 1.8, 0, 0.4, s * (3.7 + i * 2.0));
    y.paint(PALE).box(3.6, 0.1, 0.08, 0, 0.42, s * (4.7 + i * 2.0));
  }
  // The dish, looking up and out.
  const tilt = new THREE.Matrix4().makeRotationZ(-0.5).setPosition(0.6, 4.6, 0);
  y.place(tilt).paint(PALE);
  const rings = [0.4, 1.6, 2.7, 3.6].map((r) => Array.from({ length: 18 }, (_, i): P => [Math.cos((i / 18) * Math.PI * 2) * r, r * r * 0.12, Math.sin((i / 18) * Math.PI * 2) * r]));
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < 18; i++) y.quad(rings[r][i], rings[r + 1][i], rings[r + 1][(i + 1) % 18], rings[r][(i + 1) % 18]);
  y.paint(IRON).drum(0.12, 2.8, 0, 1.6, 0, 'y', 6).paint(DARK).ball(0.34, 0, 3.0, 0, 0).drum(0.7, 1.2, 0, -0.5, 0, 'y', 10);
  y.place(null).paint(0x9fd8ff, 1);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    y.box(0.05, 0.3, 0.34, Math.cos(a) * 1.3, 0.9, Math.sin(a) * 1.3, { ry: -a }).box(0.05, 0.3, 0.34, Math.cos(a) * 1.3, -0.7, Math.sin(a) * 1.3, { ry: -a });
  }
  return y.build();
}

// ---------------------------------------------------------------------------------------------
// The glow they all face

const GLOW_VERTEX = /* glsl */ `
  uniform float uSize;
  varying vec2 vP;
  void main() {
    vP = position.xy * 2.0;
    vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mv.xy += vP * uSize;
    gl_Position = projectionMatrix * mv;
  }
`;
const GLOW_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform vec3 uTint;
  uniform float uLevel;
  uniform float uTime;
  varying vec2 vP;
  float n1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
  float noise(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(n1(i), n1(i + 1.0), f); }
  void main() {
    float r = length(vP);
    float a = atan(vP.y, vP.x);
    // Long faint rays, never quite still.
    float ray = noise(a * 7.0 + uTime * 0.05 + 40.0) * noise(a * 19.0 - uTime * 0.08 + 90.0);
    float core = exp(-r * r * 1500.0) * 2.1 + exp(-r * r * 260.0) * 0.5;
    float halo = exp(-r * 9.5) * 0.36 + exp(-r * 3.2) * 0.1 * (0.5 + 1.2 * ray);
    float disc = exp(-abs(vP.y + vP.x * 0.12) * 44.0) * exp(-abs(vP.x) * 3.6) * 0.5;
    float edge = 1.0 - smoothstep(0.66, 1.0, r);
    vec3 col = mix(uTint, vec3(1.0), clamp(core * 0.7, 0.0, 1.0)) * (core + halo + disc) * edge;
    // Dithered: this is wide and faint.
    float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    gl_FragColor = vec4(max(col * uLevel + (d - 0.5) * 0.0016, 0.0), 1.0);
  }
`;

/** The distant glow: what every one of them was going to. */
export class Glow {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly uniforms = { uSize: { value: 100 }, uTint: { value: new THREE.Color(0.52, 0.94, 0.95) }, uLevel: { value: 1 }, uTime: { value: 0 } };

  constructor(size: number) {
    this.uniforms.uSize.value = size;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({ vertexShader: GLOW_VERTEX, fragmentShader: GLOW_FRAGMENT, uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.mesh.name = 'distant-glow';
    this.mesh.frustumCulled = false;
  }

  /** How wide it is drawn, in the scene's units. */
  sized(size: number): void {
    this.uniforms.uSize.value = size;
  }

  update(elapsed: number, level: number): void {
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uLevel.value = level;
    this.mesh.visible = level > 0.002;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

