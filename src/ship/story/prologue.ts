import * as THREE from 'three';
import type { Chapter, Pose, WakeDirector } from '../wake/WakeDirector';
import type { Beat } from '../wake/beats';
import { COFFEE, ROUND_TABLE, WALL_SCREEN, portal, portalApproach, tableSeat } from '../interior/shipLayout';
import { StoryCard } from '../../ui/StoryCard';
import { UIManager } from '../../ui/UIManager';
import { PanelManager } from '../../ui/PanelManager';
import { orionSays, pause, says, speak } from '../../ui/say';
import { t } from '../../content/strings';
import { CREW, PROLOGUE } from '../../content/tuning';
import { ShipSounds } from '../../audio/shipSounds';
import type { SignalTone } from '../../audio/shipSounds';
import { motion } from '../../motion';
import { gameState } from '../../core/GameState';
import { talkTo } from './talk';

const EYE = 1.7;
const DEG = Math.PI / 180;
/** Where Quill stands with her tablet, between the table and the screen. */
const QUILL = { x: -6.35, z: 26.35, yaw: -2.35 } as const;

/**
 * The prologue (the story bible, level 0): one warm, ordinary night with the crew at the round table in the
 * Commons, and then the signal. The coffee and the talking are the player's own time; picking the mug up
 * starts the strike, which happens round them while they still have their feet; and the way forward to the
 * helm is through a ship going dark a section at a time. It ends in white as they reach the door.
 */
export class Prologue implements Chapter {
  readonly beats: readonly Beat[] = ['coffee', 'strike', 'dark'];
  private readonly d: WakeDirector;
  private readonly spoken = new Set<'carrow' | 'quill' | 'mbeki' | 'screen' | 'quiet'>();
  private tone: SignalTone | null = null;
  private stood = 0;
  private looked = 0;
  /** Seconds into the strike, or -1. */
  private struck = -1;
  private cue = 0;
  private cues: [number, () => void][] = [];
  /** How bright the ship is, 0 on emergency power to 1, and where that is going. */
  private light = 1;
  private lightTo = 1;
  private flicker = 0;
  /** How far forward the player has got: Commons, port passage, Turret Bay, fore corridor. */
  private leg = 0;
  private readonly screenAt = new THREE.Vector3(-1.4, WALL_SCREEN.y, WALL_SCREEN.z);
  private readonly look = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private ending = false;

  constructor(d: WakeDirector) {
    this.d = d;
    const { scene } = d;
    const { ship } = scene;
    const talk = (who: 'carrow' | 'quill' | 'mbeki', line: 'pro.carrow' | 'pro.quill' | 'pro.mbeki') =>
      d.on(d.cast.get(who).object, talkTo(who), () => d.beat === 'coffee' && !this.spoken.has(who) && d.cast.isHere(who), () => {
        this.spoken.add(who);
        says(who, line);
      }, 3.3);
    // The people are built after this: their interactions are registered as the chapter begins (enter).
    this.meet = () => {
      this.meet = null;
      talk('carrow', 'pro.carrow');
      talk('quill', 'pro.quill');
      talk('mbeki', 'pro.mbeki');
      const seat = tableSeat('player');
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.7), new THREE.MeshBasicMaterial({ visible: false }));
      chair.name = 'own-chair-target';
      chair.position.set(seat.x, 0.5, seat.z);
      scene.scene.add(chair);
      d.on(chair, t('prompt.sit.mbeki'), () => d.beat === 'coffee' && !this.spoken.has('quiet'), () => void this.sit(), 2.4);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.3, WALL_SCREEN.h, WALL_SCREEN.w), chair.material);
      screen.name = 'wall-screen-target';
      screen.position.copy(this.screenAt);
      scene.scene.add(screen);
      d.on(screen, t('prompt.screen'), () => d.beat === 'coffee' && !this.spoken.has('screen'), () => this.seeScreen(), 6);
      const mug = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), chair.material);
      mug.name = 'mug-target';
      mug.position.set(COFFEE.x, COFFEE.y + 0.12, COFFEE.z);
      scene.scene.add(mug);
      d.on(mug, t('prompt.mug'), () => d.beat === 'coffee', () => this.strike(), 2.4);
      d.on(ship.doors.bridge.target, t('prompt.lockout'), () => d.beat === 'dark' && this.leg >= 3 && !this.ending, () => void this.white(), 3.4);
    };
  }

  private meet: (() => void) | null;

  stand(): Pose {
    // Between the table and the galley, with the table, the crew and the screen beyond them all in view.
    const x = -11.35;
    const z = 31.1;
    return { x, z, eye: EYE, yaw: Math.atan2(x - (ROUND_TABLE.x + 1.2), z - (ROUND_TABLE.z - 1)), pitch: -0.06 };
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
      d.cast.place('carrow', { ...COFFEE.machine, yaw: 0.05 }, 'fix', { busy: true });
      this.evening();
      d.objective('objective.coffee', 'objective.coffee.note');
      d.pointAt(new THREE.Vector3(COFFEE.x, COFFEE.y + 0.1, COFFEE.z), COFFEE.stand);
      d.teach();
      return;
    }
    if (beat === 'strike') {
      d.pointAt(null, null);
      return;
    }
    // Forward: the spine first, which is the way anybody would go, and which shuts.
    this.leg = 0;
    d.objective('objective.helm.lock');
    const p = portal('commonsFore');
    d.pointAt(new THREE.Vector3(p.centre, 1.6, p.at), portalApproach(p, 1, 0.6));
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

  /** Sits down across from Mbeki: he waits until the player has settled, and says it to the table. */
  private async sit(): Promise<void> {
    const { d } = this;
    this.spoken.add('quiet');
    const seat = tableSeat('player');
    d.takeControl(false);
    await d.glide({ x: seat.x, z: seat.z, eye: 1.2, yaw: Math.atan2(seat.x - tableSeat('mbeki').x, seat.z - tableSeat('mbeki').z), pitch: -0.02 }, 1.3, null, true);
    if (d.disposed) return;
    ShipSounds.seat();
    await pause(0.7);
    this.spoken.add('mbeki');
    await speak('mbeki', 'pro.mbeki.quiet');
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
    const { cast } = d;
    d.setBeat('strike');
    gameState.setObjective('');
    this.struck = 0;
    this.cue = 0;
    this.tone = ShipSounds.startSignal();
    const aft = portal('commonsAft');
    const door = { x: aft.centre, z: aft.at };
    const beyond = { x: aft.centre - 0.4, z: 43.6 };
    const P = PROLOGUE;
    this.cues = [
      [0, () => ship.table.mug(true, 1)],
      [P.RATTLE, () => {
        ShipSounds.rattle(1.7);
        ship.table.wall('drill');
        ship.column.set('signal');
        this.flicker = 1;
        for (const who of ['mbeki', 'quill', 'carrow'] as const) {
          cast.watch(who, this.screenAt);
          cast.get(who).worry = 1;
        }
        cast.get('carrow').setPose('stand', 0.3);
      }],
      [1.9, () => {
        // It walks off the counter's edge.
        ship.table.mug(false);
        ship.table.spill(true);
        ShipSounds.smash();
        this.lightTo = 0.42;
      }],
      [P.DRILL, () => orionSays('pro.orion.drill')],
      [P.GO, () => {
        says('mbeki', 'pro.mbeki.go');
        const at = tableSeat('mbeki');
        cast.place('mbeki', { x: at.x + 0.62, z: at.z - 0.35, yaw: Math.atan2(door.x - at.x, door.z - at.z) }, 'point');
        cast.get('mbeki').worry = 1;
        cast.watch('mbeki', null);
        ship.table.set('left');
        ShipSounds.chair();
        void cast.go('quill', [{ x: -8.2, z: 25.4 }, { x: -11.6, z: 27.6 }, { x: -12.4, z: 31.5 }, door, beyond], CREW.RUN).then(() => cast.hide('quill'));
      }],
      [P.GO + 0.9, () => {
        // Out from behind the counter, and after her.
        void cast.go('carrow', [{ x: -3.3, z: 34.35 }, { x: -11.0, z: 34.4 }, { x: -12.6, z: 33.4 }, { x: -14.3, z: 34.4 }, door, beyond], CREW.RUN * 1.06).then(() => cast.hide('carrow'));
      }],
      [P.TILT, () => {
        orionSays('pro.orion.course');
        ShipSounds.groan();
        this.lightTo = 0.36;
        cast.get('mbeki').setPose('brace', 0.5);
      }],
      [P.TILT + 1.2, () => {
        const at = cast.get('mbeki').object.position;
        void cast.go('mbeki', [{ x: at.x - 1.4, z: at.z + 0.2 }, { x: -11.4, z: 30.6 }, { x: -14.6, z: 33.5 }], CREW.RUN * 0.92).then(() => {
          // He stops at the corridor, and turns round.
          const { x, z } = cast.get('mbeki').object.position;
          const eye = d.scene.player.rig.position;
          cast.place('mbeki', { x, z, yaw: Math.atan2(eye.x - x, eye.z - z) }, 'stand', { solid: false });
          cast.get('mbeki').worry = 1;
        });
      }],
      [P.HELM, () => says('mbeki', 'pro.mbeki.helm')],
      [P.HELM + 3.6, () => {
        d.objective('objective.helm.lock');
        cast.get('mbeki').setPose('point', 0.4);
      }],
      [P.HERO, () => {
        says('mbeki', 'pro.mbeki.hero');
        void cast.go('mbeki', [{ ...door, z: door.z - 0.4 }, beyond], CREW.RUN).then(() => {
          cast.hide('mbeki');
          ship.story.bulkheads.drop('aft');
        });
        d.setBeat('dark');
        this.lightTo = 0.3;
      }],
    ];
  }

  // ------------------------------------------------------------------ every frame

  update(dt: number): void {
    const { d } = this;
    const { scene } = d;
    const { ship, power, player } = scene;
    if (d.beat === 'coffee') return this.waiting(dt);

    // The lights: down to where they are going, with a stutter when something has just hit them.
    this.light += (this.lightTo - this.light) * Math.min(1, dt * 2.2);
    this.flicker = Math.max(0, this.flicker - dt * 0.55);
    const time = motion.gameTime;
    const stutter = motion.reduced ? 0 : this.flicker * 0.34 * (Math.sin(time * 41) * Math.sin(time * 23.7) > 0.2 ? 1 : 0);
    power.setMix('emergency', 'full', Math.max(0, this.light - stutter));
    ship.table.lamp(Math.max(0.12, this.light * 1.5 - stutter * 1.5));

    if (this.struck >= 0) {
      this.struck += dt;
      while (this.cue < this.cues.length && this.struck >= this.cues[this.cue][0]) this.cues[this.cue++][1]();
      // The deck leans as she comes round, and never quite comes back.
      const lean = THREE.MathUtils.smoothstep(this.struck, PROLOGUE.TILT, PROLOGUE.TILT + 2.6);
      const roll = motion.reduced ? 0 : lean * (PROLOGUE.LEAN + 0.7 * Math.sin(time * 0.9)) * DEG;
      const shiver = motion.reduced ? 0 : (0.25 + 0.75 * lean) * 0.0035;
      player.heel.roll = roll + Math.sin(time * 9.1) * 0.0016 * lean;
      player.heel.x = Math.sin(time * 31) * shiver;
      player.heel.y = Math.sin(time * 27 + 1) * shiver;
    }
    this.tone?.set(d.beat === 'strike' ? 0.55 : 0.5 + this.leg * 0.13);
    if (d.beat === 'dark') this.forward();
  }

  private waiting(dt: number): void {
    const { d } = this;
    const { camera } = d.scene;
    if (!d.idle() || PanelManager.isOpen) return;
    this.stood += dt;
    if (this.stood > PROLOGUE.NUDGE && this.stood - dt <= PROLOGUE.NUDGE) d.showWay();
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

  /** Forward, a leg at a time: each way in shuts behind, each section goes darker than the last. */
  private forward(): void {
    const { d } = this;
    const { scene } = d;
    const { ship } = scene;
    const { x, z } = scene.player.rig.position;
    const { bulkheads } = ship.story;
    const step = (light: number) => {
      this.leg++;
      this.lightTo = light;
      this.flicker = 1;
      ShipSounds.breaker();
    };
    if (this.leg === 0 && z < 19.5) {
      // The spine's bulkhead comes down in front of them.
      step(0.2);
      ship.story.clocks(true);
      bulkheads.drop('fore');
      bulkheads.drop('watch');
      bulkheads.drop('electrical');
      const p = portal('commonsPort');
      d.pointAt(new THREE.Vector3(p.at, 1.6, p.centre), portalApproach(p, -1, 1.7));
      void pause(0.7).then(() => !d.disposed && d.beat === 'dark' && orionSays('pro.orion.reroute'));
    } else if (this.leg === 1 && x < -26.1 && z < 17) {
      step(0.11);
      bulkheads.drop('port');
      const p = portal('turretPort');
      d.pointAt(new THREE.Vector3(p.centre, 1.6, p.at), portalApproach(p, -1, 2.4));
    } else if (this.leg === 2 && z < 11.2 && x < -21) {
      step(0.04);
      bulkheads.drop('spine');
      d.pointAt(ship.doors.bridge.anchors.high, portalApproach(portal('bridge'), 1, 1.1));
      void pause(0.5).then(() => !d.disposed && d.beat === 'dark' && orionSays('pro.orion.door'));
    }
    if (this.leg === 3 && z < 3.8) {
      this.lightTo = 0;
      // Close enough to reach for it: the hand goes out whether E does or not.
      if (!this.ending && Math.hypot(x - ship.doors.bridge.anchors.high.x, z - 0.9) < 1.05) void this.white();
    }
  }

  // ------------------------------------------------------------------ white

  /** The hand on the panel, and everything goes white: one slow wash up to it, never a flash. Then a time, typed on black. */
  private async white(): Promise<void> {
    if (this.ending) return;
    this.ending = true;
    const { d } = this;
    d.takeControl(false);
    d.pointAt(null, null);
    gameState.setObjective('');
    UIManager.clearCaption();
    const wash = document.createElement('div');
    wash.className = 'white-sky';
    document.body.appendChild(wash);
    this.tone?.set(1.2);
    ShipSounds.whiteSky(PROLOGUE.WHITE_UP + 0.2);
    const { player, camera } = d.scene;
    const from = d.pose();
    await d.play(PROLOGUE.WHITE_UP, (k) => {
      const e = k * k * (3 - 2 * k);
      wash.style.opacity = e.toFixed(3);
      if (motion.reduced) return;
      player.rig.position.set(THREE.MathUtils.lerp(from.x, -15.2, e * 0.7), 0, THREE.MathUtils.lerp(from.z, 0.75, e * 0.7));
      camera.position.y = from.eye + 0.01 * Math.sin(k * 40) * (1 - k);
    });
    this.tone?.stop(0.05);
    this.tone = null;
    await pause(PROLOGUE.WHITE_HOLD);
    if (d.disposed) return;
    d.checkpoint('helm_locked');
    player.heel.x = player.heel.y = player.heel.roll = 0;
    this.struck = -1;
    // The black is up under the white before the white goes, and until there is something else to see.
    let up!: () => void;
    void StoryCard.black(t('pro.time'), 1.5, new Promise<void>((resolve) => (up = resolve)));
    wash.classList.add('gone');
    setTimeout(() => wash.remove(), 700);
    await pause(3.6);
    if (d.disposed) return up();
    await d.away('adrift', () => {
      this.ending = false;
      d.cast.hideAll();
      d.begin('wake');
    }, up);
  }

  dispose(): void {
    this.tone?.stop(0.1);
    document.querySelector('.white-sky')?.remove();
    const { heel } = this.d.scene.player;
    heel.x = heel.y = heel.roll = 0;
  }
}
