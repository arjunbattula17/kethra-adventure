import './thaw.css';
import { BINDINGS } from '../../content/controls';
import { t } from '../../content/strings';
import { THAW } from '../../content/tuning';
import { ControlsPanel } from '../../ui/ControlsPanel';
import { PanelManager } from '../../ui/PanelManager';
import { registerSolver } from '../../debug/hooks';
import { gameState } from '../../core/GameState';
import { InputManager } from '../../core/InputManager';
import { ShipSounds } from '../../audio/shipSounds';

const W = 620;
const H = 190;

/** Where the thaw's curve is after `s` seconds held on it: up from frozen to warm, in no great hurry, with a slow drift that is nobody's to choose. */
export function curveAt(s: number): number {
  const k = Math.min(1, Math.max(0, s / THAW.SECONDS));
  const climb = THAW.FROM + (THAW.TO - THAW.FROM) * (k * k * (3 - 2 * k) * 0.55 + k * 0.45);
  const wander = Math.sin((s / THAW.DRIFT_SECONDS) * Math.PI * 2) * THAW.DRIFT + Math.sin((s / THAW.DRIFT_SECONDS) * Math.PI * 4.6 + 1) * THAW.DRIFT * 0.35;
  // It settles at both ends: the start is fair, and warm is warm.
  return climb + wander * Math.min(1, s / 4) * Math.min(1, (THAW.SECONDS - s) / 3);
}

/**
 * The thaw at Quill's pod (the story bible, level 4): her temperature held on a curve for thirty seconds by a
 * heater that is either on or off. Off the curve the clock stops, and the curve waits; it cannot be failed,
 * only taken slowly. Drawn over the pod, which is there to be looked at; the chapter steps it.
 */
export class Thaw {
  /** 0 to 1. */
  progress = 0;
  /** Degrees off the middle of the band, for MEND to be worried about. */
  off = 0;
  private temp: number = THAW.FROM;
  private rate = 0;
  private held = 0;
  private out = 0;
  private time = 0;
  private heating = false;
  private mouse = false;
  private readonly trail: number[] = [];
  private readonly el = document.createElement('div');
  private readonly g: CanvasRenderingContext2D;
  private readonly undo: (() => void)[] = [];
  private readonly band: number;
  private won = false;

  constructor() {
    this.band = THAW.BAND * (gameState.data.attributes.engineering >= 3 ? THAW.ENGINEERING : 1);
    const { el } = this;
    el.className = 'hud-frame thaw-card';
    const how = document.createElement('div');
    how.className = 'thaw-how';
    const strong = document.createElement('b');
    strong.textContent = t('thaw.header');
    how.append(strong, ` ${t('thaw.how')}`);
    const canvas = document.createElement('canvas');
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * ratio;
    canvas.height = H * ratio;
    this.g = canvas.getContext('2d')!;
    this.g.scale(ratio, ratio);
    el.append(how, canvas);
    document.getElementById('ui-root')!.appendChild(el);
    requestAnimationFrame(() => el.classList.add('visible'));
    const press = (on: boolean) => (e: PointerEvent) => {
      if (e.button === 0) this.mouse = on && !PanelManager.isOpen;
    };
    const down = press(true);
    const up = press(false);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    this.undo.push(
      () => window.removeEventListener('pointerdown', down),
      () => window.removeEventListener('pointerup', up),
      ControlsPanel.show('thaw'),
      registerSolver('thaw', () => (this.progress = 1)),
    );
    this.draw();
  }

  get done(): boolean {
    return this.progress >= 1;
  }

  update(dt: number): void {
    if (this.done) return;
    this.time += dt;
    let on = this.mouse;
    for (const code of BINDINGS.thawHeat.codes) if (InputManager.isDown(code)) on = true;
    if (on !== this.heating) ShipSounds.heater(on);
    this.heating = on;
    const want = on ? THAW.HEAT : -THAW.COOL;
    this.rate += (want - this.rate) * Math.min(1, dt * THAW.RESPONSE);
    this.temp = Math.max(THAW.FROM - 6, Math.min(THAW.TO + 8, this.temp + this.rate * dt));
    this.off = this.temp - curveAt(this.held);
    if (Math.abs(this.off) <= this.band) {
      this.out = 0;
      this.held += dt;
    } else {
      this.out += dt;
      // A slip over the edge is forgiven; then the curve stands and waits.
      if (this.out < THAW.PATIENCE) this.held += dt;
    }
    this.progress = Math.min(1, this.held / THAW.SECONDS);
    this.trail.push(this.held, this.temp);
    if (this.trail.length > 900) this.trail.splice(0, 2);
    this.draw();
  }

  /** It is over: the card says so and goes. */
  finish(): void {
    if (this.won) return;
    this.won = true;
    this.el.classList.add('won');
    this.el.querySelector('.thaw-how')!.textContent = t('thaw.done');
    setTimeout(() => this.dispose(), 1100);
  }

  private draw(): void {
    const { g } = this;
    g.fillStyle = '#0e1217';
    g.fillRect(0, 0, W, H);
    // The clock runs along the bottom; the pen stands a third of the way across.
    const pen = W * 0.34;
    const px = 26;
    const x = (s: number) => pen + (s - this.held) * px;
    const y = (deg: number) => H - 24 - ((deg - THAW.FROM + 6) / (THAW.TO - THAW.FROM + 14)) * (H - 44);
    const inside = Math.abs(this.off) <= this.band;
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    g.beginPath();
    const from = Math.max(0, this.held - pen / px - 1);
    const to = Math.min(THAW.SECONDS, this.held + (W - pen) / px + 1);
    for (let s = from; s <= to; s += 0.15) g.lineTo(x(s), y(curveAt(s) + this.band));
    for (let s = to; s >= from; s -= 0.15) g.lineTo(x(s), y(curveAt(s) - this.band));
    g.closePath();
    g.fillStyle = inside ? 'rgba(61,220,132,0.26)' : 'rgba(255,95,90,0.2)';
    g.fill();
    g.strokeStyle = inside ? 'rgba(61,220,132,0.8)' : 'rgba(255,95,90,0.8)';
    g.lineWidth = 1.5;
    g.stroke();
    // What it has been.
    g.strokeStyle = '#eae2d0';
    g.lineWidth = 3;
    g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < this.trail.length; i += 2) g.lineTo(x(this.trail[i]), y(this.trail[i + 1]));
    g.stroke();
    g.fillStyle = this.heating ? '#ffb04a' : '#8fd0ff';
    g.beginPath();
    g.arc(pen, y(this.temp), 8, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.font = '700 20px Rajdhani, sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = '#f7f3e9';
    g.fillText(`${this.temp.toFixed(1)} °C`, pen + 16, y(this.temp) - 16);
    g.fillStyle = '#a89e88';
    g.font = '600 15px Rajdhani, sans-serif';
    g.fillText(t('thaw.temp'), 12, 16);
    g.fillStyle = '#1f262d';
    g.fillRect(12, H - 12, W - 24, 5);
    g.fillStyle = '#3ddc84';
    g.fillRect(12, H - 12, (W - 24) * this.progress, 5);
  }

  dispose(): void {
    for (const off of this.undo.splice(0)) off();
    if (this.heating) ShipSounds.heater(false);
    this.heating = false;
    this.el.classList.remove('visible');
    setTimeout(() => this.el.remove(), 200);
  }
}
