import * as THREE from 'three';
import { InputManager } from '../core/InputManager';

function isDescendantOf(node: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  let p: THREE.Object3D | null = node.parent;
  while (p) {
    if (p === ancestor) return true;
    p = p.parent;
  }
  return false;
}

export interface Interactable {
  object: THREE.Object3D;
  label: string | (() => string);
  range: number;
  onInteract: () => void;
  enabled?: () => boolean;
  /**
   * A target that gives way to every other: it is offered only with the crosshair on it, and only
   * when nothing else is on offer.
   */
  yields?: boolean;
}

function resolveLabel(it: Interactable): string {
  return typeof it.label === 'function' ? it.label() : it.label;
}

/**
 * cos(70°) — how far off straight ahead a target may sit and still be offered by the proximity
 * fallback below. Wider than the horizontal field of view, so nothing the player can actually see
 * is refused; narrow enough that nothing behind or beside them is offered.
 */
const MIN_FACING_DOT = 0.34;
/**
 * A layer no camera draws, for meshes that exist only to be aimed at: the ship keeps an interaction
 * target's original small meshes here after drawing the target as merged batches
 * (batchStaticGeometry.ts), so the crosshair tests the same shapes it always did. Only this system's
 * raycaster looks at it.
 */
export const RAYCAST_ONLY_LAYER = 1;

/** Scratch values for update(), which runs every frame and so allocates nothing. */
const _forward = new THREE.Vector3();
const _objPos = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _screenCentre = new THREE.Vector2(0, 0);

export class InteractionSystem {
  private interactables: Interactable[] = [];
  private raycaster = new THREE.Raycaster();
  private active: Interactable[] = [];
  private targets: THREE.Object3D[] = [];
  private hits: THREE.Intersection[] = [];
  private currentTarget: Interactable | null = null;
  private currentLabel: string | null = null;
  onPromptChange: (label: string | null) => void = () => {};

  constructor() {
    this.raycaster.layers.enable(RAYCAST_ONLY_LAYER);
  }

  register(interactable: Interactable): () => void {
    this.interactables.push(interactable);
    return () => {
      this.interactables = this.interactables.filter((i) => i !== interactable);
    };
  }

  /**
   * World-space origin of every registered target. Scenes that scatter decor procedurally use this
   * to keep a random rock from landing on something the player has to walk up to.
   */
  anchorPositions(): THREE.Vector3[] {
    return this.interactables.map((it) => it.object.getWorldPosition(new THREE.Vector3()));
  }

  clear(): void {
    this.interactables = [];
    this.currentTarget = null;
    // The prompt is global DOM, not scene-owned: without this, a prompt visible at the moment a
    // scene is disposed stays on screen for the whole next scene (seen as "Access Navigation
    // Console" floating over the scene that followed).
    if (this.currentLabel !== null) {
      this.currentLabel = null;
      this.onPromptChange(null);
    }
  }

  /** Drops the current target and hides its prompt, for frames when E must do nothing (a
   * cutscene); the next update picks the target up again. */
  release(): void {
    this.currentTarget = null;
    if (this.currentLabel !== null) {
      this.currentLabel = null;
      this.onPromptChange(null);
    }
  }

  update(camera: THREE.Camera): void {
    this.raycaster.setFromCamera(_screenCentre, camera);
    const camPos = camera.getWorldPosition(_camPos);

    const active = this.active;
    const targets = this.targets;
    active.length = 0;
    targets.length = 0;
    let maxRange = 0;
    for (const it of this.interactables) {
      if (it.yields || (it.enabled && !it.enabled())) continue;
      active.push(it);
      targets.push(it.object);
      if (it.range > maxRange) maxRange = it.range;
    }
    // Nothing past the longest range can be offered (a hit beyond its target's range is refused
    // below), and three.js skips any mesh whose bounding sphere starts beyond `far` without testing
    // its triangles. Same result, a fraction of the work when the crosshair crosses a detailed prop.
    this.raycaster.far = maxRange;
    const rayHits = this.hits;
    rayHits.length = 0;
    this.raycaster.intersectObjects(targets, true, rayHits);

    let best: Interactable | null = null;
    if (rayHits.length > 0) {
      const hit = rayHits[0];
      best =
        active.find((it) => it.object === hit.object || isDescendantOf(hit.object, it.object)) ?? null;
      if (best && hit.distance > best.range) best = null;
    }

    if (!best) {
      // Fall back to proximity so low/off-centre objects (consoles, floor items) are still
      // reachable when the crosshair ray misses them.
      //
      // Distance alone was not enough: it measures camera-to-origin and asks nothing about which
      // way the player is turned, so standing at the console facing the opposite wall still raised
      // "Access Navigation Console" — a prompt for something behind you, offering a key that acts
      // on something you cannot see. It also contradicted what the opening tutorial teaches, which
      // is to put a target in the centre of your view and then press E.
      //
      // The facing test is deliberately flattened to the horizontal plane. This fallback exists
      // *because* the player is looking over or under the thing, which is a pitch problem — letting
      // pitch veto it would break the case it is here for. Which way they are turned is a separate
      // question, and that is the one worth asking.
      camera.getWorldDirection(_forward);
      _forward.y = 0;
      _forward.normalize();
      let bestDist = Infinity;
      for (const it of active) {
        it.object.getWorldPosition(_objPos);
        const dist = camPos.distanceTo(_objPos);
        if (dist > it.range) continue;
        _toTarget.copy(_objPos).sub(camPos);
        _toTarget.y = 0;
        const flatDist = _toTarget.length();
        // Standing all but on top of it: there is no meaningful direction left to test.
        if (flatDist > 0.05 && _forward.dot(_toTarget) / flatDist < MIN_FACING_DOT) continue;
        if (dist < bestDist) {
          bestDist = dist;
          best = it;
        }
      }
    }

    if (!best) best = this.yielding();

    const label = best ? resolveLabel(best) : null;
    if (best !== this.currentTarget || label !== this.currentLabel) {
      this.currentTarget = best;
      this.currentLabel = label;
      this.onPromptChange(label);
    }

    if (this.currentTarget && InputManager.wasJustPressed('KeyE')) {
      this.currentTarget.onInteract();
    }
  }

  /** The target that gives way, if the crosshair is on one within its range. */
  private yielding(): Interactable | null {
    const rayHits = this.hits;
    for (const it of this.interactables) {
      if (!it.yields || (it.enabled && !it.enabled())) continue;
      rayHits.length = 0;
      this.raycaster.far = it.range;
      this.raycaster.intersectObject(it.object, true, rayHits);
      if (rayHits.length > 0) return it;
    }
    return null;
  }
}
