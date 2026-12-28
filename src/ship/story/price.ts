import * as THREE from 'three';
import type { Chapter, Pose, WakeDirector } from '../wake/WakeDirector';
import type { Beat } from '../wake/beats';
import { CAPSULES, SEATS } from '../interior/shipLayout';
import { ANCHORAGE_PLACES } from '../zones/away/anchorage';
import { orionSays, pause, speak } from '../../ui/say';
import { Conversation } from '../../ui/Conversation';
import { Framing, PERSON, regard } from './framing';
import { choose, converse, line } from './talk';
import type { Ask } from './talk';
import { StoryCard } from '../../ui/StoryCard';
import { gameState } from '../../core/GameState';
import { t } from '../../content/strings';
import { CREW, LEVELS, ROOM_LENS, TALK_STATS } from '../../content/tuning';
import { ShipSounds } from '../../audio/shipSounds';
import { atPod, dip, podZ, wakeUp } from './pods';

const EYE = 1.7;

/**
 * The Price (the story bible, level 6): Vessek Anchorage, the harbourmaster who has what Mbeki's pod needs,
 * and Teo. What the stabiliser costs is argued over: with enough Persuasion she settles for half of the
 * spare drive core, and with enough Insight she is caught out in the other ship that does not exist.
 */
export class Price implements Chapter {
  readonly beats: readonly Beat[] = ['dock', 'anchorage', 'stabiliser'];
  private readonly d: WakeDirector;
  private stage: 'arrived' | 'talking' | 'closed' = 'arrived';
  private greeted = false;
  /** What there is still to say to Teo, once it is all agreed. */
  private left: Ask[] = [];

  constructor(d: WakeDirector) {
    this.d = d;
    const { ship } = d.scene;
    d.on(ship.bridge.seat.target, t('prompt.dock'), () => d.beat === 'dock', () => void this.dock(), 2.6);
    d.on(ship.anchorage.desk.target, () => t('prompt.talk', { name: 'Brask' }), () => d.beat === 'anchorage' && this.stage === 'arrived', () => void this.bargain(), 3.2);
    d.on(ship.anchorage.map.target, () => t('prompt.talk', { name: 'Teo' }), () => d.beat === 'anchorage' && this.stage === 'closed', () => void this.word(), 2.6);
    d.on(ship.anchorage.lock.target, t('prompt.airlock'), () => d.beat === 'anchorage' && this.stage === 'closed', () => void this.goHome(), 3);
    d.on(ship.medBay.target('mbeki'), t('prompt.stabiliser.fit'), () => d.beat === 'stabiliser', () => void this.fit(), 3);
  }

  stand(beat: Beat): Pose {
    if (beat === 'anchorage') return { x: 122, z: 25.6, eye: EYE, yaw: 0, pitch: 0 };
    if (beat === 'stabiliser') return { x: -19.2, z: 44, eye: EYE, yaw: Math.PI / 2, pitch: 0 };
    return { x: -24.6, z: 43.6, eye: EYE, yaw: -Math.PI / 2, pitch: 0 };
  }

  enter(beat: Beat): void {
    const { d } = this;
    const { ship } = d.scene;
    d.rooms.held.clear();
    if (beat === 'dock') {
      d.objective('objective.dock');
      d.pointAt(ship.bridge.seat.anchor, SEATS.helm.stand);
      d.card('start', 6);
      void this.brief();
      return;
    }
    if (beat === 'anchorage') {
      this.stage = 'arrived';
      this.greeted = false;
      this.people();
      ship.anchorage.crate(false);
      ship.anchorage.route(0);
      d.objective('objective.anchorage');
      return d.pointAt(new THREE.Vector3(ANCHORAGE_PLACES.brask.x, 1.7, ANCHORAGE_PLACES.brask.z), { x: 115.6, z: 8.2 });
    }
    d.rooms.held.add('med-mbeki');
    d.objective('objective.stabiliser');
    d.pointAt(new THREE.Vector3(CAPSULES.x + 0.7, 1.6, podZ('mbeki')), { x: atPod('mbeki').x, z: atPod('mbeki').z });
  }

  private async brief(): Promise<void> {
    const { d } = this;
    await pause(2.6);
    for (const [who, line] of [['quill', 'quill.price'], ['radio', 'radio.offer'], ['carrow', 'carrow.dock']] as const) {
      if (d.disposed || d.beat !== 'dock') return;
      if (who === 'radio') ShipSounds.squelch();
      await speak(who, line);
    }
  }

  /** Everybody in the hall, where they are when the player walks in. Teo is not there yet. */
  private people(): void {
    const { cast } = this.d;
    const at = ANCHORAGE_PLACES;
    cast.place('brask', at.brask, 'mug');
    cast.place('dweller1', at.dweller1, 'crossed');
    cast.place('dweller2', at.dweller2, 'fix', { busy: true });
    cast.place('dweller3', at.dweller3, 'mug');
    cast.place('child', at.child, 'stand');
    cast.hide('teo');
  }

  private async dock(): Promise<void> {
    const { d } = this;
    const seat = SEATS.helm;
    d.takeControl();
    await d.glide({ x: seat.x, z: seat.z, eye: seat.eyeY, yaw: seat.yaw, pitch: -0.04 }, 1.5, { x: seat.x + 1.4, z: seat.z + 0.7 }, true);
    if (d.disposed) return;
    ShipSounds.seat();
    d.stage.end();
    d.scene.ship.bridge.setHelm(1, 'cold');
    await pause(0.8);
    await d.away('dock', () => {
      d.checkpoint('docked');
      d.scene.ship.bridge.setHelm(0);
      this.people();
      d.standAt(this.stand('anchorage'));
    });
    if (d.disposed) return;
    d.setBeat('anchorage');
    d.handControl();
    orionSays('orion.dock');
  }

  // ------------------------------------------------------------------ the bargain

  private async bargain(): Promise<void> {
    const { d } = this;
    const { cast } = d;
    this.stage = 'talking';
    d.takeControl();
    const mine = { x: 115.25, z: 8.35 };
    await regard(d, 'brask', 1.1, { from: { ...mine, eye: EYE, yaw: 0, pitch: 0 } });
    if (d.disposed) return;
    Conversation.open(false);
    await line('brask', 'brask.hello');
    await line('brask', 'brask.buyer', true);
    const paid = await this.haggle();
    if (d.disposed || !paid) return;
    gameState.data.story.paid = paid;

    // And then Teo walks in.
    ShipSounds.steps(4);
    cast.place('teo', { x: 119.9, z: 16.6, yaw: 0 }, 'stand', { solid: false });
    const teoAt = ANCHORAGE_PLACES.teo;
    const there = cast.go('teo', [{ x: 119.6, z: 12 }, { x: teoAt.x, z: teoAt.z + 0.7 }, { x: teoAt.x - 0.3, z: teoAt.z }], CREW.WALK * 1.15).then(() => {
      if (!d.disposed) cast.get('teo').setPose('stand', 0.4);
    });
    cast.watch('brask', cast.get('teo').object.position);
    await pause(0.7);
    // To the door as they come in, and with them as they come across.
    const p = d.pose();
    await d.look(p, { ...p, yaw: Math.atan2(p.x - 119.4, p.z - 11), pitch: -0.03 }, 1.0, ROOM_LENS);
    if (d.disposed) return;
    const hello = pause(0.9).then(() => line('teo', 'teo.hello', true));
    await regard(d, 'teo', 1.4, { there });
    await hello;
    const how = await choose([{ say: 'you.teo.line', reply: ['teo.line'] }, { say: 'you.teo.fine', reply: ['teo.fine'] }]);
    if (d.disposed) return;
    await line('teo', how?.reply[0] ?? 'teo.line');
    Conversation.close();
    if (d.disposed) return;
    // Close, for a moment, and nobody says anything.
    cast.get('teo').setPose('hug', 0.6);
    void d.look(d.pose(), { ...d.pose(), pitch: -0.13 }, 0.9, ROOM_LENS);
    await cast.go('teo', [{ x: 116.35, z: 8.15 }], 1.4, 'hug');
    ShipSounds.cloth();
    await pause(1.7);
    if (d.disposed) return;
    cast.place('teo', { x: 116.75, z: 7.55, yaw: -1.35 }, 'stand', { solid: false });
    await speak('teo', 'teo.deal');
    cast.watch('brask', null);
    await regard(d, 'brask', 0.8);
    await speak('brask', 'brask.close');
    if (d.disposed) return;
    d.scene.ship.anchorage.crate(true);
    d.gain('resin');

    // The map, and why nobody leaves.
    const map = { x: 128.4, z: 8.6 };
    await dip(() => {
      cast.place('teo', ANCHORAGE_PLACES.teoMap, 'point', { solid: true });
      cast.watch('teo', new THREE.Vector3(map.x, 0.9, map.z + 0.3));
      d.standAt({ x: 128.0, z: 11.35, eye: EYE, yaw: -0.03, pitch: -0.27 });
      d.lens();
    });
    d.scene.ship.anchorage.route(0);
    await speak('teo', 'teo.why.1');
    if (d.disposed) return;
    void d.play(5.5, (k) => d.scene.ship.anchorage.route(k));
    await speak('teo', 'teo.why.2');
    d.scene.ship.anchorage.route(1);
    cast.watch('teo', null);
    cast.get('teo').setPose('stand', 0.5);
    void regard(d, 'teo', 1.2);
    Conversation.open(false);
    await line('teo', 'teo.why.3', true);
    const last = await choose([{ say: 'you.teo.come', reply: ['teo.come'] }, { say: 'you.teo.fast', reply: ['teo.fast', 'teo.come'] }]);
    for (const key of last?.reply ?? []) await line('teo', key);
    this.left = last?.say === 'you.teo.come' ? [{ say: 'you.teo.fast', reply: ['teo.fast'] }] : [];
    Conversation.close();
    if (d.disposed) return;
    await d.look(d.pose(), d.pose(), 0.5, ROOM_LENS);
    this.stage = 'closed';
    d.objective('objective.anchorage.leave');
    d.pointAt(d.scene.ship.anchorage.lock.anchor, { x: 122, z: 26.6 });
    d.handControl();
  }

  /** A word with Teo at the map, before going. */
  private async word(): Promise<void> {
    const { d } = this;
    const teo = d.cast.get('teo');
    const framed = new Framing(d, { at: (out) => teo.eye(out), from: [1.5, 2.1], tall: PERSON });
    const said = await converse({ who: 'teo', hello: 'teo.again', asks: this.left, framed, here: () => !d.disposed && d.beat === 'anchorage' });
    this.left = this.left.filter((_, i) => !said.includes(i));
  }

  /**
   * What can be said to Brask, three things at a time as it goes: at first that there may be no other ship; once she has
   * said why she needs the core, that half of it would do. Taking the deal as it stands is always one of them.
   */
  private async haggle(): Promise<'half' | 'whole' | null> {
    const { d } = this;
    const insight: Ask = { say: 'you.brask.insight', reply: ['brask.insight'], need: { stat: 'insight', n: TALK_STATS.INSIGHT } };
    const persuade: Ask = { say: 'you.brask.persuade', reply: ['brask.persuade'], need: { stat: 'persuasion', n: TALK_STATS.PERSUADE } };
    const backup: Ask = { say: 'you.brask.backup', reply: ['brask.backup'] };
    const why: Ask = { say: 'you.brask.why', reply: ['brask.why'] };
    const deal: Ask = { say: 'you.brask.deal', reply: ['brask.deal'] };
    let now = [insight, backup, deal];
    for (;;) {
      const ask = await choose(now);
      if (d.disposed || !ask) return null;
      await line('brask', ask.reply[0], ask === backup || ask === why);
      if (d.disposed) return null;
      if (ask === deal) return 'whole';
      if (ask === insight || ask === persuade) return 'half';
      now = ask === backup ? [persuade, why, deal] : [persuade, insight, deal];
    }
  }

  private async goHome(): Promise<void> {
    const { d } = this;
    d.takeControl();
    ShipSounds.doorHiss(1);
    await dip(() => {
      d.checkpoint('deal_done');
      d.applyShip('stabiliser');
      d.standAt(this.stand('stabiliser'));
    }, 0.5);
    if (d.disposed) return;
    d.setBeat('stabiliser');
    d.handControl();
  }

  // ------------------------------------------------------------------ Mbeki

  private async fit(): Promise<void> {
    const { d } = this;
    d.takeControl();
    await d.look(d.pose(), atPod('mbeki'), 1.0);
    if (d.disposed) return;
    ShipSounds.podLatch();
    d.scene.ship.medBay.setPod('mbeki', 'thawing');
    await pause(1.4);
    await wakeUp(d, 'mbeki', async () => {
      // Quill tells him, from beside the pod; he has one thing to say about it.
      d.cast.place('quill', { x: CAPSULES.x + 1.75, z: podZ('mbeki') + 1.42, yaw: -2.2 }, 'tablet', { solid: false });
      await speak('quill', 'mbeki.plan.quill');
      await pause(0.8);
      await speak('mbeki', 'mbeki.wake');
    });
    if (d.disposed) return;
    await pause(0.7);
    d.checkpoint('mbeki_awake');
    d.card('complete', 6);
    // One card at a time.
    await pause(LEVELS.CARD_SECONDS.complete + LEVELS.CARD_FADE);
    if (d.disposed) return;
    await StoryCard.act(t('act.3'));
    if (d.disposed) return;
    await dip(() => {
      d.applyShip('plan');
      d.standAt({ x: -24.6, z: 43.6, eye: EYE, yaw: -Math.PI / 2, pitch: 0 });
    });
    d.setBeat('plan');
    d.handControl();
  }

  update(): void {
    const { d } = this;
    if (d.beat !== 'anchorage' || this.greeted || !d.idle()) return;
    // The child has never seen anybody new.
    const p = d.scene.player.rig.position;
    if (d.scene.sight.here !== 'anchorage' || p.z > 17) return;
    this.greeted = true;
    d.cast.get('child').setPose('point', 0.5);
  }
}
