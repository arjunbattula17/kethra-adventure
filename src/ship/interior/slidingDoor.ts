import * as THREE from 'three';
import { WAKE } from '../../content/tuning';
import { ease } from '../../motion';

/**
 * A door leaf that slides sideways into the wall beside it. Shut, its collider fills the doorway;
 * open, the collider is empty and the way is clear. The same idea as the hatches on the Anchorage
 * (src/archive/planets/vessek/rooms.ts), written again here so nothing imports from the archive.
 *
 * A door is driven: the room calls update() each frame, so it stops with the engine when a panel
 * is open, and opening it takes WAKE.DOOR_OPEN_SECONDS of game time whatever the frame rate.
 */
export class SlidingDoor {
  readonly leaf: THREE.Object3D;
  /** Blocks the doorway until the leaf has slid most of the way clear. */
  readonly collider: THREE.Box3;
  /** The doorway as the shut door blocks it (tools/collision-check.mjs shuts a door on a player with it). */
  readonly closedBox: THREE.Box3;
  private readonly closed: number;
  private readonly travel: number;
  private readonly axis: 'x' | 'z';
  /** 0 shut, 1 open. */
  private slide = 0;
  private opening = false;
  private shudderLeft = 0;
  /** Called once, as the leaf starts to move: the room behind it is shown from here on. */
  onStartOpening: (() => void) | null = null;

  /**
   * @param leaf the leaf, at its shut position
   * @param doorway the box the shut door blocks
   * @param travel how far it slides along `axis` to open, signed
   * @param axis the way the wall it is in runs
   */
  constructor(leaf: THREE.Object3D, doorway: THREE.Box3, travel: number, axis: 'x' | 'z' = 'x') {
    this.leaf = leaf;
    this.axis = axis;
    this.closed = leaf.position[axis];
    this.travel = travel;
    this.closedBox = doorway.clone();
    this.collider = doorway.clone();
  }

  get isOpen(): boolean {
    return this.slide >= 1;
  }

  /** How far open, 0 to 1. */
  get openness(): number {
    return this.slide;
  }

  /** True from the moment it starts to open. */
  get isOpening(): boolean {
    return this.opening;
  }

  /** Slides it open. `at once` for a save that resumes with the door already open. */
  open(atOnce = false): void {
    if (this.opening) return;
    this.opening = true;
    this.onStartOpening?.();
    if (atOnce) {
      this.slide = 1;
      this.place();
    }
  }

  /** Shut again, at once: behind a cover, or out of sight. */
  shut(): void {
    this.opening = false;
    this.slide = 0;
    this.shudderLeft = 0;
    this.place();
  }

  /** A locked door, tried: it gives a short shudder and stays shut. */
  shudder(): void {
    if (!this.opening) this.shudderLeft = WAKE.DOOR_SHUDDER_SECONDS;
  }

  update(dt: number): void {
    if (this.opening && this.slide < 1) {
      this.slide = Math.min(1, this.slide + dt / WAKE.DOOR_OPEN_SECONDS);
      this.place();
    } else if (this.shudderLeft > 0) {
      this.shudderLeft = Math.max(0, this.shudderLeft - dt);
      // Two quick knocks against the frame, dying away.
      const k = this.shudderLeft / WAKE.DOOR_SHUDDER_SECONDS;
      this.leaf.position[this.axis] = this.closed + Math.sin(k * Math.PI * 4) * WAKE.DOOR_SHUDDER * k * Math.sign(this.travel);
    }
  }

  private place(): void {
    this.leaf.position[this.axis] = this.closed + this.travel * ease.standard(this.slide);
    // Clear to walk once the leaf is most of the way into the wall: a player pressing against it
    // steps through as it goes, and is never caught by it (PlayerController lets a body already
    // inside a collider move out of it).
    if (this.slide > 0.7) this.collider.makeEmpty();
    else this.collider.copy(this.closedBox);
  }
}
