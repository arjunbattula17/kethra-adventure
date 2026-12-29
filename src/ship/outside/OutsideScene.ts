import * as THREE from 'three';
import type { Engine, GameScene } from '../../core/Engine';
import { getActiveEngine } from '../../core/EngineRegistry';
import { displayFontsReady } from '../../core/loadFonts';
import { GRADES, lerpGrade } from '../../core/GradeGlowPass';
import type { GradeProfile } from '../../core/GradeGlowPass';
import { mark } from '../../core/perfMarks';
import type { Pacer } from '../../core/prepare';
import { AudioSystem } from '../../audio/AudioSystem';
import { CinemaSounds } from '../../audio/cinemaSounds';
import { hushCinema, prepareCinemaSound } from '../../audio/cinemaRig';
import { Music } from '../../audio/Music';
import { startOpeningPad } from '../../audio/openingPad';
import type { OpeningPad } from '../../audio/openingPad';
import { startHoleSound } from '../../audio/holeSound';
import type { HoleSound } from '../../audio/holeSound';
import { ShipSounds } from '../../audio/shipSounds';
import { CameraRig } from '../../cinema/cameraRig';
import { Flares } from '../../cinema/flares';
import { setLens } from '../../cinema/lens';
import { buildNebula } from '../../cinema/nebula';
import type { Nebula, NebulaLook } from '../../cinema/nebula';
import { ScreenStage } from '../../cinema/screenStage';
import { Star } from '../../cinema/star';
import { clamp01, mix, range, smooth, swell, track } from '../../cinema/timing';
import { ShipBeacons } from '../../galaxy/shipBeacons';
import { getPointSprite } from '../../galaxy/spaceDressing';
import { buildSpaceSky } from '../../galaxy/spaceSky';
import type { SpaceSky } from '../../galaxy/spaceSky';
import { buildAir } from '../../galaxy/planetAir';
import { PLANETS } from '../../galaxy/planetData';
import { buildPlanetInstance } from '../../galaxy/planetShader';
import type { PlanetInstance } from '../../galaxy/planetShader';
import { buildTitleShip } from '../../galaxy/title/titleShip';
import type { HullShade, TitleShip } from '../../galaxy/title/titleShip';
import { LensPass } from '../../galaxy/title/singularity/lensPass';
import { BentSky, SKY_LAYER } from './bentSky';
import { t as text } from '../../content/strings';
import { OPENING } from '../../content/tuning';
import { CameraPath, motion } from '../../motion';
import { HoldToSkip } from '../../ui/HoldToSkip';
import { StoryCard } from '../../ui/StoryCard';
import { UIManager } from '../../ui/UIManager';
import { orionSays, says } from '../../ui/say';
import { Crossing } from '../eva/Crossing';
import { CUT, TURNED, approach, glide, still, turned } from './approach';
import { Fleet, Glow, Hulk, Yard, anchorageHull, freighter, relayHull } from './hulks';
import { Infall } from './infall';
import type { Hole } from './infall';
import { Lounge } from './lounge';

/**
 * Everything in the story that is seen from outside the Wren (DECISIONS D-64), as one place: the ship of the
 * title screen (galaxy/title/titleShip.ts), the ships the signal has taken, the Anchorage, the relay, and the
 * skies they are under. It is made once, before the opening, and put aside whole while the player is aboard
 * (Engine.setScene's `keep`), so that every cut to the outside is already on the graphics card.
 *
 *  - `cruise`, the opening: along her side toward a lit window with people in it, and then round to the right, to the black hole on its way to her;
 *  - `adrift`: thrown out of the fold, dark and tumbling, as it shuts behind her;
 *  - `graveyard`: back from the Med Bay's glass until all of them are in view, and the glow they face;
 *  - `crossing` and `return`: the tether to the Meridian and back, in the player's hands (ship/eva);
 *  - `dock`: in to the Anchorage on her thrusters;
 *  - `jump`: out of the white, and then ordinary stars;
 *  - `relay`: home.
 *
 * The scene is staged on one clock a shot (seconds since it began): what is where is worked out from that, so
 * a slow frame slows all of it together. A cutscene can be skipped (hold Space); the crossings are played.
 */
export type Shot = 'cruise' | 'adrift' | 'graveyard' | 'crossing' | 'return' | 'dock' | 'jump' | 'relay';

type P3 = readonly [number, number, number];
type Key = readonly [at: number, eye: P3, look: P3, fov?: number];

/** A camera's way through a shot, always leaving one place for the next (timing.ts, track). */
class Rail {
  private readonly path: CameraPath;
  private readonly clock: (readonly [number, number])[];

  constructor(keys: readonly Key[]) {
    this.path = new CameraPath(keys.map(([, eye, look, fov]) => ({ position: new THREE.Vector3(...eye), target: new THREE.Vector3(...look), fov })), { pace: 'keys' });
    this.clock = keys.map(([at], i) => [at, i / (keys.length - 1)] as const);
  }

  apply(camera: THREE.PerspectiveCamera, t: number): void {
    this.path.apply(camera, track(t, this.clock));
  }
}

/** The hull is built 12 long; the shots are composed round a ship of about 9. */
const SHIP_SCALE = 0.72;
/** The room behind the window: its metres to the hull's own units, and where in the hull the middle of its glass is. */
const LOUNGE = { scale: 0.088, at: new THREE.Vector3(4.05, 0.12, 1.36) } as const;
const DEG = Math.PI / 180;
/** The way something is, so many degrees round to starboard from the way she is heading, and so many up. */
const toward = (yaw: number, pitch: number, out = new THREE.Vector3()): THREE.Vector3 => out.set(Math.cos(yaw * DEG) * Math.cos(pitch * DEG), Math.sin(pitch * DEG), Math.sin(yaw * DEG) * Math.cos(pitch * DEG));

const HOME_SKY: NebulaLook = { far: 0x0a1424, gas: 0x2c62a0, hot: 0x9cc4ff, star: 0xffd2a0 };
const HOME_GAINS: [number, number, number, number] = [0.08, 0.15, 0.06, 0.14];
const STRANGE_SKY: NebulaLook = { far: 0x070c14, gas: 0x24605e, hot: 0x7a8fd8, star: 0x8fe0d0 };
const STRANGE_GAINS: [number, number, number, number] = [0.07, 0.2, 0.09, 0.22];
const STRANGE_TURN = new THREE.Euler(0.9, 2.3, 0.4);
const LOOK = {
  /** Under way at two in the morning. */
  cruise: { exposure: 1.08, knee: 0.66, shoulder: 0.72, gamma: 1.06, toe: 0, cool: [0.88, 0.98, 1.1], warm: [1.08, 1.0, 0.92], vignette: 0.62 },
  dead: { exposure: 1.18, knee: 0.6, shoulder: 0.8, gamma: 1.12, toe: 0, cool: [0.8, 0.97, 1.12], warm: [1.1, 1.0, 0.86], vignette: 0.5 },
  graveyard: { exposure: 1.2, knee: 0.66, shoulder: 0.76, gamma: 1.12, toe: 0, cool: [0.82, 1.0, 1.08], warm: [1.02, 1.02, 0.96], vignette: 0.56 },
  harbour: { exposure: 1.14, knee: 0.64, shoulder: 0.78, gamma: 1.08, toe: 0, cool: [0.88, 0.97, 1.08], warm: [1.12, 1.0, 0.86], vignette: 0.56 },
  white: { exposure: 1.7, knee: 1.3, shoulder: 0.2, gamma: 1.3, toe: 0, cool: [0.9, 0.97, 1.08], warm: [1.02, 1.0, 1.0], vignette: 0.86 },
  home: { exposure: 1.1, knee: 0.68, shoulder: 0.7, gamma: 1.04, toe: 0, cool: [0.92, 0.98, 1.06], warm: [1.1, 1.0, 0.9], vignette: 0.62 },
} satisfies Record<string, GradeProfile>;

/** The white sky, from astern and then from everywhere. */
const WHITE_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const WHITE_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uAmount;
  uniform float uFill;
  uniform vec3 uFrom;
  varying vec3 vDir;
  void main() {
    float near = max(dot(normalize(vDir), uFrom) * 0.5 + 0.5, 0.0);
    float hot = mix(pow(near, 3.0), 1.0, uFill);
    vec3 col = mix(vec3(0.5, 0.58, 0.72), vec3(0.92, 0.92, 0.9), hot);
    gl_FragColor = vec4(col, clamp(uAmount * (0.55 + 0.75 * hot) * 1.15, 0.0, 1.0));
  }
`;

/** Stars going by along the ship's own axis while she is under way: how many, how fast, and the box they fill. */
const STREAK = { count: 200, lowCount: 90, trail: 0.045, half: 46, clearY: 2.4, clearZ: 4.4 } as const;
const CABIN = new THREE.Color(0xffc27a);

const FILL_DIR = new THREE.Vector3(0.45, 0.35, 0.82).normalize();

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _m3 = new THREE.Matrix3();
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _white = new THREE.Color(1, 1, 1);
const _tint = new THREE.Color();

/** The hole, where a shot has it. */
function holeAt(at: THREE.Vector3, about: THREE.Vector3): Hole {
  const axis = about.clone().normalize();
  const diskX = new THREE.Vector3().crossVectors(axis, new THREE.Vector3(0, 0, 1)).normalize();
  return { at, axis, diskX, diskZ: new THREE.Vector3().crossVectors(diskX, axis).normalize() };
}

/** What each shot is: how long, what is set up before its first frame, each frame, and once at a time. */
interface Staged {
  seconds: number;
  enter(): void;
  frame(t: number, dt: number): void;
  cues?: readonly (readonly [at: number, run: () => void])[];
  /** Over when it says so, not when its time is up: the crossings. */
  over?(): boolean;
  /** Its time is up, or it was skipped: before anything else is on the screen. */
  ended?(skipped: boolean): void;
  leave?(): void;
  /** In the player's hands: no bars, no skipping. */
  played?: boolean;
}

/** Starts what the first frame needs while the title screen waits. */
export function preloadOutside(): Promise<unknown> {
  return displayFontsReady();
}

export class OutsideScene implements GameScene {
  readonly kind = 'OutsideScene';
  readonly usesAO = false;
  readonly needsEnvironment = false;
  readonly unshadowed = true;
  readonly grade = GRADES.space;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 9000);
  /** Asked at the end of the opening: false while what comes after it is not ready to be seen. */
  until: (() => boolean) | null = null;
  /** Made for the opening, which has the hole in it: its lens is linked before the first frame. */
  opens = false;
  /** Judged by the governor nowhere: a step down for a cutscene's sake would follow the player aboard. */
  readonly governed = false;
  readonly looks = LOOK;

  ship!: TitleShip;
  shade!: HullShade;
  sky!: SpaceSky;
  nebula!: Nebula;
  star!: Star;
  fleet!: Fleet;
  glow!: Glow;
  meridian!: Hulk;
  screen!: ScreenStage;
  low = false;
  readonly rig = new CameraRig({ omega: 4.5, zeta: 0.55 });
  readonly flares = new Flares(10);
  /** The scene's two lamps: over the table in the opening, and then the suit's and TICK's in the crossings. */
  readonly lamps = [new THREE.PointLight(0xffc489, 0, 0, 2), new THREE.PointLight(0xffd2a0, 0, 0, 2)] as const;
  readonly keyDir = new THREE.Vector3(5, -0.1, -10).normalize();
  readonly starDir = new THREE.Vector3(5, -0.55, -10).normalize();
  /** Toward the soft light on the side of her that is turned to the eye. */
  readonly fillDir = FILL_DIR.clone();

  private engine!: Engine;
  private beacons!: ShipBeacons;
  private built!: Record<'key' | 'sun' | 'fill' | 'bounce' | 'lamps', THREE.Color>;
  private anchorage!: Hulk;
  private relay!: Hulk;
  private world: PlanetInstance | null = null;
  private worldAir: ReturnType<typeof buildAir> | null = null;
  private readonly eyeOf = new THREE.PerspectiveCamera();
  /** The opening's own: the room behind the lit window, what the hole draws in, and the sky with it in. Gone after it. */
  private lounge: Lounge | null = null;
  private infall: Infall | null = null;
  private bent: BentSky | null = null;
  private streaks!: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private dust!: THREE.Points;
  private white!: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly lens = new LensPass();
  private lensLinked: Promise<void> | null = null;
  private readonly grading: GradeProfile = { ...GRADES.space, cool: [...GRADES.space.cool], warm: [...GRADES.space.warm] };
  private readonly hullCut = { uCutMin: { value: new THREE.Vector3() }, uCutMax: { value: new THREE.Vector3() }, uCutAt: { value: new THREE.Vector3() }, uCutScale: { value: 1 }, uCut: { value: 0 } };

  private crossing: Crossing | null = null;
  /** What plays under the opening while it has no music of its own. */
  private pad: OpeningPad | null = null;
  private roar: HoleSound | null = null;
  private shots!: Record<Shot, Staged>;
  private shot: Staged | null = null;
  private name: Shot = 'cruise';
  private clock = 0;
  private next = 0;
  private rolling = false;
  private resolve: ((whole: boolean) => void) | null = null;
  private skip: HoldToSkip | null = null;
  private elapsed = 0;

  async init(pacer?: Pacer): Promise<void> {
    const engine = getActiveEngine();
    if (!engine) throw new Error('OutsideScene needs the engine');
    this.engine = engine;
    const { scene } = this;
    const low = (this.low = engine.getQualityTier() === 'low');
    const rest = () => pacer?.tick() ?? Promise.resolve();
    scene.background = new THREE.Color(0x010208);
    // The audio context costs ~50 ms on the main thread: here, behind the loading screen.
    AudioSystem.prepare();
    prepareCinemaSound();

    [this.ship] = await Promise.all([
      buildTitleShip(engine.renderer, {
        keyDir: this.keyDir,
        sunDir: this.starDir,
        bounceDir: new THREE.Vector3(0, -1, 0),
        fillDir: this.fillDir,
        // No world under this ship: its shader's planet is put where nothing reflects it.
        planetCenter: new THREE.Vector3(0, -1e6, 0),
        planetRadius: 1,
        planetLight: new THREE.Vector3(0, 1, 0),
      }),
      displayFontsReady(),
    ]);
    const { ship } = this;
    if (this.opens) this.cutHull();
    ship.setFade(1);
    ship.group.scale.setScalar(SHIP_SCALE);
    scene.add(ship.group);
    this.beacons = new ShipBeacons(ship);
    const u = (this.shade = ship.shade);
    u.uBounceColor.value.set(0x2a3a58);
    this.built = { key: u.uKeyColor.value.clone(), sun: u.uSunColor.value.clone(), fill: u.uFillColor.value.clone(), bounce: u.uBounceColor.value.clone(), lamps: u.uLampColor.value.clone() };
    await rest();

    this.sky = buildSpaceSky({ seed: 0x1a7 });
    scene.add(this.sky.group);
    this.nebula = await buildNebula(engine.renderer, { seed: 3, low, pace: () => pacer?.breathe() ?? Promise.resolve() });
    scene.add(this.nebula.mesh);
    this.dust = this.buildDust(low ? 90 : 200);
    this.streaks = this.buildStreaks(low ? STREAK.lowCount : STREAK.count);
    scene.add(this.dust, this.streaks);

    this.white = new THREE.Mesh(
      new THREE.SphereGeometry(4000, 24, 12),
      new THREE.ShaderMaterial({ vertexShader: WHITE_VERTEX, fragmentShader: WHITE_FRAGMENT, uniforms: { uAmount: { value: 0 }, uFill: { value: 0 }, uFrom: { value: new THREE.Vector3(-1, 0, 0) } }, side: THREE.BackSide, transparent: true, depthWrite: false }),
    );
    this.white.renderOrder = -1;
    scene.add(this.white);

    // The star in the lens, hidden by the hull when it passes behind it.
    this.star = new Star(this.starDir, { count: low ? 60 : 160, min: new THREE.Vector3(-26, -10, -30), size: new THREE.Vector3(56, 22, 46), stream: new THREE.Vector3(-0.5, 0.04, 0.05) });
    const behind = (centre: P3, half: P3) => this.star.occluders.push({ in: ship.body, centre: new THREE.Vector3(...centre), half: new THREE.Vector3(...half) });
    behind([0.4, 0.2, 0], [5.9, 1.5, 1.5]);
    behind([-2.6, 0.1, 0], [3.4, 0.9, 5.2]);
    scene.add(this.star.group, this.flares.mesh, ...this.lamps);
    await rest();

    if (this.opens) {
      this.lounge = new Lounge();
      this.lounge.group.scale.setScalar(LOUNGE.scale);
      this.lounge.group.position.copy(LOUNGE.at);
      ship.body.add(this.lounge.group);
      await rest();
      this.infall = new Infall({ low, asteroids: OPENING.HOLE.ASTEROIDS });
      for (const far of [this.sky.group, this.nebula.mesh, this.streaks]) far.traverse((o) => o.layers.set(SKY_LAYER));
      this.bent = new BentSky(this.lens, scene, this.camera);
      scene.add(this.infall.group);
      await this.infall.ready();
      await rest();
    }

    // What there is where the signal takes them, and the two places anybody lives.
    const ahead = new THREE.Vector3(1, 0.02, 0).normalize();
    this.fleet = new Fleet({
      count: low ? 90 : 150,
      seed: 0x6d1,
      glow: ahead,
      near: 13,
      far: 250,
      size: [3.4, 19],
      tall: 0.22,
      ranks: 0.78,
      // Not in front of the lens, nor on top of her; and most of them ahead, where the shot ends looking.
      clear: (p, size) =>
        p.x > -46 &&
        Math.hypot(p.x, p.z) > 11 + size * 0.7 &&
        !(p.x < 16 && p.z > -4 && Math.abs(p.y) < 9 + size * 0.3 && p.z < 32 + size) &&
        // And a lane down the middle of them, to the Meridian and on to the glow.
        !(p.x > 0 && Math.hypot(p.y, p.z) < 5 + size * 0.55 + p.x * 0.03),
    });
    this.glow = new Glow(330);
    await rest();
    this.meridian = new Hulk('meridian', freighter(new Yard(), Math.random, 0.7).build());
    this.anchorage = new Hulk('anchorage', anchorageHull());
    this.anchorage.shade.uLamps.value = 1.5;
    this.relay = new Hulk('relay', relayHull());
    this.relay.shade.uLamps.value = 1.3;
    scene.add(this.fleet.group, this.glow.mesh, this.meridian.mesh, this.anchorage.mesh, this.relay.mesh);
    this.buildWorld();
    await rest();
    this.crossing = new Crossing(this);
    await this.crossing.prepare();

    this.screen = new ScreenStage(engine, this, GRADES.space);
    await this.screen.prepare();
    this.shots = this.stageAll();
    this.cue(this.name);
  }

  /** Linking the hole's lens is ~0.7 s of the driver's time: asked for ahead, before the hole is there. */
  linkLens(): Promise<void> {
    return (this.lensLinked ??= this.lens.compile(this.engine.renderer).catch(() => {}));
  }

  /** The hull with a hole in it, where the room behind the window is. */
  private cutHull(): void {
    this.ship.group.traverse((o) => {
      const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
      if (!mesh.isMesh || !(mesh.name === 'title-ship-hull' || mesh.name === 'title-ship-markings')) return;
      const m = mesh.material;
      Object.assign(m.uniforms, this.hullCut);
      m.fragmentShader = m.fragmentShader
        .replace('varying vec3 vLocal;', 'varying vec3 vLocal;\n  uniform vec3 uCutMin;\n  uniform vec3 uCutMax;\n  uniform vec3 uCutAt;\n  uniform float uCutScale;\n  uniform float uCut;')
        .replace('void main() {', 'void main() {\n    vec3 cut = (vLocal - uCutAt) / uCutScale;\n    if (uCut > 0.5 && all(greaterThan(cut, uCutMin)) && all(lessThan(cut, uCutMax))) discard;');
    });
    this.hullCut.uCutMin.value.copy(Lounge.CUT.min);
    this.hullCut.uCutMax.value.copy(Lounge.CUT.max);
    this.hullCut.uCutAt.value.copy(LOUNGE.at);
    this.hullCut.uCutScale.value = LOUNGE.scale;
  }

  /** The world at home, the title screen's: under the relay, for the last shot. */
  private buildWorld(): void {
    const radius = 60;
    const at = new THREE.Vector3(34, -58, -62);
    const kethra = PLANETS.find((p) => p.id === 'kethra')!;
    const sun = new THREE.Vector3(-0.5, 0.42, 0.55);
    this.world = buildPlanetInstance({ ...kethra, radius }, at, at.clone().addScaledVector(sun, 4000), this.eyeOf, undefined, 0x8db09c);
    this.world.group.name = 'home-world';
    this.world.group.rotation.set(0.32, 1.2, -0.3);
    this.worldAir = buildAir(0x7fc4ff);
    this.worldAir.uniforms.uSunDir.value.copy(sun).normalize();
    this.worldAir.uniforms.uFade.value = 0.45;
    this.worldAir.mesh.scale.setScalar(radius);
    this.world.group.add(this.worldAir.mesh);
    this.scene.add(this.world.group);
  }

  private buildDust(count: number): THREE.Points {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions.set([-14 + Math.random() * 26, -4 + Math.random() * 9, 1.5 + Math.random() * 13], i * 3);
      const b = 0.1 + Math.random() * 0.2;
      colors.set([b * 0.8, b * 0.9, b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({ vertexColors: true, size: 0.035, map: getPointSprite(), sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  }

  /** The streaks' heads, in the ship's axes; each is drawn from its head back along +X. */
  private buildStreaks(count: number): THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> {
    const positions = new Float32Array(count * 6);
    const colors = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      let y = 0;
      let z = 0;
      do {
        y = -11 + Math.random() * 22;
        z = -34 + Math.random() * 44;
      } while (Math.hypot(y / STREAK.clearY, z / STREAK.clearZ) < 1);
      const x = (Math.random() * 2 - 1) * STREAK.half;
      positions.set([x, y, z, x, y, z], i * 6);
      const b = 0.2 + Math.random() * 0.6;
      colors.set([b * 0.85, b * 0.93, b, 0, 0, 0], i * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    lines.frustumCulled = false;
    return lines;
  }

  /** Moves the streaks for a frame, `speed` units a second: by her from bow to stern, or, less than nothing, the other way. */
  private fly(dt: number, speed: number, trail: number = STREAK.trail): void {
    const { material } = this.streaks;
    material.opacity = 0.85 * Math.min(1, Math.abs(speed) / 12);
    this.streaks.visible = material.opacity > 0.01;
    if (!this.streaks.visible) return;
    this.streaks.position.copy(this.ship.group.position);
    this.streaks.rotation.copy(this.ship.group.rotation);
    const attr = this.streaks.geometry.getAttribute('position') as THREE.BufferAttribute;
    const pos = attr.array as Float32Array;
    for (let i = 0; i < pos.length; i += 6) {
      let x = pos[i] - speed * dt;
      if (x < -STREAK.half) x += STREAK.half * 2;
      else if (x > STREAK.half) x -= STREAK.half * 2;
      pos[i] = x;
      pos[i + 3] = x + speed * trail;
    }
    attr.needsUpdate = true;
  }

  // ------------------------------------------------------------------ what every shot sets

  /** Everything away but the ship and the sky; a shot then puts back what it wants. */
  private strike(): void {
    const { ship } = this;
    for (const o of [this.fleet.group, this.glow.mesh, this.meridian.mesh, this.anchorage.mesh, this.relay.mesh, this.dust, this.streaks, this.white]) o.visible = false;
    if (this.world) this.world.group.visible = false;
    if (this.lounge) this.lounge.group.visible = false;
    if (this.infall) this.infall.group.visible = false;
    this.hullCut.uCut.value = 0;
    this.crossing?.hide();
    for (const lamp of this.lamps) lamp.intensity = 0;
    ship.group.visible = true;
    ship.group.position.set(0, 0, 0);
    ship.group.rotation.set(0, 0, 0);
    ship.group.scale.setScalar(SHIP_SCALE);
    this.fleet.group.scale.setScalar(1);
    this.fleet.group.position.set(0, 0, 0);
    this.glow.mesh.position.set(620, 12, 0);
    this.glow.sized(330);
    this.camera.near = 0.1;
    this.camera.up.set(0, 1, 0);
    this.star.level = 0;
    this.star.setDust(0);
    this.rig.rest();
    this.flares.off();
    this.beacons.port.light(0);
    this.beacons.starboard.light(0);
    const u = this.shade;
    u.uLampFront.value = -1e3;
    u.uLampStutter.value = 1;
    u.uTubes.value = 1;
    u.uCabinColor.value.setRGB(0, 0, 0);
    u.uMarkerColor.value.setRGB(0.86, 0.93, 1.0);
    this.fillDir.copy(FILL_DIR);
    this.lightUp(1);
    this.engine.setScreenEffect(null);
  }

  /** The light on the hull: `k` of the title's own, and `lamps` of her own lamps. */
  lightUp(k: number, lamps = 1, colour = this.built.lamps): void {
    const u = this.shade;
    u.uKeyColor.value.copy(this.built.key).multiplyScalar(k);
    u.uSunColor.value.copy(this.built.sun).multiplyScalar(k);
    u.uFillColor.value.copy(this.built.fill).multiplyScalar(k);
    u.uBounceColor.value.copy(this.built.bounce).multiplyScalar(k);
    u.uLampColor.value.copy(colour).multiplyScalar(lamps);
  }

  /** Which sky: the one with charts, or the one nobody has a chart of. */
  under(home: boolean, gain = 1): void {
    this.nebula.look(home ? HOME_SKY : STRANGE_SKY, home ? HOME_GAINS : STRANGE_GAINS);
    this.nebula.setGain(gain);
    for (const o of [this.nebula.mesh, this.sky.group]) {
      if (home) o.rotation.set(0, 0, 0);
      else o.rotation.copy(STRANGE_TURN);
    }
    this.sky.setBrightness(home ? 0.85 : 0.95);
  }

  sun(x: number, y: number, z: number, raise = 0.45): void {
    this.starDir.set(x, y, z).normalize();
    this.keyDir.copy(this.starDir);
    this.keyDir.y += raise;
    this.keyDir.normalize();
  }

  /** The two main engines, burning into the lens. */
  private burn(k: number, size = 0.55): void {
    const { ship } = this;
    ship.group.updateWorldMatrix(true, true);
    _tint.copy(this.shade.uEngineColor.value).lerp(_white, 0.22);
    [-1.92, 1.92].forEach((z, i) => this.flares.set(i, ship.body.localToWorld(_v.set(-5.35, 0.38, z)), _tint, k, size * ship.group.scale.x / SHIP_SCALE, 4.2 * k, 0.4));
  }

  /** Her two beacons, blinking in turn. */
  private blink(t: number, level: number): void {
    const on = (offset: number) => (t + offset) % 2.4 < 0.16;
    this.beacons.port.light(on(0) ? level : 0);
    this.beacons.starboard.light(on(1.2) ? level : 0);
  }

  /** The camera placed by its rail in the hull's own axes, so that it goes with her; `turn` may then point it another way, in those axes too. */
  private alongside(rail: Rail, t: number, turn?: (camera: THREE.PerspectiveCamera) => void): void {
    const { camera, ship } = this;
    rail.apply(camera, t);
    turn?.(camera);
    ship.group.updateWorldMatrix(true, true);
    camera.position.applyMatrix4(ship.body.matrixWorld);
    camera.quaternion.premultiply(_q.setFromRotationMatrix(_m4.extractRotation(ship.body.matrixWorld)));
  }

  /** Where the hole is as this frame's camera sees it, for the lens. */
  private aimLens(hole: Hole): void {
    const { camera } = this;
    const l = this.lens.uniforms;
    const view = camera.matrixWorldInverse;
    _v.copy(hole.at).applyMatrix4(view);
    l.uBH.value.copy(_v);
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    l.uTan.value.set(tanV * camera.aspect, tanV);
    const z = Math.min(_v.z, -1e-3);
    l.uBhUv.value.set((_v.x / -z / (tanV * camera.aspect)) * 0.5 + 0.5, (_v.y / -z / tanV) * 0.5 + 0.5);
    _m3.setFromMatrix4(view);
    l.uDiskN.value.copy(hole.axis).applyMatrix3(_m3).normalize();
    l.uDiskX.value.copy(hole.diskX).applyMatrix3(_m3).normalize();
    l.uDiskZ.value.copy(hole.diskZ).applyMatrix3(_m3).normalize();
  }

  /** The last of a frame: hands on the camera, the sky behind it, the star, the grade. */
  shoot(dt: number, look: GradeProfile, fov: number, other?: GradeProfile, k = 0): void {
    const { camera, screen } = this;
    this.rig.apply(camera, dt);
    setLens(camera, fov);
    this.flares.update();
    this.sky.update(camera);
    this.nebula.star.copy(this.starDir);
    this.nebula.update(camera);
    this.white.position.copy(camera.position);
    this.scene.updateMatrixWorld();
    this.star.update(camera, dt, this.elapsed);
    screen.blend(look, 1);
    if (other && k > 0) lerpGrade(screen.grade, other, k, screen.grade);
    screen.frame(camera);
  }

  // ------------------------------------------------------------------ the shots

  private stageAll(): Record<Shot, Staged> {
    return {
      cruise: this.cruise(),
      adrift: this.adrift(),
      graveyard: this.graveyard(),
      dock: this.dock(),
      jump: this.jump(),
      relay: this.relayed(),
      crossing: this.crossing!.staged('out'),
      return: this.crossing!.staged('back'),
    };
  }

  /**
   * The opening: the Wren under way among a few stars, and along her side to a lit window with people in it, as it was first made
   * (D-64). It went in at the window then. Now the eye runs down there and turns, slowly, to the right; and there is the hole, on
   * its way to her, with everything between them going into it: the gas of the nebula, dust, rocks, and the light itself.
   */
  private cruise(): Staged {
    const O = OPENING;
    const rail = new Rail([
      [0, [-13.2, 3.9, 12.6], [0.1, -0.4, 0.2], 44],
      [7, [-9.4, 2.7, 11.0], [0.9, -0.1, 0.6], 44],
      [13.5, [-2.6, 1.7, 8.4], [2.6, 0.1, 1.1], 43],
      [19.5, [2.6, 0.72, 4.6], [3.9, 0.12, 1.3], 41],
    ]);
    const hole = holeAt(new THREE.Vector3(), new THREE.Vector3(...O.HOLE.AXIS));
    /** Where the eye comes to rest, and the way to the hole from there. */
    const home = new THREE.Vector3();
    const there = new THREE.Vector3();
    const look = new THREE.Vector3();
    const light = new THREE.Color();
    /** Each asteroid going by the eye, and coming apart: heard, unless the picture stands still. */
    const heard = (at: number, sound: () => void): [number, () => void] => [at, () => motion.reduced || sound()];
    const rocks = O.HOLE.ASTEROIDS.flatMap(({ at, breaks, size, right }) => [
      heard(at - 0.9, () => CinemaSounds.boulder(size / 2.2, right / 8, 0.45)),
      heard(breaks, () => CinemaSounds.sunder(size / 2.2, 0.4)),
    ]).sort(([a], [b]) => a - b);
    return {
      seconds: CUT,
      over: () => this.clock >= CUT && (this.until?.() !== false || this.clock >= O.LONGEST),
      enter: () => {
        this.under(true);
        this.dust.visible = true;
        this.ship.group.rotation.set(0.05, 0, 0.03);
        if (this.lounge) this.lightLounge(this.lounge);
        this.ship.update(this.elapsed, 1, 0);
        this.alongside(rail, glide(TURNED), (camera) => camera.lookAt(look.copy(camera.position).add(toward(O.TO.YAW, O.TO.PITCH, _v))));
        this.camera.updateMatrixWorld();
        this.camera.matrixWorld.extractBasis(_v, _w, look);
        this.infall?.stage(home.copy(this.camera.position), _v, _w);
      },
      cues: [
        [0.1, () => Music.play('opening')],
        [O.CAPTION_AT, () => void StoryCard.foot(text('pro.caption'), O.CAPTION_HOLD)],
        ...rocks,
      ],
      frame: (t, dt) => {
        const { camera, ship, shade, infall } = this;
        if (this.rolling) this.accompany(t);
        const view = motion.reduced ? still(t) : { at: t, since: 0, dark: 0 };
        const { at } = view;
        const h = approach(at);
        const { near } = h;
        /** What hangs still in the air about her is gone by the time that anything is seen to move. */
        const calm = 1 - smooth(range(at, 8, 11.5));

        // The Wren under way, as she was first seen.
        this.sun(5, -0.55, -10, 0.6);
        this.lightUp(0.12 + 0.88 * smooth(t / 1.8));
        ship.update(this.elapsed, 1, 0);
        shade.uCabinColor.value.copy(CABIN).multiplyScalar(1.1);
        this.blink(t, 7);
        this.fly(dt, motion.reduced ? 4 * Math.sign(h.wind) : h.wind);
        const round = turned(at);
        this.alongside(rail, glide(at), round === 0 ? undefined : (c) => {
          c.getWorldDirection(look);
          const yaw = Math.atan2(look.z, look.x) / DEG;
          const pitch = Math.asin(look.y) / DEG;
          c.lookAt(look.copy(c.position).add(toward(mix(yaw, h.lookYaw, round), mix(pitch, h.lookPitch, round), _v)));
        });
        if (this.lounge) {
          this.lamps.forEach((lamp, i) => lamp.position.copy(ship.body.localToWorld(_v.copy(Lounge.LAMPS[i]).multiplyScalar(LOUNGE.scale).add(LOUNGE.at))));
          this.lounge.update(dt, 0);
        }
        this.burn(0.85 * smooth(1.4 * clamp01(-_w.copy(camera.position).sub(ship.group.position).normalize().x)));
        this.rig.handheld = 0.3;
        this.rig.rumble(0.42 * near ** 3);
        this.star.level = 0.85 * (1 - smooth(range(at, 9.5, 12.5)));
        this.star.setDust(0.45 * calm);
        (this.dust.material as THREE.PointsMaterial).opacity = calm;

        // What is coming, and all that is going into it.
        toward(h.yaw, h.pitch, there);
        hole.at.copy(home).addScaledVector(there, O.HOLE.RADIUS / h.size);
        if (infall) {
          infall.group.visible = h.on;
          const seen = Math.min(1, h.size / 0.03);
          if (h.on) infall.update({ hole, rs: O.HOLE.RADIUS, way: there, t: at, falling: h.falling, dust: 0.75 * seen * seen, gas: mix(0.9, 0.72, near) * seen, light: mix(0.42, 1, near) });
        }
        // Its light on her: the blue of the night on this side of her comes round to it, and hardens.
        this.fillDir.copy(FILL_DIR).lerp(there, 0.55 * near).normalize();
        shade.uFillColor.value.lerp(light.setRGB(0.95, 1.06, 1.25), near);
        this.screen.fx.uniforms.uFade.value = view.dark;
        this.shoot(dt, LOOK.cruise, camera.fov);
        // The star is out of the picture by now: what edges her, and glints in her, is the hole.
        this.starDir.lerp(there, near).normalize();
        shade.uSunColor.value.lerp(light.setRGB(3.3, 3.1, 2.8), near);

        // The lens stands in for the sky while there is something to bend it; and for a moment at the start, under the black, for its first use.
        const bent = h.on || t < 0.25;
        this.bent?.show(bent);
        if (!bent) return;
        const l = this.lens.uniforms;
        const big = smooth(range(h.size, 0.006, 0.03));
        l.uRs.value = h.on ? O.HOLE.RADIUS : 0;
        // Each pixel of the disk is as bright from near by, and there are more of them: it is held down as it comes, or it is all one white.
        l.uDiskGain.value = mix(0.8, 0.34, near);
        l.uDiskOut.value = 10;
        l.uDiskHeat.value = 1.25;
        l.uTime.value = h.turn + 0.12 * view.since;
        l.uFar.value = 12;
        l.uReach.value = mix(14, 26, near);
        l.uSteps.value = this.low ? 56 : 90;
        l.uRing.value = mix(0.8, 0.36, near);
        l.uRingFine.value = mix(3.2, 8, near);
        l.uRim.value.set(mix(3.2, 2.7, big), mix(4.6, 3.6, big));
        l.uSwirl.value = 0.7 * near;
        l.uEat.value = l.uCA.value = l.uFlash.value = l.uHaze.value = l.uShift.value = 0;
        l.uShock.value.set(-1, 0, 0.05);
        l.uImplode.value.set(1, 0, 0.02);
        this.aimLens(hole);
        if (h.on && this.rolling) {
          this.roar ??= startHoleSound();
          this.roar?.frame(near, 2 * l.uBhUv.value.x - 1);
        }
      },
      // All of it goes at once with the picture: what comes next is a quiet room.
      ended: (skipped) => {
        this.pad?.stop(skipped ? 0.8 : 0.4);
        this.roar?.stop(skipped ? 0.4 : 0.1);
      },
      leave: () => {
        // Seen once: the room and the people in it, and what the hole had round it, are not wanted again.
        this.bent?.dispose();
        this.lounge?.dispose();
        this.infall?.dispose();
        this.bent = this.lounge = this.infall = null;
        // The lens over the whole picture, for when she is thrown out of the fold.
        void this.linkLens();
      },
    };
  }

  /** The room behind the lit window, for the opening: its lamp and the one along its back, and the light on the frame round it. */
  private lightLounge(lounge: Lounge): void {
    lounge.group.visible = true;
    this.hullCut.uCut.value = 1;
    const s = LOUNGE.scale * SHIP_SCALE;
    this.lamps[0].color.set(0xffb978);
    this.lamps[1].color.set(0xffd2a0);
    this.lamps[0].intensity = 34 * s * s;
    this.lamps[1].intensity = 15 * s * s;
    const { shade } = lounge.frame;
    shade.uKeyColor.value.copy(this.built.key).multiplyScalar(0.34);
    shade.uFillDir.value.set(0.2, 0.35, 0.9).normalize();
    shade.uFillColor.value.setRGB(0.2, 0.26, 0.36);
    shade.uGlowColor.value.setRGB(0, 0, 0);
  }

  /** The opening's own music, if there is any; and something in its place until there is. */
  private accompany(t: number): void {
    if (Music.hasTrack('opening')) this.pad?.stop(2);
    else this.pad ??= startOpeningPad(t);
  }

  /** Out of the fold: dark, turning over and over, as what threw her out shuts behind her. */
  private adrift(): Staged {
    const hole = holeAt(new THREE.Vector3(15, 9.5, -58), new THREE.Vector3(0.24, 0.93, 0.28));
    const turning = new THREE.Vector3(0.62, 0.3, 0.42);
    const body = new THREE.Quaternion();
    const SHUT = 3.5;
    let disk = 0;
    return {
      seconds: 9.4,
      enter: () => {
        this.under(false);
        this.sun(-3.4, 1.4, -6, 0.5);
        body.setFromEuler(new THREE.Euler(0.5, 0.7, 0.35));
        disk = 0;
      },
      cues: [
        [0.05, () => {
          CinemaSounds.groan(-0.3, 0.1);
          CinemaSounds.windDown(2.8);
        }],
        [SHUT - 0.7, () => CinemaSounds.inhale(0.7)],
        [SHUT, () => {
          CinemaSounds.transit(0.4);
          if (!motion.reduced) this.rig.hit(0.3, { z: 0.4, roll: 0.03 });
        }],
        [SHUT + 1.5, () => void StoryCard.foot(text('pro.nochart'), 2.2)],
        [SHUT + 3.0, () => CinemaSounds.groan(0.3, 0.06)],
      ],
      frame: (t, dt) => {
        const { camera, ship } = this;
        const open = 1 - smooth(range(t, 0.2, SHUT));
        const flash = t >= SHUT ? Math.exp(-(t - SHUT) * 9) : 0;
        // Lit by the disk while there is one, and after that by a star nobody has a name for.
        this.lightUp(0.5 * smooth(range(t, 1.6, 5)) + 0.08, 0);
        const u = this.shade;
        u.uSunColor.value.lerp(_tint.setRGB(1.5, 0.86, 0.42), open).multiplyScalar(0.4 + 1.3 * open);
        this.starDir.set(-3.4, 1.4, -6).lerp(_v.copy(hole.at).normalize().multiplyScalar(7), open).normalize();
        ship.update(this.elapsed, 0, 0);
        u.uPower.value *= 0.05;
        // A body with momentum: it tumbles about an axis that wanders, and slows only a little.
        const rate = motion.reduced ? 0.25 : 1.15 - 0.5 * smooth(range(t, 0, 7));
        _w.set(turning.x + 0.2 * Math.sin(t * 0.7), turning.y + 0.18 * Math.sin(t * 0.5 + 1), turning.z + 0.2 * Math.sin(t * 0.6 + 2)).multiplyScalar(rate);
        const angle = _w.length() * dt;
        if (angle > 0) body.multiply(_q.setFromAxisAngle(_w.normalize(), angle));
        ship.group.quaternion.copy(body);
        const from = smooth(range(t, -1.2, 3.4));
        ship.group.position.set(mix(1.9, -0.8, from) - 0.12 * t, mix(-0.9, 0, from) + 0.05 * t, mix(-19, -2, from) + 0.18 * t);
        camera.position.set(-1.5 + 0.06 * t, 1.3, 14.5 - 0.1 * t);
        camera.up.set(0, 1, 0);
        camera.lookAt(mix(1.4, 0.2, from), mix(0.9, 0.35, from), -4);
        this.rig.handheld = 0.35;
        this.rig.apply(camera, dt);
        setLens(camera, 46);
        this.sky.setBrightness(0.95 + 0.5 * flash);
        this.nebula.setGain(smooth(range(t, SHUT, SHUT + 2.4)) * 0.9 + 0.1);
        this.star.level = 0.55 * smooth(range(t, SHUT + 0.8, SHUT + 3));
        this.flares.update();
        this.sky.update(camera);
        this.nebula.star.copy(this.starDir);
        this.nebula.update(camera);
        this.scene.updateMatrixWorld();
        this.star.update(camera, dt, this.elapsed);
        lerpGrade(GRADES.space, LOOK.dead, 1, this.grading);
        this.grading.exposure *= 1 + 0.35 * flash - 0.2 * open;
        this.engine.setGrade(this.grading);

        // The lens itself: the same hole that took her in, from the other side, closing.
        const l = this.lens.uniforms;
        const on = t < SHUT + 1.1;
        this.lens.enabled = on;
        this.lens.uniforms.uRim.value.set(2.62, 3.15);
        this.lens.uniforms.uRingFine.value = 3.2;
        this.engine.setScreenEffect(on ? this.lens : null);
        if (!on) return;
        disk += dt * (0.8 + 3.2 * (1 - open));
        const rs = t < SHUT ? 0.05 + 3.1 * open ** 1.3 : 0.05 * Math.exp(-(t - SHUT) * 8);
        l.uRs.value = rs;
        l.uDiskGain.value = t < SHUT ? 0.95 * open ** 0.4 * smooth(range(open, 0, 0.12)) : 0;
        l.uDiskOut.value = 4 + 6 * open;
        l.uDiskHeat.value = 0.85 + 0.3 * (1 - open);
        l.uTime.value = disk;
        l.uFar.value = Math.max(l.uDiskOut.value + 2, 9);
        l.uReach.value = 3 * l.uFar.value;
        l.uSteps.value = this.low ? 56 : 80;
        l.uRing.value = 0.85 * open + 1.6 * flash;
        l.uFlash.value = motion.reduced ? 0 : 0.55 * flash;
        l.uSwirl.value = motion.reduced ? 0 : 0.5 * open + 0.7 * smooth(range(t, SHUT - 1, SHUT)) * (t < SHUT ? 1 : flash);
        const since = t - SHUT;
        l.uShock.value.set(since >= 0 && !motion.reduced ? since * 1.5 : -1, since >= 0 ? 0.035 * Math.exp(-since * 2) : 0, 0.05 + 0.08 * Math.max(0, since));
        l.uImplode.value.set(1.2 * (1 - range(t, SHUT - 0.7, SHUT)) ** 1.6, t > SHUT - 0.7 && t < SHUT ? smooth(range(t, SHUT - 0.7, SHUT - 0.2)) : 0, 0.02);
        l.uCA.value = 0.008 + 0.03 * flash;
        l.uEat.value = 0;
        l.uHaze.value = 0;
        l.uShift.value = 0;
        this.aimLens(hole);
      },
      leave: () => {
        this.lens.enabled = false;
        this.engine.setScreenEffect(null);
      },
    };
  }

  /** The pull-out: from the glass the player was behind, back and up, until it is plain where she is. */
  private graveyard(): Staged {
    const rail = new Rail([
      [0, [2.3, 0.9, 2.6], [1.5, 0.35, 0.4], 46],
      [3.6, [0.2, 2.5, 7.2], [0.8, 0.2, -0.4], 46],
      [8, [-10.5, 6.4, 14.5], [6, 0.4, -3], 47],
      [12.6, [-22, 9.6, 17.5], [30, 0.8, -9], 48],
      [19.5, [-25.5, 10.6, 18.2], [38, 1.2, -10.5], 48],
      [25, [-27, 11, 18.6], [40, 1.3, -11], 48],
    ]);
    // The one that answers: a long way off, near where the shot ends looking.
    const friend = new THREE.Vector3(150, 13, -56);
    const colour = new THREE.Color(1, 0.86, 0.6);
    const BLINKS = [8.6, 9.25, 9.9];
    return {
      seconds: 24,
      enter: () => {
        this.under(false, 0.8);
        this.sun(-0.55, 0.6, 0.62, 0.3);
        this.fleet.group.visible = this.glow.mesh.visible = this.meridian.mesh.visible = true;
        // Four hundred metres off the bow, and like the rest of them from here.
        const { mesh: wreck, shade: hers } = this.meridian;
        wreck.position.set(55, 0, 0);
        wreck.rotation.set(0.05, 0, 0);
        wreck.scale.setScalar(0.62);
        hers.uKeyDir.value.copy(this.keyDir);
        hers.uKeyColor.value.setRGB(0.36, 0.44, 0.58);
        hers.uGlowColor.value.setRGB(0.8, 1.06, 1.04);
        hers.uHazeFar.value = 330;
        hers.uPanel.value = 1.1;
        const { shade } = this.fleet;
        shade.uHazeFar.value = 330;
        shade.uKeyDir.value.copy(this.keyDir);
        shade.uKeyColor.value.setRGB(0.36, 0.44, 0.58);
        shade.uGlowColor.value.setRGB(0.8, 1.06, 1.04);
        shade.uAmbient.value.setRGB(0.012, 0.018, 0.026);
      },
      cues: [
        [0.05, () => CinemaSounds.transit(3)],
        [2.6, () => CinemaSounds.hollow()],
        ...BLINKS.map((at) => [at, () => ShipSounds.ping()] as const),
        [10.9, () => {
          ShipSounds.squelch();
          says('radio', 'radio.wren');
        }],
        [16.1, () => orionSays('orion.pulse')],
        // The end of the act, over all of them.
        [19.4, () => void StoryCard.act(text('act.2'))],
      ],
      frame: (t, dt) => {
        const { ship } = this;
        this.lightUp(0.42, 0.8);
        this.shade.uSunColor.value.setRGB(0.5, 0.9, 0.92).multiplyScalar(0.9);
        ship.update(this.elapsed, 0, 0.5);
        this.shade.uPower.value *= 0.12;
        this.shade.uCabinColor.value.copy(CABIN).multiplyScalar(0.7);
        this.blink(t, 5);
        // Behind her is the glow: that is where the light round her edges comes from.
        this.starDir.set(1, 0.05, -0.12).normalize();
        rail.apply(this.camera, motion.reduced ? 15 : t);
        this.rig.handheld = 0.16;
        this.glow.update(this.elapsed, 0.8 + (motion.reduced ? 0 : 0.1 * Math.sin(t * 0.8)));
        let lit = 0;
        for (const at of BLINKS) lit = Math.max(lit, swell(t, at, 0.06, 0.2, 0.22));
        this.flares.set(2, friend, colour, 1.5 * lit, 7.5, 30 * lit, 1);
        this.shoot(dt, LOOK.graveyard, this.camera.fov);
      },
    };
  }

  /** In to the Anchorage, on her thrusters. */
  private dock(): Staged {
    const rail = new Rail([
      [0, [-13.5, 3.2, 12.5], [7, 0.4, -4], 44],
      [5, [-10.4, 2.5, 11.6], [9, 0.2, -5.5], 43],
      [9.6, [-7.8, 2.0, 11.0], [10, 0.2, -6], 42],
    ]);
    return {
      seconds: 9.2,
      enter: () => {
        this.under(false, 0.7);
        this.sun(-0.4, 0.5, 0.75, 0.25);
        this.fleet.group.visible = this.glow.mesh.visible = true;
        this.fleet.shade.uHazeFar.value = 160;
        const { mesh, shade } = this.anchorage;
        mesh.visible = true;
        mesh.position.set(25, 1.0, -3.5);
        mesh.scale.setScalar(0.37);
        shade.uKeyDir.value.copy(this.keyDir);
        shade.uKeyColor.value.setRGB(0.62, 0.66, 0.74);
        shade.uGlowDir.value.set(1, 0.02, 0).normalize();
        shade.uGlowColor.value.setRGB(0.4, 0.55, 0.55);
        shade.uFillColor.value.setRGB(0.1, 0.09, 0.09);
        shade.uHazeFar.value = 130;
        shade.uPanel.value = 0.8;
      },
      cues: [
        [0.05, () => CinemaSounds.transit(4)],
        [1.6, () => CinemaSounds.cough(0.25, -0.3)],
        [4.2, () => CinemaSounds.cough(0.2, 0.3)],
        [7.0, () => ShipSounds.groan()],
      ],
      frame: (t, dt) => {
        const { ship, anchorage } = this;
        const k = t / 9.6;
        this.lightUp(0.62, 0.9);
        ship.group.position.set(mix(-3.4, 3.2, 1 - (1 - k) ** 2), 0.1 * Math.sin(t * 0.4), mix(0.6, -1.6, k));
        ship.group.rotation.set(0.02 * Math.sin(t * 0.5), mix(0.02, 0.28, smooth(k)), 0.012 * Math.sin(t * 0.37));
        const puff = Math.max(swell(t, 1.6, 0.1, 0.5, 0.6), 0.8 * swell(t, 4.2, 0.1, 0.4, 0.6));
        ship.update(this.elapsed, 0.14 + 0.3 * puff, 0.3);
        this.shade.uCabinColor.value.copy(CABIN).multiplyScalar(0.9);
        this.blink(t, 6);
        anchorage.mesh.rotation.y = 0.4 + t * 0.012;
        rail.apply(this.camera, motion.reduced ? 6 : t);
        this.rig.handheld = 0.18;
        this.burn(0.1 + 0.3 * puff);
        this.glow.update(this.elapsed, 0.6);
        this.shoot(dt, LOOK.harbour, this.camera.fov);
      },
    };
  }

  /** Out of the white sky; nothing; and then stars that somebody has a chart of. */
  private jump(): Staged {
    const GONE = 2.3;
    const BACK = 4.0;
    return {
      seconds: 9.8,
      enter: () => {
        this.under(false);
        this.fleet.group.visible = false;
      },
      cues: [
        [0.05, () => CinemaSounds.whiteSky()],
        [0.4, () => CinemaSounds.ignite(1.4)],
        [GONE - 0.2, () => CinemaSounds.leap()],
      ],
      frame: (t, dt) => {
        const { camera, ship } = this;
        const after = t >= BACK;
        if (after) {
          if (t - dt < BACK) {
            this.under(true);
            this.sun(5, 1.2, -9, 0.5);
          }
          const s = t - BACK;
          this.lightUp(smooth(s / 1.6));
          ship.group.position.set(mix(-7.5, -0.6, 1 - Math.exp(-s * 0.9)) + 0.1 * s, 0, 0);
          ship.group.rotation.set(0.04, 0, 0.03);
          ship.update(this.elapsed, 0.35 * Math.exp(-s * 0.8), 0.5);
          this.shade.uCabinColor.value.copy(CABIN).multiplyScalar(1.2);
          this.blink(s, 7);
          this.burn(0.5 * Math.exp(-s * 0.9));
          this.fly(dt, 7 * Math.exp(-s * 1.2));
          camera.position.set(-3.2 + 0.12 * s, 2.0, 12.4);
          camera.up.set(0, 1, 0);
          camera.lookAt(-0.4, 0.3, 0);
          this.white.visible = false;
          this.star.level = 0.8 * smooth((s - 0.3) / 2);
          this.sky.setBrightness(0.85 * smooth(s / 1.4));
          this.nebula.setGain(smooth(s / 1.8));
          this.rig.handheld = 0.14;
          this.shoot(dt, LOOK.home, 44);
          return;
        }
        // Ahead of her, looking back: the white comes from behind, she is a black shape on it, and her engines light.
        const lit = smooth(range(t, 0.45, 1.5));
        const go = smooth(range(t, GONE - 0.75, GONE)) ** 2;
        const dark = smooth(range(t, GONE - 0.05, GONE + 0.12));
        this.lightUp(0.02, 1.2 * (1 - go));
        ship.group.position.set(go * 46, 0, 0);
        ship.group.scale.set(SHIP_SCALE * (1 + 2.6 * go), SHIP_SCALE, SHIP_SCALE);
        ship.update(this.elapsed, lit, 0);
        this.burn(1.6 * lit * (1 - go), 0.9);
        camera.position.set(-15.5, 2.2, 8.6);
        camera.up.set(0, 1, 0);
        camera.lookAt(3 + 6 * go, 0.4, 0);
        const w = this.white.material.uniforms;
        this.white.visible = dark < 1;
        w.uFrom.value.set(1, 0.08, -0.5).normalize();
        w.uFill.value = 1 - 0.35 * lit;
        w.uAmount.value = (1 - dark) * (1 - 0.4 * go);
        this.star.level = 0;
        this.sky.setBrightness(0);
        this.nebula.setGain(0);
        ship.group.visible = dark < 1;
        this.fly(dt, 60 + 340 * go, 0.05 + 0.1 * go);
        this.streaks.visible &&= dark < 1;
        if (!motion.reduced) this.rig.rumble(0.35 * lit);
        this.shoot(dt, LOOK.dead, 46 + 8 * go, LOOK.white, 0.85 * (1 - dark));
        if (dark >= 1) ship.group.scale.setScalar(SHIP_SCALE);
        if (t + dt >= BACK) ship.group.visible = true;
      },
    };
  }

  /** The last shot: the Wren at the relay, over the world she left. */
  private relayed(): Staged {
    const rail = new Rail([
      [0, [-9.5, 3.4, 13.6], [2.4, 0.1, -2], 42],
      [8, [-7.4, 2.9, 12.6], [2.6, 0.2, -2.2], 42],
    ]);
    return {
      seconds: 7.6,
      enter: () => {
        this.under(true);
        this.sun(-0.5, 0.42, 0.55, 0.25);
        if (this.world) this.world.group.visible = true;
        const { mesh, shade } = this.relay;
        mesh.visible = true;
        mesh.position.set(12.4, 2.4, -7.5);
        mesh.scale.setScalar(0.3);
        mesh.rotation.set(0.1, 0.7, 0.05);
        shade.uKeyDir.value.copy(this.keyDir);
        shade.uKeyColor.value.setRGB(1.5, 1.42, 1.28);
        shade.uFillColor.value.setRGB(0.16, 0.24, 0.3);
        shade.uGlowColor.value.setRGB(0, 0, 0);
        shade.uHazeFar.value = 1e6;
        shade.uPanel.value = 1.6;
      },
      cues: [[0.05, () => CinemaSounds.hollow()]],
      frame: (t, dt) => {
        const { ship } = this;
        this.lightUp(0.95);
        ship.group.rotation.set(0.03, 0.1, 0.02);
        ship.group.position.set(0.05 * t, 0, 0);
        ship.update(this.elapsed, 0, 0.6);
        this.shade.uPower.value *= 0.3;
        this.shade.uCabinColor.value.copy(CABIN).multiplyScalar(1.2);
        this.blink(t, 7);
        this.relay.mesh.rotation.y = 0.7 + t * 0.03;
        rail.apply(this.camera, motion.reduced ? 4 : t);
        this.eyeOf.position.copy(this.camera.position);
        this.world?.update(this.elapsed, dt);
        this.rig.handheld = 0.12;
        const beacon = t % 1.8 < 0.14 ? 1 : 0;
        this.flares.set(3, _v.set(12.4, -0.5, -7.5), _tint.setRGB(1, 0.35, 0.25), 0.9 * beacon, 0.5, 0, 0.3);
        this.shoot(dt, LOOK.home, this.camera.fov);
      },
    };
  }

  // ------------------------------------------------------------------ playing one

  /** Sets a shot up at its first frame, before it is on the screen. */
  cue(shot: Shot): void {
    this.name = shot;
    this.shot = this.shots[shot];
    this.clock = 0;
    this.next = 0;
    this.rolling = false;
    this.strike();
    this.shot.enter();
    if (shot === 'adrift') void this.linkLens();
  }

  /** What is on now. */
  get showing(): Shot {
    return this.name;
  }

  onEnter(): void {
    this.screen.begin();
  }

  /** Plays the shot that is set up. Settles when it is over (true), or skipped (false). */
  play(): Promise<boolean> {
    const { shot } = this;
    if (!shot) return Promise.resolve(true);
    UIManager.setLookPromptEnabled(false);
    UIManager.setCrosshairVisible(false);
    UIManager.setPrompt(null);
    UIManager.showLetterbox(!shot.played);
    this.rolling = true;
    if (!shot.played) {
      this.skip = new HoldToSkip({ onSkip: () => this.end(true) });
      this.skip.show();
    }
    mark(`outside:${this.name}`);
    return new Promise((resolve) => (this.resolve = resolve));
  }

  private end(skipped: boolean): void {
    if (!this.rolling) return;
    this.rolling = false;
    this.skip?.dispose();
    this.skip = null;
    this.shot?.ended?.(skipped);
    // What is written at the foot of a shot goes with it: a cut takes everything at once.
    document.querySelectorAll('.story-card.at-foot').forEach((el) => el.remove());
    if (skipped) {
      hushCinema();
      UIManager.clearCaption();
      document.querySelectorAll('.story-card.act-card').forEach((el) => el.remove());
    }
    const { resolve } = this;
    this.resolve = null;
    resolve?.(!skipped);
  }

  /** The shot is off the screen: whatever it held is let go. */
  strikeSet(): void {
    this.shot?.leave?.();
    this.screen.end();
    this.shot = null;
  }

  update(dt: number): void {
    const { shot } = this;
    this.elapsed += dt;
    if (!shot) return;
    if (this.rolling) this.clock += dt;
    // Drawn on past its end, under the cover that is coming down over it.
    shot.frame(this.clock, dt);
    if (!this.rolling) return;
    const cues = shot.cues ?? [];
    while (this.next < cues.length && this.clock >= cues[this.next][0]) cues[this.next++][1]();
    if (shot.over ? shot.over() : this.clock >= shot.seconds) this.end(false);
  }

  onResize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.end(false);
    this.pad?.stop(0.2);
    this.roar?.stop(0.1);
    this.crossing?.dispose();
    this.lounge?.dispose();
    this.infall?.dispose();
    this.bent?.dispose();
    this.ship.dispose();
    this.beacons.dispose();
    this.screen.dispose();
    this.nebula.dispose();
    this.star.dispose();
    this.flares.dispose();
    this.fleet.dispose();
    this.glow.dispose();
    this.meridian.dispose();
    this.anchorage.dispose();
    this.relay.dispose();
    this.lens.dispose();
    this.white.geometry.dispose();
    this.white.material.dispose();
    this.world?.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
    for (const p of [this.dust, this.streaks]) {
      p.geometry.dispose();
      (p.material as THREE.Material).dispose();
    }
  }
}

