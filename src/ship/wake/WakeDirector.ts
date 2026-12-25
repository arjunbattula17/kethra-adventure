import * as THREE from 'three';
import type { ShipInteriorScene } from '../ShipInteriorScene';
import type { AftCheckId, Beat } from './beats';
import { AFT_CHECKS, aftChecked, aftFlag, levelOf, reached } from './beats';
import { buildFault } from './fault';
import type { Fault } from './fault';
import { WakeEyes, warmWakeBlur } from './WakeEyes';
import { ShipStage } from './cine/shipStage';
import { HelmScene } from './cine/helm';
import { LightsOnScene } from './cine/lightsOn';
import { SeatMove } from './cine/seats';
import type { WindowLight } from './cine/seats';
import { StrikeScene } from './cine/strike';
import { Waking } from './cine/waking';
import { RelinkPanel } from '../relink/RelinkPanel';
import { BypassPanel } from '../bypass/BypassPanel';
import { Outlook } from '../approach/outlook';
import { AFT_WALL, LOCKED_IDS, PORTALS, RELINK_TERMINAL, SEATS, WAKE_SPOT, ZONE_IDS, boxPoint, portal, portalApproach, portalPoint, zoneAt } from '../interior/shipLayout';
import type { LockedId, ZoneId } from '../interior/shipLayout';
import { LAMP_GREEN, LAMP_RED } from '../interior/roomKit';
import { MONITOR_ANCHOR } from '../interior/console';
import { ObjectiveArrow } from '../../ui/ObjectiveArrow';
import { Minimap } from '../../ui/Minimap';
import { EdgeChevron } from '../../ui/EdgeChevron';
import { GuideTrail } from '../../ui/GuideTrail';
import type { MapView } from '../../ui/Minimap';
import { UIManager } from '../../ui/UIManager';
import { HoldToSkip } from '../../ui/HoldToSkip';
import { orionSays } from '../../ui/orion';
import { Tutorial } from '../../ui/Tutorial';
import { coachSeen } from '../../ui/CoachMark';
import { rate, totalMistakes } from './performance';
import type { EndingId, PuzzleId } from './performance';
import { PanelManager } from '../../ui/PanelManager';
import { PauseMenu } from '../../ui/PauseMenu';
import { SettingsPanel } from '../../ui/SettingsPanel';
import { ArcadeHost } from '../../arcade/ArcadeHost';
import { getActiveEngine } from '../../core/EngineRegistry';
import { gameState } from '../../core/GameState';
import { SaveSystem } from '../../core/SaveSystem';
import { bus } from '../../core/EventBus';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { ENDINGS, ORION, THEME_STATS, WAKE } from '../../content/tuning';
import { ShipSounds } from '../../audio/shipSounds';
import { Music } from '../../audio/Music';
import { motion, ease, SPRING, stepSpring, CameraPath } from '../../motion';
import { RoomActions } from '../rooms/RoomActions';

/** Standing eye height, as PlayerController holds it. */
const EYE = 1.7;
const DEG = Math.PI / 180;

/** 0 before `a`, 1 after `b`, smoothly between. */
function smoothstep(t: number, a: number, b: number): number {
  const k = THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
}

interface Pose {
  x: number;
  z: number;
  eye: number;
  yaw: number;
  pitch: number;
}

/** Set once the player has seen the two crew in their capsules. */
const CREW_FLAG = 'medbay_seen';

/** Which of the two Bypass boards a locked door's box opens: the Flight Bay's two share the first, the bridge's is the burned one. */
type BoardId = 'A' | 'B';
const boardOf = (id: LockedId): BoardId => (id === 'bridge' ? 'B' : 'A');
/** Where the player stands to try a locked door, on the side its box is, and to work that box: the distances ORION leads them to. */
function doorStand(id: LockedId): { x: number; z: number } {
  const p = portal(id);
  return portalApproach(p, p.box!.side === 'high' ? 1 : -1, ORION.DOOR_STAND);
}
function boxStand(id: LockedId): { x: number; z: number } {
  const box = boxPoint(portal(id));
  return { x: box.x + box.nx * ORION.BOX_STAND, z: box.z + box.nz * ORION.BOX_STAND };
}
/** The zones a save at each checkpoint has certainly walked through, for a map that has no record of its own. */
const SEEN_BY: [Beat, ZoneId[]][] = [
  ['wake', ['watch']],
  ['doorA', ['watchPass', 'commons', 'electrical']],
  ['flightSeat', ['portPassage', 'turret']],
  ['pilot', ['foreSpine', 'foreCorridor', 'bridge']],
];

/**
 * Plays the beats aboard the Wren (beats.ts, DECISIONS D-44 and D-50): waking on the deck of the
 * Watch Room, the walk through the dark ship to the power board in Electrical, every light coming
 * back at once, the Flight Bay's two locked doors and its seat, and the Bridge door and the pilot's
 * seat. The flight to Kethra, from that first seat, is a scene of its own (ship/approach): this hands
 * over to it (onFlight), waits with the ship, and takes the game back when it is done (landed). One
 * thing to do at a time: every interaction in the ship is registered here and enabled by the beat.
 *
 * The room (ShipInteriorScene) owns what is built; this owns what happens. Its cinematics run on
 * the room's own tick, so they stop with the engine while a panel or the pause menu is up.
 */
export class WakeDirector {
  beat: Beat = 'wake';
  private readonly scene: ShipInteriorScene;
  private readonly onHelm: () => void;
  private readonly onFlight: (line: StringKey) => void;
  private readonly arrow: ObjectiveArrow;
  private readonly chevron = new EdgeChevron();
  /** The arrows on the deck that lead to the objective (DECISIONS D-61). Public for the tools. */
  readonly trail: GuideTrail;
  private readonly minimap = new Minimap();
  /** What the cutscenes aboard are staged with (cine/), made with the rest and shared by all of them. */
  private readonly stage: ShipStage;
  private readonly seen = new Set<ZoneId>();
  private readonly opened = new Set<LockedId>();
  /** The aft check's four places, for the map: filled in once the ship is there to ask (the constructor). */
  private readonly mapChecks: { id: AftCheckId; zone: ZoneId; x: number; z: number; done: boolean }[] = [];
  /**
   * What the minimap draws, refilled each frame rather than made anew. ORION's walking frame
   * (ship/orion) reads what has been seen from it, and puts itself and the way it tells on it.
   */
  readonly map: MapView = { x: 0, z: 0, yaw: 0, objective: null, seen: this.seen, powered: false, open: this.opened, free: false, checks: this.mapChecks, orion: null, way: null };
  private readonly mapObjective = { x: 0, z: 0 };
  private readonly fault: Fault;
  /** When the fault lamp's blinking is counted from: the first moment of the wake, whose light keeps time with it (cine/waking.ts). */
  private lampFrom = 0;
  private readonly relink: RelinkPanel;
  private readonly bypass: Record<BoardId, BypassPanel>;
  /** What is beyond the glass: the rocks until Kethra is reached, and Kethra after. */
  private readonly outlook = new Outlook();
  /** What E does in the rooms nobody has to visit. Public for the tools. */
  readonly rooms: RoomActions;
  private readonly unhook: (() => void)[] = [];
  private skip: HoldToSkip | null = null;
  private eyes: WakeEyes | null = null;
  /** True while a scripted move has the camera: nothing can be interacted with, the arrow is away. */
  private directing = false;
  private target: THREE.Vector3 | null = null;
  /** Where the player stands for it, and the guide trail ends. */
  private goal: { x: number; z: number } | null = null;
  private doorTried: Record<LockedId, boolean> = { turretFore: false, turretPort: false, bridge: false };
  /** The Flight Bay door the player went for: the nearer one to Electrical until they try the other. */
  private turretDoor: LockedId = 'turretPort';
  private said = new Set<string>();
  private nearConsole = false;
  private stopVent: (() => void) | null = null;
  private lampWasOn = false;
  private disposed = false;
  private tutorial: Tutorial | null = null;
  /** The pilot has taken the seat: the music is the finale's from here. */
  private atHelm = false;
  /** OFF-WATCH, the crew's arcade in the Commons (src/arcade, DECISIONS D-55): optional, never on the way. */
  readonly arcade: ArcadeHost;

  /** @param nav what the trail finds its way with, if it was made ahead (GuideTrail.nav) */
  constructor(scene: ShipInteriorScene, opts: { onHelm: () => void; onFlight: (line: StringKey) => void }, nav?: ReturnType<typeof GuideTrail.nav>) {
    this.scene = scene;
    this.onHelm = opts.onHelm;
    this.onFlight = opts.onFlight;
    this.arrow = new ObjectiveArrow(scene.scene);
    this.trail = new GuideTrail(scene, nav);
    this.fault = buildFault(scene);
    this.stage = new ShipStage(scene);
    const engineering = () => gameState.data.attributes.engineering;
    this.relink = new RelinkPanel({ engineering, onSolved: () => void this.lightsReturn() });
    this.bypass = {
      A: new BypassPanel({ door: 'A', engineering, onSolved: () => this.doorOpens('A') }),
      B: new BypassPanel({ door: 'B', engineering, onSolved: () => this.doorOpens('B') }),
    };
    for (const id of AFT_CHECKS) this.mapChecks.push({ id, zone: id, x: scene.ship.aft[id].x, z: scene.ship.aft[id].z, done: false });
    this.rooms = new RoomActions(scene, () => !this.directing && !this.tutorial?.active && reached(this.beat, 'doorA'));
    // While the arcade has the player, the director holds as it does for a cinematic: no prompts, no
    // arrow, no idle hints.
    this.arcade = new ArcadeHost(scene, { hold: (on) => (this.directing = on) });
    this.register();
    this.unhook.push(scene.addFrameHook((_elapsed, dt) => this.update(dt)));
  }

  /** What is outside the glass, made now so the room's warm-up compiles it. */
  prepare(): Promise<void> {
    const { ship, sky } = this.scene;
    const { x, z, eyeY } = SEATS.turret;
    this.scene.hung = this.outlook.hung;
    return this.outlook.prepare({ bay: ship.zones.turret.group, from: new THREE.Vector3(x, eyeY, z), sky: sky.group, noMerge: ship.kit.noMerge, low: getActiveEngine()?.getQualityTier() === 'low' });
  }

  // ------------------------------------------------------------------ interactions

  /**
   * Everything in the ship that E can ever act on. In the blackout that is the power board alone:
   * no door answers until the ship has power. After it, each locked door and its box by its beat,
   * and whatever the rooms nobody has to visit hold (ship/rooms/RoomActions.ts).
   */
  private register(): void {
    const { scene } = this;
    const { ship } = scene;
    const idle = () => !this.directing && !this.tutorial?.active;
    const lit = () => reached(this.beat, 'doorA');
    this.unhook.push(
      scene.interaction.register({
        object: ship.terminal.target,
        label: t('prompt.console'),
        range: 3.2,
        enabled: () => idle() && this.beat === 'console',
        onInteract: () => this.relink.open(),
      }),
    );
    for (const id of LOCKED_IDS) {
      const board = boardOf(id);
      const bypass: Beat = board === 'A' ? 'bypassA' : 'bypassB';
      this.unhook.push(
        scene.interaction.register({
          object: ship.doors[id].target,
          label: () => t(this.doorTried[id] ? 'prompt.door.sealed' : 'prompt.door'),
          range: 2.6,
          enabled: () => idle() && lit() && !this.opened.has(id),
          onInteract: () => this.tryDoor(id),
        }),
        scene.interaction.register({
          object: ship.boxes[id].target,
          label: t('prompt.box'),
          range: 2.4,
          enabled: () => idle() && this.beat === bypass,
          onInteract: () => {
            // The branching line, the first time the box is opened: how the puzzle before this one went.
            this.sayOnce(board === 'A' ? this.lineFor('bypassA', 'relink') : this.lineFor('bypassB', 'approach'));
            this.bypass[board].open();
            bus.emit('wake:box', board);
          },
        }),
      );
    }
    // OFF-WATCH: optional, dark until the ship has power, and never during a cinematic or a tutorial prompt.
    this.unhook.push(
      scene.interaction.register({
        object: ship.arcade.target,
        label: t('prompt.arcade'),
        range: 1.8,
        enabled: () => idle() && lit() && this.arcade.ready,
        onInteract: () => this.arcade.enter(),
      }),
    );
    // The aft check: optional, and like the doors nothing answers before the ship has power.
    for (const id of AFT_CHECKS) {
      for (const object of ship.aft[id].targets) {
        this.unhook.push(
          scene.interaction.register({
            object,
            label: t(`prompt.aft.${id}`),
            range: 3,
            enabled: () => idle() && lit() && !gameState.hasFlag(aftFlag(id)),
            onInteract: () => this.checkAft(id),
          }),
        );
      }
    }
    this.unhook.push(
      scene.interaction.register({
        object: ship.turret.seat.target,
        label: t('prompt.seat.flight'),
        range: 2.4,
        enabled: () => idle() && this.beat === 'flightSeat',
        onInteract: () => void this.takeFlightSeat(),
      }),
      scene.interaction.register({
        object: ship.bridge.seat.target,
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
    const at: Beat = beat === 'lights' ? 'doorA' : beat === 'approach' ? 'flightSeat' : beat;
    // The map: what the save has seen, and failing that what a player at this beat must have.
    for (const id of ZONE_IDS) if (gameState.hasFlag(`seen_${id}`)) this.seen.add(id);
    for (const [from, zones] of SEEN_BY) if (reached(at, from)) for (const id of zones) this.seen.add(id);
    for (const c of this.mapChecks) c.done = gameState.hasFlag(aftFlag(c.id));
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

  /**
   * The gated tutorial (ui/Tutorial.ts), once in a playthrough, before the first puzzle. `then`
   * runs when its last prompt is done, or at once if it has been seen: Level 1's card, which
   * stands where the prompts do and was overlapped by the second one for a quick player.
   */
  private teach(then?: () => void): void {
    if (coachSeen('tutorial_done')) return then?.();
    this.tutorial = new Tutorial({
      player: this.scene.player,
      onDone: () => {
        gameState.setFlag('tutorial_done');
        then?.();
      },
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
    const { ship } = scene;
    const lit = reached(beat, 'doorA');
    scene.power.apply(lit ? 'full' : 'emergency');
    this.fault.setActive(!lit);
    ship.terminal.setFault(!lit);
    ship.column.set(lit ? 'lit' : 'fault', 1);
    ship.core.setPower(lit ? 1 : 0);
    for (const engine of Object.values(ship.engines)) engine.clock.setPower(lit, true);
    if (lit) this.stopVent ??= ShipSounds.startVent();
    for (const id of LOCKED_IDS) {
      const open = reached(beat, id === 'bridge' ? 'pilot' : 'flightSeat');
      ship.doors[id].setLamp(!lit ? null : open ? LAMP_GREEN : LAMP_RED);
      ship.boxes[id].lamp.set(!lit ? null : open ? LAMP_GREEN : LAMP_RED, 1.4);
      if (open) {
        ship.doors[id].door.open(true);
        this.opened.add(id);
      }
    }
    ship.autos.setPower(lit);
    ship.turret.setWarning(reached(beat, 'flightSeat') && !reached(beat, 'doorB'));
    ship.bridge.setHelm(0);
    ship.bridge.setCrew(gameState.hasFlag(CREW_FLAG));
    this.outlook.setReached(reached(beat, 'doorB'));
  }

  private resumePose(beat: Beat): Pose {
    const standing = { eye: EYE, pitch: 0 };
    switch (beat) {
      case 'console':
        return { x: WAKE_SPOT.x, z: WAKE_SPOT.z, yaw: 0, ...standing };
      case 'flightSeat': {
        // Just inside the Flight Bay's port door, facing the seat.
        const at = portalApproach(portal('turretPort'), -1, 1.6);
        return { ...at, yaw: Math.atan2(at.x - SEATS.turret.x, at.z - SEATS.turret.z), ...standing };
      }
      case 'doorB':
      case 'bypassB':
        return { ...SEATS.turret.stand, yaw: -Math.PI / 2, ...standing };
      case 'pilot':
        // In the fore corridor at the Bridge door, facing it.
        return { ...portalApproach(portal('bridge'), 1, 1.6), yaw: 0, ...standing };
      default:
        // At the power board in Electrical, turned to the doorway.
        return { x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z, yaw: -Math.PI / 2, ...standing };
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
    // Whoever has switched to another window during the scene comes back to a menu, as at any other time (boot.ts, blur).
    if (!document.hasFocus()) PauseMenu.request();
  }

  /** The camera to a scripted move: no control, no prompts, no HUD. */
  private takeControl(): void {
    this.directing = true;
    this.rooms.release();
    this.scene.player.stop();
    this.scene.player.enabled = false;
    this.scene.interaction.release();
    if (PanelManager.isOpen) PanelManager.close();
    UIManager.setLookPromptEnabled(false);
    UIManager.setCrosshairVisible(false);
    UIManager.setPrompt(null);
    UIManager.showLetterbox(true);
  }

  // ------------------------------------------------------------------ beats

  /** Enters a beat: its objective, the arrow's target and where the trail to it ends. */
  private setBeat(beat: Beat): void {
    this.beat = beat;
    const { scene } = this;
    const objective: Partial<Record<Beat, StringKey>> = {
      console: this.nearConsole ? 'objective.console.restore' : 'objective.console.reach',
      doorA: 'objective.door.open',
      bypassA: 'objective.door.bypass',
      flightSeat: 'objective.flight.seat',
      approach: 'objective.approach',
      doorB: 'objective.door.other',
      bypassB: 'objective.door.bypass',
      pilot: 'objective.pilot.seat',
    };
    const key = objective[beat];
    if (key) gameState.setObjective(t(key), this.aftNote(beat));
    const { ship } = scene;
    const targets: Partial<Record<Beat, [thing: THREE.Vector3, stand: { x: number; z: number }]>> = {
      console: [ship.terminal.anchor, { x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z }],
      doorA: [this.outside(this.turretDoor), doorStand(this.turretDoor)],
      bypassA: [ship.boxes[this.turretDoor].anchor, boxStand(this.turretDoor)],
      flightSeat: [ship.turret.seat.anchor, SEATS.turret.stand],
      doorB: [this.outside('bridge'), doorStand('bridge')],
      bypassB: [ship.boxes.bridge.anchor, boxStand('bridge')],
      pilot: [ship.bridge.seat.anchor, SEATS.helm.stand],
    };
    const [thing, stand] = targets[beat] ?? [null, null];
    this.pointAt(thing, stand);
    bus.emit('wake:beat', beat);
  }

  /** What the player is to use next, for every mark that points to it, and where they stand to use it. */
  private pointAt(target: THREE.Vector3 | null, stand: { x: number; z: number } | null): void {
    this.target = target;
    this.goal = stand;
    this.arrow.setTarget(target);
  }

  /** A locked door's anchor on the side its hotwire box is: the side the player comes to it from. */
  private outside(id: LockedId): THREE.Vector3 {
    return this.scene.ship.doors[id].anchors[portal(id).box!.side];
  }

  /**
   * The quieter line under the objective: how much of the aft check is done, from the power's
   * return until all four are. Nothing before that (the dark ship asks one thing), nothing after, and
   * nothing while the ship is being flown.
   */
  private aftNote(beat: Beat = this.beat): string {
    const done = aftChecked((flag) => gameState.hasFlag(flag));
    if (!reached(beat, 'doorA') || beat === 'approach' || done === AFT_CHECKS.length) return '';
    return t('objective.aft.note', { n: String(done), of: String(AFT_CHECKS.length) });
  }

  /**
   * One of the four looked over: ORION's line for it, the count under the objective, and a save.
   * The last one is the reward: Smooth Ride then allows a mistake (GameFlow.pullOut).
   */
  private checkAft(id: AftCheckId): void {
    gameState.setFlag(aftFlag(id));
    for (const c of this.mapChecks) if (c.id === id) c.done = true;
    ShipSounds.relay();
    orionSays(`orion.aft.${id}`);
    gameState.setObjective(gameState.data.objective, this.aftNote());
    if (aftChecked((flag) => gameState.hasFlag(flag)) === AFT_CHECKS.length) UIManager.toast(t('aft.complete'), 'learn');
    SaveSystem.save();
  }

  /** A level's title card, or the card that closes it (ui/LevelCard.ts listens). */
  private card(kind: 'start' | 'complete', level: 1 | 2 | 3): void {
    bus.emit('level:card', { kind, level });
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
    const doors = V(portal('watchDoor').centre, 1.5, AFT_WALL.face);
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
      { at: W.BODY, eye: V(head.x + 0.05, W.LIFTED_EYE, head.z), look: V(head.x + 6, -0.24, head.z), up: worldUp },
      { at: W.KNEEL, eye: V(stand.x - 0.15, W.KNEEL_EYE, stand.z), look: V(stand.x + 5.75, -0.54, stand.z), up: worldUp },
      { at: W.STAND, eye: stand.clone(), look: V(stand.x + 4, EYE - 0.35, stand.z), up: worldUp },
      { at: W.FACE, eye: stand.clone(), look: stand.clone().addScaledVector(facing, 4), up: worldUp },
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
   * S2, waking on the deck, eight and a half seconds (WAKE; what the eyes see is cine/waking.ts): they open
   * from black through two slow blinks on a doubled, blurred ceiling with a heavy breath; the head rolls to the blinking console,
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
    this.lampFrom = motion.gameTime;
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
    let seen = false;
    const done = new Promise<void>((resolve) => (finish = resolve));
    this.skip = new HoldToSkip({ onSkip: () => finish() });
    this.skip.show();

    // Sounds and ORION, each once, when the wake's clock reaches them (a skip plays none of the rest).
    const cues: [number, () => void][] = [
      [0.2, () => ShipSounds.heavyBreath()],
      [W.CEILING, () => orionSays('orion.wake')],
      [W.DOORS + 0.5, () => orionSays('orion.wake.bus')],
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
          const { eyes } = this;
          // Skipped in the middle of a cross-fade, the player is on their feet already: this view is not theirs any more.
          void eyes?.dissolve(W.POSE_FADE, () => void (this.eyes === eyes && still(keys[next]))).then(() => (fading = false));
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
      // The eyes themselves are drawn in the picture (cine/waking.ts): lids, focus, and the cold light.
      const waking = new Waking(scene, this.stage);
      this.eyes.clear();
      scene.onTick = (dt) => {
        elapsed += dt;
        const t = Math.min(elapsed, W.CONTROL);
        cueTo(t);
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
        const hold = 1 - smoothstep(t, W.STAND + 0.3, W.CONTROL - 0.1);
        camera.rotateZ(sway.x * hold);
        camera.translateX(sway.x * 0.35 * hold);
        waking.frame(t, dt);
        seen = elapsed >= W.CONTROL;
        if (seen) finish();
      };
      await done;
    }
    if (this.disposed) return;
    this.skip?.dispose();
    this.skip = null;
    this.eyes?.dispose();
    this.eyes = null;
    // Seen through: the cold light lets go of the room slowly, with control already given. Skipped: at once.
    if (seen) this.stage.release(1.6);
    else this.stage.skip();
    // Skipped or played, the beat ends in the same place: standing, facing the console.
    const { yaw, pitch } = this.consoleView();
    this.standAt({ x: rig.x, z: rig.z, eye: EYE, yaw, pitch });
    this.checkpoint('awake');
    this.setBeat('console');
    this.handControl();
    this.teach(() => this.card('start', 1));
  }

  // Level 1 ends · every light comes back at once --------------------------------------------

  /**
   * "All lights on" (DECISIONS D-50, D-62; cine/lightsOn.ts). The board closes on a beat of silence
   * and goes green; the breakers throw themselves along the wall, away from it, and the view follows
   * them; every light in the ship strikes at once; and through the doorway the status column in the
   * Commons lights section by section. Level 1 is complete.
   */
  private async lightsReturn(): Promise<void> {
    const { scene } = this;
    const { ship } = scene;
    const { player, camera } = scene;
    this.checkpoint('lights_restored', { stat: 'engineering', toast: 'stat.engineering.relink' });
    this.setBeat('lights');
    this.takeControl();
    this.fault.setActive(false);
    /** Everything that is on when the ship has power: once, as the lights reach full. */
    const full = () => {
      scene.power.apply('full');
      ship.core.setPower(1);
      for (const engine of Object.values(ship.engines)) engine.clock.setPower(true);
      this.stopVent ??= ShipSounds.startVent();
      for (const id of LOCKED_IDS) {
        ship.doors[id].setLamp(LAMP_RED);
        ship.boxes[id].lamp.set(LAMP_RED, 1.4);
      }
      ship.autos.setPower(true);
    };
    const done = () => this.card('complete', 1);
    if (motion.reduced) {
      // No travelling view and no surge: the lights come up, and the view is at the doorway behind a short fade.
      ship.terminal.setFault(false);
      ShipSounds.powerUp(WAKE.LIGHTS_SNAP + 0.6);
      await this.play(WAKE.LIGHTS_SNAP, (k) => scene.power.setMix('emergency', 'full', ease.standard(k)));
      if (this.disposed) return;
      full();
      done();
      ship.column.set('lit', 1);
      await new WakeEyes().dissolve(0.2, () => {
        player.yaw = -Math.PI / 2;
        player.pitch = 0;
        player.rig.rotation.set(0, player.yaw, 0);
        camera.rotation.set(0, 0, 0);
      }, true);
    } else {
      const cut = new LightsOnScene(scene, this.stage, { board: () => ship.terminal.setFault(false), full, column: (k) => ship.column.set(k > 0 ? 'lit' : 'fault', k), done });
      await this.film(LightsOnScene.seconds, cut);
      if (this.disposed) return;
      cut.finish();
    }
    if (this.disposed) return;
    ship.column.set('lit', 1);
    this.setBeat('doorA');
    this.handControl();
    this.card('start', 2);
  }

  // A locked door, tried ----------------------------------------------------------------------

  /** The door's lamp blinks red, off and on again, on the game clock; not past the moment the door opens. */
  private blink(id: LockedId, times: number): void {
    const { setLamp } = this.scene.ship.doors[id];
    let elapsed = 0;
    const off = this.scene.addFrameHook((_e, dt) => {
      if (this.opened.has(id)) return off();
      elapsed += dt;
      const phase = Math.floor(elapsed / 0.12);
      setLamp(phase % 2 === 0 ? null : LAMP_RED);
      if (phase >= times) {
        setLamp(LAMP_RED);
        off();
      }
    });
  }

  private tryDoor(id: LockedId): void {
    const { door } = this.scene.ship.doors[id];
    const board = boardOf(id);
    // The Bridge, before Kethra is reached: it only says so.
    const early = board === 'B' && !reached(this.beat, 'doorB');
    const again = this.doorTried[id] || early;
    door.shudder();
    ShipSounds.doorClunk(again && !early);
    this.blink(id, again ? 2 : 4);
    if (early) {
      this.sayOnce('orion.bridge.early');
      return;
    }
    if (this.doorTried[id]) return;
    this.doorTried[id] = true;
    orionSays('orion.door.locked');
    if (board === 'A') this.turretDoor = id;
    const next: Beat = board === 'A' ? 'bypassA' : 'bypassB';
    if (this.beat === next) {
      // The Flight Bay's other door, tried second: the arrow moves to the box beside this one.
      this.pointAt(this.scene.ship.boxes[id].anchor, boxStand(id));
    } else this.setBeat(next);
  }

  // A lock bypassed: its door opens ------------------------------------------------------------

  private doorOpens(board: BoardId): void {
    const { scene } = this;
    const { ship } = scene;
    ShipSounds.doorHiss(WAKE.DOOR_OPEN_SECONDS);
    for (const id of LOCKED_IDS) {
      if (boardOf(id) !== board) continue;
      ship.doors[id].setLamp(LAMP_GREEN);
      ship.boxes[id].lamp.set(LAMP_GREEN, 1.4);
      ship.doors[id].door.open();
      this.opened.add(id);
    }
    if (board === 'A') {
      this.checkpoint('door_a_open', { stat: 'perception', toast: 'stat.perception.bypass' });
      ship.turret.setWarning(true);
      this.setBeat('flightSeat');
      // Said once the panel's own line has had its time.
      let wait = WAKE.BOTH_OPEN_AFTER;
      const off = scene.addFrameHook((_e, dt) => {
        if ((wait -= dt) > 0) return;
        off();
        if (this.beat === 'flightSeat') orionSays('orion.turret.both');
      });
    } else {
      this.checkpoint('door_b_open');
      this.setBeat('pilot');
    }
    bus.emit('wake:door', { id: board, room: board === 'A' ? 'turret' : 'bridge' });
  }

  // S9, S10 · the flight seat, and the flight to Kethra from it -------------------------------

  private async takeFlightSeat(): Promise<void> {
    const sky = (k: number) => this.outlook.setBand(k);
    const seat = SEATS.turret;
    this.takeControl();
    // In from behind the chair, which stands inboard of the seat.
    await this.glide({ x: seat.x, z: seat.z, eye: seat.eyeY, yaw: seat.yaw, pitch: 0 }, 1.6, { x: seat.x + 0.6, z: seat.z }, true, { at: new THREE.Vector3(seat.x + 1.1, 1.5, seat.z + 1.4), color: 0xff4a30, strength: 11, zone: 'turret', sky });
    if (this.disposed) return;
    ShipSounds.seat();
    this.setBeat('approach');
    this.onFlight(this.lineFor('approach', 'bypassA'));
  }

  /**
   * Kethra reached, with the flight still on screen (GameFlow.takeOff): the checkpoint, saved now so that a
   * tab closed over the arrival doesn't cost the flight, and Kethra outside the glass, so that the frame the
   * ship comes back in has drawn it.
   */
  kethraReached(): void {
    this.scene.ship.turret.setWarning(false);
    this.outlook.setReached(true);
    this.checkpoint('hull_clear', { stat: 'engineering', toast: 'stat.engineering.approach' });
  }

  /** The flight is over (GameFlow.land): the player is back aboard, in the flight seat, and the level is done. */
  async landed(): Promise<void> {
    const seat = SEATS.turret;
    const sky = (k: number) => this.outlook.setBand(k);
    // The room coming back on screen put its prompts up again: the seat is still a cinematic.
    this.takeControl();
    // Kethra first, by itself, and then the card, over the dark of the room as the view comes round.
    let carded = false;
    const card = () => {
      if (!carded) this.card('complete', 2);
      carded = true;
    };
    // Up out of the seat, and round to face the way back into the ship.
    await this.glide({ ...seat.stand, eye: EYE, yaw: -Math.PI / 2, pitch: 0 }, 2.3, null, false, { at: new THREE.Vector3(seat.x - 1.1, 2.2, seat.z), color: 0x7fe0b0, strength: 9, zone: 'turret', sky }, { at: 1.15, run: card });
    card();
    if (this.disposed) return;
    this.setBeat('doorB');
    this.handControl();
    this.card('start', 3);
  }

  // The pilot's seat --------------------------------------------------------------------------

  private async takePilotSeat(): Promise<void> {
    const seat = SEATS.helm;
    this.atHelm = true;
    this.takeControl();
    this.arrow.setTarget(null);
    // Up while the seat is taken, and gone before the helm's screens it would stand in front of.
    this.card('complete', 3);
    await this.glide({ x: seat.x, z: seat.z, eye: seat.eyeY, yaw: seat.yaw, pitch: -0.05 }, 1.6, { x: seat.x + 1.6, z: seat.z + 0.7 }, true);
    if (this.disposed) return;
    ShipSounds.seat();
    this.onHelm();
  }

  /**
   * S15, the part aboard (cine/helm.ts): the helm's screens come alive one after another, then the view
   * rises and pushes forward out through the canopy, until the stars are all there is. GameFlow cuts to
   * the outside from there, in the middle of the move (WakeOutroScene).
   */
  async helmWakes(ending: EndingId, sky?: Promise<Parameters<HelmScene['beyond']>[0]>): Promise<void> {
    const pilot = this.scene.ship.bridge;
    const rougher = totalMistakes(gameState.data.performance) >= ENDINGS.ROUGH_MISTAKES;
    orionSays(ending === 'rough' && rougher ? 'orion.outro.rougher' : `orion.outro.${ending === 'stranded' ? 'rough' : ending}`);
    if (motion.reduced) {
      // No push: the screens come alive, and the cut to the outside is the whole move.
      await this.play(WAKE.HELM_REDUCED, (k) => pilot.setHelm(k));
      pilot.setHelm(1);
      return;
    }
    const cut = new HelmScene(this.scene, this.stage);
    // The last shot's own sky, if it is ready by now, beyond the glass.
    sky?.then((s) => !this.disposed && cut.beyond(s)).catch(() => {});
    await this.film(HelmScene.seconds, cut, true);
  }

  /** The ending shortcuts (debug/endings.ts): straight to the pilot's seat, as if the game had been played to it. */
  toHelm(): void {
    const seat = SEATS.helm;
    this.tutorial?.dispose();
    this.applyShip('pilot');
    this.setBeat('pilot');
    this.atHelm = true;
    this.takeControl();
    this.arrow.setTarget(null);
    this.standAt({ x: seat.x, z: seat.z, eye: seat.eyeY, yaw: seat.yaw, pitch: -0.05 });
    this.onHelm();
  }

  /**
   * The secret ending, aboard: nobody has touched the controls for the idle time, and an asteroid
   * finds the ship (cine/strike.ts). One heavy knock that throws the view (not under reduced motion),
   * the lights drop to the emergency strips, and ORION says what has happened: the engine is out and
   * the ship is adrift. Nobody is hurt (the brief's content limits). GameFlow cuts to the outside
   * from here.
   */
  async strike(): Promise<void> {
    const { scene } = this;
    this.tutorial?.dispose();
    this.atHelm = true;
    this.takeControl();
    this.arrow.setTarget(null);
    const dark = () => {
      scene.power.apply('emergency');
      this.fault.setActive(true);
      scene.ship.core.setPower(0);
      scene.ship.autos.setPower(false);
      for (const engine of Object.values(scene.ship.engines)) engine.clock.setPower(false);
      scene.ship.column.set('fault');
      this.stopVent?.();
      this.stopVent = null;
    };
    const cut = new StrikeScene(scene, this.stage, { dark, say: () => orionSays('orion.strike') });
    await this.film(StrikeScene.seconds, cut, true);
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
   * Plays one of cine/'s scenes for `seconds` on its own clock. `hold` leaves it running at its end (the
   * list, the drifting dust) until the next scene has the screen: what follows is a cut or a fade.
   */
  private film(seconds: number, cut: { frame(t: number, dt: number): void }, hold = false): Promise<void> {
    return new Promise<void>((resolve) => {
      let t = 0;
      let done = false;
      this.scene.onTick = (dt) => {
        t += dt;
        cut.frame(hold ? t : Math.min(t, seconds), dt);
        if (done || t < seconds) return;
        done = true;
        if (!hold) this.scene.onTick = null;
        resolve();
      };
    });
  }

  /**
   * Eases the player from where they stand to `to`, through `via` when given (a point behind a chair,
   * so the move steps in and settles rather than passing through the furniture), sitting down or rising
   * (cine/seats.ts). Reduced motion cuts there behind a short dissolve.
   */
  private async glide(to: Pose, seconds: number, via: { x: number; z: number } | null, sitting: boolean, light: WindowLight | null = null, cue: { at: number; run: () => void } | null = null): Promise<void> {
    if (motion.reduced) {
      // Whatever an earlier scene left lit for this one to take up.
      this.stage.end();
      light?.sky?.(0);
      await new WakeEyes().dissolve(0.2, () => this.standAt(to), true);
      return;
    }
    const move = new SeatMove(this.scene, this.stage, to, via, sitting, seconds, light, cue);
    await this.film(move.seconds, move);
  }

  // ------------------------------------------------------------------ every frame

  private update(dt: number): void {
    const { scene } = this;
    const { player, camera } = scene;
    const p = player.rig.position;

    // The fault lamp's blink, and a soft tick as it comes on.
    const lampOn = this.fault.update(motion.gameTime - this.lampFrom);
    if (lampOn && !this.lampWasOn && this.beat === 'console') ShipSounds.lampTick();
    this.lampWasOn = lampOn;

    const here = scene.sight.here;
    if (this.beat === 'console' && !this.directing && here === 'electrical' && !this.nearConsole) {
      this.nearConsole = true;
      gameState.setObjective(t('objective.console.restore'));
    }
    // The map's fog of war: a zone is on it from the moment it is first seen into.
    for (const id of scene.sight.visible) {
      if (this.seen.has(id)) continue;
      this.seen.add(id);
      gameState.setFlag(`seen_${id}`);
    }

    // The first sight of the two asleep in the Med Bay: the Bridge's crew status says so from then on.
    if (!this.directing && !gameState.hasFlag(CREW_FLAG) && scene.ship.medBay.seenBy(camera, scene.sight.visible)) {
      gameState.setFlag(CREW_FLAG);
      scene.ship.bridge.setCrew(true);
      SaveSystem.save();
    }
    if (!this.directing) this.rooms.update(dt);

    // ORION, once, on the way aft with the power back: what there is to look over there.
    if (here === 'aftSpine' && reached(this.beat, 'doorA') && !this.directing && this.aftNote() !== '') this.sayOnce('orion.aft.ask');
    // ORION, once, on first stepping into the Flight Bay and onto the Bridge.
    if (here === 'turret' && this.beat === 'flightSeat') this.sayOnce('orion.flight.enter');
    // Not once the seat is taken: the ending shortcuts put the player straight into it, and "Take the
    // seat" then replaced the ending's own line and stayed up over the shot of the ship from outside.
    if (here === 'bridge' && this.beat === 'pilot' && !this.atHelm) this.sayOnce('orion.pilot.enter');

    if (scene.sky.group.visible) this.outlook.update(dt, camera);
    // The music follows where the player is: the finale from the pilot's seat, the puzzles' while a
    // puzzle is open, and the ship's the rest of the time. The flight to Kethra plays its own.
    const puzzle = PanelManager.activeId === 'relink' || PanelManager.activeId === 'bypass';
    if (this.beat !== 'approach') Music.play(this.atHelm ? 'finale' : puzzle ? 'puzzle' : 'ship');
    if (!this.directing) this.tutorial?.update(dt);

    const pointing = !this.directing && !PanelManager.isOpen && this.target !== null;
    const inSight = pointing && this.inSight(this.target!);
    // The trail on the deck leads there, unless Settings has it off or there is no way along the deck. The
    // arrow then waits until the player is near, where it and a ring on the deck take the trail's place. It is
    // for somebody who can walk it: the tools that photograph the ship take the player's legs away first.
    this.trail.update(dt, pointing && player.enabled && SettingsPanel.hud('guideTrail') ? this.target : null, this.goal, this.opened);
    const led = this.trail.leads;
    this.arrow.setShown(inSight && (!led || this.trail.route.near));
    this.arrow.update(dt, camera);
    // Out of sight, a chevron at the screen's edge points the way to walk: at the next doorway, or with a
    // trail to follow, back to it while the player is looking another way.
    const away = led ? !this.trail.inView : pointing && !inSight;
    this.chevron.update(camera, !away ? null : led ? this.trail.back : this.wayTo(this.target!));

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
    map.powered = reached(this.beat, 'doorA');
    this.minimap.update(map);
  }

  private sayOnce(key: StringKey): void {
    if (this.said.has(key)) return;
    this.said.add(key);
    orionSays(key);
  }

  /**
   * Whether the arrow may be drawn at `point`: in a zone that is in view from where the player
   * stands (their own, or one seen through an open doorway). The arrow is drawn over everything, so
   * without this it would show through the walls of half the ship.
   */
  private inSight(point: THREE.Vector3): boolean {
    const zone = zoneAt(point.x, point.z);
    return zone === null || this.scene.sight.visible.has(zone);
  }

  /**
   * The next doorway on the way to `point`: the first opening of the shortest walk there through
   * the doorways that are open, or the point itself when it is in the player's own zone or there is
   * no way to it yet.
   */
  private wayTo(point: THREE.Vector3): { x: number; z: number } {
    const from = this.scene.sight.here;
    const to = zoneAt(point.x, point.z);
    if (to === null || to === from) return point;
    const first = new Map<ZoneId, { x: number; z: number }>();
    const queue: ZoneId[] = [from];
    const visited = new Set<ZoneId>(queue);
    while (queue.length) {
      const zone = queue.shift()!;
      for (const p of PORTALS) {
        if ((p.kind === 'auto' && !reached(this.beat, 'doorA')) || (p.kind === 'locked' && !this.opened.has(p.id as LockedId))) continue;
        const next = p.low === zone ? p.high : p.high === zone ? p.low : null;
        if (!next || visited.has(next)) continue;
        visited.add(next);
        first.set(next, first.get(zone) ?? portalPoint(p));
        if (next === to) return first.get(next)!;
        queue.push(next);
      }
    }
    return point;
  }

  // ------------------------------------------------------------------ what the minimap reads

  /** Where the objective is, or null when there is none to point at. */
  objective(): THREE.Vector3 | null {
    return this.directing ? null : this.target;
  }

  /** Whether the player has the game to themselves: no cinematic, and not away on the flight to Kethra. */
  get free(): boolean {
    return !this.directing;
  }

  /** Which of the three levels the player is in. */
  get level(): 1 | 2 | 3 {
    return levelOf(this.beat);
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
    if (beat === 'wake' && motion.reduced) await warmWakeBlur();
    await this.stage.prepare();
  }

  dispose(): void {
    this.disposed = true;
    this.rooms.dispose();
    for (const off of this.unhook) off();
    this.scene.onTick = null;
    this.skip?.dispose();
    this.eyes?.dispose();
    this.stage.dispose();
    this.tutorial?.dispose();
    this.stopVent?.();
    this.relink.dispose();
    this.bypass.A.dispose();
    this.bypass.B.dispose();
    this.outlook.dispose();
    this.arcade.dispose();
    this.arrow.dispose();
    this.trail.dispose();
    this.chevron.dispose();
    this.minimap.dispose();
    this.fault.dispose();
  }
}
