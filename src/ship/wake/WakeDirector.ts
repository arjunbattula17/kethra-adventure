import * as THREE from 'three';
import type { ShipInteriorScene } from '../ShipInteriorScene';
import type { Beat } from './beats';
import { reached } from './beats';
import { buildFault } from './fault';
import type { Fault } from './fault';
import { WakeEyes } from './WakeEyes';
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
import { PanelManager } from '../../ui/PanelManager';
import { gameState } from '../../core/GameState';
import { SaveSystem } from '../../core/SaveSystem';
import { bus } from '../../core/EventBus';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { THEME_STATS, WAKE } from '../../content/tuning';
import { ShipSounds } from '../../audio/shipSounds';
import { motion, ease, SPRING, stepSpring } from '../../motion';

/** Standing eye height, as PlayerController holds it. */
const EYE = 1.7;
const DEG = Math.PI / 180;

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
    const idle = () => !this.directing;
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
          onInteract: () => this.bypass[id].open(),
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

  private async wake(): Promise<void> {
    const { scene } = this;
    const { player, camera } = scene;
    this.takeControl();
    const floor: Pose = { x: WAKE_SPOT.x, z: WAKE_SPOT.z, eye: WAKE.FLOOR_EYE, yaw: 1.05, pitch: 72 * DEG };
    const consolePitch = (eye: number) => Math.atan2(MONITOR_ANCHOR.y - eye, Math.abs(MONITOR_ANCHOR.z - WAKE_SPOT.z));
    const consoleYaw = Math.atan2(WAKE_SPOT.x - MONITOR_ANCHOR.x, WAKE_SPOT.z - MONITOR_ANCHOR.z);
    const roll = WAKE.FLOOR_ROLL_DEG * DEG;
    this.standAt(floor);
    camera.rotation.z = roll;
    this.eyes = new WakeEyes();
    orionSays('orion.wake');

    let finish!: () => void;
    const done = new Promise<void>((resolve) => (finish = resolve));
    this.skip = new HoldToSkip({ onSkip: () => finish() });
    this.skip.show();

    if (motion.reduced) {
      // No roll, no sway: the floor's view, then a short cross-fade to the standing one.
      camera.rotation.z = 0;
      this.eyes.open(1);
      let elapsed = 0;
      scene.onTick = (dt) => {
        elapsed += dt;
        if (elapsed >= WAKE.EYES_OPEN + 0.6) finish();
      };
      await done;
      await this.eyes.dissolve(0.3, () => this.standAt({ x: floor.x, z: floor.z, eye: EYE, yaw: consoleYaw, pitch: consolePitch(EYE) }));
    } else {
      const sway = { x: 0, v: 0 };
      let elapsed = 0;
      scene.onTick = (dt) => {
        elapsed += dt;
        this.eyes?.open(elapsed);
        // The head turns to the console: down from the ceiling and round, until the blinking lamp is centred.
        const turned = ease.standard(THREE.MathUtils.clamp((elapsed - WAKE.EYES_OPEN) / (WAKE.HEAD_TURNED - WAKE.EYES_OPEN), 0, 1));
        // Standing: the eye rises on a spring, so the last of the rise settles instead of stopping dead.
        const rising = elapsed >= WAKE.HEAD_TURNED;
        if (rising) stepSpring(sway, 1, SPRING.heavy, dt);
        const up = rising ? sway.x : 0;
        const eye = THREE.MathUtils.lerp(WAKE.FLOOR_EYE, EYE, up);
        player.yaw = THREE.MathUtils.lerp(floor.yaw, consoleYaw, turned);
        player.pitch = THREE.MathUtils.lerp(floor.pitch, consolePitch(eye), turned);
        player.rig.rotation.set(0, player.yaw, 0);
        camera.position.set(0, eye, 0);
        camera.rotation.set(player.pitch, 0, roll * (1 - Math.min(1, up)) * (1 - turned * 0.4));
        if (elapsed >= WAKE.STANDING) finish();
      };
      await done;
    }
    if (this.disposed) return;
    this.skip?.dispose();
    this.skip = null;
    this.eyes?.dispose();
    this.eyes = null;
    // Skipped or played, the beat ends in the same place: standing, facing the console.
    this.standAt({ x: floor.x, z: floor.z, eye: EYE, yaw: consoleYaw, pitch: consolePitch(EYE) });
    this.checkpoint('awake');
    this.setBeat('console');
    this.handControl();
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
    this.clearance.start();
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
  async helmWakes(): Promise<void> {
    const { player, camera } = this.scene;
    const pilot = this.scene.rooms.pilot;
    orionSays('orion.outro');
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
   */
  async warmPanels(): Promise<void> {
    const relink = this.relink.warmPanel();
    const boxes = [this.bypass.A.warmPanel(), this.bypass.B.warmPanel()].filter((p): p is HTMLElement => p !== null);
    await PanelManager.warm(relink ? [relink.root, ...boxes] : boxes, 4, () => relink?.paint());
  }

  dispose(): void {
    this.disposed = true;
    for (const off of this.unhook) off();
    this.scene.onTick = null;
    this.skip?.dispose();
    this.eyes?.dispose();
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
