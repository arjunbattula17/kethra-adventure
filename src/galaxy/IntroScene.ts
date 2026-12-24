import * as THREE from 'three';
import type { GameScene } from '../core/Engine';
import { getActiveEngine } from '../core/EngineRegistry';
import { displayFontsReady } from '../core/loadFonts';
import { UIManager } from '../ui/UIManager';
import { HoldToSkip } from '../ui/HoldToSkip';
import { AudioSystem } from '../audio/AudioSystem';
import { Music } from '../audio/Music';
import { t, wordCount } from '../content/strings';
import type { StringKey } from '../content/strings';
import { buildTitleShip } from './title/titleShip';
import type { HullShade, TitleShip } from './title/titleShip';
import { ShipBeacons } from './shipBeacons';
import { getPointSprite } from './spaceDressing';
import { buildSpaceSky } from './spaceSky';
import type { SpaceSky } from './spaceSky';
import { GRADES } from '../core/GradeGlowPass';
import { CameraPath, motion } from '../motion';
import type { Pacer } from '../core/prepare';
import { CinemaSounds } from '../audio/cinemaSounds';
import { hushCinema, prepareCinemaSound } from '../audio/cinemaRig';
import { CameraRig } from '../cinema/cameraRig';
import { Flares } from '../cinema/flares';
import { buildNebula } from '../cinema/nebula';
import type { Nebula, NebulaLook } from '../cinema/nebula';
import { setLens } from '../cinema/lens';
import { ScreenStage } from '../cinema/screenStage';
import { Sparks } from '../cinema/sparks';
import { Star } from '../cinema/star';
import { decay, mix, range, smooth, swell, track } from '../cinema/timing';
import { lerpGrade } from '../core/GradeGlowPass';
import type { GradeProfile } from '../core/GradeGlowPass';
import { mark } from '../core/perfMarks';

/**
 * The opening cinematic, "Cold Start": the moment the Wren died, and the moment it came back.
 *
 * The Wren crosses the dark with its lights on, engines warm, a blue sky it has charts for all round it.
 * The stars draw in a breath, and the sky goes white (light from everywhere at once, as the final travel
 * log describes): the hull is a black shape with the light streaming round it, and every system on it
 * dies. When the white goes it is another sky. The Wren drifts, cold. Then the port beacon blinks, a wave of amber emergency light sweeps its lamps
 * bow to stern, the engine chambers warm, a glow settles into the bridge, and the engines try
 * three times and die, which is what the rest of the game is about repairing.
 *
 * The hull is the title screen's (title/titleShip.ts), in the title's own light: the ship the player
 * saw before New game is the one that flies here, and the one that leaves in the ending. It has its
 * own shader, so this scene has no lights: what falls on it and what it lights are its uniforms.
 *
 * Four lines of exposition ride the beats, one at a time: where you are, what happened, what
 * works, what to do (see intro.line.* in the string table, and LORE.md for the source). The cut
 * to black hands over to waking up inside.
 *
 * Design brief, timeline rationale and the performance budget: INTRO_DESIGN.md next to this file.
 *
 * Budget, in short: under twenty draw calls on Low, no shadows, no shader compiles after the
 * warm-up frame. All motion is uniforms/transforms, the update path allocates nothing, and the text
 * layer only toggles classes on elements built in init().
 *
 * Skippable by anyone at any time (Space/Enter/click); it carries mood, not instruction.
 */

/** Exposition lines in order: [string key, the beat each one starts on]. */
const LINES: ReadonlyArray<readonly [StringKey, number]> = [
  ['intro.line.background', 0.6],
  ['intro.line.event', 6.55],
  ['intro.line.status', 11.3],
  ['intro.line.goal', 16.3],
];

/** On-screen time for a line: 2 s plus 0.28 s per word (a nine-word line is up for 4.5 s, two words
 * a second, while the eye is also following the picture). */
const readSeconds = (key: StringKey) => 2 + 0.28 * wordCount(t(key));

/** Every beat in one place, in seconds on the scene clock. Retune here, not in the logic. */
const TIMELINE = {
  /**
   * The clock goes no further than this while the Wren is still being built behind the scene (see
   * holdOpening): up to here the shot is the ship under way, a slow drift with one line of text, and
   * a stalled frame is hard to see. The white sky must not come on stalled frames.
   */
  buildHold: 5.0,
  /** The star's light and our side's fill find the running ship. */
  rim: { at: 0, dur: 1.6 },
  beaconPeriod: 2.4,
  /** The white sky: light from everywhere swells, and every system on the hull dies under it. */
  whiteSky: { at: 6.4, rise: 0.5, hold: 0.3, fall: 1.6 },
  firstBlink: 11.05,
  /** The emergency-light front sweeps the lamps bow to stern over `span`. */
  wave: { at: 11.7, span: 2.6 },
  /** The engines warm for the attempt: a faint flame gathers at the stern. */
  chambers: { at: 13.6, dur: 1.45 },
  crewGlow: { at: 14.4, dur: 1.9 },
  engineAttempt: 15.35,
  done: LINES[LINES.length - 1][1] + readSeconds(LINES[LINES.length - 1][0]),
} as const;

/** Levels the timeline ramps toward. */
const LEVEL = {
  /** The least of the title's light on the hull, before the star finds it. */
  dim: 0.12,
  /** The lamps on emergency power: 1 is as bright as the title's. */
  emergency: 1.15,
  /** The engines warming for the attempt: the flame they get, as a fraction of full ahead. */
  chambers: 0.24,
  /** Amber spilling from the bridge's windows. */
  cabin: 3.2,
  /** Bright enough to glow: the port beacon's first blink is the first sign of life. */
  beacon: 7,
  /** Base space-sky brightness; the white sky raises it toward whiteSkyBackground. */
  sky: 0.8,
  /** The white sky's peak: sky, and the light it throws on the hull from every side. */
  whiteSkyBackground: 2.6,
  whiteSkyHull: 2.6,
  /** Opacity of the white shell at the white sky's peak. */
  whiteSkyShell: 0.9,
  /** With reduced motion: how much of the white sky's swell is kept, and where the camera holds: at
   * this time on its path (the whole hull in frame). */
  reducedWhiteSky: 0.4,
  reducedCamera: 10.4,
} as const;

/** The hull is built 12 long and 10 across its fins; the shot is composed round a ship of about 9, as the ending's is. */
const SHIP_SCALE = 0.72;

/**
 * Where the light comes from: as on the title, a star behind the ship for its edges, the key from the
 * same side but raised, so the deck takes it, and a fill from ours; their colours are the title's own.
 * The white sky leaves the ship under another star than it found it. Both stand in the picture, low
 * behind the ship, for as long as the camera can hold them there.
 */
const STAR = new THREE.Vector3(5, -0.55, -10).normalize();
const STRANGE_STAR = new THREE.Vector3(-2.6, 0.15, -10).normalize();
const KEY_RAISED = 0.6;
const FILL = new THREE.Vector3(0.45, 0.35, 0.82).normalize();
/** No planet below to throw its light up, as Kethra does on the title: only a little of the sky's. */
const UNDER_LIGHT = 0x2a3a58;
const WHITE_SKY = new THREE.Color(0xdfe6ff);

/** Wave front travel along the hull's X axis, in hull units. The lamps run from 6.1 to -5.5; it goes on past the last until they burn steady. */
const WAVE_FROM_X = 6.5;
const WAVE_TO_X = -7.4;

/** Lamps on the flank toward us, bow to stern, in hull units: the emergency power strikes them one at a time (its sound is CinemaSounds.relays). */
const STRUCK: ReadonlyArray<readonly [number, number, number]> = [
  [6.1, -0.1, 0.12],
  [3.0, 0.2, 1.05],
  [1.2, 0.2, 1.42],
  [-0.9, 0.35, 1.5],
  [-2.6, 0.4, 2.6],
  [-4.2, 0.55, 2.7],
  [-4.9, 1.9, 3.9],
];

/** The engines' three coughs: [offset from engineAttempt (s), peak]. Each lasts ENGINE_PULSE s. */
const ENGINE_PULSES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [0.32, 0.75],
  [0.58, 0.5],
];
const ENGINE_PULSE = 0.22;

/**
 * The camera, ship-relative (+X nose, +Y up, +Z toward the camera's side): when, where it is and where it
 * looks. From behind the ship and above it, as on the title but on its other side, along its flank as far
 * as abeam of her, where it all but stops for the engines' three coughs, with the stern in the picture; and
 * then in, at last, to the bridge, where the one light left is. It looks a little under the ship, which so
 * rides clear of the caption until the camera goes in.
 */
const CAMERA: ReadonlyArray<readonly [at: number, position: readonly [number, number, number], target: readonly [number, number, number]]> = [
  [0, [-9.8, 2.9, 7.9], [-0.8, -0.5, 0]],
  [3.4, [-7.4, 2.75, 9.4], [-0.55, -0.65, 0]],
  [6.4, [-4.6, 2.5, 10.4], [-0.3, -0.6, 0]],
  [10.4, [-2.0, 2.3, 10.6], [-0.3, -0.45, 0]],
  [14.8, [-0.2, 2.05, 9.6], [-1.15, -0.1, 0]],
  [16.3, [0.7, 2.0, 9.0], [-0.95, 0.05, 0]],
  [18.5, [3.0, 1.95, 5.7], [0.75, 0.95, 0.1]],
  [19.9, [3.75, 1.95, 4.0], [1.2, 1.2, 0.2]],
];
/** The same, as the path's own progress, 0 to 1: it is always leaving one place for the next (timing.ts, track). */
const CLOCK = CAMERA.map(([at], i) => [at, i / (CAMERA.length - 1)] as const);
const FOV = 46;

const DRIFT_PER_SECOND = 0.13;
/**
 * The stars streaming past the running ship (DECISIONS D-49): the playtests saw the opening shot as
 * a still camera on a still ship. Short streaks run bow to stern along the ship's own axis, from the
 * first frame (the held opening shot included), and stop with everything else when the sky goes
 * white: the ship is then adrift. Units a second, the seconds of travel a streak is drawn as, how
 * much of the speed reduced motion keeps, the box they fill round the ship (its own axes), and how far
 * up and out from its axis they keep clear of it.
 */
const STREAK = { count: 240, lowCount: 110, speed: 52, trail: 0.045, reduced: 0.35, opacity: 0.85, halfLength: 46, clearY: 2.4, clearZ: 4.2 } as const;
// The lamps run in the hull's own blue-white; after the white sky only emergency amber answers.
const LAMP_EMERGENCY = new THREE.Color(0xffb45a);
const CABIN_COLOR = new THREE.Color(0xffc27a);

/**
 * The two skies: the one the Wren was crossing, blue and ordinary, and the one it is under after the
 * white, which nobody has a chart of. The same clouds, turned right round and lit by something else.
 */
const HOME_SKY: NebulaLook = { far: 0x0a1424, gas: 0x2c62a0, hot: 0x9cc4ff, star: 0xffd2a0 };
const HOME_GAINS: [number, number, number, number] = [0.1, 0.2, 0.08, 0.16];
const STRANGE_SKY: NebulaLook = { far: 0x0a0f18, gas: 0x3f8f86, hot: 0xc88cff, star: 0x8fe0d0 };
const STRANGE_GAINS: [number, number, number, number] = [0.09, 0.3, 0.15, 0.2];
const STRANGE_TURN = new THREE.Euler(0.9, 2.3, 0.4);

/** The grade: the running ship, the breath before the white and the white itself, and the cold after. */
const LOOK = {
  running: { exposure: 1.08, knee: 0.66, shoulder: 0.72, gamma: 1.06, toe: 0, cool: [0.88, 0.98, 1.1], warm: [1.08, 1.0, 0.92], vignette: 0.62 },
  white: { exposure: 1.75, knee: 1.3, shoulder: 0.2, gamma: 1.3, toe: 0, cool: [0.9, 0.97, 1.08], warm: [1.02, 1.0, 1.0], vignette: 0.86 },
  dead: { exposure: 1.05, knee: 0.6, shoulder: 0.8, gamma: 1.2, toe: 0, cool: [0.8, 0.97, 1.12], warm: [1.1, 1.0, 0.86], vignette: 0.45 },
} satisfies Record<string, GradeProfile>;

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
const ramp = (t: number, at: number, dur: number) => clamp01((t - at) / dur);

/** 1 or a deep dropout, with the stutter of a failing starter; used only on a ramp's edge. */
function stutter(t: number, seed: number): number {
  return Math.sin(t * 31 + seed) * Math.sin(t * 7.3 + seed * 2) > -0.15 ? 1 : 0.1;
}

/** 0..1 envelope of the white sky: rise, hold, long fall. */
function whiteSkyAmount(t: number): number {
  const w = TIMELINE.whiteSky;
  if (t < w.at) return 0;
  if (t < w.at + w.rise) return easeOutCubic((t - w.at) / w.rise);
  if (t < w.at + w.rise + w.hold) return 1;
  return 1 - easeOutCubic(clamp01((t - w.at - w.rise - w.hold) / w.fall));
}

/** The way the ship has on: 1 until its systems fail as the white sky peaks, then dying away to 0. */
const underWay = (t: number) => 1 - ramp(t, TIMELINE.whiteSky.at + 0.25, 0.6);

/** 1 while the ship's own systems run, stuttering out with its way, then 0. */
function runningAmount(t: number): number {
  const way = underWay(t);
  return way === 1 || way === 0 ? way : way * stutter(t, 3);
}

/** `into` plus `color` times `k`. */
const addScaled = (into: THREE.Color, color: THREE.Color, k: number) => into.setRGB(into.r + color.r * k, into.g + color.g * k, into.b + color.b * k);

/** Starts what the intro's first frame needs (the display faces, for its lines and the hull's markings) while the title screen waits. */
export function preloadIntro(): Promise<unknown> {
  return displayFontsReady();
}

/** How long the stars draw in before the sky goes white (seconds). */
const BREATH = 0.55;

/** The breath, 0 to 1: drawn in up to the white sky, and let go in it. */
const drawnIn = (t: number) => smooth(range(t, TIMELINE.whiteSky.at - BREATH, TIMELINE.whiteSky.at)) * (1 - smooth(range(t, TIMELINE.whiteSky.at, TIMELINE.whiteSky.at + 0.2)));

/** The white sky: light from everywhere, and more of it from where the strange star is going to be. */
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
  uniform vec3 uStarDir;
  uniform float uFill;
  varying vec3 vDir;
  void main() {
    float near = max(dot(normalize(vDir), uStarDir) * 0.5 + 0.5, 0.0);
    // Out from the star until all of it is white; and then the dark comes back from the far side in.
    float hot = mix(pow(near, 3.0), 1.0, uFill);
    // Kept just under what the bloom takes up: a whole sky in bloom is a fog over the hull, and this is
    // the one moment she has to be black. The grade takes it the rest of the way to white.
    vec3 col = mix(vec3(0.5, 0.58, 0.72), vec3(0.92, 0.92, 0.9), hot);
    // It spreads from there: far from the star it is late.
    float a = clamp(uAmount * (0.55 + 0.75 * hot) * 1.15, 0.0, 1.0);
    gl_FragColor = vec4(col, a);
  }
`;

const _at = new THREE.Vector3();
const _way = new THREE.Vector3();
const _aft = new THREE.Vector3();
const _tint = new THREE.Color();
const _white = new THREE.Color(1, 1, 1);

export class IntroScene implements GameScene {
  readonly kind = 'IntroScene';
  readonly usesAO = false;
  readonly grade = GRADES.space;
  scene = new THREE.Scene();
  private sky!: SpaceSky;
  camera = new THREE.PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, 0.1, 2000);
  onDone: (() => void) | null = null;

  private ship!: TitleShip;
  private beacons!: ShipBeacons;
  private shade!: HullShade;
  /** The title's light and lamps, as the hull was built with them; `shade` is set from these every frame. */
  private title!: Record<'key' | 'sun' | 'fill' | 'lamps', THREE.Color>;
  private under = new THREE.Color(UNDER_LIGHT);
  /** Toward the star and the key it gives, as they are now: the hull's shader reads these. */
  private star = STAR.clone();
  private key = STAR.clone();
  private whiteShell!: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly whiteUniforms = { uAmount: { value: 0 }, uStarDir: { value: this.star }, uFill: { value: 0 } };
  private nebula!: Nebula;
  private lens!: Star;
  private readonly flares = new Flares(4 + STRUCK.length);
  private ice!: Sparks;
  private screen!: ScreenStage;
  private readonly rig = new CameraRig({ omega: 4.5, zeta: 0.55 });
  /** Which of the two skies is up. */
  private strange: boolean | null = null;
  private path = new CameraPath(
    CAMERA.map(([, position, target]) => ({ position: new THREE.Vector3(...position), target: new THREE.Vector3(...target), fov: FOV })),
    { pace: 'keys' },
  );

  private textLayer!: HTMLDivElement;
  private lineEls: HTMLDivElement[] = [];
  /** One-shot beats, fired in order by an index pointer so the per-frame check allocates nothing. */
  private cues: { at: number; run: () => void }[] = [];
  private nextCue = 0;
  private onWhite = false;

  /** Scene clock; held at TIMELINE.buildHold while the interior is still building (see update()). */
  private elapsed = 0;
  /** The ship's own clock, for its exhaust and its drift: it runs on while the scene's is held. */
  private flown = 0;
  /** How far the coughs have shoved her so far. */
  private shoved = 0;
  private started = false;
  private finished = false;
  private stopAmbient: (() => void) | null = null;
  private streaks!: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private musicStarted = false;

  // Hold to skip, offered from the first frame.
  private skip = new HoldToSkip({ onSkip: () => this.finish() });

  async init(pacer?: Pacer): Promise<void> {
    UIManager.setLookPromptEnabled(false);
    UIManager.setCrosshairVisible(false);
    UIManager.showLetterbox(true);
    const engine = getActiveEngine();
    if (!engine) throw new Error('IntroScene needs the engine');
    const lowTier = engine.getQualityTier() === 'low';

    this.scene.background = new THREE.Color(0x010208);
    // Creating the AudioContext costs ~50ms on the main thread; lazily, that landed on the first
    // beacon blink as a visible hitch. Here it lands behind the loading overlay instead.
    AudioSystem.prepare();
    prepareCinemaSound();

    // Everything the first frame shows is awaited here, so uploads land in Engine.setScene's
    // warm-up frame behind the loading overlay rather than mid-sequence.
    [this.ship] = await Promise.all([
      buildTitleShip(engine.renderer, {
        keyDir: this.key,
        sunDir: this.star,
        bounceDir: new THREE.Vector3(0, -1, 0),
        fillDir: FILL,
        // No world under this ship: its shader's planet is put where nothing reflects it.
        planetCenter: new THREE.Vector3(0, -1e6, 0),
        planetRadius: 1,
        planetLight: new THREE.Vector3(0, 1, 0),
      }),
      displayFontsReady(),
    ]);
    this.sky = buildSpaceSky({ seed: 0x1a7 });
    this.sky.setBrightness(LEVEL.sky);
    this.scene.add(this.sky.group);
    this.nebula = await buildNebula(engine.renderer, { seed: 3, low: lowTier, pace: () => pacer?.breathe() ?? Promise.resolve() });
    this.scene.add(this.nebula.mesh);
    this.scene.add(this.buildDust(lowTier ? 90 : 220));
    this.streaks = this.buildStreaks(lowTier ? STREAK.lowCount : STREAK.count);
    this.scene.add(this.streaks);

    const ship = this.ship.group;
    ship.scale.setScalar(SHIP_SCALE);
    ship.position.set(-3.5, 0, 0);
    ship.rotation.set(0.1, 0, 0.06);
    this.scene.add(ship);
    this.ship.setFade(1);
    this.beacons = new ShipBeacons(this.ship);
    const u = (this.shade = this.ship.shade);
    this.title = { key: u.uKeyColor.value.clone(), sun: u.uSunColor.value.clone(), fill: u.uFillColor.value.clone(), lamps: u.uLampColor.value.clone() };

    // The white sky itself: an inward-facing shell behind everything, so the dead hull reads as a
    // silhouette against it. Raising the sky texture's intensity only brightened the stars.
    // Visible for the warm-up frame (so its program compiles behind the loading overlay), then
    // only while the beat runs: one full-screen blended draw for ~2.4 s, none otherwise.
    this.whiteShell = new THREE.Mesh(
      new THREE.SphereGeometry(900, 24, 12),
      new THREE.ShaderMaterial({ vertexShader: WHITE_VERTEX, fragmentShader: WHITE_FRAGMENT, uniforms: this.whiteUniforms, side: THREE.BackSide, transparent: true, depthWrite: false }),
    );
    this.whiteShell.renderOrder = -1;
    this.scene.add(this.whiteShell);

    // The star in the lens, hidden by the hull when it passes behind it; the lamps' own marks on the lens;
    // and what the dying ship sheds.
    this.lens = new Star(this.star, { count: lowTier ? 70 : 200, min: new THREE.Vector3(-26, -10, -30), size: new THREE.Vector3(56, 22, 46), stream: new THREE.Vector3(-0.5, 0.04, 0.05) });
    const behind = (centre: [number, number, number], half: [number, number, number]) => this.lens.occluders.push({ in: this.ship.body, centre: new THREE.Vector3(...centre), half: new THREE.Vector3(...half) });
    behind([0.4, 0.2, 0], [5.9, 1.5, 1.5]);
    behind([-2.6, 0.1, 0], [3.4, 0.9, 5.2]);
    this.ice = new Sparks(lowTier ? 90 : 240, { shutter: 1 / 30, gain: 1.7 });
    this.scene.add(this.lens.group, this.flares.mesh, this.ice.mesh);
    this.screen = new ScreenStage(engine, this, GRADES.space);
    await this.screen.prepare();

    this.buildTextLayer();
    this.buildCues();
    this.skyAt(0);
    this.placeCamera(0, 0);
  }

  onEnter(): void {
    this.screen.begin();
  }

  /** Whether the sky has changed: it does while the picture is white. */
  private changed(t: number): boolean {
    return t >= TIMELINE.whiteSky.at + TIMELINE.whiteSky.rise + 0.05;
  }

  /** The sky that is up at `t`: it changes while the picture is white. */
  private skyAt(t: number): void {
    const strange = this.changed(t);
    if (strange === this.strange) return;
    this.strange = strange;
    if (strange) this.nebula.look(STRANGE_SKY, STRANGE_GAINS);
    else this.nebula.look(HOME_SKY, HOME_GAINS);
    for (const o of [this.nebula.mesh, this.sky.group]) {
      if (strange) o.rotation.copy(STRANGE_TURN);
      else o.rotation.set(0, 0, 0);
    }
  }

  /** Everything loose on her and every breath of air in her, let go at once and frozen where it went. */
  private shed(): void {
    const at = new THREE.Vector3();
    for (const [x, y, z] of [[-3.8, 0.9, 1.9], [0.6, 1.3, 1.2], [3.4, 0.7, 1.0]] as const) {
      this.ship.body.localToWorld(at.set(x, y, z));
      this.ice.burst({ at, toward: new THREE.Vector3(0.1, 0.35, 0.3), spread: 1, count: this.ice.count / 8, speed: [0.2, 1.1], life: [5, 13], size: 0.012, scatter: 0.7, over: 0.9, hue: 1 });
    }
  }

  /** The streaks' heads, in the ship's axes; each is drawn from its head back along +X. */
  private buildStreaks(count: number): THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> {
    const positions = new Float32Array(count * 6);
    const colors = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      let y = 0;
      let z = 0;
      // Not through the hull: none starts inside a flat tube round the ship's axis.
      do {
        y = -10 + Math.random() * 20;
        z = -34 + Math.random() * 42;
      } while (Math.hypot(y / STREAK.clearY, z / STREAK.clearZ) < 1);
      const x = (Math.random() * 2 - 1) * STREAK.halfLength;
      positions.set([x, y, z, x, y, z], i * 6);
      const b = 0.25 + Math.random() * 0.65;
      // Bright at the head, gone at the tail.
      colors.set([b * 0.85, b * 0.93, b, 0, 0, 0], i * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const streaks = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: STREAK.opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    streaks.frustumCulled = false;
    return streaks;
  }

  /** Moves the streaks for a frame: at full speed while the ship runs, fading to nothing as it dies. */
  private flyStars(dt: number, running: number): void {
    const speed = STREAK.speed * running * (motion.reduced ? STREAK.reduced : 1);
    const material = this.streaks.material;
    material.opacity = STREAK.opacity * Math.min(1, speed / 12);
    this.streaks.visible = material.opacity > 0.01;
    if (!this.streaks.visible) return;
    this.streaks.position.copy(this.ship.group.position);
    this.streaks.rotation.copy(this.ship.group.rotation);
    const attr = this.streaks.geometry.getAttribute('position') as THREE.BufferAttribute;
    const pos = attr.array as Float32Array;
    const trail = speed * STREAK.trail;
    for (let i = 0; i < pos.length; i += 6) {
      let x = pos[i] - speed * dt;
      if (x < -STREAK.halfLength) x += STREAK.halfLength * 2;
      pos[i] = x;
      pos[i + 3] = x + trail;
    }
    attr.needsUpdate = true;
  }

  /** Sparse near-field dust between the camera and the hull, for parallax. */
  private buildDust(count: number): THREE.Points {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -13 + Math.random() * 22;
      positions[i * 3 + 1] = -3.5 + Math.random() * 7;
      positions[i * 3 + 2] = 1.5 + Math.random() * 11;
      const b = 0.12 + Math.random() * 0.22;
      colors[i * 3] = b * 0.8;
      colors[i * 3 + 1] = b * 0.9;
      colors[i * 3 + 2] = b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      vertexColors: true,
      size: 0.04,
      map: getPointSprite(),
      sizeAttenuation: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Points(geo, mat);
  }

  /** The exposition lines, pre-built so the update path only toggles classes. Each word is its
   * own span for the staggered rise. */
  private buildTextLayer(): void {
    const layer = document.createElement('div');
    layer.className = 'intro-text';
    const scrim = document.createElement('div');
    scrim.className = 'intro-scrim';
    layer.appendChild(scrim);
    for (let i = 0; i < LINES.length; i++) {
      const line = document.createElement('div');
      line.className = i === LINES.length - 1 ? 'intro-line goal' : 'intro-line';
      const words = t(LINES[i][0]).split(' ');
      words.forEach((word, w) => {
        const span = document.createElement('span');
        span.textContent = word;
        span.style.setProperty('--w', String(w));
        line.appendChild(span);
        if (w < words.length - 1) line.appendChild(document.createTextNode(' '));
      });
      layer.appendChild(line);
      this.lineEls.push(line);
    }
    document.getElementById('ui-root')!.append(layer);
    this.textLayer = layer;
  }

  private buildCues(): void {
    const cues: { at: number; run: () => void }[] = [];
    LINES.forEach(([key, at], i) => {
      const el = this.lineEls[i];
      cues.push({ at, run: () => { el.classList.remove('out'); el.classList.add('on'); this.textLayer.classList.add('active'); } });
      cues.push({ at: at + readSeconds(key), run: () => { el.classList.remove('on'); el.classList.add('out'); } });
    });
    cues.push(
      { at: TIMELINE.whiteSky.at - BREATH, run: () => CinemaSounds.inhale(BREATH) },
      {
        at: TIMELINE.whiteSky.at,
        run: () => {
          CinemaSounds.whiteSky();
          this.rig.hit(0.62, { z: 0.9, pitch: 0.05, roll: -0.08 });
        },
      },
      { at: TIMELINE.whiteSky.at + 0.3, run: () => CinemaSounds.windDown(2.2) },
      { at: TIMELINE.whiteSky.at + 1.9, run: () => this.shed() },
      { at: TIMELINE.whiteSky.at + 3.2, run: () => CinemaSounds.groan(-0.3, 0.07) },
      { at: TIMELINE.firstBlink, run: () => AudioSystem.playTone(88, 0.5, 'sine', 0.05) },
      { at: TIMELINE.wave.at, run: () => CinemaSounds.relays(TIMELINE.wave.span) },
      ...ENGINE_PULSES.map(([offset, peak], i) => ({
        at: TIMELINE.engineAttempt + offset,
        run: () => {
          CinemaSounds.cough(peak * 0.9, -0.35);
          // A breath of what was frozen in them, blown out.
          const from = new THREE.Vector3();
          this.ship.body.localToWorld(from.set(-5.5, 0.38, 1.92));
          this.ice.burst({ at: from, toward: new THREE.Vector3(-1, 0.05, 0.12), spread: 0.35, count: this.ice.count / 8, speed: [0.4, 3.2 * peak], life: [0.8, 2.6], size: 0.008, scatter: 0.3, over: 0.12, hue: 1 });
          this.rig.hit(0.3 * peak, { roll: (i % 2 ? 0.05 : -0.05) * peak, y: -0.12 * peak });
        },
      })),
      { at: TIMELINE.chambers.at, run: () => { this.stopAmbient = AudioSystem.startAmbient(48, 0.02); } },
      { at: TIMELINE.done, run: () => this.finish() },
    );
    this.cues = cues.sort((a, b) => a.at - b.at);
  }

  /**
   * Keeps the clock from passing TIMELINE.buildHold until `ready` settles, for at most `capMs`.
   * GameFlow builds the Wren's geometry and paints its textures meanwhile: that work comes in pieces
   * of up to ~200 ms, which the opening's slow drift hides and its later beats would not.
   */
  holdOpening(ready: Promise<unknown>, capMs: number): void {
    let held = true;
    const release = () => {
      held = false;
    };
    ready.then(release, release);
    const until = performance.now() + capMs;
    this.openingHeld = () => held && performance.now() < until;
  }

  private openingHeld: () => boolean = () => false;

  update(dt: number): void {
    // The interior builds behind this scene (see holdOpening), in pieces that stall a frame now and
    // then. The opening plays through that: its first seconds are a slow drift and one line of
    // text. Only if the build is still going at TIMELINE.buildHold does the clock wait there. It
    // used to wait on the first frame for the whole build and then for steady frames, 5 to 9 s of
    // the same shot with nothing said.
    if (!this.musicStarted) {
      this.musicStarted = true;
      Music.play('opening');
    }
    if (!this.started) {
      this.started = true;
      mark('intro:clock');
      this.skip.show();
    }

    this.elapsed = this.openingHeld() ? Math.min(this.elapsed + dt, TIMELINE.buildHold) : this.elapsed + dt;
    const t = this.elapsed;

    this.flown += dt;
    const ship = this.ship.group;
    ship.position.x += DRIFT_PER_SECOND * dt;
    ship.rotation.z += dt * 0.0015;

    // The distant star lights the hull throughout; the white sky briefly drowns everything.
    const u = this.shade;
    const lit = LEVEL.dim + (1 - LEVEL.dim) * easeOutCubic(ramp(t, TIMELINE.rim.at, TIMELINE.rim.dur));
    const white = whiteSkyAmount(t) * (motion.reduced ? LEVEL.reducedWhiteSky : 1);
    // The hull is a black shape as the white comes up, and only then is it lit from every side.
    const w = TIMELINE.whiteSky;
    const flood = LEVEL.whiteSkyHull * white * (0.02 + 0.105 * smooth(range(t, w.at + 0.32, w.at + 0.6)) + 0.15 * smooth(range(t, w.at + 0.85, w.at + 1.7)));
    // One star, and then the other: changed while the sky is one white, so that neither is seen to move.
    this.star.copy(this.changed(t) ? STRANGE_STAR : STAR);
    this.whiteUniforms.uFill.value = smooth(range(t, w.at + 0.1, w.at + 0.45)) * (1 - smooth(range(t, w.at + w.rise + 0.2, w.at + w.rise + 1.3)));
    // Against it she is a shape, and nothing lights her but the sky itself.
    const shape = motion.reduced ? 0 : 0.93 * smooth(range(t, w.at, w.at + 0.22)) * (1 - smooth(range(t, w.at + 1.3, w.at + 3.4)));
    // Under reduced motion it is never white enough to change the sky behind: everything dims away for it instead.
    const swap = w.at + w.rise + 0.05;
    const away = motion.reduced ? swell(t, swap - 0.6, 0.55, 0.12, 0.9) : 0;
    const lights = lit * (1 - shape) * (1 - away);
    this.key.copy(this.star);
    this.key.y += KEY_RAISED;
    this.key.normalize();
    // By the end only the bridge is left: her edges and her other lamps go down for it.
    const last = motion.reduced ? 0 : smooth(range(t, 16.4, 19.2));
    u.uKeyColor.value.copy(this.title.key).multiplyScalar(lights * (this.strange ? 0.75 : 1) * (1 - 0.75 * last));
    u.uSunColor.value.copy(this.title.sun).multiplyScalar(lights * (this.strange ? 0.6 : 1) * (1 - 0.8 * last));
    addScaled(u.uFillColor.value.copy(this.title.fill).multiplyScalar(lights), WHITE_SKY, flood);
    addScaled(u.uBounceColor.value.copy(this.under).multiplyScalar(lights), WHITE_SKY, flood);
    this.sky.setBrightness((LEVEL.sky + (LEVEL.whiteSkyBackground - LEVEL.sky) * white) * (1 - away));
    this.nebula.setGain(1 - away);
    this.whiteUniforms.uAmount.value = LEVEL.whiteSkyShell * white;
    this.whiteShell.visible = white > 0;
    this.skyAt(t);
    this.whiteShell.position.copy(this.camera.position);

    // The ship's own systems: running, then dead, then back one at a time.
    const running = runningAmount(t);
    this.flyStars(dt, running);
    const blinkOn = (from: number, offset: number) => t >= from && (t - from + offset) % TIMELINE.beaconPeriod < 0.16;
    const half = TIMELINE.beaconPeriod / 2;
    // On what is left of the power they are half what they were.
    const beacon = LEVEL.beacon * (running > 0 ? running : 0.5);
    this.beacons.port.light((running > 0 ? blinkOn(0, 0) : blinkOn(TIMELINE.firstBlink, 0)) ? beacon : 0);
    this.beacons.starboard.light((running > 0 ? blinkOn(0, half) : blinkOn(TIMELINE.chambers.at, half)) ? beacon : 0);

    // The lamps: the title's blue-white until the white sky, then the amber emergency front sweeps
    // bow to stern. The colour changes while every one of them is dark.
    if (t < TIMELINE.wave.at) u.uLampColor.value.copy(this.title.lamps).multiplyScalar(running);
    else {
      // What the engines take as they cough, everything else goes without.
      const taken = motion.reduced ? 0 : 0.5 * swell(t, TIMELINE.engineAttempt, 0.12, 0.6, 0.7);
      u.uLampColor.value.copy(LAMP_EMERGENCY).multiplyScalar(LEVEL.emergency * (1 - taken) * (1 - 0.2 * last));
      u.uMarkerColor.value.copy(LAMP_EMERGENCY);
      u.uLampFront.value = WAVE_FROM_X + (WAVE_TO_X - WAVE_FROM_X) * easeInOutSine(ramp(t, TIMELINE.wave.at, TIMELINE.wave.span));
      u.uLampStutter.value = stutter(t, 1);
      // Nor is there power for the launch tubes: what the engines do next is to be seen at the stern.
      u.uTubes.value = 0;
    }

    // Settle: somebody's home.
    u.uCabinColor.value.copy(CABIN_COLOR).multiplyScalar(LEVEL.cabin * (1 + 0.6 * last) * easeInOutSine(ramp(t, TIMELINE.crewGlow.at, TIMELINE.crewGlow.dur)));

    // Engines: full ahead until the white sky. Later they warm, cough three times, weaker each time, and
    // go cold for good.
    const since = t - TIMELINE.engineAttempt;
    const warming = ramp(t, TIMELINE.chambers.at, TIMELINE.chambers.dur);
    let glow = running;
    let thrust = underWay(t);
    if (warming > 0 && since < 0) thrust = glow = LEVEL.chambers * easeOutCubic(warming) * (warming < 0.4 ? stutter(t, 7) : 1);
    for (const [offset, peak] of ENGINE_PULSES) {
      const p = since - offset;
      if (p >= 0 && p < ENGINE_PULSE) thrust = glow = peak * (1 - p / ENGINE_PULSE);
    }
    this.ship.update(this.flown, thrust, 1 - underWay(t));
    // Coughing, the chambers throw what they have on the stern about them.
    u.uPower.value *= glow * (since >= 0 ? 2.5 : 1);

    this.placeCamera(t, dt);
    // Each cough shoves her on a little, and the camera is not carried with her.
    if (!motion.reduced) {
      const on = ENGINE_PULSES.reduce((sum, [offset, peak]) => sum + 0.13 * peak * smooth((since - offset) / 0.2), 0);
      ship.position.x += on - this.shoved;
      this.shoved = on;
    }
    this.lamps(t, thrust, running, dt);
    this.picture(t, white, dt);

    // Dark ink on it while it is white.
    const onWhite = !motion.reduced && white > 0.16;
    if (onWhite !== this.onWhite) this.textLayer.classList.toggle('on-white', (this.onWhite = onWhite));

    // Skipped, it is drawn on under the cover until the ship is ready, and says and sounds nothing more.
    while (!this.finished && this.nextCue < this.cues.length && t >= this.cues[this.nextCue].at) this.cues[this.nextCue++].run();
  }

  /** One continuous move over the whole sequence, laid out round a ship at the origin. */
  private placeCamera(t: number, dt: number): void {
    const { camera } = this;
    this.path.apply(camera, track(motion.reduced ? LEVEL.reducedCamera : t, CLOCK));
    camera.position.add(this.ship.group.position);
    camera.position.x -= this.shoved;
    // A hand on it: a little less steady while she runs, still when she is dead.
    this.rig.handheld = 0.16 + 0.2 * underWay(t);
    this.rig.apply(camera, dt);
    // The white takes the lens back a step, and lets it in again as slowly as the dark comes.
    const w = TIMELINE.whiteSky;
    setLens(camera, motion.reduced ? FOV : FOV + 4.5 * swell(t, w.at, 0.35, 0.5, 3.4) - 1.2 * drawnIn(t));
    this.sky.update(camera);
    this.nebula.star.copy(this.star);
    this.nebula.update(camera);
  }

  /** What burns into the lens: the engines from astern, the front of the emergency power, the bridge. */
  private lamps(t: number, thrust: number, running: number, dt: number): void {
    const { flares, ship } = this;
    ship.group.updateWorldMatrix(true, true);
    const at = (x: number, y: number, z: number) => ship.body.localToWorld(_at.set(x, y, z));
    const aft = _aft.set(-1, 0, 0).applyQuaternion(ship.group.quaternion);
    const facing = smooth(1.5 * clamp01(aft.dot(_way.copy(this.camera.position).sub(ship.group.position).normalize())));
    // Coughing, they are seen from abeam, so what shows is the spill round her stern; small and brief on
    // purpose: three in a second may not light the frame.
    const coughing = t >= TIMELINE.engineAttempt;
    // Their light jumps with each, and dies a little slower than the flame.
    let spill = 0;
    for (const [offset, peak] of ENGINE_PULSES) {
      const p = t - TIMELINE.engineAttempt - offset;
      if (p >= 0) spill = Math.max(spill, peak * smooth(p / 0.04) * Math.exp(-p * 7));
    }
    const burning = running > 0 ? 0.85 * running * underWay(t) * facing : coughing ? 1.5 * spill : 0.3 * thrust * Math.max(facing, 0.75);
    _tint.copy(this.shade.uEngineColor.value).lerp(_white, 0.22);
    const nozzle = coughing ? -5.95 : -5.35;
    flares.set(0, at(nozzle, 0.38, -1.92), _tint, burning * (coughing ? 0.5 : 1), 0.55, 0, 0.4);
    flares.set(1, at(nozzle, 0.38, 1.92), _tint, burning, 0.6, (coughing ? 3 : 4.6) * burning, coughing ? 0.9 : 0.4);
    // The front of the amber as it goes down the hull: each lamp it comes to strikes, over-bright, and settles.
    const w = TIMELINE.wave;
    const front = WAVE_FROM_X + (WAVE_TO_X - WAVE_FROM_X) * easeInOutSine(ramp(t, w.at, w.span));
    STRUCK.forEach(([x, y, z], i) => {
      const past = t >= w.at ? x - front : -1;
      const k = past >= 0 ? Math.exp(-past * 1.7) * smooth(past / 0.12) : 0;
      const last = i === STRUCK.length - 1 ? 1.5 : 1;
      flares.set(4 + i, at(x, y, z), LAMP_EMERGENCY, 0.85 * k * last, 0.3 * last, 1.4 * k * last, 0.12);
    });
    // Somebody's home.
    const home = easeInOutSine(ramp(t, TIMELINE.crewGlow.at, TIMELINE.crewGlow.dur));
    // On the window that faces us, and growing as we come up to it.
    const near = smooth(range(t, 17, 19.5));
    flares.set(3, at(1.15, 1.98, 0.42), CABIN_COLOR, 0.34 * home, 0.38 + 0.22 * near, (1.2 + 1.2 * near) * home, 0.3);
    flares.update();
    this.ice.update(dt);
  }

  /** The lens, the star and the grade. */
  private picture(t: number, white: number, dt: number): void {
    const { screen, camera, lens } = this;
    const u = screen.fx.uniforms;
    const w = TIMELINE.whiteSky;
    const still = motion.reduced;
    // The breath: the stars and the star draw in before the white lets go.
    const breath = drawnIn(t);
    const dead = smooth(range(t, w.at + 0.9, w.at + 2.4));
    // It opens until it is lost in its own light, and is gone before the sky changes round it.
    lens.level = this.changed(t) ? 0.62 * smooth(range(t, w.at + 1.6, w.at + 4.2)) : (0.9 + 0.5 * breath) * (1 + 0.5 * smooth(range(t, w.at, w.at + 0.2))) * (1 - smooth(range(t, w.at + 0.2, w.at + 0.5)));
    this.scene.updateMatrixWorld();
    lens.update(camera, dt, this.flown);
    lens.setDust(0.5 + 0.7 * dead);

    screen.blend(LOOK.running, 1);
    if (dead > 0) lerpGrade(screen.grade, LOOK.dead, dead, screen.grade);
    // Eyes that have had the white in them take their time over the dark.
    screen.grade.exposure *= 1 - 0.32 * breath - 0.4 * swell(t, w.at + 1.2, 0.9, 0.2, 2.6);
    if (white > 0) lerpGrade(screen.grade, LOOK.white, Math.min(1, white * 1.2), screen.grade);

    const since = t - w.at;
    screen.project(_at.copy(camera.position).addScaledVector(this.star, 100), camera, u.uCentre.value);
    if (still) {
      screen.frame(camera);
      return;
    }
    // The hull cuts the light, and the light comes round it.
    const before = 0.5 * lens.clear * (1 - dead) * (0.6 + breath);
    u.uRays.value = mix(before, 0.045 * (1 - smooth(range(t, w.at + 0.7, w.at + 2))), smooth(since / 0.15));
    u.uRayFloor.value = since >= 0 ? 0.4 : 0.6;
    // Before it, only the star itself; in it, the whole bright sky round her.
    u.uRayTight.value = mix(90, 9, smooth(since / 0.15));
    u.uRayReach.value = 0.7;
    u.uRayTint.value.setRGB(0.92, 0.96, 1);
    u.uGlow.value.setRGB(1, 0.98, 0.95).multiplyScalar(0.022 * decay(t, w.at, 3.6) * smooth(since / 0.06) + 0.1 * breath);
    u.uGlowSize.value = 1 + 3 * smooth(since / 0.5);
    u.uShock.value.set(u.uCentre.value.x, u.uCentre.value.y, Math.max(since, 0) * 1.7, since >= 0 && since < 1.6 ? 0.04 * Math.exp(-since * 1.9) : 0);
    u.uShockWidth.value = 0.07 + 0.12 * Math.max(since, 0);
    u.uChroma.value = since >= 0 ? 0.02 * Math.exp(-since * 2.2) : 0.006 * breath;
    screen.frame(camera);
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    mark('intro:done');
    this.textLayer.classList.add('skipped');
    if (this.elapsed < TIMELINE.done) hushCinema();
    this.skip.dispose();
    this.stopAmbient?.();
    // The letterbox deliberately stays up: the tutorial's cold open re-uses it immediately, and a
    // retract/re-extend across the handover would read as a glitch.
    this.onDone?.();
  }

  onResize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.skip.dispose();
    this.stopAmbient?.();
    this.textLayer?.remove();
    this.ship.dispose();
    this.beacons.dispose();
    this.screen.dispose();
    this.nebula.dispose();
    this.lens.dispose();
    this.flares.dispose();
    this.ice.dispose();
    this.finished = true;
  }
}
