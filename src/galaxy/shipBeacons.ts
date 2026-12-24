import * as THREE from 'three';
import type { TitleShip } from './title/titleShip';

/** The top of the starboard blade tower, beside the bridge, in hull axes (+X nose, +Y up, +Z starboard). */
const TOWER_TOP = new THREE.Vector3(-0.69, 2.72, 0.5);

/** One light, its colour times its level: not drawn until a scene lights it. */
export class Beacon {
  readonly tint: THREE.Color;
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(color: number, lamp: THREE.BufferGeometry) {
    this.tint = new THREE.Color(color);
    this.mesh = new THREE.Mesh(lamp, new THREE.MeshBasicMaterial());
    this.mesh.visible = false;
  }

  light(level: number): void {
    this.mesh.visible = level > 0;
    this.mesh.material.color.copy(this.tint).multiplyScalar(level);
  }
}

/**
 * The Wren's two beacons, on top of its two blade towers: teal to starboard, red to port. The opening
 * and the ending blink them; the title has none. They ride the hull's own small heave.
 */
export class ShipBeacons {
  private readonly lamp = new THREE.SphereGeometry(0.07, 8, 6);
  readonly starboard = new Beacon(0x4fd8f0, this.lamp);
  readonly port = new Beacon(0xe0552f, this.lamp);

  constructor(ship: TitleShip) {
    this.starboard.mesh.position.copy(TOWER_TOP);
    this.port.mesh.position.set(TOWER_TOP.x, TOWER_TOP.y, -TOWER_TOP.z);
    ship.body.add(this.starboard.mesh, this.port.mesh);
  }

  dispose(): void {
    this.lamp.dispose();
    this.starboard.mesh.material.dispose();
    this.port.mesh.material.dispose();
  }
}
