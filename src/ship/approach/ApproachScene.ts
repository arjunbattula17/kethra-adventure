import * as THREE from 'three';
import { APPROACH, THEME_STATS } from '../../content/tuning';
import { BINDINGS } from '../../content/controls';
import type { StringKey } from '../../content/strings';
import type { GameScene } from '../../core/Engine';
import { getActiveEngine } from '../../core/EngineRegistry';
import { gameState } from '../../core/GameState';
import { GRADES } from '../../core/GradeGlowPass';
import { InputManager } from '../../core/InputManager';
import type { Pacer } from '../../core/prepare';
import { mulberry32 } from '../../core/rng';
import { CinemaSounds } from '../../audio/cinemaSounds';
import { ShipSounds } from '../../audio/shipSounds';
import type { Thrusters } from '../../audio/shipSounds';
import { Music } from '../../audio/Music';
import { registerMiniGame, registerSolver } from '../../debug/hooks';
import { planetTexture, planetTexturesReady } from '../../galaxy/planetShader';
import { PLACED_VERTEX, rockMaterial, rockTextures } from '../../galaxy/title/asteroids';
import type { RockShape } from '../../galaxy/title/asteroids';
import { bakeDetailNoise } from '../../galaxy/title/bake';
import { buildHeroPlanet } from '../../galaxy/title/heroPlanet';
import type { HeroPlanet } from '../../galaxy/title/heroPlanet';
import { buildTitleShip } from '../../galaxy/title/titleShip';
import type { TitleShip } from '../../galaxy/title/titleShip';
import { buildTitleSky } from '../../galaxy/title/titleSky';
import type { TitleSky } from '../../galaxy/title/titleSky';
import { CameraRig } from '../../cinema/cameraRig';
import { Flares } from '../../cinema/flares';
import { fitFov } from '../../cinema/lens';
import { CINE } from '../../cinema/grades';
import { ScreenStage } from '../../cinema/screenStage';
import { Star, WORLD_EDGE } from '../../cinema/star';
import { decay, range, smooth } from '../../cinema/timing';
import { damp, ease, motion } from '../../motion';
import { PlayerController } from '../../player/PlayerController';
import { ControlsPanel } from '../../ui/ControlsPanel';
import { PanelManager } from '../../ui/PanelManager';
import { UIManager } from '../../ui/UIManager';
import { orionSays } from '../../ui/orion';
import { ApproachHud } from './hud';
import { Motes, RockBatch, unitRock } from './rocks';
import { ApproachSim } from './sim';
import type { PilotInput, SimEvent } from './sim';

/**
 * Approach, as the pilot sees it (DECISIONS D-59): the Wren from behind and a little above, flown by hand
 * through the rocks to Kethra. The rules are in sim.ts; this draws what they say and feeds them the
 * player's hands. It is a scene of its own, prepared while the player is still on the way to the seat, and
 * the rooms aboard wait, whole, for it to be over (GameFlow.takeOff, land).
 *
 * Everything in it is the title screen's: the ship (title/titleShip.ts), Kethra (title/heroPlanet.ts), the
 * sky behind them (title/titleSky.ts) and the rocks' stone (title/asteroids.ts). Each lights itself: the
 * scene has no lights and no environment map. The rules' frame is x to the right, y up and z ahead; here
 * ahead is -Z.
 *
 * Kethra is as big as it would be: a world of its own radius, seen from as far as the counter says. So it
 * grows slowly at first and then all at once, and the flight ends on the title's own view of it.
 *
 * Its two cinematic moments, the setting off and Kethra, are staged with the cutscenes' own tools
 * (src/cinema, DECISIONS D-62): the engines light into the lens and the view is thrown back from them; at
 * the end the rush drains away and a star comes up over Kethra's edge as the ship levels out. In between,
 * in the player's hands, none of it is drawn but the engines' glow.
 *
 * Cost: the hull's three draws, the planet's two, the sky's four, three batches of rocks, the streaks, two
 * pools of specks and a few rings. Nothing is allocated in flight.
 */

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
/** The hull is built 12 long; flown at the opening's and the ending's scale it is 8.7. */
const SHIP_SCALE = 0.72;

/** Toward the sun: over the camera's left shoulder and high, so the near faces of Kethra and of the rocks are lit. */
const SUN = new THREE.Vector3(-0.75, 0.52, 0.41).normalize();
/**
 * The ship's lights. The key is from the sun's side, but higher and a little ahead, as on the title: its
 * decks take it, and its stern lies in the shade its lamps and engines need. The second is from ahead on the
 * other side, for the edges of the ship and of the rocks; the fill from the camera's side; the bounce from
 * Kethra.
 */
const KEY = new THREE.Vector3(-0.5, 0.8, -0.33).normalize();
const RIM = new THREE.Vector3(0.5, 0.6, -0.62).normalize();
const FILL = new THREE.Vector3(0.35, 0.35, 0.87).normalize();
const BOUNCE = new THREE.Vector3(0, -0.12, -1).normalize();
/** What a hit does to the fill on the hull: a flat red. */
const HURT = new THREE.Color(3.2, 0.5, 0.25);
/** Emergency amber, as the opening's: what the lamps turn to on the last of the hull. */
const LAMP_LOW = new THREE.Color(0xffb45a);

/**
 * Kethra. `km` is its radius, and `arrive` how high over it the counter reaches nothing. It is drawn with a
 * radius of `radius`, at whatever distance gives it the size it has from there. `turn` (degrees) is the face it shows. The
 * title sees its ground by a low sun; from here most of the lit side faces us, so its sunlight is brought
 * down to keep the title's greens, and so is the glow of its night side.
 */
const KETHRA = { km: 6000, arrive: 1900, radius: 600, turn: 120, sunlight: 0.58, nightGlow: 0.25 } as const;
/** Kethra at the end, as the title frames it: its radius as seen, and its middle to the right of dead ahead and below it (degrees). */
const ARRIVED = { angle: 58.2, right: 48, up: -46 } as const;
/** Kethra is drawn right after the sky (titleSky.ts: -1000 and -999), without depth: nothing in the flight is ever behind it. */
const BACKDROP_ORDER = -998;
/** The galactic band, in tangents from the middle of the view: from the upper left down to the right, behind Kethra. */
const BAND = { from: new THREE.Vector2(-1.05, 0.62), to: new THREE.Vector2(0.95, -0.12), core: new THREE.Vector2(-0.42, 0.34) };

/**
 * The camera behind the ship: how far back and up, how much of the ship's slide it follows, and the point
 * ahead it looks at, below the way to Kethra, so the ship is in the lower half of the view and the planet
 * in the upper.
 */
const CHASE = { back: 20, up: 4.6, follow: 0.72, lookUp: -3.4, lookAhead: 60, lookFollow: 0.5, settle: 7 } as const;
/**
 * Where the look at the ship begins, and where the flight ends: so many degrees round from straight behind
 * (starboard, then port), so far off, so high. The sky reaches no further round than about 30.
 */
const OPENING = { round: 27, far: 12.5, up: 1.7 } as const;
const CLOSING = { round: -20, far: 17, up: 4.4 } as const;
const FOV = 52;
/** The view opens this much by Kethra, for the speed. */
const FOV_FAST = 9;

/** How far the ship leans into a slide, at its top speed (degrees). */
const LEAN = { roll: 30, pitch: 15, yaw: 11, settle: 9 } as const;

/** The stone, brighter than the title's: a rock has to be seen against the dark as well as against Kethra. */
const STONE = { sun: new THREE.Color(1.0, 0.95, 0.88).multiplyScalar(2.7), rimGain: 0.32, albedo: [0.07, 0.4] as [number, number] };
/** Rocks that are only scenery: outside the lane on every side, never in the way. */
const SCENERY = { count: 110, lowCount: 56, inner: 34, outer: 150, far: 420, size: [1.6, 9] as const } as const;
const STREAKS = { count: 260, lowCount: 120, near: 9, outer: 60, far: 220, trail: 0.045 } as const;
/** ORION's rings: how far ahead they are shown, and how many at most. */
const RINGS = { far: 230, most: 4, radius: 4.2 } as const;

/**
 * The two marks. The rock to dodge is in a red diamond and a gap to fly through in a blue ring: apart in
 * shape as well as in colour, and neither in yellow, which everywhere else in the game is where to go.
 */
const DANGER = 0xff5b45;
/** The dark edge round the red one: without it, red on Kethra's green is faint to some eyes. */
const DANGER_EDGE = 0x0a0605;
const GUIDE = 0x7fd4ff;
const SPARK = [1, 0.62, 0.24] as const;
const DUST = [0.42, 0.4, 0.38] as const;

/** How long the line that says what to steer with stays up, once the ship has set off. */
const BRIEF_HOW_SECONDS = 4.5;
/** A free cursor has to go this far (pixels) before it takes the ship from the keys: a brush of the mouse is not a hand on it. */
const CURSOR_WAKE = 6;

/** Setting off: when the engines take hold, in seconds of the look at the ship. */
const IGNITE = 1.05;
/** At Kethra: when its name comes up, as the star clears the edge (seconds from reaching it). */
const NAMED = 2.7;
/** The mouths of her two engines, in hull axes (titleShip.ts). */
const ENGINES = [new THREE.Vector3(-5.28, 0.38, -1.92), new THREE.Vector3(-5.28, 0.38, 1.92)];
/** Looked at from its side, the ship is seen whole: no scenery behind or before it within so many degrees of its middle, and all of it by so many more. */
const CLEAR = [19, 9] as const;
/** The star's own colour on the hull, as it comes up over Kethra. */
const DAWN_GOLD = new THREE.Color(1, 0.72, 0.42);
/**
 * The star that comes up over Kethra's edge at the end, where the title has it, and where the light on Kethra
 * goes round to with it: low across the ground, as the title sees it, so that its relief shows.
 */
const DAWN = new THREE.Vector3(-0.14, -0.015, -1).normalize();
const DAWN_LIGHT = new THREE.Vector3(-0.86, 0.3, -0.42).normalize();

const clamp01 = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Whether any of a binding's keys is held. A plain loop: this runs several times a frame. */
function anyDown(codes: readonly string[]): boolean {
  for (let i = 0; i < codes.length; i++) if (InputManager.isDown(codes[i])) return true;
  return false;
}

interface Scenery {
  x: number;
  y: number;
  z: number;
  radius: number;
  spin: number;
  seed: number;
}

export class ApproachScene implements GameScene {
  readonly kind = 'ApproachScene';
  readonly usesAO = false;
  readonly grade = GRADES.title;
  readonly needsEnvironment = false;
  /**
   * Judged by the governor on the bottom tier only, where what it does is this scene's own (a steady 30, a
   * lower resolution). Above it, a step down for the flight's sake would follow the player back aboard.
   */
  get governed(): boolean {
    return getActiveEngine()?.getQualityTier() === 'low';
  }
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, 0.5, 20000);

  /** What ORION says as the flight begins (GameFlow.takeOff). */
  line: StringKey = 'orion.approach.clean';
  /** Kethra has been reached, and seen: runs once. */
  onDone: (() => void) | null = null;
  /** Runs as Kethra is reached, before it is seen: the checkpoint is saved here. */
  onReached: (() => void) | null = null;

  private sim!: ApproachSim;
  private hud: ApproachHud | null = null;

  private sky!: TitleSky;
  private detail: THREE.WebGLRenderTarget | null = null;
  private kethra!: HeroPlanet;
  /** Kethra's middle. Its air's shader and the hull's reflections read this very vector: it is moved, never replaced. */
  private readonly kethraAt = new THREE.Vector3(0, 0, -10000);
  /** The light on Kethra, and the way its air blazes: both go round to the dawn as it is reached. */
  private readonly kethraSun = SUN.clone();
  private readonly kethraGlare = SUN.clone();
  /** The ship: `rig` slides and leans, in the scene's axes; the hull inside it faces along its own +X. */
  private readonly rig = new THREE.Group();
  private ship!: TitleShip;
  /** The hull's lights as built, for a hit, a loss and the last of the hull to change and give back. */
  private readonly built = { lamps: new THREE.Color(), fill: new THREE.Color(), bounce: new THREE.Color(), key: new THREE.Color(), sun: new THREE.Color() };
  /** Toward the light on the hull's edges: it goes round to the star as that comes up. */
  private readonly sunNow = RIM.clone();
  /** How much the shot is a look at the ship (1) rather than the way ahead (0). */
  private looking = 0;
  private stone!: THREE.ShaderMaterial;
  private readonly batches: RockBatch[] = [];
  private readonly models: THREE.BufferGeometry[] = [];
  private readonly scenery: Scenery[] = [];
  private streaks!: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private dust!: Motes;
  private sparks!: Motes;
  private danger!: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly gapRings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];

  private readonly input: PilotInput = { steerX: 0, steerY: 0, point: false, pointX: 0, pointY: 0 };
  /** A free cursor: where it is, whether it has moved since the last frame, and how far since a key was held or a menu was up. */
  private cursorX = 0;
  private cursorY = 0;
  private cursorSeen = false;
  private cursorMoved = false;
  private cursorTravel = 0;
  /** The mouse has been captured in this flight; and how far it has moved since the last frame while let go. */
  private captured = false;
  private readonly loose = { x: 0, y: 0 };
  private lockRefusals = 0;
  private lockedOut = false;
  /** ORION's guidance: on, and offered. */
  private guide = false;
  private guideOffered = false;

  private screen!: ScreenStage;
  private readonly cineRig = new CameraRig({ omega: 5.5, zeta: 0.5 });
  private readonly flares = new Flares(2);
  /** How hard the engines burn into the lens now, on its way to what the moment asks. */
  private burn = 0.12;
  private named = false;
  /** How far ahead of the camera the engines have thrown her. */
  private lunge = 0;
  private dawn!: Star;
  /** The engines have taken hold: their kick is given once. */
  private lit = false;

  private time = 0;
  /** What a hit leaves, 1 to 0: the shake of the view, and the red and the dip of the ship's lights. */
  private shake = 0;
  private hurt = 0;
  /** 0 to 1: how far the ship has gone dark, lost. */
  private lost = 0;
  /** The ship is lost, and ORION has said that it is ready to go again. */
  private called = false;
  /** Seconds since the ship reached Kethra, or -1. */
  private arriving = -1;
  private done = false;
  /** Where the camera is and looks before a hit's shake is added, so the shake is never followed. */
  private readonly eye = new THREE.Vector3();
  private readonly look = new THREE.Vector3(0, CHASE.lookUp, -CHASE.lookAhead);
  private thrusters: Thrusters | null = null;
  /** A menu has been up since the last frame flown. */
  private underMenu = false;
  private undo: (() => void)[] = [];

  /** Where a free cursor is, and how it moves. A captured mouse's movement is InputManager's to count (readHands). */
  private readonly onMouseMove = (e: MouseEvent) => {
    if (InputManager.pointerLocked) return;
    // Over a menu the mouse is the menu's: the ship must not go to where its button was.
    if (PanelManager.isOpen) {
      this.cursorSeen = false;
      this.cursorTravel = 0;
      return;
    }
    this.loose.x += e.movementX;
    this.loose.y += e.movementY;
    if (this.cursorSeen) this.cursorTravel += Math.abs(e.clientX - this.cursorX) + Math.abs(e.clientY - this.cursorY);
    this.cursorSeen = true;
    this.cursorX = e.clientX;
    this.cursorY = e.clientY;
    this.cursorMoved = true;
  };
  /**
   * A browser that refuses to capture the mouse (some managed Chromebooks) would refuse again at every
   * click, and say so each time. After the second click it refuses, the flight stops asking: the ship
   * follows the free cursor, as it does before the first. A refusal nobody's click asked for (a menu closed
   * with Esc) is not that, and is not counted; nor is any from a browser that has captured it in this flight,
   * which only makes the player wait a second after Esc.
   */
  private readonly onLockError = () => {
    if (this.captured || !navigator.userActivation?.isActive || this.lockedOut || ++this.lockRefusals < 2) return;
    this.lockedOut = true;
    InputManager.captureAllowed = false;
  };

  // ------------------------------------------------------------------ building

  async init(pacer?: Pacer): Promise<void> {
    const engine = getActiveEngine();
    if (!engine) throw new Error('ApproachScene needs the engine');
    const { renderer } = engine;
    const low = engine.getQualityTier() === 'low';
    const pace = () => pacer?.breathe() ?? Promise.resolve();
    this.scene.background = new THREE.Color(0x03060c);

    const baking = bakeDetailNoise(renderer, pace);
    [this.detail, this.sky, this.ship] = await Promise.all([
      baking,
      buildTitleSky(
        renderer,
        baking.then((sheet) => sheet.texture),
        BAND,
        { stars: low ? 4200 : 8000, pace },
      ),
      buildTitleShip(renderer, { keyDir: KEY, sunDir: this.sunNow, bounceDir: BOUNCE, fillDir: FILL, planetCenter: this.kethraAt, planetRadius: KETHRA.radius, planetLight: SUN, pace }),
    ]);
    this.sky.setReveal(1, 1);
    this.scene.add(this.sky.group);

    const hull = this.ship.group;
    hull.scale.setScalar(SHIP_SCALE);
    // Nose along -Z, starboard to the right.
    hull.rotation.y = Math.PI / 2;
    this.rig.rotation.order = 'YXZ';
    this.rig.add(hull);
    this.scene.add(this.rig);
    this.ship.setFade(1);
    const { uLampColor, uFillColor, uBounceColor } = this.ship.shade;
    this.built.lamps.copy(uLampColor.value);
    this.built.fill.copy(uFillColor.value);
    this.built.key.copy(this.ship.shade.uKeyColor.value);
    this.built.sun.copy(this.ship.shade.uSunColor.value);
    this.built.bounce.copy(uBounceColor.value);
    await pacer?.tick();

    this.buildKethra(low ? 160 : 224);
    await pacer?.tick();
    await this.buildRocks(low, pacer);

    this.streaks = this.buildStreaks(low ? STREAKS.lowCount : STREAKS.count);
    this.scene.add(this.streaks);
    this.dust = new Motes(low ? 90 : 160, 0.8, 1.4);
    this.sparks = new Motes(low ? 90 : 160, 0.7, 0.9);
    this.scene.add(this.dust.points, this.sparks.points);

    const mark = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, toneMapped: false });
    // A ring of four sides, stood on its corner.
    this.danger = new THREE.Mesh(new THREE.RingGeometry(1.62, 1.8, 4), mark(DANGER, 0.95));
    this.danger.material.depthTest = false;
    this.danger.renderOrder = 10;
    this.danger.visible = false;
    const edge = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.92, 4), mark(DANGER_EDGE, 0.8));
    edge.material.depthTest = false;
    edge.renderOrder = 9;
    this.danger.add(edge);
    this.scene.add(this.danger);
    const hoop = new THREE.TorusGeometry(1, 0.05, 8, 48);
    for (let i = 0; i < RINGS.most; i++) {
      const mesh = new THREE.Mesh(hoop, mark(GUIDE, 0.9));
      mesh.material.blending = THREE.AdditiveBlending;
      mesh.visible = false;
      this.gapRings.push(mesh);
      this.scene.add(mesh);
    }

    this.dawn = new Star(DAWN.clone(), { count: 1, min: new THREE.Vector3(-1, -1, -40), size: new THREE.Vector3(2, 2, 2), stream: new THREE.Vector3(0, 0, 0.1) });
    this.dawn.occluders.push({ in: hull, centre: new THREE.Vector3(-0.6, 0.1, 0), half: new THREE.Vector3(5.4, 1.4, 4.2) });
    // Not before Kethra's edge has gone down past it.
    this.dawn.occluders.push({ in: this.kethra.group, centre: new THREE.Vector3(), half: new THREE.Vector3(1, 1, 1).multiplyScalar(KETHRA.radius), edge: WORLD_EDGE });
    this.scene.add(this.flares.mesh, this.dawn.group);
    this.screen = new ScreenStage(engine, this, GRADES.title);
    await this.screen.prepare();

    // Repeatable under ?seed, which replaces Math.random (boot.ts).
    this.sim = new ApproachSim(APPROACH, mulberry32(Math.floor(Math.random() * 0xffffffff)));
    this.drawRocks();
    this.placeCamera(0, 1);
    this.placeBackdrop(0);
    await Promise.all([planetTexturesReady(), rockTextures().ready]);
  }

  private buildKethra(segments: number): void {
    this.kethra = buildHeroPlanet({
      radius: KETHRA.radius,
      center: this.kethraAt,
      sunDir: this.kethraSun,
      glareDir: this.kethraGlare,
      day: planetTexture('kethra_day.jpg', true),
      night: planetTexture('kethra_night.jpg', true),
      clouds: planetTexture('clouds.jpg', false),
      detail: this.detail!.texture,
      segments,
      nightGlow: KETHRA.nightGlow,
    });
    this.kethra.setReveal(1, 1);
    this.kethra.group.rotation.y = KETHRA.turn * DEG;
    const ground = this.kethra.surface.material as THREE.ShaderMaterial;
    ground.uniforms.uSunColor.value.multiplyScalar(KETHRA.sunlight);
    // The title sees this water a long way off. From here a lake with the sun in it is a white blot beside the ship.
    ground.fragmentShader = ground.fragmentShader.replace('pow(nh, 900.0) * 2.2 + pow(nh, 90.0) * 0.12', 'pow(nh, 900.0) * 0.5 + pow(nh, 90.0) * 0.03');
    this.kethra.group.traverse((o) => {
      const part = o as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
      if (!part.isMesh) return;
      // Its ground, then its air over it: sorted with the solid things, by renderOrder, so before all of them.
      part.renderOrder = part === this.kethra.surface ? BACKDROP_ORDER : BACKDROP_ORDER + 1;
      part.material.depthTest = false;
      part.material.depthWrite = false;
      part.material.transparent = false;
    });
    this.scene.add(this.kethra.group);
  }

  private async buildRocks(low: boolean, pacer?: Pacer): Promise<void> {
    this.stone = rockMaterial(PLACED_VERTEX, { sunDir: SUN, rimDir: RIM, bounceDir: BOUNCE, sunColor: STONE.sun, rimGain: STONE.rimGain, albedo: STONE.albedo }, {}, { value: 1 });
    const count = low ? SCENERY.lowCount : SCENERY.count;
    // The rocks in the way are the finer models; the scenery, further off, the coarser one.
    const shapes: [RockShape, THREE.Vector3, number, number][] = [
      ['chunky', new THREE.Vector3(1.1, 0.9, 1), low ? 2 : 3, APPROACH.MAX_ROCKS],
      ['angular', new THREE.Vector3(1, 0.86, 1.12), low ? 2 : 3, APPROACH.MAX_ROCKS],
      ['chunky', new THREE.Vector3(1.05, 0.85, 1.15), low ? 1 : 2, count],
    ];
    for (const [i, [shape, stretch, detail, capacity]] of shapes.entries()) {
      const model = unitRock(detail, 0x51 + i * 17, shape, stretch);
      this.models.push(model);
      const batch = new RockBatch(model, this.stone, capacity);
      this.batches.push(batch);
      this.scene.add(batch.mesh);
      await pacer?.tick();
    }
    const rand = mulberry32(0xbe17);
    for (let i = 0; i < count; i++) this.scenery.push(this.dealScenery({ x: 0, y: 0, z: 0, radius: 1, spin: 0, seed: 0 }, rand, rand() * SCENERY.far));
  }

  /** The stars' streaks past the ship: each a short line down its way, in a tube round the lane. */
  private buildStreaks(count: number): THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> {
    const positions = new Float32Array(count * 6);
    const colors = new Float32Array(count * 6);
    const rand = mulberry32(0x57e4);
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU;
      const r = STREAKS.near + rand() * (STREAKS.outer - STREAKS.near);
      const x = Math.cos(a) * r * 1.35;
      const y = Math.sin(a) * r;
      const z = 30 - rand() * STREAKS.far;
      positions.set([x, y, z, x, y, z], i * 6);
      const b = 0.12 + rand() * 0.4;
      colors.set([b * 0.8, b * 0.9, b, 0, 0, 0], i * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const streaks = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    streaks.frustumCulled = false;
    return streaks;
  }

  /** Gives a rock of the scenery a new place `ahead` metres off, outside the lane. */
  private dealScenery(s: Scenery, rand: () => number, ahead: number): Scenery {
    const a = rand() * TAU;
    // Fewer near, more far, and wider than high: a belt.
    const r = SCENERY.inner + (SCENERY.outer - SCENERY.inner) * Math.sqrt(rand());
    s.x = Math.cos(a) * r * 1.3;
    s.y = Math.sin(a) * r * 0.72;
    s.z = ahead;
    s.radius = lerp(SCENERY.size[0], SCENERY.size[1], rand() * rand()) * (0.6 + r / SCENERY.outer);
    s.spin = 0.1 + rand() * 0.4;
    s.seed = rand();
    return s;
  }

  // ------------------------------------------------------------------ starting and stopping

  onEnter(): void {
    this.screen.begin();
    const hud = new ApproachHud(APPROACH.HITS, { onGuide: () => this.setGuide(!this.guide), onRetry: () => this.retry() });
    this.hud = hud;
    hud.mount();
    hud.setBrief('approach.brief');
    // The room's own crosshair, prompt and "click to look" give way to the flight's display.
    UIManager.showLetterbox(false);
    UIManager.setCrosshairVisible(false);
    UIManager.setPrompt(null);
    UIManager.setLookPromptEnabled(false);
    document.addEventListener('mousemove', this.onMouseMove);
    // Ahead of the page's own listener, which asks for another click unless the flight has given up.
    document.addEventListener('pointerlockerror', this.onLockError, true);
    this.thrusters = ShipSounds.startThrusters();
    // A menu stops update(), which sets the engines' sound: they fall quiet by a clock that runs on under it.
    const hush = motion.ui.every(0.1, () => {
      if (!PanelManager.isOpen) return;
      this.underMenu = true;
      this.thrusters?.set(0, 0);
    });
    this.undo.push(
      () => hush.cancel(),
      ControlsPanel.show('approach'),
      registerSolver('approach', () => this.winNow()),
      registerMiniGame({ name: 'Approach', win: () => this.winNow(), fail: () => this.sim.fail() }),
    );
    ShipSounds.setOff();
    Music.play('asteroids');
    orionSays(this.line);
  }

  /** Takes down everything onEnter() put up. */
  private stop(): void {
    this.thrusters?.stop();
    this.thrusters = null;
    this.hud?.dispose();
    this.hud = null;
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockerror', this.onLockError, true);
    if (this.lockedOut) InputManager.captureAllowed = true;
    this.lockedOut = false;
    for (const undo of this.undo.splice(0)) undo();
  }

  /** ORION's guidance on or off (the T key, or its switch on the display). It is the flight's one hint, and the record says so. */
  private setGuide(on: boolean): void {
    if (this.arriving >= 0) return;
    this.guide = on;
    this.hud?.setGuide(on);
    if (on) gameState.noteHint('approach', 'guide');
    this.hud?.setNote(on ? 'approach.guide.how' : null, 5);
  }

  /** Offers ORION's guidance, once, to a player who has been hit OFFER_AFTER_HITS times and has not tried it. */
  private offerGuide(): void {
    if (this.sim.hits < APPROACH.OFFER_AFTER_HITS || this.guideOffered || this.guide) return;
    this.guideOffered = true;
    this.hud?.offerGuide();
    this.hud?.setNote('approach.guide.offer', 7);
  }

  /** Begins the flight again, once it is lost. */
  private retry(): void {
    if (!this.sim.mayRetry) return;
    this.sim.again();
    this.shake = this.hurt = 0;
    // Whatever was steering lets go: the ship starts from the middle, and stays there until it is asked to move.
    this.input.point = false;
    this.cursorTravel = 0;
    this.hud?.setLost(false);
    // ORION's "ready when you are" has its answer.
    UIManager.clearCaption();
    ShipSounds.setOff();
    // For a hull of few hits, on which there was only room to say that it was the last.
    this.offerGuide();
  }

  /** Debug and tests: at Kethra, at once. */
  winNow(): void {
    this.sim.finish();
    this.arrived();
  }

  // ------------------------------------------------------------------ playing

  update(dt: number): void {
    this.time += dt;
    const { sim } = this;
    this.readHands();
    sim.step(dt, this.input);
    for (let i = 0; i < sim.eventCount; i++) this.happened(sim.events[i]);
    // Not on the blow itself, with the hull still ringing: once the player may begin again.
    if (sim.mayRetry && !this.called) orionSays('orion.approach.lost');
    this.called = sim.mayRetry;
    if (this.arriving >= 0) this.arriving += dt;
    if (this.arriving >= NAMED && !this.named) {
      this.named = true;
      this.hud?.arrive();
    }

    this.shake = Math.max(0, this.shake - dt * 1.8);
    this.hurt = Math.max(0, this.hurt - dt * 1.6);
    this.lost = sim.phase === 'down' ? Math.min(1, this.lost + dt / 1.2) : Math.max(0, this.lost - dt * 3);
    // Reduced motion: Kethra is reached, and simply stands ahead.
    const near = this.arriving >= 0 && !motion.reduced ? ease.standard(clamp01(this.arriving / (APPROACH.ARRIVE_SECONDS * 0.85))) : 0;
    this.flyShip(dt, near);
    this.moveField(dt);
    this.dust.update(dt);
    this.sparks.update(dt);
    this.placeCamera(near, 1 - Math.exp(-CHASE.settle * dt));
    this.placeBackdrop(near);
    this.drawRocks();
    this.drawMarks();
    this.stageMoments(near, dt);
    this.thrusters?.set(sim.phase === 'down' ? 0.1 : lerp(0.45, 1, sim.progress) * (1 - near * 0.6), Math.min(1, Math.hypot(sim.vx, sim.vy) / APPROACH.STEER_SPEED));

    const { hud } = this;
    if (hud) {
      hud.setDistance(this.distanceKm(), sim.progress);
      // Patched, as ORION says, by the time the player may begin again.
      hud.setHull(sim.mayRetry ? APPROACH.HITS : sim.hull);
      // What to do, over the look at the ship; then what with, as it sets off and there is something to steer
      // round. A first try only: whoever begins again has read it.
      if (sim.phase !== 'intro') hud.setBrief(sim.phase === 'flight' && sim.restarts === 0 && sim.phaseTime < BRIEF_HOW_SECONDS ? 'approach.brief.how' : null);
      hud.setLost(sim.phase === 'down', sim.mayRetry);
      hud.update(dt);
    }
    // A second at least: the way in has to have finished before the way back can begin (GameFlow.go).
    if (this.arriving >= Math.max(1, APPROACH.ARRIVE_SECONDS) && !this.done) {
      this.done = true;
      this.onDone?.();
    }
  }

  /** Kilometres still to go. */
  private distanceKm(): number {
    return APPROACH.DISTANCE_KM * (1 - this.sim.progress);
  }

  /**
   * The player's hands, whichever they use. Keys push the ship while they are held; a mouse, captured or
   * free, says where in the lane it should be, and the ship goes there. A key held always has it, and lets
   * the mouse go, so the ship does not swing back to where the mouse was once the key is up.
   *
   * A captured mouse moves the point it steers for, and still does once let go: after a menu the browser may
   * take a second to give it back, or want a click. Only one that has not been captured in this flight is
   * followed by where it is on the page.
   */
  private readHands(): void {
    const { input, sim } = this;
    const [w, h] = APPROACH.LANE;
    // The key that closed a menu (Enter on its Resume) was for the menu, not a wish to begin again.
    if (!this.underMenu) {
      if (InputManager.wasJustPressed(BINDINGS.approachGuide.codes[0])) this.setGuide(!this.guide);
      if (sim.phase === 'down' && BINDINGS.approachRetry.codes.some((code) => InputManager.wasJustPressed(code))) this.retry();
    }
    this.underMenu = false;
    let moved = InputManager.consumeMouseDelta();
    if (InputManager.pointerLocked) this.captured = true;
    else moved = this.loose;
    input.steerX = (anyDown(BINDINGS.right.codes) ? 1 : 0) - (anyDown(BINDINGS.left.codes) ? 1 : 0);
    input.steerY = (anyDown(BINDINGS.forward.codes) ? 1 : 0) - (anyDown(BINDINGS.back.codes) ? 1 : 0);
    if (input.steerX !== 0 || input.steerY !== 0) {
      input.point = false;
      this.cursorTravel = 0;
    } else if (this.captured) {
      if (moved.x !== 0 || moved.y !== 0) {
        if (!input.point) {
          input.point = true;
          input.pointX = sim.x;
          input.pointY = sim.y;
        }
        const perPixel = APPROACH.POINT_PER_PIXEL * PlayerController.sensitivity;
        input.pointX = THREE.MathUtils.clamp(input.pointX + moved.x * perPixel, -w, w);
        input.pointY = THREE.MathUtils.clamp(input.pointY - moved.y * perPixel, -h, h);
      }
    } else if (this.cursorMoved && this.cursorTravel > CURSOR_WAKE) {
      // Measured by the window's height both ways: the middle 70 % of a 16:9 window is the whole lane, and
      // a wider one asks no more of the hand.
      const half = window.innerHeight / 2;
      input.point = true;
      input.pointX = THREE.MathUtils.clamp((this.cursorX - window.innerWidth / 2) / (half * 1.244), -1, 1) * w;
      input.pointY = THREE.MathUtils.clamp((half - this.cursorY) / (half * 0.7), -1, 1) * h;
    }
    this.cursorMoved = false;
    this.loose.x = this.loose.y = 0;
  }

  private happened(e: SimEvent): void {
    const { sim, hud } = this;
    switch (e.type) {
      case 'hit': {
        gameState.noteMistake('approach');
        ShipSounds.rockHit(sim.hull === 1);
        // The whole view answers: asked for like any other flash, and faint when one has just been shown or motion is reduced.
        const strength = !motion.reduced && motion.requestFlash() ? 1 : 0.35;
        hud?.hit(strength);
        this.hurt = strength;
        this.shake = 1;
        // Between the two of them, where they met.
        const k = Math.min(1, e.radius / (Math.hypot(sim.x - e.x, sim.y - e.y) || 1));
        const x = lerp(e.x, sim.x, k);
        const y = lerp(e.y, sim.y, k);
        this.sparks.burst(x, y, -e.z, 44, 15, 10, 0.8, ...SPARK);
        this.dust.burst(x, y, -e.z, 26, 8, 10, 1.1, ...DUST);
        if (sim.hull === 1) hud?.setNote('approach.critical', 3);
        else if (sim.hull > 1) this.offerGuide();
        break;
      }
      case 'near':
        ShipSounds.rockPass(THREE.MathUtils.clamp((e.x - sim.x) / 6, -1, 1));
        break;
      case 'down':
        ShipSounds.shipLost();
        break;
      case 'arrived':
        this.arrived();
        break;
      default:
        break;
    }
  }

  /** Kethra: the display clears, ORION says so, and the ship levels out over the planet. */
  private arrived(): void {
    if (this.arriving >= 0) return;
    this.arriving = 0;
    this.guide = false;
    UIManager.showLetterbox(true);
    gameState.notePuzzleSolved('approach');
    ShipSounds.arrive();
    this.hud?.clear();
    // With no star coming up to bring it (reduced motion), the name is there at once.
    this.named = motion.reduced;
    if (this.named) this.hud?.arrive();
    this.onReached?.();
    orionSays('orion.approach.done');
  }

  // ------------------------------------------------------------------ drawing

  /** The ship where the rules have it, leaning into its slide; lost, it goes dark and rolls; at Kethra (`near` 0 to 1) it levels out. */
  private flyShip(dt: number, near: number): void {
    const { rig, sim } = this;
    const vx = sim.vx / APPROACH.STEER_SPEED;
    const vy = sim.vy / APPROACH.STEER_SPEED;
    const level = 1 - near;
    rig.position.set(sim.x * level, sim.y * level, 0);
    // Nose up in a climb, nose and wing into a turn.
    rig.rotation.z = damp(rig.rotation.z, (-vx * LEAN.roll * level - near * 7) * DEG - this.lost * 0.7, LEAN.settle, dt);
    rig.rotation.x = damp(rig.rotation.x, (vy * LEAN.pitch * level + near * 3) * DEG - this.lost * 0.18, LEAN.settle, dt);
    rig.rotation.y = damp(rig.rotation.y, -vx * LEAN.yaw * DEG * level + this.lost * 0.25, LEAN.settle, dt);
    // Setting off they only idle, and draw a breath, until they take hold; then more than they will ever need again.
    const setting = sim.phase === 'intro' && !motion.reduced;
    const since = sim.phaseTime - IGNITE;
    const lit = smooth(since / 0.14);
    const start = setting ? 0.2 - 0.12 * smooth(range(since, -0.28, -0.04)) * (1 - lit) + lit * (0.5 + 0.55 * decay(since, 0, 1.5)) : 1;
    // She goes, and the camera catches her up.
    this.lunge = setting && since > 0 ? 1.9 * smooth((since - 0.12) / 0.4) * (1 - smooth(range(since, 0.45, 1.7))) : 0;
    rig.position.z = -this.lunge;
    const thrust = sim.phase === 'down' ? 0 : setting ? start : 0.7 + 0.3 * sim.progress - 0.55 * near;
    this.ship.update(this.time, thrust * (1 - this.hurt * 0.5), 0);

    // Its lamps: the title's blue-white, amber on its last hit, out when it is lost, dimmed by a hit and
    // blinking, under three times a second, while nothing can hurt it.
    const { uLampColor, uFillColor, uPower } = this.ship.shade;
    const blink = sim.safeLeft > 0 && sim.phase === 'flight' && !motion.reduced ? 0.35 + 0.65 * Math.abs(Math.sin(sim.safeLeft * 9)) : 1;
    uLampColor.value.copy(this.built.lamps);
    if (sim.hull <= 1 && this.arriving < 0) uLampColor.value.lerp(LAMP_LOW, 1);
    uLampColor.value.multiplyScalar((1 - this.lost) * blink * (1 - this.hurt * 0.5));
    uFillColor.value.copy(this.built.fill).lerp(HURT, this.hurt * this.hurt);
    uPower.value *= (1 - this.lost) * (setting ? 0.25 + 0.75 * lit : 1);
    // The star coming up is on her too: gold along the edges it can see, and cold on ours.
    const gold = smooth(range(near, 0.62, 0.97));
    this.ship.shade.uSunColor.value.copy(this.built.sun).lerp(_gold.copy(DAWN_GOLD).multiplyScalar(6.5), gold);
    this.ship.shade.uKeyColor.value.copy(this.built.key).multiplyScalar(1 - 0.45 * near).lerp(_gold.copy(DAWN_GOLD).multiplyScalar(1.5), 0.6 * gold);
    this.sunNow.copy(RIM).lerp(DAWN, gold).normalize();
  }

  /** What is not in the way: the scenery and the streaks, coming at the speed the rocks do. */
  private moveField(dt: number): void {
    const { sim } = this;
    const calm = sim.phase === 'down' ? 0.25 : this.arriving >= 0 ? Math.max(0.06, 1 - this.arriving / 2.5) : 1;
    const by = (sim.phase === 'intro' ? APPROACH.SPEED[0] : sim.speed) * dt * calm;
    for (let i = 0; i < this.scenery.length; i++) {
      const s = this.scenery[i];
      s.z -= by;
      // Behind the camera it is dealt again far ahead.
      if (s.z < -30) this.dealScenery(s, Math.random, SCENERY.far + Math.random() * 60);
    }
    const pos = this.streaks.geometry.getAttribute('position') as THREE.BufferAttribute;
    const a = pos.array as Float32Array;
    const trail = by > 0 ? (by / dt) * STREAKS.trail * (motion.reduced ? 0.3 : 1) : 0;
    for (let i = 0; i < a.length; i += 6) {
      let z = a[i + 2] + by * (motion.reduced ? 0.4 : 1.6);
      if (z > 30) z -= STREAKS.far;
      a[i + 2] = z;
      a[i + 5] = z - trail;
    }
    pos.needsUpdate = true;
    this.streaks.material.opacity = 0.9 * calm;
  }

  private drawRocks(): void {
    const [chunky, angular, far] = this.batches;
    for (const b of this.batches) b.begin();
    const { rocks } = this.sim;
    const { eye } = this;
    for (let i = 0; i < rocks.length; i++) {
      const r = rocks[i];
      if (!r.alive) continue;
      let { x, y } = r;
      // One that has gone by swings clear of the camera behind the ship, which it would otherwise fill.
      const past = clamp01((-2 - r.z) / 12);
      if (past > 0) {
        const dx = x - eye.x;
        const dy = y - eye.y;
        const d = Math.hypot(dx, dy) || 1;
        const clear = r.radius + 3.5;
        if (d < clear) {
          const k = lerp(1, clear / d, past);
          x = eye.x + dx * k;
          y = eye.y + dy * k;
        }
      }
      // At Kethra the last of them go, too.
      const grown = clamp01(r.age / 0.6) * (this.arriving >= 0 ? clamp01(1 - this.arriving * 1.8) : 1);
      (i % 2 ? angular : chunky).add(x, y, -r.z, r.radius * grown, r.age * (0.3 + r.seed * 0.9) + r.seed * TAU, r.seed);
    }
    // The rocks thin out as Kethra nears: at the end there is nothing beside the ship but sky.
    const kept = this.scenery.length * clamp01((1 - this.sim.progress) * 8) * (this.arriving >= 0 ? clamp01(1 - this.arriving * 1.6) : 1);
    _to.copy(this.eye).negate().normalize();
    for (let i = 0; i < kept; i++) {
      const s = this.scenery[i];
      let grown = clamp01((SCENERY.far - s.z) / 60);
      if (this.looking > 0) {
        const off = Math.acos(THREE.MathUtils.clamp(_at.set(s.x, s.y, -s.z).sub(this.eye).normalize().dot(_to), -1, 1)) / DEG;
        grown *= 1 - this.looking * (1 - smooth((off - CLEAR[0]) / CLEAR[1]));
      }
      far.add(s.x, s.y, -s.z, s.radius * grown, this.time * s.spin + s.seed * TAU, s.seed);
    }
    for (const b of this.batches) b.end();
  }

  /** The mark on the rock that will hit the ship where it is, for a player whose Perception is up to it, and ORION's rings at the gaps ahead. */
  private drawMarks(): void {
    const { sim, danger } = this;
    const threat = THEME_STATS && gameState.data.attributes.perception >= 2 && sim.phase === 'flight' ? sim.threat() : -1;
    danger.visible = threat >= 0;
    if (threat >= 0) {
      const r = sim.rocks[threat];
      danger.position.set(r.x, r.y, -r.z);
      danger.scale.setScalar(r.radius);
      danger.quaternion.copy(this.camera.quaternion);
    }
    let shown = 0;
    if (this.guide && sim.phase === 'flight') {
      for (let i = 0; i < sim.gaps.length && shown < RINGS.most; i++) {
        const g = sim.gaps[i];
        if (!g.alive || g.z < 0 || g.z > RINGS.far) continue;
        const ring = this.gapRings[shown++];
        ring.visible = true;
        ring.position.set(g.x, g.y, -g.z);
        ring.scale.setScalar(RINGS.radius);
        ring.material.opacity = 0.9 * clamp01((RINGS.far - g.z) / 60);
      }
    }
    for (let i = shown; i < this.gapRings.length; i++) this.gapRings[i].visible = false;
  }

  /**
   * The camera: from the ship's quarter to straight behind it while the line that says what to do is up,
   * then following most of its slide; a hit jolts it; at Kethra (`near` 0 to 1) it goes round to the other
   * quarter. `k` is how much of the way to its place it goes this frame.
   */
  private placeCamera(near: number, k: number): void {
    const { camera, sim, eye, look } = this;
    const level = 1 - near;
    const opening = sim.phase === 'intro' && !motion.reduced ? 1 - ease.standard(clamp01(sim.phaseTime / Math.max(0.01, APPROACH.INTRO_SECONDS * 0.9))) : 0;
    const part = opening + near;
    this.looking = Math.min(1, part * 1.6);
    const from = opening > 0 ? OPENING : CLOSING;
    const round = from.round * DEG * part;
    const back = lerp(CHASE.back, from.far, part);
    _at.set(sim.x * CHASE.follow * level + Math.sin(round) * back, sim.y * CHASE.follow * level + lerp(CHASE.up, from.up, part), Math.cos(round) * back);
    // Off to the side it looks at the ship; the nearer to straight behind it, the further up the way ahead.
    _to.set(sim.x * CHASE.lookFollow, sim.y * CHASE.lookFollow + CHASE.lookUp, -CHASE.lookAhead).multiplyScalar((1 - part) ** 3);
    // Trailing the ship in flight, and exactly in its place in the two shots; from one to the other as Kethra
    // is reached, so that a ship still sliding across does not throw the view.
    const held = opening > 0 ? 1 : lerp(k, 1, smooth(range(near, 0, 0.3)));
    eye.lerp(_at, held);
    look.lerp(_to, held);
    camera.position.copy(eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    if (this.shake > 0 && !motion.reduced) {
      // As much of it as the Camera shake setting lets through: all of this at its default of 60 %.
      const s = this.shake * this.shake * (PlayerController.shake / 0.6);
      const t = this.time;
      camera.position.x += Math.sin(t * 38) * 0.6 * s;
      camera.position.y += Math.sin(t * 51 + 1.3) * 0.5 * s;
      camera.rotateZ(Math.sin(t * 29 + 0.4) * 2.6 * DEG * s);
    }
    // Thrown back as the engines take hold.
    const kick = sim.phase === 'intro' && sim.phaseTime > IGNITE ? 3 * smooth((sim.phaseTime - IGNITE) / 0.3) * Math.exp(-(sim.phaseTime - IGNITE) * 1.6) : 0;
    this.setFov(FOV + (motion.reduced ? 0 : FOV_FAST * ease.standard(sim.progress) * level + kick));
  }

  /** What the lens makes of the setting off and of Kethra; nothing, but the engines' glow, in between. */
  private stageMoments(near: number, dt: number): void {
    const { sim, screen, camera, flares, dawn } = this;
    const still = motion.reduced;
    const setting = sim.phase === 'intro' && !still;
    const since = setting ? sim.phaseTime - IGNITE : 10;
    if (setting && since >= 0 && !this.lit) {
      this.lit = true;
      CinemaSounds.ignite(0.35);
      this.cineRig.hit(0.34, { z: 1.6, pitch: 0.06 });
    }
    if (!setting) this.lit = false;
    // Gone by the time the player has the view.
    this.cineRig.handheld = setting ? (sim.phaseTime < APPROACH.INTRO_SECONDS - 1.2 ? 0.3 : 0) : 0.25 * near;
    // The player's view is their own: no weight on the camera while they have it.
    if (setting || near > 0) {
      this.cineRig.apply(camera, dt);
      camera.updateMatrixWorld();
    }

    this.rig.updateMatrixWorld(true);
    const asked = setting ? (since >= 0 ? 0.42 + 1.5 * decay(since, 0, 2.2) : 0.08) : lerp(0.42, 0.24, near);
    // It jumps only when they catch.
    this.burn = setting && since >= 0 && since < 0.2 ? Math.max(this.burn, asked * smooth(since / 0.1)) : damp(this.burn, asked, 3, dt);
    const burn = this.burn * (1 - this.lost);
    _glow.copy(this.ship.shade.uEngineColor.value).lerp(_white, 0.22);
    for (let i = 0; i < ENGINES.length; i++) flares.set(i, this.ship.body.localToWorld(_at.copy(ENGINES[i])), _glow, burn, 0.52 + 0.24 * Math.min(1, burn * 0.7), i === 1 ? 4.4 * burn : 0, 0.25);
    flares.update();

    const u = screen.fx.uniforms;
    screen.blend(CINE.arrival, near);
    u.uZoom.value = u.uChroma.value = u.uRays.value = 0;
    u.uShock.value.w = 0;
    dawn.level = still ? 0 : 1.15 * smooth(range(near, 0.3, 0.6));
    dawn.setDust(0);
    if (dawn.level > 0 || dawn.shown) dawn.update(camera, dt, this.time);
    if (setting && since >= 0) {
      const rush = decay(since, 0, 2.2);
      // From the ship outward, so that it is the sky that smears and not her.
      screen.project(this.rig.position, camera, u.uCentre.value);
      u.uZoom.value = 0.08 * smooth(since / 0.16) * rush;
      u.uChroma.value = 0.012 * rush;
      screen.grade.exposure += 0.14 * rush;
    } else if (dawn.level > 0 && screen.project(_to.copy(camera.position).addScaledVector(DAWN, 100), camera, u.uCentre.value)) {
      u.uRays.value = 0.55 * dawn.level * dawn.clear;
      u.uRayFloor.value = 0.6;
      u.uRayTint.value.setRGB(1, 0.86, 0.68);
    }
    screen.frame(camera);
  }

  private setFov(fov: number): void {
    const { camera } = this;
    const wanted = fitFov(fov, camera.aspect);
    if (Math.abs(wanted - camera.fov) < 0.01) return;
    camera.fov = wanted;
    camera.updateProjectionMatrix();
  }

  /**
   * The sky, and Kethra as big as it is from as far as the counter says: dead ahead, and, once reached
   * (`near` 0 to 1), sinking under the ship to where the title has it. It hangs that way from wherever the
   * camera is, so steering never swings it.
   */
  private placeBackdrop(near: number): void {
    const { camera, kethra, kethraAt } = this;
    this.sky.update(camera);
    const seen = Math.asin(KETHRA.km / (KETHRA.km + KETHRA.arrive + this.distanceKm()));
    // The edge of it comes into the picture early. Its size keeps step, or the star would clear the edge and be covered again.
    const swing = 1 - (1 - near) ** 1.4;
    const angle = lerp(seen, ARRIVED.angle * DEG, swing);
    _to.set(Math.tan(ARRIVED.right * DEG * swing), Math.tan(ARRIVED.up * DEG * swing), -1).normalize();
    this.kethraSun.copy(SUN).lerp(DAWN_LIGHT, smooth(near)).normalize();
    this.kethraGlare.copy(SUN).lerp(DAWN, smooth(near)).normalize();
    kethraAt.copy(_to).multiplyScalar(KETHRA.radius / Math.sin(angle)).add(camera.position);
    kethra.group.position.copy(kethraAt);
    // Its ground keeps its face to us as it goes: turned with the swing, or a world 12,000 km across rolls like a ball.
    _swing.setFromUnitVectors(_ahead, _to);
    kethra.group.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, KETHRA.turn * DEG).premultiply(_turned.identity().slerp(_swing, 0.82));
    kethra.update(this.time);
    this.ship.shade.uBounceColor.value.copy(this.built.bounce).multiplyScalar(0.25 + 1.6 * Math.sin(angle));
  }

  onResize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.stop();
    this.ship?.dispose();
    this.kethra?.dispose();
    this.sky?.dispose();
    this.detail?.dispose();
    for (const batch of this.batches) batch.dispose();
    for (const model of this.models) model.dispose();
    this.stone?.dispose();
    this.dust?.dispose();
    this.sparks?.dispose();
    this.flares.dispose();
    this.dawn?.dispose();
    this.screen?.dispose();
    this.streaks?.geometry.dispose();
    this.streaks?.material.dispose();
    this.danger?.traverse((o) => {
      const part = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      part.geometry.dispose();
      part.material.dispose();
    });
    this.gapRings[0]?.geometry.dispose();
    for (const ring of this.gapRings) ring.material.dispose();
  }
}

const _at = new THREE.Vector3();
const _to = new THREE.Vector3();
const _glow = new THREE.Color();
const _gold = new THREE.Color();
const _ahead = new THREE.Vector3(0, 0, -1);
const _swing = new THREE.Quaternion();
const _turned = new THREE.Quaternion();
const _white = new THREE.Color(1, 1, 1);
