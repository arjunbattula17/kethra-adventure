import * as THREE from 'three';
import { HASH } from '../../cinema/glsl';
import { mulberry32 } from '../../core/rng';
import { PLACED_VERTEX, rockMaterial, rockTextures } from '../../galaxy/title/asteroids';
import { buildAir } from '../../galaxy/planetAir';
import { PLANETS } from '../../galaxy/planetData';
import { buildPlanetInstance, planetTexturesReady } from '../../galaxy/planetShader';
import type { PlanetInstance } from '../../galaxy/planetShader';
import { RockBatch, unitRock } from './rocks';

/**
 * What is outside the Wren's glass (DECISIONS D-59): a few rocks adrift beyond the Flight Bay's dome
 * until the ship has been flown out of them, and from then on Kethra, off the port side. That is the side
 * the ending has it on too, so it is never in the view out over the bow, where the last shot opens.
 */

const TAU = Math.PI * 2;
const ROCKS = 24;
/** The first few are near enough to have a size: they go by close to the dome, one after another. */
const NEAR = 3;
/**
 * Kethra from the port windows: which way, how far off it is drawn (inside the camera's range), how big it looks
 * (its radius, in degrees), and what brings the greens of its map to those of the planet just flown to.
 */
const KETHRA = { toward: new THREE.Vector3(-1, 0.05, 0.1).normalize(), distance: 320, degrees: 22, tint: 0x8db09c } as const;
/** Toward the sun, from Kethra: from the upper left of whoever sits in the flight seat, where the flight had it come up. */
const SUN = new THREE.Vector3(0.38, 0.42, 0.78);

/** The band of the galaxy that the flight has in its sky (ApproachScene.ts), for the look out from the seat before it: blue, and slantwise across the glass. */
const BAND_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const BAND_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uGain;
  varying vec2 vUv;
  ${HASH}
  void main() {
    vec2 p = (vUv - 0.5) * vec2(3.2, 1.3);
    float across = p.y - 0.42 * p.x - 0.1 + (cNoise(p * 2.1 + 3.0) - 0.5) * 0.3;
    float band = exp(-across * across * 13.0);
    float cloud = 0.0;
    float amp = 0.5;
    vec2 q = p * 3.1 + vec2(cNoise(p * 1.7), cNoise(p * 1.7 + 9.0)) * 1.4;
    for (int i = 0; i < 5; i++) {
      cloud += cNoise(q) * amp;
      q = q * 2.03 + 11.7;
      amp *= 0.5;
    }
    float dust = smoothstep(0.42, 0.74, cNoise(p * 4.3 + cloud * 2.0 + 21.0));
    float k = band * smoothstep(0.22, 0.86, cloud) * (1.0 - 0.6 * dust * band);
    vec3 col = mix(vec3(0.05, 0.13, 0.32), vec3(0.36, 0.56, 1.0), smoothstep(0.45, 1.1, k * 1.5)) * k;
    vec2 e = abs(vUv - 0.5) * 2.0;
    col *= (1.0 - smoothstep(0.8, 1.0, e.x)) * (1.0 - smoothstep(0.7, 1.0, e.y));
    gl_FragColor = vec4(col * uGain, 1.0);
  }
`;

/** How far to either side of its bearing what hangs out there reaches (radians): Kethra by itself, and with the band behind it. */
const REACH = { world: THREE.MathUtils.degToRad(KETHRA.degrees * 1.2), band: THREE.MathUtils.degToRad(70) } as const;

const BAND = { radius: 455, height: 700, arc: THREE.MathUtils.degToRad(156) } as const;

interface Adrift {
  x: number;
  y: number;
  z: number;
  radius: number;
  drift: number;
  spin: number;
  seed: number;
}

export class Outlook {
  private batch: RockBatch | null = null;
  private model: THREE.BufferGeometry | null = null;
  private stone: THREE.ShaderMaterial | null = null;
  private readonly rocks: Adrift[] = [];
  private planet: PlanetInstance | null = null;
  /** Kethra's place in the sky, for the ship to draw it only while there is glass in sight that way (ShipInteriorScene.hung). */
  readonly hung = {
    object: new THREE.Group(),
    bearing: Math.atan2(-KETHRA.toward.x, -KETHRA.toward.z),
    reach: REACH.world,
  };
  /** Where the player's eye is, in the world: the planet's shader reads it off a camera. */
  private readonly eye = new THREE.PerspectiveCamera();
  private band: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial> | null = null;
  private reached = false;
  /** Seconds the seat has been looked out from. */
  private since = 0;
  private time = 0;

  /**
   * Builds both, for the room's warm-up to compile. The rocks go in `bay`, the Flight Bay's own group, so
   * they are drawn when it is, and lie out from `from`, the seat's eye, to port; Kethra goes in `sky`,
   * where it keeps its place among the stars. `noMerge` is told of the rocks: they move.
   */
  async prepare(o: { bay: THREE.Object3D; from: THREE.Vector3; sky: THREE.Object3D; noMerge: Set<THREE.Object3D>; low: boolean }): Promise<void> {
    const { from } = o;
    // Lit from over the shoulder of whoever looks out, so the faces toward them are the lit ones.
    this.stone = rockMaterial(
      PLACED_VERTEX,
      {
        sunDir: new THREE.Vector3(0.58, 0.6, -0.55).normalize(),
        rimDir: new THREE.Vector3(-0.66, 0.45, 0.6).normalize(),
        bounceDir: new THREE.Vector3(0, -1, 0),
        bounceColor: new THREE.Color(0x24344a).multiplyScalar(0.25),
        rimGain: 0.95,
      },
      {},
      { value: 1 },
    );
    this.model = unitRock(o.low ? 2 : 3, 0x51, 'chunky', new THREE.Vector3(1.1, 0.9, 1));
    this.batch = new RockBatch(this.model, this.stone, ROCKS + 1);
    o.noMerge.add(this.batch.mesh);
    o.bay.add(this.batch.mesh);
    const rand = mulberry32(0xc1ea);
    for (let i = 0; i < ROCKS; i++) {
      const near = i < NEAR;
      // Close, middling, and far off: most of them far, and small.
      const out = near ? 15 + i * 6 : i < NEAR + 6 ? 40 + rand() * 40 : 90 + rand() * 90;
      this.rocks.push({
        x: from.x - out,
        y: from.y + (near ? [-1.6, 4.6, -4.2][i] : (rand() - 0.32) * out * 0.42),
        z: from.z + (near ? [4, -7, 9][i] : (rand() * 2 - 1) * out * 0.8),
        radius: near ? [2.3, 2.0, 3.0][i] : 0.9 + rand() * 1.8,
        drift: near ? [-1.5, 1.1, -0.8][i] : (0.25 + rand() * 0.5) * (rand() < 0.5 ? -1 : 1),
        spin: near ? 0.16 : 0.12 + rand() * 0.3,
        seed: rand(),
      });
    }

    const at = KETHRA.toward.clone().multiplyScalar(KETHRA.distance);
    const kethra = PLANETS.find((p) => p.id === 'kethra')!;
    this.planet = buildPlanetInstance({ ...kethra, radius: KETHRA.distance * Math.sin(THREE.MathUtils.degToRad(KETHRA.degrees)) }, at, at.clone().addScaledVector(SUN, 1000), this.eye, undefined, KETHRA.tint);
    this.planet.group.name = 'kethra-outside';
    this.planet.group.rotation.set(0.32, 2.1, -0.42);
    // The air at its edge, blue where the sun is on it, as it was from the flight.
    const air = buildAir(0x7fc4ff);
    air.uniforms.uSunDir.value.copy(SUN).normalize();
    air.uniforms.uFade.value = 0.38;
    air.mesh.scale.setScalar(KETHRA.distance * Math.sin(THREE.MathUtils.degToRad(KETHRA.degrees)));
    this.planet.group.add(air.mesh);
    this.hung.object.add(this.planet.group);
    this.band = new THREE.Mesh(
      // Round the eye, not flat: a flat one this wide goes out past what the ship's camera draws.
      new THREE.CylinderGeometry(BAND.radius, BAND.radius, BAND.height, 48, 1, true, Math.atan2(at.x, at.z) - BAND.arc / 2, BAND.arc),
      new THREE.ShaderMaterial({ vertexShader: BAND_VERTEX, fragmentShader: BAND_FRAGMENT, uniforms: { uGain: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide }),
    );
    this.band.name = 'band-outside';
    this.band.visible = false;
    this.hung.object.add(this.band);
    o.sky.add(this.hung.object);
    this.setReached(this.reached);
    await Promise.all([rockTextures().ready, planetTexturesReady()]);
  }

  /** Whether the ship has been flown to Kethra: it is outside from then on, and the rocks are behind. */
  setReached(on: boolean): void {
    this.reached = on;
    if (this.planet) this.planet.group.visible = on;
    if (on && this.batch) {
      this.batch.begin();
      this.batch.end();
    }
  }

  /** The band of the galaxy beyond the glass, 0 to 1: only while the seat is being taken or left (wake/cine/seats.ts). */
  setBand(k: number): void {
    if (!this.band) return;
    this.band.visible = k > 0.002;
    this.hung.reach = this.band.visible ? REACH.band : REACH.world;
    if (!this.band.visible) this.since = 0;
    this.band.material.uniforms.uGain.value = 0.52 * k;
  }

  update(dt: number, camera: THREE.Camera): void {
    const { batch, planet } = this;
    if (!batch || !planet) return;
    this.time += dt;
    if (this.reached) {
      camera.getWorldPosition(this.eye.position);
      planet.group.rotateY(0.004 * dt);
      planet.update(this.time, dt);
      return;
    }
    if (this.band?.visible) this.since += dt;
    batch.begin();
    for (let i = 0; i < this.rocks.length; i++) {
      const r = this.rocks[i];
      // Slowly across the window and back: far enough out that the turn is never seen.
      batch.add(r.x, r.y, r.z + Math.sin(this.time * 0.05 * r.drift + r.seed * TAU) * 14, r.radius, this.time * r.spin + r.seed * TAU, r.seed);
    }
    // One comes by, close, as the player settles into the seat.
    if (this.since > 0) {
      const [r] = this.rocks;
      batch.add(r.x + 2, r.y + 1.2, r.z + 24 - 13 * this.since, 1.9, this.since * 0.8, 0.37);
    }
    batch.end();
  }

  dispose(): void {
    this.batch?.mesh.removeFromParent();
    this.batch?.dispose();
    this.model?.dispose();
    this.stone?.dispose();
    this.hung.object.removeFromParent();
    this.band?.geometry.dispose();
    this.band?.material.dispose();
    this.planet?.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
  }
}
