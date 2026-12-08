import * as THREE from 'three';
import type { ShipInteriorScene } from '../ShipInteriorScene';
import type { Beat } from './beats';
import { reached } from './beats';
import { buildFault } from './fault';
import type { Fault } from './fault';
import { WakeEyes, warmWakeBlur } from './WakeEyes';
import { RelinkPanel } from '../relink/RelinkPanel';
import { BypassPanel } from '../bypass/BypassPanel';
import { ClearanceGame } from '../clearance/ClearanceGame';
import { AFT_WALL, CONSOLE, DOOR, DOORS, SEATS, WAKE_SPOT, spaceAt } from '../interior/layout';
import type { DoorId, RoomId } from '../interior/layout';
import { LAMP_GREEN, LAMP_RED } from '../interior/roomKit';
import { MONITOR_ANCHOR } from '../interior/console';
import { WAVE_AFT, WAVE_FORE } from '../interior/power';
import { ObjectiveArrow } from '../../ui/ObjectiveArrow';
import { Minimap } from '../../ui/Minimap';
import type { MapView } from '../../ui/Minimap';
import { UIManager } from '../../ui/UIManager';
import { HoldToSkip } from '../../ui/HoldToSkip';
import { orionSays } from '../../ui/orion';
import { Tutorial } from '../../ui/Tutorial';
import { coachSeen } from '../../ui/CoachMark';
import { rate, totalMistakes } from './performance';
import type { EndingId, PuzzleId } from './performance';
import { PanelManager } from '../../ui/PanelManager';
import { gameState } from '../../core/GameState';
import { SaveSystem } from '../../core/SaveSystem';
import { bus } from '../../core/EventBus';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { ENDINGS, THEME_STATS, WAKE } from '../../content/tuning';
import { ShipSounds } from '../../audio/shipSounds';
import { Music } from '../../audio/Music';
import { motion, ease, SPRING, stepSpring, CameraPath } from '../../motion';

/** Standing eye height, as PlayerController holds it. */
const EYE = 1.7;
const DEG = Math.PI / 180;

/** 0 before `a`, 1 after `b`, smoothly between. */
function smoothstep(t: number, a: number, b: number): number {
  const k = THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
}

/** The shortest way round from one yaw to another. */
function turn(from: number, to: number): number {
  return THREE.MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI;
}

interface Pose {
  x: number;
  z: number;
  eye: number;
  yaw: number;
  pitch: number;
}

/**
 * Plays the beats aboard the Wren (beats.ts, DECISIONS D-44): waking on the deck, the lighting
 * board, the lights coming back, the two sealed doors and their hotwire boxes, the turret, and the
 * pilot's seat. One thing to do at a time, and only that thing can be interacted with: every
 * interaction in the ship is registered here and enabled by the beat.
 *
 * The room (ShipInteriorScene) owns what is built; this owns what happens. Its cinematics run on
 * the room's own tick, so they stop with the engine while a panel or the pause menu is up.
 */
export class WakeDirector {
  beat: Beat = 'wake';
  private readonly scene: ShipInteriorScene;
  private readonly onHelm: () => void;
  private readonly arrow: ObjectiveArrow;
  private readonly minimap = new Minimap();
  /** What the minimap draws, refilled each frame rather than made anew. */
  private readonly map: MapView = { x: 0, z: 0, yaw: 0, objective: null, doors: { A: 'dark', B: 'dark' }, boxes: { A: false, B: false }, free: false };
  private readonly mapObjective = { x: 0, z: 0 };
  private readonly fault: Fault;
  private readonly relink: RelinkPanel;
  private readonly bypass: Record<DoorId, BypassPanel>;
  private readonly clearance: ClearanceGame;
  private readonly unhook: (() => void)[] = [];
  private skip: HoldToSkip | null = null;
  private eyes: WakeEyes | null = null;
  /** True while a scripted move has the camera: nothing can be interacted with, the arrow is away. */
  private directing = false;
  private target: THREE.Vector3 | null = null;
  private doorTried: Record<DoorId, boolean> = { A: false, B: false };
  private said = new Set<string>();
  private nearConsole = false;
  private stopVent: (() => void) | null = null;
  private lampWasOn = false;
  private disposed = false;
  private tutorial: Tutorial | null = null;
  /** The pilot has taken the seat: the music is the finale's from here. */
  private atHelm = false;

  constructor(scene: ShipInteriorScene, opts: { onHelm: () => void }) {
    this.scene = scene;
    this.onHelm = opts.onHelm;
    this.arrow = new ObjectiveArrow(scene.scene);
    this.fault = buildFault(scene);
    const engineering = () => gameState.data.attributes.engineering;
    this.relink = new RelinkPanel({ engineering, onSolved: () => void this.lightsReturn() });
    this.bypass = {
      A: new BypassPanel({ door: 'A', engineering, onSolved: () => this.doorOpens('A') }),
      B: new BypassPanel({ door: 'B', engineering, onSolved: () => this.doorOpens('B') }),
    };
    this.clearance = new ClearanceGame({
      mount: scene.rooms.gunner.mount,
      perception: () => gameState.data.attributes.perception,
      onComplete: () => void this.hullClear(),
    });
    this.register();
    this.unhook.push(scene.addFrameHook((_elapsed, dt) => this.update(dt)));
  }

  /** Everything the game builds for later, made now so the room's warm-up compiles it. */
  prepare(): Promise<void> {
    return this.clearance.prepare();
  }

  // ------------------------------------------------------------------ interactions

  /** The seven things in the ship that E can ever act on, each enabled by its beat alone. */
  private register(): void {
    const { scene } = this;
    const idle = () => !this.directing && !this.tutorial?.active;
    this.unhook.push(
      scene.interaction.register({
        object: scene.consoleTarget!,
        label: t('prompt.console'),
        range: 3.0,
        enabled: () => idle() && this.beat === 'console',
        onInteract: () => this.relink.open(),
      }),
    );
    for (const id of ['A', 'B'] as const) {
      const sealed: Beat = id === 'A' ? 'doorA' : 'doorB';
      const bypass: Beat = id === 'A' ? 'bypassA' : 'bypassB';
      this.unhook.push(
        scene.interaction.register({
          object: scene.aft.doors[id].target,
          label: () => t(this.doorTried[id] ? 'prompt.door.sealed' : 'prompt.door'),
          range: 2.6,
          enabled: () => idle() && (this.beat === sealed || this.beat === bypass),
          onInteract: () => this.tryDoor(id),
        }),
        scene.interaction.register({
          object: scene.aft.boxes[id].target,
          label: t('prompt.box'),
          range: 2.4,
          enabled: () => idle() && this.beat === bypass,
          onInteract: () => {
            // The branching line, the first time the box is opened: how the puzzle before this one went.
            this.sayOnce(id === 'A' ? this.lineFor('bypassA', 'relink') : this.lineFor('bypassB', 'clearance'));
            this.bypass[id].open();
          },
        }),
      );
    }
    this.unhook.push(
      scene.interaction.register({
        object: scene.rooms.gunner.seat.target,
        label: t('prompt.seat.gunner'),
        range: 2.4,
        enabled: () => idle() && this.beat === 'gunner',
        onInteract: () => void this.takeGunnerSeat(),
      }),
      scene.interaction.register({
        object: scene.rooms.pilot.seat.target,
        label: t('prompt.seat.pilot'),
        range: 2.4,
        enabled: () => idle() && this.beat === 'pilot',
        onInteract: () => void this.takePilotSeat(),
      }),
    );
  }

  // ------------------------------------------------------------------ starting

  /**
   * Starts at `beat` with the ship as a save at that beat would find it. 'wake' plays the waking
   * cinematic; every other beat stands the player where that checkpoint resumes, with control.
   */
  begin(beat: Beat): void {
    // The two cinematic beats and the two that only exist mid-play resume at the checkpoint they belong to.
    const at: Beat = beat === 'lights' ? 'doorA' : beat === 'clearance' ? 'gunner' : beat;
    this.applyShip(at);
    this.setBeat(at);
    if (at === 'wake') {
      void this.wake();
      return;
    }
    this.standAt(this.resumePose(at));
    this.handControl();
    if (at === 'console') this.teach();
  }

  /**
   * ORION's line before `puzzle`, chosen by how `before` went (performance.ts, `rate`): clean, with
   * mistakes, or with a hint.
   */
  private lineFor(puzzle: Exclude<PuzzleId, 'relink'>, before: PuzzleId): StringKey {
    return `orion.${puzzle}.${rate(gameState.data.performance[before])}`;
  }

  /** The gated tutorial (ui/Tutorial.ts), once in a playthrough, before the first puzzle. */
  private teach(): void {
    if (coachSeen('tutorial_done')) return;
    this.tutorial = new Tutorial({
      player: this.scene.player,
      camera: this.scene.camera,
      target: () => this.target,
      onDone: () => gameState.setFlag('tutorial_done'),
    });
  }

  /** A cinematic has the screen: the idle timer does not run. */
  get cinematic(): boolean {
    return this.directing;
  }

  /** A tutorial prompt is waiting for the player to do what it says: the idle timer does not run. */
  get teaching(): boolean {
    return this.tutorial?.active ?? false;
  }

  /** The ship's lights, lamps and doors as they stand at `beat`. */
  private applyShip(beat: Beat): void {
    const { scene } = this;
    const lit = reached(beat, 'doorA');
    scene.power.apply(lit ? 'full' : 'emergency');
    this.fault.setActive(!lit);
    if (lit) this.stopVent ??= ShipSounds.startVent();
    for (const id of ['A', 'B'] as const) {
      const open = reached(beat, id === 'A' ? 'gunner' : 'pilot');
      scene.aft.doors[id].lamp.set(!lit ? null : open ? LAMP_GREEN : LAMP_RED);
      scene.aft.boxes[id].lamp.set(!lit ? null : open ? LAMP_GREEN : LAMP_RED, 1.4);
      if (open) scene.aft.doors[id].door.open(true);
    }
    scene.rooms.gunner.setWarning(reached(beat, 'gunner') && !reached(beat, 'doorB'));
    scene.rooms.pilot.setHelm(0);
    this.clearance.setIdle(!reached(beat, 'doorB'));
  }

  private resumePose(beat: Beat): Pose {
    const standing = { eye: EYE, pitch: 0 };
    switch (beat) {
      case 'console':
        return { x: WAKE_SPOT.x, z: WAKE_SPOT.z, yaw: 0, ...standing };
      case 'gunner':
        return { x: DOORS.A.x, z: AFT_WALL.face - 1.4, yaw: Math.PI, ...standing };
      case 'doorB':
      case 'bypassB':
        return { x: SEATS.gunner.x, z: SEATS.gunner.standZ, yaw: 0, ...standing };
      case 'pilot':
        return { x: DOORS.B.x, z: AFT_WALL.face - 1.4, yaw: Math.PI, ...standing };
      default:
        return { x: CONSOLE.x, z: CONSOLE.approachZ, yaw: Math.PI, ...standing };
    }
  }

  private standAt(p: Pose): void {
    const { player, camera } = this.scene;
    player.teleport(new THREE.Vector3(p.x, 0, p.z), p.yaw);
    player.pitch = p.pitch;
    player.rig.rotation.set(0, p.yaw, 0);
    camera.position.set(0, p.eye, 0);
    camera.rotation.set(p.pitch, 0, 0);
  }

  /** Control to the player: the crosshair, the look prompt, the HUD, the arrow. */
  private handControl(): void {
    this.directing = false;
    this.scene.onTick = null;
    this.scene.player.enabled = true;
    UIManager.showLetterbox(false);
    UIManager.setCrosshairVisible(true);
    UIManager.setLookPromptEnabled(true);
  }

  /** The camera to a scripted move: no control, no prompts, no HUD. */
  private takeControl(): void {
    this.directing = true;
    this.scene.player.enabled = false;
    this.scene.interaction.release();
    if (PanelManager.isOpen) PanelManager.close();
    UIManager.setLookPromptEnabled(false);
    UIManager.setCrosshairVisible(false);
    UIManager.setPrompt(null);
    UIManager.showLetterbox(true);
  }

  // ------------------------------------------------------------------ beats

  /** Enters a beat: its objective and the arrow's target. */
  private setBeat(beat: Beat): void {
    this.beat = beat;
    const { scene } = this;
    const objective: Partial<Record<Beat, StringKey>> = {
      console: this.nearConsole ? 'objective.console.restore' : 'objective.console.reach',
      doorA: 'objective.door.open',
      bypassA: 'objective.door.bypass',
      gunner: 'objective.gunner.seat',
      clearance: 'objective.clearance',
      doorB: 'objective.door.other',
      bypassB: 'objective.door.bypass',
      pilot: 'objective.pilot.seat',
    };
    const key = objective[beat];
    if (key) gameState.setObjective(t(key));
    const targets: Partial<Record<Beat, THREE.Vector3>> = {
      console: new THREE.Vector3(MONITOR_ANCHOR.x, MONITOR_ANCHOR.y + 0.45, MONITOR_ANCHOR.z + 0.2),
      doorA: scene.aft.doors.A.anchor,
      bypassA: scene.aft.boxes.A.anchor,
      gunner: scene.rooms.gunner.seat.anchor,
      doorB: scene.aft.doors.B.anchor,
      bypassB: scene.aft.boxes.B.anchor,
      pilot: scene.rooms.pilot.seat.anchor,
    };
    this.target = targets[beat] ?? null;
    this.arrow.setTarget(this.target);
    bus.emit('wake:beat', beat);
  }

  /** A checkpoint reached: its flag, what the puzzle before it taught, and a save. */
  private checkpoint(flag: string, award?: { stat: 'engineering' | 'perception'; toast: StringKey }): void {
    gameState.setFlag(flag);
    if (award && THEME_STATS) {
      gameState.addAttributeXp(award.stat, 1);
      UIManager.toast(t(award.toast), 'learn');
    }
    SaveSystem.save();
  }

  // S2 · waking on the floor --------------------------------------------------------------

  /**
   * The wake's key poses, in world space: where the eye is, where it looks, and which way is up on
   * screen, each reached at its beat's time (WAKE in content/tuning.ts). Lying on the back, head at
   * `head`, feet toward +X: the ceiling, the head rolled to the console, back through the ceiling and
   * over to the doors, then lifted to look down along the body; up onto a knee looking at the floor,
   * stood, and turned to the console. The last pose is exactly the standing one control starts from.
   */
  private wakeKeys(): { at: number; eye: THREE.Vector3; look: THREE.Vector3; up: THREE.Vector3 }[] {
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const W = WAKE;
    const stand = V(WAKE_SPOT.x, EYE, WAKE_SPOT.z);
    const head = V(WAKE_SPOT.x - 0.5, W.FLOOR_EYE, WAKE_SPOT.z);
    const headUp = V(-1, 0, 0);
    const worldUp = V(0, 1, 0);
    // Turned to one side lying down, the view rolls partway toward the top of the head.
    const sideUp = worldUp.clone().lerp(headUp, W.HEAD_ROLL).normalize();
    const monitor = V(MONITOR_ANCHOR.x, MONITOR_ANCHOR.y, MONITOR_ANCHOR.z);
    const doors = V(0, 1.5, AFT_WALL.face);
    const { yaw, pitch } = this.consoleView();
    const facing = V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const up = head.clone().add(V(0.3, 3, 0));
    const lying = head.clone().add(V(0, 0.01, 0));
    return [
      { at: 0, eye: head.clone(), look: head.clone().add(V(0.25, 3, 0.05)), up: headUp },
      { at: W.CEILING, eye: head.clone().add(V(0, 0.005, 0)), look: head.clone().add(V(0.35, 3, -0.12)), up: headUp },
      { at: W.CONSOLE, eye: lying.clone().add(V(0, 0, -0.04)), look: monitor, up: sideUp },
      // Back through the ceiling on the way to the other side, never through the floor.
      { at: (W.CONSOLE + W.DOORS) / 2, eye: lying, look: up, up: headUp },
      { at: W.DOORS, eye: lying.clone().add(V(0, 0, 0.04)), look: doors, up: sideUp },
      { at: W.BODY, eye: V(head.x + 0.05, W.LIFTED_EYE, head.z), look: V(head.x + 1.7, 0.02, head.z), up: worldUp },
      { at: W.KNEEL, eye: V(stand.x - 0.15, W.KNEEL_EYE, stand.z), look: V(stand.x + 0.9, 0, stand.z), up: worldUp },
      { at: W.STAND, eye: stand.clone(), look: V(stand.x + 4, EYE - 0.35, stand.z), up: worldUp },
      { at: W.CONTROL, eye: stand.clone(), look: stand.clone().addScaledVector(facing, 4), up: worldUp },
    ];
  }

  /** Standing at the wake spot, facing the console's blinking lamp: where the wake hands over. */
  private consoleView(): { yaw: number; pitch: number } {
    return {
      yaw: Math.atan2(WAKE_SPOT.x - MONITOR_ANCHOR.x, WAKE_SPOT.z - MONITOR_ANCHOR.z),
      pitch: Math.atan2(MONITOR_ANCHOR.y - EYE, Math.hypot(MONITOR_ANCHOR.x - WAKE_SPOT.x, MONITOR_ANCHOR.z - WAKE_SPOT.z)),
    };
  }

  /**
   * S2, waking on the deck, about ten seconds (WAKE): the eyes open from black through two slow
   * blinks on a soft, blurred ceiling with a heavy breath; the head rolls to the blinking console,
   * then the other way to the doors in the emergency light (ORION speaks over these), then down at
   * your own body; a push up onto a knee with a lean and a tremor of effort and an effort breath;
   * up the rest of the way with an unsteady sway that settles; and a turn to face the console, where
   * control is given. The eye and the look follow one camera path through the key poses (motion's
   * CameraPath) as one continuous shot: the view slows toward each pose and is already leaving it,
   * and comes to rest only at the last (the playtests read the old stop at every pose as a series of
   * stills). The effort's lean and the standing sway are springs.
   * Hold Space to skip. Reduced motion: the same key poses at the same times, each reached by a short
   * cross-fade, with no roll, lean, tremor or sway.
   */
  private async wake(): Promise<void> {
    const { scene } = this;
    const { camera } = scene;
    this.takeControl();
    const keys = this.wakeKeys();
    const path = new CameraPath(keys.map((k) => ({ position: k.eye, target: k.look })), { pace: 'keys' });
    const view = new THREE.PerspectiveCamera();
    const rig = new THREE.Vector3(WAKE_SPOT.x, 0, WAKE_SPOT.z);
    const upNow = new THREE.Vector3();
    this.standAt({ x: rig.x, z: rig.z, eye: WAKE.FLOOR_EYE, yaw: 0, pitch: 0 });
    this.eyes = new WakeEyes();
    const W = WAKE;
    const n = keys.length - 1;

    // How fast the path is passing each key, in keys a second: the harmonic mean of the pace before
    // and after it (a monotone cubic's slopes), and zero at the two ends. The move starts from rest,
    // never stops between, and settles on the last pose.
    const pace = keys.map((key, i) => {
      if (i === 0 || i === n) return 0;
      const before = key.at - keys[i - 1].at;
      const after = keys[i + 1].at - key.at;
      return 2 / (before + after);
    });
    /** The path's progress and the screen's up at `t` seconds. */
    const at = (t: number): number => {
      let i = 0;
      while (i < n - 1 && t >= keys[i + 1].at) i++;
      const span = keys[i + 1].at - keys[i].at;
      const k = THREE.MathUtils.clamp((t - keys[i].at) / span, 0, 1);
      // A cubic Hermite from this key to the next, leaving and arriving at their paces.
      const e = (k * k * k - 2 * k * k + k) * pace[i] * span + (3 * k * k - 2 * k * k * k) + (k * k * k - k * k) * pace[i + 1] * span;
      upNow.copy(keys[i].up).lerp(keys[i + 1].up, e).normalize();
      return (i + e) / n;
    };
    /** Puts the eye at path progress `u`, and returns the view for the offsets to work on. */
    const place = (u: number): void => {
      view.up.copy(upNow);
      path.apply(view, u);
      camera.position.copy(view.position).sub(rig);
      camera.quaternion.copy(view.quaternion);
    };

    let finish!: () => void;
    const done = new Promise<void>((resolve) => (finish = resolve));
    this.skip = new HoldToSkip({ onSkip: () => finish() });
    this.skip.show();

    // Sounds and ORION, each once, when the wake's clock reaches them (a skip plays none of the rest).
    const cues: [number, () => void][] = [
      [0.2, () => ShipSounds.heavyBreath()],
      [W.CEILING, () => orionSays('orion.wake')],
      [W.BODY + 0.15, () => ShipSounds.effortBreath()],
    ];
    let cue = 0;
    const cueTo = (t: number) => {
      while (cue < cues.length && t >= cues[cue][0]) cues[cue++][1]();
    };

    if (motion.reduced) {
      // The key poses at their times, each reached behind a short cross-fade. Seen level: a pose is
      // only where the eye is and which way it looks (no roll), as a standing player's view is.
      const still = (k: (typeof keys)[number]): void => {
        const d = k.look.clone().sub(k.eye);
        const yaw = Math.atan2(-d.x, -d.z);
        const pitch = THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -Math.PI / 2 + 0.05, Math.PI / 2 - 0.05);
        this.standAt({ x: k.eye.x, z: k.eye.z, eye: k.eye.y, yaw, pitch });
      };
      const poses = [W.CEILING, W.CONSOLE, W.DOORS, W.BODY, W.KNEEL, W.STAND, W.CONTROL];
      const poseIndex = [1, 2, 4, 5, 6, 7, 8];
      let shown = 0;
      let fading = false;
      let elapsed = 0;
      still(keys[1]);
      scene.onTick = (dt) => {
        elapsed += dt;
        cueTo(elapsed);
        if (shown === 0) this.eyes?.open(elapsed);
        if (!fading && shown < poses.length - 1 && elapsed >= poses[shown]) {
          fading = true;
          const next = poseIndex[++shown];
          void this.eyes?.dissolve(W.POSE_FADE, () => still(keys[next])).then(() => (fading = false));
        }
        if (elapsed >= W.CONTROL) finish();
      };
      await done;
    } else {
      const lean = { x: 0, v: 0 };
      const sway = { x: 0, v: 0 };
      let leaned = false;
      let swayed = false;
      let elapsed = 0;
      scene.onTick = (dt) => {
        elapsed += dt;
        const t = Math.min(elapsed, W.CONTROL);
        cueTo(t);
        this.eyes?.open(t);
        place(at(t));
        // Breathing, lying down: the chest lifts the view a little, slowly.
        const lyingK = 1 - smoothstep(t, W.DOORS, W.BODY);
        camera.position.y += Math.sin((t / 3.2) * Math.PI * 2) * 0.008 * lyingK;
        // The push up: a short lean forward on a spring, and a tremor of strain while the arms take it.
        if (!leaned && t >= W.BODY + 0.25) {
          leaned = true;
          lean.v = W.EFFORT_LEAN * 9;
        }
        stepSpring(lean, 0, SPRING.heavy, dt);
        camera.translateZ(-lean.x);
        camera.rotateX(-lean.x * 0.9);
        const strain = Math.sin(Math.PI * THREE.MathUtils.clamp((t - W.BODY - 0.2) / (W.KNEEL - W.BODY - 0.3), 0, 1));
        const tremor = (Math.sin(t * 46) * 0.6 + Math.sin(t * 70 + 1) * 0.4) * W.STRAIN_DEG * DEG * strain;
        camera.rotateZ(tremor);
        camera.rotateX(tremor * 0.5);
        // Standing the rest of the way: unsteady, a sway that the spring settles before the turn ends.
        if (!swayed && t >= W.KNEEL + 0.6) {
          swayed = true;
          sway.v = W.SWAY_KICK_DEG * DEG;
        }
        stepSpring(sway, 0, W.SWAY_SPRING, dt);
        const hold = 1 - smoothstep(t, W.STAND + 0.3, W.CONTROL);
        camera.rotateZ(sway.x * hold);
        camera.translateX(sway.x * 0.35 * hold);
        if (elapsed >= W.CONTROL) finish();
      };
      await done;
    }
    if (this.disposed) return;
    this.skip?.dispose();
    this.skip = null;
    this.eyes?.dispose();
    this.eyes = null;
    // Skipped or played, the beat ends in the same place: standing, facing the console.
    const { yaw, pitch } = this.consoleView();
    this.standAt({ x: rig.x, z: rig.z, eye: EYE, yaw, pitch });
    this.checkpoint('awake');
    this.setBeat('console');
    this.handControl();
    this.teach();
  }

  // S5 · the lights come back --------------------------------------------------------------

  private async lightsReturn(): Promise<void> {
    const { scene } = this;
    const { player, camera } = scene;
    this.checkpoint('lights_restored', { stat: 'engineering', toast: 'stat.engineering.relink' });
    this.setBeat('lights');
    this.takeControl();
    this.fault.setActive(false);

    // Three stutters, each brighter than the last, in the lights' own intensity: nothing is drawn
    // over the screen. Each asks the flash guard first, and a refused one is simply skipped.
    if (!motion.reduced) {
      const each = WAKE.FLICKER_SECONDS / WAKE.FLICKERS;
      for (let i = 0; i < WAKE.FLICKERS; i++) {
        const level = 0.3 + (0.55 * (i + 1)) / WAKE.FLICKERS;
        if (motion.requestFlash()) {
          ShipSounds.crackle((i + 1) / WAKE.FLICKERS);
          await this.play(each * 0.45, (k) => scene.power.setMix('emergency', 'full', level * (k < 0.5 ? 1 : 1 - (k - 0.5) * 2 * 0.85)));
        }
        scene.power.apply('emergency');
        await this.play(each * 0.55, () => {});
      }
    }
    if (this.disposed) return;

    // The wave: light travels from the console's end of the cabin to the doors.
    const seconds = motion.reduced ? 0.01 : WAKE.WAVE_SECONDS;
    ShipSounds.powerUp(WAKE.WAVE_SECONDS);
    this.stopVent ??= ShipSounds.startVent();
    const from: Pose = { x: player.rig.position.x, z: player.rig.position.z, eye: camera.position.y, yaw: player.yaw, pitch: player.pitch };
    const yawBy = turn(from.yaw, Math.PI);
    const turnStarts = Math.max(0, seconds - WAKE.TURN_SECONDS * 0.35);
    let lampsLit = false;
    const total = turnStarts + (motion.reduced ? 0 : WAKE.TURN_SECONDS);
    const turnView = (k: number) => {
      player.yaw = from.yaw + yawBy * k;
      player.pitch = from.pitch * (1 - k);
      player.rig.rotation.set(0, player.yaw, 0);
      camera.rotation.set(player.pitch, 0, 0);
    };
    await this.play(total, (_k, elapsed) => {
      const w = Math.min(1, elapsed / seconds);
      scene.power.setWave(THREE.MathUtils.lerp(WAVE_FORE, WAVE_AFT + 1.5, w), 'emergency', 'full', 'aft');
      if (w >= 0.92 && !lampsLit) {
        lampsLit = true;
        for (const id of ['A', 'B'] as const) {
          scene.aft.doors[id].lamp.set(LAMP_RED);
          scene.aft.boxes[id].lamp.set(LAMP_RED, 1.4);
        }
      }
      // The turn to the doors starts as the wave reaches the far wall.
      if (!motion.reduced && elapsed >= turnStarts) turnView(ease.standard(Math.min(1, (elapsed - turnStarts) / WAKE.TURN_SECONDS)));
    });
    if (this.disposed) return;
    scene.power.apply('full');
    for (const id of ['A', 'B'] as const) {
      scene.aft.doors[id].lamp.set(LAMP_RED);
      scene.aft.boxes[id].lamp.set(LAMP_RED, 1.4);
    }
    // Reduced motion: no sweep of the view, a quick dissolve to the turned one.
    if (motion.reduced) await new WakeEyes().dissolve(0.2, () => turnView(1), true);
    else turnView(1);
    this.setBeat('doorA');
    this.handControl();
  }

  // S6, S11 · a sealed door ----------------------------------------------------------------

  private tryDoor(id: DoorId): void {
    const { door, lamp } = this.scene.aft.doors[id];
    const again = this.doorTried[id];
    door.shudder();
    ShipSounds.doorClunk(again);
    // The lamp blinks red twice: off and on again, on the game clock.
    let elapsed = 0;
    const blink = this.scene.addFrameHook((_e, dt) => {
      elapsed += dt;
      const phase = Math.floor(elapsed / 0.12);
      lamp.set(phase % 2 === 0 ? null : LAMP_RED);
      if (phase >= (again ? 2 : 4)) {
        lamp.set(LAMP_RED);
        blink();
      }
    });
    if (again) return;
    this.doorTried[id] = true;
    orionSays('orion.door.locked');
    this.setBeat(id === 'A' ? 'bypassA' : 'bypassB');
  }

  // S8, S13 · a door opens -----------------------------------------------------------------

  private doorOpens(id: DoorId): void {
    const { scene } = this;
    const room: RoomId = DOORS[id].room;
    scene.aft.doors[id].lamp.set(LAMP_GREEN);
    scene.aft.boxes[id].lamp.set(LAMP_GREEN, 1.4);
    ShipSounds.doorHiss(WAKE.DOOR_OPEN_SECONDS);
    scene.aft.doors[id].door.open();
    if (id === 'A') {
      this.checkpoint('door_a_open', { stat: 'perception', toast: 'stat.perception.bypass' });
      scene.rooms.gunner.setWarning(true);
      this.setBeat('gunner');
    } else {
      this.checkpoint('door_b_open');
      this.setBeat('pilot');
    }
    bus.emit('wake:door', { id, room });
  }

  // S9, S10 · the gunner's seat and the debris laser ---------------------------------------

  private async takeGunnerSeat(): Promise<void> {
    const { scene } = this;
    const seat = SEATS.gunner;
    this.takeControl();
    await this.glide({ x: seat.x, z: seat.z, eye: seat.eyeY, yaw: Math.PI, pitch: 0 }, 1.8, { x: seat.x, z: seat.z - 0.6 }, true);
    if (this.disposed) return;
    ShipSounds.seat();
    UIManager.showLetterbox(false);
    // From the seat only the turret bay and the sky are in view: the cabin is not drawn.
    scene.setCabinShown(false);
    this.setBeat('clearance');
    this.clearance.setIdle(false);
    this.clearance.start(this.lineFor('clearance', 'bypassA'));
  }

  private async hullClear(): Promise<void> {
    const { scene } = this;
    const seat = SEATS.gunner;
    scene.setCabinShown(true);
    scene.rooms.gunner.setWarning(false);
    this.checkpoint('hull_clear', { stat: 'engineering', toast: 'stat.engineering.clearance' });
    UIManager.showLetterbox(true);
    // Up out of the seat, and round to face the way back to the cabin.
    await this.glide({ x: seat.x, z: seat.standZ, eye: EYE, yaw: 0, pitch: 0 }, 1.6, null, false);
    if (this.disposed) return;
    this.setBeat('doorB');
    this.handControl();
  }

  // S14 · the pilot's seat -----------------------------------------------------------------

  private async takePilotSeat(): Promise<void> {
    const seat = SEATS.pilot;
    this.atHelm = true;
    this.takeControl();
    this.arrow.setTarget(null);
    await this.glide({ x: seat.x, z: seat.z, eye: seat.eyeY, yaw: Math.PI, pitch: -0.05 }, 1.8, { x: seat.x, z: seat.z - 0.6 }, true);
    if (this.disposed) return;
    ShipSounds.seat();
    this.onHelm();
  }

  /**
   * S15, the part aboard: the helm's screens come alive one after another, then the view rises and
   * pushes forward out through the canopy, until the glass and the stars beyond it are all there is.
   * GameFlow cuts to the outside from there (WakeOutroScene).
   */
  async helmWakes(ending: EndingId): Promise<void> {
    const { player, camera } = this.scene;
    const pilot = this.scene.rooms.pilot;
    const rougher = totalMistakes(gameState.data.performance) >= ENDINGS.ROUGH_MISTAKES;
    orionSays(ending === 'rough' && rougher ? 'orion.outro.rougher' : `orion.outro.${ending === 'stranded' ? 'rough' : ending}`);
    await this.play(WAKE.OUTRO_HOLD, (k) => pilot.setHelm(k));
    pilot.setHelm(1);
    // Reduced motion: no push; the cut to the outside is the whole move.
    if (motion.reduced || this.disposed) return;
    const from = { z: player.rig.position.z, eye: camera.position.y, pitch: player.pitch };
    await this.play(WAKE.OUTRO_PUSH, (k) => {
      const e = ease.accelerate(k);
      player.rig.position.z = THREE.MathUtils.lerp(from.z, pilot.canopy.z - 0.2, e);
      camera.position.y = THREE.MathUtils.lerp(from.eye, pilot.canopy.y, e);
      player.pitch = from.pitch * (1 - e);
      camera.rotation.set(player.pitch, 0, 0);
    });
  }

  /** The ending shortcuts (debug/endings.ts): straight to the pilot's seat, as if the game had been played to it. */
  toHelm(): void {
    const seat = SEATS.pilot;
    this.tutorial?.dispose();
    if (this.beat === 'clearance') {
      this.clearance.abort();
      this.scene.setCabinShown(true);
    }
    this.applyShip('pilot');
    this.setBeat('pilot');
    this.atHelm = true;
    this.takeControl();
    this.arrow.setTarget(null);
    this.standAt({ x: seat.x, z: seat.z, eye: seat.eyeY, yaw: Math.PI, pitch: -0.05 });
    this.onHelm();
  }

  /**
   * The secret ending, aboard: nobody has touched the controls for the idle time, and an asteroid
   * finds the ship. One heavy knock that shakes the view (not under reduced motion), the lights
   * drop to the emergency strips, and ORION says what has happened: the engine is out and the ship
   * is adrift. Nothing breaks apart and nobody is hurt (the brief's content limits). GameFlow cuts
   * to the outside from here.
   */
  async strike(): Promise<void> {
    const { scene } = this;
    const { camera } = scene;
    this.tutorial?.dispose();
    if (this.beat === 'clearance') {
      this.clearance.abort();
      scene.setCabinShown(true);
    }
    this.atHelm = true;
    this.takeControl();
    this.arrow.setTarget(null);
    ShipSounds.shieldThud();
    ShipSounds.doorClunk(false);
    const rest = { x: camera.position.x, y: camera.position.y, roll: camera.rotation.z };
    const shake = motion.reduced ? 0 : 1;
    await this.play(ENDINGS.STRIKE_SHAKE, (k, elapsed) => {
      const fade = (1 - k) * (1 - k) * shake;
      camera.position.x = rest.x + Math.sin(elapsed * 38) * 0.035 * fade;
      camera.position.y = rest.y + Math.sin(elapsed * 51 + 1) * 0.03 * fade;
      camera.rotation.z = rest.roll + Math.sin(elapsed * 29) * 0.02 * fade;
      // The lights sag as the engine goes: down to the emergency strips, without a flash.
      scene.power.setMix('full', 'emergency', ease.standard(k));
    });
    if (this.disposed) return;
    camera.position.x = rest.x;
    camera.position.y = rest.y;
    camera.rotation.z = rest.roll;
    scene.power.apply('emergency');
    this.fault.setActive(true);
    this.stopVent?.();
    this.stopVent = null;
    orionSays('orion.strike');
    await this.play(ENDINGS.STRIKE_HOLD, () => {});
  }

  // ------------------------------------------------------------------ camera moves

  /** Runs `step` every frame for `seconds` of game time, with progress 0..1 and the seconds so far. */
  private play(seconds: number, step: (k: number, elapsed: number) => void): Promise<void> {
    return new Promise<void>((resolve) => {
      let elapsed = 0;
      this.scene.onTick = (dt) => {
        elapsed += dt;
        const k = seconds <= 0 ? 1 : Math.min(1, elapsed / seconds);
        step(k, elapsed);
        if (k >= 1) {
          this.scene.onTick = null;
          resolve();
        }
      };
    });
  }

  /**
   * Eases the player from where they stand to `to`, through `via` when given (a point behind a chair,
   * so the move steps in and settles rather than passing through the furniture). `sitting` weights the
   * drop of the eye into the second half, which reads as sitting down; rising does the reverse.
   * Reduced motion cuts there behind a short dissolve.
   */
  private async glide(to: Pose, seconds: number, via: { x: number; z: number } | null, sitting: boolean): Promise<void> {
    const { player, camera } = this.scene;
    if (motion.reduced) {
      await new WakeEyes().dissolve(0.2, () => this.standAt(to), true);
      return;
    }
    const from: Pose = { x: player.rig.position.x, z: player.rig.position.z, eye: camera.position.y, yaw: player.yaw, pitch: player.pitch };
    const mid = via ?? { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
    const yawBy = turn(from.yaw, to.yaw);
    await this.play(seconds, (k) => {
      const e = ease.standard(k);
      const u = 1 - e;
      player.rig.position.x = u * u * from.x + 2 * u * e * mid.x + e * e * to.x;
      player.rig.position.z = u * u * from.z + 2 * u * e * mid.z + e * e * to.z;
      const eyeK = sitting ? ease.standard(THREE.MathUtils.clamp((k - 0.45) / 0.55, 0, 1)) : ease.standard(Math.min(1, k / 0.65));
      camera.position.y = THREE.MathUtils.lerp(from.eye, to.eye, eyeK);
      player.yaw = from.yaw + yawBy * e;
      player.pitch = THREE.MathUtils.lerp(from.pitch, to.pitch, e);
      player.rig.rotation.set(0, player.yaw, 0);
      camera.rotation.set(player.pitch, 0, 0);
    });
  }

  // ------------------------------------------------------------------ every frame

  private update(dt: number): void {
    const { scene } = this;
    const { player, camera } = scene;
    const p = player.rig.position;

    // The fault lamp's blink, and a soft tick as it comes on.
    const lampOn = this.fault.update(motion.gameTime);
    if (lampOn && !this.lampWasOn && this.beat === 'console') ShipSounds.lampTick();
    this.lampWasOn = lampOn;

    if (this.beat === 'console' && !this.directing) {
      const near = Math.hypot(p.x - CONSOLE.x, p.z - CONSOLE.z) < WAKE.CONSOLE_NEAR;
      if (near && !this.nearConsole) {
        this.nearConsole = true;
        gameState.setObjective(t('objective.console.restore'));
      }
    }

    // ORION, once, on first stepping into each side room.
    const space = spaceAt(p.x, p.z);
    if (space === 'gunner' && this.beat === 'gunner') this.sayOnce('orion.gunner.enter');
    if (space === 'pilot' && this.beat === 'pilot') this.sayOnce('orion.pilot.enter');

    if (this.beat === 'clearance') this.clearance.update(dt);
    // The music follows where the player is: the finale from the pilot's seat, the asteroid game's
    // own track, the puzzles' while a puzzle is open, and the ship's the rest of the time.
    const puzzle = PanelManager.activeId === 'relink' || PanelManager.activeId === 'bypass';
    Music.play(this.atHelm ? 'finale' : this.beat === 'clearance' ? 'asteroids' : puzzle ? 'puzzle' : 'ship');
    if (!this.directing) this.tutorial?.update(dt);

    this.arrow.setShown(!this.directing && this.beat !== 'clearance' && !PanelManager.isOpen && this.target !== null && this.inSight(this.target));
    this.arrow.update(dt, camera);

    const map = this.map;
    const objective = this.objective();
    map.x = p.x;
    map.z = p.z;
    map.yaw = player.yaw;
    map.free = this.free;
    if (objective) {
      this.mapObjective.x = objective.x;
      this.mapObjective.z = objective.z;
    }
    map.objective = objective ? this.mapObjective : null;
    for (const id of ['A', 'B'] as const) {
      map.doors[id] = this.doorState(id);
      map.boxes[id] = this.doorTried[id] || this.beat === (id === 'A' ? 'bypassA' : 'bypassB');
    }
    this.minimap.update(map);
  }

  private sayOnce(key: StringKey): void {
    if (this.said.has(key)) return;
    this.said.add(key);
    orionSays(key);
  }

  /**
   * Whether the arrow may be drawn at `point`: in the same space as the player, or on the far side
   * of the aft wall with the line from the eye to it passing through an open doorway. The arrow is
   * drawn over everything, so without this it would show through the wall into a closed room.
   */
  private inSight(point: THREE.Vector3): boolean {
    const { scene } = this;
    const eye = scene.camera.getWorldPosition(_eye);
    const here = eye.z > AFT_WALL.back ? 'aft' : eye.z < AFT_WALL.face ? 'cabin' : 'door';
    const there = point.z > AFT_WALL.back ? 'aft' : 'cabin';
    if (here === 'door') return true;
    if (here === there) return here === 'cabin' || spaceAt(eye.x, eye.z) === spaceAt(point.x, point.z);
    // Where the line crosses the middle of the wall's thickness.
    const zMid = (AFT_WALL.face + AFT_WALL.back) / 2;
    const k = (zMid - eye.z) / (point.z - eye.z);
    const x = eye.x + (point.x - eye.x) * k;
    const y = eye.y + (point.y - eye.y) * k;
    for (const id of ['A', 'B'] as const) {
      if (scene.aft.doors[id].door.openness > 0.5 && Math.abs(x - DOORS[id].x) < DOOR.half && y < DOOR.height) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ what the minimap reads

  /** Where the objective is, or null when there is none to point at. */
  objective(): THREE.Vector3 | null {
    return this.directing || this.beat === 'clearance' ? null : this.target;
  }

  /** Whether the player has the game to themselves: no cinematic, no puzzle in the turret. */
  get free(): boolean {
    return !this.directing && this.beat !== 'clearance';
  }

  /** A door as the map draws it: not yet powered, sealed, or open. */
  doorState(id: DoorId): 'dark' | 'sealed' | 'open' {
    if (!reached(this.beat, 'doorA')) return 'dark';
    return reached(this.beat, id === 'A' ? 'gunner' : 'pilot') ? 'open' : 'sealed';
  }

  /**
   * The three puzzle panels drawn once, unseen (PanelManager.warm), while the ship's loading cover is
   * up: their first open on screen then costs what a second one does. Panels already solved are skipped.
   * Before the wake itself, the blur its eyes open through as well (warmWakeBlur).
   */
  async warmPanels(beat: Beat): Promise<void> {
    const relink = this.relink.warmPanel();
    const boxes = [this.bypass.A.warmPanel(), this.bypass.B.warmPanel()].filter((p): p is HTMLElement => p !== null);
    await PanelManager.warm(relink ? [relink.root, ...boxes] : boxes, 4, () => relink?.paint());
    if (beat === 'wake') await warmWakeBlur();
  }

  dispose(): void {
    this.disposed = true;
    for (const off of this.unhook) off();
    this.scene.onTick = null;
    this.skip?.dispose();
    this.eyes?.dispose();
    this.tutorial?.dispose();
    this.stopVent?.();
    this.relink.dispose();
    this.bypass.A.dispose();
    this.bypass.B.dispose();
    this.clearance.dispose();
    this.arrow.dispose();
    this.minimap.dispose();
    this.fault.dispose();
  }
}

const _eye = new THREE.Vector3();
