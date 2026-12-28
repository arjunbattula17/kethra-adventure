import * as THREE from 'three';
import type { ShipInteriorScene } from '../ShipInteriorScene';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { contactShadow } from '../interior/fittings';
import { zoneAt } from '../interior/shipLayout';
import { speaking } from '../../ui/say';
import { FAR_OFF, ROOM_LENS } from '../../content/tuning';
import { Figure, forgetBodies, forgetCrewMaterial } from './Figure';
import type { PoseName } from './Figure';
import type { PersonId } from './looks';

/** How near the player is before somebody looks up at them. */
const NOTICE = 4.6;
/** How wide a person is to walk into. */
const GIRTH = 0.27;

interface Player {
  figure: Figure;
  collider: THREE.Box3;
  /** Whether they are aboard at all, for now. */
  here: boolean;
  route: { points: { x: number; z: number }[]; at: number; speed: number; done: () => void } | null;
  /** Something in particular to look at; the player otherwise. */
  watch: THREE.Vector3 | null;
  /** Somebody who does not look up: at their work, or asleep. */
  busy: boolean;
}

/** The soft dark under each of so many people, in one mesh whose squares go where they go. */
class Shadows {
  readonly mesh: THREE.Mesh;
  private readonly at: THREE.BufferAttribute;
  /** One square's corners, from its middle. */
  private readonly square: Float32Array;
  /** Where each one lies, across and along; NaN for one that is away. */
  private readonly laid: Float64Array;

  constructor(sheets: Parameters<typeof contactShadow>[0], n: number) {
    const one = contactShadow(sheets, 0.42, 0.42, 0.6);
    const flat = one.geometry.rotateX(-Math.PI / 2);
    this.square = flat.getAttribute('position').array.slice() as Float32Array;
    const geo = mergeGeometries(Array.from({ length: n }, () => flat), false)!;
    flat.dispose();
    this.at = geo.getAttribute('position') as THREE.BufferAttribute;
    this.at.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(geo, one.material);
    this.mesh.name = 'crew-shadows';
    this.mesh.renderOrder = one.renderOrder;
    // As wide as wherever they are.
    this.mesh.frustumCulled = false;
    this.laid = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) this.lay(i, null);
  }

  /** Puts the `i`-th under somebody, or away: a square of no size. */
  lay(i: number, under: { x: number; z: number } | null): void {
    if (i < 0) return;
    const { at, laid, square } = this;
    const x = under ? under.x : NaN;
    const z = under ? under.z : NaN;
    if (Object.is(laid[i * 2], x) && Object.is(laid[i * 2 + 1], z)) return;
    laid[i * 2] = x;
    laid[i * 2 + 1] = z;
    const corners = square.length / 3;
    for (let k = 0; k < corners; k++) {
      if (under) at.setXYZ(i * corners + k, x + square[k * 3], 0.0125, z + square[k * 3 + 2]);
      else at.setXYZ(i * corners + k, 0, -1, 0);
    }
    at.needsUpdate = true;
    this.mesh.visible = laid.some((v) => !Number.isNaN(v));
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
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
  /** Everybody's shadow on the deck, one square each: a single thing to draw, however many are in the room. */
  private shadows: Shadows | null = null;

  constructor(scene: ShipInteriorScene) {
    this.scene = scene;
  }

  /** Builds everybody, one at a time. */
  async build(ids: readonly PersonId[], pause: () => Promise<void>): Promise<void> {
    const { ship, player } = this.scene;
    this.shadows = new Shadows(ship.kit.s, ids.length);
    ship.kit.noMerge.add(this.shadows.mesh);
    this.scene.scene.add(this.shadows.mesh);
    for (const id of ids) {
      const figure = new Figure(id);
      const collider = new THREE.Box3().makeEmpty();
      player.colliders.push({ box: collider });
      ship.kit.noMerge.add(figure.mesh);
      this.scene.scene.add(figure.object);
      this.people.set(id, { figure, collider, here: false, route: null, watch: null, busy: false });
      this.show(id, false);
      await pause();
      figure.prepareFar();
      await pause();
    }
    this.scene.people = this;
  }

  /** Whoever is far enough off is drawn with their simpler body: asked by the scene for every place it is drawn from. */
  seenFrom(eye: THREE.Vector3, lens: number, low: boolean): void {
    const { PERSON, PERSON_BACK } = FAR_OFF;
    // Through a longer lens they are as big as somebody nearer.
    const nearer = Math.tan((lens * Math.PI) / 360) / Math.tan((ROOM_LENS * Math.PI) / 360);
    for (const { figure, here } of this.people.values()) {
      if (!here) continue;
      const { x, z } = figure.object.position;
      const off = Math.hypot(x - eye.x, z - eye.z) * nearer;
      const limit = low ? PERSON.LOW : PERSON.FULL;
      figure.far = off > (figure.far ? limit - PERSON_BACK : limit);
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
    if (!on) this.shadows?.lay([...this.people.keys()].indexOf(id), null);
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
    let i = -1;
    for (const [id, p] of this.people) {
      i++;
      if (!p.here) continue;
      const { figure, route } = p;
      const { position } = figure.object;
      if (route) this.step(p, dt);
      const zone = zoneAt(position.x, position.z);
      const seen = showAll || zone === null || sight.visible.has(zone);
      figure.object.visible = seen;
      this.shadows?.lay(i, seen && position.y < 0.2 ? position : null);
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
    }
    this.scene.people = null;
    this.shadows?.dispose();
    this.shadows = null;
    this.people.clear();
    forgetBodies();
    forgetCrewMaterial();
  }
}
