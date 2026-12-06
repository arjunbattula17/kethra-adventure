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
import { getSharedEnvironment } from '../core/Environment';
import { loadPbr, pbrTexturesReady } from '../core/TextureLibrary';
import { AudioSystem } from '../audio/AudioSystem';
import type { InteriorCtx, StatusLight } from './interior/ctx';
import { ROOM_W, ROOM_D } from './interior/ctx';
import { buildFloor } from './interior/floor';
import { buildWalls, WALL_KIT_PIECES } from './interior/walls';
import { buildCeiling } from './interior/ceiling';
import { buildStarfieldWindow } from './interior/starfieldWindow';
import { buildAftWall } from './interior/aftWall';
import type { AftWall } from './interior/aftWall';
import { buildGunnerRoom, buildPilotRoom, ROOM_KIT_PIECES } from './interior/sideRooms';
import type { GunnerRoom, PilotRoom } from './interior/sideRooms';
import { AFT_WALL, DOOR, DOORS, spaceAt } from './interior/layout';
import type { RoomId } from './interior/layout';
import { buildSpaceSky } from '../galaxy/spaceSky';
import type { SpaceSky } from '../galaxy/spaceSky';
import { buildConsole } from './interior/console';
import { buildSuspendedDisplay } from './interior/suspendedDisplay';
import { buildDetailProps } from './interior/props';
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
import type { Pacer } from '../core/prepare';

const _ledColour = new THREE.Color();

/** A repeatable pseudo-random number in [0, 1) for an integer slot. */
function hash01(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** Point lights kept in the room at the default tiers; see applyLightBudget. */
const POINT_LIGHT_BUDGET = 16;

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
  /** Ship power stage: emergency until the lights are restored (ship/wake animates the change). */
  readonly power = new ShipPower();
  /** The drive throttle and its pod lamps: set dressing at the helm. */
  throttle!: Throttle;
  /** The desk nav chart texture. */
  deskChart: THREE.CanvasTexture | null = null;
  /** The centre console screen's live layer: the lighting fault it shows until Relink is solved. */
  navScreen: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  /** What the crosshair aims at to use the navigation console. */
  consoleTarget: THREE.Object3D | null = null;
  /** The aft wall's two doors and their hotwire boxes. */
  aft!: AftWall;
  /** The two rooms behind the aft wall. Each is drawn only once its door has started to open. */
  rooms!: { gunner: GunnerRoom; pilot: PilotRoom };
  /** Everything of the cabin that is drawn, as one group: left undrawn from the gunner's seat. */
  private readonly cabin = new THREE.Group();
  /** The stars beyond the side rooms' glass; drawn only while a side room is. */
  private sky: SpaceSky | null = null;
  /**
   * Runs once the room is built, before the engine compiles and warms it: the director (ship/wake)
   * adds what it draws here, so that is compiled behind the same cover and not in play.
   */
  onBuilt: (() => Promise<void> | void) | null = null;
  private statusLights: StatusLight[] = [];
  private animated: ((elapsed: number, dt: number) => void)[] = [];
  private noMerge = new Set<THREE.Object3D>();
  private unsubShake: (() => void) | null = null;
  private stopAmbient: (() => void) | null = null;
  private stopMusic: (() => void) | null = null;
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
    return Promise.all([preloadKit([...WALL_KIT_PIECES, ...ROOM_KIT_PIECES]), pbrTexturesReady()]);
  }

  private buildContext(): InteriorCtx {
    return {
      scene: this.scene,
      interaction: this.interaction,
      floorMeshes: this.floorMeshes,
      consoleGlow: this.consoleGlow,
      floorLedMats: this.floorLedMats,
      statusLights: this.statusLights,
      animated: this.animated,
      noMerge: this.noMerge,
      animatedMaterials: new Set(),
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
    this.scene.fog = new THREE.FogExp2(0x05070c, 0.045);

    const ctx = this.buildContext();
    // Each builder is 80-220 ms of painting and geometry on an Intel UHD laptop; a frame gets through
    // between them when this runs behind the intro (GameFlow.bootIntro).
    const pieces: [string, () => void][] = [
      ['ship:floor', () => buildFloor(ctx)],
      ['ship:ceiling', () => buildCeiling(ctx)],
      ['ship:starfieldWindow', () => buildStarfieldWindow(ctx)],
      [
        'ship:console',
        () => {
          buildConsole(ctx);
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
      timed(name, build);
      await pacer?.tick();
    }
    // buildWalls/buildAftWall/buildDetailProps each load real glTF kit pieces asynchronously and
    // add their own independent geometry — nothing else here reads what they produce, so they run
    // concurrently. batchStaticGeometry's merge pass below is documented (see its own header
    // comment) to require every builder's geometry to already be in the scene; these three used to
    // be fired without an await, so the merge ran against whatever had already loaded by then
    // (next to nothing, since GLTFLoader fetches are async) and left the rest of the room's
    // geometry — the whole aft wall, both side walls, and every detail prop — streaming in afterward
    // as unbatched, unmerged individual draw calls, with each piece's load/parse/GPU-upload landing
    // as a hitch on whatever frame happened to be running when it resolved.
    // pbrTexturesReady: the window frame's metal maps (applyPbr in starfieldWindow.ts), in hand before
    // the engine's warm-up frame rather than landing mid-play.
    await Promise.all([
      timedAsync('ship:walls', () => buildWalls(ctx)),
      timedAsync('ship:aftWall', async () => {
        this.aft = await buildAftWall(ctx);
      }),
      timedAsync('ship:props', () => buildDetailProps(ctx)),
      timedAsync('ship:pbrTextures', () => pbrTexturesReady()),
    ]);
    for (const light of this.consoleGlow) light.intensity = 1.5;
    for (const mat of this.floorLedMats) mat.emissiveIntensity = 0.9;
    await pacer?.tick();
    // Read colliders off the props *before* batching: the merge pass collapses every mesh sharing a
    // material into one geometry, so afterwards a per-mesh bounding box would span the whole room.
    const propColliders = timed('ship:colliders', () => buildInteriorColliders(ctx));
    this.instanceStatusLights();
    // In one piece (~230 ms on an Intel UHD laptop): the room builds while the intro's opening shot
    // holds still, or behind the loading screen, and yielding here cost those waits ~300 ms more.
    await timedAsync('ship:batch', () => batchStaticGeometry(ctx, undefined, { shadows: getActiveEngine()?.willDrawShadows() !== false, surfaces: true }));
    await pacer?.tick();
    // Every mesh outside ctx.noMerge is static by that set's own contract (ctx.ts): nothing moves it
    // after the build. Compose each one's local matrix once instead of on every frame; three.js
    // otherwise rebuilds all of them per frame, 3% of the main thread in a profile of this room
    // (docs/PERF_LOG.md, 2026-09-27). A parent that moves still carries its children along.
    this.scene.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh || this.noMerge.has(o)) return;
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
    // The cabin's drawn things into one group, so the view from the gunner's seat can leave all of it
    // undrawn at once. Lights stay where they are: a light that stopped being drawn would change the
    // light count, and every shader in the ship is compiled for that count.
    this.cabin.name = 'cabin';
    for (const child of [...this.scene.children]) if (!(child as THREE.Light).isLight) this.cabin.add(child);
    this.scene.add(this.cabin);

    // The two rooms behind the aft wall, built after the cabin's batching so each stays its own group.
    const shadows = getActiveEngine()?.willDrawShadows() !== false;
    const [gunner, pilot] = await timedAsync('ship:sideRooms', () =>
      Promise.all([buildGunnerRoom(this.noMerge, ctx.animatedMaterials, this.ownLight, shadows), buildPilotRoom(this.noMerge, ctx.animatedMaterials, this.ownLight, shadows)]),
    );
    this.rooms = { gunner, pilot };
    // The turret's aim turns its seat and barrels (sideRooms.ts) and, here, the view: the player sits
    // in it with their own control off, so the camera goes where the turret points.
    const turret = this.rooms.gunner.mount;
    const turnTurret = turret.aim;
    turret.camera = this.camera;
    turret.aim = (yaw, pitch) => {
      turnTurret(yaw, pitch);
      this.player.yaw = turret.ahead - yaw;
      this.player.pitch = pitch;
      this.player.rig.rotation.set(0, this.player.yaw, 0);
      this.camera.rotation.set(pitch, 0, 0);
    };
    for (const room of [gunner, pilot]) {
      room.group.visible = false;
      this.scene.add(room.group, room.light);
      this.floorMeshes.push(room.floor);
    }
    this.sky = buildSpaceSky({ seed: 0x2b3 });
    this.sky.group.visible = false;
    this.scene.add(this.sky.group);
    for (const id of ['A', 'B'] as const) this.aft.doors[id].door.onStartOpening = () => this.setRoomShown(DOORS[id].room, true);
    await pacer?.tick();

    this.scene.add(this.player.rig);
    this.player.setFloorTargets(this.floorMeshes);
    // roomColliders() stays as the hand-authored backstop for the hull and the two pieces of
    // hardware with gameplay colliders; propColliders is everything the room's own geometry says
    // should be solid.
    this.player.setColliders([...this.roomColliders(), ...propColliders, ...gunner.colliders, ...pilot.colliders]);
    this.player.teleport(new THREE.Vector3(0, 1.7, 4), 0);
    // The deck is one sealed plane at y=0 with no pits, so this is a backstop against a physics
    // glitch rather than something reachable by walking.
    this.player.setRespawn(new THREE.Vector3(0, 1.7, 4), 0);
    this.player.fallResetY = -5;
    this.player.onFellOut = () => UIManager.toast('Recovered to the deck.');
    this.player.onFootstep = () => AudioSystem.playFootstep('metal');
    this.stopAmbient = AudioSystem.startAmbient(64, 0.035);
    this.stopMusic = AudioSystem.startMusic('wren');
    this.player.onLand = (s) => AudioSystem.playLand(s);

    this.interaction.onPromptChange = (label) => UIManager.setPrompt(label);
    this.unsubShake = bus.on('player:shake', (amount: number) => this.player.addShake(amount));

    // The same memory budget the texture cache applies to the kits' file textures, extended to
    // this room's ~130 generated canvases (~170MB at full size) — the shared-VRAM tier's biggest
    // remaining texture population. Runs before the scene's first render, so full-size canvases
    // are never uploaded. (Module-cached canvases stay halved for the rest of the session if the
    // player later switches tiers by hand — same trade the kit cache makes, minus its refetch.)
    if (getActiveEngine()?.getQualityTier() === 'low') timed('ship:downscaleCanvases', () => downscaleCanvasTextures(this.scene, 1024));

    this.applyLightBudget(getActiveEngine()?.getQualityTier() === 'low' ? 8 : POINT_LIGHT_BUDGET);
    // Apply the power stage from save flags (power.ts): emergency until navigation is restored.
    if (this.starfield) this.ownLight.add(this.starfield).add(this.starfield.material as THREE.Material);
    this.power.collect(this.scene, this.ownLight, this.floorLedMats);
    this.power.apply(powerStageFor((f) => gameState.hasFlag(f)));
    await this.onBuilt?.();
    bus.emit('scene:ship_interior:ready');
  }

  /** Lets a side room be drawn, or not. Its door calls this as it starts to open. */
  setRoomShown(id: RoomId, shown: boolean): void {
    this.roomOpen[id] = shown;
    this.cullBySight();
  }

  /** Lets the cabin be drawn, or not: from the gunner's seat only the turret bay and the sky are in view. */
  setCabinShown(shown: boolean): void {
    this.cabinWanted = shown;
    this.cullBySight();
  }

  private roomOpen: Record<RoomId, boolean> = { gunner: false, pilot: false };
  private cabinWanted = true;

  /**
   * Draws only what can be seen. The cabin and the two rooms meet at two doorways and nowhere else,
   * so from inside one space another is in view only through a doorway, and only when that doorway
   * is in front of the camera. Each space is a few merged meshes spanning its whole room, which the
   * renderer cannot cull piece by piece: without this, standing in a side room draws the whole
   * cabin behind the player's back (docs/PERF_LOG.md, 2026-12-05).
   */
  private cullBySight(): void {
    const p = this.player.rig.position;
    const here = spaceAt(p.x, p.z);
    const yaw = this.player.yaw;
    // Half the camera's horizontal field of view, and a margin for the doorway's own width in view.
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect) + 0.2;
    const zMid = (AFT_WALL.face + AFT_WALL.back) / 2;
    const sees = (doorX: number): boolean => {
      // In view if the middle or either jamb of the doorway is within the field of view, or it is close.
      for (const dx of [-DOOR.half, 0, DOOR.half]) {
        const x = doorX + dx - p.x;
        const z = zMid - p.z;
        if (Math.hypot(x, z) < 1.6) return true;
        const off = Math.atan2(-x, -z) - yaw;
        if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < half) return true;
      }
      return false;
    };
    const inCabin = here === 'cabin' || here === null;
    let anyRoom = false;
    let cabin = inCabin || here === 'A' || here === 'B';
    for (const id of ['A', 'B'] as const) {
      const room = DOORS[id].room;
      const inThis = here === room || here === id;
      const seen = sees(DOORS[id].x);
      // A room is drawn from inside it, and from the cabin when its open doorway is in view; never
      // from the other room, which shares no doorway with it.
      const shown = this.roomOpen[room] && (inThis || (inCabin && seen));
      this.rooms[room].group.visible = shown;
      anyRoom ||= shown;
      if (here === room && seen) cabin = true;
    }
    this.cabin.visible = this.cabinWanted && cabin;
    if (this.sky) this.sky.group.visible = anyRoom;
  }

  /**
   * The start-up benchmark can lower the tier after this room was built for a higher one; this
   * brings the room down to the Performance tier's own budget (8 lights, halved canvases) too.
   */
  adaptToTier(tier: 'low' | 'medium' | 'high'): void {
    if (tier !== 'low') return;
    this.applyLightBudget(8);
    downscaleCanvasTextures(this.scene, 1024);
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
    const lights: THREE.PointLight[] = [];
    this.scene.traverse((o) => {
      // The side rooms' lights are dark until their doors open, and are not the budget's to drop.
      if ((o as THREE.PointLight).isPointLight && o !== this.rooms.gunner.light && o !== this.rooms.pilot.light) lights.push(o as THREE.PointLight);
    });
    const reach = (l: THREE.PointLight) => l.intensity * l.distance * l.distance;
    lights.sort((a, b) => reach(b) - reach(a));
    for (const l of lights.slice(max)) {
      l.removeFromParent();
      this.consoleGlow = this.consoleGlow.filter((c) => c !== l);
      if (this.emergencyLight === l) this.emergencyLight = null;
    }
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
      // The aft wall (+Z), round its two doorways, with the doors themselves while they are shut.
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

  update(dt: number, elapsed: number): void {
    this.player.update(dt);
    // No interaction prompts while a scripted pose has the player disabled.
    if (this.player.enabled) this.interaction.update(this.camera);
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
      for (let v = b.start; v < b.start + b.count; v++) this.ledColours!.setXYZ(v, _ledColour.r, _ledColour.g, _ledColour.b);
      flipped = true;
    }
    if (flipped) this.ledColours!.needsUpdate = true;
    for (const tick of this.animated) tick(elapsed, dt);
    for (const id of ['A', 'B'] as const) {
      const { door } = this.aft.doors[id];
      door.update(dt);
      // A room's light comes up with its door, so it spills into the cabin as the leaf slides.
      const room = this.rooms[DOORS[id].room];
      room.light.intensity = room.lightBase * door.openness;
      if (room.group.visible) room.update(dt, elapsed);
    }
    this.cullBySight();
    if (this.sky?.group.visible) this.sky.update(this.camera);
    this.onTick?.(dt, elapsed);
  }

  onResize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.unsubShake?.();
    this.stopAmbient?.();
    this.stopMusic?.();
    this.interaction.clear();
    this.animated.length = 0;
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    disposeSceneTextures(this.scene);
    clearMemoTextures();
  }
}
