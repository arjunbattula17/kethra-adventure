import * as THREE from 'three';
import { unbounded } from '../../cinema/unbounded';
import { SKY_ORDER } from '../../galaxy/spaceSky';
import type { LensPass } from '../../galaxy/title/singularity/lensPass';

/** The layer of what is so far off that its light comes to the eye past the hole. A camera that sees this one too draws it all as one scene. */
export const SKY_LAYER = 1;

const _size = new THREE.Vector2();

/**
 * The sky with the hole in it, for a shot that has things nearer than the hole (OutsideScene.ts, `cruise`).
 *
 * The title's lens is laid over the finished picture and bends all of it, ship and all. Here what is on SKY_LAYER goes into a picture of its
 * own first, and the lens stands behind everything else in the scene with that picture, bent: so the ship and the rocks are where they are,
 * and what is behind them is there to be seen, round the other side. It is one full-screen picture more to keep, and nothing more to draw.
 */
export class BentSky {
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly lens: LensPass;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;
  /** Its edges are not smoothed, on any setting: there is hardly one in it, and the lens draws all of it out. */
  private readonly picture = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  private taking = false;

  constructor(lens: LensPass, scene: THREE.Scene, camera: THREE.Camera) {
    this.lens = lens;
    this.scene = scene;
    this.camera = camera;
    this.mesh = unbounded(lens.backdrop());
    this.mesh.name = 'bent-sky';
    // After everything solid, as the sky it stands in for: none of it is worked out where a hull or a rock is in front.
    this.mesh.renderOrder = SKY_ORDER;
    scene.add(this.mesh);
    // With the scene's own draw, and not with its update: behind a cover the scene moves on and nothing of it is drawn (Engine, `loop`),
    // which leaves the card to whatever is being made ready there.
    scene.onBeforeRender = (renderer) => this.take(renderer);
    this.show(false);
  }

  /** Whether the lens stands in for the sky, or the camera sees that for itself. */
  show(on: boolean): void {
    this.mesh.visible = on;
    if (on) this.camera.layers.disable(SKY_LAYER);
    else this.camera.layers.enable(SKY_LAYER);
  }

  get shown(): boolean {
    return this.mesh.visible;
  }

  /** Draws the sky, for the lens, as the camera has it now. */
  private take(renderer: THREE.WebGLRenderer): void {
    if (!this.mesh.visible || this.taking) return;
    const { camera, picture } = this;
    const { x, y } = renderer.getDrawingBufferSize(_size);
    picture.setSize(x, y);
    const target = renderer.getRenderTarget();
    const { mask } = camera.layers;
    camera.layers.set(SKY_LAYER);
    this.taking = true;
    renderer.setRenderTarget(picture);
    try {
      renderer.render(this.scene, camera);
    } finally {
      renderer.setRenderTarget(target);
      this.taking = false;
      camera.layers.mask = mask;
    }
    this.lens.uniforms.tDiffuse.value = picture.texture;
  }

  dispose(): void {
    this.show(false);
    this.scene.onBeforeRender = () => {};
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.picture.dispose();
    this.lens.uniforms.tDiffuse.value = null;
  }
}
