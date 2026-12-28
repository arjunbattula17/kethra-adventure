import * as THREE from 'three';
import type { Chapter, Pose, WakeDirector } from '../wake/WakeDirector';
import type { Beat } from '../wake/beats';
import { CAPSULES, MANIFOLD } from '../interior/shipLayout';
import { BED } from '../zones/rooms/capsule';
import type { Sleeper } from '../zones/rooms/medBay';
import { CoolantPanel } from '../coolant/CoolantPanel';
import { Thaw } from '../thaw/Thaw';
import { orionSays, pause, says, speak, speaking } from '../../ui/say';
import { StoryCard } from '../../ui/StoryCard';
import { Conversation } from '../../ui/Conversation';
import { regard } from './framing';
import { choose, line } from './talk';
import { UIManager } from '../../ui/UIManager';
import { gameState } from '../../core/GameState';
import { t } from '../../content/strings';
import { ShipSounds } from '../../audio/shipSounds';
import { motion, ease } from '../../motion';

const EYE = 1.7;
/** Where each of the three's pod is along the wall. */
export const podZ = (who: Sleeper): number => CAPSULES.z[{ quill: 1, carrow: 2, mbeki: 3 }[who]];
/** Standing at the foot of a pod, and the look along it at whoever is in it. */
export const atPod = (who: Sleeper): Pose => ({ x: CAPSULES.x + 1.95, z: podZ(who) + 0.32, eye: EYE, yaw: Math.PI / 2 - 0.12, pitch: -0.27 });

const _m = new THREE.Matrix4();
const _lie = new THREE.Matrix4();

/** Lays a figure in a pod, on their back with their head on the pillow. */
export function layDown(d: WakeDirector, who: Sleeper): void {
  const figure = d.cast.place(who, { x: CAPSULES.x, z: podZ(who), yaw: 0 }, 'lying', { solid: false, busy: true });
  // A standing figure faces +Z with its head up: lying here its head is toward -X and it faces the ceiling.
  _lie.makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0));
  _m.copy(d.scene.ship.medBay.bed(who)).multiply(new THREE.Matrix4().makeTranslation(BED.long / 2 - 0.42, 0.13, 0)).multiply(_lie);
  _m.decompose(figure.object.position, figure.object.quaternion, new THREE.Vector3());
  figure.awake = 0;
}

/**
 * Somebody waking: the canopy up in a breath of cold air, their eyes open, and they sit. `then` is what is
 * said to them and by them; after it they are on their feet at the foot of their pod.
 */
export async function wakeUp(d: WakeDirector, who: Sleeper, then: () => Promise<void>): Promise<void> {
  const { medBay } = d.scene.ship;
  layDown(d, who);
  const figure = d.cast.get(who);
  ShipSounds.podOpen();
  await d.play(2.2, (k) => {
    medBay.open(who, ease.standard(k));
  });
  if (d.disposed) return;
  medBay.setPod(who, 'awake');
  figure.awake = 0;
  figure.worry = 0.5;
  await d.play(1.1, (k) => (figure.awake = k * k));
  figure.setPose('situp', 1.2);
  const eye = new THREE.Vector3();
  d.scene.camera.getWorldPosition(eye);
  d.cast.watch(who, eye);
  await pause(0.9);
  if (d.disposed) return;
  await then();
}

/**
 * The Med Bay, twice over (the story bible, the end of level 3 and all of level 4): MEND and the pods, and the
 * camera going up out of the glass to show where the ship is; and then Quill, whose coolant loop has to be
 * mended before she can be thawed, and who is the first voice in the ship that is not a machine's.
 */
export class Pods implements Chapter {
  readonly beats: readonly Beat[] = ['pods', 'loop', 'thaw'];
  private readonly d: WakeDirector;
  private readonly coolant: CoolantPanel;
  private thaw: Thaw | null = null;
  private met = false;
  private fretted = 0;
  private half = false;

  constructor(d: WakeDirector) {
    this.d = d;
    const { ship } = d.scene;
    this.coolant = new CoolantPanel(() => this.mended());
    d.on(ship.medBay.target('quill'), () => t(d.beat === 'thaw' ? 'prompt.thaw' : 'prompt.pods'), () => d.beat === 'pods' || d.beat === 'thaw', () => {
      if (d.beat === 'thaw') void this.startThaw();
      else void this.meetMend();
    }, 3);
    for (const who of ['carrow', 'mbeki'] as const) d.on(ship.medBay.target(who), t('prompt.pods'), () => d.beat === 'pods', () => void this.meetMend(), 3);
    d.on(ship.story.manifold.target, t('prompt.loop'), () => d.beat === 'loop', () => this.coolant.open(), 2.4);
  }

  stand(beat: Beat): Pose {
    if (beat === 'pods') return { x: -15.4, z: -8.6, eye: EYE, yaw: Math.PI, pitch: 0 };
    return { x: -24.6, z: 44.0, eye: EYE, yaw: beat === 'loop' ? -Math.PI / 2 : Math.PI / 2, pitch: 0 };
  }

  enter(beat: Beat): void {
    const { d } = this;
    const { ship } = d.scene;
    d.rooms.held.clear();
    if (beat === 'pods') {
      this.met = false;
      for (const who of ['quill', 'carrow', 'mbeki']) d.rooms.held.add(`med-${who}`);
      d.objective('objective.pods');
      d.podStates('pods');
      ship.robots.mend.calm(false);
      return d.pointAt(new THREE.Vector3(CAPSULES.x + 0.6, 1.5, podZ('carrow')), { x: -26.2, z: 44 });
    }
    if (beat === 'loop') {
      d.objective('objective.loop');
      return d.pointAt(ship.story.manifold.anchor, MANIFOLD.stand);
    }
    d.rooms.held.add('med-quill');
    d.objective('objective.thaw');
    ship.story.manifold.mended(true);
    d.pointAt(new THREE.Vector3(CAPSULES.x + 0.7, 1.6, podZ('quill')), { x: atPod('quill').x, z: atPod('quill').z });
  }

  // ------------------------------------------------------------------ MEND, and the way out through the glass

  private async meetMend(): Promise<void> {
    const { d } = this;
    if (this.met) return;
    this.met = true;
    const { mend } = d.scene.ship.robots;
    const p = d.scene.player.rig.position;
    d.takeControl();
    // The four pods fill the view, and MEND comes to stand before them.
    mend.stay({ x: -27.0, z: 43.2 });
    await d.look(d.pose(), { x: -23.9, z: 44.4, eye: EYE, yaw: Math.PI / 2 - 0.06, pitch: -0.05 }, 1.5);
    if (d.disposed) return;
    mend.attend({ x: p.x, z: p.z });
    await speak('mend', 'mend.pods.1');
    await speak('mend', 'mend.pods.2');
    if (d.disposed) return;
    d.podStates('loop');
    await pause(0.4);
    mend.attend(null);
    mend.stay(null);
    // Up over the pods to the band of glass, and out through it.
    const { player, camera } = d.scene;
    const from = d.pose();
    if (!motion.reduced) {
      await d.play(2.7, (k) => {
        const e = k * k * (3 - 2 * k);
        player.rig.position.set(THREE.MathUtils.lerp(from.x, -29.9, e), 0, THREE.MathUtils.lerp(from.z, 44, e));
        player.rig.rotation.set(0, THREE.MathUtils.lerp(from.yaw, Math.PI / 2, e), 0);
        camera.position.set(0, THREE.MathUtils.lerp(from.eye, 3.86, e), 0);
        camera.rotation.set(THREE.MathUtils.lerp(from.pitch, 0.1, Math.sin(k * Math.PI)), 0, 0);
      });
    }
    if (d.disposed) return;
    await d.away('graveyard', async (whole) => {
      d.checkpoint('act2');
      d.applyShip('loop');
      d.standAt(this.stand('loop'));
      // The card that ends the act is over the last of the shot: skipped, it comes up on the black.
      if (!whole) await StoryCard.act(t('act.2'), 2);
    });
    if (d.disposed) return;
    d.setBeat('loop');
    d.handControl();
    d.card('start', 4);
    mend.attend({ x: -24.6, z: 44 });
    await speak('mend', 'mend.quill');
    if (!d.disposed && d.beat === 'loop') await speak('mend', 'mend.quill.loop');
    mend.attend(null);
  }

  private mended(): void {
    const { d } = this;
    d.scene.ship.story.manifold.mended(true);
    ShipSounds.flowing();
    d.checkpoint('loop_fixed', { stat: 'engineering', toast: 'stat.engineering.coolant' });
    d.setBeat('thaw');
    orionSays('orion.loop.done');
  }

  // ------------------------------------------------------------------ the thaw

  private async startThaw(): Promise<void> {
    const { d } = this;
    const { mend } = d.scene.ship.robots;
    const stand = atPod('quill');
    d.takeControl(false);
    await d.look(d.pose(), stand, 1.1);
    if (d.disposed) return;
    d.scene.ship.medBay.setPod('quill', 'thawing');
    mend.stay({ x: -27.05, z: podZ('quill') - 1.25 });
    // Her own instructions, recorded long ago.
    d.keepLog('thaw');
    d.playing = true;
    this.fretted = 3;
    this.half = false;
    this.thaw = new Thaw();
    says('mend', 'mend.thaw.go');
  }

  update(dt: number): void {
    const { d } = this;
    const { thaw } = this;
    if (d.beat === 'pods') {
      // Walking up to them is enough.
      const p = d.scene.player.rig.position;
      if (!this.met && d.idle() && d.scene.sight.here === 'medBay' && p.x < -24.4) void this.meetMend();
      return;
    }
    if (!thaw || !d.playing) return;
    thaw.update(dt);
    // A canopy's worth of frost, thinning: the air over her stirs as the heat comes.
    this.fretted -= dt;
    if (!this.half && thaw.progress > 0.5) {
      this.half = true;
      this.fretted = 5;
      says('mend', 'mend.thaw.half');
    } else if (this.fretted <= 0 && speaking() === null && Math.abs(thaw.off) > 4.4) {
      this.fretted = 5;
      says('mend', thaw.off > 0 ? 'mend.thaw.hot' : 'mend.thaw.cold');
    }
    if (!thaw.done) return;
    this.thaw = null;
    thaw.finish();
    d.playing = false;
    void this.quill();
  }

  /** Quill: her first words, one answer from the player, and what she knows. */
  private async quill(): Promise<void> {
    const { d } = this;
    const { mend } = d.scene.ship.robots;
    d.takeControl();
    UIManager.clearCaption();
    await wakeUp(d, 'quill', async () => {
      void regard(d, 'quill', 0.8);
      Conversation.open(false);
      await line('quill', 'quill.wake', true);
      const answer = await choose([{ say: 'you.quill.truth', reply: [] }, { say: 'you.quill.soften', reply: [] }]);
      if (d.disposed) return;
      // How it was put is remembered: what is seen plainly, or said gently.
      if (!gameState.hasFlag('quill_told')) {
        gameState.setFlag('quill_told');
        const soft = answer?.say === 'you.quill.soften';
        gameState.setFlag(soft ? 'told_soft' : 'told_truth');
        gameState.addAttributeXp(soft ? 'persuasion' : 'insight', 1);
        UIManager.toast(t(soft ? 'stat.persuasion.soften' : 'stat.insight.truth'), 'learn');
      }
      await pause(0.5);
      await line('quill', 'quill.answer');
      Conversation.close();
    });
    if (d.disposed) return;
    mend.stay(null);
    mend.calm(true);
    // On her feet, at the foot of her pod.
    await this.cut(() => {
      d.cast.place('quill', { x: CAPSULES.x + 2.05, z: podZ('quill') - 0.72, yaw: 0.9 }, 'stand', { solid: false });
      const at = d.cast.get('quill').object.position;
      const x = -25.1;
      const z = 45.6;
      d.standAt({ x, z, eye: EYE, yaw: Math.atan2(x - at.x, z - at.z), pitch: -0.03 });
      d.lens();
    });
    await speak('quill', 'quill.coma.1');
    await speak('quill', 'quill.coma.2');
    if (d.disposed) return;
    d.checkpoint('quill_awake');
    d.card('complete', 4);
    d.podStates('suit');
    d.setBeat('suit');
    d.handControl();
  }

  /** A short dip to black, for a change of place in the middle of a scene. */
  private async cut(change: () => void): Promise<void> {
    await dip(change);
  }

  dispose(): void {
    this.coolant.dispose();
    this.thaw?.dispose();
  }
}

/** A dip to black and up again, with `change` made in the dark of it: the page's own, so it is over whatever is drawn. */
export async function dip(change: () => void, seconds = 0.34): Promise<void> {
  const el = document.createElement('div');
  el.className = 'dip-black';
  document.body.appendChild(el);
  const go = (from: number, to: number) => el.animate([{ opacity: from }, { opacity: to }], { duration: seconds * 1000, fill: 'forwards', easing: 'linear' }).finished.catch(() => {});
  await go(0, 1);
  change();
  await new Promise((r) => setTimeout(r, 140));
  await go(1, 0);
  el.remove();
}
