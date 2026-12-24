import * as THREE from 'three';
import { mulberry32 } from '../../core/rng';
import { PLACED_VERTEX, rockMaterial, rockTextures } from '../../galaxy/title/asteroids';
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
const ROCKS = 6;
/**
 * Kethra from the port windows: which way, how far off it is drawn (inside the camera's range), how big it looks
 * (its radius, in degrees), and what brings the greens of its map to those of the planet just flown to.
 */
const KETHRA = { toward: new THREE.Vector3(-1, 0.05, 0.1).normalize(), distance: 320, degrees: 25, tint: 0xb3d4f6 } as const;
/** Toward the sun, from Kethra: over the ship's shoulder, so most of the day side faces it. */
const SUN = new THREE.Vector3(0.62, 0.42, -0.66);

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
    reach: THREE.MathUtils.degToRad(KETHRA.degrees * 1.2),
  };
  /** Where the player's eye is, in the world: the planet's shader reads it off a camera. */
  private readonly eye = new THREE.PerspectiveCamera();
  private reached = false;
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
        rimGain: 0.3,
      },
      {},
      { value: 1 },
    );
    this.model = unitRock(o.low ? 2 : 3, 0x51, 'chunky', new THREE.Vector3(1.1, 0.9, 1));
    this.batch = new RockBatch(this.model, this.stone, ROCKS);
    o.noMerge.add(this.batch.mesh);
    o.bay.add(this.batch.mesh);
    const rand = mulberry32(0xc1ea);
    for (let i = 0; i < ROCKS; i++) {
      this.rocks.push({
        x: from.x - 46 - rand() * 50,
        y: from.y - 3 + rand() * 16,
        z: from.z + (rand() * 2 - 1) * 38,
        radius: 0.9 + rand() * 1.6,
        drift: (0.25 + rand() * 0.5) * (rand() < 0.5 ? -1 : 1),
        spin: 0.12 + rand() * 0.3,
        seed: rand(),
      });
    }

    const at = KETHRA.toward.clone().multiplyScalar(KETHRA.distance);
    const kethra = PLANETS.find((p) => p.id === 'kethra')!;
    this.planet = buildPlanetInstance({ ...kethra, radius: KETHRA.distance * Math.sin(THREE.MathUtils.degToRad(KETHRA.degrees)) }, at, at.clone().addScaledVector(SUN, 1000), this.eye, undefined, KETHRA.tint);
    this.planet.group.name = 'kethra-outside';
    this.planet.group.rotation.set(0.32, 2.1, -0.42);
    this.hung.object.add(this.planet.group);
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
    batch.begin();
    for (let i = 0; i < this.rocks.length; i++) {
      const r = this.rocks[i];
      // Slowly across the window and back: far enough out that the turn is never seen.
      batch.add(r.x, r.y, r.z + Math.sin(this.time * 0.05 * r.drift + r.seed * TAU) * 14, r.radius, this.time * r.spin + r.seed * TAU, r.seed);
    }
    batch.end();
  }

  dispose(): void {
    this.batch?.mesh.removeFromParent();
    this.batch?.dispose();
    this.model?.dispose();
    this.stone?.dispose();
    this.hung.object.removeFromParent();
    this.planet?.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
  }
}
