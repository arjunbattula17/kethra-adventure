import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { QualityTier } from '../../../core/PostProcessing';
import { applyPbr, loadGround } from '../../../core/TextureLibrary';
import { getPointSprite } from '../../../galaxy/spaceDressing';
import { lumpGeometry, trunkGeometry } from '../flora';
import { GLYPH_COLOUR, strokeGlyph } from '../glyphs';
import { GROVE_HAZE, seeded, surface } from '../materials';
import * as L from './layout';

/**
 * What the canopy descent is flown through, apart from the boughs it is flown between (layout.ts):
 * the night air and what glows at the bottom of it, the great trees and their crowns standing off in
 * the haze, what hangs and drifts between the layers, and the landing. All of it is the valley's own
 * (flora.ts, kindling.ts): the same trunks, the same lantern pods, the same lamps and paving, so the
 * place the skiff comes down into is the place the player then walks. None of it is flown against.
 */

/** Kethra's living light, and its lantern pods' two colours, as in the valley. */
export const LAMP_GREEN = 0x7fe6c4;
export const POD_TEAL = 0x66e0c8;
export const POD_WARM = 0xffc98a;
const AMBER = 0xffb45a;

/** How much of everything each tier draws. */
const COUNTS: Record<QualityTier, { crowns: number; loose: number; outerTrunks: number; motes: number; vines: number; grass: number; hanging: number }> = {
  low: { crowns: 18, loose: 16, outerTrunks: 8, motes: 150, vines: 0.4, grass: 320, hanging: 50 },
  medium: { crowns: 32, loose: 36, outerTrunks: 12, motes: 300, vines: 0.7, grass: 700, hanging: 90 },
  high: { crowns: 44, loose: 56, outerTrunks: 16, motes: 460, vines: 1, grass: 1100, hanging: 130 },
};

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _down = new THREE.Vector3(0, -1, 0);

const matrix = (x: number, y: number, z: number, yaw: number, sx: number, sy = sx, sz = sx, tilt = 0) =>
  _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(tilt, yaw, 0)), _s.set(sx, sy, sz));

/** The valley's lantern pod, the size the canopy's waking pods hang at. */
export function podGeometry(): THREE.BufferGeometry {
  return new THREE.LatheGeometry([[0, -0.36], [0.13, -0.24], [0.2, -0.02], [0.14, 0.2], [0.04, 0.34], [0, 0.36]].map(([r, y]) => new THREE.Vector2(r * 1.7, y * 1.7)), 6);
}

// --- The air ----------------------------------------------------------------------------------------

export interface Sky {
  mesh: THREE.Mesh;
  /** `depth` is 0 at the top of the descent and 1 at the clearing. */
  update(eye: THREE.Vector3, depth: number): void;
}

/**
 * What is behind everything: the haze the fog fades to at eye level, moonlit above, and below it the
 * dark the skiff is falling into, which takes on the grove's glow as the clearing comes up.
 */
export function buildSky(): Sky {
  const uniforms = {
    uHaze: { value: new THREE.Color(GROVE_HAZE) },
    uHigh: { value: new THREE.Color(0x183a52) },
    uDeep: { value: new THREE.Color(0x050f12) },
    uGlow: { value: new THREE.Color(0x2c8f76) },
    uDepth: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uHaze; uniform vec3 uHigh; uniform vec3 uDeep; uniform vec3 uGlow; uniform float uDepth;
      varying vec3 vDir;
      void main() {
        float up = normalize(vDir).y;
        vec3 col = mix(uHaze, uHigh, smoothstep(0.0, 0.8, up) * (1.0 - 0.75 * uDepth));
        col = mix(col, uDeep, smoothstep(-0.1, -0.95, up) * (1.0 - 0.8 * uDepth));
        col += uGlow * pow(max(-up, 0.0), 3.0) * (0.02 + 0.2 * uDepth * uDepth);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(700, 20, 14), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return {
    mesh,
    update(eye, depth) {
      mesh.position.copy(eye);
      uniforms.uDepth.value = depth;
    },
  };
}

export interface Motes {
  points: THREE.Points;
  update(eye: THREE.Vector3, time: number, viewHeight: number): void;
}

/**
 * Spores adrift in the air round the skiff: what the fall is measured against, where there is
 * nothing else near. They are placed once and wrapped round the eye in the shader, so there are
 * always some close by at any height.
 */
export function buildMotes(tier: QualityTier): Motes {
  const n = COUNTS[tier].motes;
  const rand = seeded(0x5903e);
  const offset = new Float32Array(n * 3);
  const phase = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    offset.set([rand() * 56, rand() * 44, rand() * 56], i * 3);
    phase[i] = rand();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(offset, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const uniforms = { uEye: { value: new THREE.Vector3() }, uTime: { value: 0 }, uPx: { value: 800 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform vec3 uEye; uniform float uTime; uniform float uPx;
      attribute float aPhase;
      varying float vLit; varying float vWarm;
      void main() {
        vec3 box = vec3(56.0, 44.0, 56.0);
        vec3 p = position + vec3(sin(uTime * 0.21 + aPhase * 6.28) * 0.9, uTime * (0.12 + 0.3 * aPhase), cos(uTime * 0.17 + aPhase * 4.1) * 0.9);
        p = mod(p - uEye + box * 0.5, box) - box * 0.5 + uEye;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vLit = smoothstep(1.5, 5.0, d) * (1.0 - smoothstep(16.0, 27.0, d)) * (0.3 + 0.7 * abs(sin(uTime * 0.7 + aPhase * 21.0)));
        vWarm = step(0.8, aPhase);
        gl_PointSize = max(1.5, uPx * (0.035 + 0.06 * fract(aPhase * 7.0)) / max(d, 0.5));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vLit; varying float vWarm;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, r);
        gl_FragColor = vec4(mix(vec3(0.42, 0.95, 0.8), vec3(1.0, 0.78, 0.5), vWarm) * a * a * vLit * 0.55, 1.0);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return {
    points,
    update(eye, time, viewHeight) {
      uniforms.uEye.value.copy(eye);
      uniforms.uTime.value = time;
      uniforms.uPx.value = viewHeight * 0.9;
    },
  };
}

export interface Beam {
  mesh: THREE.Mesh;
  /** Lays the beam from the lamp toward what it is aimed at, as wide as the lamp's cone. */
  aim(from: THREE.Vector3, to: THREE.Vector3, angle: number): void;
}

/** The lamp's light in the air: a faint cone, so the beam is seen as well as what it lands on. */
export function buildBeam(): Beam {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColour: { value: new THREE.Color(0xfff0d8) } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying float vAlong; varying vec3 vNormal; varying vec3 vView;
      void main() {
        vAlong = -position.y;
        vNormal = normalMatrix * normal;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColour;
      varying float vAlong; varying vec3 vNormal; varying vec3 vView;
      void main() {
        float face = abs(dot(normalize(vNormal), normalize(vView)));
        // Clamped first: between samples the varying can run past 1, and pow() of a negative is not
        // a number, which the bloom then spreads over the whole frame.
        float along = clamp(vAlong, 0.0, 1.0);
        float a = pow(1.0 - along, 1.5) * smoothstep(0.0, 0.08, along) * (0.2 + 0.8 * face);
        gl_FragColor = vec4(uColour * a * 0.13, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 28, 6, true).translate(0, -0.5, 0), mat);
  mesh.frustumCulled = false;
  const dir = new THREE.Vector3();
  return {
    mesh,
    aim(from, to, angle) {
      const length = Math.min(26, dir.subVectors(to, from).length());
      mesh.position.copy(from);
      mesh.quaternion.setFromUnitVectors(_down, dir.normalize());
      const radius = Math.tan(angle) * length;
      mesh.scale.set(radius, length, radius);
    },
  };
}

// --- The trees --------------------------------------------------------------------------------------

/**
 * The great trees: nine round the column the skiff falls down (their boughs are the layers), and
 * more standing off in the haze behind them, which is what gives the fall its distance.
 */
export function buildTrunks(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  const rand = seeded(0x7ee5);
  const bark = new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 1 });
  applyPbr(bark, 'bark_willow', [3, 1]);
  const spots: { x: number; z: number; wide: number }[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const r = 40 + (i % 3) * 5;
    spots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, wide: 2.5 + rand() * 0.7 });
  }
  for (let i = 0; i < COUNTS[tier].outerTrunks; i++) {
    const a = (i / COUNTS[tier].outerTrunks) * Math.PI * 2 + rand() * 0.3;
    const r = 70 + rand() * 60;
    spots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, wide: 2.3 + rand() * 1.4 });
  }
  [trunkGeometry(rand, L.START.y + 70), trunkGeometry(rand, L.START.y + 70)].forEach((geo, variant) => {
    const mine = spots.filter((_, i) => i % 2 === variant);
    const mesh = new THREE.InstancedMesh(geo, bark, mine.length);
    mine.forEach((t, i) => mesh.setMatrixAt(i, matrix(t.x, 0, t.z, rand() * 6.28, t.wide, 1, t.wide)));
    mesh.frustumCulled = false;
    group.add(mesh);
  });
  return group;
}

/**
 * The crowns beyond the boughs: masses of leaves at each layer's height and between, out to where
 * the haze takes them, with sleeping lantern pods hung under some. Seen from above, with the moon on
 * their tops, they are the forest the skiff is inside.
 */
export function buildFarCanopy(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  const n = COUNTS[tier];
  const rand = seeded(0xc20a);
  const leaves = new THREE.MeshStandardMaterial({ color: 0x17392c, roughness: 1, emissive: 0x06140f, emissiveIntensity: 0.5 });
  const crowns: { x: number; y: number; z: number; size: number }[] = [];
  const crownAt = (y: number, near: number, far: number) => {
    const a = rand() * Math.PI * 2;
    const r = near + (far - near) * rand() ** 0.8;
    crowns.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, size: 8 + rand() * 11 + r * 0.05 });
  };
  for (const layer of L.LAYERS) for (let i = 0; i < n.crowns; i++) crownAt(layer.y + (rand() - 0.55) * 14, 46, 150);
  for (let i = 0; i < n.loose; i++) crownAt(14 + rand() * (L.START.y - 6), 58, 150);
  [lumpGeometry(rand, 1, 0.3), lumpGeometry(rand, 1, 0.3)].forEach((geo, variant) => {
    const mine = crowns.filter((_, i) => i % 2 === variant);
    const mesh = new THREE.InstancedMesh(geo, leaves, mine.length);
    mine.forEach((c, i) => mesh.setMatrixAt(i, matrix(c.x, c.y, c.z, rand() * 6.28, c.size, c.size * (0.3 + rand() * 0.16), c.size * (0.8 + rand() * 0.4))));
    mesh.frustumCulled = false;
    group.add(mesh);
  });

  const pods: number[] = [];
  const tints: number[] = [];
  const warm = new THREE.Color(POD_WARM);
  const teal = new THREE.Color(POD_TEAL);
  for (const c of crowns) {
    if (rand() < 0.45) continue;
    const hang = 1 + Math.floor(rand() * 2);
    for (let h = 0; h < hang; h++) {
      pods.push(c.x + (rand() - 0.5) * c.size, c.y - c.size * 0.3 - 1.5 - rand() * 5, c.z + (rand() - 0.5) * c.size);
      (rand() < 0.35 ? warm : teal).toArray(tints, tints.length);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pods, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
  const glows = new THREE.Points(geo, new THREE.PointsMaterial({ map: getPointSprite(), size: 4.2, vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  glows.frustumCulled = false;
  group.add(glows);
  return group;
}

/**
 * Creepers hanging from the boughs that stay still: something for the lamp to catch between one
 * layer and the next. `sway` boughs carry none, since what hangs from them would be left behind.
 */
export function buildVines(boughs: L.Bough[], tier: QualityTier): THREE.InstancedMesh {
  const rand = seeded(0x71e5);
  const positions: number[] = [];
  const colors: number[] = [];
  const SEGS = 5;
  // Two ribbons at right angles, a metre long, hanging from the origin and thinning to a point.
  for (const turn of [0, Math.PI / 2]) {
    const cx = Math.cos(turn);
    const cz = Math.sin(turn);
    for (let j = 0; j < SEGS; j++) {
      const at = (t: number, side: number) => {
        const w = 0.085 * (1 - t) ** 0.7 * side;
        const bend = Math.sin(t * 2.4) * 0.07;
        return [cx * w + cz * bend, -t, cz * w - cx * bend];
      };
      const tone = (t: number) => [0.22 + 0.3 * t, 0.42 + 0.55 * t, 0.34 + 0.4 * t];
      const t0 = j / SEGS;
      const t1 = (j + 1) / SEGS;
      const quad = [at(t0, -1), at(t0, 1), at(t1, 1), at(t0, -1), at(t1, 1), at(t1, -1)];
      const tones = [tone(t0), tone(t0), tone(t1), tone(t0), tone(t1), tone(t1)];
      quad.forEach((p, i) => {
        positions.push(...p);
        colors.push(...tones[i]);
      });
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const places: THREE.Matrix4[] = [];
  for (const b of boughs) {
    if (b.sway) continue;
    const len = Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y, b.b.z - b.a.z);
    for (let d = 2.6 + rand() * 2; d < len - 0.5; d += 1.6 + rand() * 2.6) {
      if (rand() > COUNTS[tier].vines) continue;
      const t = d / len;
      const side = (rand() - 0.5) * b.r;
      places.push(
        matrix(b.a.x + (b.b.x - b.a.x) * t + side, b.a.y + (b.b.y - b.a.y) * t - b.r * 0.7, b.a.z + (b.b.z - b.a.z) * t + side, rand() * 6.28, 1 + rand() * 0.8, 1.6 + rand() ** 2 * 5.2, 1 + rand() * 0.8, (rand() - 0.5) * 0.12).clone(),
      );
    }
  }
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x2a6a48, roughness: 0.7, vertexColors: true, side: THREE.DoubleSide, flatShading: true }), places.length);
  places.forEach((place, i) => mesh.setMatrixAt(i, place));
  mesh.frustumCulled = false;
  return mesh;
}

// --- The landing ------------------------------------------------------------------------------------

export interface Landing {
  group: THREE.Group;
  /** 0 as the skiff comes down, 1 once it is down and the lamps have woken to it. */
  setAwake(level: number): void;
}

/** The pad's cut lines, and the ring sign in its middle with the amber circle a lander comes down inside. */
function padTextures(): { cuts: THREE.CanvasTexture; sign: THREE.CanvasTexture } {
  const SIZE = 512;
  const half = SIZE / 2;
  const px = (metres: number) => (metres / 5.4) * half;
  const make = (draw: (ctx: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    draw(canvas.getContext('2d')!);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const cuts = make((ctx) => {
    ctx.strokeStyle = 'rgba(4, 10, 9, 0.8)';
    ctx.lineWidth = 3;
    for (const r of [1.85, 3.55]) {
      ctx.beginPath();
      ctx.arc(half, half, px(r), 0, Math.PI * 2);
      ctx.stroke();
    }
    // The same two rings of slabs as the valley's pad (kindling.ts): eleven, then sixteen.
    for (const [r0, r1, count, turn] of [[1.85, 3.55, 11, 0.4], [3.55, 5.25, 16, 1.1]]) {
      for (let i = 0; i < count; i++) {
        const a = turn + (i / count) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(half + Math.cos(a) * px(r0), half + Math.sin(a) * px(r0));
        ctx.lineTo(half + Math.cos(a) * px(r1), half + Math.sin(a) * px(r1));
        ctx.stroke();
      }
    }
  });
  const sign = make((ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.strokeStyle = GLYPH_COLOUR.ring.css;
    strokeGlyph(ctx, 'ring', half, half, px(3.3), 5);
    ctx.strokeStyle = '#ffb45a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(half, half, px(4.55), 0, Math.PI * 2);
    ctx.stroke();
  });
  return { cuts, sign };
}

/** One of the valley's road lamps: a stone foot, a bronze crook, and where its glass hangs. */
function lampGeometry(): { post: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const lathe = (profile: [number, number][], segments: number) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  const crook = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(0, 1.7, -0.06), new THREE.Vector3(0, 2.7, 0.08), new THREE.Vector3(0, 3.08, 0.46),
    new THREE.Vector3(0, 3.0, 0.84), new THREE.Vector3(0, 2.76, 0.92),
  ]);
  const post = mergeGeometries([
    lathe([[0, 0], [0.36, 0], [0.38, 0.1], [0.27, 0.17], [0.19, 0.5], [0.11, 0.62], [0, 0.62]], 16),
    new THREE.TubeGeometry(crook, 16, 0.042, 6),
    new THREE.ConeGeometry(0.16, 0.14, 10).translate(0, 2.62, 0.92),
  ]);
  const glass = lathe([[0, 0], [0.1, 0.07], [0.15, 0.24], [0.13, 0.4], [0.06, 0.5], [0, 0.52]], 12).translate(0, 2.06, 0.92);
  return { post, glass };
}

/**
 * Where the skiff comes down: the valley's landing as it looks from the air and from beside the pad.
 * Leaf litter and grass, the paved pad with the ring sign cut in it and the amber studs a lander
 * steers for, the Kindling's lamps standing round it, the great trees' roots at the clearing's edge,
 * and lantern pods hanging asleep under the lowest boughs.
 */
export function buildLanding(tier: QualityTier): Landing {
  const group = new THREE.Group();
  const n = COUNTS[tier];
  const rand = seeded(0x1a4d);
  const lite = tier === 'low';

  // ---- The ground: the valley's leaf litter under moonlight, darkening to nothing at the rim.
  {
    const litter = loadGround('forest_leaves');
    const geo = new THREE.CircleGeometry(150, 72, 0, Math.PI * 2).rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    const tone = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) * 0.29, pos.getZ(i) * 0.29);
      tone.fill(1 - THREE.MathUtils.smoothstep(Math.hypot(pos.getX(i), pos.getZ(i)), 40, 150) * 0.8, i * 3, i * 3 + 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(tone, 3));
    const mat = new THREE.MeshStandardMaterial({ map: litter.map, normalMap: lite ? null : litter.normalMap, color: 0x8fa69c, roughness: 0.95, vertexColors: true });
    // The same moonlit litter as the valley's ground (terrain.ts): most of its orange taken out.
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(0.8, 0.98, 0.95), 0.45);',
      );
    };
    mat.customProgramCacheKey = () => 'canopy-litter';
    group.add(new THREE.Mesh(geo, mat));
  }

  // ---- The pad.
  const paving = surface({ texture: 'lichen_rock', scale: 0.34, tint: 0xc6d0cb, moss: 0.4, lite });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(5.25, 5.4, 0.5, 48).translate(0, 0.25, 0), paving);
  group.add(pad);
  const textures = padTextures();
  const face = new THREE.CircleGeometry(5.4, 48).rotateX(-Math.PI / 2);
  const cuts = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ map: textures.cuts, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  cuts.position.y = 0.502;
  const signMat = new THREE.MeshBasicMaterial({ map: textures.sign, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const sign = new THREE.Mesh(face, signMat);
  sign.position.y = 0.504;
  group.add(cuts, sign);

  // ---- The studs round the pad's edge, and the lamps round the clearing.
  const halo = (points: number[], colour: number, size: number) => {
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    const mat = new THREE.PointsMaterial({ map: getPointSprite(), color: colour, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const mesh = new THREE.Points(geo, mat);
    mesh.frustumCulled = false;
    group.add(mesh);
    return mat;
  };
  const studMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(AMBER).multiplyScalar(2.2), toneMapped: false });
  const STUDS = 12;
  const studs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.13, 0.07, 10), studMat, STUDS);
  const studPoints: number[] = [];
  for (let i = 0; i < STUDS; i++) {
    const a = (i / STUDS) * Math.PI * 2;
    studs.setMatrixAt(i, matrix(Math.cos(a) * 4.55, 0.53, Math.sin(a) * 4.55, 0, 1));
    studPoints.push(Math.cos(a) * 4.55, 0.62, Math.sin(a) * 4.55);
  }
  group.add(studs);
  const studHalo = halo(studPoints, AMBER, 1.5);
  studHalo.opacity = 0.55;

  const LAMPS = 5;
  const lamp = lampGeometry();
  const bronze = surface({ texture: 'lichen_rock', scale: 0.8, tint: 0x7fc4ac, roughness: 0.62, metalness: 0.35, lite });
  const posts = new THREE.InstancedMesh(lamp.post, bronze, LAMPS);
  const glassMat = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
  const glasses = new THREE.InstancedMesh(lamp.glass, glassMat, LAMPS);
  const lampPoints: number[] = [];
  const pools: number[] = [];
  const poolUvs: number[] = [];
  for (let i = 0; i < LAMPS; i++) {
    const a = (i / LAMPS) * Math.PI * 2 + 0.4;
    const x = Math.cos(a) * 10;
    const z = Math.sin(a) * 10;
    // Each lamp's crook leans in over the clearing.
    const yaw = Math.atan2(-x, -z);
    posts.setMatrixAt(i, matrix(x, 0, z, yaw, 1.15));
    glasses.setMatrixAt(i, matrix(x, 0, z, yaw, 1.15));
    const gx = x + Math.sin(yaw) * 1.06;
    const gz = z + Math.cos(yaw) * 1.06;
    lampPoints.push(gx, 2.66, gz);
    // The pool of light each one lays on the ground: a quad, lit additively.
    const R = 5.2;
    for (const [dx, dz] of [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]]) {
      pools.push(gx + dx * R, 0.05, gz + dz * R);
      poolUvs.push((dx + 1) / 2, (dz + 1) / 2);
    }
  }
  group.add(posts, glasses);
  const lampHalo = halo(lampPoints, LAMP_GREEN, 3.4);
  const poolGeo = new THREE.BufferGeometry();
  poolGeo.setAttribute('position', new THREE.Float32BufferAttribute(pools, 3));
  poolGeo.setAttribute('uv', new THREE.Float32BufferAttribute(poolUvs, 2));
  const poolMat = new THREE.MeshBasicMaterial({ map: getPointSprite(), color: LAMP_GREEN, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  group.add(new THREE.Mesh(poolGeo, poolMat));

  // ---- Grass, thickest where the lamps stand, and boulders the roots have pushed up.
  let grassLit: THREE.MeshStandardMaterial;
  {
    const blades: number[] = [];
    const tones: number[] = [];
    for (let b = 0; b < 6; b++) {
      const a = rand() * Math.PI * 2;
      const out = 0.05 + rand() * 0.2;
      const h = 0.45 + rand() * 0.6;
      const lean = 0.1 + rand() * 0.28;
      const w = 0.035;
      const bx = Math.cos(a) * out;
      const bz = Math.sin(a) * out;
      const tx = bx + Math.cos(a) * lean;
      const tz = bz + Math.sin(a) * lean;
      blades.push(bx - Math.sin(a) * w, 0, bz + Math.cos(a) * w, bx + Math.sin(a) * w, 0, bz - Math.cos(a) * w, tx, h, tz);
      tones.push(0.1, 0.24, 0.2, 0.1, 0.24, 0.2, 0.3, 0.72, 0.56);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3));
    geo.computeVertexNormals();
    // Two lots: the grass a lamp's pool falls on gives some of that light back, the rest is the moon's.
    const dark: THREE.Matrix4[] = [];
    const lit: THREE.Matrix4[] = [];
    for (let i = 0; i < n.grass; i++) {
      const a = rand() * Math.PI * 2;
      const r = 5.9 + 34 * rand() ** 1.6;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      let near = false;
      for (let k = 0; k < lampPoints.length; k += 3) near ||= Math.hypot(lampPoints[k] - x, lampPoints[k + 2] - z) < 4.2;
      (near ? lit : dark).push(matrix(x, 0, z, rand() * 6.28, 0.9 + rand() * 0.9).clone());
    }
    const blade = (emissive: number) => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, vertexColors: true, side: THREE.DoubleSide, emissive });
    grassLit = blade(LAMP_GREEN);
    for (const [places, mat] of [[dark, blade(0x000000)], [lit, grassLit]] as const) {
      const grass = new THREE.InstancedMesh(geo, mat, places.length);
      places.forEach((place, i) => grass.setMatrixAt(i, place));
      grass.frustumCulled = false;
      group.add(grass);
    }

    const stone = surface({ texture: 'lichen_rock', scale: 0.34, tint: 0xb4beba, moss: 0.5, lite });
    const boulders = new THREE.InstancedMesh(lumpGeometry(rand, 1, 0.28, true), stone, 9);
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2;
      const r = 13 + rand() * 22;
      const size = 0.9 + rand() * 1.7;
      boulders.setMatrixAt(i, matrix(Math.cos(a) * r, size * 0.1, Math.sin(a) * r, rand() * 6.28, size, size * (0.6 + rand() * 0.3), size * (0.8 + rand() * 0.5)));
    }
    boulders.frustumCulled = false;
    group.add(boulders);
  }

  // ---- Lantern pods asleep under the lowest boughs, as they hang over the whole valley.
  {
    const low = L.LAYERS[L.LAYERS.length - 1].y;
    const body = new THREE.InstancedMesh(podGeometry(), new THREE.MeshBasicMaterial({ toneMapped: false }), n.hanging);
    const points: number[] = [];
    const tints: number[] = [];
    const threads: number[] = [];
    const tint = new THREE.Color();
    for (let i = 0; i < n.hanging; i++) {
      const a = rand() * Math.PI * 2;
      const r = 9 + 62 * rand() ** 0.75;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = low - 4 - rand() * 12;
      body.setMatrixAt(i, matrix(x, y, z, rand() * 6.28, 0.75));
      tint.set(rand() < 0.35 ? POD_WARM : POD_TEAL);
      body.setColorAt(i, _color.copy(tint).multiplyScalar(0.55));
      points.push(x, y, z);
      tint.toArray(tints, tints.length);
      threads.push(x, y + 0.4, z, x, low - 1.5, z);
    }
    body.frustumCulled = false;
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    glowGeo.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
    const glows = new THREE.Points(glowGeo, new THREE.PointsMaterial({ map: getPointSprite(), size: 3.2, vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
    glows.frustumCulled = false;
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(threads, 3)), new THREE.LineBasicMaterial({ color: 0x16302a, transparent: true, opacity: 0.7 }));
    lines.frustumCulled = false;
    group.add(body, glows, lines);
  }

  const green = new THREE.Color(LAMP_GREEN);
  const setAwake = (level: number) => {
    // Asleep, a lamp is as dim as the valley's are before the light roots are mended.
    const lit = 0.38 + 0.62 * level;
    glassMat.color.copy(green).multiplyScalar(1.7 * lit);
    lampHalo.opacity = 0.6 * lit;
    poolMat.opacity = 0.24 * lit;
    grassLit.emissiveIntensity = 0.055 * lit;
    signMat.opacity = 0.35 + 0.65 * level;
  };
  setAwake(0);
  return { group, setAwake };
}

const _color = new THREE.Color();
