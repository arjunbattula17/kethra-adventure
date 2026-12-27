import * as THREE from 'three';
import { mulberry32 } from '../core/rng';
import { PLANETS } from './planetData';
import type { PlanetDefinition } from './planetData';
import { buildAir } from './planetAir';
import type { PlanetAir } from './planetAir';
import { buildPlanetInstance, planetTexture, planetTexturesReady } from './planetShader';
import type { PlanetInstance } from './planetShader';

/**
 * The solar system behind the last shot (DECISIONS D-49): five worlds in the sky the camera pulls
 * back into, so the Wren is seen to be somewhere, with more of it to visit. Kethra and Isilthe are
 * the two the game has maps for; the other three are painted here, once, into small canvases (a
 * banded giant with a ring, a rust world with pale caps, a cratered moon) and drawn by the same
 * planet shader, so the scene compiles one program for all five.
 *
 * Each is placed by where it sits in the wide shot's frame, far enough out that the camera's move
 * round the ship does not shift it. All five are lit by the shot's own star (`sun`), wherever the
 * ending puts it, the ring with them: it takes the giant's shadow, and glows when the star is beyond it.
 */

const SIZE = 512;
const _at = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _lean = new THREE.Quaternion();
const _euler = new THREE.Euler();

/** Smooth noise on the unit sphere, so a map has no seam and no pinch at its poles. */
function sphereNoise(seed: number): (x: number, y: number, z: number) => number {
  const rand = mulberry32(seed);
  const N = 32;
  const lattice = new Float32Array(N * N * N);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rand();
  const at = (x: number, y: number, z: number) => lattice[(((x % N) + N) % N) + (((y % N) + N) % N) * N + (((z % N) + N) % N) * N * N];
  const fade = (k: number) => k * k * (3 - 2 * k);
  return (x, y, z) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const z0 = Math.floor(z);
    const fx = fade(x - x0);
    const fy = fade(y - y0);
    const fz = fade(z - z0);
    const mix = (a: number, b: number, k: number) => a + (b - a) * k;
    return mix(
      mix(mix(at(x0, y0, z0), at(x0 + 1, y0, z0), fx), mix(at(x0, y0 + 1, z0), at(x0 + 1, y0 + 1, z0), fx), fy),
      mix(mix(at(x0, y0, z0 + 1), at(x0 + 1, y0, z0 + 1), fx), mix(at(x0, y0 + 1, z0 + 1), at(x0 + 1, y0 + 1, z0 + 1), fx), fy),
      fz,
    );
  };
}

/** Four octaves of it: 0 to 1, mostly near the middle. */
function fbm(noise: (x: number, y: number, z: number) => number, x: number, y: number, z: number, scale: number): number {
  let sum = 0;
  let weight = 0.5;
  let s = scale;
  for (let o = 0; o < 4; o++) {
    sum += noise(x * s + 7, y * s + 7, z * s + 7) * weight;
    weight *= 0.5;
    s *= 2.1;
  }
  return sum / 0.9375;
}

type Paint = (x: number, y: number, z: number, lat: number) => [number, number, number];

/**
 * An equirect map painted from a colour for each point of the sphere (0 to 255 a channel). The
 * texture comes back empty; `fill` paints it a row at a time, with `pace` awaited between rows:
 * the three maps painted in one go held the page for 0.7 s while the player was on the Bridge.
 */
function paintWorld(paint: Paint): { tex: THREE.CanvasTexture; fill(pace: () => Promise<void>): Promise<void> } {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE / 2;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  const fill = async (pace: () => Promise<void>) => {
    const g = canvas.getContext('2d')!;
    const image = g.createImageData(canvas.width, canvas.height);
    for (let j = 0; j < canvas.height; j++) {
      const lat = (0.5 - (j + 0.5) / canvas.height) * Math.PI;
      const cl = Math.cos(lat);
      for (let i = 0; i < canvas.width; i++) {
        const lon = ((i + 0.5) / canvas.width) * Math.PI * 2;
        const [r, gr, b] = paint(Math.cos(lon) * cl, Math.sin(lat), Math.sin(lon) * cl, lat);
        const k = (j * canvas.width + i) * 4;
        image.data[k] = r;
        image.data[k + 1] = gr;
        image.data[k + 2] = b;
        image.data[k + 3] = 255;
      }
      await pace();
    }
    g.putImageData(image, 0, 0);
    tex.needsUpdate = true;
  };
  return { tex, fill };
}

const lerp3 = (a: number[], b: number[], k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp01 = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);

/** A gas giant: cream and amber bands that wander with latitude, and one darker storm belt. */
function giantMap(): Paint {
  const noise = sphereNoise(0x61a);
  const bands = [
    [226, 205, 168],
    [196, 150, 104],
    [238, 224, 196],
    [168, 112, 78],
    [214, 180, 138],
  ];
  return (x, y, z, lat) => {
    const swirl = (fbm(noise, x, y * 3, z, 3) - 0.5) * 0.5;
    const band = ((lat / Math.PI + 0.5) * 9 + swirl * 2.2 + 50) % bands.length;
    const i = Math.floor(band);
    const c = lerp3(bands[i], bands[(i + 1) % bands.length], clamp01((band - i - 0.3) / 0.4));
    const shade = 0.82 + 0.3 * fbm(noise, x * 4, y * 14, z * 4, 2.5);
    return [c[0] * shade, c[1] * shade, c[2] * shade];
  };
}

/** A rust world: dark plains, bright dust, pale caps at the poles. */
function rustMap(): Paint {
  const noise = sphereNoise(0x9d3);
  return (x, y, z, lat) => {
    const land = fbm(noise, x, y, z, 2.2);
    const fine = fbm(noise, x, y, z, 9);
    const c = lerp3([92, 44, 30], [206, 122, 72], clamp01((land - 0.35) / 0.3) * (0.7 + 0.3 * fine));
    const cap = clamp01((Math.abs(lat) - 1.18 - (fine - 0.5) * 0.25) / 0.08);
    return lerp3(c, [236, 228, 220], cap);
  };
}

/** A moon: grey, with the round shadows of craters. */
function moonMap(): Paint {
  const noise = sphereNoise(0x33f);
  const rand = mulberry32(0x77);
  const craters = Array.from({ length: 46 }, () => {
    const u = rand() * Math.PI * 2;
    const v = Math.asin(rand() * 2 - 1);
    return { x: Math.cos(u) * Math.cos(v), y: Math.sin(v), z: Math.sin(u) * Math.cos(v), r: 0.05 + rand() * rand() * 0.22 };
  });
  return (x, y, z) => {
    let shade = 0.62 + 0.34 * fbm(noise, x, y, z, 3.5);
    for (const c of craters) {
      const d = Math.acos(clamp01(x * c.x + y * c.y + z * c.z)) / c.r;
      if (d < 1) shade *= d > 0.8 ? 1.12 : 0.72 + 0.12 * d;
    }
    return [168 * shade, 164 * shade, 158 * shade];
  };
}

/** A ring's cross-section, inner edge to outer: bright bands, gaps, soft at both edges. */
function ringMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 4;
  const g = canvas.getContext('2d')!;
  const rand = mulberry32(0x2b);
  for (let i = 0; i < canvas.width; i++) {
    const u = i / (canvas.width - 1);
    const edge = Math.min(1, u / 0.08, (1 - u) / 0.06);
    const gap = u > 0.56 && u < 0.62 ? 0.08 : 1;
    const a = edge * gap * (0.35 + 0.45 * rand());
    g.fillStyle = `rgba(${214 + Math.round(rand() * 20)}, ${190 + Math.round(rand() * 20)}, 150, ${a.toFixed(3)})`;
    g.fillRect(i, 0, 1, canvas.height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function night(): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([2, 3, 5, 255]), 1, 1);
  tex.needsUpdate = true;
  return tex;
}

const RING_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vFrom;
  varying vec3 vPosW;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    vFrom = world.xyz - vec3(modelMatrix[3]);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const RING_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform vec3 uSunDir;
  uniform vec3 uNormal;
  uniform float uRadius;
  uniform float uFade;
  varying vec2 vUv;
  varying vec3 vFrom;
  varying vec3 vPosW;
  void main() {
    vec4 c = texture2D(uMap, vUv);
    vec3 view = normalize(cameraPosition - vPosW);
    // Lit on the star's side, and by what comes through from the other.
    float side = dot(uNormal, uSunDir) * dot(uNormal, view);
    float lit = mix(0.16, 0.85, smoothstep(-0.05, 0.05, side)) * (0.35 + 0.65 * abs(dot(uNormal, uSunDir)));
    // Ice scatters forward: looking past it at the star, it burns.
    float past = max(dot(-view, uSunDir), 0.0);
    lit += 0.9 * pow(past, 14.0) * (1.0 - 0.6 * c.a);
    // The world's shadow lies across it.
    float along = dot(vFrom, uSunDir);
    float off = length(vFrom - uSunDir * along);
    lit *= along < 0.0 ? smoothstep(0.96, 1.05, off / uRadius) : 1.0;
    gl_FragColor = vec4(c.rgb * lit * uFade, c.a * (0.55 + 0.45 * smoothstep(0.0, 0.3, lit)));
  }
`;

/**
 * Where a world stands in a shot: `across` and `up` as tangents from the middle of the view, `angle` its
 * radius as seen, in degrees, `tilt` its poles' lean across the frame. `round` is how far the light on it is
 * brought round from the star's side to ours (0 where the star is, 1 ours): beyond a star that is nearly
 * behind it a small world would be only a black disc.
 */
export interface Place {
  across: number;
  up: number;
  angle: number;
  tilt: number;
  round?: number;
}
/** The five, in this order. */
export const WORLDS = ['giant', 'kethra', 'isilthe', 'rust', 'moon'] as const;

export interface OutroSystem {
  group: THREE.Group;
  /** The five worlds: where each is, and how big. */
  readonly bodies: readonly { group: THREE.Group; radius: number }[];
  /** Stands them in a shot: seen from `eye` looking at `look`. */
  arrange(places: readonly Place[], eye: THREE.Vector3, look: THREE.Vector3): void;
  /** Moves one of them across the shot it was last stood in. */
  move(i: number, across: number, up: number): void;
  /** The air of one of them: how it blazes round the star, how much of its edge shows elsewhere, and its colour. */
  air(i: number, blaze: number, edge: number, color: THREE.ColorRepresentation): void;
  /** How brightly the star lights them. */
  setLight(k: number): void;
  update(elapsed: number, dt: number): void;
  /** Paints the three maps made here, `pace` awaited between rows, and waits for the two loaded ones. */
  ready(pace: () => Promise<void>): Promise<void>;
  dispose(): void;
}

/** How far off each is drawn: well inside the camera's range, and far past the ship. */
const FAR = [900, 520, 700, 640, 760];

/** `star` is the way to the star they are lit by: it is read every frame, so a scene may move it. */
export function buildOutroSystem(camera: THREE.Camera, star: THREE.Vector3): OutroSystem {
  const group = new THREE.Group();
  const def = (id: string): PlanetDefinition => PLANETS.find((p) => p.id === id)!;
  const painted: THREE.Texture[] = [];
  const keep = <T extends THREE.Texture>(tex: T): T => {
    painted.push(tex);
    return tex;
  };
  const dark = keep(night());
  const fills: ((pace: () => Promise<void>) => Promise<void>)[] = [];
  const world = (paint: Paint): THREE.CanvasTexture => {
    const { tex, fill } = paintWorld(paint);
    fills.push(fill);
    return keep(tex);
  };
  const bodies: { group: THREE.Group; radius: number }[] = [];
  const worlds: { world: PlanetInstance; spin: number; light: THREE.Vector3; air: PlanetAir['uniforms']; round: number; ring: { mesh: THREE.Mesh; uniforms: { uSunDir: { value: THREE.Vector3 }; uNormal: { value: THREE.Vector3 }; uRadius: { value: number }; uFade: { value: number } } } | null }[] = [];

  // Each is built a unit across and scaled where it stands.
  const add = (base: PlanetDefinition, spin: number, air: number, maps?: Parameters<typeof buildPlanetInstance>[4]) => {
    const light = new THREE.Vector3(0, 1e4, 0);
    const instance = buildPlanetInstance({ ...base, radius: 1 }, new THREE.Vector3(), light, camera, maps);
    group.add(instance.group);
    bodies.push({ group: instance.group, radius: 1 });
    const { mesh: haze, uniforms } = buildAir(air);
    instance.group.add(haze);
    const entry: (typeof worlds)[number] = { world: instance, spin, light, air: uniforms, round: 0, ring: null };
    for (const child of instance.group.children) {
      const ring = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      if (ring.geometry.type !== 'RingGeometry') continue;
      const u = { uMap: { value: ring.material.map }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uNormal: { value: new THREE.Vector3(0, 1, 0) }, uRadius: { value: 1 }, uFade: { value: 1 } };
      ring.material.dispose();
      (ring as THREE.Mesh).material = new THREE.ShaderMaterial({ vertexShader: RING_VERTEX, fragmentShader: RING_FRAGMENT, uniforms: u, transparent: true, side: THREE.DoubleSide, depthWrite: false });
      entry.ring = { mesh: ring, uniforms: u };
    }
    worlds.push(entry);
  };
  add({ ...def('vessek'), color: 0xd9b98a, hasRing: true }, 0.012, 0xffc890, { day: world(giantMap()), night: dark, ring: keep(ringMap()) });
  // By day, as it is in the game: its night side's own glow would be all there was of it from here.
  add(def('kethra'), 0.02, 0x7fc4ff, { day: planetTexture('kethra_day.jpg', true), night: dark });
  add(def('isilthe'), 0.016, 0x9fc0ff);
  add({ ...def('orrun'), color: 0xc27048, hasRing: false }, 0.03, 0xffb088, { day: world(rustMap()), night: dark });
  add({ ...def('orrun'), color: 0x9aa0a8, hasRing: false }, 0.05, 0x20242c, { day: world(moonMap()), night: dark });

  const seen = { eye: new THREE.Vector3(), ahead: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0) };
  const stand = (i: number, across: number, up: number) => {
    bodies[i].group.position.copy(seen.eye).addScaledVector(seen.ahead, FAR[i]).addScaledVector(seen.right, across * FAR[i]).addScaledVector(seen.up, up * FAR[i]);
  };

  return {
    group,
    bodies,
    arrange(places, eye, look) {
      seen.eye.copy(eye);
      seen.ahead.copy(look).sub(eye).normalize();
      seen.right.crossVectors(seen.ahead, THREE.Object3D.DEFAULT_UP).normalize();
      seen.up.crossVectors(seen.right, seen.ahead);
      places.forEach((p, i) => {
        stand(i, p.across, p.up);
        const body = bodies[i];
        body.radius = FAR[i] * Math.tan(THREE.MathUtils.degToRad(p.angle));
        body.group.scale.setScalar(body.radius);
        // Stood up in the frame, its poles leaning `tilt` across it, so a ring is seen a third open from below.
        body.group.quaternion.setFromRotationMatrix(_basis.makeBasis(seen.right, seen.up, _at.copy(seen.ahead).negate())).multiply(_lean.setFromEuler(_euler.set(-0.12, 0, p.tilt)));
        worlds[i].round = p.round ?? 0;
        if (worlds[i].ring) worlds[i].ring!.uniforms.uRadius.value = body.radius;
      });
    },
    move: stand,
    air(i, blaze, edge, color) {
      const u = worlds[i].air;
      u.uFade.value = blaze;
      u.uEdge.value = edge;
      u.uColor.value.set(color);
    },
    setLight(k) {
      for (const { world, air, ring } of worlds) {
        world.setFade(k);
        air.uFade.value = k;
        if (ring) ring.uniforms.uFade.value = k;
      }
    },
    update(elapsed, dt) {
      worlds.forEach(({ world, spin, light, air, round, ring }, i) => {
        const { group: g } = bodies[i];
        g.rotateY(spin * dt);
        // The star's side, brought round toward ours by as much as this one asks.
        const way = air.uSunDir.value.copy(star).multiplyScalar(1 - round).addScaledVector(_at.copy(camera.position).sub(g.position).normalize(), round).normalize();
        light.copy(g.position).addScaledVector(way, 1e4);
        world.update(elapsed, dt);
        if (!ring) return;
        ring.mesh.updateWorldMatrix(true, false);
        ring.uniforms.uNormal.value.setFromMatrixColumn(ring.mesh.matrixWorld, 2).normalize();
        ring.uniforms.uSunDir.value.copy(way);
      });
    },
    async ready(pace) {
      for (const fill of fills) await fill(pace);
      await planetTexturesReady();
    },
    dispose() {
      for (const tex of painted) tex.dispose();
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      });
    },
  };
}
