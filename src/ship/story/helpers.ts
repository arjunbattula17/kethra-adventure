import * as THREE from 'three';
import type { WakeDirector } from '../wake/WakeDirector';
import { reached, running } from '../wake/beats';
import type { ZoneId } from '../interior/shipLayout';
import { Logs } from '../../ui/Logs';
import { UIManager } from '../../ui/UIManager';
import { later, orionSays, says, speak } from '../../ui/say';
import { gameState } from '../../core/GameState';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { COFFEE_SECONDS, ORION, SPEECH } from '../../content/tuning';
import { ShipSounds } from '../../audio/shipSounds';
import { runCheck } from '../check/Check';
import { Framing } from './framing';
import type { Face } from './framing';
import { converse, talkTo } from './talk';
import type { Ask } from './talk';
import type { Robot } from '../robots/robots';

/** ORION on a room, once, for whoever walks in while nothing else is being said. */
const ROOM_LINES: Partial<Record<ZoneId, StringKey>> = {
  staffRoom: 'orion.room.staffRoom',
  crewQuarters: 'orion.room.crewQuarters',
  survey: 'orion.room.survey',
  lifeSupport: 'orion.room.lifeSupport',
  comms: 'orion.room.comms',
  deflectors: 'orion.room.deflectors',
  security: 'orion.room.security',
  driveCore: 'orion.room.driveCore',
};

/** How each of the robots is looked at: from how near and how far, and how much of it is in the picture. SWEEP-3 is on the deck: the eye comes down to it. */
const VIEWS = {
  sweep: { from: [1.25, 1.6], tall: 0.95, eye: 1.05 },
  brew: { from: [1.7, 2.3], tall: 1.35 },
  haul: { from: [2.3, 3], tall: 2.2 },
  mend: { from: [1.3, 1.8], tall: 1.3 },
  orion: { from: [2, 2.7], tall: 1.9 },
} as const satisfies Record<string, Omit<Face, 'at'>>;

/**
 * What is there for a player who looks (the story bible's optional layer): the robots and what each has to
 * tell and to give, the datapads, and ORION being asked something. None of it is needed to follow
 * the story, and all of it is remembered in the save.
 */
export class Helpers {
  private readonly d: WakeDirector;
  private talking = false;
  private dwell = 0;
  private in: ZoneId | null = null;
  /** Seconds of steady hands left, from BREW's coffee. */
  private steady = 0;

  constructor(d: WakeDirector) {
    this.d = d;
    const { ship } = d.scene;
    const { robots, story } = ship;
    const open = () => d.lit && d.beat !== 'coffee' && !this.talking;
    d.on(robots.sweep.target, talkTo('sweep'), open, () => void this.sweep(), 2.4);
    d.on(robots.brew.target, talkTo('brew'), open, () => void this.brew(), 3);
    d.on(robots.haul.target, () => (gameState.hasFlag('haul_free') ? talkTo('haul') : t('prompt.haul')), open, () => void this.haul(), 3);
    d.on(robots.mend.target, talkTo('mend'), () => open() && reached(d.beat, 'loop'), () => void this.mend(), 2.4);
    d.on(d.orion.proxy, talkTo('orion'), () => d.orion.here && reached(d.beat, 'console') && d.orion.mind.hears(d.orion.senses) && !this.talking && !running(d.beat), () => void this.orion(), ORION.TALK_FAR, true);
    for (const pad of story.pads) d.on(pad.target, () => t('prompt.log', { title: t(`log.${pad.id}.title`) }), () => this.padThere(pad.id) && pad.id !== 'last' && !(pad.id === 'tape' && d.beat === 'plan'), () => {
      Logs.read(pad.id);
      this.pads();
    }, 2.2);
    // The letter in Mbeki's cabin is on his desk already: reading it is finding it.
    const letter = ship.uses.find((u) => u.id === 'crew-letter');
    if (letter) letter.press = () => later(1.6, () => !d.disposed && Logs.keep('letter'));
  }

  /** Everything as the save has it. */
  settle(): void {
    const { robots } = this.d.scene.ship;
    const night = !reached(this.d.beat, 'wake') && this.d.beat !== 'wake';
    robots.haul.free(night || gameState.hasFlag('haul_free') ? 'free' : 'stuck');
    robots.sweep.show(!night);
  }

  /** Whether a pad is lying where it lies: not yet picked up, and its time has come. */
  private padThere(id: (typeof this.d.scene.ship.story.pads)[number]['id']): boolean {
    const { beat } = this.d;
    if (Logs.has(id)) return false;
    if (id === 'cold') return reached(beat, 'plan');
    if (id === 'no') return beat === 'home';
    if (id === 'last') return beat === 'wreck';
    return reached(beat, 'console');
  }

  pads(): void {
    this.d.scene.ship.story.showPads((id) => this.padThere(id));
  }

  /** Steady hands: how much easier a check is, for now. */
  get coffee(): boolean {
    return this.steady > 0;
  }

  /** Something to be done with a robot, which turns to the player meanwhile and leaves its work. */
  private async with(robot: Robot, run: () => Promise<unknown>): Promise<void> {
    const p = this.d.scene.player.rig.position;
    this.talking = true;
    robot.attend({ x: p.x, z: p.z });
    try {
      await run();
    } finally {
      this.talking = false;
      robot.attend(null);
    }
  }

  private readonly here = (): boolean => !this.d.disposed;

  private framed(who: keyof typeof VIEWS, robot: { face(out: THREE.Vector3): THREE.Vector3 }): Framing {
    return new Framing(this.d, { at: (out) => robot.face(out), ...VIEWS[who] });
  }

  // ------------------------------------------------------------------ the robots

  private sweep(): Promise<void> {
    const { sweep } = this.d.scene.ship.robots;
    return this.with(sweep, () =>
      converse({
        who: 'sweep',
        hello: 'sweep.hello',
        framed: this.framed('sweep', sweep),
        here: this.here,
        asks: [
          { say: 'you.sweep.long', reply: ['sweep.long'] },
          {
            say: 'you.sweep.saw',
            reply: ['sweep.saw'],
            after: () => {
              // The first hard word that you went to the helm.
              if (gameState.hasFlag('sweep_told')) return;
              gameState.setFlag('sweep_told');
              gameState.addAttributeXp('insight', 1);
              UIManager.toast(t('stat.insight.sweep'), 'learn');
            },
          },
          { say: 'you.sweep.missed', reply: ['sweep.missed'] },
        ],
      }),
    );
  }

  private brew(): Promise<void> {
    const { brew } = this.d.scene.ship.robots;
    return this.with(brew, () => {
      const again = gameState.hasFlag('brew_met');
      gameState.setFlag('brew_met');
      const asks: Ask[] = [{ say: 'you.brew.one', reply: ['brew.one'], after: () => this.pour() }];
      if (reached(this.d.beat, 'dock') && !gameState.hasItem('syrup')) asks.push({ say: 'you.brew.kitchen', reply: ['brew.kitchen', 'brew.syrup'], after: () => this.d.gain('syrup') });
      if (!again) asks.push({ say: 'you.brew.asleep', reply: ['brew.asleep'] });
      return converse({ who: 'brew', hello: again ? 'brew.again' : 'brew.hello', asks, framed: this.framed('brew', brew), here: this.here });
    });
  }

  private pour(): void {
    ShipSounds.pour();
    this.steady = COFFEE_SECONDS;
    UIManager.toast(t('stat.coffee'), 'learn');
  }

  private haul(): Promise<void> {
    const { d } = this;
    const { haul } = d.scene.ship.robots;
    return this.with(haul, async () => {
      const met = gameState.hasFlag('haul_met');
      const freed = gameState.hasFlag('haul_free');
      if (!freed) {
        const p = d.scene.player.rig.position;
        const at = haul.target.getWorldPosition(new THREE.Vector3());
        void speak('haul', 'haul.frozen');
        const done = await runCheck({ kind: 'press', strong: false, coffee: this.coffee, near: () => !d.disposed && d.idle() && Math.hypot(at.x - p.x, at.z - p.z) < 3 + SPEECH.LEAVE });
        if (!done || d.disposed) return;
        gameState.setFlag('haul_free');
        haul.free('letting-go');
        ShipSounds.servoDown();
        d.gain('tools');
      }
      await converse({
        who: 'haul',
        hello: freed && met ? 'haul.again' : 'haul.hello',
        framed: this.framed('haul', haul),
        here: this.here,
        asks: [
          { say: 'you.haul.why', reply: ['haul.why'] },
          { say: 'you.haul.crate', reply: ['haul.crate'] },
        ],
      });
      gameState.setFlag('haul_met');
    });
  }

  private mend(): Promise<void> {
    const { d } = this;
    const { mend } = d.scene.ship.robots;
    return this.with(mend, () => {
      const others: Ask = { say: 'you.mend.others', reply: ['mend.need.others'] };
      const framed = this.framed('mend', mend);
      const { here } = this;
      if (reached(d.beat, 'plan')) return converse({ who: 'mend', hello: 'mend.awake', asks: [], framed, here });
      if (reached(d.beat, 'suit')) return converse({ who: 'mend', hello: 'mend.done', asks: [others], framed, here });
      return converse({ who: 'mend', hello: 'mend.hello', asks: [{ say: 'you.mend.quill', reply: ['mend.need.quill'] }, others, { say: 'you.mend.all', reply: ['mend.all'] }], framed, here });
    });
  }

  // ------------------------------------------------------------------ ORION, asked

  private async orion(): Promise<void> {
    const { d } = this;
    const { gait, mind } = d.orion;
    this.talking = true;
    d.orion.talk(true);
    // What it is, the first time; after that it only listens.
    const met = gameState.hasFlag('orion_met');
    gameState.setFlag('orion_met');
    const what: StringKey = !reached(d.beat, 'doorA') ? 'orion.what.1' : !reached(d.beat, 'pods') ? 'orion.what.2' : 'orion.what.3';
    let way: number | null = null;
    try {
      await converse({
        who: 'orion',
        hello: met ? 'orion.ask' : 'orion.body.wake',
        framed: new Framing(d, { at: (out) => out.set(gait.x, ORION.HEIGHT * 0.72, gait.z), ...VIEWS.orion }),
        here: () => !d.disposed && d.orion.here,
        leave: { say: 'you.orion.nothing', reply: ['orion.nothing'], ends: true },
        asks: [
          { say: 'you.orion.where', reply: [], ends: true, after: () => (way = d.showWay()) },
          { say: 'you.orion.what', reply: [what] },
          mind.stayed
            ? { say: 'you.orion.lead', reply: ['orion.lead.go'], ends: true, after: () => mind.stay(false) }
            : { say: 'you.orion.stay', reply: ['orion.stay'], ends: true, after: () => mind.stay(true) },
        ],
      });
      if (way !== null && !d.disposed) orionSays('orion.where', { n: String(way) });
    } finally {
      this.talking = false;
      d.orion.talk(false);
    }
  }

  // ------------------------------------------------------------------ every frame

  update(dt: number, here: ZoneId): void {
    if (this.steady > 0 && this.d.idle()) this.steady -= dt;
    if (here !== this.in) {
      this.in = here;
      this.dwell = 0;
    }
    this.dwell += dt;
    const line = ROOM_LINES[here];
    if (!line || this.dwell < 1.1 || this.dwell - dt >= 1.1) return;
    if (!this.d.orion.here || !this.d.quiet || this.talking || running(this.d.beat) || gameState.hasFlag(`said_${here}`)) return;
    gameState.setFlag(`said_${here}`);
    says('orion', line);
  }
}
