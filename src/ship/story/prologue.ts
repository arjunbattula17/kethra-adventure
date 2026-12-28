import * as THREE from 'three';
import type { Chapter, Pose, WakeDirector } from '../wake/WakeDirector';
import type { Beat } from '../wake/beats';
import { COFFEE, ROUND_TABLE, WALL_SCREEN, tableSeat } from '../interior/shipLayout';
import { StoryCard } from '../../ui/StoryCard';
import { UIManager } from '../../ui/UIManager';
import { PanelManager } from '../../ui/PanelManager';
import { orionSays, pause, saysFor, speak } from '../../ui/say';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { PROLOGUE } from '../../content/tuning';
import { ShipSounds } from '../../audio/shipSounds';
import type { SignalTone } from '../../audio/shipSounds';
import { motion } from '../../motion';
import { gameState } from '../../core/GameState';
import { clearSight } from '../../player/sight';
import { Memory } from '../wake/cine/memory';
import { PassingOut } from '../wake/cine/passingOut';
import { Lockdown } from './lockdown';
import { strikeSeconds } from './strikeScript';
import { Framing } from './framing';
import { converse, talkTo } from './talk';
import type { Ask } from './talk';
import { WayOut } from './wayOut';

const EYE = 1.7;
/** Where on the coffee machine to look for it, from its middle (metres across and up). */
const LOOKS = [[0, 0], [0, 0.32], [-0.26, 0.1], [0.26, 0.1]] as const;
const DEG = Math.PI / 180;
/** The conductor's name for the player passing out, for as long as the display is away for it. */
const UNDER = 'passing-out';
/** Where Quill stands with her tablet, between the table and the screen; and Carrow with her mug, between the table and the galley. */
const QUILL = { x: -6.35, z: 26.35, yaw: -2.35 } as const;
const CARROW = { x: -8.0, z: 30.75, yaw: -2.0 } as const;
type CrewId = 'carrow' | 'quill' | 'mbeki';
/** What each of the crew has to say over the coffee, and what can be said to it: kindly, curious, or not seriously. */
const CHATS: Record<CrewId, { hello: StringKey; asks: readonly Ask[] }> = {
  carrow: { hello: 'pro.carrow', asks: [{ say: 'you.carrow.kind', reply: ['carrow.kind'] }, { say: 'you.carrow.ask', reply: ['carrow.ask'] }, { say: 'you.carrow.joke', reply: ['carrow.joke'] }] },
  quill: { hello: 'pro.quill', asks: [{ say: 'you.quill.kind', reply: ['quill.kind'] }, { say: 'you.quill.ask', reply: ['quill.ask'] }, { say: 'you.quill.joke', reply: ['quill.joke'] }] },
  mbeki: { hello: 'pro.mbeki', asks: [{ say: 'you.mbeki.kind', reply: ['pro.mbeki.quiet'] }, { say: 'you.mbeki.ask', reply: ['mbeki.ask'] }, { say: 'you.mbeki.joke', reply: ['mbeki.joke'] }] },
};

/** Where ORION's frame stands about, between the table and the status column. */
const ORION_STANDS = { x: -11.1, z: 25.3, yaw: 2.55 } as const;
/** Where the player is standing as the story begins. */
const START = { x: -12.75, z: 28.75 } as const;

/**
 * The prologue (the story bible, level 0): one warm, ordinary night with the crew at the round table in the
 * Commons, and then the signal. The coffee and the talking are the player's own time; picking the mug up
 * starts the strike, which happens round them while they still have their feet: every way out of the Commons
 * comes down while the crew runs for the pods (lockdown.ts). ORION leads the player to one sealed bulkhead and then
 * another, through a ship going dark behind them (wayOut.ts); and in front of the second they pass out, and wake in
 * white (wake/cine/passingOut.ts).
 */
export class Prologue implements Chapter {
  readonly beats: readonly Beat[] = ['coffee', 'strike', 'dark'];
  private readonly d: WakeDirector;
  private readonly spoken = new Set<CrewId | 'screen'>();
  private tone: SignalTone | null = null;
  /** Seconds at the table so far, for Carrow's hint, and whether she has given it. */
  private stood = 0;
  private hinted = false;
  /** Whether the coffee machine is in the picture with nothing before it, asked now and then. */
  private machineSeen = false;
  private askedAt = 0;
  private looked = 0;
  private cue = 0;
  private cues: [number, () => void][] = [];
  /** How bright the ship is, 0 on emergency power to 1, and where that is going. */
  private light = 1;
  private lightTo = 1;
  private flicker = 0;
  /** The strike and the doors; then the way to two of them; and what comes after. */
  readonly lockdown: Lockdown;
  way: WayOut | null = null;
  under: PassingOut | null = null;
  private readonly memory: Memory;
  private readonly screenAt = new THREE.Vector3(-1.4, WALL_SCREEN.y, WALL_SCREEN.z);
  private readonly look = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  private readonly lie = new THREE.Euler();
  private ending = false;

  constructor(d: WakeDirector) {
    this.d = d;
    const { scene } = d;
    const { ship } = scene;
    this.lockdown = new Lockdown(d);
    this.memory = new Memory(scene);
    const talk = (who: CrewId) => d.on(d.cast.get(who).object, talkTo(who), () => d.beat === 'coffee' && !this.spoken.has(who) && d.cast.isHere(who), () => void this.chat(who), 3.3);
    // The people are built after this: their interactions are registered as the chapter begins (enter).
    this.meet = () => {
      this.meet = null;
      talk('carrow');
      talk('quill');
      talk('mbeki');
      const seat = tableSeat('player');
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.7), new THREE.MeshBasicMaterial({ visible: false }));
      chair.name = 'own-chair-target';
      chair.position.set(seat.x, 0.5, seat.z);
      scene.scene.add(chair);
      d.on(chair, t('prompt.sit.mbeki'), () => d.beat === 'coffee' && !this.spoken.has('mbeki'), () => void this.sit(), 2.4);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.3, WALL_SCREEN.h, WALL_SCREEN.w), chair.material);
      screen.name = 'wall-screen-target';
      screen.position.copy(this.screenAt);
      scene.scene.add(screen);
      d.on(screen, t('prompt.screen'), () => d.beat === 'coffee' && !this.spoken.has('screen'), () => this.seeScreen(), 6);
      // Anywhere on the machine will do, and not only the mug.
      const mug = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.9, 0.62), chair.material);
      mug.name = 'mug-target';
      mug.position.set(COFFEE.x, COFFEE.y + 0.34, COFFEE.z + 0.12);
      scene.scene.add(mug);
      d.on(mug, t('prompt.mug'), () => d.beat === 'coffee', () => {
        ship.table.coffee.point(false);
        this.strike();
      }, 2.4);
    };
  }

  private meet: (() => void) | null;

  stand(): Pose {
    // At the head of the table: the crew before them, the screen beyond to one side, and to the other the galley
    // with the coffee machine and its arrow. All of it in one look.
    const { x, z } = START;
    return { x, z, eye: EYE, yaw: Math.atan2(x - (ROUND_TABLE.x + 2.4), z - (ROUND_TABLE.z + 0.55)), pitch: -0.05 };
  }

  enter(beat: Beat): void {
    const { d } = this;
    const { ship } = d.scene;
    if (beat === 'coffee') {
      this.meet?.();
      d.checkpoint('night');
      const at = tableSeat('mbeki');
      d.cast.place('mbeki', at, 'tableMug');
      d.cast.place('quill', QUILL, 'tablet');
      d.cast.place('carrow', CARROW, 'mug');
      this.evening();
      ship.table.coffee.point(true);
      d.objective('objective.coffee', 'objective.coffee.note');
      d.pointAt(new THREE.Vector3(COFFEE.x, COFFEE.y + 0.1, COFFEE.z), COFFEE.stand);
      // ORION's frame is about, and leads nobody to a coffee.
      d.orion.station(ORION_STANDS.x, ORION_STANDS.z, ORION_STANDS.yaw);
      d.teach();
      return;
    }
    if (beat === 'strike') {
      d.pointAt(null, null);
      return;
    }
    d.objective('objective.follow');
    this.way = new WayOut(d);
    ship.turret.setWarning(false);
  }

  /** The ship at two in the morning: its lamps down, and the one over the table. */
  private evening(): void {
    this.light = this.lightTo = 0.7;
    this.d.scene.power.setMix('emergency', 'full', this.light);
    this.d.scene.ship.table.lamp(1.15);
  }

  private seeScreen(): void {
    this.spoken.add('screen');
    orionSays('pro.orion.screen');
  }

  /**
   * A word with one of them over the coffee: what is on their mind, one thing said back, and their answer to that. Left
   * before anything was said, it can be had again. `seated`: across the table from them, from the chair.
   */
  private async chat(who: CrewId, seated = false): Promise<void> {
    const { d } = this;
    const { hello, asks } = CHATS[who];
    d.cast.watch(who, null);
    const framed = new Framing(d, { at: (out) => d.cast.get(who).eye(out), from: [1.45, 2.05], tall: 1.3 }, seated);
    const said = await converse({ who, hello, asks: asks.map((ask) => ({ ...ask, ends: true })), framed, here: () => !d.disposed && d.beat === 'coffee' });
    if (said.length) this.spoken.add(who);
  }

  /** Sits down across from Mbeki, and has it with him there. */
  private async sit(): Promise<void> {
    const { d } = this;
    const seat = tableSeat('player');
    d.takeControl(false);
    await d.glide({ x: seat.x, z: seat.z, eye: 1.2, yaw: Math.atan2(seat.x - tableSeat('mbeki').x, seat.z - tableSeat('mbeki').z), pitch: -0.02 }, 1.3, null, true);
    if (d.disposed) return;
    ShipSounds.seat();
    await pause(0.5);
    await this.chat('mbeki', true);
    if (d.disposed) return;
    const out = { x: seat.x - 0.62, z: seat.z + 0.5 };
    await d.glide({ ...out, eye: EYE, yaw: d.pose().yaw, pitch: 0 }, 1.1, null, false);
    if (d.disposed || d.beat !== 'coffee') return;
    d.handControl();
  }

  // ------------------------------------------------------------------ the strike

  private strike(): void {
    const { d } = this;
    const { ship } = d.scene;
    d.setBeat('strike');
    gameState.setObjective('');
    this.tone = ShipSounds.startSignal();
    this.lockdown.start();
    this.cue = 0;
    const P = PROLOGUE;
    const { at } = this.lockdown.script;
    this.cues = [
      [0, () => ship.table.mug(true)],
      [P.RATTLE, () => {
        ShipSounds.rattle(1.7);
        ship.table.wall('drill');
        ship.column.set('signal');
        this.flicker = 1;
        this.lightTo = 0.55;
      }],
      [P.MUG.DROP + P.MUG.FALL, () => {
        // Out of the hand, and all over the deck.
        ship.table.mug(false);
        ship.table.spill(true);
        ShipSounds.smash();
        this.lightTo = 0.45;
      }],
      [at['pro.orion.course'] + 0.2, () => {
        ShipSounds.groan();
        this.flicker = 0.7;
        this.lightTo = 0.4;
      }],
      [at['pro.orion.doors'], () => (this.lightTo = 0.34)],
      [this.lockdown.script.over, () => d.setBeat('dark')],
    ];
  }

  // ------------------------------------------------------------------ every frame

  update(dt: number): void {
    const { d } = this;
    const { scene } = d;
    const { ship, power, player } = scene;
    if (d.beat === 'coffee') return this.waiting(dt);

    if (this.ending) return;
    // The lights: down to where they are going, with a stutter when something has just hit them.
    this.light += (this.lightTo - this.light) * Math.min(1, dt * 2.2);
    this.flicker = Math.max(0, this.flicker - dt * 0.55);
    const time = motion.gameTime;
    const stutter = motion.reduced ? 0 : this.flicker * 0.34 * (Math.sin(time * 41) * Math.sin(time * 23.7) > 0.2 ? 1 : 0);
    power.setMix('emergency', 'full', Math.max(0, this.light - stutter));
    ship.table.lamp(Math.max(0.12, this.light * 1.5 - stutter * 1.5));

    this.lockdown.update(dt);
    const struck = this.lockdown.t;
    if (struck >= 0) {
      this.mug(struck);
      while (this.cue < this.cues.length && struck >= this.cues[this.cue][0]) this.cues[this.cue++][1]();
      // The deck leans as she comes round, and never quite comes back.
      const tilt = this.lockdown.script.at['pro.orion.course'];
      const lean = THREE.MathUtils.smoothstep(struck, tilt, tilt + 2.6);
      const roll = motion.reduced ? 0 : lean * (PROLOGUE.LEAN + 0.7 * Math.sin(time * 0.9)) * DEG;
      const shiver = motion.reduced ? 0 : (0.25 + 0.75 * lean) * 0.0035;
      player.heel.roll = roll + Math.sin(time * 9.1) * 0.0016 * lean;
      player.heel.x = Math.sin(time * 31) * shiver;
      player.heel.y = Math.sin(time * 27 + 1) * shiver;
    }
    const { way } = this;
    this.tone?.set(way ? 0.5 + 0.06 * way.dark : 0.55);
    if (!way) return;
    way.update(dt);
    if (way.light !== this.lightTo) {
      this.lightTo = way.light;
      this.flicker = 1;
    }
    d.failing = this.light < 0.24;
    if (way.stage === 'done' && d.free && !PanelManager.isOpen) void this.collapse();
  }

  private waiting(dt: number): void {
    const { d } = this;
    const { camera } = d.scene;
    const { coffee } = d.scene.ship.table;
    this.askedAt -= dt;
    if (this.askedAt <= 0) {
      this.askedAt = 0.1;
      camera.getWorldPosition(this.look);
      this.to.copy(coffee.middle).project(camera);
      const inPicture = Math.abs(this.to.x) < 1 && Math.abs(this.to.y) < 1 && this.to.z < 1;
      // Any of it will do: its middle, its top, or either side.
      this.machineSeen = inPicture && LOOKS.some(([x, y]) => clearSight(this.look, this.to.copy(coffee.middle).add(this.from.set(x, y, 0)), d.scene.player.colliders));
    }
    coffee.face(camera, dt, this.machineSeen);
    if (!d.idle() || PanelManager.isOpen) return;
    this.hint(dt);
    // Looking at the wall screen is enough to be told about it.
    if (this.spoken.has('screen')) return;
    camera.getWorldPosition(this.look);
    this.to.copy(this.screenAt).sub(this.look);
    const far = this.to.length();
    camera.getWorldDirection(this.look);
    if (far < 11 && this.to.dot(this.look) / far > 0.965 && !UIManager.captionUp) this.looked += dt;
    else this.looked = Math.max(0, this.looked - dt);
    if (this.looked > 0.9) this.seeScreen();
  }

  /** Carrow, to somebody who has stood about at the table: where the coffee is. She turns and points. */
  private hint(dt: number): void {
    const { d } = this;
    if (this.hinted || d.teaching || UIManager.captionUp) return;
    const p = d.scene.player.rig.position;
    this.stood = Math.hypot(p.x - ROUND_TABLE.x, p.z - ROUND_TABLE.z) < PROLOGUE.HINT_WITHIN ? this.stood + dt : 0;
    if (this.stood < PROLOGUE.HINT_AFTER) return;
    this.hinted = true;
    const { cast } = d;
    const at = d.scene.ship.table.coffee.middle;
    const way = Math.atan2(at.x - CARROW.x, at.z - CARROW.z);
    void cast.go('carrow', [{ x: CARROW.x + 0.3 * Math.sin(way), z: CARROW.z + 0.3 * Math.cos(way) }], 0.9, 'mug').then(() => {
      if (d.disposed || d.beat !== 'coffee') return;
      cast.get('carrow').setPose('point', 0.4);
      cast.watch('carrow', at);
    });
    void speak('carrow', 'pro.carrow.machine').then(() => {
      if (d.disposed || d.beat !== 'coffee') return;
      cast.get('carrow').setPose('mug', 0.5);
      cast.watch('carrow', null);
    });
  }

  /** The mug, from the tray to the hand, and out of it as everything shakes: onto the deck where it is found in the morning. */
  private mug(s: number): void {
    const { table } = this.d.scene.ship;
    const { MUG } = PROLOGUE;
    if (s >= MUG.DROP + MUG.FALL) return;
    const { camera } = this.d.scene;
    camera.updateWorldMatrix(true, false);
    const [x, y, z] = MUG.HAND;
    const hand = this.look.set(x, y, z).applyMatrix4(camera.matrixWorld);
    const turn = camera.rotation.y + this.d.scene.player.rig.rotation.y;
    if (s < MUG.DROP) {
      const k = THREE.MathUtils.smootherstep(s, 0, MUG.TAKE);
      const shake = motion.reduced ? 0 : THREE.MathUtils.smoothstep(s, PROLOGUE.RATTLE, PROLOGUE.RATTLE + 0.3) * 0.006;
      this.to.set(COFFEE.x, COFFEE.y, COFFEE.z).lerp(hand, k);
      this.to.y += 0.05 * Math.sin(Math.PI * k) + shake * Math.sin(s * 57);
      this.to.x += shake * Math.sin(s * 43);
      this.from.copy(this.to);
      table.held(this.to, this.lie.set(0, turn * k + 0.5, 0));
      return;
    }
    const k = (s - MUG.DROP) / MUG.FALL;
    this.to.set(THREE.MathUtils.lerp(this.from.x, COFFEE.spill.x + 0.42, k), THREE.MathUtils.lerp(this.from.y, 0.04, k * k) + 0.12 * Math.sin(Math.PI * k) * (1 - k), THREE.MathUtils.lerp(this.from.z, COFFEE.spill.z + 0.24, k));
    table.held(this.to, this.lie.set(4.2 * k, 0.5 + 2 * k, 2.6 * k));
  }

  // ------------------------------------------------------------------ under

  /**
   * The second bulkhead is sealed too, and the player goes down in front of it (wake/cine/passingOut.ts): black, one look
   * at something they will not remember, and the white sky. Then a time, typed on black.
   */
  private async collapse(): Promise<void> {
    if (this.ending) return;
    this.ending = true;
    const { d } = this;
    const { player } = d.scene;
    d.takeControl(false);
    // The game's own display goes too: nothing is left on the screen but what they see.
    motion.conductor.hold(UNDER);
    d.pointAt(null, null);
    gameState.setObjective('');
    player.heel.x = player.heel.y = player.heel.roll = 0;
    const LAST = { stay: 'pro.orion.stay', mayday: 'pro.orion.mayday' } as const;
    const under = new PassingOut(d.scene, d.stage, this.memory, d.pose(), (line) => saysFor('orion', LAST[line], strikeSeconds(LAST[line])), (k) => this.tone?.set(k));
    this.under = under;
    await d.film(PassingOut.SECONDS, under, true);
    if (d.disposed) return;
    this.tone?.stop(0.05);
    this.tone = null;
    d.checkpoint('helm_locked');
    // The black is up under the white before the white goes, and until there is something else to see.
    let up!: () => void;
    void StoryCard.black(t('pro.time'), 1.5, new Promise<void>((resolve) => (up = resolve)));
    d.scene.onTick = null;
    under.end();
    this.under = null;
    this.quiet();
    under.wash.classList.add('gone');
    setTimeout(() => under.wash.remove(), 700);
    await pause(3.6);
    if (d.disposed) return up();
    await d.away('adrift', () => {
      this.ending = false;
      d.cast.hideAll();
      d.begin('wake');
    }, up);
    motion.conductor.release(UNDER);
  }

  /** Nothing of the strike goes on: its sounds, its shutters, its lights. */
  private quiet(): void {
    this.lockdown.reset();
    this.way?.restore();
    this.way = null;
    this.d.failing = false;
    this.lightTo = this.light = 1;
  }

  dispose(): void {
    motion.conductor.release(UNDER);
    this.tone?.stop(0.1);
    this.quiet();
    this.under?.end();
    document.querySelector('.white-sky')?.remove();
    const { heel } = this.d.scene.player;
    heel.x = heel.y = heel.roll = 0;
  }
}
