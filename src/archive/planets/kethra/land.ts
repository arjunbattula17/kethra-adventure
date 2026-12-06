/**
 * Kethra's land as numbers: where the paths run, how high the ground is, where the stream cuts it
 * and where a person can stand. The scene draws this and the player walks on it, so the picture and
 * the footing cannot disagree. No imports: tools/test-kethra-land.mjs loads it straight into Node.
 *
 * North is -z. The skiff lands in the south; the Cistern Heart stands on the hill at the north end
 * of the same line, so it is in view from the first step.
 */

export interface Site {
  x: number;
  z: number;
  /** Ground height of the flattened clearing. */
  y: number;
  /** Radius of the flat ground. */
  r: number;
}

/** The clearings. The four big ones are where the level's work is; the small ones hold finds. */
export const SITES = {
  landing: { x: 0, z: 46, y: 0.4, r: 8 },
  crossing: { x: 0, z: 6, y: 0.5, r: 9.5 },
  hollow: { x: -44, z: -4, y: -0.6, r: 11 },
  sluice: { x: 43, z: -2, y: 1.4, r: 9.5 },
  heart: { x: 0, z: -52, y: 7.2, r: 13 },
  cache: { x: 24, z: 33.5, y: 1.0, r: 4.5 },
} satisfies Record<string, Site>;

export type SiteName = keyof typeof SITES;

export type PathKind = 'road' | 'trail';

interface PathDef {
  id: string;
  kind: PathKind;
  /** Control points as [x, z, y]: the path passes through each. */
  pts: [number, number, number][];
}

/** Half the walked width of each kind of path. */
export const PATH_HALF_WIDTH: Record<PathKind, number> = { road: 2.1, trail: 0.95 };

/** The Heart's stair: a straight flight on the north road, as wide as the road and a little more. */
export const STAIR = { x: 0, halfWidth: 2.6, zFoot: -12, zHead: -40, yFoot: 0.6, yHead: 7.0, steps: 21 };

const PATHS: PathDef[] = [
  { id: 'south', kind: 'road', pts: [[0, 46, 0.4], [2.5, 36, 0.5], [-1.5, 27.5, 0.35], [-0.6, 22.3, 0.35], [0, 15, 0.4], [0, 6, 0.5]] },
  { id: 'west', kind: 'road', pts: [[0, 6, 0.5], [-10, 4.5, 0.5], [-21, 8, 0.2], [-33, 1, -0.2], [-44, -4, -0.6]] },
  { id: 'east', kind: 'road', pts: [[0, 6, 0.5], [10, 3.5, 0.6], [22, 6.5, 0.9], [33, 1.5, 1.2], [43, -2, 1.4]] },
  {
    id: 'north',
    kind: 'road',
    pts: [[0, 6, 0.5], [0, -4, 0.5], [0, STAIR.zFoot, STAIR.yFoot], [0, STAIR.zHead, STAIR.yHead], [0, -46, 7.2], [0, -52, 7.2]],
  },
  { id: 'cache', kind: 'trail', pts: [[2.5, 36, 0.5], [12, 39, 0.7], [20, 35.5, 0.95], [24, 33.5, 1.0]] },
  { id: 'pond', kind: 'trail', pts: [[-21, 8, 0.2], [-24.5, 16, -0.15], [-25.5, 23.5, -0.5]] },
];

/** The pond the stream ends in, and the pool under the sluice steps it starts from. */
export const POND = { x: -30, z: 31, r: 7.5, waterY: -0.9, depth: 1.3 };
export const POOL = { x: 40.5, z: 7, r: 3.6, waterY: 0.9, depth: 0.7 };

/** The stream, from the pool to the pond, as [x, z, water height]. */
const STREAM: [number, number, number][] = [
  [POOL.x, POOL.z, POOL.waterY],
  [33, 11.5, 0.55],
  [22, 16.5, 0.1],
  [10, 20.5, -0.25],
  [-0.6, 22.3, -0.45],
  [-12, 24.2, -0.62],
  [-22, 27.5, -0.8],
  [POND.x + 5, POND.z - 2, POND.waterY],
];
/** How far the water lies above the stream's bed at its middle. */
export const STREAM_DEPTH = 0.42;
/** Half the width of the stream's flat bed, and where its banks have risen back to the land. */
const STREAM_BED = 1.15;
const STREAM_BANK = 4.4;

/** The bridge that carries the south road over the stream: a low arch along z. */
export const BRIDGE = { x: -0.6, halfWidth: 1.55, z0: 17.6, z1: 27, y: 0.38, rise: 0.82 };

/** The square of world that is modelled. Beyond the rim hills there is only fog. */
export const WORLD = { minX: -98, maxX: 96, minZ: -106, maxZ: 94, cell: 0.5 };

/** How far around a road, a trail, the stream and a clearing the ground can be walked. */
const REACH = { road: 11, trail: 5.5, stream: 5, site: 5, pond: 3 };
/** Past the walkable ground by this much, a bank stops the player. */
const STAND_MARGIN = 0.6;

export interface PathSample {
  x: number;
  z: number;
  y: number;
  /** Unit direction of travel. */
  tx: number;
  tz: number;
  /** Distance along its path, in metres. */
  s: number;
  kind: PathKind;
  path: string;
}

export interface StreamSample {
  x: number;
  z: number;
  /** Height of the water's surface here. */
  y: number;
  tx: number;
  tz: number;
  s: number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A repeatable value in [0, 1) for a lattice point. */
function lattice(ix: number, iz: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [-1, 1]. */
export function noise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = mix(lattice(ix, iz), lattice(ix + 1, iz), sx);
  const b = mix(lattice(ix, iz + 1), lattice(ix + 1, iz + 1), sx);
  return mix(a, b, sz) * 2 - 1;
}

function fbm(x: number, z: number, octaves: number): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, z) * amp;
    norm += amp;
    amp *= 0.5;
    x = x * 2.03 + 17.1;
    z = z * 2.03 - 9.7;
  }
  return sum / norm;
}

/** A curve through `pts`, sampled about every `step` metres. */
function sampleCurve(pts: number[][], step: number): number[][] {
  const out: number[][] = [];
  const at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const span = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(1, Math.round(span / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      // Catmull-Rom for where the curve goes; its height runs straight between the two points, so a
      // flight of steps set between them keeps one slope.
      const point = [0, 1].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3));
      out.push([point[0], point[1], mix(p1[2], p2[2], t)]);
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}

/** Points with their distance to (x, z), found through a coarse grid of buckets. */
class Buckets<T extends { x: number; z: number }> {
  private cells = new Map<number, T[]>();
  private size: number;
  constructor(items: T[], size: number) {
    this.size = size;
    for (const item of items) {
      const key = this.key(Math.floor(item.x / size), Math.floor(item.z / size));
      const cell = this.cells.get(key);
      if (cell) cell.push(item);
      else this.cells.set(key, [item]);
    }
  }
  private key(cx: number, cz: number): number {
    return (cx + 512) * 1024 + (cz + 512);
  }
  /** The nearest item within one bucket's width, or null. */
  nearest(x: number, z: number): { item: T; dist: number } | null {
    const cx = Math.floor(x / this.size);
    const cz = Math.floor(z / this.size);
    let best: T | null = null;
    let bestSq = this.size * this.size;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cell = this.cells.get(this.key(cx + dx, cz + dz));
        if (!cell) continue;
        for (const item of cell) {
          const sq = (item.x - x) * (item.x - x) + (item.z - z) * (item.z - z);
          if (sq < bestSq) {
            bestSq = sq;
            best = item;
          }
        }
      }
    }
    return best ? { item: best, dist: Math.sqrt(bestSq) } : null;
  }
}

export interface Land {
  /** Height of the earth at a point. */
  heightAt(x: number, z: number): number;
  /** Height of what is stood on: the earth, or the bridge's deck or the stair's steps over it. */
  groundAt(x: number, z: number): number;
  /** Whether a person can stand here: inside the valley and out of the pond. */
  canStand(x: number, z: number): boolean;
  /** How far outside the walkable valley a point is, in metres; negative inside it. */
  reachAt(x: number, z: number): number;
  /** 1 on a road or trail, falling to 0 at its edge. */
  pathAt(x: number, z: number): number;
  /** Depth of standing water over a point, or 0. */
  waterDepthAt(x: number, z: number): number;
  /** How steep the earth is: rise over run. */
  slopeAt(x: number, z: number): number;
  paths: PathSample[];
  stream: StreamSample[];
  /** The baked fields, row by row from (minX, minZ), `cols` to a row. */
  cols: number;
  rows: number;
  height: Float32Array;
  path: Float32Array;
  wet: Float32Array;
  reach: Float32Array;
}

/** The whole land, baked once: about 190,000 heights and their masks. */
export function buildLand(): Land {
  const paths: PathSample[] = [];
  for (const def of PATHS) {
    const pts = sampleCurve(def.pts, 0.5);
    let s = 0;
    pts.forEach(([x, z, y], i) => {
      const [nx, nz] = pts[Math.min(i + 1, pts.length - 1)];
      const [px, pz] = pts[Math.max(i - 1, 0)];
      const len = Math.hypot(nx - px, nz - pz) || 1;
      if (i > 0) s += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      paths.push({ x, z, y, tx: (nx - px) / len, tz: (nz - pz) / len, s, kind: def.kind, path: def.id });
    });
  }
  const stream: StreamSample[] = [];
  {
    const pts = sampleCurve(STREAM, 0.5);
    let s = 0;
    pts.forEach(([x, z, y], i) => {
      const [nx, nz] = pts[Math.min(i + 1, pts.length - 1)];
      const [px, pz] = pts[Math.max(i - 1, 0)];
      const len = Math.hypot(nx - px, nz - pz) || 1;
      if (i > 0) s += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      stream.push({ x, z, y, tx: (nx - px) / len, tz: (nz - pz) / len, s });
    });
  }
  const pathBuckets = new Buckets(paths, 8);
  const streamBuckets = new Buckets(stream, 8);
  const sites = Object.values(SITES) as Site[];

  // How far outside the valley each point is, on a coarse grid: the distances run to 40 m, past
  // what the buckets cover, and the rim's shape needs no more detail than this.
  const COARSE = 4;
  const ccols = Math.ceil((WORLD.maxX - WORLD.minX) / COARSE) + 1;
  const crows = Math.ceil((WORLD.maxZ - WORLD.minZ) / COARSE) + 1;
  const coarse = new Float32Array(ccols * crows);
  for (let j = 0; j < crows; j++) {
    for (let i = 0; i < ccols; i++) {
      const x = WORLD.minX + i * COARSE;
      const z = WORLD.minZ + j * COARSE;
      let d = Infinity;
      for (let k = 0; k < paths.length; k += 2) d = Math.min(d, Math.hypot(paths[k].x - x, paths[k].z - z) - REACH[paths[k].kind]);
      for (let k = 0; k < stream.length; k += 2) d = Math.min(d, Math.hypot(stream[k].x - x, stream[k].z - z) - REACH.stream);
      for (const site of sites) d = Math.min(d, Math.hypot(site.x - x, site.z - z) - site.r - REACH.site);
      d = Math.min(d, Math.hypot(POND.x - x, POND.z - z) - POND.r - REACH.pond);
      coarse[j * ccols + i] = d;
    }
  }
  const coarseAt = (x: number, z: number) => {
    const fx = Math.min(ccols - 1.001, Math.max(0, (x - WORLD.minX) / COARSE));
    const fz = Math.min(crows - 1.001, Math.max(0, (z - WORLD.minZ) / COARSE));
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const tx = fx - i;
    const tz = fz - j;
    const a = mix(coarse[j * ccols + i], coarse[j * ccols + i + 1], tx);
    const b = mix(coarse[(j + 1) * ccols + i], coarse[(j + 1) * ccols + i + 1], tx);
    // A ragged edge, so the valley's outline is not a row of arcs.
    return mix(a, b, tz) + noise(x * 0.09, z * 0.09) * 1.6;
  };

  const cols = Math.round((WORLD.maxX - WORLD.minX) / WORLD.cell) + 1;
  const rows = Math.round((WORLD.maxZ - WORLD.minZ) / WORLD.cell) + 1;
  const height = new Float32Array(cols * rows);
  const path = new Float32Array(cols * rows);
  const wet = new Float32Array(cols * rows);
  const reach = new Float32Array(cols * rows);

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = WORLD.minX + i * WORLD.cell;
      const z = WORLD.minZ + j * WORLD.cell;
      const d = coarseAt(x, z);

      // The hill the Heart stands on, and the land's own slow roll.
      const hill = 7.4 * smooth(-8, -42, z) * Math.exp(-((x / 44) ** 2));
      const macro = hill + 0.9 * noise(x * 0.017 + 3.1, z * 0.017 - 1.7);
      const detail = 0.6 * fbm(x * 0.055, z * 0.055, 3) + 0.1 * noise(x * 0.33, z * 0.33);
      let h = macro + detail * (0.3 + 0.7 * smooth(-7, 3, d));
      // The rim: a bank at the valley's edge, then hills climbing into the fog.
      if (d > 0) {
        const ridges = 1 - Math.abs(noise(x * 0.045 + 40, z * 0.045 + 12));
        h += 2.3 * smooth(0, 3.2, d) + 15 * smooth(2, 34, d) ** 1.25 + ridges * 3.4 * smooth(3, 16, d);
      }

      for (const site of sites) {
        const t = 1 - smooth(site.r * 0.8, site.r + 7, Math.hypot(site.x - x, site.z - z));
        if (t > 0) h = mix(h, site.y, t);
      }

      const near = pathBuckets.nearest(x, z);
      let onPath = 0;
      if (near) {
        const hw = PATH_HALF_WIDTH[near.item.kind];
        const reachOut = near.item.kind === 'road' ? 5.5 : 2.6;
        h = mix(h, near.item.y, 1 - smooth(hw, hw + reachOut, near.dist));
        onPath = (1 - smooth(hw - 0.35, hw + 0.45, near.dist)) * (near.item.kind === 'road' ? 1 : 0.72);
      }

      // Under the stair and its channels the earth is cut away, so none of it shows through the steps.
      h -= 0.75 * smooth(STAIR.halfWidth + 2.3, STAIR.halfWidth + 1.5, Math.abs(x - STAIR.x)) * smooth(STAIR.zFoot - 0.1, STAIR.zFoot - 0.9, z) * smooth(STAIR.zHead + 0.02, STAIR.zHead + 0.3, z);

      const brook = streamBuckets.nearest(x, z);
      let wetness = 0;
      if (brook) {
        const t = 1 - smooth(STREAM_BED, STREAM_BANK, brook.dist);
        h = mix(h, brook.item.y - STREAM_DEPTH, t);
        wetness = 1 - smooth(STREAM_BED + 0.2, STREAM_BANK + 0.4, brook.dist);
      }
      for (const basin of [POND, POOL]) {
        const dp = Math.hypot(basin.x - x, basin.z - z) + noise(x * 0.21, z * 0.21) * 0.7;
        if (dp < basin.r + 3) {
          const bowl = basin.waterY - basin.depth * (1 - (Math.min(dp, basin.r) / basin.r) ** 2) + 0.22 * smooth(basin.r - 1.2, basin.r + 1.5, dp);
          h = mix(h, bowl, 1 - smooth(basin.r * 0.72, basin.r + 3, dp));
          wetness = Math.max(wetness, 1 - smooth(basin.r - 0.5, basin.r + 2.2, dp));
        }
      }

      const k = j * cols + i;
      height[k] = h;
      path[k] = onPath;
      wet[k] = wetness;
      reach[k] = d;
    }
  }

  const field = (data: Float32Array) => (x: number, z: number) => {
    const fx = Math.min(cols - 1.001, Math.max(0, (x - WORLD.minX) / WORLD.cell));
    const fz = Math.min(rows - 1.001, Math.max(0, (z - WORLD.minZ) / WORLD.cell));
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const tx = fx - i;
    const tz = fz - j;
    const a = mix(data[j * cols + i], data[j * cols + i + 1], tx);
    const b = mix(data[(j + 1) * cols + i], data[(j + 1) * cols + i + 1], tx);
    return mix(a, b, tz);
  };
  const heightAt = field(height);
  const reachAt = field(reach);
  const pathAt = field(path);

  const waterDepthAt = (x: number, z: number) => {
    let depth = 0;
    for (const basin of [POND, POOL]) {
      if (Math.hypot(basin.x - x, basin.z - z) < basin.r + 3) depth = Math.max(depth, basin.waterY - heightAt(x, z));
    }
    const brook = streamBuckets.nearest(x, z);
    if (brook && brook.dist < STREAM_BANK) depth = Math.max(depth, brook.item.y - heightAt(x, z));
    return Math.max(0, depth);
  };

  const stairRise = (STAIR.yHead - STAIR.yFoot) / STAIR.steps;
  const stairTread = (STAIR.zFoot - STAIR.zHead) / STAIR.steps;
  const groundAt = (x: number, z: number) => {
    const earth = heightAt(x, z);
    if (Math.abs(x - BRIDGE.x) < BRIDGE.halfWidth && z > BRIDGE.z0 && z < BRIDGE.z1) {
      const u = (z - BRIDGE.z0) / (BRIDGE.z1 - BRIDGE.z0);
      return Math.max(earth, BRIDGE.y + BRIDGE.rise * Math.sin(Math.PI * u));
    }
    if (Math.abs(x - STAIR.x) < STAIR.halfWidth && z < STAIR.zFoot && z > STAIR.zHead) {
      return STAIR.yFoot + stairRise * Math.ceil((STAIR.zFoot - z) / stairTread);
    }
    return earth;
  };

  return {
    heightAt,
    groundAt,
    reachAt,
    pathAt,
    waterDepthAt,
    canStand: (x, z) => reachAt(x, z) < STAND_MARGIN && Math.hypot(POND.x - x, POND.z - z) > POND.r - 1.4,
    slopeAt: (x, z) => Math.hypot(heightAt(x + 0.6, z) - heightAt(x - 0.6, z), heightAt(x, z + 0.6) - heightAt(x, z - 0.6)) / 1.2,
    paths,
    stream,
    cols,
    rows,
    height,
    path,
    wet,
    reach,
  };
}
