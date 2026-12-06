import * as THREE from 'three';
import type { Engine } from '../../core/Engine';
import type { PlottedCourse } from '../../core/GameState';
import { InputManager } from '../../core/InputManager';
import { PACE } from '../../core/prepare';
import type { Pace, Pacer } from '../../core/prepare';
import { AudioSystem } from '../../audio/AudioSystem';
import { BINDINGS } from '../../content/controls';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { BELT_RUN, NAV } from '../../content/tuning';
import { registerMiniGame } from '../../debug/hooks';
import { PLANETS, chartTrip } from '../../galaxy/planetData';
import { damp, ease, motion } from '../../motion';
import { HoldToSkip } from '../../ui/HoldToSkip';
import { PanelManager } from '../../ui/PanelManager';
import { UIManager } from '../../ui/UIManager';
import { NAV_SCREEN } from '../interior/console';
import type { ShipInteriorScene } from '../ShipInteriorScene';
import { BeltHud } from './hud';
import { BeltRunSim, reliefAfter, steer, type Rock, type Ship } from './sim';
import { BeltWorld, INK } from './world';

/**
 * Belt Run (MG1): the flying game on the navigation console's centre screen. Once the console has
 * booted, the player flies the Wren's approach through the asteroid belt to Kethra; reaching it
 * locks the course the rest of the level uses.
 *
 * The game is its own small scene (world.ts) with its instruments (hud.ts), drawn each frame into
 * a texture that the console's live pane shows (console.ts, buildLiveScreen): it is on the screen,
 * in the room, not laid over the page. The rules are in sim.ts; this file is the phases and what
 * each one looks and sounds like:
 *
 *   boot         the scan resolves Kethra and the Wren flies in. No input.
 *   fly          the player steers. A hit costs a shield; the third overloads them.
 *   overload     the ship is pulled off the lane, unharmed.
 *   recalibrate  "Recalibrating navigation": back to the start, shields restored, a gentler field.
 *   arrive       past the belt: the ship slows and Kethra fills the screen.
 *   won          "Destination reached", held, then onComplete.
 *
 * Every phase is driven by its own clock of game time (it stops with the pause menu), and what a
 * phase shows is a function of that clock, so skipping the boot is only a jump to its end.
 */

type Phase = 'idle' | 'boot' | 'fly' | 'overload' | 'recalibrate' | 'arrive' | 'won' | 'leaving';

/** The distance the screen counts down: Kethra's orbit from the Wren's, as the solar chart has it. */
const DISTANCE_MKM = PLANETS.find((p) => p.id === 'kethra')!.orbitRadius - NAV.SHIP_ORBIT_MKM;
/** How bright the picture is on the console's glass, against the room's other screens. */
const PANE_GAIN = 1.15;
/** The picture's width in pixels at most, by quality tier. */
const PICTURE_WIDTH = { low: 1024, medium: 1536, high: 1920 } as const;
/** The share of the view's width the console's screen takes while the game plays (GameFlow, SCREEN_FILL). */
const VIEW_SHARE = 0.86;
/** How far below the frame the ship sinks when it is pulled off course. */
const OFF_COURSE_DROP = 6.5;
/** Seconds for the picture to fade from the console when the game closes. */
const LEAVE_SECONDS = 0.6;
/** How long the line of keys stays up at the start of a run. */
const KEYS_SECONDS = 7;

const LEFT = [...BINDINGS.left.codes, ...BINDINGS.lookLeft.codes];
const RIGHT = [...BINDINGS.right.codes, ...BINDINGS.lookRight.codes];
const UP = [...BINDINGS.forward.codes, ...BINDINGS.lookUp.codes];
const DOWN = [...BINDINGS.back.codes, ...BINDINGS.lookDown.codes];
const STEERING = new Set([...LEFT, ...RIGHT, ...UP, ...DOWN]);
const held = (codes: string[]) => codes.some((code) => InputManager.isDown(code));

const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
const smooth = (k: number) => {
  const c = clamp01(k);
  return c * c * (3 - 2 * c);
};
/** 0 before `from`, 1 after `from + over`, eased between. */
const ramp = (time: number, from: number, over: number) => smooth((time - from) / over);

/**
 * The course a finished run locks: from the Wren's parking orbit, through the belt, to where Kethra
 * will be. In Mkm on the desk chart's axes; the days and cells are the solar chart's own figures.
 */
function lockedCourse(): PlottedCourse {
  const start = [NAV.SHIP_ORBIT_MKM, 0, 0];
  const end = NAV.KETHRA_ARRIVAL_MKM;
  const at = (k: number) => start.map((v, i) => v + (end[i] - v) * k);
  /** The point on the course at `radius` from the sun: where it crosses a belt edge. */
  const crossing = (radius: number) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      const [x, , z] = at(mid);
      if (Math.hypot(x, z) < radius) lo = mid;
      else hi = mid;
    }
    return at(lo);
  };
  return { points: [...start, ...crossing(NAV.BELT_INNER_MKM), ...crossing(NAV.BELT_OUTER_MKM), ...end], ...chartTrip('kethra') };
}

export interface BeltRunOptions {
  engine: Engine;
  /** The room whose console the game plays on. */
  ship: ShipInteriorScene;
  /** The player's skills; Insight 2 flags the rocks on the ship's line. */
  stats: { insight: number };
  /** Which field the first run flies; each recalibration deals another. */
  seed?: number;
}

export class BeltRunGame {
  /** Kethra reached and the confirmation held: the course to save. Called once. */
  onComplete: ((course: PlottedCourse) => void) | null = null;
  /** The boot is over and the player has the ship. Called once. */
  onControl: (() => void) | null = null;
  /** A hit's jolt, 1 fading to 0, for whoever holds the room's camera. */
  jolt = 0;

  private readonly engine: Engine;
  private readonly room: ShipInteriorScene;
  private readonly stats: { insight: number };
  private readonly seed: number;
  private readonly world = new BeltWorld(BELT_RUN);
  private hud!: BeltHud;
  private target: THREE.WebGLRenderTarget | null = null;
  private pacer: Pacer | null = null;
  /** The live pane's own blank texture, put back when the game closes. */
  private paneBlank: THREE.Texture | null = null;
  private sim = new BeltRunSim(BELT_RUN, 0);
  private readonly ship: Ship = { x: 0, y: 0, vx: 0, vy: 0 };
  private readonly stick = { x: 0, y: 0 };

  private phase: Phase = 'idle';
  /** Seconds into the current phase. */
  private clock = 0;
  /** Things a phase does once, at a time on its clock; `cue` is the next one due. */
  private cues: { at: number; run: () => void }[] = [];
  private cue = 0;
  private recalibrations = 0;
  private autopilot = false;
  private autopilotOffered = false;
  private controlGiven = false;
  private completed = false;
  private disposed = false;
  private left: (() => void) | null = null;

  // What the picture shows, set by the phases and drawn by draw().
  /** How fast the field goes by, units/s. */
  private closing = 6;
  /** The ship's place off its lane position: behind, below, rolled. */
  private readonly pose = { z: 0, drop: 0, roll: 0 };
  private drive = 0;
  private rockFade = 1;
  private kethraProgress = 0;
  private arrival = 0;
  private reveal = 0;
  private markOpacity = 0;
  private shieldGlow = 0;
  private shieldColour: number = INK.cyan;
  /** Where the run had got to when the shields overloaded, for the slide back to the start. */
  private readonly lost = { progress: 0, x: 0, y: 0, roll: 0 };
  private slide = 1;

  private skip: HoldToSkip | null = null;
  private unhook: (() => void) | null = null;
  private unregister: (() => void) | null = null;
  private readonly onScreen = { x: 0, y: 0, radius: 0 };
  /** The rocks flagged this frame, as places on the picture; `marks` are reused frame to frame. */
  private readonly flagged: { x: number; y: number; radius: number }[] = [];
  private readonly marks: { x: number; y: number; radius: number }[] = [];

  constructor(opts: BeltRunOptions) {
    this.engine = opts.engine;
    this.room = opts.ship;
    this.stats = opts.stats;
    this.seed = opts.seed ?? 0xbe17;
  }

  // ------------------------------------------------------------------ set-up and tear-down

  /**
   * Builds the game and readies it on the GPU (programs, textures, first draws), a little per frame
   * at `pace`, so it can be done while the room is being played. Call once, before boot().
   */
  async prepare(pace: Pace = PACE.background): Promise<void> {
    const tier = this.engine.getQualityTier();
    await this.world.build(tier === 'low');
    if (this.disposed) return;
    const renderer = this.engine.renderer;
    // As many pixels across as the console's screen will be drawn with, and no more than the tier
    // allows. Measured against the whole display, not the window as it is now: the game is made
    // ready early, and the window may have gone full screen by the time it is played.
    const view = renderer.getDrawingBufferSize(new THREE.Vector2());
    const display = Math.max(view.x, window.screen.width * renderer.getPixelRatio());
    const width = Math.round(THREE.MathUtils.clamp(display * VIEW_SHARE, 720, PICTURE_WIDTH[tier]));
    const height = Math.round((width * NAV_SCREEN.h) / NAV_SCREEN.w);
    this.target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: tier === 'low' ? 0 : 4 });
    this.hud = new BeltHud(width, this.world.camera.fov, this.world.camera.aspect, {
      shields: t('mg1.label.shields'),
      kethra: t('mg1.label.kethra'),
      wren: t('mg1.label.wren'),
      unit: t('mg1.label.unit'),
      keys: [
        ['A D', t('mg1.key.steer')],
        ['W S', t('mg1.key.climb')],
      ],
    });
    this.world.camera.add(this.hud.group);
    this.hud.setDistance(DISTANCE_MKM);
    this.pacer = this.engine.newPacer(pace);
    await this.engine.warmInset(this.world.scene, this.world.camera, this.target, this.pacer);
  }

  /** Changes how fast prepare() works: all-out once the player is waiting on it. */
  setPace(pace: Pace): void {
    if (this.pacer) this.pacer.pace = pace;
  }

  /** Lights the console's centre screen and plays the scan. The player gets the ship at onControl. */
  boot(): void {
    if (this.phase !== 'idle' || this.disposed || !this.target) return;
    const pane = this.room.navScreen;
    if (pane) {
      this.paneBlank = pane.material.map;
      pane.material.map = this.target.texture;
      pane.material.color.setScalar(PANE_GAIN);
      pane.material.opacity = 0;
      pane.visible = true;
    }
    // A captured mouse and the walking HUD have no part in this; both come back in dispose().
    InputManager.captureAllowed = false;
    motion.conductor.hold('beltrun');
    window.addEventListener('keydown', this.onKeyDown);
    this.unhook = this.room.addFrameHook((_elapsed, dt) => this.update(dt));
    this.unregister = registerMiniGame({ name: 'beltrun', win: () => this.debugWin(), fail: () => this.debugFail() });
    this.skip = new HoldToSkip({ onSkip: () => this.skipBoot() });
    this.skip.show();

    this.hud.setDim(1);
    this.world.setReveal(0);
    this.world.setMarks(0);
    this.enter('boot', [
      { at: 0.15, run: () => {
        this.hud.showBanner(t('mg1.boot.title'), t('mg1.boot.sub'), 'info');
        AudioSystem.playTone(660, 0.12, 'sine', 0.05);
      } },
      { at: 2.3, run: () => AudioSystem.playTone(880, 1.4, 'sine', 0.04) },
      { at: 2.9, run: () => this.hud.hideBanner() },
      { at: 3.3, run: () => this.hud.showBanner(t('mg1.found.title'), t('mg1.found.sub'), 'info') },
      { at: 4.6, run: () => this.hud.setFrame(true) },
      { at: 5.1, run: () => this.hud.hideBanner() },
    ]);
  }

  /** Jumps the boot to its last moment; the next frame hands over the ship. */
  skipBoot(): void {
    if (this.phase === 'boot') this.clock = BELT_RUN.BOOT_SECONDS;
  }

  /** Fades the picture from the console, then frees everything. Resolves when it has gone. */
  close(): Promise<void> {
    if (this.disposed || this.phase === 'idle') {
      this.dispose();
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.left = resolve;
      this.enter('leaving', []);
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unhook?.();
    this.unregister?.();
    this.skip?.dispose();
    window.removeEventListener('keydown', this.onKeyDown);
    if (this.phase !== 'idle') {
      InputManager.captureAllowed = true;
      motion.conductor.release('beltrun');
    }
    const pane = this.room.navScreen;
    if (pane && this.paneBlank) {
      pane.visible = false;
      pane.material.opacity = 0;
      pane.material.map = this.paneBlank;
    }
    this.hud?.dispose();
    this.world.dispose();
    this.target?.dispose();
    this.left?.();
  }

  // ------------------------------------------------------------------ phases

  private enter(phase: Phase, cues: { at: number; run: () => void }[]): void {
    this.phase = phase;
    this.clock = 0;
    this.cues = cues.sort((a, b) => a.at - b.at);
    this.cue = 0;
  }

  /** One frame of game time. Driven by the room, so it stops with the pause menu. */
  private update(dt: number): void {
    if (this.disposed || this.phase === 'idle') return;
    this.clock += dt;
    while (this.cue < this.cues.length && this.cues[this.cue].at <= this.clock) this.cues[this.cue++].run();
    if (this.phase === 'boot') this.tickBoot();
    else if (this.phase === 'fly') this.tickFly(dt);
    else if (this.phase === 'overload') this.tickOverload(dt);
    else if (this.phase === 'recalibrate') this.tickRecalibrate(dt);
    else if (this.phase === 'arrive') this.tickArrive(dt);
    else if (this.phase === 'won') this.tickWon();
    else if (this.phase === 'leaving') this.tickLeaving();
    if (this.disposed) return;
    this.draw(dt);
  }

  /** The scan: the screen lights, Kethra resolves out of the dark, and the Wren rises into view. */
  private tickBoot(): void {
    const time = this.clock;
    const pane = this.room.navScreen;
    if (pane) pane.material.opacity = ramp(time, 0, 0.6);
    this.reveal = ramp(time, 0.9, 2);
    this.hud.setDim(1 - this.reveal);
    this.world.setReveal(this.reveal);
    const scanning = time > 0.3 && time < 2.7;
    this.hud.setScan(scanning ? (time - 0.3) / 2.4 : null);
    this.hud.setGauge(scanning ? (time - 0.3) / 2.4 : null);
    this.markOpacity = ramp(time, 2, 0.8);
    // The ship comes up from under the camera and settles into its place.
    const entered = ease.decelerate(clamp01((time - 3.4) / 2.2));
    this.pose.z = (1 - entered) * 7.5;
    this.pose.drop = (1 - entered) * 3.4;
    this.drive = entered;
    this.world.setMarks(ramp(time, 4.2, 1.2));
    this.closing = THREE.MathUtils.lerp(6, BELT_RUN.SPEED[0], ramp(time, 3.4, 2.6));
    if (time >= BELT_RUN.BOOT_SECONDS) this.beginFlight();
  }

  /** Hands the ship to the player at the start of the lane: the first time, and after each recalibration. */
  private beginFlight(): void {
    this.skip?.dispose();
    this.skip = null;
    const again = this.recalibrations > 0;
    this.sim = new BeltRunSim(BELT_RUN, this.seed + this.recalibrations * 101, reliefAfter(BELT_RUN, this.recalibrations));
    Object.assign(this.ship, { x: 0, y: 0, vx: 0, vy: 0 });
    Object.assign(this.pose, { z: 0, drop: 0, roll: 0 });
    this.drive = 1;
    this.rockFade = 1;
    this.reveal = 1;
    this.kethraProgress = 0;
    this.shieldColour = INK.cyan;
    const pane = this.room.navScreen;
    if (pane) pane.material.opacity = 1;
    this.world.setReveal(1);
    this.world.setMarks(1);
    this.hud.setDim(0);
    this.hud.setScan(null);
    this.hud.setGauge(null);
    this.hud.hideBanner();
    this.hud.setFrame(true);
    this.hud.setShields(this.sim.shields);
    this.hud.setProgress(0, !again);
    // One line at the top of the screen, used in turn: ORION's offer if it stands, else the keys
    // for the first few seconds and then the skill at work, if there is one.
    const cues: { at: number; run: () => void }[] = [];
    if (this.autopilot) {
      this.hud.setNote(t('mg1.note.auto'), 'info');
    } else if (again && this.recalibrations >= BELT_RUN.AUTOPILOT_AFTER) {
      this.autopilotOffered = true;
      this.hud.setNote(t('mg1.note.offer'), 'info');
      cues.push({ at: 0.3, run: () => this.say('mg1.orion.offer') });
    } else {
      this.hud.setNote('');
      this.hud.setKeys(true);
      cues.push({ at: 0.3, run: () => this.say(again ? 'mg1.orion.again' : 'mg1.orion.start') });
      cues.push({ at: KEYS_SECONDS, run: () => this.hud.setKeys(false) });
      if (this.stats.insight >= 2) {
        cues.push({ at: KEYS_SECONDS + 0.5, run: () => this.hud.setNote(t('mg1.note.insight'), 'good') });
        cues.push({ at: KEYS_SECONDS + 7, run: () => this.hud.setNote('') });
      }
    }
    this.enter('fly', cues);
    AudioSystem.playConfirm();
    if (!this.controlGiven) {
      this.controlGiven = true;
      this.onControl?.();
    }
  }

  private tickFly(dt: number): void {
    if (this.autopilot) this.sim.laneStick(this.ship, this.stick);
    else {
      this.stick.x = (held(RIGHT) ? 1 : 0) - (held(LEFT) ? 1 : 0);
      this.stick.y = (held(UP) ? 1 : 0) - (held(DOWN) ? 1 : 0);
    }
    steer(this.ship, this.stick.x, this.stick.y, BELT_RUN, dt);
    const event = this.sim.step(dt, this.ship);
    const progress = this.sim.progress;
    this.closing = this.sim.closing;
    this.kethraProgress = progress;
    this.hud.setProgress(progress);
    this.hud.setDistance(DISTANCE_MKM * (1 - progress));
    // The ring that names Kethra has done its job once the planet is plainly a planet.
    this.markOpacity = 1 - ramp(progress, 0.2, 0.25);
    // While nothing can hit, the shell breathes; otherwise it fades from the last strike.
    this.shieldGlow = damp(this.shieldGlow, this.sim.invulnerable > 0 ? 0.42 + 0.2 * Math.sin(this.clock * 13) : 0, 6, dt);
    if (event === 'hit') this.onHit();
    else if (event === 'overload') this.beginOverload();
    else if (event === 'arrived') this.beginArrival();
  }

  /** A hit the shields take: one bar, a jolt, a flicker, and a moment in which nothing else can hit. */
  private onHit(): void {
    this.hud.setShields(this.sim.shields);
    this.hud.pulse();
    this.jolt = 1;
    this.shieldGlow = 1.8;
    this.shieldColour = this.sim.shields === 1 ? INK.amber : INK.cyan;
    AudioSystem.playTone(96, 0.28, 'triangle', 0.16);
    AudioSystem.playTone(190, 0.12, 'square', 0.04);
    this.say(this.sim.shields === 2 ? 'mg1.orion.hit2' : 'mg1.orion.hit1');
  }

  /** The third hit: the shields overload and the ship is pulled off the lane, whole. */
  private beginOverload(): void {
    this.hud.setShields(0);
    this.hud.pulse();
    this.hud.setKeys(false);
    this.hud.setNote('');
    this.hud.showBanner(t('mg1.overload.title'), t('mg1.overload.sub'), 'warn');
    this.jolt = 1;
    this.shieldColour = INK.alarm;
    // Shoved away from the rock that did it.
    const rock = this.sim.struck;
    this.slide = rock && rock.x > this.ship.x ? -1 : 1;
    AudioSystem.playError();
    AudioSystem.playTone(70, 0.9, 'sine', 0.12);
    this.say('mg1.orion.overload');
    this.enter('overload', []);
  }

  private tickOverload(dt: number): void {
    const k = clamp01(this.clock / BELT_RUN.OVERLOAD_SECONDS);
    steer(this.ship, this.slide * 0.7, -0.4, BELT_RUN, dt);
    // The field keeps coming; it just can't touch a ship that is no longer in the lane.
    this.sim.t += dt;
    this.pose.roll = -this.slide * ease.accelerate(k) * 1.1;
    this.pose.drop = k * k * OFF_COURSE_DROP;
    // The shell gutters out and the engines with it.
    const gutter = 0.6 + 0.4 * Math.sin(this.clock * 15);
    this.shieldGlow = 2 * (1 - k) * gutter;
    this.drive = Math.max(0.12, (1 - k) * gutter);
    this.closing = damp(this.closing, BELT_RUN.SPEED[0] * 0.5, 2.5, dt);
    if (this.clock >= BELT_RUN.OVERLOAD_SECONDS) this.beginRecalibrate();
  }

  /** "Recalibrating navigation": the run winds back to its start and the shields come back. */
  private beginRecalibrate(): void {
    Object.assign(this.lost, { progress: this.sim.progress, x: this.ship.x, y: this.ship.y, roll: this.pose.roll });
    this.hud.showBanner(t('mg1.recal.title'), t('mg1.recal.sub'), 'info');
    this.shieldGlow = 0;
    this.shieldColour = INK.cyan;
    const total = BELT_RUN.RECALIBRATE_SECONDS;
    this.enter('recalibrate', [0, 1, 2].map((i) => ({
      at: total * (0.5 + i * 0.16),
      run: () => {
        this.hud.setShields(i + 1);
        AudioSystem.playTone(440 + i * 110, 0.12, 'sine', 0.07);
      },
    })));
    AudioSystem.playTone(220, total * 0.8, 'sine', 0.035);
  }

  private tickRecalibrate(dt: number): void {
    const k = clamp01(this.clock / BELT_RUN.RECALIBRATE_SECONDS);
    // The old field fades off the screen while it is still moving.
    this.rockFade = 1 - smooth(k / 0.25);
    if (this.rockFade > 0) this.sim.t += dt;
    this.hud.setGauge(k);
    this.hud.setScan(k);
    this.hud.setDim(0.5 * Math.sin(Math.PI * k));
    // Kethra, the track and the distance all run back to where the lane begins.
    const back = ease.standard(clamp01((k - 0.1) / 0.7));
    this.kethraProgress = this.lost.progress * (1 - back);
    this.hud.setProgress(this.kethraProgress);
    this.hud.setDistance(DISTANCE_MKM * (1 - this.kethraProgress));
    // And the ship comes back up into its place.
    const home = ease.decelerate(clamp01((k - 0.55) / 0.4));
    Object.assign(this.ship, { x: this.lost.x * (1 - home), y: this.lost.y * (1 - home), vx: 0, vy: 0 });
    this.pose.drop = OFF_COURSE_DROP * (1 - home);
    this.pose.roll = this.lost.roll * (1 - home);
    this.drive = 0.12 + 0.88 * home;
    this.closing = damp(this.closing, BELT_RUN.SPEED[0], 2, dt);
    if (this.clock >= BELT_RUN.RECALIBRATE_SECONDS) {
      this.recalibrations++;
      this.beginFlight();
    }
  }

  /** Past the belt: the controls let go, the ship slows, and Kethra comes to fill the screen. */
  private beginArrival(): void {
    this.hud.setKeys(false);
    this.hud.setNote('');
    this.hud.setProgress(1);
    this.hud.setDistance(0);
    this.shieldGlow = 0;
    this.rockFade = 1;
    const { days, cells } = chartTrip('kethra');
    this.enter('arrive', [{
      at: BELT_RUN.ARRIVE_SECONDS * 0.55,
      run: () => {
        this.hud.showBanner(t('mg1.win.title'), t('mg1.win.sub', { days: String(days), cells: String(cells) }), 'good');
        AudioSystem.playChime();
        this.say('mg1.orion.win');
      },
    }]);
  }

  private tickArrive(dt: number): void {
    const k = clamp01(this.clock / BELT_RUN.ARRIVE_SECONDS);
    // Eased back to the middle of the lane, on the same steering the player had.
    steer(this.ship, -this.ship.x * 0.4, (-0.5 - this.ship.y) * 0.4, BELT_RUN, dt);
    this.sim.t += dt;
    this.arrival = ease.standard(k);
    this.kethraProgress = 1;
    // The belt is behind: what is left of it falls away as the ship slows.
    this.rockFade = 1 - ramp(k, 0, 0.5);
    this.closing = THREE.MathUtils.lerp(BELT_RUN.SPEED[1], 4, ease.decelerate(k));
    this.drive = THREE.MathUtils.lerp(1, 0.2, this.arrival);
    this.world.setMarks(1 - this.arrival);
    this.markOpacity = 0;
    if (this.clock >= BELT_RUN.ARRIVE_SECONDS) this.enter('won', []);
  }

  /** "Destination reached" holds on the console, then the course goes to whoever asked for it. */
  private tickWon(): void {
    if (this.completed || this.clock < BELT_RUN.WIN_HOLD) return;
    this.completed = true;
    this.unregister?.();
    this.onComplete?.(lockedCourse());
  }

  private tickLeaving(): void {
    const pane = this.room.navScreen;
    if (pane) pane.material.opacity = 1 - clamp01(this.clock / LEAVE_SECONDS);
    if (this.clock >= LEAVE_SECONDS) this.dispose();
  }

  // ------------------------------------------------------------------ the picture

  /** Insight 2: a rock is flagged while it is close and the ship, where it is now, is in its way. */
  private readonly inTheWay = (rock: Rock): boolean => {
    const left = rock.tMeet - this.sim.t;
    return !rock.spent && left > 0 && left < 1.8 && Math.hypot(rock.x - this.ship.x, rock.y - this.ship.y) < rock.r + BELT_RUN.SHIP_RADIUS + 0.4;
  };

  /** Lays out this frame from what the phase set, and draws it into the console's picture. */
  private draw(dt: number): void {
    const world = this.world;
    this.jolt = damp(this.jolt, 0, 5, dt);
    // The rocks beyond the lane come out with the scan, and thicken toward Kethra.
    world.flow(this.closing, dt, this.reveal * (0.4 + 0.6 * this.kethraProgress) * (1 - this.arrival));
    world.drawRocks(this.sim.live, this.sim.t, this.rockFade);
    this.flagged.length = 0;
    if (this.phase === 'fly' && this.stats.insight >= 2) {
      for (const rock of this.sim.live) {
        if (!this.inTheWay(rock)) continue;
        const mark = (this.marks[this.flagged.length] ??= { x: 0, y: 0, radius: 0 });
        world.rockOnScreen(rock, this.sim.t, mark);
        this.flagged.push(mark);
      }
    }
    this.hud.setFlags(this.flagged);
    world.placeShip(this.ship, dt, this.pose);
    world.setDrive(this.drive);
    world.setShield(this.shieldGlow, this.shieldColour);
    world.setKethra(this.kethraProgress, this.arrival, this.reveal);
    world.placeCamera(this.ship, dt, motion.reduced ? 0 : this.jolt, this.arrival);
    world.kethraOnScreen(this.onScreen);
    this.hud.markKethra(this.onScreen.x, this.onScreen.y, this.onScreen.radius, this.markOpacity);
    this.hud.update(dt);

    const renderer = this.engine.renderer;
    const previous = renderer.getRenderTarget();
    // The room paints its one shadow map in a frame of its own choosing (Engine, staticShadows);
    // this draw must not take that turn.
    const { autoUpdate, needsUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(this.target);
    try {
      renderer.render(world.scene, world.camera);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.shadowMap.autoUpdate = autoUpdate;
      renderer.shadowMap.needsUpdate = needsUpdate;
    }
  }

  private say(key: StringKey): void {
    UIManager.showCaption(t(key), 4200);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.phase !== 'fly' || PanelManager.isOpen) return;
    // The arrow keys would otherwise scroll a page that has anything to scroll.
    if (STEERING.has(e.code)) e.preventDefault();
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && this.autopilotOffered && !this.autopilot && !e.repeat) {
      this.autopilot = true;
      this.hud.setNote(t('mg1.note.auto'), 'info');
      this.say('mg1.orion.auto');
      AudioSystem.playConfirm();
    }
  };

  // ------------------------------------------------------------------ tests and the debug harness

  /** What the tools in tools/ read. */
  state() {
    return {
      phase: this.phase,
      clock: this.clock,
      t: this.sim.t,
      progress: this.sim.progress,
      shields: this.sim.shields,
      invulnerable: this.sim.invulnerable,
      recalibrations: this.recalibrations,
      relief: reliefAfter(BELT_RUN, this.recalibrations),
      ship: { ...this.ship },
      rocks: this.sim.live.length,
      flagged: this.flagged.length,
      autopilot: this.autopilot,
      autopilotOffered: this.autopilotOffered,
      jolt: this.jolt,
      shieldGlow: this.shieldGlow,
      kethraProgress: this.kethraProgress,
      arrival: this.arrival,
      closing: this.closing,
      picture: this.target ? { width: this.target.width, height: this.target.height } : null,
    };
  }

  /** The harness's win: straight to the arrival, from the boot or mid-flight. */
  private debugWin(): void {
    if (this.phase === 'boot') {
      this.clock = BELT_RUN.BOOT_SECONDS;
      this.tickBoot();
    }
    if (this.phase === 'fly' || this.phase === 'overload' || this.phase === 'recalibrate') {
      Object.assign(this.pose, { z: 0, drop: 0, roll: 0 });
      this.hud.setDim(0);
      this.hud.setScan(null);
      this.hud.setGauge(null);
      this.hud.setShields(BELT_RUN.SHIELDS);
      this.beginArrival();
    }
  }

  /** The harness's fail: the shields overload now. */
  private debugFail(): void {
    if (this.phase !== 'fly') return;
    this.sim.shields = 0;
    this.beginOverload();
  }
}
