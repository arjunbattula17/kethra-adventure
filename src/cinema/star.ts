import * as THREE from 'three';
import { buildSkyFx } from '../galaxy/title/skyFx';
import type { SkyFx } from '../galaxy/title/skyFx';
import { smooth } from './timing';
import { unbounded } from './unbounded';

/** Something that can stand in front of the star: an ellipsoid in the space of `in`. */
export interface Occluder {
  in: THREE.Object3D;
  centre: THREE.Vector3;
  half: THREE.Vector3;
  /** Where the star begins to show past its edge and where it is clear, as multiples of its size: a hull is not an ellipsoid, a world is a ball. */
  edge?: readonly [number, number];
}

const HULL_EDGE = [0.82, 1.18] as const;
/** A world's edge, sharp but for its air. */
export const WORLD_EDGE = [0.992, 1.018] as const;

const _m = new THREE.Matrix4();
const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
const _p = new THREE.Vector3();
const _look = new THREE.Vector3();

/**
 * The star a shot is lit by, as its lens sees it: the title's glare (its core, its rays and streak, the
 * faint ghosts; galaxy/title/skyFx.ts) and the dust that hangs in its light. What the lens adds is not
 * in the scene, so nothing there can hide it: this works out how much of the star is clear of the ship
 * and the worlds, and the glare goes with it, a little late, as an eye would have it.
 */
export class Star {
  readonly group: THREE.Group;
  /** Toward it, in the world: a scene may move it. */
  readonly direction: THREE.Vector3;
  /** How bright the glare is, unhidden. */
  level = 1;
  /** How much of it is clear now, 0 to 1. */
  clear = 1;
  readonly occluders: Occluder[] = [];
  private readonly fx: SkyFx;
  private first = true;

  constructor(direction: THREE.Vector3, dust: { count: number; min: THREE.Vector3; size: THREE.Vector3; stream: THREE.Vector3 }) {
    this.direction = direction;
    this.fx = buildSkyFx({
      sunDir: direction,
      coreDistance: 1500,
      dust: { count: dust.count, boxMin: dust.min, boxSize: dust.size, stream: dust.stream },
      meteors: { area: [0, 0, 0, 0], heading: [0, 0], first: 1e9, every: [1e9, 1e9], seconds: 1, travel: 0, length: [0, 0], width: 0.01, brightness: 0 },
    });
    this.fx.setMeteors(false);
    // Nothing to draw until it is asked for: its glare is three quads, one of them half the picture.
    this.fx.setGlare(0);
    this.group = unbounded(this.fx.group);
    this.group.name = 'cinema-star';
  }

  /** Whether the lens still shows any of it. */
  get shown(): boolean {
    return this.lastLevel > 0.002;
  }
  private lastLevel = 0;

  setDust(k: number): void {
    this.fx.setDust(k);
  }

  update(camera: THREE.PerspectiveCamera, dt: number, elapsed: number): void {
    camera.updateMatrixWorld();
    camera.getWorldDirection(_look);
    // Behind the lens there is no glare (and its place on screen would be a mirror image).
    let clear = smooth((_look.dot(this.direction) - 0.15) / 0.2);
    for (const o of this.occluders) {
      if (clear <= 0) break;
      // The line of sight in the ellipsoid's own space, where it is a ball of radius 1.
      _m.copy(o.in.matrixWorld).invert();
      _o.copy(camera.position).applyMatrix4(_m).sub(o.centre).divide(o.half);
      _d.copy(camera.position).addScaledVector(this.direction, 1000).applyMatrix4(_m).sub(o.centre).divide(o.half).sub(_o).normalize();
      const along = -_o.dot(_d);
      if (along <= 0) continue;
      const miss = _p.copy(_o).addScaledVector(_d, along).length();
      const [hid, seen] = o.edge ?? HULL_EDGE;
      clear *= smooth((miss - hid) / (seen - hid));
    }
    this.clear = this.first ? clear : clear + (this.clear - clear) * Math.exp(-dt * 14);
    this.first = false;
    const k = this.level * this.clear;
    this.lastLevel = k;
    this.fx.setGlare(k > 0.002 ? k : 0);
    this.fx.update(camera, dt, elapsed);
  }

  dispose(): void {
    this.fx.dispose();
  }
}
