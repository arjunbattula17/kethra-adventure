import * as THREE from 'three';
import { DECKS, paintDecks } from '../../zones/dressing';
import { PAINT_CONTEXT } from '../../../core/paintCanvas';

const W = 240;
const H = 139;

/**
 * The bridge's readout of engine, hull, power and doors (zones/dressing.ts, paintDecks), for a scene in
 * which they change: a picture of its own hung over the painted one, which is part of a sheet too big to
 * send to the card again in the middle of a shot. Drawn only while it differs.
 */
export class Readout {
  private readonly canvas = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly scene: THREE.Scene;
  private placed = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.canvas.width = W;
    this.canvas.height = H;
    this.g = this.canvas.getContext('2d', PAINT_CONTEXT)!;
    // Once now, with the ship's loading: the first drawing on a canvas is the slowest, and it is needed at the moment of the hit.
    paintDecks(this.g, W, H);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.8), new THREE.MeshBasicMaterial({ map: this.texture }));
    this.mesh.name = 'cinema-readout';
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** The four, 0 to 1 (null as the ship has them), and how torn the picture is. */
  show(values: readonly number[] | null, torn = 0): void {
    if (!this.placed) {
      const at = this.scene.getObjectByName(DECKS);
      if (!at) return;
      at.updateWorldMatrix(true, false);
      at.matrixWorld.decompose(this.mesh.position, this.mesh.quaternion, this.mesh.scale);
      this.placed = true;
    }
    const { g } = this;
    paintDecks(g, W, H, values ?? undefined);
    // Torn: bands of it slid sideways, and some of it gone.
    for (let i = 0; i < torn * 9; i++) {
      const y = Math.random() * H;
      const h = 4 + Math.random() * 16;
      g.drawImage(this.canvas, 0, y, W, h, (Math.random() - 0.5) * 90 * torn, y, W, h);
      if (Math.random() < 0.4) {
        g.fillStyle = '#04161c';
        g.fillRect(0, y, W, h * 0.7);
      }
    }
    this.texture.needsUpdate = true;
    this.mesh.visible = true;
  }

  off(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }
}
