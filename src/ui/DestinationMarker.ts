import * as THREE from 'three';
import { t } from '../content/strings';
import { MARKER } from '../content/tuning';

const _at = new THREE.Vector3();
const _eye = new THREE.Vector3();

/**
 * The mark on the final destination, for a player who is lost: a small amber diamond with the distance in
 * metres, over the thing itself, or at the edge of the screen on that side while it is out of the picture.
 * It is away until the objective has stood for MARKER.AFTER seconds, comes up over MARKER.FADE, and goes
 * again when the objective changes. ORION's Lantern can be asked for it sooner.
 */
export class DestinationMarker {
  private readonly el = document.createElement('div');
  private readonly metres = document.createElement('span');
  private readonly target = new THREE.Vector3();
  private has = false;
  /** Seconds this objective has stood. */
  private stood = 0;
  private shown = 0;
  private asked = false;
  private written = -1;
  /** How long before it comes up: shorter in the run. */
  after: number = MARKER.AFTER;

  constructor() {
    this.el.className = 'destination-marker';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = '<i></i>';
    this.metres.className = 'num';
    this.el.append(this.metres);
    document.getElementById('ui-root')!.appendChild(this.el);
  }

  /** How far up it is, 0 to 1: for the tools in tools/. */
  get level(): number {
    return this.shown;
  }

  /** A new objective, or none: the mark is away and its time starts again. The same one again changes nothing. */
  point(target: THREE.Vector3 | null): void {
    if (!target) {
      this.has = false;
      this.reset();
      return;
    }
    if (this.has && this.target.distanceToSquared(target) < 0.01) return;
    this.has = true;
    this.target.copy(target);
    this.reset();
  }

  private reset(): void {
    this.stood = 0;
    this.asked = false;
    this.shown = 0;
    this.el.style.opacity = '0';
  }

  /** ORION was asked the way: up now. */
  ask(): void {
    this.asked = true;
  }

  /** Once a frame. `live`: the player has the game, and nothing is over it. */
  update(dt: number, camera: THREE.PerspectiveCamera, live: boolean): void {
    if (!this.has) return;
    if (live) this.stood += dt;
    const want = this.asked || this.stood >= this.after;
    this.shown = THREE.MathUtils.clamp(this.shown + (want ? dt / (this.asked ? 0.4 : MARKER.FADE) : -dt), 0, 1);
    const up = live ? this.shown : 0;
    this.el.style.opacity = up.toFixed(3);
    if (up <= 0) return;
    camera.getWorldPosition(_eye);
    const far = _eye.distanceTo(this.target);
    _at.copy(this.target);
    _at.y += MARKER.ABOVE;
    _at.applyMatrix4(camera.matrixWorldInverse);
    const behind = _at.z > -0.05;
    _at.applyMatrix4(camera.projectionMatrix);
    const w = window.innerWidth;
    const h = window.innerHeight;
    let x = _at.x * (behind ? -1 : 1);
    let y = _at.y * (behind ? -1 : 1);
    const ex = 1 - (2 * MARKER.INSET) / w;
    const ey = 1 - (2 * MARKER.INSET) / h;
    const off = behind || Math.abs(x) > ex || Math.abs(y) > ey;
    if (off) {
      const k = Math.max(Math.abs(x) / ex, Math.abs(y) / ey, 1e-4);
      x /= k;
      y /= k;
    }
    this.el.classList.toggle('at-edge', off);
    this.el.style.transform = `translate(${(((x + 1) / 2) * w).toFixed(1)}px, ${(((1 - y) / 2) * h).toFixed(1)}px)`;
    const n = Math.round(far);
    if (n !== this.written) {
      this.written = n;
      this.metres.textContent = t('marker.metres', { n: String(n) });
    }
  }

  dispose(): void {
    this.el.remove();
  }
}
