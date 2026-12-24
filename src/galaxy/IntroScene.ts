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
import { mark } from '../core/perfMarks';

/**
 * The opening cinematic, "Cold Start": the moment the Wren died, and the moment it came back.
 *
 * The Wren crosses the dark with its lights on, engines warm. The sky goes white (light from
 * everywhere at once, as the final travel log describes) and every system on the hull dies. It
 * drifts, cold. Then the port beacon blinks, a wave of amber emergency light sweeps its lamps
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
 * Budget, in short: under ten draw calls on every tier, no shadows, no shader compiles after the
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
  chambers: 0.4,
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
  /** With reduced motion: how much of the white sky's swell is kept, and where on its path the
   * camera holds (the whole hull in frame). */
  reducedWhiteSky: 0.4,
  reducedCamera: 0.5,
} as const;

/** The hull is built 12 long and 10 across its fins; the shot is composed round a ship of about 9, as the ending's is. */
const SHIP_SCALE = 0.72;

/**
 * Where the light comes from: as on the title, a star behind the ship for its edges, the key from the
 * same side but raised, so the deck takes it, and a fill from ours; their colours are the title's own.
 * The white sky leaves the ship under another star than it found it.
 */
const STAR = new THREE.Vector3(-6, 3, -10).normalize();
const STRANGE_STAR = new THREE.Vector3(2.2, 3.2, -7.5).normalize();
const KEY_RAISED = 0.6;
const FILL = new THREE.Vector3(0.45, 0.35, 0.82).normalize();
/** No planet below to throw its light up, as Kethra does on the title: only a little of the sky's. */
const UNDER_LIGHT = 0x2a3a58;
const WHITE_SKY = new THREE.Color(0xdfe6ff);

/** Wave front travel along the hull's X axis, in hull units. The lamps run from 6.1 to -5.5; it goes on past the last until they burn steady. */
const WAVE_FROM_X = 6.5;
const WAVE_TO_X = -7.4;

/** The engines' three coughs: [offset from engineAttempt (s), peak]. Each lasts ENGINE_PULSE s. */
const ENGINE_PULSES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [0.32, 0.75],
  [0.58, 0.5],
];
const ENGINE_PULSE = 0.22;

/**
 * The camera, ship-relative (+X nose, +Y up, +Z toward the camera's side): where it is and where it
 * looks, a sixth of the move apart. From behind the ship and above it, as on the title but on its other
 * side, along its flank; past the bow by the coughs (t = 15.35), with the stern still in frame; then in to
 * the bridge. It looks a little under the ship, which so rides clear of the caption until the camera goes in.
 */
const CAMERA: ReadonlyArray<readonly [position: readonly [number, number, number], target: readonly [number, number, number]]> = [
  [[-9.8, 2.9, 7.9], [-0.8, -0.5, 0]],
  [[-6.6, 2.7, 9.6], [-0.5, -0.65, 0]],
  [[-2.9, 2.4, 10.4], [-0.2, -0.6, 0]],
  [[0.6, 2.2, 10.4], [-0.1, -0.25, 0]],
  [[3.3, 2.15, 9.6], [-0.3, 0.2, 0]],
  [[5.0, 2.1, 7.9], [-0.3, 0.4, 0]],
  [[5.5, 1.95, 5.2], [0.7, 0.6, 0]],
];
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
  private whiteShell!: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private path = new CameraPath(
    CAMERA.map(([position, target]) => ({ position: new THREE.Vector3(...position), target: new THREE.Vector3(...target), fov: FOV })),
    { pace: 'keys' },
  );

  private textLayer!: HTMLDivElement;
  private lineEls: HTMLDivElement[] = [];
  /** One-shot beats, fired in order by an index pointer so the per-frame check allocates nothing. */
  private cues: { at: number; run: () => void }[] = [];
  private nextCue = 0;

  /** Scene clock; held at TIMELINE.buildHold while the interior is still building (see update()). */
  private elapsed = 0;
  /** The ship's own clock, for its exhaust and its drift: it runs on while the scene's is held. */
  private flown = 0;
  private started = false;
  private finished = false;
  private stopAmbient: (() => void) | null = null;
  private streaks!: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private musicStarted = false;

  // Hold to skip, offered from the first frame.
  private skip = new HoldToSkip({ onSkip: () => this.finish() });

  async init(): Promise<void> {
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
      new THREE.MeshBasicMaterial({ color: 0xeef3ff, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false }),
    );
    this.whiteShell.renderOrder = -1;
    this.scene.add(this.whiteShell);

    this.buildTextLayer();
    this.buildCues();
    this.placeCamera(0);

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
      { at: TIMELINE.whiteSky.at, run: () => AudioSystem.playTone(62, 1.6, 'sine', 0.06) },
      { at: TIMELINE.firstBlink, run: () => AudioSystem.playTone(88, 0.5, 'sine', 0.05) },
      { at: TIMELINE.chambers.at, run: () => { this.stopAmbient = AudioSystem.startAmbient(48, 0.02); } },
      { at: TIMELINE.engineAttempt, run: () => AudioSystem.playTone(46, 0.9, 'triangle', 0.07) },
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
    const flood = LEVEL.whiteSkyHull * white;
    this.star.copy(STAR).lerp(STRANGE_STAR, easeInOutSine(ramp(t, TIMELINE.whiteSky.at, TIMELINE.whiteSky.rise + TIMELINE.whiteSky.hold))).normalize();
    this.key.copy(this.star);
    this.key.y += KEY_RAISED;
    this.key.normalize();
    u.uKeyColor.value.copy(this.title.key).multiplyScalar(lit);
    u.uSunColor.value.copy(this.title.sun).multiplyScalar(lit);
    addScaled(u.uFillColor.value.copy(this.title.fill).multiplyScalar(lit), WHITE_SKY, flood);
    addScaled(u.uBounceColor.value.copy(this.under).multiplyScalar(lit), WHITE_SKY, flood);
    this.sky.setBrightness(LEVEL.sky + (LEVEL.whiteSkyBackground - LEVEL.sky) * white);
    this.whiteShell.material.opacity = LEVEL.whiteSkyShell * white;
    this.whiteShell.visible = white > 0;
    this.whiteShell.position.copy(this.camera.position);

    // The ship's own systems: running, then dead, then back one at a time.
    const running = runningAmount(t);
    this.flyStars(dt, running);
    const blinkOn = (from: number, offset: number) => t >= from && (t - from + offset) % TIMELINE.beaconPeriod < 0.16;
    const half = TIMELINE.beaconPeriod / 2;
    const beacon = LEVEL.beacon * (running > 0 ? running : 1);
    this.beacons.port.light((running > 0 ? blinkOn(0, 0) : blinkOn(TIMELINE.firstBlink, 0)) ? beacon : 0);
    this.beacons.starboard.light((running > 0 ? blinkOn(0, half) : blinkOn(TIMELINE.chambers.at, half)) ? beacon : 0);

    // The lamps: the title's blue-white until the white sky, then the amber emergency front sweeps
    // bow to stern. The colour changes while every one of them is dark.
    if (t < TIMELINE.wave.at) u.uLampColor.value.copy(this.title.lamps).multiplyScalar(running);
    else {
      u.uLampColor.value.copy(LAMP_EMERGENCY).multiplyScalar(LEVEL.emergency);
      u.uMarkerColor.value.copy(LAMP_EMERGENCY);
      u.uLampFront.value = WAVE_FROM_X + (WAVE_TO_X - WAVE_FROM_X) * easeInOutSine(ramp(t, TIMELINE.wave.at, TIMELINE.wave.span));
      u.uLampStutter.value = stutter(t, 1);
      // Nor is there power for the launch tubes: what the engines do next is to be seen at the stern.
      u.uTubes.value = 0;
    }

    // Settle: somebody's home.
    u.uCabinColor.value.copy(CABIN_COLOR).multiplyScalar(LEVEL.cabin * easeInOutSine(ramp(t, TIMELINE.crewGlow.at, TIMELINE.crewGlow.dur)));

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
    u.uPower.value *= glow;

    this.placeCamera(t);

    while (this.nextCue < this.cues.length && t >= this.cues[this.nextCue].at) this.cues[this.nextCue++].run();
  }

  /** One continuous move over the whole sequence, laid out round a ship at the origin. */
  private placeCamera(t: number): void {
    this.path.apply(this.camera, motion.reduced ? LEVEL.reducedCamera : easeInOutSine(clamp01(t / TIMELINE.done)));
    this.camera.position.add(this.ship.group.position);
    this.sky.update(this.camera);
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    mark('intro:done');
    this.textLayer.classList.add('skipped');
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
    this.finished = true;
  }
}
