import * as THREE from 'three';
import { POND, POOL } from './land';
import type { Land } from './land';
import type { GroveLight } from './groveLight';

/**
 * Kethra's water: the stream from the pool under the sluice steps to the pond, and the falls
 * between the steps' basins. Until the sluice is opened it is a dark trickle lying low in its bed.
 * Opened, it rises, runs, and carries light: bright veins moving with the current, and a blue glow
 * on its banks (groveLight.ts). That change is the whole reward for the sluice task, so `setFlow`
 * drives every part of it from one number.
 */
export interface Water {
  group: THREE.Group;
  /** 0 is the trickle, 1 the stream in full flow. */
  setFlow(level: number): void;
  update(time: number): void;
}

const AZURE = 0x74c4ff;

/** How far the stream's surface reaches to each side of its middle. */
const HALF_WIDTH = 2.3;

const SURFACE_VERTEX = /* glsl */ `
  attribute vec2 aFlow;
  attribute float aEdge;
  attribute float aRise;
  uniform float uFlow;
  varying vec3 vWorld;
  varying vec2 vFlow;
  varying float vEdge;
  #include <fog_pars_vertex>
  void main() {
    vec3 p = position;
    p.y -= aRise * (1.0 - uFlow) * 0.2;
    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorld = world.xyz;
    vFlow = aFlow;
    vEdge = aEdge;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const SURFACE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFlow;
  uniform vec3 uDeep;
  uniform vec3 uSky;
  uniform vec3 uGlow;
  uniform vec3 uMoon;
  varying vec3 vWorld;
  varying vec2 vFlow;
  varying float vEdge;
  #include <fog_pars_fragment>

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float swell(vec2 p, vec2 run) {
    return vnoise(p * 1.4 - run) * 0.6 + vnoise(p * 3.3 - run * 1.8 + 5.2) * 0.4;
  }

  void main() {
    vec2 p = vWorld.xz;
    vec2 run = vFlow * uTime * (0.2 + 1.0 * uFlow) + vec2(uTime * 0.03, uTime * 0.021);
    float e = 0.12;
    float h = swell(p, run);
    vec3 n = normalize(vec3((h - swell(p + vec2(e, 0.0), run)) * 2.6, 1.0, (h - swell(p + vec2(0.0, e), run)) * 2.6));
    vec3 view = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - max(dot(n, view), 0.0), 3.5);
    vec3 col = mix(uDeep, uSky, fres);
    float glint = pow(max(dot(n, normalize(view + uMoon)), 0.0), 420.0);
    col += vec3(0.75, 0.86, 1.0) * glint * (0.12 + 0.5 * uFlow);
    // The light the running water carries: veins that travel with the current.
    float webA = 1.0 - abs(vnoise(p * 1.9 - run * 2.3) * 2.0 - 1.0);
    float webB = 1.0 - abs(vnoise(p * 3.7 - run * 3.1 + 11.0) * 2.0 - 1.0);
    float veins = pow(webA, 7.0) * 0.75 + pow(webB, 9.0) * 0.5;
    col += uGlow * veins * uFlow * 0.9;
    col += uGlow * 0.05 * uFlow;
    float alpha = (0.86 + 0.12 * fres) * (1.0 - smoothstep(0.62, 1.0, vEdge));
    gl_FragColor = vec4(col, alpha);
    #include <fog_fragment>
  }`;

export function buildWater(land: Land, light: GroveLight, cascade: { x: number; y: number; z: number }[]): Water {
  const group = new THREE.Group();
  group.name = 'water';
  const time = { value: 0 };
  const flow = { value: 0 };

  const positions: number[] = [];
  const flows: number[] = [];
  const edges: number[] = [];
  const rises: number[] = [];
  const index: number[] = [];

  // The stream: a ribbon along its course, five points across, fading out where it meets the banks.
  const ACROSS = [-1, -0.55, 0, 0.55, 1];
  const course = land.stream.filter((_, i) => i % 2 === 0);
  course.forEach((s, row) => {
    for (const u of ACROSS) {
      positions.push(s.x - s.tz * u * HALF_WIDTH, s.y, s.z + s.tx * u * HALF_WIDTH);
      flows.push(s.tx, s.tz);
      edges.push(Math.abs(u));
      rises.push(1);
    }
    if (row === 0) return;
    const a = (row - 1) * ACROSS.length;
    const b = row * ACROSS.length;
    for (let k = 0; k < ACROSS.length - 1; k++) index.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1);
    if (row % 5 === 0) light.addWater({ x: s.x, z: s.z, radius: 4.6, colour: AZURE, strength: 0.4 });
  });

  // Still water: the pond, the pool, and each basin of the sluice steps.
  const disc = (x: number, y: number, z: number, r: number, rise: number) => {
    const centre = positions.length / 3;
    positions.push(x, y, z);
    flows.push(0, 0);
    edges.push(0);
    rises.push(rise);
    const SEG = 28;
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      positions.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
      flows.push(0, 0);
      edges.push(rise ? 1 : 0.5);
      rises.push(rise);
      index.push(centre, centre + 1 + ((i + 1) % SEG), centre + 1 + i);
    }
  };
  disc(POND.x, POND.waterY, POND.z, POND.r + 1.6, 1);
  disc(POOL.x, POOL.waterY, POOL.z, POOL.r + 1.2, 1);
  for (const basin of cascade) disc(basin.x, basin.y, basin.z, 1.34, 0);
  light.addWater({ x: POND.x, z: POND.z, radius: POND.r + 5, colour: AZURE, strength: 0.4 });
  light.addWater({ x: POOL.x, z: POOL.z, radius: POOL.r + 4, colour: AZURE, strength: 0.5 });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(flows, 2));
  geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edges, 1));
  geo.setAttribute('aRise', new THREE.Float32BufferAttribute(rises, 1));
  geo.setIndex(index);
  const surfaceMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uDeep: { value: new THREE.Color(0x02090c) },
        uSky: { value: new THREE.Color(0x1c3d52) },
        uGlow: { value: new THREE.Color(AZURE) },
        uMoon: { value: new THREE.Vector3(46, 70, 38).normalize() },
      },
    ]),
    vertexShader: SURFACE_VERTEX,
    fragmentShader: SURFACE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  surfaceMat.uniforms.uTime = time;
  surfaceMat.uniforms.uFlow = flow;
  const surface = new THREE.Mesh(geo, surfaceMat);
  surface.frustumCulled = false;
  surface.renderOrder = 2;
  group.add(surface);

  // The falls: a sheet from each basin's lip to the next one down, and from the last into the pool.
  const fallPos: number[] = [];
  const fallUv: number[] = [];
  const fallIndex: number[] = [];
  const drops = [...cascade, { x: POOL.x + 2.2, y: POOL.waterY, z: POOL.z + 0.6 }];
  for (let i = 0; i < drops.length - 1; i++) {
    const from = drops[i];
    const to = drops[i + 1];
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dz) || 1;
    const lip = { x: from.x + (dx / len) * 1.5, z: from.z + (dz / len) * 1.5 };
    const foot = { x: from.x + (dx / len) * Math.min(len, 2.1), z: from.z + (dz / len) * Math.min(len, 2.1) };
    const side = { x: -dz / len, z: dx / len };
    const o = fallPos.length / 3;
    for (const [at, y, v] of [[lip, from.y + 0.08, 0], [foot, to.y, 1]] as const) {
      for (const u of [-1, 1]) {
        fallPos.push(at.x + side.x * 0.46 * u, y, at.z + side.z * 0.46 * u);
        fallUv.push(u * 0.5 + 0.5, v * (from.y - to.y));
      }
    }
    fallIndex.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
  }
  const fallGeo = new THREE.BufferGeometry();
  fallGeo.setAttribute('position', new THREE.Float32BufferAttribute(fallPos, 3));
  fallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fallUv, 2));
  fallGeo.setIndex(fallIndex);
  const fallMat = new THREE.ShaderMaterial({
    uniforms: { uTime: time, uFlow: flow, uGlow: { value: new THREE.Color(AZURE) } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime; uniform float uFlow; uniform vec3 uGlow; varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        // Threads of falling water: fine across the sheet, long down it, sliding downward.
        float threads = vnoise(vec2(vUv.x * 22.0, vUv.y * 1.4 - uTime * 2.6)) * 0.65 + vnoise(vec2(vUv.x * 47.0 + 3.1, vUv.y * 2.3 - uTime * 3.7)) * 0.35;
        float body = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
        float a = body * (0.2 + 0.8 * smoothstep(0.3, 0.85, threads)) * uFlow;
        gl_FragColor = vec4(uGlow * a * 0.8, 1.0);
      }`,
  });
  const falls = new THREE.Mesh(fallGeo, fallMat);
  falls.frustumCulled = false;
  falls.renderOrder = 3;
  group.add(falls);

  return {
    group,
    setFlow(level) {
      flow.value = level;
      light.setWater(level);
      falls.visible = level > 0.02;
    },
    update(t) {
      time.value = t;
    },
  };
}
