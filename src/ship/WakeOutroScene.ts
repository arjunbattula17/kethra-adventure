import * as THREE from 'three';
import type { GameScene } from '../core/Engine';
import { getSharedEnvironment } from '../core/Environment';
import { GRADES } from '../core/GradeGlowPass';
import { displayFontsReady } from '../core/loadFonts';
import { buildShipHull } from '../galaxy/shipHull';
import type { ShipHull } from '../galaxy/shipHull';
import { buildSpaceSky } from '../galaxy/spaceSky';
import type { SpaceSky } from '../galaxy/spaceSky';
import { UIManager } from '../ui/UIManager';
import { HoldToSkip } from '../ui/HoldToSkip';
import { ShipSounds } from '../audio/shipSounds';
import { WAKE } from '../content/tuning';
import { motion, CameraPath, ease } from '../motion';

/**
 * The last shot (DECISIONS D-44): the camera, having pushed out through the pilot's canopy, is
 * outside the Wren. It turns back from the stars to the hull and pulls away round it to a wide
 * three-quarter view of the whole ship, drifting in a star field no chart has, with its running
 * lights on for the first time since the game began. Slow and calm, inside the letterbox.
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

export class WakeOutroScene implements GameScene {
  readonly kind = 'WakeOutroScene';
  readonly usesAO = false;
  readonly grade = GRADES.space;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 2000);
  /** The wide shot has been reached (or skipped to): the end card comes up over it. */
  onDone: (() => void) | null = null;

  private sky!: SpaceSky;
  private hull!: ShipHull;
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

    // Out of the canopy looking at the stars ahead, round to the hull, and away to the wide shot.
    const key = (px: number, py: number, pz: number, tx: number, ty: number, tz: number) => ({ position: new THREE.Vector3(px, py, pz), target: new THREE.Vector3(tx, ty, tz) });
    this.path = new CameraPath(
      [
        key(CANOPY.x + 0.9, CANOPY.y + 0.1, 0.35, CANOPY.x + 8, CANOPY.y + 0.4, 2.2),
        key(CANOPY.x + 3.2, CANOPY.y + 0.7, 3.2, CANOPY.x + 1.2, 0.5, 0.6),
        key(6.4, 2.1, 8.6, 0.6, 0.15, 0),
        key(8.2, 3.1, 12.4, -0.6, 0, 0),
      ],
      { pace: 'keys' },
    );
    this.path.apply(this.camera, 0);
    this.sky.update(this.camera);
  }

  onEnter(): void {
    UIManager.setLookPromptEnabled(false);
    UIManager.setCrosshairVisible(false);
    UIManager.showLetterbox(true);
    this.stopPad = ShipSounds.startPad();
    this.skip.show();
  }

  update(dt: number): void {
    this.elapsed += dt;
    const ship = this.hull.group;
    ship.position.x += DRIFT_PER_SECOND * dt;
    ship.rotation.z += dt * 0.0015;
    // Port and starboard beacons, half a period apart.
    const blink = (offset: number) => ((this.elapsed + offset) % BEACON_PERIOD < 0.16 ? LEVEL.beacon : 0);
    this.hull.parts.navPort.emissiveIntensity = blink(0);
    this.hull.parts.navStarboard.emissiveIntensity = blink(BEACON_PERIOD / 2);

    // Reduced motion holds the wide shot from the start instead of travelling to it.
    const u = motion.reduced ? 1 : ease.standard(Math.min(1, this.elapsed / WAKE.OUTRO_ARC));
    this.path.apply(this.camera, u);
    // The path is laid out round a ship at the origin; it rides along with the drift.
    this.camera.position.x += ship.position.x;
    this.sky.update(this.camera);
    if (this.elapsed >= (motion.reduced ? 2.5 : WAKE.OUTRO_ARC)) this.finish();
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
    this.finished = true;
  }
}
