import * as THREE from 'three';
import type { ShipInteriorScene } from '../ShipInteriorScene';
import { MONITOR_ANCHOR, NAV_SCREEN } from '../interior/console';
import { lamp } from '../interior/roomKit';
import { PAINT_CONTEXT } from '../../core/paintCanvas';
import { t } from '../../content/strings';
import { WAKE } from '../../content/tuning';

/**
 * The navigation console's lighting fault: a small red lamp over the monitor bank, blinking once a
 * second and lit for half of it, and the centre screen reading LIGHTING FAULT. In the dark cabin
 * they are the only things asking to be looked at, which is what leads the player to the console.
 *
 * The lamp is a few centimetres across: a blink that small is not a flash of the screen, so it is
 * outside what the flash guard limits (motion.requestFlash, which is for full-screen light).
 */
export interface Fault {
  setActive(on: boolean): void;
  /** Steps the blink; returns whether the lamp is lit this frame. */
  update(time: number): boolean;
  dispose(): void;
}

const RED = 0xff3b30;

export function buildFault(scene: ShipInteriorScene): Fault {
  const light = lamp(scene.scene, new THREE.SphereGeometry(0.045, 14, 10), MONITOR_ANCHOR.x, MONITOR_ANCHOR.y + 0.78, MONITOR_ANCHOR.z + 0.16);
  light.mesh.name = 'console-fault-lamp';
  // Made after the room has sorted its lights into power stages (ShipPower.collect), so the stages
  // leave it alone: it blinks at full strength in the dark.

  const pane = scene.navScreen;
  let texture: THREE.CanvasTexture | null = null;
  if (pane) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = Math.round((1024 * NAV_SCREEN.h) / NAV_SCREEN.w);
    const g = canvas.getContext('2d', PAINT_CONTEXT)!;
    {
      const { width: w, height: h } = canvas;
      g.fillStyle = '#1a0406';
      g.fillRect(0, 0, w, h);
      // The top of this screen is behind the upper row's rail (NAV_SCREEN.hiddenTop): everything
      // that matters sits below that line.
      const top = h * NAV_SCREEN.hiddenTop;
      const mid = top + (h - top) / 2;
      g.strokeStyle = '#ff3b30';
      g.lineWidth = 6;
      g.strokeRect(28, top + 18, w - 56, h - top - 36);
      // The warning triangle, and the words.
      g.beginPath();
      g.moveTo(150, mid - 78);
      g.lineTo(232, mid + 62);
      g.lineTo(68, mid + 62);
      g.closePath();
      g.stroke();
      g.fillStyle = '#ff3b30';
      g.fillRect(143, mid - 30, 14, 52);
      g.fillRect(143, mid + 32, 14, 14);
      g.textBaseline = 'middle';
      g.font = '700 92px Rajdhani, sans-serif';
      g.fillText(t('relink.fault').toUpperCase(), 280, mid - 26);
      g.font = '500 34px "Atkinson Hyperlegible", sans-serif';
      g.fillStyle = '#ff8a80';
      g.fillText(t('relink.fault.sub'), 284, mid + 54);
    }
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    // On the pane from the start, though nothing shows it yet, so that it goes to the card with the room's
    // other pictures and not in the frame the view first turns to it.
    pane.material.map = texture;
  }

  let active = false;
  return {
    setActive(on) {
      active = on;
      if (!on) light.set(null);
      if (pane && texture) {
        pane.material.opacity = on ? 1 : 0;
        pane.visible = on;
      }
    },
    update(time) {
      if (!active) return false;
      const on = (time * WAKE.LAMP_HZ) % 1 < 0.5;
      light.set(on ? RED : null, 3);
      return on;
    },
    dispose() {
      light.mesh.removeFromParent();
      texture?.dispose();
    },
  };
}
