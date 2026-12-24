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
import { Music } from '../audio/Music';
import { ENDINGS, WAKE } from '../content/tuning';
import { motion, CameraPath, ease } from '../motion';

/**
 * The last shot (DECISIONS D-44, D-50): the camera, having pushed out through the bridge canopy, is
 * outside the Wren, over the bridge's forward windows and looking down the bow. It turns back from
 * the stars to the hull and pulls away round it to a wide three-quarter view of the whole ship,
 * drifting in a star field no chart has, with its running lights on for the first time since the
 * game began. Slow and calm, inside the letterbox.
 *
 * The shot closes differently for each ending (DECISIONS D-49, `stage`): the ship's status readout
 * comes up beside it, and once the camera has settled the Wren flies off cleanly with its engines
 * bright (Smooth Ride), limps away on a flickering amber engine (Rough Trip), leaves steadily with
 * its beacons out (No Hints Left), or hangs dark and slowly turning with one distress light
 * (stranded). Behind it all is the solar system (galaxy/outroSystem.ts).
 *
 * The hull is the title screen's (galaxy/title/titleShip.ts), as in the opening: the ship the player
 * has now walked the length of is the one they saw before New Game. It is lit by its own shader, in the
 * title's colours, so this scene has no lights: its lamps, its engines and how dark it lies are set
 * through its uniforms, by ending. The beacons on its two blade towers are the opening's too
 * (galaxy/shipBeacons.ts). GameFlow prepares the scene while the player is on the bridge, so the cut
 * to it has no loading pause.
 *
 * Budget: the hull's three draws, two beacons, two star layers, five worlds; no shadows.
 */

/** The hull is built 12 long; the shot is composed round a ship of about 9. */
const SHIP_SCALE = 0.72;
/** How the ship lies at the cut. */
const SHIP_TILT = new THREE.Euler(0.1, 0, 0.06);

/**
 * Toward the light on the ship: from the left, the side the system's sun is on (outroSystem.ts), but high
 * and a little beyond the ship, as on the title. Its decks take it, and the flank toward us lies in shade,
 * where its lamps show.
 */
const KEY = new THREE.Vector3(-0.9, 1.3, -0.2).normalize();
/** A second light, from behind the ship, for its edges. */
const RIM = new THREE.Vector3(-6, 3, -10).normalize();
/** No planet below to throw its light up, as Kethra does on the title: only a little of the sky's. */
const UNDER_LIGHT = 0x1c2436;
const LEVEL = { window: 1.1, engine: 0.5, beacon: 1.4, sky: 0.8 } as const;
const BEACON_PERIOD = 2.4;
const DRIFT_PER_SECOND = 0.1;
const AMBER = 0xffa030;
/** The stranded ship's one light: amber, a third of a second every few. */
const DISTRESS_PERIOD = 3.2;

/**
 * How the ship looks and leaves, by ending. `away` is its acceleration once the camera has settled
 * and `cruise` a steady speed (units a second, along the nose); `tumble` a slow turn end over end.
 * `window` is every lamp on the hull, `engine` the glow in its engines (0: cold).
 */
const LOOKS: Record<EndingId, { window: number; engine: number; engineColor: number | null; beacons: boolean; flicker: boolean; away: number; cruise: number; tumble: number }> = {
  smooth: { window: 1.1, engine: 0.5, engineColor: null, beacons: true, flicker: false, away: 1, cruise: 0, tumble: 0 },
  rough: { window: 0.9, engine: 0.5, engineColor: AMBER, beacons: true, flicker: true, away: 0, cruise: 0.55, tumble: 0 },
  noHints: { window: 1.1, engine: 0.5, engineColor: null, beacons: false, flicker: false, away: 0, cruise: 1.3, tumble: 0 },
  stranded: { window: 0.05, engine: 0, engineColor: null, beacons: false, flicker: false, away: 0, cruise: 0, tumble: 0.045 },
};

export class WakeOutroScene implements GameScene {
  readonly kind = 'WakeOutroScene';
  readonly usesAO = false;
  readonly grade = GRADES.space;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 2000);
  /** The wide shot has been reached (or skipped to): the end card comes up over it. */
  onDone: (() => void) | null = null;

  private sky!: SpaceSky;
  private system!: OutroSystem;
  private ship!: TitleShip;
  private shade!: HullShade;
  private beacons!: ShipBeacons;
  private ending: EndingId = 'smooth';
  private readout: HTMLElement | null = null;
  private readoutShown = false;
  /** How far the camera has ridden along with the ship: it stops following when the ship leaves. */
  private followed = 0;
  private path!: CameraPath;
  private elapsed = 0;
  private finished = false;
  private stopPad: (() => void) | null = null;
  private skip = new HoldToSkip({ onSkip: () => this.finish() });

  async init(pacer?: Pacer): Promise<void> {
    const engine = getActiveEngine();
    if (!engine) throw new Error('WakeOutroScene needs the engine');
    this.scene.background = new THREE.Color(0x010208);
    // No world under this ship: its shader's planet is put where nothing reflects it.
    this.ship = await buildTitleShip(engine.renderer, {
      keyDir: KEY,
      sunDir: RIM,
      bounceDir: new THREE.Vector3(0, -1, 0),
      fillDir: new THREE.Vector3(4, 2, 10).normalize(),
      planetCenter: new THREE.Vector3(0, -1e6, 0),
      planetRadius: 1,
      planetLight: new THREE.Vector3(0, 1, 0),
      pace: () => pacer?.breathe() ?? Promise.resolve(),
    });
    this.sky = buildSpaceSky({ seed: 0x1a7 });
    this.sky.setBrightness(LEVEL.sky);
    this.scene.add(this.sky.group);

    const ship = this.ship.group;
    ship.scale.setScalar(SHIP_SCALE);
    ship.rotation.copy(SHIP_TILT);
    this.scene.add(ship);
    this.ship.setFade(1);
    this.shade = this.ship.shade;
    this.shade.uBounceColor.value.setHex(UNDER_LIGHT);
    this.beacons = new ShipBeacons(this.ship);

    // Out over the bridge windows looking down the bow at the stars, round to the hull, and away to
    // the wide shot. The first two keys are in the hull's own axes, the last two round the origin.
    const aboard = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).multiplyScalar(SHIP_SCALE).applyEuler(SHIP_TILT);
    const key = (position: THREE.Vector3, target: THREE.Vector3) => ({ position, target });
    const wide = key(new THREE.Vector3(6.8, 2.5, 9.9), new THREE.Vector3(-0.4, 0, 0));
    this.path = new CameraPath(
      [
        key(aboard(1.34, 2.3, 0.04), aboard(9, 0.5, 1.4)),
        key(aboard(5.6, 3.0, 3.6), aboard(1.9, 1.3, 0.2)),
        key(new THREE.Vector3(5.6, 1.8, 7.2), new THREE.Vector3(0.6, 0.15, 0)),
        wide,
      ],
      { pace: 'keys' },
    );
    this.system = buildOutroSystem(this.camera, wide.position, wide.target);
    this.scene.add(this.system.group);
    await this.system.ready(() => pacer?.tick() ?? Promise.resolve());
    this.path.apply(this.camera, 0);
    this.sky.update(this.camera);
  }

  /**
   * Which ending this shot closes, set before the scene is shown: the ship's lights for it, and the
   * status readout that comes up beside the ship.
   */
  stage(ending: EndingId, status: SystemLine[]): void {
    this.ending = ending;
    const look = LOOKS[ending];
    const u = this.shade;
    u.uLampColor.value.multiplyScalar(look.window / LEVEL.window);
    if (look.engineColor !== null) u.uEngineColor.value.setHex(look.engineColor);
    // A rough trip's beacons are its warnings: amber, both of them.
    if (ending === 'rough') for (const beacon of [this.beacons.starboard, this.beacons.port]) beacon.tint.setHex(AMBER);
    if (ending === 'stranded') {
      // Dark: nothing of its own lit but one amber distress light, and half the light on its hull.
      this.beacons.port.tint.setHex(AMBER);
      for (const light of [u.uKeyColor, u.uSunColor, u.uFillColor, u.uBounceColor]) light.value.multiplyScalar(0.45);
    }
    this.readout = buildStatusReadout(status);
    this.readout.classList.add('outro-status');
  }

  onEnter(): void {
    UIManager.setLookPromptEnabled(false);
    UIManager.setCrosshairVisible(false);
    UIManager.showLetterbox(true);
    // The composed finale plays through from the pilot's seat; without one, the pad stands in.
    if (!Music.hasTrack('finale')) this.stopPad = ShipSounds.startPad();
    this.skip.show();
  }

  update(dt: number): void {
    this.elapsed += dt;
    const look = LOOKS[this.ending];
    const { starboard, port } = this.beacons;
    const ship = this.ship.group;
    // Reduced motion holds the wide shot from the start instead of travelling to it.
    const settled = motion.reduced ? 2.5 : WAKE.OUTRO_ARC;
    const leaving = Math.max(0, this.elapsed - settled);

    // The camera rides along with the slow drift, and stays behind when the ship leaves.
    const drift = DRIFT_PER_SECOND * dt;
    if (leaving === 0 || look.tumble > 0) this.followed += drift;
    ship.position.x += drift + (look.away * leaving + (leaving > 0 ? look.cruise : 0)) * dt;
    ship.rotation.z += dt * (0.0015 + look.tumble * 0.7);
    ship.rotation.x += dt * look.tumble;

    if (look.beacons) {
      // Port and starboard beacons, half a period apart.
      const blink = (offset: number) => ((this.elapsed + offset) % BEACON_PERIOD < 0.16 ? LEVEL.beacon : 0);
      port.light(blink(0));
      starboard.light(blink(BEACON_PERIOD / 2));
    } else {
      port.light(this.ending === 'stranded' && this.elapsed % DISTRESS_PERIOD < 0.32 ? LEVEL.beacon * 0.7 : 0);
      starboard.light(0);
    }
    // The engines idle through the arc (their chambers glow, no exhaust) and open up as the ship leaves.
    let thrust = 0;
    if (look.flicker) {
      // An engine that keeps catching: a slow uneven waver, never a strobe, and steady under reduced motion.
      const waver = motion.reduced ? 0.55 : 0.55 + 0.3 * Math.sin(this.elapsed * 5.1) + 0.15 * Math.sin(this.elapsed * 11.3);
      thrust = waver * (0.2 + 0.4 * Math.min(1, leaving));
      if (!motion.reduced) ship.rotation.y = Math.sin(this.elapsed * 1.1) * 0.02;
    } else if (look.away > 0) {
      thrust = Math.min(1, leaving * 0.5);
    } else if (look.cruise > 0) {
      thrust = 0.55 * Math.min(1, leaving * 2);
    }
    this.ship.update(this.elapsed, thrust);
    this.shade.uPower.value *= look.engine / LEVEL.engine;

    const u = motion.reduced ? 1 : ease.standard(Math.min(1, this.elapsed / WAKE.OUTRO_ARC));
    this.path.apply(this.camera, u);
    // The path is laid out round a ship at the origin.
    this.camera.position.x += this.followed;
    this.sky.update(this.camera);
    this.system.update(this.elapsed, dt);

    if (!this.readoutShown && this.readout && this.elapsed >= Math.min(ENDINGS.OUTRO_STATUS_AT, settled)) {
      this.readoutShown = true;
      document.getElementById('ui-root')!.appendChild(this.readout);
    }
    if (this.elapsed >= settled + ENDINGS.OUTRO_DEPART) this.finish();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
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
    this.system.dispose();
    this.ship.dispose();
    this.beacons.dispose();
    this.finished = true;
  }
}
