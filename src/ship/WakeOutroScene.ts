import * as THREE from 'three';
import type { GameScene } from '../core/Engine';
import { getSharedEnvironment } from '../core/Environment';
import { GRADES } from '../core/GradeGlowPass';
import { displayFontsReady } from '../core/loadFonts';
import { buildShipHull } from '../galaxy/shipHull';
import type { ShipHull } from '../galaxy/shipHull';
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
 * The last shot (DECISIONS D-44): the camera, having pushed out through the pilot's canopy, is
 * outside the Wren. It turns back from the stars to the hull and pulls away round it to a wide
 * three-quarter view of the whole ship, drifting in a star field no chart has, with its running
 * lights on for the first time since the game began. Slow and calm, inside the letterbox.
 *
 * The shot closes differently for each ending (DECISIONS D-49, `stage`): the ship's status readout
 * comes up beside it, and once the camera has settled the Wren flies off cleanly with its engines
 * bright (Smooth Ride), limps away on a flickering amber engine (Rough Trip), leaves steadily with
 * its beacons out (No Hints Left), or hangs dark and slowly turning with one distress light
 * (stranded). Behind it all is the solar system (galaxy/outroSystem.ts).
 *
 * The hull and the sky are the intro's own builders (galaxy/shipHull.ts, galaxy/spaceSky.ts) and
 * so are their materials and programs: this scene compiles nothing the intro did not. GameFlow
 * prepares it while the player is in the pilot room, so the cut to it has no loading pause.
 *
 * Budget: the intro's (one hull, two star layers, no shadows), with every light present from the
 * first frame.
 */

/** Local ship axes: +X nose, +Y up, +Z port. The bridge canopy is at the nose, a little above the keel. */
const CANOPY = new THREE.Vector3(4.2, 0.55, 0);

const WINDOW_COLOR = 0x8fd8ff;
const LEVEL = { rim: 1.7, fill: 0.95, ambient: 0.24, env: 0.35, window: 1.1, engine: 0.5, stern: 0.07, beacon: 1.4, sky: 0.8 } as const;
const BEACON_PERIOD = 2.4;
const DRIFT_PER_SECOND = 0.1;
const AMBER = 0xffa030;
/** The stranded ship's one light: amber, a third of a second every few. */
const DISTRESS_PERIOD = 3.2;

/**
 * How the ship looks and leaves, by ending. `away` is its acceleration once the camera has settled
 * and `cruise` a steady speed (units a second, along the nose); `tumble` a slow turn end over end.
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
  private lights: THREE.DirectionalLight[] = [];
  private hull!: ShipHull;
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

  async init(): Promise<void> {
    this.scene.background = new THREE.Color(0x010208);
    this.scene.environment = getSharedEnvironment();
    this.scene.environmentIntensity = LEVEL.env;
    const [hull] = await Promise.all([buildShipHull(), displayFontsReady()]);
    this.hull = hull;
    this.sky = buildSpaceSky({ seed: 0x1a7 });
    this.sky.setBrightness(LEVEL.sky);
    this.scene.add(this.sky.group);

    const ship = hull.group;
    ship.rotation.set(0.1, 0, 0.06);
    this.scene.add(ship);
    // The ship answers: every light it has, on.
    hull.parts.windows.emissive.setHex(WINDOW_COLOR);
    hull.parts.windows.emissiveIntensity = LEVEL.window;
    hull.parts.engines.emissiveIntensity = LEVEL.engine;
    hull.parts.stern.emissiveIntensity = LEVEL.stern;

    const rim = new THREE.DirectionalLight(0x8fb4ff, LEVEL.rim);
    rim.position.set(-6, 3, -10);
    const fill = new THREE.DirectionalLight(0x5a70a0, LEVEL.fill);
    fill.position.set(4, 2, 10);
    this.scene.add(rim, fill, new THREE.AmbientLight(0xdfe6ff, LEVEL.ambient));
    this.lights = [rim, fill];

    // Out of the canopy looking at the stars ahead, round to the hull, and away to the wide shot.
    const key = (px: number, py: number, pz: number, tx: number, ty: number, tz: number) => ({ position: new THREE.Vector3(px, py, pz), target: new THREE.Vector3(tx, ty, tz) });
    const wide = key(6.8, 2.5, 9.9, -0.4, 0, 0);
    this.path = new CameraPath(
      [
        key(CANOPY.x + 0.9, CANOPY.y + 0.1, 0.35, CANOPY.x + 8, CANOPY.y + 0.4, 2.2),
        key(CANOPY.x + 3.2, CANOPY.y + 0.7, 3.2, CANOPY.x + 1.2, 0.5, 0.6),
        key(5.6, 1.8, 7.2, 0.6, 0.15, 0),
        wide,
      ],
      { pace: 'keys' },
    );
    this.system = buildOutroSystem(this.camera, wide.position, wide.target);
    this.scene.add(this.system.group);
    await this.system.ready();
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
    const { parts } = this.hull;
    parts.windows.emissiveIntensity = look.window;
    parts.engines.emissiveIntensity = look.engine;
    if (look.engineColor !== null) parts.engines.emissive.setHex(look.engineColor);
    // A rough trip's beacons are its warnings: amber, both of them.
    if (ending === 'rough') for (const beacon of [parts.navPort, parts.navStarboard]) beacon.emissive.setHex(AMBER);
    if (ending === 'stranded') {
      // Dark: nothing of its own lit but one amber distress light, and half the light on its hull.
      parts.stern.emissiveIntensity = 0;
      parts.navPort.emissive.setHex(AMBER);
      for (const light of this.lights) light.intensity *= 0.45;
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
    const { parts } = this.hull;
    const ship = this.hull.group;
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
      parts.navPort.emissiveIntensity = blink(0);
      parts.navStarboard.emissiveIntensity = blink(BEACON_PERIOD / 2);
    } else {
      parts.navPort.emissiveIntensity = this.ending === 'stranded' && this.elapsed % DISTRESS_PERIOD < 0.32 ? LEVEL.beacon * 0.7 : 0;
      parts.navStarboard.emissiveIntensity = 0;
    }
    if (look.flicker) {
      // An engine that keeps catching: a slow uneven waver, never a strobe, and steady under reduced motion.
      const waver = motion.reduced ? 0.55 : 0.55 + 0.3 * Math.sin(this.elapsed * 5.1) + 0.15 * Math.sin(this.elapsed * 11.3);
      parts.engines.emissiveIntensity = look.engine * waver;
      if (!motion.reduced) ship.rotation.y = Math.sin(this.elapsed * 1.1) * 0.02;
    } else if (look.away > 0) {
      parts.engines.emissiveIntensity = look.engine + Math.min(1.7, leaving * 0.9);
    }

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
    this.finished = true;
  }
}
