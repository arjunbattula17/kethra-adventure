import * as THREE from 'three';
import type { ShipInteriorScene } from '../ShipInteriorScene';
import type { Fixture } from '../interior/zoneKit';
import type { DoorGuest } from '../interior/autoDoor';
import { LOCKED_IDS, PORTALS, WREN_IDS, ZONES, zoneAt } from '../interior/shipLayout';
import { RAYCAST_ONLY_LAYER } from '../../player/InteractionSystem';
import { ORION } from '../../content/tuning';
import { OrionSounds } from '../../audio/orionSounds';
import { speaking } from '../../ui/say';
import { motion } from '../../motion';
import type { Steps } from '../../core/prepare';
import { OrionBody } from './body';
import { OrionGait } from './gait';
import { OrionMind } from './mind';
import type { Goal, Senses } from './mind';
import { OrionNav, navPath } from './nav';

const _eye = new THREE.Vector3();
const _right = new THREE.Vector3();

/** What the ship is doing round it, this frame. */
export interface Aboard {
  /** The player is somewhere it is too: aboard, and it is up and about. */
  about: boolean;
  /** The player has the game to themselves. Otherwise it comes to rest where it is. */
  live: boolean;
  /** The ship's lamps are out, or failing: its own is lit. */
  dark: boolean;
}

/**
 * ORION's walking frame aboard the Wren: the body (body.ts), its walk (gait.ts), its way-finding (nav.ts) and what it does
 * (mind.ts), joined to the game. This file is the only one of them that knows the scene.
 *
 * It keeps no map of its own: the rooms and openings are shipLayout's, the solid things are the player's colliders, a
 * locked door is open when its own collider says so, a door that opens by itself opens for it when its way goes through
 * it, and what the player is to do next is what the director points at (`aim`).
 *
 * It is no obstacle (the player's colliders do not include it; it steps out of the way), and E on it gives way to every
 * other target. In a puzzle, a seat or a scripted scene it rests where it stands. Where a scene takes the player somewhere
 * else it is out of sight until they have the game back, and then comes up from where they were not looking.
 */
export class Orion {
  /** Public, like the director, so the tools in tools/ can read them through __DEBUG__. */
  readonly body = new OrionBody();
  readonly gait = new OrionGait(ORION);
  readonly nav: OrionNav;
  readonly mind: OrionMind;
  /** What the crosshair finds. */
  readonly proxy: THREE.Mesh;
  readonly goal: Goal = { x: 0, z: 0, tx: 0, tz: 0, by: null };
  readonly senses: Senses = { px: 0, pz: 0, yaw: 0, held: true, talking: false, speaking: false, watched: false, goal: null };

  private readonly scene: ShipInteriorScene;
  private readonly sounds = new OrionSounds();
  private readonly fixture: Fixture;
  /** The locked doors and the bulkheads: each one's collider, which is empty while the way through is clear, and how it last stood. */
  private readonly doors: { id: string; collider: THREE.Box3; open: boolean; bulkhead: boolean }[];
  /** What stands in its way and may yet move: the locked doors' leaves. */
  private readonly solids: ShipInteriorScene['player']['colliders'];
  /** Where it does not stand about: at anything the player walks up to and uses. */
  private keepOff: Float32Array = new Float32Array(0);
  private readonly guest: DoorGuest;
  private readonly index = new Map(PORTALS.map((p, i) => [p.id, i]));
  /** It is in the ship, up, and where the player can come upon it. */
  private out = false;
  /** How long its body has gone undrawn: the body is told when it is next drawn. */
  private unseen = 0;
  private lit = 0;
  private spoke = false;
  private drowsy = false;
  private lastX = NaN;
  private lastZ = NaN;

  static nav(): OrionNav {
    return new OrionNav(ORION, WREN_IDS.map((id) => ZONES[id]), PORTALS, zoneAt);
  }

  /** @param nav what it finds its way with: some milliseconds of work, for a build to have in a step of its own */
  constructor(scene: ShipInteriorScene, nav = Orion.nav()) {
    this.scene = scene;
    this.nav = nav;
    const { kit, autos, doors, story } = scene.ship;
    // The player's colliders, but for the leaves that part for it.
    const leaves = new Set(autos.doors.map((door) => door.collider));
    const locked = new Set(LOCKED_IDS.map((id) => doors[id].door.collider));
    this.solids = scene.player.colliders.filter(({ box }) => locked.has(box));
    nav.settle(scene.player.colliders.filter(({ box }) => !leaves.has(box) && !locked.has(box)));
    nav.build(this.solids, this.keepOff);
    this.doors = [
      ...LOCKED_IDS.map((id) => ({ id: id as string, collider: doors[id].door.collider, open: false, bulkhead: false })),
      ...story.bulkheads.openings.map(({ portal, collider }) => ({ id: portal, collider, open: true, bulkhead: true })),
    ];

    const { visible } = scene.sight;
    this.mind = new OrionMind(ORION, this.gait, nav, [navPath(), navPath(), navPath()], (x, z) => {
      const zone = zoneAt(x, z);
      return zone === null || !visible.has(zone);
    }, Math.random);

    // In the scene from the start, so the room's warm-up compiles its program and uploads its skin.
    const { mesh } = this.body;
    kit.noMerge.add(mesh);
    // Its lamps are its own, whatever the ship's power.
    kit.ownLight.add(mesh.material);
    scene.scene.add(mesh);
    const pad = 2 * ORION.TALK_PAD;
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(4 * ORION.SLAB_W + 3 * ORION.SLAB_GAP + pad, ORION.HEIGHT + pad, ORION.SLAB_D + pad), mesh.material);
    this.proxy.position.y = ORION.HEIGHT / 2;
    this.proxy.layers.set(RAYCAST_ONLY_LAYER);
    mesh.add(this.proxy);
    this.fixture = { zone: 'watch', x: 0, y: ORION.HEIGHT, z: 0, color: ORION.LIGHT.COLOR, intensity: 0, distance: ORION.LIGHT.REACH, own: true, cue: true, keep: 3 };
    this.guest = { x: 0, z: 0, through: (id) => this.mind.goesBy(this.index.get(id) ?? -1) };
    this.body.update(0, this.gait.pose, 'sleep', false);
    this.show(false);
  }

  /**
   * Reads the deck again with everything the player can use in place, and finds a way to the middle of every room. The first
   * of these are many times slower than those after them, while the browser compiles the code for them: they are had here,
   * before the ship is first seen, and not as it first sets off.
   */
  *warm(): Steps<void> {
    const { nav } = this;
    this.keepOff = new Float32Array(this.scene.interaction.anchorPositions().flatMap((p) => [p.x, p.z, ORION.KEEP_OFF]));
    nav.build(this.solids, this.keepOff);
    const way = navPath();
    for (const id of WREN_IDS) {
      yield;
      nav.route(-3, 14, (ZONES[id].x0 + ZONES[id].x1) / 2, (ZONES[id].z0 + ZONES[id].z1) / 2, way);
      nav.ease(way);
    }
  }

  /** Whether it is about, to be seen and spoken to. */
  get here(): boolean {
    return this.out;
  }

  /** What the player is to do next: the thing, where they stand for it, and where it should stand meanwhile if that matters. */
  aim(target: THREE.Vector3 | null, stand: { x: number; z: number } | null, by: { x: number; z: number } | null = null): void {
    if (target && stand) this.senses.goal = Object.assign(this.goal, { x: stand.x, z: stand.z, tx: target.x, tz: target.z, by });
    else this.senses.goal = null;
    this.mind.changed();
  }

  /** Up, and standing at a place a scene has for it, where it stays until there is somewhere to lead. */
  station(x: number, z: number, yaw: number): void {
    const { position } = this.scene.player.rig;
    this.lastX = position.x;
    this.lastZ = position.z;
    this.drowsy = false;
    this.aim(null, null);
    this.mind.place(x, z, yaw);
    this.mind.stay(true);
    this.lit = 0;
    this.show(true);
  }

  /** The next time it is put down it is still asleep, and gets up. */
  sleep(): void {
    this.drowsy = true;
    this.show(false);
  }

  /** The player is talking to it, or has done. */
  talk(on: boolean): void {
    this.senses.talking = on;
  }

  private show(on: boolean): void {
    this.out = on;
    this.body.mesh.visible = on;
    this.scene.ship.autos.guest = on ? this.guest : null;
    if (!on) this.shine(false);
    if (!on) this.sounds.place(99, 0, false);
  }

  /** Its lamp among the ship's, or not. */
  private shine(on: boolean): void {
    const { fixtures } = this.scene.ship.kit;
    const i = fixtures.indexOf(this.fixture);
    if (on && i < 0) fixtures.push(this.fixture);
    else if (!on && i >= 0) fixtures.splice(i, 1);
  }

  /** The locked doors and the bulkheads as they stand: one that has opened, or shut, means the deck is read again. */
  private readDoors(): void {
    let changed = false;
    for (const door of this.doors) {
      const open = door.collider.isEmpty();
      if (open === door.open) continue;
      door.open = open;
      if (door.bulkhead ? this.nav.seal(door.id, !open) : this.nav.setOpen(door.id, open)) changed = true;
    }
    if (changed) this.reread();
  }

  private reread(): void {
    this.nav.build(this.solids, this.keepOff);
    this.mind.changed();
  }

  update(dt: number, { about, live, dark }: Aboard): void {
    const { scene, mind, gait, body, senses } = this;
    const { rig, yaw } = scene.player;
    const { x, z } = rig.position;
    // Taken somewhere else, behind a cover or a cut: it is not to be seen there till they have the game back.
    const moved = Math.hypot(x - this.lastX, z - this.lastZ) > 12 * dt + 1.2;
    this.lastX = x;
    this.lastZ = z;
    senses.px = x;
    senses.pz = z;
    senses.yaw = yaw;
    if (!about || moved) {
      if (this.out) this.show(false);
      if (!about) return;
    }
    if (!this.out) {
      if (!live) return;
      this.readDoors();
      mind.board(senses, !this.drowsy);
      if (this.drowsy) mind.wake();
      this.drowsy = false;
      this.lit = 0;
      this.show(true);
    }
    this.readDoors();
    // Spoken to, it is not held, though the player's feet are: it turns to them.
    senses.held = !live && !senses.talking;
    senses.speaking = speaking() === 'orion';
    if (senses.speaking && !this.spoke) this.sounds.chirp();
    this.spoke = senses.speaking;

    const eye = scene.camera.getWorldPosition(_eye);
    const zone = zoneAt(gait.x, gait.z);
    const drawn = scene.showAll || zone === null || scene.sight.visible.has(zone);
    senses.watched = drawn && Math.hypot(gait.x - eye.x, gait.z - eye.z) < ORION.LOD_FAR;
    mind.update(dt, senses);
    const { pose } = gait;
    this.guest.x = gait.x;
    this.guest.z = gait.z;

    // Heard from where it stands: nearer is louder, and to the side it is on.
    const dx = gait.x - eye.x;
    const dz = gait.z - eye.z;
    const far = Math.hypot(dx, dz);
    _right.setFromMatrixColumn(scene.camera.matrixWorld, 0);
    this.sounds.place(far, far > 0.01 ? (dx * _right.x + dz * _right.z) / far : 0, mind.awake > 0);
    for (let i = 0; i < gait.eventCount; i++) {
      const e = gait.events[i];
      if (e.type === 'plant') this.sounds.step(e.amount);
      else if (e.type === 'lift') this.sounds.lift();
      else if (e.type === 'pivot') this.sounds.servo(e.amount);
      else this.sounds.click();
    }

    // Drawn while its room is, and never round the eye itself: somebody walking through it does not see its inside.
    const shown = drawn && far > ORION.CLOSE;
    body.mesh.visible = shown;
    if (shown) {
      body.update(dt + this.unseen, pose, mind.lamp, far > ORION.LOD_FAR);
      this.unseen = 0;
    } else this.unseen += dt;

    // Its lamp, in a ship that has none: before the slabs, on the side the player is.
    this.lit += ((dark ? mind.awake : 0) - this.lit) * Math.min(1, dt * 3);
    this.shine(this.lit > 0.02);
    if (zone) this.fixture.zone = zone;
    const wait = mind.lamp === 'wait' ? 0.75 + 0.25 * Math.sin(motion.gameTime * ORION.WAIT_BLINK_HZ * Math.PI * 2) : 1;
    this.fixture.intensity = ORION.LIGHT.STRENGTH * this.lit * wait;
    const side = far > 0.01 ? Math.min(ORION.LIGHT.OUT, far * 0.6) / far : 0;
    this.fixture.x = pose.x - dx * side;
    this.fixture.y = ORION.LIGHT.HEIGHT;
    this.fixture.z = pose.z - dz * side;
  }

  dispose(): void {
    this.show(false);
    this.sounds.dispose();
    this.proxy.geometry.dispose();
    this.body.dispose();
  }
}
