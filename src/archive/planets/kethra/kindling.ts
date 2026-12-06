import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { QualityTier } from '../../core/PostProcessing';
import { damp } from '../../motion';
import { BRIDGE, POOL, SITES, STAIR } from './land';
import type { Land, PathSample } from './land';
import type { GroveLight } from './groveLight';
import type { KeepClear } from './flora';
import { addWake } from './wake';
import { surface, seeded } from './materials';
import { GLYPH_COLOUR, strokeGlyph } from './glyphs';
import { HEART_AT, STATIONS, STELES } from './places';
import type { StationId, SteleId } from './places';
import { getPointSprite } from '../../galaxy/spaceDressing';
import { RAYCAST_ONLY_LAYER } from '../../player/InteractionSystem';
import type { Glyph } from './glyphs';

/**
 * What the Kindling built in the grove: the paved roads and their lamps, the crossing, the bridge, the
 * stair, the three machines the level's tasks mend, and the Cistern Heart. Their shape language is
 * the lore's (docs/DESIGN.md): circles, arcs and water-worn curves, no right angles where one can be
 * avoided. Everything is cut from two materials, grey lichened stone and green bronze, and lit by
 * glass that glows in one of the four signs' colours.
 */

/** Kethra's living light (docs/DESIGN.md, palette): the colour of a lamp that carries no sign. */
const LAMP_GREEN = 0x7fe6c4;

/** Which sign each road's lamps and pavers carry: the sign of the work at its far end. */
const ROAD_GLYPH: Record<string, Glyph> = { south: 'ring', west: 'leaf', east: 'wave', north: 'sun' };

export interface Station {
  /** What the player aims at and walks up to. */
  anchor: THREE.Object3D;
  /** The sign that turns over it while it needs mending. */
  mark: THREE.Object3D;
  /** Shows the machine mended. */
  setDone(done: boolean): void;
}

export interface Heart {
  root: THREE.Group;
  /** 0 asleep, 1 awake. Eased by update. */
  setAwake(awake: boolean): void;
  /** Brightens the core a little: the light and the water have reached it and it is listening. */
  setListening(on: boolean): void;
  /** Flares one of the three vanes, as a note of the Rite sounds. */
  flare(index: number): void;
  update(dt: number, time: number): void;
}

export interface Kindling {
  group: THREE.Group;
  colliders: THREE.Box3[];
  keepClear: KeepClear[];
  stations: Record<StationId, Station>;
  heart: Heart;
  /** The standing stones, to be read. */
  steles: Record<SteleId, THREE.Object3D>;
  /** The sluice steps' basins, top first: where each one's water lies. */
  cascade: { x: number; y: number; z: number }[];
  /** 0 to 1: how far up the stair's channels the water has climbed. */
  setChannels(front: number): void;
  update(dt: number, time: number): void;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Merges shapes made different ways into one: none keeps its texture coordinates, which the stone doesn't use. */
function fuse(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const plain = parts.map((part) => {
    const g = part.index ? part.toNonIndexed() : part;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    return g;
  });
  const merged = mergeGeometries(plain, false)!;
  for (const g of [...parts, ...plain]) g.dispose();
  return merged;
}

/**
 * Draws everything cut from one material as one mesh. The stonework is built piece by piece (a slab,
 * a hoop, a plinth), which is how it is easiest to describe and a draw call apiece to show; none of
 * it moves, so once it is all in place every piece is baked where it stands and joined to the others
 * of its material. Pieces that cast no shadow (paving, flat on the ground) stay a mesh of their own.
 */
function mergeStatics(root: THREE.Group, materials: THREE.Material[]): void {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const found = new Map<string, { material: THREE.Material; cast: boolean; parts: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh || mesh.children.length > 0) return;
    const index = materials.indexOf(mesh.material as THREE.Material);
    if (index === -1) return;
    const key = `${index}|${mesh.castShadow}`;
    let entry = found.get(key);
    if (!entry) found.set(key, (entry = { material: materials[index], cast: mesh.castShadow, parts: [], meshes: [] }));
    const baked = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    for (const name of Object.keys(baked.attributes)) if (name !== 'position' && name !== 'normal') baked.deleteAttribute(name);
    baked.applyMatrix4(_m.multiplyMatrices(inverse, mesh.matrixWorld));
    entry.parts.push(baked);
    entry.meshes.push(mesh);
  });
  for (const entry of found.values()) {
    const merged = new THREE.Mesh(mergeGeometries(entry.parts, false)!, entry.material);
    merged.castShadow = entry.cast;
    merged.receiveShadow = true;
    root.add(merged);
    for (const part of entry.parts) part.dispose();
    for (const mesh of entry.meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }
}

const AIM = new THREE.MeshBasicMaterial({ visible: false });

/**
 * Something to aim at where the drawn stone has been merged into the grove's one stone mesh: a box
 * the size of the thing, on the layer only the interaction ray looks at (InteractionSystem.ts).
 */
function aimBox(parent: THREE.Object3D, width: number, height: number, depth: number): void {
  const target = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), AIM);
  target.position.y = height / 2;
  target.layers.set(RAYCAST_ONLY_LAYER);
  parent.add(target);
}

function lathe(profile: [number, number][], segments = 40): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

/** A paving slab that is a piece of a ring: from radius r0 to r1, between two angles, `h` thick, edges chamfered. */
function ringSlab(r0: number, r1: number, a0: number, a1: number, h: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r1, a0, a1, false);
  shape.absarc(0, 0, r0, a1, a0, true);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h - 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.025, bevelSegments: 1, curveSegments: 8 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0.025, 0);
  return geo;
}

function at<T extends THREE.BufferGeometry>(geo: T, x: number, y: number, z: number, yaw = 0, sx = 1, sy = sx, sz = sx): T {
  geo.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, yaw, 0)), _s.set(sx, sy, sz)));
  return geo;
}

/** The yaw that turns an object's own +z toward a direction on the ground. */
const yawTo = (dx: number, dz: number) => Math.atan2(dx, dz);

/** A sign drawn white on black, for glass that adds its light to what is behind it. */
function glyphTexture(glyph: Glyph, ring = true): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#fff';
  if (ring) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.45, 0, Math.PI * 2);
    ctx.stroke();
  }
  strokeGlyph(ctx, glyph, size / 2, size / 2, size * (ring ? 0.6 : 0.86), ring ? 8 : 7);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Kindling writing, white on black: rows of small signs made of arcs, rings, strokes and dots. It
 * says nothing; what a stone says is shown when it is read.
 */
function scriptTexture(seed: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  const rand = seeded(seed);
  for (let row = 0; row < 11; row++) {
    const y = 18 + row * 21;
    for (let col = 0; col < 6; col++) {
      // Lines end ragged, and a few signs are worn away.
      if ((col === 5 && rand() < 0.5) || rand() < 0.08) continue;
      const x = 16 + col * 19;
      const kind = Math.floor(rand() * 5);
      ctx.beginPath();
      if (kind === 0) ctx.arc(x, y, 6, 0, Math.PI * 2);
      else if (kind === 1) ctx.arc(x, y, 6, rand() * 6.28, rand() * 6.28 + 3.6);
      else if (kind === 2) {
        ctx.moveTo(x - 5, y + 6);
        ctx.quadraticCurveTo(x, y - 9, x + 5, y + 6);
      } else if (kind === 3) {
        ctx.moveTo(x, y - 7);
        ctx.lineTo(x, y + 7);
        ctx.moveTo(x - 4, y);
        ctx.arc(x, y, 4, Math.PI, 0);
      } else {
        ctx.arc(x, y, 6, Math.PI * 0.15, Math.PI * 0.85);
      }
      ctx.stroke();
      if (rand() < 0.4) {
        ctx.beginPath();
        ctx.arc(x + (rand() - 0.5) * 6, y + (rand() - 0.5) * 6, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface GlowOptions {
  colour?: number;
  map?: THREE.Texture;
  /** Whether the light follows the road lamps (dim until the roots are mended) or is its own. */
  lamps?: boolean;
  /** Added over what is behind it (a mark on a surface, a beam) rather than drawn solid. */
  additive?: boolean;
  /** Each instance has its own colour, in an `aTint` attribute. */
  tinted?: boolean;
  /** Shaded as a lit vessel: brightest where it faces the eye, darker at its edges. */
  glass?: boolean;
  gain?: number;
}

/**
 * Glass that makes light: the lamps' lanterns, the signs on the pavers, the stations' markers. It
 * is not lit by anything and ignores the fog, so a lamp is a point to walk toward from across the
 * valley. `uLevel` is each one's own dimmer.
 */
function glow(light: GroveLight, opts: GlowOptions): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uGroveLampLevel: light.uniforms.uGroveLampLevel,
      uGroveLampOrigin: light.uniforms.uGroveLampOrigin,
      uGroveLampFront: light.uniforms.uGroveLampFront,
      uTint: { value: new THREE.Color(opts.colour ?? 0xffffff) },
      uMap: { value: opts.map ?? null },
      uLevel: { value: 1 },
      uGain: { value: opts.gain ?? 1.6 },
    },
    defines: { ...(opts.map ? { GLOW_MAP: '' } : {}), ...(opts.lamps ? { GLOW_LAMPS: '' } : {}), ...(opts.tinted ? { GLOW_TINTED: '' } : {}), ...(opts.glass ? { GLOW_GLASS: '' } : {}) },
    vertexShader: `
      uniform vec2 uGroveLampLevel; uniform vec2 uGroveLampOrigin; uniform float uGroveLampFront;
      uniform vec3 uTint; uniform float uLevel; uniform float uGain;
      #ifdef GLOW_TINTED
        attribute vec3 aTint;
      #endif
      varying vec3 vGlow; varying vec2 vGlowUv; varying float vGlowFace;
      void main() {
        vec3 facing = normal;
        #ifdef USE_INSTANCING
          facing = mat3(instanceMatrix) * facing;
        #endif
        vGlowFace = abs(normalize(normalMatrix * facing).z);
        vec4 world = vec4(position, 1.0);
        vec4 origin = vec4(0.0, 0.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          world = instanceMatrix * world;
          origin = instanceMatrix * origin;
        #endif
        world = modelMatrix * world;
        origin = modelMatrix * origin;
        float level = uLevel;
        #ifdef GLOW_LAMPS
          float lit = 1.0 - smoothstep(uGroveLampFront - 4.0, uGroveLampFront, distance(origin.xz, uGroveLampOrigin));
          level *= uGroveLampLevel.x + uGroveLampLevel.y * lit;
        #endif
        vGlow = uTint * level * uGain;
        #ifdef GLOW_TINTED
          vGlow *= aTint;
        #endif
        vGlowUv = uv;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vGlow; varying vec2 vGlowUv; varying float vGlowFace;
      void main() {
        vec3 c = vGlow;
        #ifdef GLOW_GLASS
          c *= 0.3 + 1.1 * pow(clamp(vGlowFace, 0.0, 1.0), 1.7);
        #endif
        #ifdef GLOW_MAP
          c *= texture2D(uMap, vGlowUv).r;
        #endif
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  if (opts.additive) {
    mat.transparent = true;
    mat.depthWrite = false;
    mat.blending = THREE.AdditiveBlending;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    mat.polygonOffsetUnits = -2;
  }
  return mat;
}

/** Per-instance colours for a `tinted` glow. */
function tintAttribute(colours: number[]): THREE.InstancedBufferAttribute {
  const c = new THREE.Color();
  const data = new Float32Array(colours.length * 3);
  colours.forEach((hex, i) => c.set(hex).toArray(data, i * 3));
  return new THREE.InstancedBufferAttribute(data, 3);
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, places: THREE.Matrix4[], shadows = true): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, places.length);
  places.forEach((place, i) => mesh.setMatrixAt(i, place));
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  mesh.frustumCulled = false;
  return mesh;
}

/** The window's height in pixels, which sizes the lamps' halos. */
const haloHeight = { value: 900 };

const matrix = (x: number, y: number, z: number, yaw = 0, sx = 1, sy = sx, sz = sx, tilt = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, tilt * 0.5)), new THREE.Vector3(sx, sy, sz));

export function buildKindling(land: Land, light: GroveLight, tier: QualityTier): Kindling {
  const rand = seeded(1150);
  const group = new THREE.Group();
  group.name = 'kindling';
  const colliders: THREE.Box3[] = [];
  const keepClear: KeepClear[] = [];
  const lite = tier === 'low';
  const ground = (x: number, z: number) => land.heightAt(x, z);
  const box = (x: number, z: number, hx: number, hz: number, y0: number, y1: number) => colliders.push(new THREE.Box3(new THREE.Vector3(x - hx, y0, z - hz), new THREE.Vector3(x + hx, y1, z + hz)));

  const stone = surface({ texture: 'lichen_rock', scale: 0.34, tint: 0xb4beba, moss: 0.5, lite });
  light.patch(stone, true);
  addWake(stone, new THREE.Color(0x5cd1b0).multiplyScalar(0.02), 0.5);
  /** Paving lies in the pools' light at full strength: it is the ground. */
  const paving = surface({ texture: 'lichen_rock', scale: 0.34, tint: 0xc6d0cb, moss: 0.4, lite });
  light.patch(paving);
  addWake(paving, new THREE.Color(0x5cd1b0).multiplyScalar(0.03), 0.6);
  // Green bronze: the lichen stone's mottling, tinted, reads as a patina; a plate texture reads as a factory floor.
  const bronze = surface({ texture: 'lichen_rock', scale: 0.8, tint: 0x7fc4ac, roughness: 0.62, metalness: 0.35, lite });
  light.patch(bronze, true);
  addWake(bronze, new THREE.Color(0x5cd1b0).multiplyScalar(0.02), 0.5);

  const solid = (geo: THREE.BufferGeometry, mat: THREE.Material = stone) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // ------------------------------------------------------------------------------- roads
  const roads = land.paths.filter((p) => p.kind === 'road');
  const onStair = (p: { x: number; z: number }) => Math.abs(p.x - STAIR.x) < 4 && p.z < STAIR.zFoot + 0.5 && p.z > STAIR.zHead - 0.5;
  const onBridge = (p: { x: number; z: number }) => Math.abs(p.x - BRIDGE.x) < 3 && p.z > BRIDGE.z0 - 0.6 && p.z < BRIDGE.z1 + 0.6;
  const inSite = (p: { x: number; z: number }, pad: number) =>
    [SITES.crossing, SITES.landing].some((s) => Math.hypot(s.x - p.x, s.z - p.z) < s.r * 0.8 + pad) || Math.hypot(HEART_AT.x - p.x, HEART_AT.z - p.z) < 7.5;

  // Pavers: a line of broad round stones down the middle of each road, smaller ones set beside them.
  const pavers: THREE.Matrix4[] = [];
  const signs: Record<Glyph, THREE.Matrix4[]> = { wave: [], sun: [], leaf: [], ring: [] };
  const lampPlaces: { p: PathSample; side: number }[] = [];
  let since = 0;
  let sinceSign = 5;
  let sinceLamp = 4;
  let lampSide = 1;
  let last: PathSample | null = null;
  for (const p of roads) {
    const step = last && last.path === p.path ? Math.hypot(p.x - last.x, p.z - last.z) : 0;
    if (!last || last.path !== p.path) {
      since = 0;
      sinceSign = 5;
      sinceLamp = 4;
    }
    last = p;
    since += step;
    sinceSign += step;
    sinceLamp += step;
    if (onStair(p) || onBridge(p) || inSite(p, 0)) continue;
    if (sinceLamp >= 11) {
      sinceLamp = 0;
      lampSide = -lampSide;
      lampPlaces.push({ p, side: lampSide });
    }
    if (since < 1.45) continue;
    since = 0;
    const big = sinceSign >= 9.5;
    if (big) sinceSign = 0;
    const jx = (rand() - 0.5) * 0.3;
    const r = big ? 0.98 : 0.56 + rand() * 0.16;
    const x = p.x - p.tz * jx;
    const z = p.z + p.tx * jx;
    pavers.push(matrix(x, ground(x, z) - 0.025, z, rand() * 6.28, r * (0.92 + rand() * 0.16), 1, r * (0.92 + rand() * 0.16), (rand() - 0.5) * 0.03));
    if (big) signs[ROAD_GLYPH[p.path]].push(matrix(x, ground(x, z) + 0.052, z, yawTo(p.tx, p.tz), 0.74));
    for (const side of [-1, 1]) {
      if (rand() < 0.2) continue;
      const off = 1.05 + rand() * 0.55;
      const along = (rand() - 0.5) * 0.9;
      const sx = p.x - p.tz * off * side + p.tx * along;
      const sz = p.z + p.tx * off * side + p.tz * along;
      const sr = 0.3 + rand() * 0.2;
      pavers.push(matrix(sx, ground(sx, sz) - 0.035, sz, rand() * 6.28, sr * (0.85 + rand() * 0.3), 1, sr * (0.85 + rand() * 0.3), (rand() - 0.5) * 0.05));
    }
  }
  group.add(instanced(new THREE.CylinderGeometry(1, 1.05, 0.14, lite ? 9 : 14), paving, pavers));
  const signGeo = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
  (Object.keys(signs) as Glyph[]).forEach((glyph) => {
    if (!signs[glyph].length) return;
    group.add(instanced(signGeo, glow(light, { colour: GLYPH_COLOUR[glyph].hex, map: glyphTexture(glyph), lamps: true, additive: true, gain: 0.9 }), signs[glyph], false));
  });

  // Lamps: a bronze crook leaning over the road from a stone foot, a glass lantern hanging from its tip.
  const lampFoot = lathe([[0, 0], [0.36, 0], [0.38, 0.1], [0.27, 0.17], [0.19, 0.5], [0.11, 0.62], [0, 0.62]], 16);
  const crook = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(0, 1.7, -0.06), new THREE.Vector3(0, 2.7, 0.08), new THREE.Vector3(0, 3.08, 0.46),
    new THREE.Vector3(0, 3.0, 0.84), new THREE.Vector3(0, 2.76, 0.92),
  ]);
  const lampStem = fuse([
    new THREE.TubeGeometry(crook, lite ? 12 : 20, 0.042, lite ? 5 : 6),
    at(new THREE.ConeGeometry(0.16, 0.14, 10), 0, 2.62, 0.92),
    at(new THREE.TorusGeometry(0.06, 0.014, 5, 10), 0, 2.72, 0.92),
  ]);
  const lampGlass = at(lathe([[0, 0], [0.1, 0.07], [0.15, 0.24], [0.13, 0.4], [0.06, 0.5], [0, 0.52]], 12), 0, 2.06, 0.92);
  const lampAt = (x: number, z: number, yaw: number, colour: number, strength = 0.85, radius = 8.5) => {
    const y = ground(x, z) - 0.05;
    footPlaces.push(matrix(x, y, z, yaw));
    lampColours.push(colour);
    light.addLamp({ x: x + Math.sin(yaw) * 0.9, z: z + Math.cos(yaw) * 0.9, radius, colour, strength });
    box(x, z, 0.24, 0.24, y - 1, y + 2);
  };
  const footPlaces: THREE.Matrix4[] = [];
  const lampColours: number[] = [];
  for (const { p, side } of lampPlaces) {
    const x = p.x - p.tz * 2.95 * side;
    const z = p.z + p.tx * 2.95 * side;
    lampAt(x, z, yawTo(p.tz * side, -p.tx * side), p.path === 'south' ? LAMP_GREEN : GLYPH_COLOUR[ROAD_GLYPH[p.path]].hex);
  }

  // ------------------------------------------------------------------------------- crossing
  {
    const c = SITES.crossing;
    const top = c.y;
    const rings: [number, number, number][] = [[1.55, 3.1, 9], [3.2, 5.0, 14], [5.1, 6.9, 19], [7.0, 8.3, 24]];
    const slabs: THREE.BufferGeometry[] = [at(new THREE.CylinderGeometry(1.45, 1.5, 0.3, 32), 0, top - 0.11, 0)];
    rings.forEach(([r0, r1, count], ring) => {
      const turn = rand() * 6.28;
      for (let i = 0; i < count; i++) {
        // The outer ring has lost stones; the grass has them now.
        if (ring === 3 && rand() < 0.3) continue;
        const a0 = turn + (i / count) * Math.PI * 2 + 0.012;
        const a1 = turn + ((i + 1) / count) * Math.PI * 2 - 0.012;
        slabs.push(at(ringSlab(r0, r1, a0, a1, 0.3), 0, top - 0.27 + (rand() - 0.5) * 0.03 - (ring === 3 ? 0.03 : 0), 0));
      }
    });
    const dais = solid(at(fuse(slabs), c.x, 0, c.z), paving);
    dais.castShadow = false;

    // The waymark: a stone drum with a bowl of water in it, and over it three bronze hoops, one
    // leaning toward each road, each with that road's sign hanging in it.
    const drum = fuse([
      lathe([[0, 0], [1.25, 0], [1.3, 0.16], [1.12, 0.24], [1.0, 0.62], [1.08, 0.72], [1.1, 0.86], [0.92, 0.9], [0.8, 0.74], [0, 0.7]], 40),
    ]);
    solid(at(drum, c.x, top, c.z));
    box(c.x, c.z, 1.05, 1.05, top - 1, top + 1.2);
    const bowl = new THREE.Mesh(new THREE.CircleGeometry(0.84, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x06141a, roughness: 0.08, metalness: 0.4 }));
    bowl.position.set(c.x, top + 0.8, c.z);
    group.add(bowl);
    const hoops: THREE.BufferGeometry[] = [];
    for (const turn of [0, Math.PI / 3, -Math.PI / 3]) hoops.push(at(new THREE.TorusGeometry(1.5, 0.045, 8, 56), c.x, top + 2.42, c.z, turn));
    hoops.push(at(new THREE.TorusGeometry(1.5, 0.045, 8, 56).rotateX(Math.PI / 2), c.x, top + 2.42, c.z));
    hoops.push(at(new THREE.CylinderGeometry(0.05, 0.07, 1.0, 8), c.x, top + 0.9 + 0.36, c.z));
    // Each sign hangs on the side of its own road, and faces both ways along the road from the landing.
    const ways: [Glyph, number, number, number, number][] = [['leaf', -2.15, 2.3, -1, -0.12], ['wave', 2.15, 2.3, 1, -0.12], ['sun', 0, 4.35, 0, -1]];
    for (const [glyph, offX, up, dx, dz] of ways) {
      const medalMat = glow(light, { colour: GLYPH_COLOUR[glyph].hex, map: glyphTexture(glyph), gain: 1.9 });
      for (const turn of [0, Math.PI]) {
        const medal = new THREE.Mesh(new THREE.CircleGeometry(0.46, 28), medalMat);
        medal.position.set(c.x + offX, top + up, c.z);
        medal.rotation.y = turn;
        group.add(medal);
      }
      hoops.push(at(new THREE.TorusGeometry(0.5, 0.035, 6, 32), c.x + offX, top + up, c.z));
      const yaw = yawTo(dx, dz);
      light.addGlow({ x: c.x + Math.sin(yaw) * 4.2, z: c.z + Math.cos(yaw) * 4.2, radius: 6, colour: GLYPH_COLOUR[glyph].hex, strength: 0.6 });
    }
    solid(fuse(hoops), bronze);
    keepClear.push({ x: c.x, z: c.z, r: 8.6 });
  }

  // ------------------------------------------------------------------------------- landing
  {
    const c = SITES.landing;
    const slabs: THREE.BufferGeometry[] = [at(new THREE.CylinderGeometry(1.8, 1.85, 0.3, 32), 0, c.y - 0.12, 0)];
    const rings: [number, number, number][] = [[1.9, 3.5, 11], [3.6, 5.2, 16]];
    rings.forEach(([r0, r1, count], ring) => {
      const turn = rand() * 6.28;
      for (let i = 0; i < count; i++) {
        if (ring === 1 && rand() < 0.22) continue;
        slabs.push(at(ringSlab(r0, r1, turn + (i / count) * Math.PI * 2 + 0.014, turn + ((i + 1) / count) * Math.PI * 2 - 0.014, 0.3), 0, c.y - 0.27 + (rand() - 0.5) * 0.03, 0));
      }
    });
    solid(at(fuse(slabs), c.x + 3.4, 0, c.z + 1), paving).castShadow = false;
    keepClear.push({ x: c.x + 3.4, z: c.z + 1, r: 5.6 }, { x: c.x, z: c.z - 3, r: 2.2 });
    lampAt(c.x - 4.4, c.z - 5.2, yawTo(1, 0.2), LAMP_GREEN, 0.9, 9);
  }

  // ------------------------------------------------------------------------------- bridge
  {
    const parts: THREE.BufferGeometry[] = [];
    const SEGS = 12;
    const len = BRIDGE.z1 - BRIDGE.z0;
    for (let i = 0; i < SEGS; i++) {
      const u0 = i / SEGS;
      const u1 = (i + 1) / SEGS;
      const y0 = BRIDGE.y + BRIDGE.rise * Math.sin(Math.PI * u0);
      const y1 = BRIDGE.y + BRIDGE.rise * Math.sin(Math.PI * u1);
      const mid = (y0 + y1) / 2;
      const slope = Math.atan2(y1 - y0, len / SEGS);
      const piece = new THREE.BoxGeometry(BRIDGE.halfWidth * 2 + 0.5, 0.42, (len / SEGS) / Math.cos(slope) + 0.04);
      piece.rotateX(-slope);
      parts.push(at(piece, BRIDGE.x, mid - 0.21, BRIDGE.z0 + (u0 + u1) * 0.5 * len));
      for (const side of [-1, 1]) {
        const curb = new THREE.BoxGeometry(0.3, 0.5, (len / SEGS) / Math.cos(slope) + 0.04);
        curb.rotateX(-slope);
        parts.push(at(curb, BRIDGE.x + side * (BRIDGE.halfWidth + 0.14), mid + 0.2, BRIDGE.z0 + (u0 + u1) * 0.5 * len));
      }
    }
    // Two round piers standing in the stream carry the arch.
    for (const u of [0.3, 0.7]) parts.push(at(new THREE.CylinderGeometry(0.62, 0.78, 2.4, 14), BRIDGE.x, BRIDGE.y + BRIDGE.rise * Math.sin(Math.PI * u) - 1.55, BRIDGE.z0 + u * len, 0, 1, 1, 2.3));
    solid(fuse(parts));
    for (const side of [-1, 1]) box(BRIDGE.x + side * (BRIDGE.halfWidth + 0.16), (BRIDGE.z0 + BRIDGE.z1) / 2, 0.14, len / 2 - 0.4, -3, BRIDGE.y + BRIDGE.rise + 0.9);
    for (const [z, side] of [[BRIDGE.z1 + 1.2, -1], [BRIDGE.z0 - 1.2, 1]] as const) lampAt(BRIDGE.x + side * 2.7, z, yawTo(-side, 0), LAMP_GREEN);
    keepClear.push({ x: BRIDGE.x, z: BRIDGE.z0 + 1.5, r: 2.4 }, { x: BRIDGE.x, z: BRIDGE.z1 - 1.5, r: 2.4 }, { x: BRIDGE.x, z: (BRIDGE.z0 + BRIDGE.z1) / 2, r: 2.6 });
  }

  // ------------------------------------------------------------------------------- stair
  const channelFront = { value: 0 };
  const channelTime = { value: 0 };
  {
    const rise = (STAIR.yHead - STAIR.yFoot) / STAIR.steps;
    const tread = (STAIR.zFoot - STAIR.zHead) / STAIR.steps;
    const parts: THREE.BufferGeometry[] = [];
    const water: THREE.BufferGeometry[] = [];
    for (let i = 0; i < STAIR.steps; i++) {
      const top = STAIR.yFoot + (i + 1) * rise;
      const z = STAIR.zFoot - (i + 0.5) * tread;
      parts.push(at(new THREE.BoxGeometry(STAIR.halfWidth * 2, 1.1, tread + 0.06), STAIR.x + (rand() - 0.5) * 0.04, top - 0.55, z));
      for (const side of [-1, 1]) {
        // A low wall each side, stepping up with the flight, and beyond it a channel the water climbs.
        parts.push(at(new THREE.BoxGeometry(0.46, 1.75, tread + 0.06), STAIR.x + side * (STAIR.halfWidth + 0.22), top - 0.32, z));
        const cx = STAIR.x + side * (STAIR.halfWidth + 1.02);
        parts.push(at(new THREE.BoxGeometry(1.14, 1.3, tread + 0.06), cx, top - 0.86, z));
        parts.push(at(new THREE.BoxGeometry(0.2, 1.5, tread + 0.06), cx + side * 0.6, top - 0.6, z));
        const sheet = new THREE.PlaneGeometry(0.92, tread + 0.06).rotateX(-Math.PI / 2);
        water.push(at(sheet, cx - side * 0.02, top - 0.17, z));
        const fall = new THREE.PlaneGeometry(0.92, rise);
        water.push(at(fall, cx - side * 0.02, top - 0.17 - rise / 2, z + tread / 2 + 0.035));
      }
    }
    solid(fuse(parts));
    for (const side of [-1, 1]) {
      // One box for the wall and the channel beyond it: the channel is stone and water, not somewhere to stand.
      box(STAIR.x + side * (STAIR.halfWidth + 0.92), (STAIR.zFoot + STAIR.zHead) / 2, 0.93, (STAIR.zFoot - STAIR.zHead) / 2, -2, STAIR.yHead + 1.2);
      // A brazier of the Heart's own gold at the foot and the head of each wall.
      for (const [z, y] of [[STAIR.zFoot + 0.7, STAIR.yFoot], [STAIR.zHead - 0.7, STAIR.yHead]] as const) {
        const x = STAIR.x + side * (STAIR.halfWidth + 0.5);
        solid(at(lathe([[0, 0], [0.5, 0], [0.52, 0.14], [0.36, 0.22], [0.3, 1.25], [0.44, 1.36], [0.5, 1.6], [0.36, 1.62], [0.3, 1.5], [0, 1.46]], 24), x, y - 0.05, z));
        const ember = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10).scale(1, 0.75, 1), glow(light, { colour: GLYPH_COLOUR.sun.hex, lamps: true, gain: 1.9 }));
        ember.position.set(x, y + 1.6, z);
        group.add(ember);
        light.addLamp({ x, z, radius: 7.5, colour: GLYPH_COLOUR.sun.hex, strength: 0.8 });
        box(x, z, 0.4, 0.4, y - 1, y + 2);
      }
    }
    // The channels' water: dark until the sluice sends it, then it climbs the flight as light.
    const channel = new THREE.Mesh(
      mergeGeometries(water, false)!,
      new THREE.ShaderMaterial({
        uniforms: { uFront: channelFront, uTime: channelTime },
        transparent: true,
        depthWrite: false,
        vertexShader: `varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform float uFront; uniform float uTime; varying vec3 vWorld;
          void main() {
            float along = (${STAIR.zFoot.toFixed(1)} - vWorld.z) / ${(STAIR.zFoot - STAIR.zHead).toFixed(1)};
            float lit = smoothstep(uFront + 0.04, uFront - 0.04, along) * step(0.001, uFront);
            float run = 0.55 + 0.45 * sin(vWorld.z * 5.0 + vWorld.y * 9.0 + uTime * 4.5 + sin(vWorld.x * 7.0) * 1.3);
            vec3 c = mix(vec3(0.012, 0.03, 0.04), vec3(0.12, 0.42, 0.82) * (0.45 + 0.55 * run), lit);
            gl_FragColor = vec4(c, mix(0.85, 0.95, lit));
          }`,
      }),
    );
    for (const g of water) g.dispose();
    group.add(channel);
    keepClear.push({ x: STAIR.x, z: STAIR.zFoot + 2, r: 5 }, { x: STAIR.x, z: STAIR.zHead - 2, r: 5 });
    for (let z = STAIR.zFoot - 2; z > STAIR.zHead; z -= 4) keepClear.push({ x: STAIR.x, z, r: 4.6 });
  }

  // ------------------------------------------------------------------------------- lamps, drawn
  group.add(instanced(lampFoot, stone, footPlaces));
  group.add(instanced(lampStem, bronze, footPlaces));
  const glassMat = glow(light, { lamps: true, tinted: true, glass: true, gain: 1.7 });
  lampGlass.setAttribute('aTint', tintAttribute(lampColours));
  group.add(instanced(lampGlass, glassMat, footPlaces, false));
  // A soft halo round each lantern, which is what is seen of a lamp from far down the road.
  {
    const centres: number[] = [];
    const tints: number[] = [];
    const c = new THREE.Color();
    footPlaces.forEach((place, i) => {
      _p.set(0, 2.32, 0.92).applyMatrix4(place);
      centres.push(_p.x, _p.y, _p.z);
      c.set(lampColours[i]).toArray(tints, i * 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(centres, 3));
    geo.setAttribute('aTint', new THREE.Float32BufferAttribute(tints, 3));
    const halo = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { ...light.uniforms, uSprite: { value: getPointSprite() }, uHeight: haloHeight },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec3 aTint; uniform vec2 uGroveLampLevel; uniform vec2 uGroveLampOrigin; uniform float uGroveLampFront; uniform float uHeight; varying vec3 vTint;
          void main() {
            float lit = 1.0 - smoothstep(uGroveLampFront - 4.0, uGroveLampFront, distance(position.xz, uGroveLampOrigin));
            vTint = aTint * (uGroveLampLevel.x + uGroveLampLevel.y * lit);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = min(uHeight * 0.16, uHeight * 1.5 / max(1.0, -mv.z));
          }`,
        fragmentShader: `uniform sampler2D uSprite; varying vec3 vTint;
          void main() { float a = texture2D(uSprite, gl_PointCoord).a; gl_FragColor = vec4(vTint * a * a * 0.3, 1.0); }`,
      }),
    );
    halo.frustumCulled = false;
    group.add(halo);
  }

  // ------------------------------------------------------------------------------- the Heart
  const heart = buildHeart(light, stone, paving, bronze);
  const heartY = SITES.heart.y;
  heart.root.position.set(HEART_AT.x, heartY, HEART_AT.z);
  group.add(heart.root);
  box(HEART_AT.x, HEART_AT.z, 2.5, 2.5, heartY - 1, heartY + 2.4);
  keepClear.push({ x: SITES.heart.x, z: SITES.heart.z, r: 12.5 });
  light.addGlow({ x: HEART_AT.x, z: HEART_AT.z, radius: 9, colour: 0x4f9ac0, strength: 0.3 });

  // ------------------------------------------------------------------------------- stations
  const stations = {
    roots: buildRootLoom(group, light, stone, bronze, ground),
    sluice: buildSluiceBoard(group, light, stone, bronze, ground),
    rite: buildCallStone(group, light, stone, bronze, ground),
  };
  for (const id of Object.keys(STATIONS) as StationId[]) {
    const s = STATIONS[id];
    aimBox(stations[id].anchor, 1.9, 1.9, 1.9);
    box(s.x, s.z, 0.75, 0.75, ground(s.x, s.z) - 1, ground(s.x, s.z) + 1.3);
    keepClear.push({ x: s.x, z: s.z, r: 3.4 });
    light.addGlow({ x: s.x - s.face[0] * 1.2, z: s.z - s.face[1] * 1.2, radius: 4.5, colour: GLYPH_COLOUR[s.glyph].hex, strength: 0.55 });
  }

  // ------------------------------------------------------------------------------- standing stones
  const steleShape = new THREE.Shape();
  steleShape.moveTo(-0.46, 0);
  steleShape.lineTo(0.46, 0);
  steleShape.lineTo(0.4, 1.7);
  steleShape.absarc(0, 1.7, 0.4, 0, Math.PI, false);
  steleShape.lineTo(-0.46, 0);
  const steleGeo = new THREE.ExtrudeGeometry(steleShape, { depth: 0.26, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 2, curveSegments: 16 });
  steleGeo.translate(0, -0.25, -0.13);
  const steles = {} as Record<SteleId, THREE.Object3D>;
  (Object.keys(STELES) as SteleId[]).forEach((id, i) => {
    const spot = STELES[id];
    const stele = new THREE.Group();
    stele.name = `stele-${id}`;
    stele.position.set(spot.x, ground(spot.x, spot.z), spot.z);
    stele.rotation.set(0.05 * (i % 2 ? 1 : -1), spot.turn, 0.03);
    stele.scale.setScalar(spot.scale);
    const body = new THREE.Mesh(steleGeo, stone);
    body.castShadow = true;
    body.receiveShadow = true;
    stele.add(body);
    const words = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.25), glow(light, { colour: id === 'last' ? 0xeae2d0 : 0xe9c873, map: scriptTexture(31 + i * 7), additive: true, gain: 0.85 }));
    words.position.set(0, 1.0, 0.172);
    stele.add(words);
    aimBox(stele, 1.0, 2.1, 0.5);
    group.add(stele);
    steles[id] = stele;
    box(spot.x, spot.z, 0.45 * spot.scale, 0.45 * spot.scale, ground(spot.x, spot.z) - 1, ground(spot.x, spot.z) + 2);
    keepClear.push({ x: spot.x, z: spot.z, r: 1.8 });
    light.addGlow({ x: spot.x + Math.sin(spot.turn) * 0.9, z: spot.z + Math.cos(spot.turn) * 0.9, radius: 3.2, colour: 0xe9c873, strength: 0.4 });
  });

  // ------------------------------------------------------------------------------- sluice steps
  // Four stone basins down the east bank, each spilling into the next and the last into the pool.
  const cascade: { x: number; y: number; z: number }[] = [];
  {
    const parts: THREE.BufferGeometry[] = [];
    const STEPS = 4;
    for (let i = 0; i < STEPS; i++) {
      const t = i / (STEPS - 1);
      const x = THREE.MathUtils.lerp(52.8, 45.6, t);
      const z = THREE.MathUtils.lerp(10.9, 8.5, t);
      const y = POOL.waterY + 0.95 + (STEPS - 1 - i) * 1.25;
      parts.push(at(lathe([[0, -0.3], [1.1, -0.3], [1.48, -0.04], [1.62, 0.32], [1.48, 0.4], [1.32, 0.16], [0, 0.04]], 36), x, y, z));
      parts.push(at(new THREE.CylinderGeometry(0.8, 1.15, 5, 18), x, y - 2.78, z));
      cascade.push({ x, y: y + 0.24, z });
      keepClear.push({ x, z, r: 2.4 });
    }
    solid(fuse(parts));
    keepClear.push({ x: POOL.x, z: POOL.z, r: POOL.r + 0.5 });
  }

  mergeStatics(group, [stone, paving, bronze]);

  return {
    group,
    colliders,
    keepClear,
    stations,
    heart,
    steles,
    cascade,
    setChannels(front) {
      channelFront.value = front;
    },
    update(dt, time) {
      channelTime.value = time;
      haloHeight.value = window.innerHeight;
      heart.update(dt, time);
      for (const station of Object.values(stations)) {
        station.mark.rotation.y = time * 0.7;
        station.mark.position.y = 3 + Math.sin(time * 1.3) * 0.08;
      }
    },
  };
}

// ----------------------------------------------------------------------------------- the Heart

/**
 * The Cistern Heart: a Kindling machine that lifts water and makes light (LORE.md, "How the Choir
 * works", rule 4). A wide stone basin on a stepped dais; three ribs of stone curving up and in over
 * it, each carrying one of the Rite's signs; a cluster of resonant crystal hanging in the air between
 * them; and behind it all a broken ring of stone, which is what is seen from the landing. Asleep, the
 * crystal holds a dim blue and the water is black. Awake, all of it is lit.
 */
function buildHeart(light: GroveLight, stone: THREE.Material, paving: THREE.Material, bronze: THREE.Material): Heart {
  const root = new THREE.Group();
  root.name = 'heart';
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  add(lathe([[0, 0.46], [3.5, 0.46], [3.6, 0.36], [3.6, 0.24], [4.5, 0.24], [4.6, 0.14], [4.6, 0.02], [5.6, 0.02], [5.7, -0.1], [5.7, -0.5], [0, -0.5]], 64), paving).castShadow = false;
  add(lathe([[2.2, 0.46], [3.05, 0.46], [3.22, 0.62], [3.3, 1.12], [3.18, 1.3], [2.96, 1.32], [2.84, 1.16], [2.74, 0.82], [2.2, 0.7]], 64), stone);
  add(at(new THREE.TorusGeometry(3.07, 0.05, 8, 64).rotateX(Math.PI / 2), 0, 1.33, 0), bronze);

  const waterMat = new THREE.MeshStandardMaterial({ color: 0x06161c, emissive: 0x3fb6d8, emissiveIntensity: 0.03, roughness: 0.06, metalness: 0.5 });
  const water = new THREE.Mesh(new THREE.CircleGeometry(2.86, 48).rotateX(-Math.PI / 2), waterMat);
  water.position.y = 1.08;
  root.add(water);

  // A rib: a blade that rises from the dais and curls in over the water.
  const rib = new THREE.Shape();
  rib.moveTo(-0.42, 0);
  rib.bezierCurveTo(-0.5, 2.6, -0.2, 4.6, 1.5, 5.7);
  rib.bezierCurveTo(1.72, 5.84, 1.9, 5.6, 1.74, 5.42);
  rib.bezierCurveTo(0.7, 4.3, 0.44, 2.4, 0.46, 0);
  rib.closePath();
  const ribGeo = new THREE.ExtrudeGeometry(rib, { depth: 0.5, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 18 });
  ribGeo.translate(0, 0, -0.25);
  const signs: Glyph[] = ['wave', 'sun', 'leaf'];
  const vanes = signs.map((glyph, i) => {
    // The sun's rib stands at the back, on the line from the stair; the other two flank it.
    const a = Math.PI / 2 + (i - 1) * ((Math.PI * 2) / 3);
    const vane = new THREE.Group();
    vane.position.set(Math.cos(a) * 3.95, 0.24, -Math.sin(a) * 3.95);
    // The rib's own +x is the way it curls: turn that toward the basin's middle.
    vane.rotation.y = a + Math.PI;
    const blade = new THREE.Mesh(ribGeo, stone);
    blade.castShadow = true;
    vane.add(blade);
    const signMat = glow(light, { colour: GLYPH_COLOUR[glyph].hex, map: glyphTexture(glyph), gain: 2.2 });
    for (const side of [-1, 1]) {
      const sign = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24), signMat);
      sign.position.set(0.04, 2.2, side * 0.33);
      sign.rotation.y = side > 0 ? 0 : Math.PI;
      vane.add(sign);
    }
    const crystalMat = glow(light, { colour: GLYPH_COLOUR[glyph].hex, gain: 2.4 });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0).scale(0.75, 1.8, 0.75), crystalMat);
    crystal.position.set(1.72, 5.18, 0);
    vane.add(crystal);
    root.add(vane);
    return { signMat, crystalMat, flare: 0, order: i === 1 ? 2 : i === 0 ? 0 : 1 };
  });

  // The crystal: shards of resonant crystal about one long one, turning slowly over the water.
  const core = new THREE.Group();
  core.position.y = 3.25;
  const shardMat = new THREE.MeshStandardMaterial({ color: 0x9fd6ee, emissive: 0x58b8e8, emissiveIntensity: 0.5, roughness: 0.12, metalness: 0.1, flatShading: true });
  const shardGeo = new THREE.CylinderGeometry(0, 1, 1, 6, 1).translate(0, 0.5, 0);
  const shards: [number, number, number, number, number][] = [[0, 0, 0, 0.3, 1.5], [0.9, 0.5, 0.5, 0.17, 0.85], [2.2, 0.62, 0.42, 0.15, 0.75], [3.4, 0.45, 0.55, 0.19, 0.95], [4.6, 0.7, 0.36, 0.13, 0.62], [5.5, 0.5, 0.5, 0.16, 0.8]];
  for (const [turn, lean, , radius, length] of shards) {
    for (const end of [1, -1]) {
      const shard = new THREE.Mesh(shardGeo, shardMat);
      shard.scale.set(radius, length * (end > 0 ? 1 : 0.55), radius);
      shard.rotation.set(end > 0 ? lean : Math.PI - lean, turn, 0, 'YXZ');
      core.add(shard);
    }
  }
  const coreLight = new THREE.PointLight(0x7fd0f0, 2.5, 26, 1.6);
  core.add(coreLight);
  root.add(core);

  // The ring behind: stone, two-thirds of a circle, the rest fallen.
  const ringGeo = new THREE.TorusGeometry(5.6, 0.62, 10, 56, Math.PI * 1.62);
  ringGeo.rotateZ(-Math.PI * 0.31);
  add(at(ringGeo, 0, 4.9, -5.4, 0, 1, 1, 0.8), stone);
  add(at(new THREE.CylinderGeometry(1.0, 1.25, 1.2, 20), -5.1, 0.3, -5.4), stone);
  add(at(new THREE.CylinderGeometry(1.0, 1.25, 1.2, 20), 5.1, 0.3, -5.4), stone);
  const fallen = new THREE.TorusGeometry(5.6, 0.62, 10, 12, Math.PI * 0.22);
  fallen.rotateX(Math.PI / 2 - 0.12);
  add(at(fallen, 4.2, 0.35, -9.6, 0.5), stone);

  // The light that stands over the Heart once it is awake.
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { uLevel: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying float vFace;
      void main() {
        vUv = uv;
        // How squarely this part of the column faces the eye: its sides, seen edge on, fade to nothing.
        vFace = abs(normalize(normalMatrix * normal).z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform float uLevel; varying vec2 vUv; varying float vFace;
      void main() {
        float fall = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.2) * smoothstep(0.0, 0.08, vUv.y);
        float soft = pow(clamp(vFace, 0.0, 1.0), 2.4);
        gl_FragColor = vec4(vec3(0.42, 0.8, 1.0) * fall * soft * uLevel * 0.2, 1.0);
      }`,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 1.5, 34, 32, 1, true), shaftMat);
  shaft.position.y = 19.5;
  shaft.visible = false;
  root.add(shaft);

  let awake = 0;
  let awakeTarget = 0;
  let listening = 0;
  let listenTarget = 0;
  let clock = 0;
  const still = new THREE.Color(0x06161c);
  const lit = new THREE.Color(0x12506a);
  return {
    root,
    setAwake(on) {
      awakeTarget = on ? 1 : 0;
      if (on) clock = 0;
    },
    setListening(on) {
      listenTarget = on ? 1 : 0;
    },
    flare(index) {
      const vane = vanes[index];
      if (vane) vane.flare = 1;
    },
    update(dt, time) {
      clock += dt;
      awake = damp(awake, awakeTarget, 1.1, dt);
      listening = damp(listening, listenTarget, 1.5, dt);
      const breath = 0.5 + 0.5 * Math.sin(time * 1.1);
      core.rotation.y += dt * (0.18 + awake * 0.5);
      core.position.y = 3.25 + Math.sin(time * 0.8) * 0.07 + awake * 0.35;
      shardMat.emissiveIntensity = 0.42 + listening * (0.5 + 0.35 * breath) + awake * 3.2;
      coreLight.intensity = 2.5 + listening * 2.5 + awake * 16;
      waterMat.emissiveIntensity = 0.03 + listening * 0.08 + awake * 1.1;
      waterMat.color.copy(still).lerp(lit, awake);
      shaftMat.uniforms.uLevel.value = awake;
      shaft.visible = awake > 0.01;
      // Waking, the ribs light one after another in the Rite's order; before that, each flares to its note.
      for (const vane of vanes) {
        vane.flare = Math.max(0, vane.flare - dt / 0.9);
        const woken = awakeTarget > 0 ? THREE.MathUtils.clamp((clock - vane.order * 0.7) / 0.6, 0, 1) : awake;
        const level = 0.1 + listening * 0.16 + Math.max(woken, vane.flare) * 0.9;
        vane.signMat.uniforms.uLevel.value = level;
        vane.crystalMat.uniforms.uLevel.value = level;
      }
    },
  };
}

// ----------------------------------------------------------------------------------- stations

type Ground = (x: number, z: number) => number;

/** A station's own frame: its origin at the machine's foot, its -z the way a person using it faces. */
function stationFrame(id: StationId, ground: Ground): THREE.Group {
  const s = STATIONS[id];
  const frame = new THREE.Group();
  frame.name = `station-${id}`;
  frame.position.set(s.x, ground(s.x, s.z), s.z);
  frame.rotation.y = yawTo(-s.face[0], -s.face[1]);
  return frame;
}

function part(frame: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  frame.add(mesh);
  return mesh;
}

/**
 * A sign turning slowly over a machine that needs mending, with a thread of light down to it: what
 * says "here" from across a clearing. It goes out when the work is done.
 */
function beacon(frame: THREE.Group, light: GroveLight, glyph: Glyph, height: number): { mat: THREE.ShaderMaterial; node: THREE.Group } {
  const node = new THREE.Group();
  node.position.y = height;
  const mat = glow(light, { colour: GLYPH_COLOUR[glyph].hex, map: glyphTexture(glyph), additive: true, gain: 2.3 });
  mat.side = THREE.DoubleSide;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24), mat);
  node.add(disc);
  const threadMat = glow(light, { colour: GLYPH_COLOUR[glyph].hex, additive: true, gain: 0.5 });
  threadMat.uniforms.uLevel = mat.uniforms.uLevel;
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, height - 1.5, 5).translate(0, -(height - 1.5) / 2 - 0.45, 0), threadMat);
  node.add(thread);
  frame.add(node);
  return { mat, node };
}

/**
 * The root loom, at the lantern tree's foot: four light roots come down out of the tree into a bronze
 * hoop, and four leave it for the roads' lamps. Between them is a gap a hand wide. Mended, each root
 * runs across the gap in its own colour.
 */
function buildRootLoom(group: THREE.Group, light: GroveLight, stone: THREE.Material, bronze: THREE.Material, ground: Ground): Station {
  const frame = stationFrame('roots', ground);
  part(frame, lathe([[0, 0], [1.0, 0], [1.04, 0.14], [0.86, 0.22], [0.8, 0.34], [0, 0.34]], 32), stone);
  part(frame, at(new THREE.TorusGeometry(0.86, 0.075, 10, 48), 0, 1.3, 0), bronze);
  part(frame, at(new THREE.TorusGeometry(0.86, 0.03, 6, 48), 0, 1.3, 0, 0, 1.12), bronze);
  const order: Glyph[] = ['leaf', 'wave', 'sun', 'ring'];
  const bridges: THREE.ShaderMaterial[] = [];
  order.forEach((glyph, i) => {
    const y = 1.72 - i * 0.28;
    const half = Math.sqrt(Math.max(0.05, 0.8 * 0.8 - (y - 1.3) ** 2));
    // Each root: in from the tree on the far side of the hoop, out toward the road on the near side.
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.16, y, 0),
        new THREE.Vector3(side * half * 0.9, y, 0),
        new THREE.Vector3(side * (half + 0.5), y - 0.18, side < 0 ? -0.3 : 0.2),
        new THREE.Vector3(side * 1.9, 0.5 - i * 0.06, side < 0 ? -1.2 : 0.7),
        new THREE.Vector3(side * 2.7, -0.3, side < 0 ? -2.4 : 1.3),
      ]);
      part(frame, new THREE.TubeGeometry(curve, 22, 0.05, 7), bronze);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), glow(light, { colour: GLYPH_COLOUR[glyph].hex, gain: 1.8 }));
      tip.position.set(side * 0.16, y, 0);
      frame.add(tip);
    }
    const mat = glow(light, { colour: GLYPH_COLOUR[glyph].hex, gain: 2.2 });
    mat.uniforms.uLevel.value = 0;
    const span = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.32, 8).rotateZ(Math.PI / 2), mat);
    span.position.set(0, y, 0);
    span.visible = false;
    frame.add(span);
    bridges.push(mat);
    span.userData.bridge = true;
  });
  const mark = beacon(frame, light, 'leaf', 3.0);
  group.add(frame);
  return {
    anchor: frame,
    mark: mark.node,
    setDone(done) {
      for (const child of frame.children) if (child.userData.bridge) child.visible = done;
      for (const mat of bridges) mat.uniforms.uLevel.value = done ? 1 : 0;
      mark.node.visible = !done;
    },
  };
}

/**
 * The sluice board, on the rim of the pool: a slanted stone desk with ten bronze gate-keys set in an
 * arc. Each key lifts one gate of the weir beside it. Opened, the keys stand proud and lit.
 */
function buildSluiceBoard(group: THREE.Group, light: GroveLight, stone: THREE.Material, bronze: THREE.Material, ground: Ground): Station {
  const frame = stationFrame('sluice', ground);
  part(frame, lathe([[0, 0], [0.95, 0], [1.0, 0.12], [0.7, 0.2], [0.56, 0.78], [0.62, 0.9], [0, 0.9]], 28), stone);
  // The board: a round bronze plate leaned toward whoever stands at it, the keys in two rows of five.
  const board = new THREE.Group();
  board.position.set(0, 1.08, 0.04);
  board.rotation.x = 0.52;
  frame.add(board);
  part(board, new THREE.CylinderGeometry(0.98, 1.0, 0.1, 44), bronze);
  const lampMat = glow(light, { colour: GLYPH_COLOUR.wave.hex, gain: 2.0 });
  const lampDiscs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) {
    const col = i % 5;
    const row = Math.floor(i / 5);
    const x = (col - 2) * 0.32;
    const z = (row - 0.5) * 0.56 + Math.sin((col / 4) * Math.PI) * -0.1;
    part(board, new THREE.CylinderGeometry(0.105, 0.125, 0.11, 16), stone).position.set(x, 0.1, z);
    lampDiscs.push(new THREE.CircleGeometry(0.066, 16).rotateX(-Math.PI / 2).translate(x, 0.158, z));
  }
  board.add(new THREE.Mesh(mergeGeometries(lampDiscs, false)!, lampMat));
  for (const disc of lampDiscs) disc.dispose();
  const mark = beacon(frame, light, 'wave', 3.0);
  group.add(frame);
  return {
    anchor: frame,
    mark: mark.node,
    setDone(done) {
      lampMat.uniforms.uLevel.value = done ? 1 : 0.12;
      mark.node.visible = !done;
    },
  };
}

/**
 * The call-stone, at the stair's head before the Heart: a low drum with a bronze dial of six petals
 * round a boss. The Rite is sung here: the Heart shows a pattern on the petals and the singer gives
 * it back.
 */
function buildCallStone(group: THREE.Group, light: GroveLight, stone: THREE.Material, bronze: THREE.Material, ground: Ground): Station {
  const frame = stationFrame('rite', ground);
  part(frame, lathe([[0, 0], [0.92, 0], [0.96, 0.12], [0.66, 0.2], [0.54, 0.74], [0.7, 0.86], [0.74, 0.98], [0, 0.98]], 32), stone);
  const dial = new THREE.Group();
  dial.position.set(0, 1.04, 0.03);
  dial.rotation.x = 0.46;
  frame.add(dial);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.72, 0.06, 40), bronze);
  plate.castShadow = true;
  dial.add(plate);
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 10).scale(1, 0.5, 1), bronze);
  boss.position.y = 0.04;
  dial.add(boss);
  const petal = new THREE.Shape();
  petal.moveTo(0, 0.2);
  petal.bezierCurveTo(0.17, 0.3, 0.17, 0.52, 0, 0.62);
  petal.bezierCurveTo(-0.17, 0.52, -0.17, 0.3, 0, 0.2);
  const petalGeo = new THREE.ShapeGeometry(petal, 10).rotateX(-Math.PI / 2);
  const petals: THREE.ShaderMaterial[] = [];
  const colours: Glyph[] = ['sun', 'wave', 'leaf', 'sun', 'wave', 'leaf'];
  colours.forEach((glyph, i) => {
    const mat = glow(light, { colour: GLYPH_COLOUR[glyph].hex, gain: 1.9 });
    mat.uniforms.uLevel.value = 0.1;
    const mesh = new THREE.Mesh(petalGeo, mat);
    mesh.position.y = 0.034;
    mesh.rotation.y = (i / 6) * Math.PI * 2;
    dial.add(mesh);
    petals.push(mat);
  });
  const mark = beacon(frame, light, 'sun', 3.0);
  group.add(frame);
  return {
    anchor: frame,
    mark: mark.node,
    setDone(done) {
      for (const mat of petals) mat.uniforms.uLevel.value = done ? 1 : 0.1;
      mark.node.visible = !done;
    },
  };
}
