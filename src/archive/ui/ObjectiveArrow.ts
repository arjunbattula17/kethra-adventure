import * as THREE from 'three';
import { ARROW } from '../content/tuning';
import { motion, SPRING } from '../motion';
import { stepSpring } from '../motion';

/**
 * The yellow objective arrow (DECISIONS D-44): a chunky chevron pointing down at whatever the
 * player is to do next, floating half a metre above it and bouncing. Bright yellow with a dark
 * outline so it reads against the dark cabin and the lit one alike, and unlit, so the ship's power
 * stages never dim it.
 *
 * It is drawn on top of the scene (no depth test), which would let it show through walls: the
 * director (ship/wake) only shows it when its target is in the room the player is in, or in sight
 * through an open door.
 *
 * Moving to a new target, it shrinks to nothing and pops up at the new place. The bounce is a ball's:
 * thrown up, slowing, falling back and off again without a pause, which catches the eye where a
 * steady bob did not. With reduced motion it bounces less and pulses in brightness as well.
 */
export class ObjectiveArrow {
  readonly object = new THREE.Group();
  private readonly fill: THREE.MeshBasicMaterial;
  private target: THREE.Vector3 | null = null;
  private pending: THREE.Vector3 | null | undefined;
  private shown = true;
  private readonly scale = { x: 0, v: 0 };
  private time = 0;
  private readonly base = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    // The chevron, drawn in metres: 0.34 wide, ARROW.HEIGHT tall, its arms 0.14 thick.
    const h = ARROW.HEIGHT / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-0.17, h);
    shape.lineTo(-0.17, h - 0.14);
    shape.lineTo(0, -h);
    shape.lineTo(0.17, h - 0.14);
    shape.lineTo(0.17, h);
    shape.lineTo(0, -h + 0.14);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false });
    geo.translate(0, 0, -0.035);
    this.fill = new THREE.MeshBasicMaterial({ color: ARROW.COLOR, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    const outline = new THREE.MeshBasicMaterial({ color: 0x0b0c0f, depthTest: false, depthWrite: false, fog: false });
    const edge = new THREE.Mesh(geo, outline);
    edge.scale.set(1.22, 1.16, 1.3);
    // After everything else in the frame, the outline first and the fill over it.
    edge.renderOrder = 998;
    const face = new THREE.Mesh(geo, this.fill);
    face.renderOrder = 999;
    this.object.add(edge, face);
    this.object.name = 'objective-arrow';
    // At scale zero until it has a target: in the scene from the start, so its program is compiled
    // with the room's and not in the frame it first appears.
    this.object.scale.setScalar(0.0001);
    scene.add(this.object);
  }

  /** Points at `point` (the target's interaction point, in world space), or at nothing. */
  setTarget(point: THREE.Vector3 | null): void {
    if (point && this.target && point.equals(this.target) && this.pending === undefined) return;
    this.pending = point ? point.clone() : null;
  }

  /** Whether the director lets it be seen right now (the same-room rule, cinematics, puzzles). */
  setShown(shown: boolean): void {
    this.shown = shown;
  }

  update(dt: number, camera: THREE.Camera): void {
    this.time += dt;
    // A new target: shrink away first, then move, then pop up.
    let want = this.target && this.shown ? 1 : 0;
    if (this.pending !== undefined) {
      if (this.scale.x > 0.05 && this.target) want = 0;
      else {
        this.target = this.pending;
        this.pending = undefined;
        this.scale.x = 0;
        this.scale.v = 0;
        want = this.target && this.shown ? 1 : 0;
      }
    }
    if (motion.reduced) {
      this.scale.x = want;
      this.scale.v = 0;
    } else if (want === 0) {
      // Out is plain and quick; the spring is for arriving.
      this.scale.x = Math.max(0, this.scale.x - dt / (ARROW.MOVE_SECONDS * 0.5));
      this.scale.v = 0;
    } else stepSpring(this.scale, 1, SPRING.settle, dt);
    const s = Math.max(0.0001, this.scale.x);
    this.object.scale.setScalar(s);
    this.object.visible = s > 0.001;
    if (!this.target) return;

    const phase = (this.time * ARROW.BOUNCE_HZ) % 1;
    const bounce = 4 * phase * (1 - phase) * ARROW.BOUNCE * (motion.reduced ? ARROW.BOUNCE_REDUCED : 1);
    this.base.copy(this.target);
    this.object.position.set(this.base.x, this.base.y + ARROW.ABOVE + ARROW.HEIGHT / 2 + bounce, this.base.z);
    // Turned about the vertical only, to face the camera: a billboard that stays upright.
    this.object.rotation.y = Math.atan2(camera.matrixWorld.elements[12] - this.object.position.x, camera.matrixWorld.elements[14] - this.object.position.z);
    // Reduced motion's smaller bounce comes with a gentle pulse of brightness.
    if (motion.reduced) this.fill.color.setHex(ARROW.COLOR).multiplyScalar(0.82 + 0.18 * Math.sin(this.time * 3));
  }

  dispose(): void {
    this.object.removeFromParent();
  }
}
