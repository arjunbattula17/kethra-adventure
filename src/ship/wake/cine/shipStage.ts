import * as THREE from 'three';
import { Air } from '../../../cinema/air';
import { CameraRig } from '../../../cinema/cameraRig';
import { Flares } from '../../../cinema/flares';
import { ScreenStage } from '../../../cinema/screenStage';
import { Sparks } from '../../../cinema/sparks';
import { getActiveEngine } from '../../../core/EngineRegistry';
import { hushCinema, prepareCinemaSound } from '../../../audio/cinemaRig';
import type { ShipInteriorScene } from '../../ShipInteriorScene';
import type { Fixture } from '../../interior/zoneKit';
import type { ZoneId } from '../../interior/shipLayout';
import { Vapour } from '../../zones/engine/vapour';
import { Readout } from './readout';

const _smoke = new THREE.Color();

/** The room camera's own field of view: every cutscene that changes it gives it back. */
const FOV = 62;

/**
 * What the cutscenes aboard are staged with (one of each, shared by all of them): the screen's pass and
 * grade, the camera's weight, lit air, sparks, lamps that mark the lens, and real light on the walls
 * from the ship's own pool of lights, moved to where the scene wants it (so the number of lights, which
 * is compiled into every material, never changes).
 *
 * Made with the director, once the room is built, so all of it is compiled and first drawn behind the
 * room's own cover; and none of it is drawn outside a cutscene, so the ship's budgets are what they were.
 */
export class ShipStage {
  readonly screen: ScreenStage;
  readonly rig = new CameraRig();
  readonly sparks: Sparks;
  readonly air: Air;
  readonly flares = new Flares(16);
  /** Dust shaken loose, breath in the cold: soft clouds, all in the one light (`smokeLight`). */
  readonly smoke = new Vapour(26, 40);
  readonly smokeLight = new THREE.Color(0, 0, 0);
  /** A ceiling lamp torn loose, on its cable: hung from its own origin, down its own -Y (hang()). Of the ship's own dark steel, so it is lit as the ship is. */
  readonly pendant = new THREE.Group();
  private readonly cable: THREE.Mesh;
  private readonly housing: THREE.Mesh;
  /** On the bottom tier: fewer sparks, less dust. Judged as each scene begins. */
  low: boolean;
  /** The bridge's hull and engine readout, when it has something to say. */
  readonly readout: Readout;
  private readonly scene: ShipInteriorScene;
  private readonly lamps: Fixture[] = [];
  private easing: (() => void) | null = null;
  /** The windows' own faint tint: a scene that goes through one lets it go. */
  private readonly glass: number;

  constructor(scene: ShipInteriorScene) {
    this.scene = scene;
    this.glass = scene.ship.kit.glass.opacity;
    const engine = getActiveEngine()!;
    this.low = engine.getQualityTier() === 'low';
    this.screen = new ScreenStage(engine, scene, scene.grade);
    this.sparks = new Sparks(320, { gravity: 9.8, drag: 0.7, floor: 0.01 });
    this.air = new Air(420);
    this.smoke.mesh.name = 'cinema-smoke';
    this.smoke.mesh.visible = false;
    const steel = scene.ship.kit.dark;
    this.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1, 6).translate(0, -0.5, 0), steel);
    this.housing = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.22), steel);
    for (const part of [this.cable, this.housing]) {
      part.name = 'cinema-pendant';
      part.frustumCulled = false;
      part.visible = false;
      this.pendant.add(part);
    }
    scene.scene.add(this.pendant);
    this.readout = new Readout(scene.scene);
    scene.scene.add(this.sparks.mesh, this.air.group, this.flares.mesh, this.smoke.mesh);
  }

  async prepare(): Promise<void> {
    prepareCinemaSound();
    await this.screen.prepare();
  }

  get camera(): THREE.PerspectiveCamera {
    return this.scene.camera;
  }

  begin(): void {
    // Whatever the last one left, if it was cut away from.
    this.end();
    this.low = getActiveEngine()!.getQualityTier() === 'low';
    this.air.share(this.low ? 0.38 : 1);
    this.screen.begin();
    this.air.show(true);
  }

  /**
   * A lamp of the scene's own, in the zone the eye is in unless `zone` says otherwise (it is only lit
   * while its zone is in view). Its `intensity` is the scene's to move from frame to frame; the rest is
   * fixed once it is lit. Gone at the end of the cutscene, or when it is put out (douse).
   */
  lamp(x: number, y: number, z: number, color: number, distance: number, zone: ZoneId = this.scene.sight.here): Fixture {
    const lamp: Fixture = { zone, x, y, z, color, distance, intensity: 0, own: true, keep: 1e3, cue: true };
    this.lamps.push(lamp);
    this.scene.ship.kit.fixtures.push(lamp);
    return lamp;
  }

  /** The torn lamp at the end of `length` metres of cable. */
  hang(length: number): void {
    this.cable.visible = this.housing.visible = true;
    this.cable.scale.y = length;
    this.housing.position.y = -length;
  }

  /** Gives a lamp's light back to the ship. */
  douse(lamp: Fixture): void {
    const { fixtures } = this.scene.ship.kit;
    for (const list of [this.lamps, fixtures]) {
      const i = list.indexOf(lamp);
      if (i >= 0) list.splice(i, 1);
    }
  }

  /** Call every frame, last: the camera's weight goes on over the pose the scene has just given it. */
  frame(dt: number, fov = FOV): void {
    const { camera } = this;
    if (Math.abs(camera.fov - fov) > 1e-3) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    this.rig.apply(camera, dt);
    camera.updateWorldMatrix(true, false);
    this.air.update(dt, camera);
    this.sparks.update(dt);
    this.flares.update();
    this.puff(dt);
    this.screen.frame(camera);
  }

  private puff(dt: number): void {
    this.smoke.mesh.visible = this.smoke.alive > 0;
    if (this.smoke.mesh.visible) this.smoke.update(dt, this.camera, (_x, _y, _z, out) => out.copy(this.smokeLight), _smoke);
  }

  /** A point of the world in the picture (uv), for the screen's effects. */
  onScreen(p: THREE.Vector3, out: THREE.Vector2): boolean {
    return this.screen.project(p, this.camera, out);
  }

  /** Cut short by the player: everything put away, and its sounds with it. */
  skip(): void {
    hushCinema();
    this.end();
  }

  /** Everything put away at once: the end of a scene that has already eased itself out, or one cut away from. */
  end(): void {
    this.easing?.();
    this.easing = null;
    for (const lamp of [...this.lamps]) this.douse(lamp);
    this.air.off();
    this.sparks.off();
    this.flares.off();
    this.cable.visible = this.housing.visible = false;
    this.scene.ship.kit.glass.opacity = this.glass;
    this.scene.sky.setBrightness(1);
    this.readout.off();
    this.smoke.mesh.visible = false;
    this.smoke.clear();
    this.rig.rest();
    this.screen.end();
    if (this.camera.fov !== FOV) {
      this.camera.fov = FOV;
      this.camera.updateProjectionMatrix();
    }
  }

  /**
   * The end of a scene that hands the player back their eyes: what is still in the air fades and the
   * grade goes back to the one the ship is played in over `seconds`, with control already theirs.
   */
  release(seconds: number): void {
    const { screen, air, scene } = this;
    const grade = { ...screen.grade, cool: [...screen.grade.cool], warm: [...screen.grade.warm] } as typeof screen.grade;
    const levels = air.beams.map((b) => b.level);
    const ambient = air.ambient.clone();
    const lit = this.lamps.map((l) => l.intensity);
    screen.fx.reset();
    let t = 0;
    let before = 1;
    const off = scene.addFrameHook((_e, dt) => {
      t += dt;
      const k = Math.min(1, t / seconds);
      const left = (1 - k) * (1 - k);
      this.flares.fade(left / Math.max(before, 1e-6));
      this.flares.update();
      before = left;
      screen.blend(grade, left);
      air.beams.forEach((b, i) => (b.level = levels[i] * left));
      air.ambient.copy(ambient).multiplyScalar(left);
      this.lamps.forEach((l, i) => (l.intensity = lit[i] * left));
      air.update(dt, this.camera);
      this.sparks.update(dt);
      this.puff(dt);
      screen.frame(this.camera);
      if (k >= 1) this.end();
    });
    this.easing = () => {
      this.easing = null;
      off();
    };
  }

  dispose(): void {
    this.end();
    this.screen.dispose();
    this.air.dispose();
    this.sparks.dispose();
    this.flares.dispose();
    this.smoke.mesh.geometry.dispose();
    const cloud = this.smoke.mesh.material as THREE.MeshBasicMaterial;
    cloud.map?.dispose();
    cloud.dispose();
    this.cable.geometry.dispose();
    this.housing.geometry.dispose();
    this.readout.dispose();
  }
}
