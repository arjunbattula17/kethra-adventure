import * as THREE from 'three';
import { ARROW } from '../content/tuning';
import { motion } from '../motion';

/**
 * The objective's chevron at the screen's edge (DECISIONS D-50). The yellow arrow floats over the
 * objective itself (ObjectiveArrow.ts), and is only drawn where the objective is in sight; in a
 * ship of sixteen zones it usually is not. Then this stands in for it: a small chevron on an
 * ellipse just inside the screen's edge, pointing the way to walk, which the director gives as the
 * next doorway on the way there.
 *
 * A way that is in front of the player puts the chevron at the top, pointing up; one behind them
 * puts it at the bottom, pointing down. It is a few pixels across and does not flash: under reduced
 * motion it only loses its slow pulse.
 */
export class EdgeChevron {
  private readonly el = document.createElement('div');
  private shown = false;

  constructor() {
    this.el.className = 'edge-chevron';
    this.el.setAttribute('aria-hidden', 'true');
    // It is its own layer (will-change in style.css), painted once and only moved: painted at twice the size
    // it is shown at, so that its edges stay sharp as it turns and pulses.
    this.el.style.setProperty('--edge-size', `${ARROW.EDGE_SIZE * 2}px`);
    const colour = `#${ARROW.COLOR.toString(16).padStart(6, '0')}`;
    this.el.innerHTML = `<svg viewBox="-12 -12 24 24"><path d="M-9 5 L0 -8 L9 5 L5.5 7.5 L0 0 L-5.5 7.5 Z" fill="${colour}" stroke="#0b0c0f" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
    document.getElementById('ui-root')!.appendChild(this.el);
  }

  /** Points the way to `point` on the deck, or hides when it is null. */
  update(camera: THREE.Camera, point: { x: number; z: number } | null): void {
    if (!point) {
      if (this.shown) this.el.classList.remove('on');
      this.shown = false;
      return;
    }
    // The bearing of the point from the way the eye faces, in plan: 0 ahead, positive to the right.
    camera.getWorldPosition(_eye);
    camera.getWorldDirection(_ahead);
    const bearing = Math.atan2(_ahead.x * (point.z - _eye.z) - _ahead.z * (point.x - _eye.x), _ahead.x * (point.x - _eye.x) + _ahead.z * (point.z - _eye.z));
    const w = window.innerWidth;
    const h = window.innerHeight;
    const x = w / 2 + Math.sin(bearing) * (w / 2 - ARROW.EDGE_INSET);
    const y = h / 2 - Math.cos(bearing) * (h / 2 - ARROW.EDGE_INSET);
    const pulse = motion.reduced ? 1 : 1 + 0.08 * Math.sin(motion.clocks.ui.time * 4);
    this.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${bearing.toFixed(3)}rad) scale(${(pulse / 2).toFixed(4)})`;
    if (!this.shown) this.el.classList.add('on');
    this.shown = true;
  }

  dispose(): void {
    this.el.remove();
  }
}

const _eye = new THREE.Vector3();
const _ahead = new THREE.Vector3();
