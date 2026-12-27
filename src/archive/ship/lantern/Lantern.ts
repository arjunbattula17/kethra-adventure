import * as THREE from 'three';
import type { ShipInteriorScene } from '../ShipInteriorScene';
import { Fused, chamferBox, fusedMaterial, paintedLight } from '../interior/fittings';
import type { Fixture } from '../interior/zoneKit';
import type { DoorGuest } from '../interior/autoDoor';
import { LOCKED_IDS, PORTALS, WREN_IDS, ZONES, zoneAt } from '../interior/shipLayout';
import { RAYCAST_ONLY_LAYER } from '../../player/InteractionSystem';
import { OrionNav, navPath } from '../guide/nav';
import { LANTERN, NAVIGATE } from '../../content/tuning';
import { LanternSounds } from '../../audio/lanternSounds';
import { speaking } from '../../ui/say';
import { motion } from '../../motion';
import type { Steps } from '../../core/prepare';
import { LanternMind } from './mind';
import type { LanternSenses } from './mind';

const TAU = Math.PI * 2;
const _to = new THREE.Vector3();
const _right = new THREE.Vector3();

/**
 * ORION's Lantern (the story bible's guide): a drone the size of a table lamp, a rounded body with one amber
 * band of light that brightens as ORION speaks and a soft light downward. Where it goes is mind.ts's; this is
 * its body, its one light (from the ship's pool of them), its sounds, and the doors that part for it.
 *
 * One draw for the body and one for the light it throws on the deck. It is out of sight in a cutscene, a
 * puzzle and off the ship, and there again, ahead of the player, when they have the game back.
 */
export class Lantern {
  readonly mind: LanternMind;
  readonly mesh: THREE.Mesh;
  /** What the crosshair finds. */
  readonly proxy: THREE.Mesh;
  private readonly scene: ShipInteriorScene;
  private readonly pool: THREE.Mesh;
  private readonly glow: { value: number };
  private readonly fixture: Fixture;
  private readonly sounds = new LanternSounds();
  private readonly senses: LanternSenses = { px: 0, pz: 0, yaw: 0, goal: null };
  private readonly goal = { x: 0, z: 0, tx: 0, tz: 0 };
  private readonly doors: { id: string; collider: THREE.Box3; open: boolean }[];
  private readonly solids: ShipInteriorScene['player']['colliders'];
  private readonly guest: DoorGuest;
  private readonly index = new Map(PORTALS.map((p, i) => [p.id, i]));
  private out = false;
  private bright: number = LANTERN.GLOW;
  private tilt = 0;
  private roll = 0;
  private was = 'idle';
  private pulsed = -1;
  private spoke = false;
  /** How far it has come up since it was last away, 0 to 1. */
  private up = 0;

  static nav(): OrionNav {
    return new OrionNav(NAVIGATE, WREN_IDS.map((id) => ZONES[id]), PORTALS, zoneAt);
  }

  constructor(scene: ShipInteriorScene, nav = Lantern.nav()) {
    this.scene = scene;
    const { kit, autos, doors } = scene.ship;
    // The player's colliders, but for the leaves that part for it.
    const leaves = new Set(autos.doors.map((door) => door.collider));
    const locked = new Set(LOCKED_IDS.map((id) => doors[id].door.collider));
    this.solids = scene.player.colliders.filter(({ box }) => locked.has(box));
    nav.settle(scene.player.colliders.filter(({ box }) => !leaves.has(box) && !locked.has(box)));
    nav.build(this.solids, []);
    this.doors = LOCKED_IDS.map((id) => ({ id, collider: doors[id].door.collider, open: false }));
    this.mind = new LanternMind(LANTERN, nav);

    const { material, glow } = fusedMaterial();
    material.name = 'lantern';
    this.glow = glow;
    this.mesh = new THREE.Mesh(shape(kit.f), material);
    this.mesh.name = 'lantern';
    this.mesh.rotation.order = 'YXZ';
    this.proxy = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), material);
    this.proxy.layers.set(RAYCAST_ONLY_LAYER);
    this.mesh.add(this.proxy);
    this.pool = paintedLight(kit.s, 'pool', 3.4, 3.4, LANTERN.LIGHT.COLOR, 0.3);
    this.pool.rotation.x = -Math.PI / 2;
    this.pool.name = 'lantern-pool';
    kit.noMerge.add(this.mesh);
    kit.noMerge.add(this.pool);
    // Its light is its own, whatever the ship's power.
    kit.ownLight.add(material);
    scene.scene.add(this.mesh, this.pool);
    this.fixture = { zone: 'watch', x: 0, y: LANTERN.HEIGHT, z: 0, color: LANTERN.LIGHT.COLOR, intensity: LANTERN.LIGHT.STRENGTH, distance: LANTERN.LIGHT.REACH, own: true, cue: true, keep: 3 };
    this.guest = { x: 0, z: 0, through: (id) => this.goesBy(this.index.get(id) ?? -1) };
    this.show(false);
  }

  /** Reads the deck and finds a way to every room and back, so that the browser has compiled the code for it before it is wanted. */
  *warm(): Steps<void> {
    const way = navPath();
    for (const id of WREN_IDS) {
      yield;
      this.mind.nav.route(-3, 14, (ZONES[id].x0 + ZONES[id].x1) / 2, (ZONES[id].z0 + ZONES[id].z1) / 2, way);
      this.mind.nav.ease(way);
    }
  }

  /** Whether an opening is on the way it is leading. */
  private goesBy(portal: number): boolean {
    const { way, state } = this.mind;
    if (state !== 'lead' && state !== 'back') return false;
    for (let i = 0; i < way.doorCount; i++) if (way.doors[i] === portal) return true;
    return false;
  }

  get here(): boolean {
    return this.out;
  }

  /** What the player is to do next: the thing, and where they stand for it. */
  aim(target: THREE.Vector3 | null, stand: { x: number; z: number } | null): void {
    if (!target || !stand) {
      this.senses.goal = null;
      this.mind.changed();
      return;
    }
    Object.assign(this.goal, { x: stand.x, z: stand.z, tx: target.x, tz: target.z });
    this.senses.goal = this.goal;
    this.mind.changed();
  }

  private show(on: boolean): void {
    this.out = on;
    this.mesh.visible = on;
    this.pool.visible = on;
    const { fixtures } = this.scene.ship.kit;
    const i = fixtures.indexOf(this.fixture);
    if (on && i < 0) fixtures.push(this.fixture);
    else if (!on && i >= 0) fixtures.splice(i, 1);
    this.scene.ship.autos.guest = on ? this.guest : null;
    if (!on) this.sounds.place(99, 0, false);
  }

  private readDoors(): void {
    let changed = false;
    for (const door of this.doors) {
      const open = door.collider.isEmpty();
      if (open === door.open) continue;
      door.open = open;
      if (this.mind.nav.setOpen(door.id, open)) changed = true;
    }
    if (!changed) return;
    this.mind.nav.build(this.solids, []);
    this.mind.changed();
  }

  /** Something solid has come or gone that is not a door (a bulkhead): the deck is read again. */
  reread(): void {
    this.mind.nav.build(this.solids, []);
    this.mind.changed();
  }

  /**
   * Once a frame. `live`: the player has the game, aboard. `dark`: on emergency power, when its light is
   * stronger. Away and back again it is put down ahead of the player, and its light comes up.
   */
  update(dt: number, live: boolean, dark: boolean): void {
    const { scene, mind, senses, mesh } = this;
    const { rig, yaw } = scene.player;
    senses.px = rig.position.x;
    senses.pz = rig.position.z;
    senses.yaw = yaw;
    if (!live) {
      if (this.out) this.show(false);
      this.up = 0;
      return;
    }
    this.readDoors();
    if (!this.out) {
      this.show(true);
      mind.board(senses);
    }
    this.up = Math.min(1, this.up + dt / 0.45);
    mind.step(dt, senses);

    const zone = zoneAt(mind.x, mind.z);
    if (zone) this.fixture.zone = zone;
    this.guest.x = mind.x;
    this.guest.z = mind.z;
    const seen = zone === null || scene.sight.visible.has(zone);
    mesh.visible = seen;
    // On the lowest setting its lamp alone does for a lit deck: what it throws on the floor is a call of its own.
    this.pool.visible = seen && (dark || !scene.lowered);

    // Its light: speaking, waiting, or simply there.
    const time = motion.gameTime;
    const talks = speaking() === 'orion';
    if (talks && !this.spoke) this.sounds.chirp();
    this.spoke = talks;
    let want: number = LANTERN.GLOW;
    if (talks) want = LANTERN.GLOW_SPEAK * (0.8 + 0.2 * Math.sin(time * 11) * Math.sin(time * 4.3));
    else if (mind.state === 'wait') {
      const beat = time * LANTERN.WAIT_HZ;
      want = LANTERN.GLOW * (0.55 + 0.95 * (0.5 - 0.5 * Math.cos(beat * TAU)) ** 2);
      if (Math.floor(beat) !== this.pulsed) {
        this.pulsed = Math.floor(beat);
        this.sounds.wait();
      }
    }
    this.bright += (want - this.bright) * Math.min(1, dt * 12);
    const k = mind.shown * this.up;
    this.glow.value = this.bright * k;
    this.fixture.intensity = LANTERN.LIGHT.STRENGTH * (dark ? LANTERN.LIGHT.DARK : 1) * (0.7 + 0.3 * (this.bright / LANTERN.GLOW)) * k;
    if (mind.state !== this.was) {
      if (mind.state === 'lead') this.sounds.puff();
      this.was = mind.state;
    }

    // Its body: a slow bob, leaning into its way as it goes.
    const bob = motion.reduced ? 0 : Math.sin(time * TAU * LANTERN.BOB_HZ) * LANTERN.BOB;
    mesh.position.set(mind.x, mind.y + bob, mind.z);
    const fore = mind.vx * Math.sin(mind.yaw) + mind.vz * Math.cos(mind.yaw);
    const side = mind.vx * Math.cos(mind.yaw) - mind.vz * Math.sin(mind.yaw);
    const ease = Math.min(1, dt * 7);
    this.tilt += (THREE.MathUtils.clamp(fore * 0.075, -0.3, 0.36) - this.tilt) * ease;
    this.roll += (THREE.MathUtils.clamp(-side * 0.08, -0.3, 0.3) - this.roll) * ease;
    mesh.rotation.set(this.tilt, mind.yaw, this.roll + (motion.reduced ? 0 : Math.sin(time * 1.3) * 0.02));
    mesh.scale.setScalar(Math.max(0.001, k));
    this.fixture.x = mind.x;
    this.fixture.y = mesh.position.y - 0.22;
    this.fixture.z = mind.z;
    this.pool.position.set(mind.x, 0.024, mind.z);
    this.pool.scale.setScalar(Math.max(0.001, k * (dark ? 1.25 : 0.8)));

    scene.camera.getWorldPosition(_to);
    const far = _to.distanceTo(mesh.position);
    _right.setFromMatrixColumn(scene.camera.matrixWorld, 0);
    const pan = far > 0.01 ? _to.subVectors(mesh.position, _to).dot(_right) / far : 0;
    this.sounds.place(far, pan, true);
  }

  dispose(): void {
    this.show(false);
    this.sounds.dispose();
    this.mesh.removeFromParent();
    this.pool.removeFromParent();
    this.mesh.geometry.dispose();
    this.pool.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** The body, facing its own +Z: a rounded shell with a band of light let into it, an eye, a handle, and two small fans that carry it. */
export function shape(f: ShipInteriorScene['ship']['kit']['f']): THREE.BufferGeometry {
  const a = new Fused();
  const turn = (points: [number, number][], sides = 28) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), sides);
  // From the bottom up, so that its faces look out.
  a.add(turn([[0.056, -0.088], [0.08, -0.073], [0.101, -0.045], [0.107, -0.018], [0.101, -0.012]]), f.greyDark);
  a.add(turn([[0.097, -0.013], [0.099, 0.001], [0.097, 0.015]]), f.lensAmber);
  a.add(turn([[0.101, 0.014], [0.108, 0.02], [0.105, 0.048], [0.088, 0.077], [0.056, 0.096], [0.02, 0.102], [0.0001, 0.103]]), f.enamel);
  // The lamp underneath, in its ring.
  a.add(new THREE.TorusGeometry(0.057, 0.008, 8, 28), f.steel, 0, -0.088, 0, Math.PI / 2);
  a.add(new THREE.SphereGeometry(0.056, 20, 6, 0, TAU, Math.PI * 0.62, Math.PI * 0.38), f.lensAmber, 0, -0.063, 0);
  // Its eye: a bezel over the band, and a lens.
  a.add(new THREE.CylinderGeometry(0.034, 0.038, 0.026, 22), f.black, 0, 0.002, 0.1, Math.PI / 2);
  a.add(new THREE.TorusGeometry(0.0335, 0.0045, 6, 24), f.steel, 0, 0.002, 0.113);
  a.add(new THREE.SphereGeometry(0.026, 18, 6, 0, TAU, 0, Math.PI * 0.42), f.lensAmber, 0, 0.002, 0.094, Math.PI / 2);
  // Seams, a stripe of the ship's amber, and the handle it can be carried by.
  a.add(new THREE.TorusGeometry(0.0865, 0.0022, 4, 28), f.steelDark, 0, 0.0785, 0, Math.PI / 2);
  a.add(new THREE.TorusGeometry(0.036, 0.0058, 8, 18, Math.PI), f.steelDark, 0, 0.1, 0, 0, Math.PI / 2, 0);
  for (const s of [-1, 1]) a.add(new THREE.CylinderGeometry(0.0095, 0.0115, 0.014, 10), f.steel, 0, 0.099, s * 0.036);
  a.add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.052, 6), f.steelDark, 0.038, 0.118, -0.034);
  a.add(new THREE.SphereGeometry(0.0072, 8, 6), f.ledAmber, 0.038, 0.146, -0.034);
  // The two fans, on short arms, set a little back.
  for (const s of [-1, 1]) {
    a.add(chamferBox(0.044, 0.016, 0.03, 0.005), f.steelDark, s * 0.122, -0.026, -0.018);
    a.add(new THREE.CylinderGeometry(0.0315, 0.0285, 0.046, 20, 1, true), f.enamelDim, s * 0.163, -0.026, -0.018);
    a.add(new THREE.CylinderGeometry(0.0275, 0.0275, 0.03, 16), f.black, s * 0.163, -0.026, -0.018);
    a.add(new THREE.TorusGeometry(0.0305, 0.0036, 6, 20), f.amber, s * 0.163, -0.003, -0.018, Math.PI / 2);
    for (let i = 0; i < 3; i++) a.add(new THREE.BoxGeometry(0.052, 0.004, 0.007), f.steel, s * 0.163, -0.009, -0.018, 0, (i * Math.PI) / 3, 0);
  }
  return a.geometry();
}
