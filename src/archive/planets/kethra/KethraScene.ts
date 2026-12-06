import * as THREE from 'three';
import { GRADES } from '../../core/GradeGlowPass';
import { MotionScope, CameraPath, ease, motion } from '../../motion';
import type { GameScene } from '../../core/Engine';
import type { Pacer } from '../../core/prepare';
import type { AttributeKey } from '../../core/GameState';
import { gameState } from '../../core/GameState';
import { SaveSystem } from '../../core/SaveSystem';
import { CHAPTERS } from '../../core/chapters';
import { PlayerController } from '../../player/PlayerController';
import { InteractionSystem } from '../../player/InteractionSystem';
import { UIManager } from '../../ui/UIManager';
import { PanelManager } from '../../ui/PanelManager';
import { HoldToSkip } from '../../ui/HoldToSkip';
import { disposeSceneTextures } from '../../core/disposeSceneTextures';
import { getActiveEngine } from '../../core/EngineRegistry';
import { bus } from '../../core/EventBus';
import { getSharedEnvironment } from '../../core/Environment';
import { AudioSystem } from '../../audio/AudioSystem';
import { pbrTexturesReady } from '../../core/TextureLibrary';
import { DialogueSystem } from '../../dialogue/DialogueSystem';
import type { DialogueTree } from '../../dialogue/DialogueSystem';
import { ShipLibrary } from '../../journal/shipLibrary';
import { Survey } from '../../journal/Survey';
import { registerMiniGame } from '../../debug/hooks';
import { buildSkiff } from '../../galaxy/skiff';
import { t, excerpt } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { buildLand, POND, SITES, STAIR } from './land';
import type { Land } from './land';
import { buildTerrain } from './terrain';
import type { Terrain } from './terrain';
import { GroveLight } from './groveLight';
import { buildFlora } from './flora';
import type { Flora, KeepClear } from './flora';
import { buildKindling } from './kindling';
import { GROVE_HAZE } from './materials';
import type { Kindling } from './kindling';
import { HEART_AT, REACH, ROBOT_AT, SKIFF_OFFSET, SLEEPER_AT, STATIONS } from './places';
import type { SteleId } from './places';
import { buildWater } from './water';
import type { Water } from './water';
import { buildRobot } from './robots';
import type { Robot, RobotId } from './robots';
import { wake } from './wake';
import { KETHRA_LORE_ENTRIES } from './kethraLore';
import { ROBOT_NAME, mossTalk, pipTalk, tallyTalk, vesperTalk } from './kethraDialogue';
import { openTask } from './tasks/TaskPanel';
import type { OpenTask, TaskDef, TaskId } from './tasks/TaskPanel';
import { ROOTS_TASK } from './tasks/roots';
import { SLUICE_TASK } from './tasks/sluice';
import { RITE_TASK } from './tasks/rite';

/** Where the player arrives, beside the skiff, looking north up the road. */
const SPAWN = new THREE.Vector3(SITES.landing.x, SITES.landing.y, SITES.landing.z - 3);

/**
 * The three tasks: the flag each sets, the skill that makes it easier and at what level, and the
 * labels its machine carries. The skills are the ones the work would take: a way with machines for
 * the roots, a sharp eye for the gates, and an ear for pattern at the Heart.
 */
const TASKS: Record<TaskId, { def: TaskDef; flag: string; skill: AttributeKey; assistAt: number; label: string; doneLabel: string }> = {
  roots: { def: ROOTS_TASK, flag: 'kethra_roots_mended', skill: 'engineering', assistAt: 3, label: 'Mend the light roots', doneLabel: 'Light roots: mended' },
  sluice: { def: SLUICE_TASK, flag: 'kethra_sluice_open', skill: 'perception', assistAt: 2, label: 'Open the sluice gates', doneLabel: 'Sluice gates: open' },
  rite: { def: RITE_TASK, flag: 'kethra_mechanism_solved', skill: 'insight', assistAt: 3, label: 'Answer the Heart', doneLabel: 'The call-stone: answered' },
};

/** How bright the canopy's lantern pods hang: asleep, with the roots mended, and with the Heart awake. */
const PODS = { asleep: 0.3, lit: 0.68, awake: 1 };
/** How far the lamp front has to run from the Root Hollow to pass the farthest lamp. */
const LAMP_REACH = 170;
/** How far the wake has to run from the Heart to pass everything. */
const WAKE_REACH = 190;
/** The stream before the sluice is opened: a trickle. */
const TRICKLE = 0.1;
/**
 * A tender or a machine farther off than this is not drawn: from there it is a few pixels in the
 * haze behind the trunks, and from the landing three tenders and three machines are that far.
 */
const DRAWN_WITHIN = 60;

export class KethraScene implements GameScene {
  /** Timers and tweens owned by this scene: disposed with it, so none fires into the next one. */
  private fx = new MotionScope('game');
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.05, 600);
  player: PlayerController;
  interaction = new InteractionSystem();
  /** Stable scene identity for the harnesses in tools/: a production build mangles class names. */
  readonly kind = 'KethraScene';
  readonly grade = GRADES.kethra;
  /** The moon is the only light that casts shadows, and nothing it shadows moves. */
  readonly staticShadows = true;
  /**
   * No ambient occlusion: its pass draws the whole scene a second time, and what it would darken
   * here is grass blades and fern, which it turns to noise.
   */
  readonly usesAO = false;

  onDepart: (() => void) | null = null;
  /**
   * Whether this arrival shows the level's title itself: true while the arrival's flight is going
   * to, since the title would cover the view the flight exists to show. GameFlow reads it.
   */
  namesItself = false;

  land!: Land;
  private terrain!: Terrain;
  private light = new GroveLight();
  private flora!: Flora;
  private kindling!: Kindling;
  private water!: Water;
  private robots = {} as Record<RobotId, Robot>;
  private sleeper!: Robot;
  private colliders: THREE.Box3[] = [];
  private unsub: Array<() => void> = [];
  private stopAmbient: (() => void) | null = null;
  private stopMusic: (() => void) | null = null;
  private eye = new THREE.Vector3();
  /** The task panel that is open, if one is. */
  private openPanel: { id: TaskId; panel: OpenTask } | null = null;
  /** The arrival's and the wake's cinematics: whichever is playing. */
  private cinematic: { skip: HoldToSkip; finish: () => void } | null = null;
  /** The numbers the world's changes are tweened on. */
  private state = { lampFront: -1, pods: PODS.asleep, flow: TRICKLE, channels: 0 };

  constructor() {
    this.player = new PlayerController(this.camera, SPAWN.clone());
  }

  async init(pacer?: Pacer): Promise<void> {
    const tier = getActiveEngine()?.getQualityTier() ?? 'medium';
    this.scene.background = new THREE.Color(GROVE_HAZE);
    this.scene.fog = new THREE.FogExp2(GROVE_HAZE, 0.0135);
    this.scene.environment = getSharedEnvironment();
    this.scene.environmentIntensity = 0.3;

    if (gameState.data.journalLogs.length > 0 && !gameState.data.journalLogs.some((l) => l.id === KETHRA_LORE_ENTRIES[0].id)) {
      gameState.data.journalLogs.push(...KETHRA_LORE_ENTRIES.map((l) => ({ ...l })));
    }
    // Standing under a forest that makes its own light is the moment the concept means something.
    ShipLibrary.award(['lib_biolum']);

    this.land = buildLand();
    await pacer?.tick();
    this.terrain = buildTerrain(this.land, tier);
    this.light.patch(this.terrain.material);
    this.scene.add(this.terrain.group);
    await pacer?.tick();

    this.kindling = buildKindling(this.land, this.light, tier);
    this.scene.add(this.kindling.group);
    this.colliders.push(...this.kindling.colliders);
    await pacer?.tick();
    this.water = buildWater(this.land, this.light, this.kindling.cascade);
    this.scene.add(this.water.group);

    const keepClear: KeepClear[] = [...this.kindling.keepClear];
    this.buildSkiff(keepClear);
    this.buildRobots(keepClear);
    this.buildFinds(keepClear);
    await pacer?.tick();

    this.flora = await buildFlora(this.land, this.light, tier, keepClear);
    this.scene.add(this.flora.group);
    this.colliders.push(...this.flora.colliders);
    await pacer?.tick();

    this.buildLighting();
    this.registerStations();
    await pbrTexturesReady();

    this.scene.add(this.player.rig);
    this.player.ground = { heightAt: this.land.groundAt, canStand: this.land.canStand };
    this.player.setColliders(this.colliders);
    this.player.teleport(SPAWN, 0);
    this.player.onFootstep = () => AudioSystem.playFootstep('organic');
    this.player.onLand = (s) => AudioSystem.playLand(s);
    this.interaction.onPromptChange = (label) => UIManager.setPrompt(label);
    this.unsub.push(bus.on('player:shake', (amount: number) => this.player.addShake(amount)));
    this.unsub.push(
      registerMiniGame({
        name: 'kethra',
        // Finishes the open task; with none open, does the next piece of work outright.
        win: () => {
          if (this.openPanel) this.openPanel.panel.finish();
          else {
            const next = (Object.keys(TASKS) as TaskId[]).find((id) => !gameState.hasFlag(TASKS[id].flag));
            if (next) this.completeTask(next);
          }
        },
        fail: () => PanelManager.close('task'),
      }),
    );

    // A return visit, or a save made part-way: the grove as it was left.
    wake.origin.set(HEART_AT.x, SITES.heart.y, HEART_AT.z);
    this.restore();
  }

  /**
   * Arrival: the grove's sound, the objective, and on the first visit the camera's way down to
   * the landing. Here rather than in init, which runs while the cruise is still on screen.
   */
  onEnter(): void {
    UIManager.setLookPromptEnabled(true);
    this.stopAmbient = AudioSystem.startAmbient(96, 0.03);
    this.stopMusic = AudioSystem.startMusic('kethra');
    this.refreshObjective();
    if (!gameState.hasFlag('kethra_arrived')) this.playArrival();
  }

  // ------------------------------------------------------------------------------- building

  private buildSkiff(keepClear: KeepClear[]): void {
    // On the landing's paving, turned as it came down.
    const skiff = buildSkiff();
    const pad = { x: SITES.landing.x + SKIFF_OFFSET.x, z: SITES.landing.z + SKIFF_OFFSET.z };
    skiff.group.position.set(pad.x, this.land.heightAt(pad.x, pad.z) + 0.5, pad.z);
    skiff.group.rotation.y = -0.6;
    this.scene.add(skiff.group);
    this.colliders.push(new THREE.Box3(new THREE.Vector3(pad.x - 1.5, -2, pad.z - 1.5), new THREE.Vector3(pad.x + 1.5, 3, pad.z + 1.5)));
    keepClear.push({ x: pad.x, z: pad.z, r: 3 });
    this.interaction.register({ object: skiff.group, label: 'Return to Ship', range: REACH.skiff, onInteract: () => this.onDepart?.() });
  }

  private buildRobots(keepClear: KeepClear[]): void {
    const talks: Record<RobotId, () => DialogueTree> = {
      pip: () => pipTalk(() => this.brief()),
      moss: mossTalk,
      tally: tallyTalk,
      vesper: vesperTalk,
    };
    for (const id of Object.keys(ROBOT_AT) as RobotId[]) {
      const at = ROBOT_AT[id];
      const robot = buildRobot(id);
      const y = this.land.groundAt(at.x, at.z);
      robot.group.position.set(at.x, y, at.z);
      robot.group.rotation.y = at.yaw;
      this.scene.add(robot.group);
      this.robots[id] = robot;
      this.colliders.push(new THREE.Box3(new THREE.Vector3(at.x - robot.girth, y - 1, at.z - robot.girth), new THREE.Vector3(at.x + robot.girth, y + robot.headHeight, at.z + robot.girth)));
      keepClear.push({ x: at.x, z: at.z, r: 2.2 });
      this.light.addGlow({ x: at.x, z: at.z, radius: 4.2, colour: robot.colour, strength: 0.55 });
      this.interaction.register({
        object: robot.group,
        label: `Talk to ${ROBOT_NAME[id]}`,
        range: REACH.robot,
        onInteract: () => {
          robot.setTalking(true);
          DialogueSystem.start(talks[id](), () => {
            robot.setTalking(false);
            SaveSystem.save();
          });
        },
      });
    }

    // The fifth: the same make as Moss, sunk at the pond's edge with its lights out.
    this.sleeper = buildRobot('moss');
    this.sleeper.setPower(0);
    this.sleeper.group.position.set(SLEEPER_AT.x, this.land.heightAt(SLEEPER_AT.x, SLEEPER_AT.z) - 0.42, SLEEPER_AT.z);
    this.sleeper.group.rotation.set(0.16, SLEEPER_AT.yaw, -0.1);
    this.scene.add(this.sleeper.group);
    this.colliders.push(new THREE.Box3(new THREE.Vector3(SLEEPER_AT.x - 0.8, -3, SLEEPER_AT.z - 0.8), new THREE.Vector3(SLEEPER_AT.x + 0.8, 2, SLEEPER_AT.z + 0.8)));
    keepClear.push({ x: SLEEPER_AT.x, z: SLEEPER_AT.z, r: 1.6 });
    this.interaction.register({ object: this.sleeper.group, label: 'Look at the still tender', range: REACH.sleeper, onInteract: () => Survey.collect('kethra_sleeper') });
  }

  /** The survey's finds: the four standing stones, and the box the last visitors left. */
  private buildFinds(keepClear: KeepClear[]): void {
    const stones: { id: SteleId; entry: number; flag: string; label: string; reward: AttributeKey; source: string }[] = [
      { id: 'water', entry: 0, flag: 'kethra_fragment_1_read', label: 'Read the standing stone', reward: 'archaeology', source: 'Kethra standing stone' },
      { id: 'light', entry: 1, flag: 'kethra_fragment_2_read', label: 'Read the standing stone', reward: 'archaeology', source: 'Kethra standing stone' },
      { id: 'breath', entry: 2, flag: 'kethra_fragment_3_read', label: 'Read the standing stone', reward: 'archaeology', source: 'Kethra standing stone' },
      { id: 'last', entry: 3, flag: 'kethra_kindling_record', label: 'Read the last Kindling carving', reward: 'insight', source: 'Carving by the Heart' },
    ];
    for (const stone of stones) {
      const entry = KETHRA_LORE_ENTRIES[stone.entry];
      this.interaction.register({
        object: this.kindling.steles[stone.id],
        label: stone.label,
        range: REACH.stele,
        onInteract: () => {
          // Paid once: reading a stone twice teaches nothing new.
          if (!gameState.hasFlag(stone.flag)) {
            gameState.setFlag(stone.flag);
            gameState.unlockLog(entry.id);
            gameState.addClue({ id: entry.id, title: entry.title, summary: excerpt(entry.body), source: stone.source });
            gameState.addAttributeXp(stone.reward, 1);
            SaveSystem.save();
          }
          UIManager.showDocument(entry.title, entry.body);
        },
      });
    }

    // A steel cargo box of the Wren's own make, lid sprung, off the east trail.
    const at = SITES.cache;
    const y = this.land.heightAt(at.x, at.z);
    const crate = new THREE.Group();
    crate.position.set(at.x, y - 0.12, at.z);
    crate.rotation.set(0.07, 0.8, -0.05);
    const steel = new THREE.MeshStandardMaterial({ color: 0x4a5258, metalness: 0.6, roughness: 0.7 });
    const stripe = new THREE.MeshStandardMaterial({ color: 0xb8842f, metalness: 0.3, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.72, 0.84), steel);
    body.position.y = 0.36;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.12, 0.86), stripe);
    band.position.y = 0.5;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.84), steel);
    lid.position.set(0, 0.92, -0.36);
    lid.rotation.x = -1.05;
    for (const part of [body, band, lid]) part.castShadow = true;
    crate.add(body, band, lid);
    this.light.patch(steel, true);
    this.scene.add(crate);
    this.colliders.push(new THREE.Box3(new THREE.Vector3(at.x - 0.8, y - 1, at.z - 0.8), new THREE.Vector3(at.x + 0.8, y + 1, at.z + 0.8)));
    keepClear.push({ x: at.x, z: at.z, r: 2 });
    this.interaction.register({ object: crate, label: 'Look in the box', range: REACH.find, onInteract: () => Survey.collect('kethra_cache') });
  }

  private buildLighting(): void {
    this.scene.add(new THREE.HemisphereLight(0x5c7ea6, 0x0e1d17, 0.9));
    const moon = new THREE.DirectionalLight(0x9fb9e6, 1.8);
    moon.position.set(46, 70, 38);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.camera.near = 10;
    moon.shadow.camera.far = 240;
    moon.shadow.camera.left = -92;
    moon.shadow.camera.right = 92;
    moon.shadow.camera.top = 96;
    moon.shadow.camera.bottom = -96;
    moon.shadow.bias = -0.0012;
    moon.shadow.normalBias = 0.08;
    this.scene.add(moon);
  }

  private registerStations(): void {
    for (const id of Object.keys(TASKS) as TaskId[]) {
      const task = TASKS[id];
      this.interaction.register({
        object: this.kindling.stations[id].anchor,
        label: () => (gameState.hasFlag(task.flag) ? task.doneLabel : id === 'rite' && !this.heartCanHear() ? 'The call-stone' : task.label),
        range: REACH.station,
        onInteract: () => this.useStation(id),
      });
    }
  }

  // ------------------------------------------------------------------------------- the work

  /** Whether the Heart has what it needs to answer: light in the roots and water in the channels. */
  private heartCanHear(): boolean {
    return gameState.hasFlag(TASKS.roots.flag) && gameState.hasFlag(TASKS.sluice.flag);
  }

  private useStation(id: TaskId): void {
    const task = TASKS[id];
    if (gameState.hasFlag(task.flag)) {
      UIManager.toast(t(`kethra.${id}.already`));
      return;
    }
    if (id === 'rite' && !this.heartCanHear()) {
      UIManager.toast(t('kethra.rite.notyet'));
      return;
    }
    this.brief();
    this.openPanel = {
      id,
      panel: openTask(task.def, {
        assist: gameState.data.attributes[task.skill] >= task.assistAt,
        seed: Math.floor(Math.random() * 0x7fffffff),
        onClose: (finished) => {
          this.openPanel = null;
          if (finished) this.completeTask(id);
        },
      }),
    };
  }

  /** A task is done: record it, pay for it, and let the grove answer. */
  private completeTask(id: TaskId): void {
    const task = TASKS[id];
    if (gameState.hasFlag(task.flag)) return;
    gameState.setFlag(task.flag);
    gameState.addAttributeXp(task.skill, 1);
    this.kindling.stations[id].setDone(true);
    if (id === 'roots') {
      this.robots.moss.cheer();
      this.fx.to(this.state, 'lampFront', LAMP_REACH, { duration: 7, ease: ease.standard });
      this.fx.to(this.state, 'pods', PODS.lit, { duration: 5, ease: ease.standard });
      UIManager.toast(t('kethra.roots.done'), 'learn');
      this.fx.after(1.6, () => UIManager.showCaption(t('kethra.orion.roots'), 4200));
    } else if (id === 'sluice') {
      this.robots.tally.cheer();
      this.fx.to(this.state, 'flow', 1, { duration: 4.5, ease: ease.standard });
      this.fx.to(this.state, 'channels', 1, { duration: 8, delay: 2, ease: ease.linear });
      UIManager.toast(t('kethra.sluice.done'), 'learn');
      this.fx.after(1.6, () => UIManager.showCaption(t('kethra.orion.sluice'), 4200));
    } else {
      // The Heart's gifts are the save's from this moment, whether or not the wake is watched to its end.
      gameState.addResource('resonant_crystal', 3);
      gameState.addAttributeXp('archaeology', 2);
      this.robots.vesper.cheer();
      this.playWake();
    }
    if (id !== 'rite' && this.heartCanHear()) {
      this.kindling.heart.setListening(true);
      this.fx.after(7, () => UIManager.showCaption(t('kethra.orion.ready'), 4600));
    }
    this.refreshObjective();
    SaveSystem.save();
  }

  /** Puts the grove as the save says it is, at once: for a return visit or a save made part-way. */
  private restore(): void {
    const roots = gameState.hasFlag(TASKS.roots.flag);
    const sluice = gameState.hasFlag(TASKS.sluice.flag);
    const awake = gameState.hasFlag(TASKS.rite.flag);
    this.state.lampFront = roots ? LAMP_REACH : -1;
    this.state.pods = awake ? PODS.awake : roots ? PODS.lit : PODS.asleep;
    this.state.flow = sluice ? 1 : TRICKLE;
    this.state.channels = sluice ? 1 : 0;
    this.kindling.stations.roots.setDone(roots);
    this.kindling.stations.sluice.setDone(sluice);
    this.kindling.stations.rite.setDone(awake);
    this.kindling.heart.setListening(roots && sluice);
    this.kindling.heart.setAwake(awake);
    if (awake) wake.done();
    else wake.reset();
    this.applyState();
  }

  private applyState(): void {
    this.light.setLampFront(STATIONS.roots.x, STATIONS.roots.z, this.state.lampFront);
    this.flora.setPods(this.state.pods);
    this.water.setFlow(this.state.flow);
    this.kindling.setChannels(this.state.channels);
  }

  /** The player knows the three roads now: Pip said so, or they found a machine themselves. */
  private brief(): void {
    if (gameState.hasFlag('kethra_briefed')) return;
    gameState.setFlag('kethra_briefed');
    this.refreshObjective();
  }

  private refreshObjective(): void {
    const roots = gameState.hasFlag(TASKS.roots.flag);
    const sluice = gameState.hasFlag(TASKS.sluice.flag);
    let key: StringKey = 'kethra.objective.arrive';
    if (gameState.hasFlag(TASKS.rite.flag)) key = 'kethra.objective.awake';
    else if (roots && sluice) key = 'kethra.objective.rite';
    else if (roots) key = 'kethra.objective.sluice';
    else if (sluice) key = 'kethra.objective.roots';
    else if (gameState.hasFlag('kethra_briefed')) key = 'kethra.objective.work';
    const note: Partial<Record<StringKey, StringKey>> = { 'kethra.objective.arrive': 'kethra.objective.arrive.note', 'kethra.objective.work': 'kethra.objective.work.note' };
    const noteKey = note[key];
    gameState.setObjective(t(key), noteKey ? t(noteKey) : '');
  }

  // ------------------------------------------------------------------------------- cinematics

  /**
   * Flies the camera along `keys` with the player held, then hands it back to the player's eyes.
   * Hold-to-skip ends it early; either way `after` runs once.
   */
  private fly(keys: ConstructorParameters<typeof CameraPath>[0], seconds: number, after: () => void): void {
    const cam = this.camera;
    this.player.enabled = false;
    UIManager.showLetterbox(true);
    UIManager.setCrosshairVisible(false);
    this.scene.attach(cam);
    const path = new CameraPath(keys, { pace: 'keys' });
    const move = this.fx.tween({ duration: seconds, ease: ease.standard, update: (e) => path.apply(cam, e) });
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      move.cancel();
      end.cancel();
      skip.dispose();
      this.cinematic = null;
      this.player.rig.add(cam);
      cam.position.set(0, 0, 0);
      cam.fov = 65;
      cam.updateProjectionMatrix();
      this.player.enabled = true;
      UIManager.showLetterbox(false);
      UIManager.setCrosshairVisible(true);
      after();
    };
    const end = this.fx.after(seconds, finish);
    const skip = new HoldToSkip({ onSkip: finish });
    skip.show();
    this.cinematic = { skip, finish };
  }

  /** Ends whichever cinematic is playing, as holding to skip would. */
  skipCinematic(): void {
    this.cinematic?.finish();
  }

  /**
   * The first arrival: the camera comes down out of the canopy over the landing, with the road, the
   * crossing and the Heart on its hill laid out ahead, and settles into the player's eyes. It is the
   * level's map, shown once.
   */
  private playArrival(): void {
    gameState.setFlag('kethra_arrived');
    const eye = new THREE.Vector3(SPAWN.x, this.land.groundAt(SPAWN.x, SPAWN.z) + 1.7, SPAWN.z);
    const heart = new THREE.Vector3(HEART_AT.x, SITES.heart.y + 3, HEART_AT.z);
    if (motion.reduced) {
      this.fx.after(1.2, () => UIManager.showCaption(t('kethra.orion.arrive'), 4600));
      return;
    }
    this.namesItself = true;
    this.fly(
      [
        { position: new THREE.Vector3(8, 19, 82), target: new THREE.Vector3(0, 2, 10), fov: 52 },
        { position: new THREE.Vector3(5, 13, 66), target: new THREE.Vector3(0, 3, -8), fov: 56 },
        { position: new THREE.Vector3(1.5, 6, 51), target: heart, fov: 62 },
        { position: eye, target: new THREE.Vector3(0, eye.y - 0.2, 0), fov: 65 },
      ],
      8.5,
      () => {
        const card = CHAPTERS.find((c) => c.id === 'kethra')!;
        UIManager.showChapterCard({ eyebrow: `Level ${card.number}`, title: card.title, lines: [card.line] });
        this.fx.after(3.2, () => UIManager.showCaption(t('kethra.orion.arrive'), 4600));
      },
    );
  }

  /**
   * The Heart wakes: the wake runs out from it over the whole valley while the camera climbs from
   * the call-stone to look back down the stair, then returns to the player.
   */
  private playWake(): void {
    const cam = this.camera;
    const from = cam.getWorldPosition(new THREE.Vector3());
    const look = from.clone().add(cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(8));
    const y = SITES.heart.y;
    const heart = new THREE.Vector3(HEART_AT.x, y + 3.2, HEART_AT.z);
    this.kindling.heart.setAwake(true);
    motion.conductor.duck(11);
    bus.emit('player:shake', 0.3);
    AudioSystem.playLevelEnd();
    const front = this.fx.tween({ duration: 8.5, delay: 2.2, ease: ease.accelerate, update: (e) => (wake.radius = e * WAKE_REACH) });
    this.fx.to(this.state, 'pods', PODS.awake, { duration: 8, delay: 2.5, ease: ease.standard });
    const line = this.fx.after(3.4, () => UIManager.showCaption(t('kethra.orion.wake'), 4200));
    const settle = () => {
      front.cancel();
      line.cancel();
      wake.done();
      this.fx.to(this.state, 'pods', PODS.awake, { duration: 0.01 });
      UIManager.toast(t('kethra.rite.done'), 'learn');
      UIManager.showChapterCard({
        eyebrow: 'Level 2 complete',
        title: 'The Heart wakes',
        lines: ['Light runs in the roots and water climbs the stair again.', '+3 resonant crystal: enough to repair the Wren’s navigation and Deep Scanner.', `${Survey.line('kethra')}.`],
      });
    };
    if (motion.reduced) {
      this.fx.after(1.5, settle);
      return;
    }
    this.fly(
      [
        { position: from, target: look, fov: cam.fov },
        { position: new THREE.Vector3(5.5, y + 3.4, HEART_AT.z + 11), target: heart, fov: 56 },
        { position: new THREE.Vector3(-2, y + 8, HEART_AT.z + 3), target: new THREE.Vector3(0, y - 2, STAIR.zHead + 6), fov: 60 },
        { position: new THREE.Vector3(0, y + 10.5, STAIR.zHead - 3), target: new THREE.Vector3(0, 0, SITES.crossing.z), fov: 62 },
        { position: new THREE.Vector3(2.5, y + 8.5, STAIR.zHead + 5), target: new THREE.Vector3(POND.x * 0.25, 0.5, 22), fov: 64 },
      ],
      12,
      settle,
    );
  }

  // ------------------------------------------------------------------------------- frame

  update(dt: number, _elapsed: number): void {
    this.player.update(dt);
    // No prompts and no E while a cinematic has the player held.
    if (this.player.enabled) this.interaction.update(this.camera);
    else this.interaction.release();
    // Reaching the crossing shows the three signs: the roads are known from there without asking.
    if (!gameState.hasFlag('kethra_briefed') && Math.hypot(this.player.rig.position.x - SITES.crossing.x, this.player.rig.position.z - SITES.crossing.z) < 10) this.brief();

    const eye = this.camera.getWorldPosition(this.eye);
    const time = motion.ambientTime;
    const ambientDt = dt * motion.ambient;
    for (const robot of Object.values(this.robots)) {
      robot.group.visible = robot.group.position.distanceTo(eye) < DRAWN_WITHIN;
      robot.update(ambientDt, time, eye);
    }
    for (const id of Object.keys(STATIONS) as TaskId[]) {
      this.kindling.stations[id].anchor.visible = Math.hypot(STATIONS[id].x - eye.x, STATIONS[id].z - eye.z) < DRAWN_WITHIN;
    }
    this.applyState();
    this.flora.update(time, eye);
    this.kindling.update(ambientDt, time);
    this.water.update(time);
  }

  onResize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.fx.dispose();
    // Left in mid-flight (the pause menu's restart, or its way out): the flight's bars and its hidden
    // crosshair are not the next scene's to clear.
    if (this.cinematic) {
      this.cinematic.skip.dispose();
      UIManager.showLetterbox(false);
      UIManager.setCrosshairVisible(true);
    }
    PanelManager.close('task');
    for (const u of this.unsub) u();
    this.stopAmbient?.();
    this.stopMusic?.();
    this.interaction.clear();
    this.terrain.dispose();
    this.light.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    disposeSceneTextures(this.scene);
  }
}
