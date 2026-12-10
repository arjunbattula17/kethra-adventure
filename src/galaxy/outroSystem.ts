import * as THREE from 'three';
import { mulberry32 } from '../core/rng';
import { PLANETS } from './planetData';
import type { PlanetDefinition } from './planetData';
import { buildPlanetInstance, planetTexturesReady } from './planetShader';
import type { PlanetInstance } from './planetShader';

/**
 * The solar system behind the last shot (DECISIONS D-49): five worlds in the sky the camera pulls
 * back into, so the Wren is seen to be somewhere, with more of it to visit. Kethra and Isilthe are
 * the two the game has maps for; the other three are painted here, once, into small canvases (a
 * banded giant with a ring, a rust world with pale caps, a cratered moon) and drawn by the same
 * planet shader, so the scene compiles one program for all five.
 *
 * Each is placed by where it sits in the wide shot's frame, far enough out that the camera's move
 * round the ship does not shift it.
 */

const SIZE = 512;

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

export interface OutroSystem {
  group: THREE.Group;
  update(elapsed: number, dt: number): void;
  /** Paints the three maps made here, `pace` awaited between rows, and waits for the two loaded ones. */
  ready(pace: () => Promise<void>): Promise<void>;
  dispose(): void;
}

/**
 * `eye` and `look` are the wide shot's camera and its target. Each world's place is given in that
 * frame: `across` and `up` as tangents from the middle of the view (0.75 is its right edge at 16:9),
 * `distance` out, and `angle` its radius as seen, in degrees.
 */
export function buildOutroSystem(camera: THREE.Camera, eye: THREE.Vector3, look: THREE.Vector3): OutroSystem {
  const group = new THREE.Group();
  const ahead = look.clone().sub(eye).normalize();
  const right = ahead.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
  const up = right.clone().cross(ahead);
  // The sun is off the left of the frame and a little toward the camera, so every world shows most of its day side.
  const sun = eye.clone().addScaledVector(ahead, -700).addScaledVector(right, -3400).addScaledVector(up, 1100);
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
  const worlds: { world: PlanetInstance; spin: number }[] = [];
  const place = (across: number, rise: number, distance: number, angle: number, base: PlanetDefinition, spin: number, tilt: number, maps?: Parameters<typeof buildPlanetInstance>[4]) => {
    const at = eye.clone().addScaledVector(ahead, distance).addScaledVector(right, across * distance).addScaledVector(up, rise * distance);
    const world = buildPlanetInstance({ ...base, radius: distance * Math.tan(THREE.MathUtils.degToRad(angle)) }, at, sun, camera, maps);
    world.group.rotation.z = tilt;
    group.add(world.group);
    worlds.push({ world, spin });
  };
  place(-0.5, 0.2, 900, 6.4, { ...def('vessek'), color: 0xd9b98a, hasRing: true }, 0.012, 0.32, { day: world(giantMap()), night: dark, ring: keep(ringMap()) });
  place(0.47, 0.19, 520, 3.9, def('kethra'), 0.02, -0.2);
  place(0.13, 0.3, 700, 1.9, def('isilthe'), 0.016, 0.5);
  place(-0.17, -0.26, 640, 1.5, { ...def('orrun'), color: 0xc27048, hasRing: false }, 0.03, 0.1, { day: world(rustMap()), night: dark });
  place(-0.3, 0.07, 760, 0.62, { ...def('orrun'), color: 0x9aa0a8, hasRing: false }, 0.05, 0, { day: world(moonMap()), night: dark });

  return {
    group,
    update(elapsed, dt) {
      for (const { world, spin } of worlds) {
        world.group.rotateY(spin * dt);
        world.update(elapsed, dt);
      }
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
