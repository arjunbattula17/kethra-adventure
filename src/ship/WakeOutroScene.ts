import * as THREE from 'three';
import type { GameScene } from '../core/Engine';
import { getActiveEngine } from '../core/EngineRegistry';
import { GRADES } from '../core/GradeGlowPass';
import type { Pacer } from '../core/prepare';
import { buildTitleShip } from '../galaxy/title/titleShip';
import type { HullShade, TitleShip } from '../galaxy/title/titleShip';
import { ShipBeacons } from '../galaxy/shipBeacons';
import { buildSpaceSky } from '../galaxy/spaceSky';
import type { SpaceSky } from '../galaxy/spaceSky';
import { buildOutroSystem } from '../galaxy/outroSystem';
import type { OutroSystem } from '../galaxy/outroSystem';
import { buildStatusReadout } from '../ui/StatusReadout';
import type { EndingId, SystemLine } from './wake/performance';
import { UIManager } from '../ui/UIManager';
import { HoldToSkip } from '../ui/HoldToSkip';
import { ShipSounds } from '../audio/shipSounds';
import { hushCinema } from '../audio/cinemaRig';
import { CinemaSounds } from '../audio/cinemaSounds';
import { Music } from '../audio/Music';
import { ENDINGS, WAKE } from '../content/tuning';
import { motion, CameraPath, stepSpring } from '../motion';
import { Vapour } from './zones/engine/vapour';
import { CameraRig } from '../cinema/cameraRig';
import { Flares } from '../cinema/flares';
import { buildNebula } from '../cinema/nebula';
import type { Nebula } from '../cinema/nebula';
import { ScreenStage } from '../cinema/screenStage';
import { Sparks } from '../cinema/sparks';
import { setLens } from '../cinema/lens';
import { Star, WORLD_EDGE } from '../cinema/star';
import { clamp01, decay, drift, glideOut, mix, range, smooth, swell } from '../cinema/timing';
import { LOOKS } from './outro/looks';
import type { EndingLook } from './outro/looks';

/**
 * The last shot (DECISIONS D-44, D-50, D-62): the camera, having pushed out through the bridge canopy, is
 * outside the Wren over the bridge's forward windows, still going forward as fast as it came through the
 * glass. It rises off the deck and lets her go on ahead of it, turning all the while one way, and comes to
 * rest where this ending sees her from. Then she goes.
 *
 * Where that is, how she goes, under which star and in what light, is the ending's (DECISIONS D-49;
 * outro/looks.ts): into a sunrise and away (Smooth Ride), limping through the dust on an engine that will
 * not hold (Rough Trip), across the face of a small white star (No Hints Left), or nowhere, turning over in
 * the dark (stranded). The ship's status readout comes up beside her as the camera
 * settles. Behind it all is the solar system (galaxy/outroSystem.ts), lit by the same star.
 *
 * The hull is the title screen's (galaxy/title/titleShip.ts), as in the opening: the ship the player
 * has now walked the length of is the one they saw before New Game. It is lit by its own shader, in the
 * title's colours, so this scene has no lights: its lamps, its engines and how dark it lies are set
 * through its uniforms, by ending. The beacons on its two blade towers are the opening's too
 * (galaxy/shipBeacons.ts). GameFlow prepares the scene while the player works on the Bridge's lock, so
 * the cut to it has no loading pause.
 */

/** The hull is built 12 long; the shot is composed round a ship of about 9. */
const SHIP_SCALE = 0.72;
/** How the ship lies at the cut. */
const SHIP_TILT = new THREE.Euler(0.1, 0, 0.06);

/** The lens at the cut: as wide as the push through the canopy left it. */
const FOV_CUT = 88;
/** How fast the camera is going at the cut, against the arc's average pace: what the push through the canopy ends at. */
const CARRIED = 2.3;

/** No planet below to throw its light up, as Kethra does on the title: only a little of the sky's. */
const UNDER_LIGHT = 0x1c2436;
const LEVEL = { window: 1.1, engine: 0.5, beacon: 1.4, sky: 0.55 } as const;
const BEACON_PERIOD = 2.4;
const DRIFT_PER_SECOND = 0.1;
const AMBER = 0xffa030;
/** The stranded ship's one light: amber, a third of a second every few. */
const DISTRESS_PERIOD = 2.65;
/** The mouths of her two engines, port and starboard, in hull axes (titleShip.ts). */
const ENGINES = [new THREE.Vector3(-5.28, 0.38, -1.92), new THREE.Vector3(-5.28, 0.38, 1.92)];
/** Smooth Ride, seconds from the cut: the star comes up over the giant's edge; and from the camera's coming to rest: the engines light, and the leap at the end of the burn. */
const DAWN = { from: 3.65, until: 5.4 } as const;
const BURN = { light: 0.3, full: 1.0, leap: 2.6 } as const;
/** The giant's place as the dawn begins, above where it ends (looks.ts), hiding the star. */
const DAWN_DROP = 0.17;
/** Rough Trip, from the camera's coming to rest: a cough, one that throws her, and the one that holds. */
const COUGHS = { weak: 0.35, hard: 1.3, holds: 2.45 } as const;

/** How she swings back to her line. */
const THROWN = { omega: 2.3, zeta: 0.4 } as const;

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _c = new THREE.Color();
const _white = new THREE.Color(1, 1, 1);
const _gold = new THREE.Color(1, 0.6, 0.24);
const _soot = new THREE.Color();
const _dawnlit = new THREE.Color(1, 0.89, 0.76);
/** The rough trip's engines once they hold. */
const HELD = new THREE.Color(0xffe2b8);

export class WakeOutroScene implements GameScene {
  readonly kind = 'WakeOutroScene';
  readonly usesAO = false;
  readonly grade = GRADES.space;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV_CUT, window.innerWidth / window.innerHeight, 0.1, 2000);
  /** The wide shot has been reached (or skipped to): the end card comes up over it. */
  onDone: (() => void) | null = null;

  private sky!: SpaceSky;
  private nebula!: Nebula;
  private system!: OutroSystem;
  private ship!: TitleShip;
  private shade!: HullShade;
  /** The hull's light as it was built: each ending's is a share of it. */
  private built!: Record<'key' | 'sun' | 'fill' | 'lamps' | 'engine', THREE.Color>;
  /** The same as this ending has it, before the moment changes it. */
  private readonly lit = { key: new THREE.Color(), sun: new THREE.Color(), lamps: new THREE.Color(), bounce: new THREE.Color() };
  private beacons!: ShipBeacons;
  private star!: Star;
  /** Toward the star, as everything reads it: the hull's rims, the worlds, the sky and the lens. */
  private readonly toStar = new THREE.Vector3(1, 0, 0);
  private readonly keyDir = new THREE.Vector3(0, 1, 0);
  private flares = new Flares(5);
  private sparks!: Sparks;
  /** What the failing engine leaves behind it, lit by it. */
  private smoke!: Vapour;
  private puff = 0;
  private readonly engineAt = new THREE.Vector3();
  private screen!: ScreenStage;
  private readonly rig = new CameraRig({ omega: 5, zeta: 0.5 });
  private low = false;

  private ending: EndingId = 'smooth';
  private readout: HTMLElement | null = null;
  private readoutShown = false;
  /** How far the camera has ridden along with the ship: it stops following when the ship leaves. */
  private followed = 0;
  /** Her speed along her nose, once she goes (units a second). */
  private speed = 0;
  /** How far off her line she has been thrown, and is swinging back from (radians). */
  private readonly thrown = { x: 0, v: 0 };
  private path!: CameraPath;
  private elapsed = 0;
  private finished = false;
  private stopPad: (() => void) | null = null;
  private cue = 0;
  private cues: { at: number; run: () => void }[] = [];
  private caught = -10;
  private skip = new HoldToSkip({ onSkip: () => this.finish() });

  async init(pacer?: Pacer): Promise<void> {
    const engine = getActiveEngine();
    if (!engine) throw new Error('WakeOutroScene needs the engine');
    const pace = () => pacer?.breathe() ?? Promise.resolve();
    this.low = engine.getQualityTier() === 'low';
    this.scene.background = new THREE.Color(0x010208);
    // No world under this ship: its shader's planet is put where nothing reflects it.
    this.ship = await buildTitleShip(engine.renderer, {
      keyDir: this.keyDir,
      sunDir: this.toStar,
      bounceDir: new THREE.Vector3(0, -1, 0),
      fillDir: new THREE.Vector3(-6, 3, 10).normalize(),
      planetCenter: new THREE.Vector3(0, -1e6, 0),
      planetRadius: 1,
      planetLight: new THREE.Vector3(0, 1, 0),
      pace,
    });
    this.sky = buildSpaceSky({ seed: 0x1a7 });
    this.sky.setBrightness(LEVEL.sky);
    this.scene.add(this.sky.group);
    this.nebula = await buildNebula(engine.renderer, { seed: 7, low: this.low, pace });
    this.scene.add(this.nebula.mesh);

    const ship = this.ship.group;
    ship.scale.setScalar(SHIP_SCALE);
    ship.rotation.copy(SHIP_TILT);
    this.scene.add(ship);
    this.ship.setFade(1);
    const u = (this.shade = this.ship.shade);
    u.uBounceColor.value.setHex(UNDER_LIGHT);
    this.built = { key: u.uKeyColor.value.clone(), sun: u.uSunColor.value.clone(), fill: u.uFillColor.value.clone(), lamps: u.uLampColor.value.clone(), engine: u.uEngineColor.value.clone() };
    this.beacons = new ShipBeacons(this.ship);

    this.system = buildOutroSystem(this.camera, this.toStar);
    this.scene.add(this.system.group);
    await this.system.ready(() => pacer?.tick() ?? Promise.resolve());

    this.star = new Star(this.toStar, { count: this.low ? 90 : 240, min: new THREE.Vector3(-22, -9, -26), size: new THREE.Vector3(52, 20, 42), stream: new THREE.Vector3(-0.35, 0.03, 0.05) });
    const whole = (centre: [number, number, number], half: [number, number, number]) => this.star.occluders.push({ in: this.ship.body, centre: new THREE.Vector3(...centre), half: new THREE.Vector3(...half), edge: [0.9, 1.08] });
    whole([0.2, 0.2, 0], [6.5, 1.5, 1.5]);
    whole([-2.6, 0.1, 0], [3.4, 0.9, 5.2]);
    whole([-4.8, 1.9, 1.9], [0.9, 1.1, 0.3]);
    whole([-4.8, 1.9, -1.9], [0.9, 1.1, 0.3]);
    for (const { group } of this.system.bodies) this.star.occluders.push({ in: group, centre: new THREE.Vector3(), half: new THREE.Vector3(1, 1, 1), edge: WORLD_EDGE });
    this.scene.add(this.star.group);

    // Sparks from an engine that will not hold, and the stranded hull's own air, frozen: no weight, no drag.
    this.sparks = new Sparks(this.low ? 120 : 300, { shutter: 1 / 24, gain: 7 });
    this.flares.mesh.name = 'outro-flares';
    // With the worlds, which is where this scene keeps what is not the ship.
    this.smoke = new Vapour(this.low ? 22 : 46, 1e6);
    this.smoke.mesh.name = 'outro-smoke';
    this.smoke.mesh.visible = false;
    this.system.group.add(this.sparks.mesh, this.flares.mesh, this.smoke.mesh);

    this.screen = new ScreenStage(engine, this, GRADES.space);
    await this.screen.prepare();
    this.light(LOOKS[this.ending]);
    this.path.apply(this.camera, 0);
    this.sky.update(this.camera);
    this.nebula.update(this.camera);
  }

  /**
   * The way out: over the bridge windows looking along the bow; up off the deck as she goes on ahead; and
   * down to where this ending sees her from. The view turns one way the whole time, and she is never out of it.
   * The first two keys are in the hull's own axes.
   */
  private route(look: EndingLook): CameraPath {
    const aboard = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).multiplyScalar(SHIP_SCALE).applyEuler(SHIP_TILT);
    const eye = new THREE.Vector3(...look.eye);
    const at = new THREE.Vector3(...look.look);
    const off = { position: aboard(0.7, 4.0, 2.0), target: aboard(8.5, 0.5, 0.1) };
    return new CameraPath([
      { position: aboard(1.34, 2.35, 0.04), target: aboard(10, 1.4, 0.3) },
      off,
      { position: off.position.clone().lerp(eye, 0.5).add(new THREE.Vector3(0, 0.9, 1.1)), target: off.target.clone().lerp(at, 0.55) },
      { position: eye, target: at },
    ]);
  }

  /** Stands the shot: the star, the worlds, and everything in their light. */
  private light(look: EndingLook): void {
    const eye = _v.set(...look.eye);
    const at = _w.set(...look.look);
    if (look.star.at === 'ahead') this.toStar.set(1, 0, 0).applyEuler(SHIP_TILT);
    else {
      const [across, up] = look.star.at;
      const ahead = at.clone().sub(eye).normalize();
      const right = new THREE.Vector3().crossVectors(ahead, THREE.Object3D.DEFAULT_UP).normalize();
      this.toStar.crossVectors(right, ahead).multiplyScalar(up).addScaledVector(right, across).add(ahead).normalize();
    }
    this.system.arrange(look.worlds, eye, at);
    this.path = this.route(look);
    this.star.level = look.star.glare;
    // The star is beyond the ship, so it lights her edges; her decks take a second, softer light from high on its side.
    this.keyDir.copy(this.toStar).multiplyScalar(0.55).add(_v.set(0.1, 1, 0.05)).normalize();
    this.nebula.star.copy(this.toStar);
    this.nebula.look(look.sky, look.gains);
    this.system.setLight(look.lit);
  }

  /**
   * Which ending this shot closes, set before the scene is shown: its star, the ship's lights for it, and
   * the status readout that comes up beside the ship.
   */
  stage(ending: EndingId, status: SystemLine[]): void {
    this.ending = ending;
    this.drawn = this.holding = 0;
    this.sparks.gain = ending === 'stranded' ? 1.6 : 7;
    const look = LOOKS[ending];
    const { shade: u, built } = this;
    u.uKeyColor.value.copy(built.key).multiplyScalar(look.hull.key);
    u.uSunColor.value.copy(built.sun).multiplyScalar(look.hull.rim);
    u.uFillColor.value.copy(built.fill).multiplyScalar(look.hull.fill);
    u.uBounceColor.value.setHex(UNDER_LIGHT).multiplyScalar(look.hull.bounce);
    u.uLampColor.value.copy(built.lamps).multiplyScalar(look.window / LEVEL.window);
    u.uEngineColor.value.copy(built.engine);
    if (look.engineColor !== null) u.uEngineColor.value.setHex(look.engineColor);
    // Her star's own colour is on her; on the smooth ride not until it has come up (dawn).
    if (look.star.at !== 'ahead') for (const light of [u.uKeyColor, u.uSunColor]) light.value.multiply(_c.set(look.star.color).lerp(_white, 0.35));
    this.lit.key.copy(u.uKeyColor.value);
    this.lit.sun.copy(u.uSunColor.value);
    this.lit.lamps.copy(u.uLampColor.value);
    this.lit.bounce.copy(u.uBounceColor.value);
    u.uCabinColor.value.setRGB(0, 0, 0);
    this.ship.group.scale.setScalar(SHIP_SCALE);
    this.ship.group.visible = true;
    this.thrown.x = this.thrown.v = 0;
    this.caught = -10;
    this.light(look);
    // A rough trip's beacons are its warnings: amber, both of them. The stranded ship has one amber distress light.
    if (ending === 'rough') for (const beacon of [this.beacons.starboard, this.beacons.port]) beacon.tint.setHex(AMBER);
    if (ending === 'stranded') this.beacons.port.tint.setHex(AMBER);
    this.speed = 0;
    this.cue = 0;
    this.cues = this.cuesFor(ending);
    this.readout = buildStatusReadout(status);
    this.readout.classList.add('outro-status');
  }

  /** Seconds to the camera's coming to rest. Reduced motion holds the wide shot from the start instead of travelling to it. */
  private get settled(): number {
    return motion.reduced ? 2.5 : WAKE.OUTRO_ARC;
  }

  /** What happens once, in the order it happens (seconds from the cut). */
  private cuesFor(ending: EndingId): { at: number; run: () => void }[] {
    const go = this.settled;
    if (ending === 'smooth') {
      return [
        { at: go + BURN.light, run: () => this.sound(() => CinemaSounds.ignite(BURN.full - BURN.light)) },
        { at: go + BURN.light + 0.35, run: () => this.rig.hit(0.3, { z: 0.35, pitch: 0.05 }) },
        ...(motion.reduced ? [] : [{ at: go + BURN.leap, run: () => this.sound(() => CinemaSounds.leap()) }]),
      ];
    }
    if (ending === 'rough') {
      // It coughs; it catches hard enough to throw her off her line; and it holds, more or less, from there.
      return [
        { at: go + COUGHS.weak, run: () => this.catch(0.4) },
        {
          at: go + COUGHS.hard,
          run: () => {
            this.catch(1);
            this.thrown.v = motion.reduced ? 0 : 0.52;
            this.sound(() => CinemaSounds.groan(0.2, 0.12));
          },
        },
        { at: go + COUGHS.holds, run: () => this.catch(0.8) },
        { at: go + COUGHS.holds + 0.1, run: () => this.sound(() => CinemaSounds.ignite(0.5)) },
        ...[5.6, 8.1, 11].map((after) => ({ at: go + after, run: () => this.catch(0.35) })),
      ];
    }
    if (ending === 'noHints') return [{ at: go - 0.3, run: () => this.sound(() => CinemaSounds.transit(4.6)) }];
    return [
      { at: 0.4, run: () => this.sound(() => CinemaSounds.hollow()) },
      { at: 0.02, run: () => this.freeze(this.low ? 26 : 50) },
      ...[1, 2, 3].map((n) => ({ at: n * DISTRESS_PERIOD, run: () => this.sound(() => CinemaSounds.distress()) })),
    ].sort((a, b) => a.at - b.at);
  }

  /** The shot goes on behind the end card; its sounds do not. */
  private sound(play: () => void): void {
    if (!this.finished) play();
  }

  /** The starboard engine catching: a cough, a throw of sparks, and the ship shoved aside by it. */
  private catch(strength: number): void {
    this.caught = this.elapsed;
    this.caughtAt = strength;
    this.sound(() => CinemaSounds.cough(strength * 0.7, 0.2));
    if (motion.reduced) return;
    const aft = _v.set(-1, 0.06, 0.12).applyQuaternion(this.ship.group.quaternion).clone();
    this.sparks.burst({ at: this.ship.body.localToWorld(ENGINES[1].clone()), toward: aft, spread: 0.42, count: Math.round((this.low ? 26 : 76) * strength), speed: [1.2, 8.5], life: [0.5, 1.9], size: 0.011, scatter: 0.35, over: 0.22 });
    this.rig.hit(0.16 * strength, { yaw: 0.02 * strength });
  }
  private caughtAt = 0;
  /** 1 once it holds. */
  private holding = 0;

  /** What air she had, out through the hull and frozen: glitter that hangs round her and goes nowhere. */
  private freeze(count: number): void {
    this.sparks.burst({ at: this.ship.body.localToWorld(new THREE.Vector3(1.6, 0.4, 2.2)), toward: this.toStar.clone(), spread: 0.8, count, speed: [0.08, 0.9], life: [16, 30], size: 0.045, scatter: 1.2, over: 4, hue: 1 });
  }

  /** This ending's sky, for the bridge's canopy to look out on before the cut (cine/helm.ts): the same one, turned to the bow. */
  heavens(): { mesh: THREE.Object3D; show(k: number): void } {
    // Asked for late, with the cut already made, there is no canopy left to show it through.
    if (this.entered) return { mesh: new THREE.Object3D(), show: () => {} };
    this.nebula.update(this.camera);
    this.nebula.setGain(0);
    const mesh = (this.beyondGlass ??= new THREE.Mesh(this.nebula.mesh.geometry, this.nebula.mesh.material));
    mesh.renderOrder = this.nebula.mesh.renderOrder;
    mesh.frustumCulled = false;
    // Her bow is +X out here and -Z aboard.
    mesh.rotation.y = Math.PI / 2;
    return { mesh, show: (k) => this.nebula.setGain(k) };
  }

  private entered = false;
  private beyondGlass: THREE.Mesh | null = null;

  onEnter(): void {
    this.entered = true;
    // Out of the ship, which is taken down now: its shape is this scene's own sky's.
    this.beyondGlass?.removeFromParent();
    UIManager.setLookPromptEnabled(false);
    UIManager.setCrosshairVisible(false);
    UIManager.showLetterbox(true);
    // The composed finale plays through from the pilot's seat; without one, the pad stands in.
    if (!Music.hasTrack('finale')) this.stopPad = ShipSounds.startPad();
    this.nebula.setGain(1);
    this.screen.begin();
    this.skip.show();
  }

  update(dt: number): void {
    this.elapsed += dt;
    this.dt = dt;
    const t = this.elapsed;
    const look = LOOKS[this.ending];
    const still = motion.reduced;
    const { settled } = this;
    const leaving = Math.max(0, t - settled);
    while (this.cue < this.cues.length && t >= this.cues[this.cue].at) this.cues[this.cue++].run();

    const thrust = this.fly(look, leaving, dt);
    this.lamps(look, thrust, leaving);

    // The camera: carried out through the glass at speed, and slowing all the way to rest astern of her.
    const u = still ? 1 : glideOut(t / settled, CARRIED);
    this.path.apply(this.camera, u);
    const { camera } = this;
    // The path is laid out round a ship at the origin.
    camera.position.x += this.followed;
    if (!still) {
      const [units, from, until] = look.pull;
      camera.translateZ(units * smooth(range(t, from, until)));
      camera.rotateY(-look.follow * smooth(range(leaving, 0.4, 3.2)));
    }
    this.rig.handheld = look.handheld * smooth(range(t, settled * 0.6, settled + 0.6));
    this.rig.apply(camera, dt);
    const fov = still ? look.fov : mix(look.fov, FOV_CUT, Math.exp(-t * 1.5) * (1 - smooth(range(t, settled * 0.7, settled))));
    setLens(camera, fov);
    this.dawn(look, t);

    this.sky.update(camera);
    this.nebula.update(camera);
    this.system.update(t, dt);
    this.sparks.update(dt);
    this.flares.update();
    this.trail(look, leaving, thrust, dt);
    this.scene.updateMatrixWorld();
    this.star.update(camera, dt, t);
    this.star.setDust(0.4 * (1 - smooth(range(t, 1.0, 2.2))));
    this.picture(look, t, leaving);

    if (!this.readoutShown && this.readout && t >= settled - ENDINGS.OUTRO_STATUS_LEAD) {
      this.readoutShown = true;
      document.getElementById('ui-root')!.appendChild(this.readout);
    }
    if (t >= settled + ENDINGS.OUTRO_DEPART) this.finish();
  }

  /** Moves the ship, and returns how hard her engines are burning. */
  private fly(look: EndingLook, leaving: number, dt: number): number {
    const ship = this.ship.group;
    const still = motion.reduced;
    // The camera rides along with her slow drift, and stays behind when she leaves.
    const adrift = DRIFT_PER_SECOND * dt;
    if (leaving === 0 || look.tumble > 0) this.followed += adrift;
    ship.position.x += adrift;

    let thrust = 0;
    if (this.ending === 'rough') {
      const holds = (this.holding = smooth(range(leaving, COUGHS.holds, COUGHS.holds + 0.5)));
      // Steadier, and nearer white: burning as it should.
      this.shade.uEngineColor.value.setHex(look.engineColor ?? 0xffffff).lerp(HELD, holds);
      // Never a strobe, and steady under reduced motion.
      const catching = this.caughtAt * decay(this.elapsed, this.caught, 2.1);
      thrust = still ? 0.5 * Math.min(1, leaving * 2) : leaving <= 0 ? 0 : clamp01(0.1 + 0.85 * catching * (1 - 0.6 * holds) + 0.86 * holds + (0.07 - 0.05 * holds) * drift(this.elapsed * 5, 2));
      this.speed += (look.cruise * (still ? 0.6 : 0.1 + 0.9 * holds) - this.speed) * (1 - Math.exp(-dt * 1.3)) * (leaving > 0 ? 1 : 0);
      stepSpring(this.thrown, 0, THROWN, dt);
      if (!still) ship.rotation.y = this.thrown.x + 0.02 * smooth(leaving / 2) * drift(this.elapsed * 0.7, 4);
    } else if (look.burn > 0) {
      // A breath before the leap: the engines dip, and then everything goes at once.
      const dip = still ? 0 : swell(leaving, BURN.leap - 0.3, 0.14, 0.06, 0.08);
      thrust = smooth(range(leaving, BURN.light, BURN.full)) * (1 - 0.55 * dip);
      this.speed += look.burn * 1.7 * thrust * dt;
      const since = leaving - BURN.leap;
      if (!still && since > 0) {
        this.speed = Math.min(this.speed * Math.exp(dt * 15), 1400);
        // Drawn out along her own line as she goes, until she is only the line.
        // Forward from her stern, which does not move for it.
        const drawn = smooth(since / 0.22);
        this.drawn = drawn;
        const longer = SHIP_SCALE * 1.9 * drawn;
        ship.position.addScaledVector(_v.set(1, 0, 0).applyQuaternion(ship.quaternion), 5.6 * (longer - (ship.scale.x - SHIP_SCALE)));
        ship.scale.set(SHIP_SCALE + longer, SHIP_SCALE * (1 - 0.7 * drawn), SHIP_SCALE * (1 - 0.7 * drawn));
      }
    } else if (look.cruise > 0) {
      thrust = 0.5 * smooth(leaving / 0.8);
      this.speed += (look.cruise - this.speed) * (1 - Math.exp(-dt * 2.6)) * (leaving > 0 ? 1 : 0);
    }
    if (this.speed > 0) ship.position.addScaledVector(_v.set(1, 0, 0).applyQuaternion(ship.quaternion), this.speed * dt);
    ship.visible = ship.position.x < 1100;
    ship.rotation.z += dt * (0.0015 + look.tumble * 0.7);
    ship.rotation.x += dt * look.tumble;

    this.ship.update(this.elapsed, thrust);
    this.shade.uPower.value *= look.engine / LEVEL.engine;
    return thrust;
  }

  /** Her beacons and her engines, on the hull and in the lens. */
  private lamps(look: EndingLook, thrust: number, leaving: number): void {
    const { starboard, port } = this.beacons;
    const { flares, elapsed, camera } = this;
    const stranded = this.ending === 'stranded';
    if (look.beacons) {
      // Port and starboard beacons, half a period apart.
      const blink = (offset: number) => ((elapsed + offset) % BEACON_PERIOD < 0.16 ? LEVEL.beacon : 0);
      port.light(blink(0));
      starboard.light(blink(BEACON_PERIOD / 2));
    } else {
      const lit = stranded ? smooth((elapsed % DISTRESS_PERIOD) / 0.05) * (1 - smooth(((elapsed % DISTRESS_PERIOD) - 0.26) / 0.16)) : 0;
      port.light(LEVEL.beacon * lit);
      starboard.light(0);
      if (stranded) {
        flares.set(3, port.mesh.getWorldPosition(_v), _c.setHex(AMBER), 1.5 * lit, 0.7, 1.5);
        // It falls on the plates about it, from the bridge beside it.
        this.shade.uCabinColor.value.setHex(AMBER).multiplyScalar(2.4 * lit);
      }
    }
    // Her lamps brown out as the engine takes everything there is, and come back.
    const brown = this.ending === 'rough' && !motion.reduced ? swell(leaving, COUGHS.hard + 0.04, 0.07, 0.2, 0.3) : 0;
    this.shade.uLampColor.value.copy(this.lit.lamps).multiplyScalar(1 - 0.8 * brown);
    // The engine that throws lights the stern it is throwing from.
    if (this.ending === 'rough') this.shade.uBounceColor.value.copy(this.lit.bounce).add(_c.copy(this.shade.uEngineColor.value).multiplyScalar(0.45 * thrust));

    // From astern they burn into the lens; from abeam they do not. One of them marks it, not both.
    this.ship.group.updateWorldMatrix(true, true);
    const aft = _w.set(-1, 0, 0).applyQuaternion(this.ship.group.quaternion);
    const facing = clamp01(0.12 + aft.dot(_v.copy(camera.position).sub(this.ship.group.position).normalize()));
    _c.copy(this.shade.uEngineColor.value).lerp(_white, 0.25);
    ENGINES.forEach((at, i) => {
      // The rough trip's starboard engine is the one that throws; the other barely holds.
      const own = this.ending === 'rough' && i === 0 ? 0.4 + 0.55 * this.holding : 1;
      flares.set(i, this.ship.body.localToWorld(_v.copy(at)), _c, 1.15 * look.flare * thrust * own * smooth(facing * 1.6), 0.46, i === 1 ? 2.6 * thrust * look.flare : 0, 0.25);
    });

    // The star's own soft light, beyond everything: what she is a shape against. It comes up as the camera does.
    const corona = look.star.corona * smooth(range(elapsed, 0.6, 3.2)) * (look.burn > 0 ? 0.35 + 0.65 * this.risen + 2 * this.arrival(leaving) : 1);
    // Whole behind her, it burns along her spine and her keel.
    const hid = this.ending === 'noHints' ? 1 - this.star.clear : 0;
    flares.set(4, _v.copy(camera.position).addScaledVector(this.toStar, 1500), _c.set(look.star.color), 0.75 * corona * (1 + 1.9 * hid), 1500 * (this.ending === 'noHints' ? 0.46 + 0.04 * hid : 0.34 + 0.12 * this.arrival(leaving)) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 2, 0, 0);
  }

  /** How far she has been drawn out into the leap, 0 to 1: she is light by the end of it. */
  private drawn = 0;
  /** Smooth Ride: 0 before the star is up, 1 once it is. */
  private risen = 0;
  /** Seconds the end card has been up, and this frame's own length. */
  private ended = 0;
  private dt = 0;
  /** And the star taking her in: one slow swell, after she has gone to a point. */
  private arrival(leaving: number): number {
    return LOOKS[this.ending].burn > 0 && !motion.reduced ? swell(leaving, BURN.leap + 0.24, 0.12, 0.04, 1.3) : 0;
  }

  /** Smooth Ride's sunrise: the giant goes down past the star, and she turns from the cold light to the gold. */
  private dawn(look: EndingLook, t: number): void {
    if (look.star.at !== 'ahead') return;
    this.risen = smooth(range(t, DAWN.from + 0.5, DAWN.until));
    // Under reduced motion only the light changes: the giant is where it will be.
    const down = motion.reduced ? 1 : smooth(range(t, DAWN.from - 0.8, DAWN.until + 0.4));
    const [giant] = look.worlds;
    // At the cut it is out of the way below the bow, and it rises over the nose.
    const under = motion.reduced ? 0 : 0.42 * (1 - smooth(range(t, 0.05, 1.3)));
    this.system.move(0, giant.across, giant.up + DAWN_DROP * (1 - down) - under);
    // Its edge begins to burn before the star is over it, and goes white where it comes.
    this.system.air(0, 0.5 + 1.0 * smooth(range(t, 1.2, DAWN.from + 0.6)) + 1.2 * this.risen, 0.18, _c.setHex(0xffb070).lerp(_dawnlit, this.risen));
    const burnt = 1 + 6 * this.drawn;
    const { shade: u, lit } = this;
    u.uKeyColor.value.copy(lit.key).lerp(_c.copy(_gold).multiplyScalar(2.6), 0.72 * this.risen).multiplyScalar(burnt);
    u.uSunColor.value.copy(lit.sun).lerp(_c.copy(_gold).multiplyScalar(7.5), this.risen).multiplyScalar(burnt);
    this.keyDir.copy(this.toStar).multiplyScalar(mix(0.55, 1.5, this.risen)).add(_v.set(0.1, 1, 0.05 + 0.5 * this.risen)).normalize();
  }

  /** The failing engine's smoke: orange where it leaves her, and dark a little way off. */
  private trail(look: EndingLook, leaving: number, thrust: number, dt: number): void {
    const { smoke } = this;
    if (this.ending === 'rough' && leaving > 0.3) {
      this.puff -= dt;
      this.ship.body.localToWorld(this.engineAt.copy(ENGINES[1]));
      if (this.puff <= 0) {
        this.puff = this.low ? 0.16 : 0.075;
        const aft = _v.set(-1, 0.05, 0.05).applyQuaternion(this.ship.group.quaternion);
        const speed = 0.9 + 0.8 * Math.random();
        smoke.add({ x: this.engineAt.x + aft.x * 0.5, y: this.engineAt.y, z: this.engineAt.z, vx: aft.x * speed, vy: (Math.random() - 0.4) * 0.22, vz: aft.z * speed + (Math.random() - 0.5) * 0.3, life: 2.6 + 1.4 * Math.random(), from: 0.35, to: 2.1, alpha: 0.3, drag: 0.35, lift: 0 });
      }
    }
    smoke.mesh.visible = smoke.alive > 0;
    if (!smoke.mesh.visible) return;
    const star = _c.set(look.star.color).multiplyScalar(0.05);
    smoke.update(
      dt,
      this.camera,
      (x, y, z, out) => {
        const near = Math.exp(-0.9 * Math.hypot(x - this.engineAt.x, y - this.engineAt.y, z - this.engineAt.z));
        out.setRGB(0.035 + star.r + 1.5 * near * thrust, 0.028 + star.g + 0.62 * near * thrust, 0.025 + star.b + 0.18 * near * thrust);
      },
      _soot,
    );
  }

  /** The lens and the grade: the last of the push at the cut, then the ending's own light. */
  private picture(look: EndingLook, t: number, leaving: number): void {
    const { screen, camera, star } = this;
    const u = screen.fx.uniforms;
    const still = motion.reduced;
    screen.blend(look.grade, 1);
    u.uCentre.value.set(0.5, 0.5);
    // The lens is wide enough to carry the speed by itself; a little of it is smeared, for a moment.
    const rush = still ? 0 : Math.exp(-t * 5.5);
    const leap = look.burn > 0 && !still ? decay(leaving, BURN.leap + 0.12, 5) : 0;
    screen.grade.exposure += 0.25 * rush + 0.12 * leap;
    u.uChroma.value = rush > 0.02 || leap > 0.02 ? 0.008 * rush + 0.012 * leap : 0;
    u.uZoom.value = rush > 0.02 ? 0.06 * rush : 0;
    // On the smooth ride there is no star until the giant is up to hide it, and to let it go.
    const waiting = look.star.at === 'ahead' ? smooth(range(t, 1.5, 2.1)) : 1;
    star.level = look.star.glare * waiting * (1 + 1.7 * this.arrival(leaving) + (this.ending === 'noHints' ? 0.7 * smooth(range(leaving, 1.9, 2.5)) * (1 - 0.6 * smooth(range(leaving, 2.5, 3.5))) : 0));
    // The star's own light, streaming round whatever stands in it.
    const seen = rush <= 0.02 && screen.project(_v.copy(camera.position).addScaledVector(this.toStar, 100), camera, u.uCentre.value);
    const strength = this.ending === 'noHints' ? 1.2 : this.ending === 'stranded' ? 0 : 0.8;
    // Behind the end card there is nobody to see them.
    this.ended += this.finished ? this.dt : 0;
    u.uRays.value = seen && this.ended < 1.5 ? (1 - this.ended / 1.5) * strength * look.star.glare * smooth(range(t, 0.8, 2.4)) * (this.ending === 'noHints' ? 1 - 0.65 * star.clear : 0.35 + 0.65 * (1 - Math.abs(star.clear * 2 - 1))) : 0;
    u.uRayFloor.value = 0.55;
    u.uRayReach.value = 0.6;
    u.uRayTint.value.set(look.star.color);
    screen.frame(camera);
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    if (this.elapsed < this.settled + ENDINGS.OUTRO_DEPART) hushCinema();
    this.skip.dispose();
    this.onDone?.();
  }

  /** Fades the pad out under the end card. */
  quiet(): void {
    this.stopPad?.();
    this.stopPad = null;
  }

  onResize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.skip.dispose();
    this.quiet();
    this.readout?.remove();
    this.screen.dispose();
    this.system.dispose();
    this.nebula.dispose();
    this.star.dispose();
    this.sparks.dispose();
    this.smoke.mesh.geometry.dispose();
    (this.smoke.mesh.material as THREE.MeshBasicMaterial).map?.dispose();
    (this.smoke.mesh.material as THREE.Material).dispose();
    this.flares.dispose();
    this.ship.dispose();
    this.beacons.dispose();
    this.finished = true;
  }
}
