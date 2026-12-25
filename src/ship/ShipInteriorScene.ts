import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { displayFontsReady } from '../core/loadFonts';
import type { GameScene } from '../core/Engine';
import { PlayerController } from '../player/PlayerController';
import { InteractionSystem } from '../player/InteractionSystem';
import { UIManager } from '../ui/UIManager';
import { bus } from '../core/EventBus';
import { disposeSceneTextures, downscaleCanvasTextures } from '../core/disposeSceneTextures';
import { clearMemoTextures } from '../core/memoTexture';
import { getActiveEngine } from '../core/EngineRegistry';
import { GRADES, lerpGrade } from '../core/GradeGlowPass';
import type { GradeProfile } from '../core/GradeGlowPass';
import { getSharedEnvironment } from '../core/Environment';
import { loadPbr, pbrTexturesReady } from '../core/TextureLibrary';
import { AudioSystem } from '../audio/AudioSystem';
import { ShipSounds } from '../audio/shipSounds';
import type { InteriorCtx, StatusLight } from './interior/ctx';
import { ROOM_W, ROOM_D } from './interior/ctx';
import { buildFloor } from './interior/floor';
import { buildWalls, WALL_KIT_PIECES, wallPaintSteps } from './interior/walls';
import { buildCeiling } from './interior/ceiling';
import { buildStarfieldWindow } from './interior/starfieldWindow';
import { buildAftWall } from './interior/aftWall';
import type { AftWall } from './interior/aftWall';
import { buildShip, SHIP_KIT_PIECES } from './interior/shipBuild';
import type { BuiltZone, Ship } from './interior/shipBuild';
import { LOCKED_IDS } from './interior/shipLayout';
import type { ZoneId } from './interior/shipLayout';
import { REACH, ZoneSight } from './interior/zoneSight';
import { restUnseen } from './interior/restUnseen';
import { boxSmallParts } from './interior/lowDetail';
import { LowMerge } from './interior/lowMerge';
import type { MergeOwner } from './interior/lowMerge';
import { LightPool } from './interior/lightPool';
import { buildSpaceSky } from '../galaxy/spaceSky';
import type { SpaceSky } from '../galaxy/spaceSky';
import { buildConsole } from './interior/console';
import { buildSuspendedDisplay } from './interior/suspendedDisplay';
import { buildDetailProps, propPaintSteps } from './interior/props';
import { buildLighting } from './interior/lighting';
import { batchStaticGeometry } from './interior/batchStaticGeometry';
import { preloadKit } from './interior/kit';
import { mulberry32 } from '../core/rng';
import { buildInteriorColliders } from './interior/collision';
import { gameState } from '../core/GameState';
import { ShipPower, powerStageFor } from './interior/power';
import { buildThrottle } from './interior/throttle';
import type { Throttle } from './interior/throttle';
import { timed, timedAsync } from '../core/perfMarks';
import { ENGINE } from '../content/tuning';
import { motion } from '../motion';
import { inSteps } from '../core/prepare';
import type { Pacer, Steps } from '../core/prepare';

const _ledColour = new THREE.Color();

/** A repeatable pseudo-random number in [0, 1) for an integer slot. */
function hash01(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** Point lights kept in the Watch Room at the default tiers; see applyLightBudget. */
const POINT_LIGHT_BUDGET = 16;
const POINT_LIGHT_BUDGET_LOW = 8;
/** The lights that move between the lamps of the rest of the ship (lightPool.ts), and on the Performance tier. */
const POOL_LIGHTS = 6;
const POOL_LIGHTS_LOW = 4;
/** Performance tier: a separate part of the Watch Room's merged meshes no bigger than this (metres) is drawn as a box (lowDetail.ts). */
const LOW_PART_SIZE = 0.04;
/** The haze: the Watch Room's own, and the thinner one of the bigger rooms beyond it. */
const FOG_WATCH = 0.045;
const FOG_SHIP = 0.02;
/** The zones with glass to the outside: the sky is drawn while one of them is. */
const WINDOWED: ZoneId[] = ['turret', 'bridge', 'commons', 'staffRoom', 'medBay'];
const TURN = Math.PI * 2;
const _look = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _view = new THREE.Frustum();
const _viewMatrix = new THREE.Matrix4();

export class ShipInteriorScene implements GameScene {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.05, 500);
  player: PlayerController;
  interaction = new InteractionSystem();
  /**
   * Stable scene identity for the Playwright harnesses in tools/. They used to match on
   * `constructor.name`, which a production build mangles to a two-letter symbol — so every
   * tool waited out its timeout with no useful error against `vite preview`, and every
   * "all targets reachable" claim had only ever been checked against a dev build.
   */
  readonly kind = 'ShipInteriorScene';
  // Everything in this room that casts a shadow is static: the only animated *transforms* are the
  // two screen-sweep quads (console radar, suspended display), both MeshBasicMaterial overlays
  // with castShadow unset, and the one shadow-casting light (lighting.ts's key) only ripples its
  // intensity, which the depth map doesn't see. If a shadow-casting mesh or light ever starts
  // moving, either drop this flag or arm renderer.shadowMap.needsUpdate from its animation tick.
  readonly staticShadows = true;
  /** The first room of a session prepares behind the intro (or a loading bar): see GameScene.quickLights. */
  readonly quickLights = true;
  /** The hub: back aboard, the levels' caches are emptied (levelCaches.ts). */
  readonly releasesLevelCaches = true;
  /**
   * Per-frame hook for a director that lives outside the scene (ship/wake), which has to poll the
   * player's position and move the camera in its cinematics but is not owned by the room.
   * Driven from update(), so it stops with the engine while a panel is open rather than advancing
   * behind one.
   */
  onTick: ((dt: number, elapsed: number) => void) | null = null;

  /**
   * A standing per-frame job from outside the room, alongside whatever onTick is choreographing. Returns the call that removes it. Pauses with the engine, like onTick.
   */
  addFrameHook(hook: (elapsed: number, dt: number) => void): () => void {
    this.animated.push(hook);
    return () => {
      const i = this.animated.indexOf(hook);
      if (i >= 0) this.animated.splice(i, 1);
    };
  }

  private floorMeshes: THREE.Object3D[] = [];
  private consoleGlow: THREE.PointLight[] = [];
  private floorLedMats: THREE.MeshStandardMaterial[] = [];
  private starfield: THREE.Points | null = null;
  private emergencyLight: THREE.PointLight | null = null;
  private readonly ownLight = new Set<object>();
  /** Materials changed after the build (ctx.ts): never shared with another. */
  private readonly animatedMaterials = new Set<THREE.Material>();
  /** Ship power stage: emergency until the lights are restored (ship/wake animates the change). */
  readonly power = new ShipPower();
  /** The colour grade: the interior's with the power on, the blackout's without, and between them as the lights return. */
  readonly grade: GradeProfile = { ...GRADES.interior };
  /** The ShipPower.blackout that `grade` was last worked out for. */
  private gradedFor = 0;
  /** The drive throttle and its pod lamps: set dressing at the helm. */
  throttle!: Throttle;
  /** The desk nav chart texture. */
  deskChart: THREE.CanvasTexture | null = null;
  /** The centre console screen's live layer: the lighting fault it shows until Relink is solved. */
  navScreen: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  /** What the crosshair aims at to use the navigation console. */
  consoleTarget: THREE.Object3D | null = null;
  /** The Watch Room's aft wall and its doorway. */
  aft!: AftWall;
  /** The ship beyond the Watch Room: its zones, doors and fittings (interior/shipBuild.ts). */
  ship!: Ship;
  /** Which zones are in view from where the player stands; only those are drawn. */
  readonly sight = new ZoneSight();
  private pool!: LightPool;
  /** Everything of the Watch Room that is drawn, as one group: left undrawn when it is out of sight. */
  private readonly cabin = new THREE.Group();
  /**
   * The stars beyond the ship's glass; drawn only while a room with a window is. It moves with the
   * camera, so what the director hangs in it (Kethra) keeps its place among them.
   */
  readonly sky: SpaceSky = buildSpaceSky({ seed: 0x2b3 });
  /**
   * Runs once the room is built, before the engine compiles and warms it: the director (ship/wake)
   * adds what it draws here, so that is compiled behind the same cover and not in play.
   */
  onBuilt: ((pause: () => Promise<void>) => Promise<void> | void) | null = null;
  private statusLights: StatusLight[] = [];
  private animated: ((elapsed: number, dt: number) => void)[] = [];
  private noMerge = new Set<THREE.Object3D>();
  private unsubShake: (() => void) | null = null;
  private stopAmbient: (() => void) | null = null;
  // Seeded: the emergency light's random spike was the last thing making two runs of the same build
  // render differently, which is what a frame diff has to be able to rule out.
  private flickerSeed = mulberry32(0x3e07)() * 1000;

  constructor() {
    this.player = new PlayerController(this.camera, new THREE.Vector3(0, 1.7, 4));
  }

  /**
   * Starts the room's downloads before it is built: the kit pieces (fetched, parsed, their textures
   * decoded off the page's thread, all into kit.ts's cache) and the window frame's photo maps. Called
   * while the title screen waits, so the build that follows a click doesn't wait on the network.
   */
  static preload(): Promise<unknown> {
    loadPbr('metal_plate_02');
    // OFF-WATCH's cabinet is its own small chunk (DECISIONS D-55): fetched here, not in the first download.
    return Promise.all([preloadKit([...WALL_KIT_PIECES, ...SHIP_KIT_PIECES]), pbrTexturesReady(), import('./zones/arcadeCabinet')]);
  }

  private buildContext(pause: () => Promise<void>): InteriorCtx {
    return {
      scene: this.scene,
      pause,
      interaction: this.interaction,
      floorMeshes: this.floorMeshes,
      consoleGlow: this.consoleGlow,
      floorLedMats: this.floorLedMats,
      statusLights: this.statusLights,
      animated: this.animated,
      noMerge: this.noMerge,
      animatedMaterials: this.animatedMaterials,
      ownLight: this.ownLight,
      deskChart: null,
      consoleTarget: null,
      navScreen: null,
      setStarfield: (points) => {
        this.starfield = points;
      },
      setEmergencyLight: (light) => {
        this.emergencyLight = light;
      },
    };
  }

  async init(pacer?: Pacer): Promise<void> {
    // Wait for the display fonts: canvas textures drawn before they load bake in the fallback font.
    await displayFontsReady();
    this.scene.background = new THREE.Color(0x03040a);
    this.scene.environment = getSharedEnvironment();
    this.scene.environmentIntensity = 0.5;
    // Light haze so geometry beyond a few meters softens into the dark rather than cutting off
    // with a hard edge — the room is only 12 units deep, so density is kept low enough that the
    // console/airlock are still crisp from spawn.
    this.scene.fog = new THREE.FogExp2(0x05070c, FOG_WATCH);

    // The room is seconds of painting and geometry, made behind the opening while it plays
    // (GameFlow.bootIntro): every builder waits on this between its pieces, and a frame gets through.
    const pause = pacer?.pause ?? (async () => {});
    const ctx = this.buildContext(pause);
    const pieces: [string, () => void | Promise<void>][] = [
      ['ship:floor', () => buildFloor(ctx)],
      ['ship:ceiling', () => buildCeiling(ctx)],
      ['ship:starfieldWindow', () => buildStarfieldWindow(ctx)],
      [
        'ship:console',
        async () => {
          await buildConsole(ctx);
          this.deskChart = ctx.deskChart;
          this.navScreen = ctx.navScreen;
          this.consoleTarget = ctx.consoleTarget;
          this.throttle = buildThrottle(ctx);
        },
      ],
      ['ship:suspendedDisplay', () => buildSuspendedDisplay(ctx)],
      ['ship:lighting', () => buildLighting(ctx)],
    ];
    for (const [name, build] of pieces) {
      await timedAsync(name, async () => build());
      await pause();
    }
    await timedAsync('ship:paintAhead', async () => {
      await inSteps(wallPaintSteps(), pause);
      await inSteps(propPaintSteps(), pause);
    });
    // buildWalls/buildAftWall load real glTF kit pieces asynchronously and add their own independent
    // geometry — nothing else here reads what they produce, so they run concurrently.
    // batchStaticGeometry's merge pass below is documented (see its own header comment) to require every builder's geometry to already be in the scene; these three used to
    // be fired without an await, so the merge ran against whatever had already loaded by then
    // (next to nothing, since GLTFLoader fetches are async) and left the rest of the room's
    // geometry — the whole aft wall, both side walls, and every detail prop — streaming in afterward
    // as unbatched, unmerged individual draw calls, with each piece's load/parse/GPU-upload landing
    // as a hitch on whatever frame happened to be running when it resolved.
    // pbrTexturesReady: the window frame's metal maps (applyPbr in starfieldWindow.ts), in hand before
    // the engine's warm-up frame rather than landing mid-play.
    const pbrReady = timedAsync('ship:pbrTextures', () => pbrTexturesReady());
    await timedAsync('ship:props', () => buildDetailProps(ctx));
    await pause();
    await Promise.all([
      timedAsync('ship:walls', () => buildWalls(ctx)),
      timedAsync('ship:aftWall', async () => {
        this.aft = await buildAftWall(ctx);
      }),
      pbrReady,
    ]);
    for (const light of this.consoleGlow) light.intensity = 1.5;
    for (const mat of this.floorLedMats) mat.emissiveIntensity = 0.9;
    await pause();
    // Read colliders off the props *before* batching: the merge pass collapses every mesh sharing a
    // material into one geometry, so afterwards a per-mesh bounding box would span the whole room.
    const propColliders = timed('ship:colliders', () => buildInteriorColliders(ctx));
    await pause();
    this.instanceStatusLights();
    await timedAsync('ship:batch', () => batchStaticGeometry(ctx, pause, { shadows: getActiveEngine()?.willDrawShadows() !== false, surfaces: true }));
    await pause();
    // Every mesh outside ctx.noMerge is static by that set's own contract (ctx.ts): nothing moves it
    // after the build. Compose each one's local matrix once instead of on every frame; three.js
    // otherwise rebuilds all of them per frame, 3% of the main thread in a profile of this room
    // (docs/PERF_LOG.md, 2026-09-27). A parent that moves still carries its children along.
    this.scene.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh || this.noMerge.has(o)) return;
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
    // The Watch Room's drawn things into one group, so it can be left undrawn at once when it is
    // out of sight. Lights stay where they are: a light that stopped being drawn would change the
    // light count, and every shader in the ship is compiled for that count.
    this.cabin.name = 'cabin';
    for (const child of [...this.scene.children]) if (!(child as THREE.Light).isLight) this.cabin.add(child);
    this.scene.add(this.cabin);

    // The rest of the ship, built after the Watch Room's batching so each zone stays its own group.
    this.ship = await timedAsync('ship:zones', () => buildShip({ noMerge: this.noMerge, animated: ctx.animatedMaterials, ownLight: this.ownLight, pause }, this.floorLedMats));
    for (const z of Object.values(this.ship.zones)) {
      this.scene.add(z.group);
      if (z.detail) this.scene.add(z.detail);
    }
    for (const id of LOCKED_IDS) this.scene.add(this.ship.doorGroups[id]);
    this.scene.add(this.ship.autos.mesh);
    this.ship.autos.onMove = (_door, opening) => ShipSounds.doorSlide(opening);
    this.floorMeshes.push(...this.ship.floors);
    this.sky.group.visible = false;
    this.scene.add(this.sky.group);
    // Every lamp beyond the Watch Room is lit by this handful of lights, which follow the player.
    const low = getActiveEngine()?.getQualityTier() === 'low';
    this.pool = new LightPool(this.scene, this.ship.kit.fixtures, low ? POOL_LIGHTS_LOW : POOL_LIGHTS, this.ownLight);
    if (low) this.sight.reach = REACH.low;
    await pause();

    this.scene.add(this.player.rig);
    this.player.setFloorTargets(this.floorMeshes);
    // roomColliders() stays as the hand-authored backstop for the hull and the two pieces of
    // hardware with gameplay colliders; propColliders is everything the room's own geometry says
    // should be solid.
    this.player.setColliders([...this.roomColliders(), ...propColliders, ...this.ship.colliders]);
    for (const { shaft, yaw } of this.ship.ladders) {
      this.player.ladders.push(shaft);
      this.player.ladderYaw.set(shaft, yaw);
    }
    this.player.teleport(new THREE.Vector3(0, 1.7, 4), 0);
    // The deck is one sealed plane at y=0 with no pits, so this is a backstop against a physics
    // glitch rather than something reachable by walking.
    this.player.setRespawn(new THREE.Vector3(0, 1.7, 4), 0);
    this.player.fallResetY = -5;
    this.player.onFellOut = () => UIManager.toast('Recovered to the deck.');
    this.player.onFootstep = () => AudioSystem.playFootstep('metal');
    this.stopAmbient = AudioSystem.startAmbient(64, 0.035);
    this.player.onLand = (s) => AudioSystem.playLand(s);

    this.interaction.onPromptChange = (label) => UIManager.setPrompt(label);
    this.unsubShake = bus.on('player:shake', (amount: number) => this.player.addShake(amount));

    // The same memory budget the texture cache applies to the kits' file textures, extended to
    // this room's ~130 generated canvases (~170MB at full size) — the shared-VRAM tier's biggest
    // remaining texture population. Runs before the scene's first render, so full-size canvases
    // are never uploaded. (Module-cached canvases stay halved for the rest of the session if the
    // player later switches tiers by hand — same trade the kit cache makes, minus its refetch.)
    if (getActiveEngine()?.getQualityTier() === 'low') {
      await timedAsync('ship:downscaleCanvases', () => inSteps(downscaleCanvasTextures(this.scene, 1024), pause));
      await timedAsync('ship:lowDetail', () => inSteps(this.lowDetail(), pause));
    }
    await pause();

    this.applyLightBudget(getActiveEngine()?.getQualityTier() === 'low' ? POINT_LIGHT_BUDGET_LOW : POINT_LIGHT_BUDGET);
    // Apply the power stage from save flags (power.ts): emergency until navigation is restored.
    if (this.starfield) this.ownLight.add(this.starfield).add(this.starfield.material as THREE.Material);
    this.power.collect(this.scene, this.ownLight, this.floorLedMats);
    for (const follow of this.ship.kit.withLamps) this.power.follow(follow);
    this.power.apply(powerStageFor((f) => gameState.hasFlag(f)));
    this.gradeByPower();
    this.cullBySight();
    await pause();
    await this.onBuilt?.(pause);
    bus.emit('scene:ship_interior:ready');
  }

  /** Brings `grade` to where the ship's power is. True if that changed it. */
  private gradeByPower(): boolean {
    const { blackout } = this.power;
    if (blackout === this.gradedFor) return false;
    this.gradedFor = blackout;
    lerpGrade(GRADES.interior, GRADES.blackout, blackout, this.grade);
    return true;
  }

  /**
   * What hangs in the sky to one side of the ship (Kethra: approach/outlook.ts), drawn only while a zone with glass is
   * in sight that way: its bearing, as the player's yaw is measured, and how far it reaches to either side (radians).
   */
  hung: { readonly object: THREE.Object3D; readonly bearing: number; readonly reach: number } | null = null;

  /** Draws every zone, whatever is in view: for the tools that photograph the ship from outside it. */
  showAll = false;
  /** The Watch Room in place, all of it, wherever the player is and looks: it alone has lights that cast shadows (Engine.paintShadows). */
  showCasters(on: boolean): void {
    if (!on) {
      this.cullBySight();
      return;
    }
    this.cabin.visible = true;
    // On Performance most of the room is in meshes that hold only the parts in view.
    this.lowMerge?.update(null, _eye, 0, _view);
  }

  /** Where the camera was, and how wide it saw, when what is in sight was last worked out. */
  private readonly seenFrom = new THREE.Matrix4();
  private seenFov = 0;
  /** A cutscene has the camera: what is in sight is worked out after it has placed it, not before (update). */
  private seenLate = false;

  /** The Performance tier's merged meshes, once the room has been brought down to that tier. */
  private lowMerge: LowMerge | null = null;

  /**
   * Draws only what can be seen (interior/zoneSight.ts). The ship's zones meet at their doorways and
   * nowhere else, so from inside one another is in view only through a doorway in front of the
   * camera. Each zone is a few merged meshes spanning its whole room, which the renderer cannot
   * cull piece by piece: without this, standing anywhere draws the whole ship.
   */
  private cullBySight(): Set<ZoneId> {
    // Where the eye is and the way it faces, from the camera itself: a cinematic moves and turns it
    // without the player.
    const p = this.camera.getWorldPosition(_eye);
    this.seenFrom.copy(this.camera.matrixWorld);
    this.seenFov = this.camera.fov;
    // Looking nearly straight up or down (the wake, lying on the deck) it faces every way at once.
    this.camera.getWorldDirection(_look);
    const flat = Math.hypot(_look.x, _look.z);
    const half = flat < 0.5 ? Math.PI : Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect) / Math.max(0.6, flat);
    const { doors, autos } = this.ship;
    const yaw = Math.atan2(-_look.x, -_look.z);
    const seen = this.sight.update(p.x, p.y, p.z, yaw, half, (id) => (doors[id as keyof typeof doors]?.door ?? { openness: autos.openness(id) }).openness > 0);
    const all = this.showAll;
    if (this.lowMerge) {
      // The camera's view as it is now; the renderer works its own out only when it draws.
      _view.setFromProjectionMatrix(_viewMatrix.copy(this.camera.matrixWorld).invert().premultiply(this.camera.projectionMatrix));
      this.lowMerge.update(all ? null : this.sight, p, yaw, _view);
    }
    this.cabin.visible = all || seen.has('watch');
    for (const id of Object.keys(this.ship.zones) as BuiltZone[]) {
      const { group, detail, lod, zone } = this.ship.zones[id];
      group.visible = all || seen.has(id);
      // A room's small parts, only from near enough to make them out.
      if (detail) detail.visible = group.visible && (all || Math.hypot(Math.max(zone.x0 - p.x, 0, p.x - zone.x1), Math.max(zone.z0 - p.z, 0, p.z - zone.z1)) <= lod!.within);
    }
    for (const id of LOCKED_IDS) {
      const { low, high } = doors[id].portal;
      this.ship.doorGroups[id].visible = all || seen.has(low!) || seen.has(high!);
    }
    autos.show(all ? null : seen);
    this.sky.group.visible = all || WINDOWED.some((id) => seen.has(id));
    if (this.hung) {
      const { object, bearing, reach } = this.hung;
      const off = Math.atan2(Math.sin(bearing - yaw), Math.cos(bearing - yaw));
      // The bearings a zone is seen through are from the way the eye faces, as `off` is.
      const faces = ([from, to]: [number, number]) => [0, TURN, -TURN].some((turn) => off + turn - reach < to && off + turn + reach > from);
      object.visible = all || WINDOWED.some((id) => seen.has(id) && faces(this.sight.windows.get(id)!));
    }
    return seen;
  }

  /** Built for the Performance tier, or brought down to it since. */
  get lowered(): boolean {
    return this.lowMerge !== null;
  }

  /** The lights adaptToTier takes away: the engine makes the programs without them first (Engine.refit). */
  lightsToDrop(): THREE.Light[] {
    return [...this.lightsOverBudget(POINT_LIGHT_BUDGET_LOW), ...this.pool.lights.slice(POOL_LIGHTS_LOW)];
  }

  /**
   * The start-up benchmark, the governor in play or the player can lower the tier after this room was
   * built for a higher one; this brings the room down to the Performance tier's own budget (8 lights,
   * halved canvases, small parts as boxes) too, and back up from there unless it was `forGood`. In steps,
   * with the room not fit to be drawn between them.
   */
  *adaptToTier(tier: 'low' | 'medium' | 'high', forGood = false): Generator<void, void> {
    if (tier !== 'low') return yield* this.raise();
    if (this.lowered) return;
    const { consoleGlow, emergencyLight } = this;
    const dropped = this.lightsOverBudget(POINT_LIGHT_BUDGET_LOW).map((light) => ({ light, parent: light.parent! }));
    this.applyLightBudget(POINT_LIGHT_BUDGET_LOW);
    const idle = this.pool.shrink(POOL_LIGHTS_LOW);
    this.sight.reach = REACH.low;
    if (!forGood) {
      this.undo = [
        () => {
          for (const { light, parent } of dropped) parent.add(light);
          this.consoleGlow = consoleGlow;
          this.emergencyLight = emergencyLight;
          this.pool.grow(this.scene, idle);
          this.sight.reach = REACH.full;
        },
      ];
    }
    yield;
    yield* downscaleCanvasTextures(this.scene, 1024, this.undo);
    yield* this.lowDetail();
  }

  private undo: (() => void)[] | undefined;

  get raisable(): boolean {
    return this.lowered && this.undo !== undefined;
  }

  private *raise(): Steps<void> {
    if (!this.raisable) return;
    for (const back of this.undo!.reverse()) {
      back();
      yield;
    }
    this.undo = undefined;
    this.lowMerge = null;
  }

  /**
   * Performance tier: the small separate parts of the Watch Room's merged meshes each drawn as a
   * box (lowDetail.ts), then the whole ship's static meshes merged by material, each drawn only
   * where it is in view (lowMerge.ts).
   */
  private *lowDetail(): Steps<void> {
    if (this.lowMerge) return;
    const meshes: THREE.Mesh[] = [];
    this.cabin.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !this.noMerge.has(mesh) && !(mesh as THREE.InstancedMesh).isInstancedMesh) meshes.push(mesh);
    });
    for (const mesh of meshes) {
      yield;
      const { geometry } = mesh;
      const simpler = boxSmallParts(geometry, LOW_PART_SIZE);
      if (!simpler) continue;
      geometry.dispose();
      mesh.geometry = simpler;
      this.undo?.push(() => {
        simpler.dispose();
        mesh.geometry = geometry;
      });
    }
    const owners: MergeOwner[] = [{ zones: ['watch'], root: this.cabin }];
    for (const id of Object.keys(this.ship.zones) as BuiltZone[]) {
      const { group, detail, lod } = this.ship.zones[id];
      owners.push({ zones: [id], root: group });
      if (detail) owners.push({ zones: [id], root: detail, within: lod!.within });
    }
    for (const id of LOCKED_IDS) {
      const { low, high } = this.ship.doors[id].portal;
      owners.push({ zones: [low!, high!], root: this.ship.doorGroups[id] });
    }
    this.lowMerge = yield* LowMerge.steps(owners, this.noMerge, new Set(this.floorMeshes), this.animatedMaterials, this.ownLight, getActiveEngine()?.willDrawShadows() !== false, this.undo);
    this.scene.add(this.lowMerge.group);
  }

  /**
   * Keeps only the strongest point lights. three.js writes every point light into every lit shader
   * as an unrolled block of code, so the room's 41 lights made each of its ~93 shader programs
   * very long, and the first load on a fresh browser spent over a minute compiling them (measured:
   * 65 s to the intro on this project's dev PC). The 25 weakest lights are small glows whose
   * fixtures already glow on their own; dropping them left the room within 2/255 per pixel of the
   * original across five views (docs/PERF_LOG.md) and halved that load. Scored by intensity times
   * reach squared, which is roughly how much of the room each light can touch.
   */
  private applyLightBudget(max: number): void {
    for (const l of this.lightsOverBudget(max)) {
      l.removeFromParent();
      this.consoleGlow = this.consoleGlow.filter((c) => c !== l);
      if (this.emergencyLight === l) this.emergencyLight = null;
    }
  }

  private lightsOverBudget(max: number): THREE.PointLight[] {
    const lights: THREE.PointLight[] = [];
    this.scene.traverse((o) => {
      // The pool's lights serve the rest of the ship, and are not this room's budget to drop.
      if ((o as THREE.PointLight).isPointLight && !this.pool.lights.includes(o as THREE.PointLight)) lights.push(o as THREE.PointLight);
    });
    // As the room was built (the first time this is asked), whatever the ship's power has made of them since.
    const reach = (l: THREE.PointLight): number => (l.userData.reach ??= l.intensity * l.distance * l.distance);
    lights.sort((a, b) => reach(b) - reach(a));
    return lights.slice(max);
  }

  /**
   * Merges the status LED meshes into one unlit mesh with a colour per vertex, instead of one draw
   * call per LED. A blink rewrites only that LED's vertex range, and only when it flips.
   */
  private instanceStatusLights(): void {
    if (!this.statusLights.length) return;
    const parts: THREE.BufferGeometry[] = [];
    let offset = 0;
    for (const s of this.statusLights) {
      s.mesh.updateWorldMatrix(true, false);
      let g = s.mesh.geometry.clone();
      if (g.index) g = g.toNonIndexed();
      for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
      g.applyMatrix4(s.mesh.matrixWorld);
      const count = g.getAttribute('position').count;
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      parts.push(g);
      const base = s.material.emissive.clone();
      this.blinkers.push({ start: offset, count, base, phase: s.phase, onIntensity: s.onIntensity, on: null });
      offset += count;
      s.mesh.removeFromParent();
    }
    const geo = mergeGeometries(parts, false)!;
    for (const g of parts) g.dispose();
    this.ledColours = geo.getAttribute('color') as THREE.BufferAttribute;
    const sheet = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
    sheet.name = 'status-leds';
    this.noMerge.add(sheet);
    this.scene.add(sheet);
    this.statusLights.length = 0;
  }
  private blinkers: { start: number; count: number; base: THREE.Color; phase: number; onIntensity: number; on: boolean | null }[] = [];
  private ledColours: THREE.BufferAttribute | null = null;

  private roomColliders(): THREE.Box3[] {
    const inset = 0.4;
    return [
      // The aft wall (+Z), round its doorway.
      ...this.aft.colliders,
      // Console wall (-Z)
      new THREE.Box3(new THREE.Vector3(-ROOM_W / 2, 0, -ROOM_D / 2), new THREE.Vector3(ROOM_W / 2, 3, -ROOM_D / 2 + 0.5)),
      new THREE.Box3(new THREE.Vector3(-ROOM_W / 2 - 1, 0, -ROOM_D / 2), new THREE.Vector3(-ROOM_W / 2 + inset, 3, ROOM_D / 2)),
      new THREE.Box3(new THREE.Vector3(ROOM_W / 2 - inset, 0, -ROOM_D / 2), new THREE.Vector3(ROOM_W / 2 + 1, 3, ROOM_D / 2)),
      // Console housing (3.0 x 1.1 x 0.7 centered 0, 0.55, -4.8 — DESK_Z in console.ts, -3.6 scaled
      // by the room rebuild's 4/3)
      new THREE.Box3(new THREE.Vector3(-1.5, 0, -5.15), new THREE.Vector3(1.5, 1.2, -4.45)),
      // Repair station (0.7 x 1.4 x 0.5 centered ROOM_W/2-0.5, 0.7, 2.933 — 2.2 scaled by 4/3)
      new THREE.Box3(new THREE.Vector3(ROOM_W / 2 - 0.85, 0, 2.683), new THREE.Vector3(ROOM_W / 2 - 0.15, 1.4, 3.183)),
    ];
  }

  /**
   * The look prompt on arrival, as the levels do: init runs while the intro is still on screen
   * (GameFlow prepares the Wren behind it).
   */
  onEnter(): void {
    UIManager.setLookPromptEnabled(true);
  }

  /**
   * The engines run on whether or not their rooms are in sight, and shake the view of someone in one of
   * them: a few slow waves (3 to 8 a second) a few millimetres high, stronger nearer the drive, with
   * each stroke and as the pressure stack opens (ENGINE.RUMBLE). Nothing under reduced motion.
   */
  private runEngines(dt: number): void {
    const { port, stbd } = this.ship.engines;
    port.advance(dt);
    stbd.advance(dt);
    const { rumble, rig } = this.player;
    const here = this.sight.here === 'portEngine' ? port : this.sight.here === 'stbdEngine' ? stbd : null;
    const force = here && !motion.reduced ? here.rumble(rig.position.x, rig.position.z) * PlayerController.shake : 0;
    if (force <= 0) {
      rumble.x = rumble.y = rumble.roll = 0;
      return;
    }
    const T = here!.clock.seconds * Math.PI * 2;
    rumble.x = ENGINE.RUMBLE.MOVE * force * (0.6 * Math.sin(T * 3.1) + 0.4 * Math.sin(T * 5.7 + 1.3));
    rumble.y = ENGINE.RUMBLE.MOVE * force * (0.6 * Math.sin(T * 4.3 + 0.7) + 0.4 * Math.sin(T * 7.3 + 2.1));
    rumble.roll = THREE.MathUtils.degToRad(ENGINE.RUMBLE.ROLL) * force * Math.sin(T * 3.6 + 0.4);
  }

  /** Whether what is out of sight has been told to stand still (restUnseen). */
  private resting = false;
  /** Status lights that have flipped since the card was last given their colours. */
  private readonly unsent = new Set<number>();

  update(dt: number, elapsed: number): void {
    if (!this.resting) {
      this.resting = true;
      this.scene.updateMatrixWorld(true);
      restUnseen(this.cabin);
      for (const { group, detail } of Object.values(this.ship.zones)) for (const part of [group, detail]) if (part) restUnseen(part);
      const colours = this.ledColours;
      colours?.onUpload(() => {
        colours.clearUpdateRanges();
        this.unsent.clear();
      });
    }
    this.runEngines(dt);
    this.player.update(dt);
    // No interaction prompts while a scripted pose has the player disabled, or while they are settled in a seat.
    if (this.player.enabled && !this.player.held) this.interaction.update(this.camera);
    if (this.starfield) this.starfield.rotation.y += dt * 0.0015;
    if (this.emergencyLight) {
      // A spike in about one in eight 1/6 s slots. Decided per time slot, not per frame, so the
      // flicker rate is the same at any frame rate; seeded so frame diffs stay stable.
      const slot = Math.floor(elapsed * 6);
      const spike = hash01(slot + this.flickerSeed) < 0.12 ? 0.4 : 0;
      this.emergencyLight.intensity = 1.1 + Math.sin(elapsed * 3.1) * 0.2 + spike;
    }
    let flipped = false;
    for (const b of this.blinkers) {
      const on = Math.sin(elapsed * 5 + b.phase) > 0.4;
      if (on === b.on) continue;
      b.on = on;
      _ledColour.copy(b.base).multiplyScalar(on ? b.onIntensity : 0.15);
      const { r: red, g: green, b: blue } = _ledColour;
      const colours = this.ledColours!.array;
      for (let k = b.start * 3, end = (b.start + b.count) * 3; k < end; k += 3) {
        colours[k] = red;
        colours[k + 1] = green;
        colours[k + 2] = blue;
      }
      flipped = true;
      // Only the corners of the lights that flipped go to the card, when next it draws them: two or so do on most
      // frames, and all of them together are 160 KB.
      if (this.unsent.has(b.start)) continue;
      this.unsent.add(b.start);
      this.ledColours!.addUpdateRange(b.start * 3, b.count * 3);
    }
    if (flipped) this.ledColours!.needsUpdate = true;
    for (const tick of this.animated) tick(elapsed, dt);
    for (const id of LOCKED_IDS) this.ship.doors[id].door.update(dt);
    this.ship.autos.update(dt, this.player);
    const late = this.seenLate;
    // While a cutscene has the camera it is still where the last frame's end found it.
    const seen = late ? this.sight.visible : this.cullBySight();
    for (const z of Object.values(this.ship.zones)) if (z.group.visible) for (const tick of z.ticks) tick(dt, elapsed);
    const eye = this.player.rig.position;
    if (this.gradeByPower()) getActiveEngine()?.setGrade(this.grade);
    this.pool.gain = this.power.lamps;
    this.pool.backup = this.power.blackout;
    this.pool.update(dt, eye.x, 1.7, eye.z, seen);
    // The haze thins on the way out of the Watch Room: the rooms beyond are several times its length.
    const fog = this.scene.fog as THREE.FogExp2;
    fog.density = THREE.MathUtils.damp(fog.density, this.sight.here === 'watch' ? FOG_WATCH : FOG_SHIP, 2.5, dt);
    if (this.sky.group.visible) this.sky.update(this.camera);
    this.onTick?.(dt, elapsed);
    // A cutscene places the camera just now. What is in its view, and the sky round it, are found from where it
    // is: else on a cut, or a quick turn, what comes into view is missing for a frame, and the stars trail
    // behind the eye.
    this.camera.updateWorldMatrix(true, false);
    this.seenLate = this.camera.fov !== this.seenFov || !this.camera.matrixWorld.equals(this.seenFrom);
    if (!late && !this.seenLate) return;
    this.cullBySight();
    if (this.sky.group.visible) this.sky.update(this.camera);
  }

  onResize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  leave(): void {
    this.unsubShake?.();
    this.stopAmbient?.();
    this.interaction.clear();
    this.animated.length = 0;
  }

  dispose(): void {
    this.leave();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    disposeSceneTextures(this.scene);
    clearMemoTextures();
  }
}
