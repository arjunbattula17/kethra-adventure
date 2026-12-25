import * as THREE from 'three';
import type { Engine, GameScene } from '../core/Engine';
import type { GradeProfile } from '../core/GradeGlowPass';
import { lerpGrade } from '../core/GradeGlowPass';
import { CinePass } from './cinePass';

const copyGrade = (g: GradeProfile): GradeProfile => ({ ...g, cool: [...g.cool], warm: [...g.warm] });
const _v = new THREE.Vector3();

/**
 * A cutscene's hold on the whole picture: its pass (CinePass) and its colour grade. The scene sets the
 * pass's uniforms and `grade` as it likes each frame and calls frame(); the pass is only in the chain
 * while it changes anything, and end() puts back the grade the scene is played in.
 */
export class ScreenStage {
  readonly fx: CinePass;
  /** This frame's grade: written by the scene, usually with blend(). */
  readonly grade: GradeProfile;
  /** The grade the scene is played in: read as it is now, since the ship's goes with its power. */
  private readonly rest: GradeProfile;
  private readonly engine: Engine;
  private readonly owner: GameScene;
  private active = false;

  constructor(engine: Engine, owner: GameScene, rest: GradeProfile) {
    this.engine = engine;
    this.owner = owner;
    this.rest = rest;
    this.grade = copyGrade(rest);
    this.fx = new CinePass(engine.getQualityTier());
  }

  /** Compiles the pass and draws it once, unseen: with the scene's own preparation, behind its cover. */
  async prepare(): Promise<void> {
    await this.fx.compile(this.engine.renderer).catch(() => {});
    this.fx.warm(this.engine.renderer);
  }

  begin(): void {
    this.active = true;
    // As the machine is judged now: it may have been measured since this was made.
    this.fx.setTier(this.engine.getQualityTier());
    this.fx.reset();
    lerpGrade(this.rest, this.rest, 0, this.grade);
  }

  /** The grade `k` of the way from the one the scene is played in to `to`. */
  blend(to: GradeProfile, k: number): void {
    lerpGrade(this.rest, to, k, this.grade);
  }

  /** Where a point of the world is on screen (uv, 0 to 1), into `out`; false when it is behind the camera. */
  project(point: THREE.Vector3, camera: THREE.PerspectiveCamera, out: THREE.Vector2): boolean {
    camera.updateWorldMatrix(true, false);
    _v.copy(point).applyMatrix4(camera.matrixWorldInverse);
    if (_v.z >= -1e-3) return false;
    _v.applyMatrix4(camera.projectionMatrix);
    out.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5);
    return true;
  }

  /** Puts this frame's values to work. Call last, after the camera is placed. */
  frame(camera: THREE.PerspectiveCamera): void {
    if (!this.active) return;
    this.fx.uniforms.uAspect.value = camera.aspect;
    // Asked for every frame: at rest it is left out of the chain, and is back the moment it has something to do.
    this.engine.setScreenEffect(this.fx.atRest ? null : this.fx);
    this.engine.setGrade(this.grade);
  }

  /** Back to the picture the scene is played in. Nothing to put back once another scene has the screen. */
  end(): void {
    if (!this.active) return;
    this.active = false;
    this.fx.reset();
    if (this.engine.getCurrentScene() !== this.owner) return;
    this.engine.setScreenEffect(null);
    this.engine.setGrade(this.rest);
  }

  get running(): boolean {
    return this.active;
  }

  dispose(): void {
    this.end();
    this.fx.dispose();
  }
}
