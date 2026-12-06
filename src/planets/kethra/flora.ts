import * as THREE from 'three';
import type { QualityTier } from '../../core/PostProcessing';
import { applyPbr } from '../../core/TextureLibrary';
import { getPointSprite } from '../../galaxy/spaceDressing';
import { loadProp } from './props';
import { noise, WORLD } from './land';
import type { Land } from './land';
import type { GroveLight } from './groveLight';
import { addWake } from './wake';
import { surface, tintByLuminance, seeded } from './materials';

/** Kethra's living light, and the dim green its leaves hold before the Heart wakes. */
const SEA_GREEN = 0x5cd1b0;
const LEAF_DIM = new THREE.Color(0x1d3a2e);
const LEAF_WAKE = new THREE.Color(0x3fae78);

/** A circle of ground that nothing may be planted on: a clearing's paving, a station, the skiff. */
export interface KeepClear {
  x: number;
  z: number;
  r: number;
}

export interface Flora {
  group: THREE.Group;
  /** What the player walks into: trunks and boulders. */
  colliders: THREE.Box3[];
  /** 0 to 1: how bright the canopy's lantern pods hang. */
  setPods(level: number): void;
  /** `eye` is where the camera is: small growth too far from it to be seen is not drawn. */
  update(time: number, eye: THREE.Vector3): void;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

function place(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, sx: number, sy = sx, sz = sx, tilt = 0): void {
  mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(tilt, yaw, tilt * 0.6)), _s.set(sx, sy, sz)));
}

/** A box around a round thing standing at (x, z), for the player's collision. */
function boxAround(x: number, z: number, half: number, y0: number, y1: number): THREE.Box3 {
  return new THREE.Box3(new THREE.Vector3(x - half, y0, z - half), new THREE.Vector3(x + half, y1, z + half));
}

/** Tries random spots until `count` are accepted; `accept` returns false or how far apart to keep them. */
function scatter(rand: () => number, count: number, tries: number, accept: (x: number, z: number) => number | false): { x: number; z: number }[] {
  const out: { x: number; z: number; gap: number }[] = [];
  for (let t = 0; t < tries && out.length < count; t++) {
    const x = WORLD.minX + rand() * (WORLD.maxX - WORLD.minX);
    const z = WORLD.minZ + rand() * (WORLD.maxZ - WORLD.minZ);
    const gap = accept(x, z);
    if (gap === false) continue;
    if (gap > 0 && out.some((o) => Math.hypot(o.x - x, o.z - z) < Math.max(gap, o.gap))) continue;
    out.push({ x, z, gap });
  }
  return out;
}

// --- Cells ----------------------------------------------------------------------------------------

/** The side of a cell of small growth, in metres. */
const CELL = 36;

interface Cell {
  mesh: THREE.InstancedMesh;
  x: number;
  z: number;
  /** Past this distance from the eye the cell is not drawn. */
  range: number;
}

/**
 * Plants `items` as instanced meshes, one to each square cell of ground that holds any. A whole
 * valley of grass in one mesh is drawn whole every frame, wherever the eye is; in cells, the ones
 * behind the camera are skipped by the renderer and the ones lost in the fog by `range`.
 */
function plantInCells<T extends { x: number; z: number }>(
  geos: THREE.BufferGeometry[],
  mat: THREE.Material,
  items: T[],
  range: number,
  set: (mesh: THREE.InstancedMesh, i: number, item: T) => void,
  group: THREE.Group,
  cells: Cell[],
  shadows: { cast: boolean; receive: boolean },
): void {
  const byCell = new Map<string, T[]>();
  for (const item of items) {
    const key = `${Math.floor(item.x / CELL)},${Math.floor(item.z / CELL)}`;
    const list = byCell.get(key);
    if (list) list.push(item);
    else byCell.set(key, [item]);
  }
  let n = 0;
  for (const [key, list] of byCell) {
    const [cx, cz] = key.split(',').map(Number);
    // One shape to a cell: neighbouring cells differ, and a cell is one draw.
    const mesh = new THREE.InstancedMesh(geos[n++ % geos.length], mat, list.length);
    list.forEach((item, i) => set(mesh, i, item));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = shadows.cast;
    mesh.receiveShadow = shadows.receive;
    group.add(mesh);
    cells.push({ mesh, x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL, range: range + CELL * 0.71 });
  }
}

// --- The great trees ------------------------------------------------------------------------------

const TRUNK_HEIGHT = 40;

/**
 * One of the great trees' trunks: buttressed at the foot, where the roots stand out as fins, and
 * nearly a column above. It starts below the ground so it can stand on a slope. The canopy descent
 * (canopy/scenery.ts) stands the same trees round its clearing, at the height it falls through.
 */
export function trunkGeometry(rand: () => number, height = TRUNK_HEIGHT): THREE.BufferGeometry {
  const RADIAL = 26;
  const RINGS = 15;
  const phases = [rand() * 6.28, rand() * 6.28, rand() * 6.28];
  const lean = [rand() * 6.28, 0.5 + rand() * 0.9];
  const positions: number[] = [];
  const uvs: number[] = [];
  for (let j = 0; j <= RINGS; j++) {
    const t = j / RINGS;
    const y = -2 + (height + 2) * t ** 2.1;
    const up = Math.max(0, y);
    const r = (1.05 - 0.3 * t) + 2.5 * Math.exp(-up / 2.1) + 0.3 * Math.exp(-up / 9);
    const flare = 0.8 * Math.exp(-up / 4.5) + 0.05;
    const cx = Math.cos(lean[0]) * lean[1] * t * t * 2.2;
    const cz = Math.sin(lean[0]) * lean[1] * t * t * 2.2;
    for (let i = 0; i <= RADIAL; i++) {
      const a = (i / RADIAL) * Math.PI * 2;
      const lobes = 1 + flare * (0.26 * Math.cos(5 * a + phases[0]) + 0.13 * Math.cos(7 * a + phases[1]) + 0.05 * Math.cos(11 * a + phases[2]));
      positions.push(cx + Math.cos(a) * r * lobes, y, cz + Math.sin(a) * r * lobes);
      uvs.push((i / RADIAL) * 5, y / 3.4);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < RINGS; j++) {
    for (let i = 0; i < RADIAL; i++) {
      const a = j * (RADIAL + 1) + i;
      const b = a + 1;
      const c = a + RADIAL + 1;
      const d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // The seam's two columns are the same points: give them one normal, or a line shows up the trunk.
  const normal = geo.getAttribute('normal');
  for (let j = 0; j <= RINGS; j++) {
    const a = j * (RADIAL + 1);
    const b = a + RADIAL;
    const nx = normal.getX(a) + normal.getX(b);
    const ny = normal.getY(a) + normal.getY(b);
    const nz = normal.getZ(a) + normal.getZ(b);
    const len = Math.hypot(nx, ny, nz) || 1;
    normal.setXYZ(a, nx / len, ny / len, nz / len);
    normal.setXYZ(b, nx / len, ny / len, nz / len);
  }
  return geo;
}

/** A ball pushed about by noise: a mass of leaves seen from below, or with `flat`, a boulder. */
export function lumpGeometry(rand: () => number, detail: number, rough: number, flat = false): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.getAttribute('position');
  const ox = rand() * 80;
  const oz = rand() * 80;
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i);
    const n = noise(_p.x * 1.15 + ox, _p.z * 1.15 + _p.y * 1.7 + oz) + 0.42 * noise(_p.x * 2.9 + ox, _p.y * 2.9 + _p.z * 2.1 + oz);
    _p.multiplyScalar(1 + rough * n);
    if (flat) _p.y = Math.max(_p.y, -0.42) * 0.82;
    pos.setXYZ(i, _p.x, _p.y, _p.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// --- Small growth ---------------------------------------------------------------------------------

/** Adds the four attributes a leaf shape is made of. */
function leafGeometry(positions: number[], colors: number[], normals: number[], sway: number[], index: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1));
  geo.setIndex(index);
  return geo;
}

/** A tuft of grass: thin blades fanned from one root, darker at the foot, with `aSway` rising to the tips. */
function tuftGeometry(rand: () => number, blades: number, height: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const sway: number[] = [];
  const index: number[] = [];
  const SEGS = 2;
  for (let b = 0; b < blades; b++) {
    const a = rand() * Math.PI * 2;
    const root = rand() * 0.17;
    const h = height * (0.55 + rand() * 0.6);
    const lean = 0.12 + rand() * 0.36;
    const w = 0.013 + rand() * 0.013;
    const shade = 0.75 + rand() * 0.5;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const base = positions.length / 3;
    for (let k = 0; k <= SEGS; k++) {
      const t = k / SEGS;
      const out = root + lean * h * t * t;
      const half = w * (1 - t * 0.9);
      for (const side of [-1, 1]) {
        positions.push(dx * out - dz * half * side, h * t, dz * out + dx * half * side);
        colors.push((0.018 + 0.085 * t) * shade, (0.045 + 0.21 * t) * shade, (0.03 + 0.12 * t) * shade);
        normals.push(dx * 0.35, 0.94, dz * 0.35);
        sway.push(t * t);
      }
    }
    for (let k = 0; k < SEGS; k++) {
      const o = base + k * 2;
      index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
  }
  return leafGeometry(positions, colors, normals, sway, index);
}

/** A fern: arched fronds from one crown, each a tapering leaf folded along its spine. */
function fernGeometry(rand: () => number): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const sway: number[] = [];
  const index: number[] = [];
  const FRONDS = 7;
  const SEGS = 4;
  for (let f = 0; f < FRONDS; f++) {
    const a = (f / FRONDS) * Math.PI * 2 + rand() * 0.5;
    const len = 0.8 + rand() * 0.55;
    const arch = 0.42 + rand() * 0.25;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const base = positions.length / 3;
    for (let k = 0; k <= SEGS; k++) {
      const t = k / SEGS;
      const out = len * t;
      const up = arch * Math.sin(t * Math.PI * 0.82) + 0.05;
      const half = 0.1 * Math.sin(Math.min(1, t * 1.25 + 0.08) * Math.PI) ** 0.7;
      const shade = 0.8 + rand() * 0.3;
      // Spine, then the two edges a little lower: a shallow V along the frond.
      positions.push(dx * out, up, dz * out);
      positions.push(dx * out - dz * half, up - half * 0.35, dz * out + dx * half);
      positions.push(dx * out + dz * half, up - half * 0.35, dz * out - dx * half);
      for (let v = 0; v < 3; v++) {
        colors.push((0.03 + 0.07 * t) * shade, (0.085 + 0.2 * t) * shade, (0.06 + 0.13 * t) * shade);
        normals.push(dx * 0.3, 0.95, dz * 0.3);
        sway.push(t * t * 0.6);
      }
    }
    for (let k = 0; k < SEGS; k++) {
      const o = base + k * 3;
      index.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 5);
    }
  }
  return leafGeometry(positions, colors, normals, sway, index);
}

/** The time the grass and ferns sway by. */
const wind = { uGroveWind: { value: 0 } };

/** Leaves that take their colour from each vertex and lean with the wind by `aSway`. */
function leafMaterial(light: GroveLight): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.78, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, wind);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSway;\nuniform float uGroveWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 swayAt = instanceMatrix[3].xz;
        #else
          vec2 swayAt = vec2(0.0);
        #endif
        float gust = sin(uGroveWind * 0.9 + swayAt.x * 0.21 + swayAt.y * 0.17) + 0.5 * sin(uGroveWind * 2.3 + swayAt.x * 0.63 - swayAt.y * 0.4);
        transformed.x += aSway * gust * 0.075;
        transformed.z += aSway * gust * 0.05;`,
      );
  };
  mat.customProgramCacheKey = () => 'kethra-leaf';
  light.patch(mat);
  addWake(mat, new THREE.Color(SEA_GREEN).multiplyScalar(0.035), 0.5);
  return mat;
}

/** A glowing cap on a short stem, drawn as one lathe: the cap bright, the stem dark, by vertex colour. */
function capGeometry(): THREE.BufferGeometry {
  const profile = [
    [0.0, 0.2], [0.07, 0.195], [0.14, 0.16], [0.17, 0.11], [0.15, 0.085], [0.05, 0.09], [0.035, 0.08], [0.03, 0.0],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(profile, 8);
  const pos = geo.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const cap = THREE.MathUtils.smoothstep(pos.getY(i), 0.07, 0.12);
    colors.push(0.05 + cap * 0.95, 0.05 + cap * 0.95, 0.05 + cap * 0.95);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

/** A lantern lily: a bowed stalk with a glowing bulb hanging from its tip, as two geometries. */
function lilyGeometry(): { stalk: THREE.BufferGeometry; bulb: THREE.BufferGeometry } {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 0.95, 0), new THREE.Vector3(0.36, 0.86, 0));
  const stalk = new THREE.TubeGeometry(curve, 6, 0.014, 4);
  const bulb = new THREE.SphereGeometry(0.052, 8, 6);
  bulb.scale(1, 1.35, 1);
  bulb.translate(0.36, 0.76, 0);
  return { stalk, bulb };
}

/** How many of each thing a tier plants. */
const COUNTS: Record<QualityTier, { grass: number; ferns: number; thickets: number; trunks: number; clumps: number; saplings: number; motes: number; lilies: number; caps: number; pebbles: number }> = {
  low: { grass: 2400, ferns: 130, thickets: 200, trunks: 32, clumps: 5, saplings: 0, motes: 140, lilies: 55, caps: 80, pebbles: 40 },
  medium: { grass: 6000, ferns: 300, thickets: 400, trunks: 46, clumps: 7, saplings: 8, motes: 300, lilies: 85, caps: 140, pebbles: 80 },
  high: { grass: 11000, ferns: 480, thickets: 620, trunks: 58, clumps: 8, saplings: 12, motes: 520, lilies: 110, caps: 200, pebbles: 120 },
};

/** How far off small growth is still drawn, in metres: past it the fog has it. */
const SIGHT = { grass: 58, ferns: 82, glow: 110 };

/** Where the one tree that matters stands: the lantern tree over the Root Hollow. */
export const LANTERN_TREE = { x: -53.5, z: -7.5, scale: 1.7 };

export async function buildFlora(land: Land, light: GroveLight, tier: QualityTier, keepClear: KeepClear[]): Promise<Flora> {
  const rand = seeded(90210);
  const n = COUNTS[tier];
  const group = new THREE.Group();
  group.name = 'flora';
  const colliders: THREE.Box3[] = [];
  const cells: Cell[] = [];
  const clear = (x: number, z: number, pad = 0) => keepClear.every((k) => Math.hypot(k.x - x, k.z - z) > k.r + pad);
  /** Drawn whole, from anywhere: a few big things that are in most views. */
  const whole = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, cast: boolean) => {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };

  // ---- The great trees: a ring of them on the valley's walls, and the lantern tree.
  const bark = new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 1 });
  applyPbr(bark, 'bark_willow');
  light.patch(bark, true);
  addWake(bark, new THREE.Color(SEA_GREEN).multiplyScalar(0.012), 0.35);
  const trunkSpots = scatter(rand, n.trunks, 6000, (x, z) => {
    const d = land.reachAt(x, z);
    if (d < -6.5 || d > 34) return false;
    if (land.pathAt(x, z) > 0 || land.waterDepthAt(x, z) > 0 || !clear(x, z, 5)) return false;
    // Not on the line from the landing to the Heart: that view is the level's compass.
    if (Math.abs(x) < 9 && z < 40) return false;
    return d < 2 ? 14 : 9;
  }).map((spot) => ({ ...spot, scale: 0.8 + rand() * 0.55, yaw: rand() * Math.PI * 2 }));
  trunkSpots.push({ ...LANTERN_TREE, yaw: 1.1 });
  [trunkGeometry(rand), trunkGeometry(rand)].forEach((geo, variant) => {
    const mine = trunkSpots.filter((_, i) => i % 2 === variant);
    const mesh = whole(geo, bark, mine.length, true);
    mine.forEach((t, i) => place(mesh, i, t.x, land.heightAt(t.x, t.z), t.z, t.yaw, t.scale));
  });
  for (const t of trunkSpots) {
    if (land.reachAt(t.x, t.z) < 3) colliders.push(boxAround(t.x, t.z, 1.75 * t.scale, -5, 30));
  }

  // ---- The canopy: each great tree's crown, high overhead, with lantern pods hanging under it.
  const leaves = new THREE.MeshStandardMaterial({ color: 0x0c2119, roughness: 1, emissive: LEAF_DIM, emissiveIntensity: 0.32 });
  // Awake, the canopy is still a dark roof with lights hung under it: only its undersides warm a little.
  addWake(leaves, LEAF_WAKE.clone().multiplyScalar(0.055), 0.5);
  const crowns: { x: number; y: number; z: number; size: number }[] = [];
  const pods: THREE.Vector3[] = [];
  for (const t of trunkSpots) {
    const top = land.heightAt(t.x, t.z) + TRUNK_HEIGHT * t.scale * 0.8;
    for (let c = 0; c < n.clumps; c++) {
      const a = rand() * Math.PI * 2;
      const out = c === 0 ? 0 : (4 + rand() * 12) * t.scale;
      const size = (5 + rand() * 4.5) * t.scale;
      const x = t.x + Math.cos(a) * out;
      const z = t.z + Math.sin(a) * out;
      const y = top - out * 0.22 + (rand() - 0.5) * 4;
      crowns.push({ x, y, z, size });
      const hang = rand() < 0.6 ? 1 + Math.floor(rand() * 2) : 0;
      for (let h = 0; h < hang; h++) pods.push(new THREE.Vector3(x + (rand() - 0.5) * size, y - size * 0.3 - 1.5 - rand() * 5, z + (rand() - 0.5) * size));
    }
  }
  [lumpGeometry(rand, 1, 0.3), lumpGeometry(rand, 1, 0.3)].forEach((geo, variant) => {
    const mine = crowns.filter((_, i) => i % 2 === variant);
    const mesh = whole(geo, leaves, mine.length, true);
    mesh.receiveShadow = false;
    mine.forEach((c, i) => place(mesh, i, c.x, c.y, c.z, rand() * 6.28, c.size, c.size * (0.3 + rand() * 0.16), c.size * (0.8 + rand() * 0.4)));
  });

  const podGeo = new THREE.LatheGeometry([[0, -0.36], [0.13, -0.24], [0.2, -0.02], [0.14, 0.2], [0.04, 0.34], [0, 0.36]].map(([r, y]) => new THREE.Vector2(r, y)), 6);
  const podMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const podMesh = whole(podGeo, podMat, pods.length, false);
  podMesh.receiveShadow = false;
  const warm = new THREE.Color(0xffc98a);
  const teal = new THREE.Color(0x66e0c8);
  const threads: number[] = [];
  pods.forEach((p, i) => {
    place(podMesh, i, p.x, p.y, p.z, 0, 1.25);
    podMesh.setColorAt(i, (rand() < 0.35 ? warm : teal).clone().multiplyScalar(1.5));
    threads.push(p.x, p.y + 0.4, p.z, p.x, p.y + 4.5, p.z);
  });
  const threadMesh = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(threads, 3)),
    new THREE.LineBasicMaterial({ color: 0x16302a, transparent: true, opacity: 0.7 }),
  );
  threadMesh.frustumCulled = false;
  const haloMat = new THREE.PointsMaterial({ map: getPointSprite(), color: 0xa8f0dc, size: 3.4, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const halos = new THREE.Points(new THREE.BufferGeometry().setFromPoints(pods), haloMat);
  halos.frustumCulled = false;
  group.add(threadMesh, halos);

  // ---- Understory: the photographed trees, a few to a clearing.
  if (n.saplings > 0) {
    const spots = scatter(rand, n.saplings, 3000, (x, z) => {
      if (land.reachAt(x, z) > -2.5 || land.pathAt(x, z) > 0 || land.waterDepthAt(x, z) > 0) return false;
      const near = Math.min(...land.paths.map((p) => Math.hypot(p.x - x, p.z - z)));
      if (near < 5.5 || near > 12 || !clear(x, z, 4)) return false;
      return 9;
    });
    const prims = await loadProp('tree_small');
    const leafPrim = prims[prims.length - 1];
    const scales = spots.map(() => 1 + rand() * 0.55);
    const yaws = spots.map(() => rand() * Math.PI * 2);
    for (const { geometry, material } of prims) {
      const mesh = whole(geometry, material, spots.length, true);
      spots.forEach((s, i) => place(mesh, i, s.x, land.heightAt(s.x, s.z) - 0.05, s.z, yaws[i], scales[i]));
    }
    for (const { material } of prims.slice(0, -1)) {
      tintByLuminance(material, 0x6f5c50, 2.2);
      light.patch(material, true);
    }
    leafPrim.material.emissive = LEAF_DIM.clone();
    leafPrim.material.emissiveIntensity = 0.28;
    tintByLuminance(leafPrim.material, 0x3f7f68, 1.5);
    light.patch(leafPrim.material);
    addWake(leafPrim.material, LEAF_WAKE.clone().multiplyScalar(0.1), 1.0);
    spots.forEach((s, i) => colliders.push(boxAround(s.x, s.z, 0.28 * scales[i], -5, 12)));
  }

  // ---- Boulders: big ones on the banks and by the water, pebbles along the stream.
  const stone = surface({ texture: 'mossy_rock', scale: 0.21, tint: 0xa9b6b2, moss: 0.85, lite: tier === 'low' });
  light.patch(stone, true);
  addWake(stone, new THREE.Color(SEA_GREEN).multiplyScalar(0.018), 0.5);
  const big = scatter(rand, 26, 4000, (x, z) => {
    const d = land.reachAt(x, z);
    if (d < -3.5 || d > 7) return false;
    if (land.pathAt(x, z) > 0 || !clear(x, z, 4)) return false;
    return 7;
  }).map((s) => ({ ...s, r: 0.9 + rand() * 1.5 }));
  const small = scatter(rand, n.pebbles, 6000, (x, z) => {
    if (land.reachAt(x, z) > 1 || land.pathAt(x, z) > 0.2 || !clear(x, z, 1)) return false;
    const byWater = land.waterDepthAt(x, z) > 0 || land.waterDepthAt(x + 1.5, z) > 0 || land.waterDepthAt(x, z + 1.5) > 0;
    return byWater || rand() < 0.12 ? 0.9 : false;
  }).map((s) => ({ ...s, r: 0.14 + rand() * 0.42 }));
  const setRock = (mesh: THREE.InstancedMesh, i: number, r: { x: number; z: number; r: number }) =>
    place(mesh, i, r.x, land.heightAt(r.x, r.z) + r.r * 0.12, r.z, rand() * 6.28, r.r * (0.85 + rand() * 0.4), r.r * (0.6 + rand() * 0.35), r.r * (0.85 + rand() * 0.4), (rand() - 0.5) * 0.3);
  [lumpGeometry(rand, 2, 0.3, true), lumpGeometry(rand, 2, 0.3, true)].forEach((geo, variant) => {
    const mine = big.filter((_, i) => i % 2 === variant);
    const mesh = whole(geo, stone, mine.length, true);
    mine.forEach((r, i) => setRock(mesh, i, r));
  });
  plantInCells([lumpGeometry(rand, 1, 0.26, true)], stone, small, SIGHT.ferns, setRock, group, cells, { cast: false, receive: true });
  for (const r of big) {
    if (land.reachAt(r.x, r.z) < 1.5) colliders.push(boxAround(r.x, r.z, r.r * 0.72, -5, land.heightAt(r.x, r.z) + r.r * 0.75));
  }

  // ---- Grass and ferns.
  const leaf = leafMaterial(light);
  const meadow = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.07 + 11, z * 0.07 - 5);
  const grassSpots = scatter(rand, n.grass, n.grass * 12, (x, z) => {
    if (land.reachAt(x, z) > 5 || land.pathAt(x, z) > 0.1 || land.waterDepthAt(x, z) > 0.02 || !clear(x, z)) return false;
    return rand() < 0.15 + 0.85 * meadow(x, z) ** 1.6 ? 0 : false;
  });
  plantInCells(
    [tuftGeometry(rand, 6, 0.5), tuftGeometry(rand, 6, 0.62), tuftGeometry(rand, 6, 0.42)],
    leaf,
    grassSpots,
    SIGHT.grass,
    (mesh, i, g) => {
      const s = 0.7 + rand() * 0.55 + meadow(g.x, g.z) * 0.4;
      place(mesh, i, g.x, land.heightAt(g.x, g.z) - 0.02, g.z, rand() * 6.28, s, s * (0.8 + rand() * 0.5), s);
    },
    group,
    cells,
    { cast: false, receive: true },
  );
  const fernSpots = scatter(rand, n.ferns, n.ferns * 30, (x, z) => {
    const d = land.reachAt(x, z);
    if (d > 9 || land.pathAt(x, z) > 0.05 || land.waterDepthAt(x, z) > 0.02 || !clear(x, z, 0.5)) return false;
    // Thick along the banks and round the great trees, thin in the open.
    const edge = THREE.MathUtils.smoothstep(d, -6, -1);
    const byTrunk = trunkSpots.some((t) => Math.hypot(t.x - x, t.z - z) < 5.5 * t.scale);
    return rand() < 0.08 + 0.75 * edge || byTrunk ? 0.8 : false;
  }).map((spot) => ({ ...spot, tall: false }));
  // Tall fern in thickets over the banks and the rim's hills, which would otherwise be bare earth.
  const thicketSpots = scatter(rand, n.thickets, 16000, (x, z) => {
    const d = land.reachAt(x, z);
    if (d < -1 || d > 40 || !clear(x, z, 2)) return false;
    return rand() < 0.3 + 0.7 * THREE.MathUtils.smoothstep(d, 0, 7) ? 1.5 : false;
  }).map((spot) => ({ ...spot, tall: true }));
  plantInCells(
    [fernGeometry(rand), fernGeometry(rand)],
    leaf,
    [...fernSpots, ...thicketSpots],
    SIGHT.ferns,
    (mesh, i, f) => {
      const s = f.tall ? 1.9 + rand() * 1.7 : 0.8 + rand() * 0.9;
      place(mesh, i, f.x, land.heightAt(f.x, f.z) - 0.03, f.z, rand() * 6.28, s, s * (f.tall ? 0.85 : 1), s);
    },
    group,
    cells,
    { cast: false, receive: true },
  );

  // ---- What glows: lantern lilies along the roads' edges and in the open, caps round the trees.
  const lilySpots: { x: number; z: number; colour: number }[] = [];
  const roads = land.paths.filter((p) => p.kind === 'road');
  for (let i = 6; i < roads.length - 4; i += 9 + Math.floor(rand() * 6)) {
    const p = roads[i];
    const side = rand() < 0.5 ? -1 : 1;
    const off = 3.1 + rand() * 1.6;
    const x = p.x - p.tz * off * side + (rand() - 0.5);
    const z = p.z + p.tx * off * side + (rand() - 0.5);
    if (!clear(x, z, 0.6) || land.waterDepthAt(x, z) > 0 || land.pathAt(x, z) > 0.05) continue;
    lilySpots.push({ x, z, colour: SEA_GREEN });
  }
  for (const s of scatter(rand, n.lilies - lilySpots.length, 5000, (x, z) => {
    if (land.reachAt(x, z) > 2 || land.pathAt(x, z) > 0.05 || land.waterDepthAt(x, z) > 0 || !clear(x, z, 0.6)) return false;
    return 5.5;
  })) {
    const wetBank = land.waterDepthAt(s.x + 2, s.z) > 0 || land.waterDepthAt(s.x - 2, s.z) > 0 || land.waterDepthAt(s.x, s.z + 2) > 0 || land.waterDepthAt(s.x, s.z - 2) > 0;
    lilySpots.push({ x: s.x, z: s.z, colour: wetBank ? 0x74c4ff : rand() < 0.2 ? 0x9be8a8 : SEA_GREEN });
  }
  // Two lilies to a spot, a tall one and a short one beside it.
  const lilies = lilySpots.flatMap((s) => [0, 1].map((k) => ({ x: s.x + (k ? (rand() - 0.5) * 0.9 : 0), z: s.z + (k ? (rand() - 0.5) * 0.9 : 0), colour: s.colour, yaw: rand() * 6.28, scale: (k ? 0.55 : 0.85) + rand() * 0.45 })));
  for (const s of lilySpots) light.addGlow({ x: s.x, z: s.z, radius: 3.4, colour: s.colour, strength: 0.42 });
  const lily = lilyGeometry();
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0x1c3a2c, roughness: 0.8 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const tint = new THREE.Color();
  const setLily = (mesh: THREE.InstancedMesh, i: number, l: (typeof lilies)[number]) => place(mesh, i, l.x, land.heightAt(l.x, l.z) - 0.03, l.z, l.yaw, l.scale);
  plantInCells([lily.stalk], stalkMat, lilies, SIGHT.glow, setLily, group, cells, { cast: false, receive: false });
  plantInCells(
    [lily.bulb],
    bulbMat,
    lilies,
    SIGHT.glow,
    (mesh, i, l) => {
      setLily(mesh, i, l);
      mesh.setColorAt(i, tint.set(l.colour).multiplyScalar(1.15));
    },
    group,
    cells,
    { cast: false, receive: false },
  );

  const capMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x24403a, roughness: 0.5 });
  // The cap's own vertex colour is its glow: bright cap, dark stem.
  capMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.2, 0.86, 0.72) * vColor.r * vColor.r * 1.15;');
  };
  capMat.customProgramCacheKey = () => 'kethra-cap';
  const capSpots: { x: number; z: number; s: number }[] = [];
  const hosts = [...trunkSpots.filter((t) => land.reachAt(t.x, t.z) < 6).map((t) => ({ x: t.x, z: t.z, r: 2.6 * t.scale })), ...big.map((b) => ({ x: b.x, z: b.z, r: b.r * 0.95 }))];
  for (let i = 0; capSpots.length < n.caps && i < 4000; i++) {
    const host = hosts[Math.floor(rand() * hosts.length)];
    if (!host) break;
    const a = rand() * Math.PI * 2;
    const cx = host.x + Math.cos(a) * (host.r + rand() * 0.8);
    const cz = host.z + Math.sin(a) * (host.r + rand() * 0.8);
    if (land.pathAt(cx, cz) > 0.05 || land.waterDepthAt(cx, cz) > 0 || !clear(cx, cz, 0.3)) continue;
    const cluster = 3 + Math.floor(rand() * 4);
    for (let c = 0; c < cluster && capSpots.length < n.caps; c++) capSpots.push({ x: cx + (rand() - 0.5) * 0.8, z: cz + (rand() - 0.5) * 0.8, s: 0.6 + rand() * 1.3 });
    light.addGlow({ x: cx, z: cz, radius: 2.1, colour: 0x4fd9c0, strength: 0.34 });
  }
  plantInCells(
    [capGeometry()],
    capMat,
    capSpots,
    SIGHT.glow,
    (mesh, i, c) => place(mesh, i, c.x, land.heightAt(c.x, c.z) - 0.01, c.z, rand() * 6.28, c.s, c.s * (0.8 + rand() * 0.6), c.s, (rand() - 0.5) * 0.25),
    group,
    cells,
    { cast: false, receive: false },
  );

  // ---- Motes: slow lights adrift over the valley floor.
  const motePos = new Float32Array(n.motes * 3);
  const moteSeed = new Float32Array(n.motes * 3);
  for (let i = 0; i < n.motes; i++) {
    let x = 0;
    let z = 0;
    for (let tries = 0; tries < 30; tries++) {
      x = WORLD.minX + rand() * (WORLD.maxX - WORLD.minX);
      z = WORLD.minZ + rand() * (WORLD.maxZ - WORLD.minZ);
      if (land.reachAt(x, z) < 6) break;
    }
    motePos.set([x, land.heightAt(x, z) + 0.4 + rand() ** 1.6 * 7, z], i * 3);
    moteSeed.set([rand() * 6.28, 0.3 + rand() * 0.7, rand()], i * 3);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 3));
  const moteMat = new THREE.ShaderMaterial({
    uniforms: { uTime: wind.uGroveWind, uSprite: { value: getPointSprite() }, uScale: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 aSeed; uniform float uTime; uniform float uScale; varying float vGlow; varying float vTone;
      void main() {
        vec3 p = position;
        float t = uTime * aSeed.y;
        p.x += sin(t * 0.31 + aSeed.x) * 1.4 + sin(t * 0.83 + aSeed.x * 2.7) * 0.35;
        p.y += sin(t * 0.47 + aSeed.x * 1.9) * 0.55;
        p.z += cos(t * 0.27 + aSeed.x * 0.7) * 1.4;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.55 + 0.45 * sin(t * 1.7 + aSeed.x * 5.0);
        vGlow = tw * smoothstep(60.0, 22.0, -mv.z);
        vTone = aSeed.z;
        gl_PointSize = min(uScale * 26.0, uScale * (0.9 + aSeed.z) * 110.0 / max(1.0, -mv.z));
      }`,
    fragmentShader: `uniform sampler2D uSprite; varying float vGlow; varying float vTone;
      void main() {
        float a = texture2D(uSprite, gl_PointCoord).a;
        vec3 c = mix(vec3(0.42, 1.0, 0.8), vec3(1.0, 0.86, 0.58), step(0.8, vTone));
        gl_FragColor = vec4(c * a * vGlow * 0.9, 1.0);
      }`,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  group.add(motes);

  const podBase = new THREE.Color(0xffffff);
  return {
    group,
    colliders,
    setPods(level) {
      podMat.color.copy(podBase).multiplyScalar(0.16 + 0.84 * level);
      haloMat.opacity = 0.06 + 0.3 * level;
    },
    update(time, eye) {
      wind.uGroveWind.value = time;
      moteMat.uniforms.uScale.value = window.innerHeight / 900;
      for (const cell of cells) cell.mesh.visible = Math.hypot(cell.x - eye.x, cell.z - eye.z) < cell.range;
    },
  };
}
