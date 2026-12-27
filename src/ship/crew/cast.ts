import * as THREE from 'three';
import type { ShipInteriorScene } from '../ShipInteriorScene';
import { contactShadow } from '../interior/fittings';
import { zoneAt } from '../interior/shipLayout';
import { speaking } from '../../ui/say';
import { Figure, forgetBodies, forgetCrewMaterial } from './Figure';
import type { PoseName } from './Figure';
import type { PersonId } from './looks';

/** How near the player is before somebody looks up at them. */
const NOTICE = 4.6;
/** How wide a person is to walk into. */
const GIRTH = 0.27;

interface Player {
  figure: Figure;
  shadow: THREE.Mesh;
  collider: THREE.Box3;
  /** Whether they are aboard at all, for now. */
  here: boolean;
  route: { points: { x: number; z: number }[]; at: number; speed: number; done: () => void } | null;
  /** Something in particular to look at; the player otherwise. */
  watch: THREE.Vector3 | null;
  /** Somebody who does not look up: at their work, or asleep. */
  busy: boolean;
}

/**
 * Everybody in the story, as the ship has them: where each stands, sits or runs, and who is looking at whom
 * (DECISIONS D-64). Built with the room and hidden, so that whoever walks in later is already on the
 * graphics card; only those in a room that is in view are moved.
 */
export class Cast {
  private readonly scene: ShipInteriorScene;
  private readonly people = new Map<PersonId, Player>();
  private readonly eye = new THREE.Vector3();

  constructor(scene: ShipInteriorScene) {
    this.scene = scene;
  }

  /** Builds everybody, one at a time. */
  async build(ids: readonly PersonId[], pause: () => Promise<void>): Promise<void> {
    const { ship, player } = this.scene;
    for (const id of ids) {
      const figure = new Figure(id);
      const shadow = contactShadow(ship.kit.s, 0.42, 0.42, 0.6);
      shadow.name = `shadow-${id}`;
      const collider = new THREE.Box3().makeEmpty();
      player.colliders.push({ box: collider });
      ship.kit.noMerge.add(figure.mesh);
      ship.kit.noMerge.add(shadow);
      this.scene.scene.add(figure.object, shadow);
      this.people.set(id, { figure, shadow, collider, here: false, route: null, watch: null, busy: false });
      this.show(id, false);
      await pause();
    }
  }

  get(id: PersonId): Figure {
    return this.people.get(id)!.figure;
  }

  isHere(id: PersonId): boolean {
    return this.people.get(id)?.here ?? false;
  }

  /** Puts somebody somewhere, in a pose: at once. `solid`: the player goes round them. */
  place(id: PersonId, at: { x: number; z: number; yaw: number; y?: number }, pose: PoseName, opts: { solid?: boolean; busy?: boolean; seated?: boolean } = {}): Figure {
    const p = this.people.get(id)!;
    p.route = null;
    p.watch = null;
    p.busy = opts.busy ?? false;
    p.figure.speed = 0;
    p.figure.worry = 0;
    p.figure.awake = 1;
    p.figure.lookAt(null);
    p.figure.place(at.x, at.z, at.yaw, at.y ?? 0);
    p.figure.setPose(pose, 0);
    this.show(id, true);
    this.solid(p, opts.solid ?? true);
    return p.figure;
  }

  private solid(p: Player, on: boolean): void {
    const { x, z } = p.figure.object.position;
    if (on) p.collider.set(new THREE.Vector3(x - GIRTH, 0, z - GIRTH), new THREE.Vector3(x + GIRTH, 1.8, z + GIRTH));
    else p.collider.makeEmpty();
  }

  hide(id: PersonId): void {
    const p = this.people.get(id);
    if (!p) return;
    p.route = null;
    p.collider.makeEmpty();
    this.show(id, false);
  }

  hideAll(): void {
    for (const id of this.people.keys()) this.hide(id);
  }

  private show(id: PersonId, on: boolean): void {
    const p = this.people.get(id)!;
    p.here = on;
    p.figure.object.visible = on;
    p.shadow.visible = on;
  }

  /** Looks at something in particular, or at the player again with null. */
  watch(id: PersonId, at: THREE.Vector3 | null): void {
    this.people.get(id)!.watch = at;
  }

  /** Walks or runs along some points; resolves when they get there. Whoever is in the way is gone round by them, not they by us. */
  go(id: PersonId, points: { x: number; z: number }[], speed: number, pose: PoseName = 'stand'): Promise<void> {
    const p = this.people.get(id)!;
    p.route?.done();
    p.figure.setPose(pose, 0.4);
    p.collider.makeEmpty();
    p.busy = false;
    return new Promise((done) => (p.route = { points, at: 0, speed, done }));
  }

  update(dt: number): void {
    const { camera, sight, showAll } = this.scene;
    camera.getWorldPosition(this.eye);
    const talks = speaking();
    for (const [id, p] of this.people) {
      if (!p.here) continue;
      const { figure, route } = p;
      const { position } = figure.object;
      if (route) this.step(p, dt);
      const zone = zoneAt(position.x, position.z);
      const seen = showAll || zone === null || sight.visible.has(zone);
      figure.object.visible = seen;
      p.shadow.visible = seen && position.y < 0.2;
      p.shadow.position.set(position.x, 0.0125, position.z);
      if (!seen && !route) continue;
      figure.talking = talks === id;
      const near = this.eye.distanceTo(position) < NOTICE;
      figure.lookAt(p.watch ?? ((near && !p.busy && !route) || (talks === id && !route) ? this.eye : null));
      figure.update(dt);
    }
  }

  private step(p: Player, dt: number): void {
    const route = p.route!;
    const { figure } = p;
    const at = figure.object.position;
    let left = route.speed * dt;
    while (left > 0 && route.at < route.points.length) {
      const to = route.points[route.at];
      const dx = to.x - at.x;
      const dz = to.z - at.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.001) {
        // They turn into their way as they go, quicker the faster they are going.
        const want = Math.atan2(dx, dz);
        const now = figure.object.rotation.y;
        const turn = Math.atan2(Math.sin(want - now), Math.cos(want - now));
        figure.object.rotation.y = now + turn * Math.min(1, dt * (5 + route.speed * 1.4));
      }
      if (d > left) {
        at.x += (dx / d) * left;
        at.z += (dz / d) * left;
        left = 0;
      } else {
        at.x = to.x;
        at.z = to.z;
        left -= d;
        route.at++;
      }
    }
    figure.speed = route.speed;
    if (route.at < route.points.length) return;
    figure.speed = 0;
    p.route = null;
    route.done();
  }

  dispose(): void {
    for (const p of this.people.values()) {
      p.route?.done();
      p.figure.dispose();
      p.shadow.removeFromParent();
      p.shadow.geometry.dispose();
    }
    this.people.clear();
    forgetBodies();
    forgetCrewMaterial();
  }
}
