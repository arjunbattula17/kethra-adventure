import * as THREE from 'three';
import type { Chapter, Pose, WakeDirector } from '../wake/WakeDirector';
import type { Beat } from '../wake/beats';
import { CAPSULES, SUIT_LOCKER, ZONES } from '../interior/shipLayout';
import type { ZoneId } from '../interior/shipLayout';
import type { Fixture } from '../interior/zoneKit';
import { fusedMaterial } from '../interior/fittings';
import { Tick } from '../robots/robots';
import { orionSays, pause, says, speak } from '../../ui/say';
import { gameState } from '../../core/GameState';
import { AudioSystem } from '../../audio/AudioSystem';
import { ShipSounds } from '../../audio/shipSounds';
import { t } from '../../content/strings';
import { motion } from '../../motion';
import { atPod, dip, podZ, wakeUp } from './pods';

const EYE = 1.7;
/** The colour of the cold: what the Meridian's rooms are graded with, on emergency power's fill. */
const LAMP = 0xeaf2ff;

const _ray = new THREE.Ray();
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _hit = new THREE.Vector3();

/**
 * Dead Weight (the story bible, level 5): a fresh cell for Carrow's pod, from the wreck of the Meridian. The
 * crossing there and back is a scene of its own (ship/eva); this has the suit locker, the three frozen rooms
 * with TICK going ahead in them, and Carrow waking.
 */
export class Weight implements Chapter {
  readonly beats: readonly Beat[] = ['suit', 'eva', 'wreck', 'cell'];
  private readonly d: WakeDirector;
  private readonly tick: Tick;
  private readonly tickMat: THREE.MeshStandardMaterial;
  /** The suit's own lamp, which goes where the player looks; and TICK's. */
  private readonly lamp: Fixture = { zone: 'meridianSpine', x: 0, y: 1.7, z: 0, color: LAMP, intensity: 0, distance: 12, own: true, cue: true, keep: 1e3 };
  private readonly spark: Fixture = { zone: 'meridianSpine', x: 0, y: 0.3, z: 0, color: 0xffd9a0, intensity: 0, distance: 5, own: true, cue: true, keep: 1e3 };
  private lit = false;
  private readonly said = new Set<string>();
  private logged = false;
  private taken = false;
  private readonly crawl = { x: 84, z: 25, yaw: Math.PI };
  private breath = 0;
  private busy = false;

  constructor(d: WakeDirector) {
    this.d = d;
    const { scene } = d;
    const { ship } = scene;
    const { material } = fusedMaterial();
    this.tickMat = material;
    ship.kit.ownLight.add(material);
    this.tick = new Tick(ship.kit.f, material);
    this.tick.object.visible = false;
    this.tick.object.scale.setScalar(1.5);
    scene.scene.add(this.tick.object);
    const { meridian } = ship;
    d.on(ship.story.suit.target, t('prompt.suit'), () => d.beat === 'suit', () => void this.suitUp(), 2.6);
    d.on(meridian.bunk.target, t('prompt.bunk.teo'), () => d.beat === 'wreck' && !this.busy, () => this.once('orion.wreck.bunk'), 2.4);
    d.on(meridian.drawing.target, t('prompt.drawing'), () => d.beat === 'wreck' && !this.busy, () => void this.drawing(), 2.4);
    d.on(meridian.locker.target, t('prompt.search'), () => d.beat === 'wreck' && !gameState.hasItem('cells'), () => {
      ShipSounds.locker(true);
      d.gain('cells');
    }, 2.4);
    const pad = ship.story.pads.find((p) => p.id === 'last')!;
    d.on(pad.target, t('prompt.log.play', { title: t('log.last.title') }), () => d.beat === 'wreck' && !this.logged && !this.busy, () => void this.lastLog(), 2.8);
    d.on(meridian.rack.target, t('prompt.cell.take'), () => d.beat === 'wreck' && this.logged && !this.taken, () => this.take(), 2.8);
    d.on(meridian.hatch.target, t('prompt.hatch'), () => d.beat === 'wreck' && this.taken, () => void this.leave(), 2.8);
    d.on(ship.medBay.target('carrow'), t('prompt.cell.fit'), () => d.beat === 'cell', () => void this.fit(), 3);
  }

  stand(beat: Beat): Pose {
    if (beat === 'wreck') return { x: 84, z: 26.3, eye: EYE, yaw: 0, pitch: 0 };
    if (beat === 'cell') return { x: SUIT_LOCKER.stand.x, z: SUIT_LOCKER.stand.z - 0.4, eye: EYE, yaw: -Math.PI / 2, pitch: 0 };
    return { x: -25.1, z: 45.6, eye: EYE, yaw: -Math.PI / 2, pitch: 0 };
  }

  enter(beat: Beat): void {
    const { d } = this;
    const { ship } = d.scene;
    d.rooms.held.clear();
    if (beat === 'suit') {
      this.dark(false);
      d.objective('objective.suit');
      d.pointAt(ship.story.suit.anchor, SUIT_LOCKER.stand);
      d.card('start', 5);
      void this.brief();
      return;
    }
    if (beat === 'wreck') {
      this.logged = this.taken = false;
      this.said.clear();
      ship.meridian.rack.cell(true);
      this.dark(true);
      d.helpers.pads();
      d.objective('objective.wreck.log');
      const pad = ship.story.pads.find((p) => p.id === 'last')!;
      d.pointAt(new THREE.Vector3(pad.at.x, pad.at.y + 0.2, pad.at.z), { x: 84.6, z: 6.8 });
      this.once('orion.wreck.enter');
      return;
    }
    if (beat !== 'cell') return;
    this.dark(false);
    d.rooms.held.add('med-carrow');
    d.objective('objective.cell');
    d.pointAt(new THREE.Vector3(CAPSULES.x + 0.7, 1.6, podZ('carrow')), { x: atPod('carrow').x, z: atPod('carrow').z });
  }

  private async brief(): Promise<void> {
    const { d } = this;
    await pause(2.6);
    for (const [who, line] of [['quill', 'quill.spares'], ['orion', 'orion.meridian.off'], ['quill', 'quill.suit']] as const) {
      if (d.disposed || d.beat !== 'suit') return;
      await speak(who, line);
    }
  }

  private once(key: 'orion.wreck.enter' | 'orion.wreck.bunk'): void {
    if (this.said.has(key)) return;
    this.said.add(key);
    orionSays(key);
  }

  /** Into the Meridian's own light, which is what the player carries; and out of it. */
  private dark(on: boolean): void {
    if (on === this.lit) return;
    this.lit = on;
    const { d } = this;
    const { fixtures } = d.scene.ship.kit;
    for (const f of [this.lamp, this.spark]) {
      const i = fixtures.indexOf(f);
      if (on && i < 0) fixtures.push(f);
      else if (!on && i >= 0) fixtures.splice(i, 1);
    }
    this.tick.object.visible = on;
    d.scene.power.apply(on ? 'emergency' : 'full');
    d.vent(!on);
    // Boots that hold to the deck, one at a time.
    d.scene.player.speedLimit = on ? 2.5 : Infinity;
    d.scene.player.onFootstep = () => (on ? ShipSounds.magnet() : AudioSystem.playFootstep('metal'));
    if (on) Object.assign(this.crawl, { x: 84.7, z: 24.6, yaw: Math.PI });
  }

  // ------------------------------------------------------------------ over there

  private async suitUp(): Promise<void> {
    const { d } = this;
    d.takeControl();
    ShipSounds.locker(true);
    d.beat = 'eva';
    d.objective('objective.eva');
    await d.away('crossing', () => {
      d.checkpoint('crossed');
      d.standAt(this.stand('wreck'));
      this.dark(true);
    });
    if (d.disposed) return;
    d.setBeat('wreck');
    d.handControl();
  }

  private async drawing(): Promise<void> {
    const { d } = this;
    this.busy = true;
    d.takeControl(false);
    const from = d.pose();
    await d.look(from, { x: 88.35, z: 16.45, eye: 1.2, yaw: -Math.PI / 2, pitch: -0.1 }, 1.1);
    await speak('orion', 'orion.wreck.drawing');
    if (d.disposed) return;
    this.said.add('orion.wreck.bunk');
    await d.look(d.pose(), from, 0.8);
    this.busy = false;
    d.handControl();
  }

  private async lastLog(): Promise<void> {
    const { d } = this;
    this.busy = true;
    ShipSounds.relay();
    await speak('meridian', 'meridian.last');
    if (d.disposed) return;
    this.logged = true;
    this.busy = false;
    d.keepLog('last');
    const rack = d.scene.ship.meridian.rack;
    d.objective('objective.wreck.cell');
    d.pointAt(rack.anchor, { x: 88.2, z: 8.7 });
    says('quill', 'quill.wreck.log');
  }

  private take(): void {
    const { d } = this;
    this.taken = true;
    d.scene.ship.meridian.rack.cell(false);
    ShipSounds.podLatch();
    d.checkpoint('cell_taken');
    d.gain('cells');
    d.objective('objective.wreck.leave');
    d.pointAt(d.scene.ship.meridian.hatch.anchor, { x: 84, z: 26.9 });
    orionSays('orion.wreck.cell');
  }

  private async leave(): Promise<void> {
    const { d } = this;
    d.takeControl();
    d.beat = 'eva';
    d.objective('objective.eva.back');
    await d.away('return', () => {
      this.dark(false);
      d.checkpoint('cell_found');
      d.standAt(this.stand('cell'));
    });
    if (d.disposed) return;
    d.setBeat('cell');
    d.handControl();
  }

  // ------------------------------------------------------------------ Carrow

  private async fit(): Promise<void> {
    const { d } = this;
    d.takeControl();
    await d.look(d.pose(), atPod('carrow'), 1.0);
    if (d.disposed) return;
    ShipSounds.podLatch();
    d.scene.ship.medBay.setPod('carrow', 'thawing');
    await pause(1.5);
    await wakeUp(d, 'carrow', async () => {
      // She looks at the frost on the player's sleeves, and laughs.
      d.cast.get('carrow').worry = 0;
      ShipSounds.laugh();
      await pause(0.5);
      await speak('carrow', 'carrow.wake');
    });
    if (d.disposed) return;
    await dip(() => {
      d.cast.place('carrow', { x: CAPSULES.x + 2.0, z: podZ('carrow') + 0.75, yaw: 1.1 }, 'stand', { solid: false });
      const at = d.cast.get('carrow').object.position;
      const x = -25.0;
      const z = 43.0;
      d.standAt({ x, z, eye: EYE, yaw: Math.atan2(x - at.x, z - at.z), pitch: -0.03 });
    });
    await speak('carrow', 'carrow.after');
    if (d.disposed) return;
    d.checkpoint('carrow_awake');
    d.card('complete', 5);
    d.podStates('dock');
    d.setBeat('dock');
    d.handControl();
    // And away to her bench, by way of everything she passes.
    void d.cast.go('carrow', [{ x: -24, z: 43.9 }, { x: -18.4, z: 44 }, { x: -15.4, z: 43.6 }, { x: -15.2, z: 36.5 }], 1.7).then(() => !d.disposed && d.castAt(d.beat));
  }

  // ------------------------------------------------------------------ every frame

  update(dt: number): void {
    if (!this.lit) return;
    const { d } = this;
    const { scene } = d;
    const { player, camera, sight } = scene;
    const here = sight.here;
    // The suit's lamp stands a little ahead of the eye, along the look, so that what is looked at is what is lit.
    const yaw = player.yaw;
    const p = player.rig.position;
    // Up against something it is nearer the eye and far lower, as an eye would have it: a page held to a lamp is not white.
    this.sinceLook -= dt;
    if (this.sinceLook <= 0) {
      this.sinceLook = 0.1;
      this.clearTo = this.ahead(p, camera.position.y, yaw, player.pitch);
    }
    this.room += (this.clearTo - this.room) * Math.min(1, dt * 6);
    const k = THREE.MathUtils.clamp(this.room / 3.4, 0, 1);
    const out = Math.min(0.9, this.room * 0.3);
    this.lamp.zone = here;
    this.lamp.x = p.x - Math.sin(yaw) * out;
    this.lamp.z = p.z - Math.cos(yaw) * out;
    this.lamp.y = camera.position.y + 0.12 + Math.sin(player.pitch) * 0.8;
    this.lamp.intensity = (0.5 + 10 * k * k) * (1 + (motion.reduced ? 0 : 0.04 * Math.sin(motion.gameTime * 5)));
    this.breath -= dt;
    if (this.breath <= 0 && d.idle()) {
      this.breath = 4.4;
      ShipSounds.suitBreath();
    }
    if (here === 'meridianBerths' && d.quiet && Math.abs(p.z - 16) < 3) this.once('orion.wreck.bunk');
    this.lead(dt, p, here);
  }

  /** How far it is, along the look, to the first thing in the way: at most 6 m. */
  private ahead(p: THREE.Vector3, eye: number, yaw: number, pitch: number): number {
    const ray = _ray.set(_from.set(p.x, eye, p.z), _to.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)));
    let near = 6;
    for (const { box } of this.d.scene.player.colliders) {
      if (box.isEmpty() || !ray.intersectBox(box, _hit)) continue;
      near = Math.min(near, _hit.distanceTo(_from));
    }
    return Math.max(0.3, near);
  }
  private room = 3;
  private clearTo = 3;
  private sinceLook = 0;

  /** TICK, a few steps ahead along the middle of the rooms, stopping to look back. */
  private lead(dt: number, p: THREE.Vector3, here: ZoneId): void {
    const { crawl, tick } = this;
    const goal = this.taken ? { x: 84.6, z: 26.6 } : this.logged ? { x: 87.6, z: 9.4 } : { x: 84.9, z: 7.4 };
    // Through the doorways, which are all on one line.
    const through = Math.abs(goal.z - crawl.z) > 5 && Math.abs(crawl.x - 84) > 0.7 ? { x: 84, z: crawl.z } : Math.abs(goal.z - crawl.z) > 3.4 ? { x: 84.2, z: goal.z } : goal;
    const ahead = Math.hypot(crawl.x - p.x, crawl.z - p.z);
    const dx = through.x - crawl.x;
    const dz = through.z - crawl.z;
    const d = Math.hypot(dx, dz);
    const go = d > 0.1 && ahead < 3.6 ? Math.min(1.5, d * 2) : 0;
    const want = go > 0 ? Math.atan2(dx, dz) : Math.atan2(p.x - crawl.x, p.z - crawl.z);
    const turn = Math.atan2(Math.sin(want - crawl.yaw), Math.cos(want - crawl.yaw));
    crawl.yaw += turn * Math.min(1, dt * 7);
    if (go > 0) {
      crawl.x += (dx / d) * go * dt;
      crawl.z += (dz / d) * go * dt;
    }
    tick.walk(dt, go + Math.min(0.4, Math.abs(turn)));
    tick.object.position.set(crawl.x, 0.002, crawl.z);
    tick.object.rotation.y = crawl.yaw;
    const r = ZONES[here];
    this.spark.zone = crawl.z > r.z0 && crawl.z < r.z1 ? here : crawl.z >= 20 ? 'meridianSpine' : crawl.z >= 12 ? 'meridianBerths' : 'meridianBridge';
    this.spark.x = crawl.x + Math.sin(crawl.yaw) * 0.7;
    this.spark.z = crawl.z + Math.cos(crawl.yaw) * 0.7;
    this.spark.intensity = 3.2;
  }

  dispose(): void {
    this.dark(false);
    this.tick.dispose();
    this.tickMat.dispose();
  }
}
