import * as THREE from 'three';
import type { ShipInteriorScene } from '../ShipInteriorScene';
import type { Beat, Level } from './beats';
import { aboard, darkAt, levelOf, reached, running } from './beats';
import { buildFault } from './fault';
import type { Fault } from './fault';
import { WakeEyes, warmWakeBlur } from './WakeEyes';
import { ShipStage } from './cine/shipStage';
import { LightsOnScene } from './cine/lightsOn';
import { SeatMove } from './cine/seats';
import { CINE } from '../../cinema/grades';
import type { WindowLight } from './cine/seats';
import { Waking } from './cine/waking';
import { RelinkPanel } from '../relink/RelinkPanel';
import { BypassPanel } from '../bypass/BypassPanel';
import { ClearanceGame } from '../clearance/ClearanceGame';
import { Outlook } from '../outside/outlook';
import { AFT_WALL, LOCKED_IDS, RELINK_TERMINAL, SEATS, WAKE_SPOT, ZONE_IDS, boxPoint, portal, portalApproach } from '../interior/shipLayout';
import type { LockedId, ZoneId } from '../interior/shipLayout';
import { LAMP_GREEN, LAMP_RED } from '../interior/roomKit';
import { MONITOR_ANCHOR } from '../interior/console';
import { Orion } from '../orion/Orion';
import { Cast } from '../crew/cast';
import type { PersonId } from '../crew/looks';
import type { CrewStates } from '../zones/bridge';
import { SLEEPERS } from '../zones/rooms/medBay';
import { Minimap } from '../../ui/Minimap';
import type { MapView } from '../../ui/Minimap';
import { DestinationMarker } from '../../ui/DestinationMarker';
import { UIManager } from '../../ui/UIManager';
import { HoldToSkip } from '../../ui/HoldToSkip';
import { orionSays, pause, speak, speaking } from '../../ui/say';
import { Conversation } from '../../ui/Conversation';
import { Logs } from '../../ui/Logs';
import { Tutorial } from '../../ui/Tutorial';
import { coachSeen } from '../../ui/CoachMark';
import { rate } from './performance';
import type { PuzzleId } from './performance';
import { PanelManager } from '../../ui/PanelManager';
import { PauseMenu } from '../../ui/PauseMenu';
import { ArcadeHost } from '../../arcade/ArcadeHost';
import { getActiveEngine } from '../../core/EngineRegistry';
import { gameState } from '../../core/GameState';
import { SaveSystem } from '../../core/SaveSystem';
import { bus } from '../../core/EventBus';
import type { LogId } from '../../content/logs';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { MARKER, ROOM_LENS, THEME_STATS, WAKE } from '../../content/tuning';
import { ShipSounds } from '../../audio/shipSounds';
import { Music } from '../../audio/Music';
import { motion, ease, SPRING, stepSpring, CameraPath } from '../../motion';
import { RoomActions } from '../rooms/RoomActions';
import { Prologue } from '../story/prologue';
import { Pods } from '../story/pods';
import { Weight } from '../story/weight';
import { Price } from '../story/price';
import { Run } from '../story/run';
import { Home } from '../story/home';
import { Helpers } from '../story/helpers';

/** Standing eye height, as PlayerController holds it. */
export const EYE = 1.7;
const DEG = Math.PI / 180;

/** 0 before `a`, 1 after `b`, smoothly between. */
function smoothstep(t: number, a: number, b: number): number {
  const k = THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
}

export interface Pose {
  x: number;
  z: number;
  eye: number;
  yaw: number;
  pitch: number;
}

/**
 * A chapter of the story (ship/story): it has some of the beats, and plays them. The director tells it when
 * one of them is being resumed at, when one is reached, and once a frame.
 */
export interface Chapter {
  /** The beats that are its own. */
  readonly beats: readonly Beat[];
  /** The ship and the people in it as they stand at `beat`, for one that is being resumed at; and where the player stands. */
  stand(beat: Beat): Pose;
  /** `beat` has begun: its objective, and whatever happens at once. */
  enter(beat: Beat): void;
  update?(dt: number): void;
  dispose?(): void;
}

/** The scenes that are not in the ship's rooms (GameFlow.away): each is played whole, and comes back aboard. */
export type AwayShot = 'adrift' | 'graveyard' | 'crossing' | 'return' | 'dock' | 'jump' | 'relay';

/** Which of the two Bypass boards a locked door's box opens: the Turret Bay's two share the first, the bridge's is the burned one. */
type BoardId = 'A' | 'B';
const boardOf = (id: LockedId): BoardId => (id === 'bridge' ? 'B' : 'A');
/** Where the player stands to try a locked door, on the side its box is, and to work that box: where ORION leads them. */
function doorStand(id: LockedId): { x: number; z: number } {
  const p = portal(id);
  return portalApproach(p, p.box!.side === 'high' ? 1 : -1, 1.5);
}
function boxStand(id: LockedId): { x: number; z: number } {
  const box = boxPoint(portal(id));
  return { x: box.x + box.nx * 1.2, z: box.z + box.nz * 1.2 };
}
/** The zones a save at each checkpoint has certainly walked through, for a map that has no record of its own. */
const SEEN_BY: [Beat, ZoneId[]][] = [
  ['coffee', ['commons']],
  ['wake', ['watch']],
  ['doorA', ['watchPass', 'commons', 'electrical']],
  ['turretSeat', ['portPassage', 'turret']],
  ['helmLog', ['foreSpine', 'foreCorridor', 'bridge']],
  ['loop', ['aftSpine', 'medBay']],
  ['thaw', ['lifeSupport']],
];

/** The prologue: the last quiet night, and the end of it. */
const NIGHT: ReadonlySet<Beat> = new Set(['coffee', 'strike', 'dark']);

/**
 * Plays the story aboard the Wren (beats.ts, DECISIONS D-44, D-50 and D-64). The first act's three levels are
 * here: waking on the deck of the Watch Room, the walk through the dark ship to the power board, every light
 * coming back at once, the Turret Bay's locked doors and the debris laser, the Bridge door and the log on the
 * helm. The prologue, the second and third acts and the epilogue are chapters of their own (ship/story),
 * which use what is here: the beat, the objective, the people, ORION, and the camera.
 *
 * The room (ShipInteriorScene) owns what is built; this owns what happens. Its cinematics run on
 * the room's own tick, so they stop with the engine while a panel or the pause menu is up.
 */
export class WakeDirector {
  beat: Beat = 'wake';
  readonly scene: ShipInteriorScene;
  /** Plays a scene away from the ship's rooms, and comes back: `back` runs while the screen is covered, told whether the scene was seen to its end; `up` as the scene is first on screen, for whatever the caller has over it. */
  readonly away: (shot: AwayShot, back: (whole: boolean) => void | Promise<void>, up?: () => void) => Promise<void>;
  /** The story is told: the end card, over what is on screen. */
  readonly finish: () => void;
  /** ORION's walking frame, which leads the way. Public, as much here is, for the tools in tools/. */
  readonly orion: Orion;
  readonly cast: Cast;
  private readonly marker = new DestinationMarker();
  private readonly minimap = new Minimap();
  /** What the cutscenes aboard are staged with (cine/), made with the rest and shared by all of them. */
  readonly stage: ShipStage;
  private readonly seen = new Set<ZoneId>();
  private readonly opened = new Set<LockedId>();
  /** What the minimap draws, refilled each frame rather than made anew. */
  readonly map: MapView = { x: 0, z: 0, yaw: 0, objective: null, seen: this.seen, powered: false, open: this.opened, free: false, orion: null, alarms: [] };
  private readonly mapObjective = { x: 0, z: 0 };
  private readonly mapOrion = { x: 0, z: 0 };
  private readonly fault: Fault;
  /** When the fault lamp's blinking is counted from: the first moment of the wake, whose light keeps time with it (cine/waking.ts). */
  private lampFrom = 0;
  private readonly relink: RelinkPanel;
  private readonly bypass: Record<BoardId, BypassPanel>;
  /** The debris laser (ship/clearance), played from the Turret Bay's seat. */
  readonly clearance: ClearanceGame;
  /** What is beyond the glass. */
  readonly outlook = new Outlook();
  /** The ship's lamps are going out in the middle of a scene: ORION's own comes on. */
  failing = false;
  /** What E does in the rooms nobody has to visit. */
  readonly rooms: RoomActions;
  /** The robots, the datapads, and ORION being asked something. */
  readonly helpers: Helpers;
  private readonly chapters: Chapter[];
  /** The run, for the flow and the tools: it has a checkpoint of its own to fall back to. */
  readonly run: Run;
  private readonly unhook: (() => void)[] = [];
  private skip: HoldToSkip | null = null;
  private eyes: WakeEyes | null = null;
  /** True while a scripted move has the camera: nothing can be interacted with, ORION rests where it is. */
  private directing = false;
  /** How many times a scene has taken the eye: whoever took it can tell whether it is still theirs. */
  held = 0;
  /** True while a puzzle played in the room has the player: the turret, the thaw. */
  playing = false;
  private target: THREE.Vector3 | null = null;
  private doorTried: Record<LockedId, boolean> = { turretFore: false, turretPort: false, bridge: false };
  /** The Turret Bay door the player went for: the nearer one to Electrical until they try the other. */
  private turretDoor: LockedId = 'turretPort';
  private said = new Set<string>();
  private nearConsole = false;
  private stopVent: (() => void) | null = null;
  private lampWasOn = false;
  disposed = false;
  private tutorial: Tutorial | null = null;
  /** OFF-WATCH, the crew's arcade in the Commons (src/arcade, DECISIONS D-55): optional, never on the way. */
  readonly arcade: ArcadeHost;

  constructor(scene: ShipInteriorScene, opts: { away: WakeDirector['away']; finish: () => void }, nav?: ReturnType<typeof Orion.nav>) {
    this.scene = scene;
    this.away = opts.away;
    this.finish = opts.finish;
    this.orion = new Orion(scene, nav);
    this.cast = new Cast(scene);
    this.fault = buildFault(scene);
    this.stage = new ShipStage(scene);
    const engineering = () => gameState.data.attributes.engineering;
    this.relink = new RelinkPanel({ engineering, onSolved: () => void this.lightsReturn(), onJoined: (system) => system === 'doors' && this.sayOnce('orion.doors.hand') });
    this.bypass = {
      A: new BypassPanel({ door: 'A', engineering, onSolved: () => this.doorOpens('A') }),
      B: new BypassPanel({ door: 'B', engineering, onSolved: () => this.doorOpens('B') }),
    };
    this.clearance = new ClearanceGame({
      mount: scene.ship.turret.mount,
      perception: () => gameState.data.attributes.perception,
      onSlab: () => orionSays('orion.meridian'),
      onComplete: () => void this.hullClear(),
    });
    scene.ship.turret.mount.camera = scene.camera;
    // From the seat the view turns with the turret.
    const { mount } = scene.ship.turret;
    const aim = mount.aim.bind(mount);
    mount.aim = (yaw, pitch) => {
      aim(yaw, pitch);
      scene.player.yaw = mount.ahead - yaw;
      scene.player.rig.rotation.set(0, scene.player.yaw, 0);
      scene.camera.rotation.set(pitch, 0, 0);
    };
    this.rooms = new RoomActions(scene, () => this.idle() && this.lit);
    // While the arcade has the player, the director holds as it does for a cinematic: no prompts, no
    // lines, and ORION at rest.
    this.arcade = new ArcadeHost(scene, { hold: (on) => (this.directing = on) });
    this.register();
    this.helpers = new Helpers(this);
    this.run = new Run(this);
    this.chapters = [new Prologue(this), new Pods(this), new Weight(this), new Price(this), this.run, new Home(this)];
    this.unhook.push(scene.addFrameHook((_elapsed, dt) => this.update(dt)));
  }

  /** What is outside the glass, and everybody who will ever stand in the ship: made now so the room's warm-up compiles them. */
  async prepare(pause: () => Promise<void> = async () => {}): Promise<void> {
    const { sky } = this.scene;
    this.scene.hung = this.outlook.hung;
    await this.cast.build(['mbeki', 'quill', 'carrow', 'teo', 'brask', 'dweller1', 'dweller2', 'dweller3', 'child'], pause);
    await this.clearance.prepare();
    await pause();
    await this.outlook.prepare({ sky: sky.group, low: getActiveEngine()?.getQualityTier() === 'low' });
  }

  // ------------------------------------------------------------------ interactions

  /** The player has the game to themselves: no cinematic, no puzzle in the room, no prompt being taught. */
  idle(): boolean {
    return !this.directing && !this.playing && !this.tutorial?.active;
  }

  /** The ship has its power: the rooms answer. */
  get lit(): boolean {
    return reached(this.beat, 'doorA') || this.beat === 'coffee';
  }

  /** Something E can act on. Gone with the director. One that `yields` is offered only with the crosshair on it, and nothing else to do. */
  on(object: THREE.Object3D, label: string | (() => string), enabled: () => boolean, onInteract: () => void, range = 2.6, yields = false): void {
    this.unhook.push(this.scene.interaction.register({ object, label, range, enabled: () => this.idle() && enabled(), onInteract, yields }));
  }

  /**
   * What the first act's E can act on. In the blackout that is the power board alone: no door answers until
   * the ship has power. After it, each locked door and its box by its beat, the gunner's seat and the log.
   */
  private register(): void {
    const { ship } = this.scene;
    this.on(ship.terminal.target, t('prompt.console'), () => this.beat === 'console', () => this.relink.open(), 3.2);
    for (const id of LOCKED_IDS) {
      const board = boardOf(id);
      const bypass: Beat = board === 'A' ? 'bypassA' : 'bypassB';
      this.on(ship.doors[id].target, () => t(this.doorTried[id] ? 'prompt.door.sealed' : 'prompt.door'), () => this.lit && this.beat !== 'coffee' && !this.opened.has(id), () => this.tryDoor(id));
      this.on(
        ship.boxes[id].target,
        t('prompt.box'),
        () => this.beat === bypass,
        () => {
          // The branching line, the first time the box is opened: how the puzzle before this one went.
          this.sayOnce(board === 'A' ? this.lineFor('bypassA', 'relink') : this.lineFor('bypassB', 'clearance'));
          this.bypass[board].open();
          bus.emit('wake:box', board);
        },
        2.4,
      );
    }
    // OFF-WATCH: optional, dark until the ship has power, and never in the middle of something.
    this.on(ship.arcade.target, t('prompt.arcade'), () => reached(this.beat, 'doorA') && !running(this.beat) && this.arcade.ready, () => this.arcade.enter(), 1.8);
    this.on(ship.turret.seat.target, t('prompt.seat.gunner'), () => this.beat === 'turretSeat', () => void this.takeGunnerSeat(), 2.4);
    this.on(ship.bridge.recorder.target, t('prompt.helm.log'), () => this.beat === 'helmLog', () => void this.playLog(), 2.6);
  }

  // ------------------------------------------------------------------ starting

  private chapterOf(beat: Beat): Chapter | null {
    return this.chapters.find((c) => c.beats.includes(beat)) ?? null;
  }

  /**
   * Starts at `beat` with the ship as a save at that beat would find it. 'wake' plays the waking
   * cinematic; every other beat stands the player where that checkpoint resumes, with control.
   */
  begin(beat: Beat): void {
    // The beats that only exist mid-play resume at the checkpoint they belong to.
    const at: Beat = ({ strike: 'coffee', dark: 'coffee', lights: 'doorA', bypassA: 'doorA', clearance: 'turretSeat', bypassB: 'doorB', eva: 'suit', lever: 'run3' } as Partial<Record<Beat, Beat>>)[beat] ?? beat;
    // The map: what the save has seen, and failing that what a player at this beat must have.
    for (const id of ZONE_IDS) if (gameState.hasFlag(`seen_${id}`)) this.seen.add(id);
    for (const [from, zones] of SEEN_BY) if (reached(at, from)) for (const id of zones) this.seen.add(id);
    this.applyShip(at);
    this.helpers.settle();
    if (at === 'wake') {
      this.setBeat(at);
      void this.wake();
      return;
    }
    const chapter = this.chapterOf(at);
    this.standAt(chapter ? chapter.stand(at) : this.resumePose(at));
    this.handControl();
    this.setBeat(at);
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
   * The gated tutorial (ui/Tutorial.ts), once in a playthrough, at the first moment the player can move:
   * the coffee, or for a game begun later the walk to the power board. `then` runs when its last prompt is
   * done, or at once if it has been seen.
   */
  teach(then?: () => void): void {
    if (coachSeen('tutorial_done')) return then?.();
    this.tutorial = new Tutorial({
      player: this.scene.player,
      onDone: () => {
        gameState.setFlag('tutorial_done');
        then?.();
      },
    });
  }

  /** A cinematic has the screen. */
  get cinematic(): boolean {
    return this.directing;
  }

  /** A tutorial prompt is waiting for the player to do what it says. */
  get teaching(): boolean {
    return this.tutorial?.active ?? false;
  }

  /** The ship's lights, lamps, doors, pods and people as they stand at `beat`: what a save at it would find. */
  applyShip(beat: Beat): void {
    const { scene } = this;
    const { ship } = scene;
    const dark = darkAt(beat);
    const lit = !dark;
    const night = NIGHT.has(beat);
    this.failing = false;
    scene.power.apply(lit ? 'full' : 'emergency');
    this.fault.setActive(!lit);
    ship.terminal.setFault(!lit);
    ship.column.set(lit ? 'lit' : 'fault', 1);
    ship.core.setPower(lit ? 1 : 0);
    for (const engine of Object.values(ship.engines)) engine.clock.setPower(lit, true);
    this.vent(lit);
    // The locks: nobody had touched them on the last quiet night.
    for (const id of LOCKED_IDS) {
      const open = night || reached(beat, id === 'bridge' ? 'helmLog' : 'turretSeat');
      ship.doors[id].setLamp(!lit ? null : open ? LAMP_GREEN : LAMP_RED);
      ship.boxes[id].lamp.set(!lit ? null : open ? LAMP_GREEN : LAMP_RED, 1.4);
      if (open) {
        if (!(night && id === 'bridge')) ship.doors[id].door.open(true);
        this.opened.add(id);
      } else {
        ship.doors[id].door.shut();
        this.opened.delete(id);
      }
      if (ship.doors[id].tape) ship.doors[id].tape!.visible = !night;
    }
    if (night) ship.doors.bridge.door.shut();
    ship.autos.setPower(lit && !night);
    ship.turret.setWarning(reached(beat, 'turretSeat') && !reached(beat, 'doorB'));
    this.clearance.setIdle(reached(beat, 'wake') && !reached(beat, 'doorB'));
    ship.bridge.setHelm(night ? 1 : running(beat) ? 1 : reached(beat, 'home') ? 1 : 0, running(beat) ? 'cold' : 'live');
    ship.bridge.lever.set(reached(beat, 'home') ? 1 : 0, false);
    // The Commons as the crew left it, and as they come back to it.
    const home = beat === 'home';
    ship.table.set(night ? 'evening' : home ? 'home' : 'left');
    ship.table.wall(night ? 'signal' : !lit ? 'fault' : 'status');
    ship.table.mug(beat === 'coffee');
    ship.table.spill(!night && !home);
    ship.table.lamp(lit ? 1 : 0);
    ship.comms.still(home);
    ship.story.bulkheads.clear();
    ship.story.manifold.mended(reached(beat, 'thaw'));
    for (const id of ['breach', 'vents', 'breakers', 'coolant', 'dark'] as const) ship.story.broken[id].set(0);
    this.podStates(beat);
    this.castAt(beat);
    this.outlook.set(reached(beat, 'pods') && !home ? 'graveyard' : 'stars');
  }

  /** Who has been woken by `beat`, on the pods and on the helm's list of them. */
  podStates(beat: Beat): void {
    const { medBay, bridge } = this.scene.ship;
    const night = !reached(beat, 'wake');
    const up = { quill: reached(beat, 'suit'), carrow: reached(beat, 'dock'), mbeki: reached(beat, 'plan') };
    const states = {} as CrewStates;
    for (const who of SLEEPERS) {
      const awake = night || up[who];
      medBay.setPod(who, awake ? 'awake' : 'critical');
      states[who] = awake ? 'awake' : reached(beat, 'pods') ? 'critical' : 'sleep';
    }
    bridge.setCrew(states);
  }

  /** Where the crew is between scenes, once each of them is up: Quill at the Med Bay's desk, Carrow at her bench, Mbeki at the helm. */
  castAt(beat: Beat): void {
    const { cast } = this;
    cast.hideAll();
    if (!reached(beat, 'suit') || beat === 'home') return;
    const { ship } = this.scene;
    ship.robots.mend.calm(true);
    cast.place('quill', { x: -24.3, z: 47.55, yaw: 0.35 }, 'tablet');
    if (reached(beat, 'dock')) cast.place('carrow', { x: -28.75, z: 25.62, yaw: Math.PI }, 'fix', { busy: true });
    if (reached(beat, 'plan')) this.seatPilot();
  }

  /** Mbeki in the pilot's chair, hands on the yoke. */
  seatPilot(): void {
    this.cast.place('mbeki', { x: SEATS.helm.x, z: SEATS.helm.z + 0.02, yaw: Math.PI, y: 0 }, 'helm', { busy: true, solid: false });
  }

  /** The ventilation: on with the ship's power. */
  vent(on: boolean): void {
    if (on) this.stopVent ??= ShipSounds.startVent();
    else {
      this.stopVent?.();
      this.stopVent = null;
    }
  }

  private resumePose(beat: Beat): Pose {
    const standing = { eye: EYE, pitch: 0 };
    switch (beat) {
      case 'console':
        return { x: WAKE_SPOT.x, z: WAKE_SPOT.z, yaw: 0, ...standing };
      case 'turretSeat': {
        // Just inside the Turret Bay's port door, facing the seat.
        const at = portalApproach(portal('turretPort'), -1, 1.6);
        return { ...at, yaw: Math.atan2(at.x - SEATS.turret.x, at.z - SEATS.turret.z), ...standing };
      }
      case 'doorB':
        return { ...SEATS.turret.stand, yaw: -Math.PI / 2, ...standing };
      case 'helmLog':
        // In the fore corridor at the Bridge door, facing it.
        return { ...portalApproach(portal('bridge'), 1, 1.6), yaw: 0, ...standing };
      default:
        // At the power board in Electrical, turned to the doorway.
        return { x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z, yaw: -Math.PI / 2, ...standing };
    }
  }

  standAt(p: Pose): void {
    const { player, camera } = this.scene;
    player.teleport(new THREE.Vector3(p.x, 0, p.z), p.yaw);
    player.pitch = p.pitch;
    player.rig.rotation.set(0, p.yaw, 0);
    camera.position.set(0, p.eye, 0);
    camera.rotation.set(p.pitch, 0, 0);
  }

  /** Control to the player: the crosshair, the look prompt, the HUD. */
  handControl(): void {
    this.directing = false;
    this.scene.onTick = null;
    this.scene.player.enabled = true;
    UIManager.showLetterbox(false);
    UIManager.setCrosshairVisible(true);
    UIManager.setLookPromptEnabled(true);
    if (!document.hasFocus()) PauseMenu.request();
  }

  /** The camera to a scripted move: no control, no prompts, no HUD. */
  takeControl(letterbox = true): void {
    this.directing = true;
    this.held++;
    this.rooms.release();
    Conversation.close();
    this.scene.player.stop();
    this.scene.player.enabled = false;
    this.scene.interaction.release();
    if (PanelManager.isOpen) PanelManager.close();
    UIManager.setLookPromptEnabled(false);
    UIManager.setCrosshairVisible(false);
    UIManager.setPrompt(null);
    if (letterbox) UIManager.showLetterbox(true);
  }

  // ------------------------------------------------------------------ beats

  /** Enters a beat: its objective, and where the marks and ORION lead. */
  setBeat(beat: Beat): void {
    this.beat = beat;
    // Which notes are lying about goes by the beat.
    this.helpers.pads();
    const chapter = this.chapterOf(beat);
    if (chapter) chapter.enter(beat);
    else this.enter(beat);
    bus.emit('wake:beat', beat);
  }

  private enter(beat: Beat): void {
    const { ship } = this.scene;
    switch (beat) {
      case 'console':
        this.objective(this.nearConsole ? 'objective.console.restore' : 'objective.console.reach', 'objective.console.note');
        return this.pointAt(ship.terminal.anchor, { x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z });
      case 'doorA':
        this.objective('objective.door.open');
        return this.pointAt(this.outside(this.turretDoor), doorStand(this.turretDoor));
      case 'bypassA':
        this.objective('objective.door.bypass');
        return this.pointAt(ship.boxes[this.turretDoor].anchor, boxStand(this.turretDoor));
      case 'turretSeat':
        this.objective('objective.turret.seat');
        return this.pointAt(ship.turret.seat.anchor, SEATS.turret.stand);
      case 'clearance':
        this.objective('objective.clearance');
        return this.pointAt(null, null);
      case 'doorB':
        this.objective('objective.door.other');
        return this.pointAt(this.outside('bridge'), doorStand('bridge'));
      case 'bypassB':
        this.objective('objective.door.bypass');
        return this.pointAt(ship.boxes.bridge.anchor, boxStand('bridge'));
      case 'helmLog':
        this.objective('objective.helm.log');
        return this.pointAt(ship.bridge.recorder.anchor, { x: ship.bridge.recorder.anchor.x, z: -9.7 });
      default:
        this.pointAt(null, null);
    }
  }

  objective(key: StringKey, note?: StringKey): void {
    gameState.setObjective(t(key), note ? t(note) : '');
  }

  /** What the player is to use next, for the map, the marker and ORION, and where they stand to use it; and, where it matters, where ORION is to stand. */
  pointAt(target: THREE.Vector3 | null, stand: { x: number; z: number } | null, by: { x: number; z: number } | null = null): void {
    this.target = target;
    this.marker.point(target);
    this.marker.after = running(this.beat) ? MARKER.AFTER_RUN : MARKER.AFTER;
    this.orion.aim(target, stand, by);
  }

  /** ORION was asked the way: the marker comes up now. Returns how far it is, or null with nowhere to go. */
  showWay(): number | null {
    if (!this.target) return null;
    this.marker.ask();
    const p = this.scene.player.rig.position;
    return Math.round(Math.hypot(this.target.x - p.x, this.target.z - p.z));
  }

  /** A locked door's anchor on the side its hotwire box is: the side the player comes to it from. */
  private outside(id: LockedId): THREE.Vector3 {
    return this.scene.ship.doors[id].anchors[portal(id).box!.side];
  }

  /** A level's title card, or the card that closes it (ui/LevelCard.ts listens). Finishing one is worth a skill point. */
  card(kind: 'start' | 'complete', level: Level): void {
    bus.emit('level:card', { kind, level });
    if (kind !== 'complete' || gameState.hasFlag(`level_${level}`)) return;
    gameState.setFlag(`level_${level}`);
    gameState.grantPoint();
    SaveSystem.save();
  }

  /** A checkpoint reached: its flag, what came before it taught, and a save. */
  checkpoint(flag: string, award?: { stat: 'engineering' | 'perception'; toast: StringKey }): void {
    if (award && THEME_STATS && !gameState.hasFlag(flag)) {
      gameState.addAttributeXp(award.stat, 1);
      UIManager.toast(t(award.toast), 'learn');
    }
    gameState.setFlag(flag);
    SaveSystem.save();
  }

  /** Something for the workbench, picked up or given: a line about it, once. */
  gain(item: 'plating' | 'meridianPlate' | 'cells' | 'tools' | 'resin' | 'syrup'): void {
    if (gameState.addItem(item)) UIManager.toast(t('item.found', { item: t(`item.${item}`) }), 'learn');
  }

  /** Keeps a log that has been heard rather than picked up. */
  keepLog(id: LogId): void {
    Logs.keep(id);
    this.helpers.pads();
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
   * then the other way to the doors in the emergency light (ORION speaks over the first of these), then down at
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
    this.orion.sleep();
    this.setBeat('console');
    this.handControl();
    this.teach();
    this.card('start', 1);
    // ORION's frame is getting up behind them by now, and its lamp with it.
    void pause(1.2).then(() => {
      if (!this.disposed && this.beat === 'console') orionSays('orion.wake.bus');
    });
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
      this.vent(true);
      ship.table.lamp(1);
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
    ship.table.wall('status');
    this.setBeat('doorA');
    this.handControl();
    this.card('start', 2);
    void pause(1.4).then(() => {
      if (!this.disposed && this.beat === 'doorA') orionSays('orion.debris');
    });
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
    // The Bridge, before the hull is clear: it only says so.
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
      // The Turret Bay's other door, tried second: the marks move to the box beside this one.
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
      this.setBeat('turretSeat');
      // Said once the panel's own line has had its time.
      let wait = WAKE.BOTH_OPEN_AFTER;
      const off = scene.addFrameHook((_e, dt) => {
        if ((wait -= dt) > 0) return;
        off();
        if (this.beat === 'turretSeat') orionSays('orion.turret.both');
      });
    } else {
      this.checkpoint('door_b_open');
      this.setBeat('helmLog');
    }
    bus.emit('wake:door', { id: board, room: board === 'A' ? 'turret' : 'bridge' });
  }

  // S9, S10 · the gunner's seat and the debris laser ---------------------------------------

  private async takeGunnerSeat(): Promise<void> {
    const seat = SEATS.turret;
    this.takeControl();
    // In from behind the chair, which stands inboard of the seat.
    await this.glide({ x: seat.x, z: seat.z, eye: seat.eyeY, yaw: seat.yaw, pitch: 0 }, 1.6, { x: seat.x + 0.6, z: seat.z }, true, { at: new THREE.Vector3(seat.x + 1.1, 1.5, seat.z + 1.4), color: 0xff4a30, strength: 11, zone: 'turret' });
    if (this.disposed) return;
    ShipSounds.seat();
    this.stage.end();
    // From the seat the cabin falls back and space is black, for as long as it is sat in.
    this.stage.screen.begin();
    this.outward();
    UIManager.showLetterbox(false);
    this.setBeat('clearance');
    this.directing = false;
    this.playing = true;
    this.clearance.setIdle(false);
    this.clearance.start(this.lineFor('clearance', 'bypassA'));
  }

  private outward(): void {
    const { screen } = this.stage;
    screen.blend(CINE.seat, 1);
    screen.frame(this.scene.camera);
  }

  private async hullClear(): Promise<void> {
    const seat = SEATS.turret;
    this.playing = false;
    this.takeControl();
    this.scene.ship.turret.setWarning(false);
    // Cut cleanly, the last slab is worth keeping; what came off the rest of it always is.
    const clean = gameState.data.performance.clearance.mistakes <= 1;
    this.gain('plating');
    if (clean) this.gain('meridianPlate');
    this.checkpoint('hull_clear', { stat: 'engineering', toast: 'stat.engineering.clearance' });
    this.card('complete', 2);
    // Up out of the seat, and round to face the way back into the ship.
    await this.glide({ ...seat.stand, eye: EYE, yaw: -Math.PI / 2, pitch: 0 }, 2.3, null, false);
    if (this.disposed) return;
    this.setBeat('doorB');
    this.handControl();
    orionSays('orion.bridge.next');
    this.card('start', 3);
  }

  // The log on the helm -----------------------------------------------------------------------

  /** 02:14: your own voice, six short lines, standing at the helm you locked. */
  private async playLog(): Promise<void> {
    const { recorder } = this.scene.ship.bridge;
    this.takeControl();
    ShipSounds.relay();
    await this.glide({ x: recorder.anchor.x + 0.35, z: -9.75, eye: 1.52, yaw: 0.2, pitch: -0.3 }, 1.4, null, false);
    for (const n of [1, 2, 3, 4, 5, 6] as const) {
      if (this.disposed) return;
      // The view comes up from the recorder to the stars as the last of it is said.
      if (n === 5) void this.glide({ x: SEATS.helm.stand.x - 0.9, z: -9.3, eye: EYE, yaw: 0, pitch: 0.02 }, 4.2, null, false);
      await speak('log', `log.0214.${n}`);
    }
    if (this.disposed) return;
    this.keepLog('0214');
    this.card('complete', 3);
    await speak('orion', 'orion.log.after');
    if (this.disposed) return;
    this.checkpoint('log_played');
    this.setBeat('pods');
    this.handControl();
  }

  // ------------------------------------------------------------------ camera moves

  /** Runs `step` every frame for `seconds` of game time, with progress 0..1 and the seconds so far. */
  play(seconds: number, step: (k: number, elapsed: number) => void): Promise<void> {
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
  film(seconds: number, cut: { frame(t: number, dt: number): void }, hold = false): Promise<void> {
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
  async glide(to: Pose, seconds: number, via: { x: number; z: number } | null, sitting: boolean, light: WindowLight | null = null, cue: { at: number; run: () => void } | null = null): Promise<void> {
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

  /** The lens the ship is seen through; a scene that takes a longer one gives it back. */
  lens(degrees: number = ROOM_LENS): void {
    const { camera } = this.scene;
    if (camera.fov === degrees) return;
    camera.fov = degrees;
    camera.updateProjectionMatrix();
  }

  /** A slow move from one view to another, with none of a body's weight in it: for looking at something, through a longer lens if it is somebody (`lens`, in degrees). */
  async look(from: Pose, to: Pose, seconds: number, lens = this.scene.camera.fov): Promise<void> {
    const wide = this.scene.camera.fov;
    if (motion.reduced) {
      this.standAt(to);
      this.lens(lens);
      await this.play(seconds, () => {});
      return;
    }
    const turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
    const L = THREE.MathUtils.lerp;
    await this.play(seconds, (k) => {
      const e = ease.standard(k);
      this.standAt({ x: L(from.x, to.x, e), z: L(from.z, to.z, e), eye: L(from.eye, to.eye, e), yaw: from.yaw + turn * e, pitch: L(from.pitch, to.pitch, e) });
      this.lens(L(wide, lens, e));
    });
  }

  /** Where the player's eye is, and the way it faces, now. */
  pose(): Pose {
    const { player, camera } = this.scene;
    return { x: player.rig.position.x, z: player.rig.position.z, eye: camera.position.y, yaw: player.yaw, pitch: player.pitch };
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
      this.objective('objective.console.restore');
    }
    // The map's fog of war: a zone is on it from the moment it is first seen into.
    for (const id of scene.sight.visible) {
      if (this.seen.has(id)) continue;
      this.seen.add(id);
      gameState.setFlag(`seen_${id}`);
    }
    if (this.idle()) this.rooms.update(dt);

    // ORION, once, on first stepping into the Turret Bay and onto the Bridge.
    if (here === 'turret' && this.beat === 'turretSeat' && this.idle()) this.sayOnce('orion.turret.enter');
    if (here === 'bridge' && this.beat === 'helmLog' && this.idle()) this.sayOnce('orion.bridge.enter');

    this.chapterOf(this.beat)?.update?.(dt);
    this.helpers.update(dt, here);
    this.cast.update(dt);
    scene.ship.story.update(dt, motion.gameTime, p);
    if (this.beat === 'clearance' || reached(this.beat, 'wake')) this.clearance.update(dt);
    if (this.beat === 'clearance' && this.playing) this.outward();

    if (scene.sky.group.visible) this.outlook.update(dt, camera);
    // The music follows where the player is: the sections the game already has, mapped onto the story.
    const puzzle = PanelManager.activeId === 'relink' || PanelManager.activeId === 'bypass' || PanelManager.activeId === 'coolant' || PanelManager.activeId === 'craft';
    if (aboard(this.beat) || this.beat === 'wreck' || this.beat === 'anchorage') Music.play(this.beat === 'clearance' || running(this.beat) ? 'asteroids' : this.beat === 'home' ? 'finale' : puzzle ? 'puzzle' : 'ship');
    if (!this.directing) this.tutorial?.update(dt);

    const free = this.free;
    this.orion.update(dt, { about: this.guided, live: free && !this.arcade.active && !PanelManager.isOpen, dark: darkAt(this.beat) || running(this.beat) || this.failing });
    this.marker.update(dt, camera, free && !PanelManager.isOpen);

    const map = this.map;
    const objective = this.objectiveAt();
    map.x = p.x;
    map.z = p.z;
    map.yaw = player.yaw;
    map.free = free;
    if (objective) {
      this.mapObjective.x = objective.x;
      this.mapObjective.z = objective.z;
    }
    map.objective = objective ? this.mapObjective : null;
    this.mapOrion.x = this.orion.gait.x;
    this.mapOrion.z = this.orion.gait.z;
    map.orion = this.orion.here ? this.mapOrion : null;
    map.alarms = this.run.alarms;
    map.powered = this.lit;
    this.minimap.update(map);
  }

  /** Whether ORION's frame is about: in the prologue, and from the wake on, aboard. */
  private get guided(): boolean {
    if (NIGHT.has(this.beat)) return true;
    return reached(this.beat, 'console') && aboard(this.beat) && this.beat !== 'home';
  }

  sayOnce(key: StringKey): void {
    if (this.said.has(key)) return;
    this.said.add(key);
    orionSays(key);
  }

  /** Whether it is quiet enough for a line that nobody has to hear. */
  get quiet(): boolean {
    return this.idle() && speaking() === null && !PanelManager.isOpen;
  }

  // ------------------------------------------------------------------ what the minimap reads

  /** Where the objective is, or null when there is none to point at. */
  objectiveAt(): THREE.Vector3 | null {
    return this.directing ? null : this.target;
  }

  /** Whether the player has the game to themselves: no cinematic, and no puzzle in the room. */
  get free(): boolean {
    return !this.directing && !this.playing;
  }

  /** Which of the levels the player is in: 0 for the prologue. */
  get level(): 0 | Level {
    return levelOf(this.beat);
  }

  /** The first act's puzzle panels' own warm-up, and every chapter's that has one. */
  async warmPanels(beat: Beat): Promise<void> {
    const relink = this.relink.warmPanel();
    const boxes = [this.bypass.A.warmPanel(), this.bypass.B.warmPanel()].filter((p): p is HTMLElement => p !== null);
    await PanelManager.warm(relink ? [relink.root, ...boxes] : boxes, 4, () => relink?.paint());
    if (motion.reduced && !reached(beat, 'console')) await warmWakeBlur();
    await this.stage.prepare();
  }

  /** The person who is speaking, or anyone, for a camera to be turned to. */
  face(id: PersonId, out: THREE.Vector3): THREE.Vector3 {
    return this.cast.get(id).eye(out);
  }

  dispose(): void {
    this.disposed = true;
    Conversation.close();
    for (const c of this.chapters) c.dispose?.();
    this.rooms.dispose();
    for (const off of this.unhook) off();
    this.scene.onTick = null;
    this.skip?.dispose();
    this.eyes?.dispose();
    this.stage.dispose();
    this.tutorial?.dispose();
    this.vent(false);
    this.relink.dispose();
    this.bypass.A.dispose();
    this.bypass.B.dispose();
    this.clearance.dispose();
    this.outlook.dispose();
    this.arcade.dispose();
    this.orion.dispose();
    this.cast.dispose();
    this.marker.dispose();
    this.minimap.dispose();
    this.fault.dispose();
  }
}
