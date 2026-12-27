import './coolant.css';
import { t } from '../../content/strings';
import { COOLANT } from '../../content/tuning';
import { ShipSounds } from '../../audio/shipSounds';
import { ControlsPanel } from '../../ui/ControlsPanel';
import { PanelManager } from '../../ui/PanelManager';
import { registerSolver } from '../../debug/hooks';
import { motion } from '../../motion';
import { COLS, E, FIXED, N, POD, PUMP, ROWS, S, SOLVED, W, deal, firstWrong, flow, turned } from './board';

const DRY = '#46515c';
const WET = '#3fa7ff';
const EDGE = 8;

/**
 * The coolant loop, as the player sees it: the same calm board as the wiring (ship/relink), with pipes in
 * place of wires. A click or Space turns a section a quarter to the right; the coolant is drawn as far as it
 * runs, so what is wrong is wherever the blue stops.
 */
export class CoolantPanel {
  private cells = deal();
  private readonly turn = new Float32Array(COLS * ROWS);
  private cursor = PUMP - COLS;
  private keyboard = false;
  private hover = -1;
  private solved = false;
  private solvedAt = 0;
  private open_ = 0;
  private hinted = -1;
  private readonly onSolved: () => void;
  private canvas: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  private cell = COOLANT.CELL_PX as number;
  private show: HTMLButtonElement | null = null;
  private undo: (() => void)[] = [];
  private raf = 0;
  private last = 0;
  private time = 0;

  constructor(onSolved: () => void) {
    this.onSolved = onSolved;
  }

  open(): void {
    if (this.solved) return;
    const panel = document.createElement('div');
    panel.className = 'panel coolant-panel';
    const head = document.createElement('div');
    head.className = 'coolant-head';
    const strong = document.createElement('b');
    strong.textContent = t('coolant.header');
    head.append(strong, ` ${t('coolant.how')}`);
    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', `${t('coolant.header')} ${t('coolant.how')}`);
    const foot = document.createElement('div');
    foot.className = 'coolant-foot';
    foot.innerHTML = `<span><span class="keycap">R</span> ${t('relink.reset')}</span><span><span class="keycap">Esc</span> ${t('controls.word.close')}</span>`;
    const show = document.createElement('button');
    show.type = 'button';
    show.className = 'btn quiet coolant-show';
    show.textContent = t('coolant.showOne');
    show.hidden = true;
    show.onclick = () => this.showOne();
    foot.append(show);
    panel.append(head, canvas, foot);
    this.canvas = canvas;
    this.show = show;
    this.g = canvas.getContext('2d')!;
    const size = () => {
      const room = Math.min((window.innerWidth - 96) / COLS, (window.innerHeight - 190) / ROWS);
      this.cell = Math.max(COOLANT.MIN_CELL, Math.min(COOLANT.CELL_PX * Math.max(1, window.innerHeight / 1080), Math.floor(room)));
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = COLS * this.cell * ratio;
      canvas.height = ROWS * this.cell * ratio;
      canvas.style.width = `${COLS * this.cell}px`;
      canvas.style.height = `${ROWS * this.cell}px`;
      this.g!.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    size();
    const where = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const c = Math.floor(((e.clientX - r.left) / r.width) * COLS);
      const row = Math.floor(((e.clientY - r.top) / r.height) * ROWS);
      return c < 0 || row < 0 || c >= COLS || row >= ROWS ? -1 : row * COLS + c;
    };
    canvas.addEventListener('pointermove', (e) => {
      this.hover = where(e);
      this.keyboard = false;
    });
    canvas.addEventListener('pointerleave', () => (this.hover = -1));
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 0) this.rotate(where(e));
    });
    const key = (e: KeyboardEvent) => {
      if (PanelManager.activeId !== 'coolant') return;
      const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS } as Record<string, number>)[e.code];
      if (step !== undefined) {
        const next = this.cursor + step;
        if (next >= 0 && next < COLS * ROWS && !(Math.abs(step) === 1 && Math.floor(next / COLS) !== Math.floor(this.cursor / COLS))) this.cursor = next;
        this.keyboard = true;
        e.preventDefault();
      } else if ((e.code === 'Space' || e.code === 'Enter') && e.target !== this.show) {
        e.preventDefault();
        if (!e.repeat) this.rotate(this.cursor);
        this.keyboard = true;
      } else if (e.code === 'KeyR' && !this.solved) {
        this.cells = deal();
        this.turn.fill(0);
        ShipSounds.zip();
      }
    };
    window.addEventListener('keydown', key);
    window.addEventListener('resize', size);
    this.undo.push(() => window.removeEventListener('keydown', key), () => window.removeEventListener('resize', size), ControlsPanel.show('coolant'), registerSolver('coolant', () => this.solveNow()));
    PanelManager.open(panel, () => this.closed(), undefined, 'coolant');
    canvas.focus({ preventScroll: true });
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private closed(): void {
    cancelAnimationFrame(this.raf);
    for (const off of this.undo.splice(0)) off();
    this.canvas = null;
    if (this.solved) this.onSolved();
  }

  /** The tests' way through: every section as it should be. */
  solveNow(): void {
    this.cells = [...SOLVED];
    this.check();
  }

  private showOne(): void {
    const i = firstWrong(this.cells);
    if (i < 0) return;
    this.cells[i] = SOLVED[i];
    this.turn[i] = -1;
    this.hinted = -1;
    ShipSounds.wire(1);
    this.check();
  }

  private rotate(i: number): void {
    if (i < 0 || this.solved || this.cells[i] === 0) return;
    if (FIXED.has(i)) return ShipSounds.refuse();
    this.cells[i] = turned(this.cells[i]);
    // Drawn from where it was, round to where it is.
    this.turn[i] -= 1;
    if (this.hinted === i) this.hinted = -1;
    ShipSounds.valve();
    this.check();
  }

  private check(): void {
    if (this.solved || !flow(this.cells).whole) return;
    this.solved = true;
    this.solvedAt = this.time;
    ShipSounds.relinkSolved();
    ShipSounds.flowing();
    if (this.canvas) this.canvas.parentElement!.querySelector('.coolant-head')!.classList.add('solved');
  }

  private readonly frame = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    if (!this.solved) {
      this.open_ += dt;
      if (this.open_ > COOLANT.HINT_GLOW) this.hinted = firstWrong(this.cells);
      if (this.open_ > COOLANT.HINT_BUTTON && this.show) this.show.hidden = false;
    } else if (this.time - this.solvedAt > COOLANT.SOLVED_CLOSE) {
      PanelManager.close('coolant');
      return;
    }
    for (let i = 0; i < this.turn.length; i++) if (this.turn[i] < 0) this.turn[i] = Math.min(0, this.turn[i] + dt / COOLANT.TURN_SECONDS);
    this.draw();
    if (this.canvas) this.raf = requestAnimationFrame(this.frame);
  };

  private draw(): void {
    const g = this.g!;
    const { cell } = this;
    g.clearRect(0, 0, COLS * cell, ROWS * cell);
    const { reached } = flow(this.cells);
    const wet = new Set(reached);
    const gap = 3;
    for (let i = 0; i < COLS * ROWS; i++) {
      const x = (i % COLS) * cell;
      const y = Math.floor(i / COLS) * cell;
      const open = this.cells[i];
      const on = (this.keyboard ? this.cursor : this.hover) === i && open !== 0;
      g.fillStyle = open === 0 ? '#0b0e12' : on ? '#26303a' : '#1a2129';
      g.beginPath();
      g.roundRect(x + gap, y + gap, cell - gap * 2, cell - gap * 2, EDGE);
      g.fill();
      if (this.keyboard && this.cursor === i) {
        g.strokeStyle = '#eae2d0';
        g.lineWidth = 2;
        g.stroke();
      }
      if (this.hinted === i) {
        g.strokeStyle = `rgba(217,164,65,${motion.reduced ? 0.8 : 0.45 + 0.4 * Math.sin(this.time * 4)})`;
        g.lineWidth = 3;
        g.stroke();
      }
      if (open === 0) continue;
      g.save();
      g.translate(x + cell / 2, y + cell / 2);
      g.rotate((this.turn[i] * Math.PI) / 2);
      this.pipe(open, wet.has(i));
      g.restore();
      if (i === PUMP || i === POD) this.end(x, y, i === PUMP);
    }
  }

  /** A section: from each of its openings to the middle, round where it turns. */
  private pipe(open: number, wet: boolean): void {
    const g = this.g!;
    const r = this.cell / 2 - 3;
    const path = () => {
      g.beginPath();
      const ends: [number, number][] = [];
      if (open & N) ends.push([0, -r]);
      if (open & E) ends.push([r, 0]);
      if (open & S) ends.push([0, r]);
      if (open & W) ends.push([-r, 0]);
      const [a, b] = ends;
      g.moveTo(...a);
      if (a[0] + b[0] === 0 && a[1] + b[1] === 0) g.lineTo(...b);
      else g.quadraticCurveTo(0, 0, ...b);
    };
    g.lineCap = 'butt';
    const wide = this.cell * 0.36;
    if (wet) {
      g.shadowColor = WET;
      g.shadowBlur = this.solved ? 22 : 12;
    }
    g.strokeStyle = wet ? WET : DRY;
    g.lineWidth = wide;
    path();
    g.stroke();
    g.shadowBlur = 0;
    // A bright line down it: still when dry, running when wet.
    g.strokeStyle = wet ? 'rgba(225,242,255,0.75)' : 'rgba(255,255,255,0.1)';
    g.lineWidth = Math.max(2, wide * 0.16);
    if (wet && !motion.reduced) {
      g.setLineDash([this.cell * 0.14, this.cell * 0.12]);
      g.lineDashOffset = -this.time * this.cell * 0.6;
    }
    path();
    g.stroke();
    g.setLineDash([]);
  }

  private end(x: number, y: number, pump: boolean): void {
    const g = this.g!;
    const { cell } = this;
    g.fillStyle = '#0e1217';
    g.strokeStyle = pump ? WET : '#3ddc84';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x + cell / 2, y + cell / 2, cell * 0.3, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#f7f3e9';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${Math.round(cell * 0.17)}px Rajdhani, sans-serif`;
    g.fillText(t(pump ? 'coolant.in' : 'coolant.out').toUpperCase(), x + cell / 2, y + cell / 2 + 1);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    for (const off of this.undo.splice(0)) off();
  }
}
