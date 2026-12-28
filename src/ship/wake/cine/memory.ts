import * as THREE from 'three';
import type { ShipInteriorScene } from '../../ShipInteriorScene';
import { DRIVE_LEVER } from '../../interior/shipLayout';
import { Fused, chamferBox, fusedMaterial, stillScreen } from '../../interior/fittings';
import { t } from '../../../content/strings';

/** The drive lever's grip as it leans at rest, from its pivot (zones/bridge.ts): how far out along the bar, and how far the bar leans. */
const GRIP = { pivot: 0.84, along: 0.45, lean: 0.62 } as const;

/**
 * What the player will not remember: their own right hand on the drive lever, in the dark, and a clock beyond it that
 * says 02:14. It is seen once, out of focus, for less than half a second (passingOut.ts). Made with the ship, so that
 * it is on the graphics card when it is wanted, and never drawn at any other time.
 */
export class Memory {
  readonly group = new THREE.Group();
  /** The clock's face, for the light it throws. */
  readonly clock: THREE.Vector3;

  constructor(scene: ShipInteriorScene) {
    const { kit } = scene.ship;
    const { f } = kit;
    const D = DRIVE_LEVER;
    const { group } = this;
    group.name = 'memory';
    group.visible = false;
    const { material } = fusedMaterial();
    kit.ownLight.add(material);

    // The hand, from the middle of the grip: four fingers over the bar and round under it, a thumb, the back of the
    // hand toward the eye, and the sleeve of a survey jacket.
    const skin = new THREE.MeshStandardMaterial({ color: 0xb98563, roughness: 0.75 });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x35506e, roughness: 0.95 });
    const a = new Fused();
    const round = (r: number, tube: number, arc: number, from: number) => new THREE.TorusGeometry(r, tube, 9, 14, arc).rotateZ(from).rotateY(Math.PI / 2);
    [-0.038, -0.013, 0.012, 0.036].forEach((x, i) => {
      a.add(round(0.05 - i * 0.0012, 0.0125 - i * 0.0007, 3.5 - i * 0.12, -0.75), skin, x, 0, 0);
      a.add(new THREE.SphereGeometry(0.0145 - i * 0.0006, 10, 8), skin, x, 0.05, 0.012);
    });
    a.add(round(0.047, 0.0145, 2.1, -2.4), skin, -0.066, 0, 0);
    a.add(chamferBox(0.1, 0.034, 0.09, 0.014), skin, -0.002, 0.048, 0.058, -0.32);
    a.add(new THREE.SphereGeometry(0.036, 14, 10).scale(1.15, 0.8, 1.1), skin, 0, 0.036, 0.1);
    const from = new THREE.Vector3(0.004, 0.028, 0.115);
    const to = new THREE.Vector3(0.07, -0.16, 0.56);
    const way = to.clone().sub(from);
    const arm = (r0: number, r1: number, k0: number, k1: number) => {
      const len = way.length() * (k1 - k0);
      return new THREE.CylinderGeometry(r1, r0, len, 16).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())).translate(...from.clone().addScaledVector(way, (k0 + k1) / 2).toArray());
    };
    a.add(arm(0.029, 0.034, 0, 0.2), skin);
    a.add(arm(0.043, 0.045, 0.13, 0.2), f.amber);
    a.add(arm(0.042, 0.062, 0.19, 1.2), sleeve);
    // A tool bag's strap, slipped down over the forearm.
    a.add(arm(0.058, 0.06, 0.52, 0.58), f.black);
    const hand = new THREE.Mesh(a.geometry(), material);
    hand.name = 'memory-hand';
    hand.position.set(D.x, GRIP.pivot + GRIP.along * Math.cos(GRIP.lean), D.z + GRIP.along * Math.sin(GRIP.lean));
    group.add(hand);

    // The clock beyond it, tilted up to the eye.
    this.clock = new THREE.Vector3(D.x + 0.13, 1.17, D.z - 0.3);
    const case_ = new THREE.Mesh(new Fused().add(chamferBox(0.56, 0.27, 0.05, 0.014), f.black).geometry(), material);
    const face = stillScreen(kit.s, 'memory-clock', 0.5, 0.21, 300, (g, w, h) => {
      g.fillStyle = '#0c0303';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ff5038';
      g.font = `700 ${Math.round(h * 0.98)}px Rajdhani, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t('pro.memory.clock'), w / 2, h * 0.55);
    });
    for (const part of [case_, face]) {
      part.position.copy(this.clock);
      part.rotation.set(-0.42, 0.04, 0);
      part.name = 'memory-clock';
      group.add(part);
    }
    face.position.add(new THREE.Vector3(0, 0, 0.027).applyEuler(face.rotation));
    for (const part of [hand, case_, face]) {
      part.castShadow = part.receiveShadow = false;
      kit.noMerge.add(part);
    }
    scene.scene.add(group);
  }
}
