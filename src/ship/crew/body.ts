import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { copyBuffers, writeSurfaceAttributes } from '../interior/materialMerge';

/**
 * The bodies of the people in the game (DECISIONS D-64), made of the same plain finishes as the ship: every
 * part of one is merged into a single skinned mesh, its colours and finishes in its corners, so a person is
 * one draw call with one shader the whole cast shares. Built facing +Z, their left at +X, standing on y = 0.
 */
export type BoneName =
  | 'hips' | 'spine' | 'chest' | 'neck' | 'head'
  | 'eyeL' | 'eyeR' | 'lids' | 'browL' | 'browR' | 'mouth'
  | 'armL' | 'foreL' | 'handL' | 'armR' | 'foreR' | 'handR'
  | 'legL' | 'shinL' | 'footL' | 'legR' | 'shinR' | 'footR'
  | 'prop';

/** How far the head and everything on it is set down from where it is built (body.ts, looks.ts): the neck's length. */
const SET_DOWN = 0.017;
const HEADED = new Set<BoneName>(['head', 'eyeL', 'eyeR', 'lids', 'browL', 'browR', 'mouth']);

/** Each bone's parent and where its joint is, on a body 1.76 m tall. */
export const SKELETON: Record<BoneName, { parent: BoneName | null; at: [number, number, number] }> = {
  hips: { parent: null, at: [0, 0.95, 0] },
  spine: { parent: 'hips', at: [0, 1.06, 0] },
  chest: { parent: 'spine', at: [0, 1.22, 0] },
  neck: { parent: 'chest', at: [0, 1.47, -0.012] },
  head: { parent: 'neck', at: [0, 1.555, 0.002] },
  eyeL: { parent: 'head', at: [0.031, 1.655, 0.0705] },
  eyeR: { parent: 'head', at: [-0.031, 1.655, 0.0705] },
  lids: { parent: 'head', at: [0, 1.655, 0.0705] },
  browL: { parent: 'head', at: [0.031, 1.682, 0.088] },
  browR: { parent: 'head', at: [-0.031, 1.682, 0.088] },
  mouth: { parent: 'head', at: [0, 1.591, 0.09] },
  armL: { parent: 'chest', at: [0.178, 1.41, -0.005] },
  foreL: { parent: 'armL', at: [0.2, 1.135, -0.012] },
  handL: { parent: 'foreL', at: [0.212, 0.89, 0.006] },
  armR: { parent: 'chest', at: [-0.178, 1.41, -0.005] },
  foreR: { parent: 'armR', at: [-0.2, 1.135, -0.012] },
  handR: { parent: 'foreR', at: [-0.212, 0.89, 0.006] },
  legL: { parent: 'hips', at: [0.092, 0.92, 0] },
  shinL: { parent: 'legL', at: [0.098, 0.49, 0.006] },
  footL: { parent: 'shinL', at: [0.1, 0.085, -0.012] },
  legR: { parent: 'hips', at: [-0.092, 0.92, 0] },
  shinR: { parent: 'legR', at: [-0.098, 0.49, 0.006] },
  footR: { parent: 'shinR', at: [-0.1, 0.085, -0.012] },
  /** In the palm of the right hand; it is kept level whatever the arm does (Figure.ts). */
  prop: { parent: 'handR', at: [-0.158, 0.836, 0.02] },
};
export const BONES = Object.keys(SKELETON) as BoneName[];
const INDEX = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;

type Weights = [BoneName, number][];
/** One ring of a loft: where its middle is, its half-width and half-depth, how square it is (2 round, 4 boxy), and what moves it. */
export interface Ring {
  y: number;
  x?: number;
  z?: number;
  rx: number;
  rz: number;
  n?: number;
  w: Weights;
}

for (const name of HEADED) SKELETON[name].at[1] -= SET_DOWN;

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** The share of a shape's cuts it is made with: all of them, or half, for somebody seen from across a room. */
let share = 1;
const HALF = 0.5;
/** Runs `make` with every shape cut half as finely: the same body in two fifths of the triangles. */
export function coarsely<T>(make: () => T): T {
  share = HALF;
  try {
    return make();
  } finally {
    share = 1;
  }
}
const cuts = (n: number, least: number): number => (share === 1 ? n : Math.min(n, Math.max(least, Math.round(n * share))));
/** Which of a primitive's numbers are cuts, and the fewest it keeps its shape with. */
const CUTS: Record<string, Record<string, number>> = {
  SphereGeometry: { widthSegments: 6, heightSegments: 2 },
  CylinderGeometry: { radialSegments: 7 },
  TorusGeometry: { radialSegments: 4, tubularSegments: 9 },
  CapsuleGeometry: { capSegments: 1, radialSegments: 5 },
  CircleGeometry: { segments: 8 },
};
/** A primitive as it came from three, with fewer cuts; one that has been worked on since is left as it is. */
function thinned(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const least = CUTS[geo.type];
  const { parameters } = geo as THREE.BufferGeometry & { parameters?: Record<string, number> };
  if (share === 1 || !least || !parameters) return geo;
  const Shape = geo.constructor as new (...args: number[]) => THREE.BufferGeometry;
  const [is, was] = [geo, new Shape(...Object.values(parameters))].map((g) => g.getAttribute('position').array);
  if (is.length !== was.length || is.some((v, i) => v !== was[i])) return geo;
  return new Shape(...Object.entries(parameters).map(([name, v]) => (name in least ? cuts(v, least[name]) : v)));
}

/** Collects a person's parts, each with what moves it. */
export class Flesh {
  private readonly parts: THREE.BufferGeometry[] = [];

  private push(geo: THREE.BufferGeometry, mat: THREE.MeshStandardMaterial, weigh: (i: number) => Weights): void {
    const at = geo.getAttribute('position');
    const n = at.count;
    const index = new Uint16Array(n * 4);
    const weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const w = weigh(i);
      let sum = 0;
      for (const [, k] of w) sum += k;
      let headed = 0;
      for (const [bone, k] of w) if (HEADED.has(bone)) headed += k / sum;
      if (headed > 0) at.setY(i, at.getY(i) - SET_DOWN * headed);
      w.slice(0, 4).forEach(([bone, k], j) => {
        index[i * 4 + j] = INDEX[bone];
        weight[i * 4 + j] = k / sum;
      });
    }
    for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    writeSurfaceAttributes(geo, mat);
    this.parts.push(geo);
  }

  /** A shape that goes with one bone, at a place and turn in the body's own space. */
  rigid(geo: THREE.BufferGeometry, mat: THREE.MeshStandardMaterial, bone: BoneName, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1): this {
    const shape = thinned(geo);
    const g = shape.index ? copyBuffers(shape) : indexed(shape);
    const scale = typeof s === 'number' ? V(s, s, s) : V(...s);
    g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), scale));
    this.push(g, mat, () => [[bone, 1]]);
    return this;
  }

  /** The same on both sides of the body: `bone` is the left's, and the right's is its mirror. */
  pair(make: () => THREE.BufferGeometry, mat: THREE.MeshStandardMaterial, bone: BoneName, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1): this {
    const right = bone.endsWith('L') ? ((bone.slice(0, -1) + 'R') as BoneName) : bone;
    return this.rigid(make(), mat, bone, x, y, z, rx, ry, rz, s).rigid(make(), mat, right, -x, y, z, rx, -ry, -rz, s);
  }

  /** A closed skin through rings, bottom to top or top to bottom, bending with whatever each ring goes with. */
  loft(rings: Ring[], round: number, mat: THREE.MeshStandardMaterial, caps: { start?: boolean; end?: boolean } = {}): this {
    const sides = cuts(round, 7);
    const p: number[] = [];
    const index: number[] = [];
    const weights: Weights[] = [];
    for (const r of rings) {
      const n = r.n ?? 2.3;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        p.push((r.x ?? 0) + Math.sign(c) * Math.abs(c) ** (2 / n) * r.rx, r.y, (r.z ?? 0) + Math.sign(s) * Math.abs(s) ** (2 / n) * r.rz);
        weights.push(r.w);
      }
    }
    const up = rings[rings.length - 1].y > rings[0].y;
    const quad = (a: number, b: number, c: number, d: number) => (up ? index.push(a, c, b, b, c, d) : index.push(a, b, c, b, d, c));
    for (let k = 0; k < rings.length - 1; k++) {
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        quad(k * sides + i, k * sides + j, (k + 1) * sides + i, (k + 1) * sides + j);
      }
    }
    const cap = (k: number, first: boolean) => {
      const r = rings[k];
      const at = p.length / 3;
      p.push(r.x ?? 0, r.y, r.z ?? 0);
      weights.push(r.w);
      for (let i = 0; i < sides; i++) {
        const a = k * sides + i;
        const b = k * sides + ((i + 1) % sides);
        if (first === up) index.push(at, a, b);
        else index.push(at, b, a);
      }
    };
    if (caps.start) cap(0, true);
    if (caps.end) cap(rings.length - 1, false);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    this.push(geo, mat, (i) => weights[i]);
    return this;
  }

  /** A loft and its mirror, for the arms and legs: rings are the left's. */
  lofts(rings: Ring[], sides: number, mat: THREE.MeshStandardMaterial, caps: { start?: boolean; end?: boolean } = {}): this {
    this.loft(rings, sides, mat, caps);
    const other = rings.map((r) => ({ ...r, x: -(r.x ?? 0), w: r.w.map(([b, k]) => [b.endsWith('L') ? ((b.slice(0, -1) + 'R') as BoneName) : b, k] as [BoneName, number]) }));
    return this.loft(other, sides, mat, caps);
  }

  /**
   * A surface of the caller's own points, `wide` by `long`, going with one bone. `keeps`: which of its lines a body
   * seen from across a room keeps, across and down, where they are not to be evenly thinned.
   */
  sheet(wide: number, long: number, at: (u: number, v: number) => [number, number, number], mat: THREE.MeshStandardMaterial, bone: BoneName, both = false, keeps?: readonly [readonly number[], readonly number[]]): this {
    const lines = (n: number, kept: readonly number[] | undefined): number[] => {
      if (share < 1 && kept) return kept.map((i) => i / n);
      const c = cuts(n, 4);
      return Array.from({ length: c + 1 }, (_, i) => i / c);
    };
    const [us, vs] = [lines(wide, keeps?.[0]), lines(long, keeps?.[1])];
    const [across, down] = [us.length - 1, vs.length - 1];
    const p: number[] = [];
    const index: number[] = [];
    for (const v of vs) for (const u of us) p.push(...at(u, v));
    for (let k = 0; k < down; k++) {
      for (let i = 0; i < across; i++) {
        const a = k * (across + 1) + i;
        const b = a + across + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    // Which side is out: away from the head's middle, or from the body's axis.
    const mid = bone === 'head' || bone === 'mouth' || bone === 'browL' || bone === 'browR' ? HEAD : { x: 0, y: null, z: -0.03 };
    let sum = 0;
    const [a, b, d] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
    for (let i = 0; i < index.length; i += 3) {
      a.fromArray(p, index[i] * 3);
      b.fromArray(p, index[i + 1] * 3).sub(a);
      d.fromArray(p, index[i + 2] * 3).sub(a);
      b.cross(d);
      sum += b.x * (a.x - mid.x) + (mid.y === null ? 0 : b.y * (a.y - mid.y)) + b.z * (a.z - mid.z);
    }
    if (sum < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    if (both) {
      const back = geo.clone();
      const idx = back.getIndex()!;
      for (let i = 0; i < idx.count; i += 3) {
        const t = idx.getX(i + 1);
        idx.setX(i + 1, idx.getX(i + 2));
        idx.setX(i + 2, t);
      }
      const n = back.getAttribute('normal');
      for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
      this.push(back, mat, () => [[bone, 1]]);
    }
    this.push(geo, mat, () => [[bone, 1]]);
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts, false)!;
    for (const g of this.parts) g.dispose();
    this.parts.length = 0;
    return merged;
  }
}

function indexed(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = copyBuffers(geo);
  const n = g.getAttribute('position').count;
  g.setIndex(Array.from({ length: n }, (_, i) => i));
  return g;
}

// ------------------------------------------------------------------------------------ heads

/** The middle of the head, in the body's space. */
export const HEAD = { x: 0, y: 1.655, z: 0.004 } as const;

export interface HeadShape {
  /** Half its width, height and depth. */
  w: number;
  h: number;
  d: number;
  /** How far the jaw narrows (0 to 1), and how heavy the chin is. */
  jaw: number;
  chin: number;
}

const bell = (x: number, at: number, wide: number): number => Math.exp(-(((x - at) / wide) ** 2));
const smooth = (x: number, a: number, b: number): number => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/**
 * A point on a head: `a` round it (0 straight ahead, a quarter turn its left), `v` from the crown (0) to
 * under the chin (1), and `out` off the surface. In the body's own space.
 */
export function headPoint(s: HeadShape, a: number, v: number, out = 0): [number, number, number] {
  const phi = v * Math.PI;
  const y0 = Math.cos(phi);
  const r = Math.sin(phi);
  let nx = Math.sin(a) * r;
  let nz = Math.cos(a) * r;
  const front = Math.max(0, Math.cos(a)) * r;
  let x = nx * (s.w + out);
  let y = y0 * (s.h + out);
  let z = nz * (s.d + out);
  // The jaw narrows below the cheekbones, and the chin comes forward.
  const low = smooth(-y0, 0.12, 0.98);
  x *= 1 - s.jaw * low;
  z += front * low * s.chin - (1 - front) * low * 0.018;
  // The face is flatter than a ball; the back of the skull is fuller.
  if (nz > 0) z = z * (1 - 0.1 * front) + 0.002;
  else z *= 1.06;
  // Cheekbones, the brow, and the hollows the eyes sit in.
  x += Math.sign(nx) * 0.004 * bell(y0, -0.12, 0.2) * Math.min(1, Math.abs(nx) * 1.6);
  z += 0.005 * front * bell(y0, 0.27, 0.1);
  const hollow = bell(Math.abs(x), 0.031, 0.014) * bell(y, 0.001, 0.013) * (nz > 0 ? 1 : 0);
  z -= 0.0105 * hollow;
  nx = nx + 0;
  nz = nz + 0;
  y += 0.004;
  return [HEAD.x + x, HEAD.y + y, HEAD.z + z];
}

/** The lines of the head that somebody seen from across a room keeps: all of those over the face, which everything on it lies close to, and few round the back. */
const FACE = [[0, 4, 8, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 26, 30, 34], [0, 3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 22]] as const;

/** The bare head and its features, in skin: ears, nose, eyes, lids, brows and mouth. */
export function buildHead(f: Flesh, s: HeadShape, m: { skin: THREE.MeshStandardMaterial; lips: THREE.MeshStandardMaterial; brow: THREE.MeshStandardMaterial; white: THREE.MeshStandardMaterial; iris: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial }, brow = 1): void {
  f.sheet(34, 22, (u, v) => headPoint(s, (u - 0.5) * Math.PI * 2 * -1, v), m.skin, 'head', false, FACE);
  const EY = HEAD.y;
  const face = (x: number, dy: number): number => {
    // The face's own depth at a point across it, found by walking its surface.
    let best = 0;
    let near = Infinity;
    for (let i = 0; i <= 24; i++) {
      for (let k = 0; k <= 30; k++) {
        const [px, py, pz] = headPoint(s, (i / 24) * 0.9, 0.3 + (k / 30) * 0.5);
        const d = Math.hypot(px - Math.abs(x), py - (EY + dy));
        if (d < near) {
          near = d;
          best = pz;
        }
      }
    }
    return best;
  };
  // The nose: a bridge, a tip and two sides, in one small skin.
  const top = face(0, 0.018);
  const base = face(0, -0.036);
  f.sheet(10, 10, (u, v) => {
    const k = v;
    const side = (u - 0.5) * 2;
    const wide = 0.0052 + 0.0072 * k ** 1.7;
    const reach = 0.0025 + 0.0165 * k ** 1.35 * (1 - smooth(k, 0.84, 1) * 0.76);
    const z = THREE.MathUtils.lerp(top, base, k) - 0.004;
    const round = Math.max(0, 1 - Math.abs(side) ** 2.2);
    return [-side * (wide + 0.003), EY + 0.018 - 0.05 * k, z + reach * round + 0.0015];
  }, m.skin, 'head');
  // The ears.
  f.pair(() => new THREE.SphereGeometry(0.021, 12, 10), m.skin, 'head', s.w - 0.002, EY - 0.006, -0.008, 0.1, 0.35, 0.08, [0.36, 1.25, 0.8]);
  // The eyes, a little proud of the hollows, and the lids over them.
  const [ex, ey] = [0.031, EY];
  const depth = SKELETON.lids.at[2];
  for (const [bone, x] of [['eyeL', ex], ['eyeR', -ex]] as const) {
    f.rigid(new THREE.SphereGeometry(0.0144, 12, 9), m.white, bone, x, ey, depth);
    f.rigid(new THREE.SphereGeometry(0.0148, 14, 4, 0, Math.PI * 2, 0, 0.52), m.iris, bone, x, ey, depth, Math.PI / 2);
    f.rigid(new THREE.SphereGeometry(0.0151, 10, 2, 0, Math.PI * 2, 0, 0.25), m.dark, bone, x, ey, depth, Math.PI / 2);
    // The upper lid rests a quarter shut, the lower barely showing.
    f.rigid(new THREE.SphereGeometry(0.0161, 14, 6, 0, Math.PI, 0, Math.PI / 2), m.skin, 'lids', x, ey, depth);
    f.rigid(new THREE.SphereGeometry(0.0157, 12, 3, 0, Math.PI, Math.PI * 0.64, Math.PI * 0.36), m.skin, 'head', x, ey, depth);
  }
  // Brows.
  for (const [bone, side] of [['browL', 1], ['browR', -1]] as const) {
    f.sheet(8, 2, (u, v) => {
      const x = 0.014 + 0.035 * u;
      const y = 0.026 + 0.0045 * Math.sin(u * Math.PI * 0.85) - 0.003 * u;
      const thick = 0.0036 * brow * (1 - 0.55 * u);
      const z = face(x, y) + 0.0028;
      return [side * x, EY + y + (0.5 - v) * 2 * thick, z - Math.abs(v - 0.5) * 0.001];
    }, m.brow, bone, true, [[0, 2, 4, 6, 8], [0, 1, 2]]);
  }
  // The mouth: lips, and the dark between them that opens to speak.
  const mz = face(0, -0.063);
  f.rigid(new THREE.SphereGeometry(1, 12, 6), m.lips, 'head', 0, EY - 0.0605, mz - 0.0035, 0.12, 0, 0, [0.0215, 0.0042, 0.0068]);
  f.rigid(new THREE.SphereGeometry(1, 12, 6), m.lips, 'mouth', 0, EY - 0.0668, mz - 0.0035, -0.1, 0, 0, [0.0185, 0.005, 0.0068]);
  f.rigid(new THREE.SphereGeometry(1, 14, 6), m.dark, 'mouth', 0, EY - 0.0635, mz - 0.0022, 0, 0, 0, [0.0195, 0.0015, 0.0064]);
}

/**
 * Hair, or a beard: the head's own surface lifted by `thick(a, v)`, and tucked under the skin where that is
 * nothing, so that its edge tapers.
 */
export function shell(f: Flesh, s: HeadShape, mat: THREE.MeshStandardMaterial, thick: (a: number, v: number) => number, from = 0, to = 1, fine = 44): void {
  // Thinned, its edge runs down twice as long a slope: it goes in steeper, to come out of the skin where it did.
  const tucked = share < 1 ? -0.018 : -0.004;
  f.sheet(fine, Math.round(fine * 0.7), (u, v) => {
    const a = (u - 0.5) * Math.PI * 2 * -1;
    const w = from + (to - from) * v;
    const t = thick(a, w);
    return headPoint(s, a, w, t > 0 ? t : tucked);
  }, mat, 'head');
}

export { V, smooth, bell };
