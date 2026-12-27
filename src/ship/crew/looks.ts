import * as THREE from 'three';
import { bar, cable, chamferBox, insideOut } from '../interior/fittings';
import { Flesh, HEAD, SKELETON, V, bell, buildHead, headPoint, shell, smooth } from './body';
import type { HeadShape, Ring } from './body';

/**
 * What each person in the game looks like: a body in proportion, their clothes, their head and hair, and the
 * thing they are most often holding (on the `prop` bone, which is scaled away when their hands are empty).
 */
/** `you` is only ever seen from behind (ship/outside/lounge.ts). */
export type PersonId = 'you' | 'mbeki' | 'quill' | 'carrow' | 'teo' | 'brask' | 'dweller1' | 'dweller2' | 'dweller3' | 'child';

export interface Look {
  /** Their height over the body's own 1.76 m. */
  scale: number;
  geometry: () => THREE.BufferGeometry;
}

type Mat = THREE.MeshStandardMaterial;
const made = new Map<string, Mat>();
/** A finish by colour, made once. Only its numbers are read: they go into the body's corners. */
function mat(color: number, roughness = 0.94, metalness = 0, glow = 0): Mat {
  const key = `${color}:${roughness}:${metalness}:${glow}`;
  let m = made.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    if (glow) {
      m.emissive.set(color);
      m.emissiveIntensity = glow;
    }
    made.set(key, m);
  }
  return m;
}

interface Build {
  shoulder: number;
  chest: number;
  waist: number;
  hip: number;
  arm: number;
  leg: number;
  belly?: number;
}

const C: Ring['w'] = [['chest', 1]];
function torso(f: Flesh, m: Mat, b: Build, out = 0, from = 0): void {
  const rings: Ring[] = [
    { y: 0.86, rx: 0.1 * b.hip + out, rz: 0.085 * b.hip + out, w: [['hips', 1]] },
    { y: 0.895, rx: 0.152 * b.hip + out, rz: 0.108 * b.hip + out, w: [['hips', 1]] },
    { y: 0.95, rx: 0.164 * b.hip + out, rz: 0.116 * b.hip + out, w: [['hips', 1]] },
    { y: 1.03, rx: 0.15 * b.waist + out, rz: 0.106 * b.waist + out, z: 0.012 * (b.belly ?? 0), w: [['hips', 0.55], ['spine', 0.45]] },
    { y: 1.11, rx: 0.147 * b.waist + out, rz: 0.104 * b.waist + out, z: 0.016 * (b.belly ?? 0), w: [['spine', 0.8], ['chest', 0.2]] },
    { y: 1.2, rx: 0.163 * b.chest + out, rz: 0.113 * b.chest + out, w: [['spine', 0.4], ['chest', 0.6]] },
    { y: 1.3, rx: 0.18 * b.chest + out, rz: 0.12 * b.chest + out, w: C },
    { y: 1.375, rx: 0.183 * b.shoulder + out, rz: 0.111 * b.chest + out, n: 2.5, w: C },
    { y: 1.425, rx: 0.158 * b.shoulder + out, rz: 0.092 + out, z: -0.006, n: 2.4, w: C },
    { y: 1.458, rx: 0.106 * b.shoulder + out, rz: 0.076 + out, z: -0.01, w: C },
    { y: 1.482, rx: 0.068 + out, rz: 0.066 + out, z: -0.012, w: [['chest', 0.8], ['neck', 0.2]] },
  ];
  f.loft(rings.slice(from), 26, m, { start: true, end: true });
}

/** How far forward the body's front is at a point across it and up it, for what is sewn on: the torso's own rings, read between. */
function frontZ(b: Build, out: number, x: number, y: number): number {
  const rows: [number, number, number, number][] = [
    [0.95, 0.164 * b.hip, 0.116 * b.hip, 0],
    [1.03, 0.15 * b.waist, 0.106 * b.waist, 0.012 * (b.belly ?? 0)],
    [1.11, 0.147 * b.waist, 0.104 * b.waist, 0.016 * (b.belly ?? 0)],
    [1.2, 0.163 * b.chest, 0.113 * b.chest, 0],
    [1.3, 0.18 * b.chest, 0.12 * b.chest, 0],
    [1.375, 0.183 * b.shoulder, 0.111 * b.chest, 0],
    [1.425, 0.158 * b.shoulder, 0.092, -0.006],
    [1.458, 0.106 * b.shoulder, 0.076, -0.01],
  ];
  let i = 0;
  while (i < rows.length - 2 && y > rows[i + 1][0]) i++;
  const k = THREE.MathUtils.clamp((y - rows[i][0]) / (rows[i + 1][0] - rows[i][0]), 0, 1);
  const at = (j: 1 | 2 | 3) => rows[i][j] + (rows[i + 1][j] - rows[i][j]) * k;
  return at(3) + (at(2) + out) * Math.max(0, 1 - Math.abs(x / (at(1) + out)) ** 2.3) ** (1 / 2.3);
}
/** A strip of cloth or metal down the front, lying on it: a zip, a placket. */
function strip(f: Flesh, m: Mat, b: Build, out: number, x: number, w: number, y0: number, y1: number): void {
  const flat = (from: number, to: number, bone: 'chest' | 'spine') =>
    f.sheet(2, 8, (u, v) => {
      const px = x + (u - 0.5) * w;
      const y = to + (from - to) * v;
      return [px, y, frontZ(b, out, px, y) + 0.0035];
    }, m, bone);
  flat(Math.max(y0, 1.17), y1, 'chest');
  if (y0 < 1.17) flat(y0, 1.17, 'spine');
}

function neck(f: Flesh, skin: Mat, k = 1): void {
  f.loft([
    { y: 1.44, rx: 0.058 * k, rz: 0.054 * k, z: -0.012, w: [['chest', 0.6], ['neck', 0.4]] },
    { y: 1.485, rx: 0.046 * k, rz: 0.048 * k, z: -0.014, w: [['neck', 1]] },
    { y: 1.54, rx: 0.0435 * k, rz: 0.047 * k, z: -0.014, w: [['neck', 0.6], ['head', 0.4]] },
    { y: 1.6, rx: 0.046 * k, rz: 0.05 * k, z: -0.014, w: [['head', 1]] },
  ], 16, skin);
}

/** The arms: a sleeve down to `cuff`, and the skin of the forearm below it. */
function arms(f: Flesh, sleeve: Mat, skin: Mat, b: Build, cuff = 0.905, trim: Mat | null = null): void {
  const k = b.arm;
  const all: Ring[] = [
    { y: 1.452, x: 0.148 * b.shoulder, rx: 0.018 * k, rz: 0.026 * k, z: -0.006, w: [['chest', 0.85], ['armL', 0.15]] },
    { y: 1.446, x: 0.154 * b.shoulder, rx: 0.034 * k, rz: 0.044 * k, z: -0.006, w: [['chest', 0.75], ['armL', 0.25]] },
    { y: 1.43, x: 0.162 * b.shoulder, rx: 0.042 * k, rz: 0.05 * k, z: -0.006, w: [['chest', 0.5], ['armL', 0.5]] },
    { y: 1.4, x: 0.172 * b.shoulder, rx: 0.048 * k, rz: 0.055 * k, z: -0.006, w: [['chest', 0.2], ['armL', 0.8]] },
    { y: 1.355, x: 0.181 * b.shoulder, rx: 0.049 * k, rz: 0.056 * k, z: -0.006, w: [['armL', 1]] },
    { y: 1.28, x: 0.19 * b.shoulder, rx: 0.048 * k, rz: 0.054 * k, z: -0.008, w: [['armL', 1]] },
    { y: 1.19, x: 0.197 * b.shoulder, rx: 0.044 * k, rz: 0.049 * k, z: -0.01, w: [['armL', 0.92], ['foreL', 0.08]] },
    { y: 1.155, x: 0.198 * b.shoulder, rx: 0.043 * k, rz: 0.047 * k, z: -0.012, w: [['armL', 0.7], ['foreL', 0.3]] },
    { y: 1.135, x: 0.2, rx: 0.043 * k, rz: 0.047 * k, z: -0.012, w: [['armL', 0.5], ['foreL', 0.5]] },
    { y: 1.112, x: 0.2, rx: 0.043 * k, rz: 0.046 * k, z: -0.011, w: [['armL', 0.28], ['foreL', 0.72]] },
    { y: 1.07, x: 0.203, rx: 0.042 * k, rz: 0.045 * k, z: -0.008, w: [['foreL', 1]] },
    { y: 0.98, x: 0.208, rx: 0.036 * k, rz: 0.039 * k, z: -0.002, w: [['foreL', 1]] },
    { y: 0.905, x: 0.211, rx: 0.031 * k, rz: 0.034 * k, z: 0.004, w: [['foreL', 1]] },
  ];
  const upper = all.filter((r) => r.y >= cuff - 1e-6);
  const last = upper[upper.length - 1];
  f.lofts([...upper, { ...last, y: last.y - 0.004, rx: last.rx * 0.8, rz: last.rz * 0.8 }], 16, sleeve, { start: true });
  if (trim) f.lofts([{ ...last, y: last.y + 0.03, rx: last.rx + 0.004, rz: last.rz + 0.004 }, { ...last, rx: last.rx + 0.005, rz: last.rz + 0.005 }, { ...last, y: last.y - 0.006, rx: last.rx * 0.9, rz: last.rz * 0.9 }], 16, trim);
  // Below the sleeve: the forearm and wrist.
  const bare = all.filter((r) => r.y <= cuff + 0.07).map((r) => ({ ...r, rx: (r.rx / k) * 0.8, rz: (r.rz / k) * 0.82 }));
  f.lofts([...bare, { y: 0.885, x: 0.212, z: 0.006, rx: 0.02, rz: 0.027, w: [['foreL', 0.4], ['handL', 0.6]] }], 12, skin);
  hands(f, skin);
}

function hands(f: Flesh, skin: Mat): void {
  const H: Ring['w'] = [['handL', 1]];
  f.lofts([
    { y: 0.892, x: 0.212, z: 0.006, rx: 0.018, rz: 0.025, w: H },
    { y: 0.862, x: 0.2125, z: 0.01, rx: 0.0165, rz: 0.035, n: 2.8, w: H },
    { y: 0.828, x: 0.212, z: 0.012, rx: 0.0155, rz: 0.04, n: 3, w: H },
    { y: 0.804, x: 0.21, z: 0.012, rx: 0.0135, rz: 0.0385, n: 3, w: H },
    { y: 0.796, x: 0.209, z: 0.012, rx: 0.008, rz: 0.032, n: 3, w: H },
  ], 14, skin, { start: true, end: true });
  const finger = (r: number, l: number) => () => new THREE.CapsuleGeometry(r, l, 2, 6);
  const at = [-0.0185, 0.002, 0.0225, 0.0425];
  const long = [0.034, 0.043, 0.046, 0.038];
  at.forEach((z, i) => {
    f.pair(finger(0.0088, long[i] * 0.55), skin, 'handL', 0.2065, 0.802 - long[i] * 0.35, z + 0.002, 0, 0, -0.22);
    f.pair(finger(0.0078, long[i] * 0.5), skin, 'handL', 0.197, 0.802 - long[i] * 1.12, z + 0.002, 0, 0, -0.55);
  });
  f.pair(finger(0.0098, 0.03), skin, 'handL', 0.2, 0.838, 0.05, -0.62, 0, -0.35);
  f.pair(finger(0.0086, 0.018), skin, 'handL', 0.19, 0.812, 0.067, -0.45, 0, -0.5);
}

function legs(f: Flesh, trousers: Mat, boots: Mat, sole: Mat, b: Build): void {
  const k = b.leg;
  f.lofts([
    { y: 0.915, x: 0.084, rx: 0.078 * k, rz: 0.1 * k, w: [['hips', 0.8], ['legL', 0.2]] },
    { y: 0.85, x: 0.09, rx: 0.086 * k, rz: 0.098 * k, w: [['hips', 0.35], ['legL', 0.65]] },
    { y: 0.75, x: 0.093, rx: 0.081 * k, rz: 0.089 * k, w: [['legL', 1]] },
    { y: 0.62, x: 0.095, rx: 0.069 * k, rz: 0.076 * k, w: [['legL', 1]] },
    { y: 0.54, x: 0.097, rx: 0.062 * k, rz: 0.069 * k, w: [['legL', 0.85], ['shinL', 0.15]] },
    { y: 0.505, x: 0.098, rx: 0.06 * k, rz: 0.068 * k, z: 0.003, w: [['legL', 0.6], ['shinL', 0.4]] },
    { y: 0.475, x: 0.098, rx: 0.059 * k, rz: 0.067 * k, z: 0.003, w: [['legL', 0.4], ['shinL', 0.6]] },
    { y: 0.44, x: 0.098, rx: 0.058 * k, rz: 0.065 * k, w: [['legL', 0.15], ['shinL', 0.85]] },
    { y: 0.35, x: 0.099, rx: 0.057 * k, rz: 0.065 * k, z: -0.008, w: [['shinL', 1]] },
    { y: 0.24, x: 0.1, rx: 0.051 * k, rz: 0.056 * k, z: -0.008, w: [['shinL', 1]] },
    { y: 0.19, x: 0.1, rx: 0.053 * k, rz: 0.057 * k, z: -0.008, w: [['shinL', 1]] },
    { y: 0.178, x: 0.1, rx: 0.042, rz: 0.044, z: -0.008, w: [['shinL', 1]] },
  ], 18, trousers);
  const F: Ring['w'] = [['footL', 1]];
  f.lofts([
    { y: 0.235, x: 0.1, z: -0.01, rx: 0.045, rz: 0.049, w: [['shinL', 1]] },
    { y: 0.13, x: 0.1, z: -0.012, rx: 0.045, rz: 0.053, w: [['shinL', 0.6], ['footL', 0.4]] },
    { y: 0.1, x: 0.101, z: 0, rx: 0.045, rz: 0.067, w: F },
    { y: 0.075, x: 0.102, z: 0.024, rx: 0.046, rz: 0.096, n: 2.6, w: F },
    { y: 0.048, x: 0.103, z: 0.04, rx: 0.048, rz: 0.119, n: 2.8, w: F },
    { y: 0.02, x: 0.103, z: 0.043, rx: 0.049, rz: 0.125, n: 3, w: F },
  ], 18, boots);
  f.lofts([
    { y: 0.026, x: 0.103, z: 0.043, rx: 0.052, rz: 0.129, n: 3, w: F },
    { y: 0, x: 0.103, z: 0.043, rx: 0.051, rz: 0.127, n: 3, w: F },
  ], 18, sole, { start: true, end: true });
}

/** A band round the body at a height: a belt, a hem, a collar's foot. */
function band(f: Flesh, m: Mat, y: number, h: number, rx: number, rz: number, w: Ring['w'], z = 0, n = 2.3): void {
  f.loft([
    { y: y - h / 2, rx: rx * 0.985, rz: rz * 0.985, z, n, w },
    { y: y - h / 2 + 0.003, rx, rz, z, n, w },
    { y: y + h / 2 - 0.003, rx, rz, z, n, w },
    { y: y + h / 2, rx: rx * 0.985, rz: rz * 0.985, z, n, w },
  ], 26, m);
}

/** A stand-up collar, open at the throat. */
function collar(f: Flesh, m: Mat, y: number, h: number, r: number, gap: number, flare = 0.012, bone: 'chest' | 'neck' = 'chest'): void {
  f.sheet(24, 4, (u, v) => {
    const a = gap + (Math.PI * 2 - gap * 2) * u;
    const k = 1 - v;
    const lift = h * (0.72 + 0.28 * Math.sin(u * Math.PI));
    return [Math.sin(a) * (r + flare * k) * 1.06, y + lift * k, -0.012 + Math.cos(a) * (r + flare * k)];
  }, m, bone, true);
}

const box = (w: number, h: number, d: number, r = 0.006): THREE.BufferGeometry => chamferBox(w, h, d, Math.min(r, w * 0.4, h * 0.4, d * 0.4));

/** Where a held thing is built: the prop bone's own place, upright and square to the body. */
const HELD = SKELETON.prop.at;
function mugProp(f: Flesh, ceramic: Mat, tape: Mat | null): void {
  const [x, y, z] = HELD;
  f.rigid(new THREE.CylinderGeometry(0.041, 0.037, 0.098, 18, 1, true), ceramic, 'prop', x, y, z);
  f.rigid(insideOut(new THREE.CylinderGeometry(0.037, 0.034, 0.094, 16, 1, true)), ceramic, 'prop', x, y, z);
  f.rigid(new THREE.CircleGeometry(0.037, 16), ceramic, 'prop', x, y - 0.049, z, Math.PI / 2);
  f.rigid(new THREE.CircleGeometry(0.0365, 16), mat(0x1c100a, 0.35), 'prop', x, y + 0.036, z, -Math.PI / 2);
  f.rigid(new THREE.TorusGeometry(0.024, 0.0062, 6, 14), ceramic, 'prop', x + 0.047, y, z + 0.004);
  if (tape) f.rigid(new THREE.CylinderGeometry(0.0422, 0.0405, 0.022, 18, 1, true), tape, 'prop', x, y + 0.012, z);
}

const EYES = { white: mat(0xe9e4da, 0.32), dark: mat(0x0b0908, 0.3) };
const AMBER = mat(0xd9a441, 0.62);

// ------------------------------------------------------------------------------------ the crew

/** Hollis Mbeki, 54, pilot: broad, grey at the temples and in the beard, a navy flight jacket. */
function mbeki(): THREE.BufferGeometry {
  const f = new Flesh();
  const skin = mat(0x5c3b29, 0.58);
  const grey = mat(0x8b8780, 0.98);
  const jacket = mat(0x22344e, 0.86);
  const lining = mat(0x141c28, 0.95);
  const trousers = mat(0x34383f, 0.95);
  const b: Build = { shoulder: 1.13, chest: 1.13, waist: 1.18, hip: 1.04, arm: 1.16, leg: 1.05, belly: 1 };
  const head: HeadShape = { w: 0.08, h: 0.114, d: 0.095, jaw: 0.2, chin: 0.005 };
  torso(f, trousers, b);
  // The jacket: over the shirt, zipped to the chest, ribbed at the hem and cuffs.
  torso(f, jacket, b, 0.013, 3);
  band(f, lining, 1.0, 0.07, 0.186, 0.142, [['hips', 0.7], ['spine', 0.3]], 0.01);
  arms(f, jacket, skin, { ...b, arm: 1.24 }, 0.905, lining);
  legs(f, trousers, mat(0x17191d, 0.55), mat(0x0c0d0f, 0.9), b);
  neck(f, skin, 1.12);
  collar(f, jacket, 1.452, 0.062, 0.074, 0.42, 0.016);
  // The zip, the piping over the shoulders, the pockets and the pilot's wings.
  strip(f, mat(0x6c747d, 0.72, 0.55), b, 0.013, 0, 0.013, 1.05, 1.44);
  f.pair(() => box(0.085, 0.008, 0.115, 0.003), AMBER, 'chest', 0.112, 1.4585, -0.006, 0, 0, -0.34);
  f.pair(() => box(0.092, 0.052, 0.008), jacket, 'chest', 0.092, 1.235, 0.139, -0.02, 0.28);
  f.pair(() => box(0.092, 0.012, 0.01), lining, 'chest', 0.092, 1.262, 0.14, -0.02, 0.28);
  f.rigid(box(0.062, 0.014, 0.005, 0.002), AMBER, 'chest', 0.084, 1.335, 0.1335, -0.1, 0.32);
  f.rigid(box(0.05, 0.05, 0.004, 0.002), mat(0x3f5f86, 0.8), 'armL', 0.262, 1.31, -0.006, 0, Math.PI / 2);
  buildHead(f, head, { skin, lips: mat(0x54302a, 0.55), brow: grey, iris: mat(0x2c1a10, 0.3), ...EYES }, 1.35);
  // Cropped hair, going back at the temples; and a beard that is mostly white.
  shell(f, head, grey, (a, v) => {
    const line = 0.325 - 0.04 * bell(Math.abs(a), 0.6, 0.3) + 0.25 * smooth(Math.abs(a), 1.0, 1.9);
    return v < line ? 0.0062 * smooth(line - v, 0, 0.05) : 0;
  }, 0, 0.62, 34);
  shell(f, head, mat(0xb4b0a8, 0.98), (a, v) => {
    const side = Math.abs(a);
    if (side > 1.75) return 0;
    const top = 0.615 + 0.045 * bell(side, 0.45, 0.25) - 0.2 * smooth(side, 0.8, 1.55);
    const lips = bell(side, 0, 0.24) * bell(v, 0.688, 0.017);
    const under = smooth(v, top, top + 0.045) * (1 - smooth(v, 0.93, 1));
    return Math.max(0, 0.0125 * under * (1 - smooth(side, 1.35, 1.75)) - 0.03 * lips);
  }, 0.4, 0.98, 40);
  mugProp(f, mat(0xd8d4cc, 0.5), null);
  return f.geometry();
}

/** Ines Carrow, 38, drive engineer: orange-rust overalls, sleeves up, goggles, and amber tape on everything. */
function carrow(): THREE.BufferGeometry {
  const f = new Flesh();
  const skin = mat(0xc58a66, 0.6);
  const overall = mat(0xa8512a, 0.94);
  const seam = mat(0x7c3a1e, 0.95);
  const tee = mat(0x6d7278, 0.96);
  const hair = mat(0x4a2517, 0.82);
  const leather = mat(0x3a2b20, 0.8);
  const steel = mat(0x8f979f, 0.4, 0.9);
  const b: Build = { shoulder: 0.96, chest: 0.95, waist: 0.9, hip: 1.02, arm: 0.94, leg: 1.02 };
  const head: HeadShape = { w: 0.0745, h: 0.11, d: 0.0945, jaw: 0.33, chin: 0.004 };
  torso(f, tee, b);
  torso(f, overall, { ...b, waist: 0.98 }, 0.009, 0);
  // The bib is open at the neck over the tee: the overall's top is cut back by the collar's own dark.
  arms(f, overall, skin, { ...b, arm: 1.06 }, 1.112, seam);
  legs(f, overall, mat(0x4b3a2c, 0.78), mat(0x15120f, 0.9), { ...b, leg: 1.1 });
  neck(f, skin, 0.94);
  collar(f, overall, 1.45, 0.044, 0.073, 0.62, 0.022);
  f.rigid(box(0.066, 0.12, 0.006), tee, 'chest', 0, 1.4, 0.109, -0.32);
  // A belt of tools, and the roll of tape that hangs from it.
  band(f, leather, 0.995, 0.042, 0.178, 0.13, [['hips', 1]]);
  f.rigid(box(0.046, 0.05, 0.014), steel, 'hips', 0, 0.995, 0.13);
  f.pair(() => box(0.07, 0.095, 0.036), leather, 'hips', 0.142, 0.945, 0.074, 0, 0.9);
  f.pair(() => box(0.074, 0.03, 0.04), seam, 'hips', 0.143, 0.985, 0.075, 0, 0.9);
  f.rigid(new THREE.TorusGeometry(0.033, 0.013, 8, 20), AMBER, 'hips', -0.186, 0.915, 0.006, 0, Math.PI / 2, 0, [1, 1, 1.5]);
  f.rigid(bar(V(0, 0, 0), V(0, 0.15, 0), 0.007), steel, 'hips', 0.13, 0.94, 0.106, 0, 0, -0.1);
  f.rigid(bar(V(0, 0, 0), V(0, 0.1, 0), 0.011), mat(0xb0382c, 0.6), 'hips', 0.152, 0.945, 0.092, 0, 0, -0.16);
  // Pockets, a taped knee, a taped elbow, a rag.
  f.pair(() => box(0.08, 0.072, 0.008), seam, 'chest', 0.082, 1.3, 0.118, -0.06, 0.34);
  f.rigid(box(0.05, 0.022, 0.005, 0.002), AMBER, 'chest', 0.082, 1.345, 0.1235, -0.1, 0.36);
  f.loft([{ y: 0.53, x: 0.097, z: 0.003, rx: 0.071, rz: 0.08, w: [['legL', 0.8], ['shinL', 0.2]] }, { y: 0.455, x: 0.098, z: 0.003, rx: 0.068, rz: 0.077, w: [['legL', 0.25], ['shinL', 0.75]] }], 18, AMBER);
  f.rigid(box(0.06, 0.13, 0.012), mat(0x9a8762, 0.97), 'hips', 0.075, 0.9, -0.135, 0.08, -0.4, 0.08);
  buildHead(f, head, { skin, lips: mat(0xa65a4c, 0.55), brow: hair, iris: mat(0x4d6b3a, 0.3), ...EYES }, 1.05);
  // Hair pulled back hard into a bun, held with tape; and the goggles that live on her forehead.
  shell(f, head, hair, (a, v) => {
    const side = Math.abs(a);
    const line = 0.285 + 0.03 * bell(side, 0, 0.3) + 0.29 * smooth(side, 0.95, 1.75);
    const comb = 0.0014 * Math.sin(a * 26 + v * 5);
    return v < line ? (0.011 + comb) * smooth(line - v, 0, 0.045) : 0;
  }, 0, 0.72, 40);
  f.rigid(new THREE.SphereGeometry(0.043, 18, 14), hair, 'head', 0, 1.724, -0.104, 0, 0, 0, [1.05, 0.95, 0.9]);
  f.rigid(new THREE.TorusGeometry(0.028, 0.009, 8, 22), AMBER, 'head', 0, 1.708, -0.084, 0.75);
  goggles(f, steel, leather, AMBER, 1.729, 0.068);
  mugProp(f, mat(0x2f4a63, 0.6), AMBER);
  return f.geometry();
}

function goggles(f: Flesh, rim: Mat, strap: Mat, lens: Mat, y: number, z: number): void {
  for (const x of [0.029, -0.029]) {
    f.rigid(new THREE.CylinderGeometry(0.0255, 0.024, 0.02, 18), rim, 'head', x, y, z, Math.PI / 2 - 0.62);
    f.rigid(new THREE.CylinderGeometry(0.0205, 0.0205, 0.0215, 16), mat(0x3a2a12, 0.12, 0.2), 'head', x, y + 0.001, z + 0.0012, Math.PI / 2 - 0.62);
    f.rigid(new THREE.TorusGeometry(0.0232, 0.0022, 6, 18), lens, 'head', x, y + 0.0062, z + 0.0082, -0.62);
  }
  f.rigid(box(0.014, 0.008, 0.01, 0.002), rim, 'head', 0, y + 0.003, z + 0.004, -0.62);
  f.sheet(30, 1, (u, v) => {
    const a = 0.55 + (Math.PI * 2 - 1.1) * u;
    const back = smooth(-Math.cos(a), -0.6, 0.9);
    return [Math.sin(a) * 0.0885, y - 0.012 * back + (0.5 - v) * 0.018, -0.006 + Math.cos(a) * 0.102];
  }, strap, 'head', true);
}

/** Dr. Amara Quill, 31, medic and science officer: slim, exact, a black bob, glasses and a teal tunic. */
function quill(): THREE.BufferGeometry {
  const f = new Flesh();
  const skin = mat(0x8d5b3f, 0.58);
  const tunic = mat(0x23686b, 0.88);
  const trim = mat(0x9aa5a5, 0.86);
  const trousers = mat(0x23282f, 0.94);
  const hair = mat(0x100d0e, 0.5);
  const b: Build = { shoulder: 0.89, chest: 0.88, waist: 0.82, hip: 0.94, arm: 0.84, leg: 0.93 };
  const head: HeadShape = { w: 0.0725, h: 0.109, d: 0.0935, jaw: 0.34, chin: 0.003 };
  torso(f, trousers, b);
  torso(f, tunic, b, 0.008, 2);
  // The tunic hangs to the hip, split at the side, with a white edge to the front of it.
  f.loft([
    { y: 1.04, rx: 0.133, rz: 0.098, w: [['hips', 0.5], ['spine', 0.5]] },
    { y: 0.96, rx: 0.166, rz: 0.121, w: [['hips', 1]] },
    { y: 0.86, rx: 0.177, rz: 0.131, w: [['hips', 0.9], ['legL', 0.05], ['legR', 0.05]] },
    { y: 0.852, rx: 0.17, rz: 0.125, w: [['hips', 0.9], ['legL', 0.05], ['legR', 0.05]] },
  ], 26, tunic);
  band(f, trim, 0.862, 0.012, 0.179, 0.133, [['hips', 0.9], ['legL', 0.05], ['legR', 0.05]]);
  arms(f, tunic, skin, { ...b, arm: 0.92 }, 0.905, trim);
  legs(f, trousers, mat(0x2b2f35, 0.6), mat(0x111315, 0.9), b);
  neck(f, skin, 0.86);
  collar(f, trim, 1.452, 0.046, 0.0635, 0.3, 0.004);
  // Its fastening runs down one side; a red cross that is a circle, and a pen.
  strip(f, trim, b, 0.008, 0.05, 0.008, 1.06, 1.445);
  for (let i = 0; i < 4; i++) f.rigid(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 10), trim, 'chest', 0.068, 1.4 - i * 0.062, frontZ(b, 0.008, 0.068, 1.4 - i * 0.062) + 0.001, Math.PI / 2);
  f.rigid(new THREE.TorusGeometry(0.013, 0.0036, 6, 18), mat(0xd9583f, 0.6), 'chest', -0.075, 1.345, 0.106, -0.12, -0.35);
  f.rigid(bar(V(0, 0, 0), V(0, 0.055, 0), 0.0035), AMBER, 'chest', -0.103, 1.29, 0.1, -0.05);
  band(f, mat(0x173f41, 0.9), 1.045, 0.02, 0.137, 0.101, [['hips', 0.5], ['spine', 0.5]]);
  buildHead(f, head, { skin, lips: mat(0x8a4038, 0.5), brow: hair, iris: mat(0x2a1710, 0.3), ...EYES }, 0.85);
  // The bob: a smooth cap, a straight fringe, and two sides that turn in at the jaw.
  shell(f, head, hair, (a, v) => {
    const side = Math.abs(a);
    const line = 0.33 + 0.3 * smooth(side, 0.62, 0.95);
    return v < line ? 0.0145 * smooth(line - v, 0, 0.028) : 0;
  }, 0, 0.66, 38);
  f.sheet(44, 12, (u, v) => {
    const a = 0.86 + (Math.PI * 2 - 1.72) * u;
    const drop = 0.03 - 0.142 * v + 0.012 * Math.cos(a);
    const turn = smooth(v, 0.7, 1);
    const r = 0.0165 + 0.006 * Math.sin(v * Math.PI * 0.8) - 0.012 * turn;
    return [Math.sin(a) * (head.w + r), HEAD.y + drop, HEAD.z - 0.004 + Math.cos(a) * (head.d + r)];
  }, hair, 'head', true);
  // Glasses: thin round frames.
  const wire = mat(0xb9a36a, 0.35, 0.8);
  for (const x of [0.031, -0.031]) f.rigid(new THREE.TorusGeometry(0.0212, 0.0015, 6, 26), wire, 'head', x, 1.6535, 0.0915, -0.05, x > 0 ? 0.12 : -0.12);
  f.rigid(bar(V(-0.0102, 0, 0), V(0.0102, 0, 0), 0.0014), wire, 'head', 0, 1.657, 0.0935);
  f.rigid(bar(V(0.052, 1.658, 0.088), V(0.0745, 1.66, -0.006), 0.0013), wire, 'head');
  f.rigid(bar(V(-0.052, 1.658, 0.088), V(-0.0745, 1.66, -0.006), 0.0013), wire, 'head');
  // The tablet she is always reading, with the signal on it: leaned back, its face to her.
  const [hx, hy, hz] = HELD;
  const lean = -0.72;
  const on = (dx: number, dy: number, dz: number): [number, number, number] => [hx + 0.09 + dx, hy + 0.02 + dy * Math.cos(lean) - dz * Math.sin(lean), hz + 0.02 + dy * Math.sin(lean) + dz * Math.cos(lean)];
  f.rigid(box(0.22, 0.155, 0.012, 0.005), mat(0x1a1d22, 0.6), 'prop', ...on(0, 0, 0), lean);
  f.rigid(box(0.2, 0.136, 0.004, 0.001), mat(0x0a2a2a, 0.3), 'prop', ...on(0, 0, -0.0065), lean);
  for (let i = 0; i < 17; i++) {
    const h = 0.012 + 0.055 * Math.abs(Math.sin(i * 1.3) * Math.cos(i * 0.4));
    f.rigid(new THREE.BoxGeometry(0.0055, h, 0.002), mat(0x58e0b4, 0.4, 0, 0.62), 'prop', ...on(-0.086 + i * 0.0107, 0, -0.0092), lean);
  }
  return f.geometry();
}

/** Teo, the Thrush's navigator: your sibling. A worn freighter's jacket, a scarf, hair tied back. */
function teo(): THREE.BufferGeometry {
  const f = new Flesh();
  const skin = mat(0xb47d59, 0.6);
  const jacket = mat(0x55677a, 0.94);
  const patch = mat(0xc8743a, 0.9);
  const shirt = mat(0x2f3338, 0.96);
  const scarf = mat(0xc79a3e, 0.97);
  const trousers = mat(0x5a5342, 0.96);
  const hair = mat(0x2b1a12, 0.8);
  const b: Build = { shoulder: 1, chest: 0.97, waist: 0.93, hip: 0.97, arm: 0.98, leg: 0.98 };
  const head: HeadShape = { w: 0.0745, h: 0.1115, d: 0.0945, jaw: 0.28, chin: 0.004 };
  torso(f, shirt, b);
  torso(f, jacket, { ...b, waist: 1.03 }, 0.012, 2);
  band(f, jacket, 0.955, 0.055, 0.182, 0.134, [['hips', 1]]);
  arms(f, jacket, skin, { ...b, arm: 1.12 }, 0.905, mat(0x3d4b59, 0.95));
  legs(f, trousers, mat(0x40372d, 0.8), mat(0x14120f, 0.9), { ...b, leg: 1.04 });
  neck(f, skin);
  // The orange yoke of the ARK freighter line, faded, and the Thrush's name over the pocket.
  f.pair(() => box(0.118, 0.016, 0.128, 0.006), patch, 'chest', 0.096, 1.456, -0.006, 0, 0, -0.32);
  f.pair(() => box(0.095, 0.078, 0.008), mat(0x47586a, 0.95), 'chest', 0.09, 1.265, 0.128, -0.03, 0.3);
  f.rigid(box(0.06, 0.016, 0.005, 0.002), patch, 'chest', 0.09, 1.325, 0.1275, -0.08, 0.32);
  strip(f, mat(0x9aa2ab, 0.4, 0.9), { ...b, waist: 1.03 }, 0.012, 0, 0.01, 0.99, 1.44);
  f.rigid(box(0.052, 0.052, 0.005, 0.002), patch, 'armL', 0.244, 1.31, -0.006, 0, Math.PI / 2);
  // A mended elbow, and the scarf: two turns and a tail.
  f.loft([{ y: 1.17, x: -0.198, z: -0.012, rx: 0.054, rz: 0.059, w: [['armR', 0.8], ['foreR', 0.2]] }, { y: 1.09, x: -0.201, z: -0.01, rx: 0.052, rz: 0.056, w: [['armR', 0.15], ['foreR', 0.85]] }], 16, mat(0x7a6a4e, 0.97));
  for (const [y, r, t] of [[1.462, 0.073, 0.024], [1.492, 0.066, 0.021]] as const) f.rigid(new THREE.TorusGeometry(r, t, 9, 26), scarf, 'neck', 0, y, -0.006, Math.PI / 2 - 0.12, 0, 0, [1.08, 1, 1.15]);
  f.sheet(6, 8, (u, v) => [0.045 + (u - 0.5) * (0.075 + 0.015 * v) + 0.012 * v, 1.47 - 0.24 * v, 0.092 + 0.052 * Math.sin(Math.min(1, v * 1.6) * Math.PI * 0.5) + 0.004 * Math.sin(u * 9)], scarf, 'chest', true);
  buildHead(f, head, { skin, lips: mat(0x9b5547, 0.55), brow: hair, iris: mat(0x4f6a72, 0.3), ...EYES }, 1.15);
  shell(f, head, hair, (a, v) => {
    const side = Math.abs(a);
    const line = 0.3 + 0.035 * Math.sin(a * 3 + 0.6) + 0.3 * smooth(side, 0.9, 1.7);
    return v < line ? (0.015 + 0.003 * Math.sin(a * 11 + v * 9)) * smooth(line - v, 0, 0.05) : 0;
  }, 0, 0.74, 36);
  // Tied low at the back, and a lock or two that never stays.
  f.rigid(new THREE.TorusGeometry(0.017, 0.006, 6, 14), patch, 'head', 0, 1.628, -0.108, 0.5);
  f.rigid(cable([V(0, 1.63, -0.104), V(0.006, 1.6, -0.132), V(0.002, 1.55, -0.135), V(-0.006, 1.505, -0.118)], 0.018, 8, 5), hair, 'head');
  for (const [x, r] of [[0.042, 0.9], [-0.03, -0.5], [0.012, 0.35]] as const) f.rigid(cable([V(0, 0, 0), V(r * 0.012, -0.004, 0.018), V(r * 0.026, -0.035, 0.022)], 0.004, 5, 4), hair, 'head', x, 1.728, 0.068);
  mugProp(f, mat(0x8a4a2e, 0.6), null);
  return f.geometry();
}

/** Odile Brask, harbourmaster of Vessek Anchorage: tall, a heavy coat, grey braids. */
function brask(): THREE.BufferGeometry {
  const f = new Flesh();
  const skin = mat(0xcf9f84, 0.62);
  const coat = mat(0x4b4138, 0.96);
  const fur = mat(0x83786a, 1);
  const wool = mat(0x7a3b30, 0.97);
  const hair = mat(0x9a9791, 0.92);
  const leather = mat(0x2a211a, 0.75);
  const brass = mat(0xa6843f, 0.4, 0.9);
  const b: Build = { shoulder: 1.05, chest: 1.05, waist: 1.08, hip: 1.05, arm: 1.05, leg: 1 };
  const head: HeadShape = { w: 0.0755, h: 0.113, d: 0.0945, jaw: 0.26, chin: 0.005 };
  torso(f, wool, b);
  torso(f, coat, { ...b, waist: 1.12 }, 0.018, 3);
  // The coat's skirts, to below the knee, open at the front.
  f.loft([
    { y: 1.05, rx: 0.186, rz: 0.139, w: [['hips', 0.6], ['spine', 0.4]] },
    { y: 0.93, rx: 0.202, rz: 0.158, w: [['hips', 1]] },
    { y: 0.74, rx: 0.226, rz: 0.186, w: [['hips', 0.6], ['legL', 0.2], ['legR', 0.2]] },
    { y: 0.5, rx: 0.246, rz: 0.212, w: [['hips', 0.5], ['legL', 0.25], ['legR', 0.25]] },
    { y: 0.43, rx: 0.25, rz: 0.216, w: [['hips', 0.5], ['legL', 0.25], ['legR', 0.25]] },
    { y: 0.426, rx: 0.23, rz: 0.196, w: [['hips', 0.5], ['legL', 0.25], ['legR', 0.25]] },
  ], 28, coat);
  arms(f, coat, skin, { ...b, arm: 1.3 }, 0.905, fur);
  legs(f, mat(0x2d2b2a, 0.96), leather, mat(0x100d0b, 0.9), b);
  neck(f, skin, 1.02);
  // Fur at the collar, a belt with a harbourmaster's keys, and one row of buttons.
  f.rigid(new THREE.TorusGeometry(0.098, 0.037, 10, 28), fur, 'chest', 0, 1.45, -0.018, Math.PI / 2 - 0.22, 0, 0, [1.18, 1, 0.92]);
  band(f, leather, 1.04, 0.045, 0.192, 0.146, [['hips', 0.6], ['spine', 0.4]]);
  f.rigid(box(0.055, 0.056, 0.014), brass, 'hips', 0, 1.04, 0.148);
  for (let i = 0; i < 4; i++) f.rigid(new THREE.SphereGeometry(0.0105, 10, 8), brass, 'chest', -0.05, 1.37 - i * 0.075, 0.139 + (i === 0 ? -0.016 : 0), 0, 0, 0, [1, 1, 0.55]);
  for (const [dx, r] of [[0, 0.1], [0.018, -0.14], [-0.016, 0.3]] as const) {
    f.rigid(bar(V(0, 0, 0), V(0, -0.062, 0), 0.0035), brass, 'hips', 0.165 + dx, 0.99, 0.092, 0, 0, r);
    f.rigid(new THREE.TorusGeometry(0.0095, 0.0028, 5, 12), brass, 'hips', 0.165 + dx, 0.997, 0.093);
  }
  buildHead(f, head, { skin, lips: mat(0xa0655a, 0.6), brow: hair, iris: mat(0x6d8a96, 0.3), ...EYES }, 1.2);
  shell(f, head, hair, (a, v) => {
    const side = Math.abs(a);
    const line = 0.295 + 0.3 * smooth(side, 0.85, 1.6);
    const part = 1 - 0.55 * bell(a, 0, 0.09);
    return v < line ? 0.0125 * part * smooth(line - v, 0, 0.045) : 0;
  }, 0, 0.74, 36);
  // Two braids down over the front of the shoulders.
  for (const s of [1, -1]) {
    for (let i = 0; i < 15; i++) {
      const k = i / 14;
      const x = s * (0.072 + 0.036 * Math.sin(Math.min(1, k * 1.8) * Math.PI * 0.5));
      const y = 1.612 - 0.36 * k;
      const z = -0.012 + 0.16 * smooth(k, 0.1, 0.62);
      f.rigid(new THREE.SphereGeometry(0.0205 - 0.006 * k, 7, 5), hair, k < 0.3 ? 'head' : 'chest', x + s * 0.0055 * (i % 2 ? 1 : -1), y, z, 0, 0, s * (i % 2 ? 0.5 : -0.5), [0.88, 1.1, 0.8]);
    }
    f.rigid(new THREE.CylinderGeometry(0.0125, 0.0125, 0.02, 10), brass, 'chest', s * 0.108, 1.243, 0.148);
  }
  // A ledger, always.
  const [lx, ly, lz] = HELD;
  f.rigid(box(0.155, 0.2, 0.03, 0.004), leather, 'prop', lx + 0.03, ly + 0.03, lz + 0.03, -0.35);
  f.rigid(box(0.15, 0.186, 0.024, 0.002), mat(0xd8d2c0, 0.95), 'prop', lx + 0.034, ly + 0.03, lz + 0.031, -0.35);
  return f.geometry();
}

/** The people of the Anchorage, three of them and a child: the same body in what they had. */
function dweller(o: { skin: number; coat: number; under: number; legs: number; hair: number; scarf?: number; hood?: boolean; hat?: number; b?: Partial<Build> }): THREE.BufferGeometry {
  const f = new Flesh();
  const skin = mat(o.skin, 0.62);
  const coat = mat(o.coat, 0.97);
  const under = mat(o.under, 0.97);
  const hair = mat(o.hair, 0.9);
  const b: Build = { shoulder: 0.98, chest: 0.98, waist: 1, hip: 1, arm: 1, leg: 1, ...o.b };
  const head: HeadShape = { w: 0.0745, h: 0.111, d: 0.0945, jaw: 0.27, chin: 0.004 };
  torso(f, under, b);
  torso(f, coat, { ...b, waist: b.waist * 1.06 }, 0.015, 2);
  f.loft([
    { y: 1.0, rx: 0.182, rz: 0.135, w: [['hips', 0.9], ['spine', 0.1]] },
    { y: 0.86, rx: 0.194, rz: 0.15, w: [['hips', 1]] },
    { y: 0.76, rx: 0.2, rz: 0.158, w: [['hips', 0.8], ['legL', 0.1], ['legR', 0.1]] },
    { y: 0.755, rx: 0.18, rz: 0.14, w: [['hips', 0.8], ['legL', 0.1], ['legR', 0.1]] },
  ], 24, coat);
  arms(f, coat, skin, { ...b, arm: b.arm * 1.18 }, 0.905, under);
  legs(f, mat(o.legs, 0.97), mat(0x2c251e, 0.85), mat(0x110f0d, 0.9), b);
  neck(f, skin);
  buildHead(f, head, { skin, lips: mat(new THREE.Color(o.skin).multiplyScalar(0.72).getHex(), 0.58), brow: hair, iris: mat(0x3b2a1c, 0.3), ...EYES });
  if (o.scarf !== undefined) f.rigid(new THREE.TorusGeometry(0.074, 0.028, 9, 24), mat(o.scarf, 0.98), 'neck', 0, 1.468, -0.006, Math.PI / 2 - 0.1, 0, 0, [1.08, 1, 1.2]);
  else collar(f, coat, 1.45, 0.06, 0.074, 0.45, 0.02);
  shell(f, head, hair, (a, v) => {
    const side = Math.abs(a);
    const line = 0.3 + 0.32 * smooth(side, 0.85, 1.65);
    return v < line ? 0.012 * smooth(line - v, 0, 0.05) : 0;
  }, 0, 0.74, 30);
  if (o.hat !== undefined) {
    shell(f, head, mat(o.hat, 0.98), (_a, v) => (v < 0.42 ? 0.0215 : 0), 0, 0.44, 28);
    f.sheet(30, 1, (u, v) => {
      const [x, , z] = headPoint(head, u * Math.PI * 2, 0.34, 0.025);
      return [x, HEAD.y + 0.036 + (0.5 - v) * 0.034, z];
    }, mat(o.hat, 0.98), 'head', true);
  }
  if (o.hood) f.rigid(new THREE.TorusGeometry(0.094, 0.034, 10, 26), coat, 'chest', 0, 1.465, -0.034, Math.PI / 2 - 0.35, 0, 0, [1.08, 1.05, 1]);
  mugProp(f, mat(0x6d6a62, 0.6), null);
  return f.geometry();
}

export const LOOKS: Record<PersonId, Look> = {
  you: { scale: 1.0, geometry: () => dweller({ skin: 0xb98563, coat: 0x35506e, under: 0x2a2f36, legs: 0x2b3036, hair: 0x2a1f1a }) },
  mbeki: { scale: 1.035, geometry: mbeki },
  quill: { scale: 0.955, geometry: quill },
  carrow: { scale: 0.965, geometry: carrow },
  teo: { scale: 0.995, geometry: teo },
  brask: { scale: 1.05, geometry: brask },
  dweller1: { scale: 1.01, geometry: () => dweller({ skin: 0x7a4f37, coat: 0x55604a, under: 0x3a3a3c, legs: 0x3b3a36, hair: 0x15110f, hat: 0x8a4a2e }) },
  dweller2: { scale: 0.94, geometry: () => dweller({ skin: 0xd1a183, coat: 0x6b4a3a, under: 0x8a7b5e, legs: 0x2c3138, hair: 0x6b4a2c, scarf: 0x3f6f74, b: { shoulder: 0.9, chest: 0.92, waist: 0.9 } }) },
  dweller3: { scale: 0.98, geometry: () => dweller({ skin: 0xa9724f, coat: 0x3c4654, under: 0x5a5f66, legs: 0x4a4238, hair: 0x8f8c86, hood: true }) },
  child: { scale: 0.66, geometry: () => dweller({ skin: 0xcf9f84, coat: 0xb5673a, under: 0x54606a, legs: 0x3b4048, hair: 0x9a7a52, scarf: 0x7a3b30, b: { shoulder: 0.94, chest: 0.98, waist: 1.02, leg: 1.05 } }) },
};
