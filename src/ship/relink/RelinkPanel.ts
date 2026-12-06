import './relink.css';
import { BOARD } from './board';
import type { Cell, WireDef, WireId, WireSymbol } from './board';
import { HintLadder, RelinkGame, hintTimes } from './rules';
import type { MoveResult } from './rules';
import { RELINK, THEME_STATS } from '../../content/tuning';
import { BINDINGS } from '../../content/controls';
import { t } from '../../content/strings';
import { PanelManager } from '../../ui/PanelManager';
import { ControlsPanel } from '../../ui/ControlsPanel';
import { orionSays } from '../../ui/orion';
import { ShipSounds } from '../../audio/shipSounds';
import { motion, MotionScope } from '../../motion';
import { registerMiniGame, registerSolver } from '../../debug/hooks';
import { mulberry32 } from '../../core/rng';

/**
 * Relink: the lighting board inside the navigation console (DECISIONS D-44). Five pairs of
 * terminals on a 6 x 6 grid; join each pair with a wire, never crossing another, until every cell
 * carries current. This file is the panel: it draws the board (rules.ts) on a canvas and turns the
 * mouse, a finger and the keys into moves. The board's state lives here between openings, so Esc
 * closes the panel and keeps what was drawn.
 *
 * It opens through PanelManager, which pauses the game clock, so everything here that moves runs
 * on the ui clock.
 */

/** How long the tangled stubs take to pull back into their terminals, once they start. */
const RETRACT_SECONDS = 0.25;
/** How long the terminals of the wire ORION points at keep pulsing. */
const POINT_SECONDS = 5;
/** The run of light along every wire when the board is solved. */
const SOLVED_RUN_SECONDS = 0.7;
/** The ticker's period: shorter than any display's frame, so it fires on every one. */
const EVERY_FRAME = 1 / 240;

const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const WIRES = new Map<WireId, WireDef>(BOARD.wires.map((w) => [w.id, w]));

/** A wire's symbol as a path centred on (x, y), `r` from centre to edge. */
function traceSymbol(ctx: CanvasRenderingContext2D, symbol: WireSymbol, x: number, y: number, r: number): void {
  ctx.beginPath();
  if (symbol === 'circle') {
    ctx.arc(x, y, r * 0.82, 0, Math.PI * 2);
  } else if (symbol === 'square') {
    ctx.rect(x - r * 0.72, y - r * 0.72, r * 1.44, r * 1.44);
  } else if (symbol === 'triangle') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.92, y + r * 0.68);
    ctx.lineTo(x - r * 0.92, y + r * 0.68);
    ctx.closePath();
  } else if (symbol === 'diamond') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.8, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.8, y);
    ctx.closePath();
  } else {
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 === 0 ? r : r * 0.44;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
      else ctx.lineTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
    }
    ctx.closePath();
  }
}

/** A tangled stub for the opening: a short broken wire from a terminal, in cell units from it. */
interface Stub {
  wire: WireDef;
  from: Cell;
  points: [number, number][];
}

/** The same tangle every time (seeded): two crooked stubs per wire, long enough to cross their neighbours. */
function tangle(): Stub[] {
  const random = mulberry32(0x5e11);
  const stubs: Stub[] = [];
  for (const wire of BOARD.wires) {
    for (const end of wire.ends) {
      const points: [number, number][] = [];
      let x = 0;
      let y = 0;
      let angle = random() * Math.PI * 2;
      for (let i = 0; i < 3; i++) {
        angle += (random() - 0.5) * 2.4;
        const length = 0.55 + random() * 0.5;
        x += Math.cos(angle) * length;
        y += Math.sin(angle) * length;
        points.push([x, y]);
      }
      stubs.push({ wire, from: end, points });
    }
  }
  return stubs;
}

/** Colours the canvas shares with the stylesheet, read from its tokens when the panel opens. */
interface Palette {
  void: string;
  steel: string;
  ink: string;
  accent: string;
  warn: string;
}

export class RelinkPanel {
  private readonly opts: { engineering: () => number; onSolved: () => void };
  private readonly game = new RelinkGame(BOARD);
  private readonly fx = new MotionScope('ui');
  private ladder: HintLadder | null = null;
  private readonly unregisterSolver: () => void;

  private isSolved = false;
  /** onSolved has been handed on (it is called once, however the panel came to close). */
  private reported = false;
  private opened = false;
  private openNow = false;

  // What exists only while the panel is open.
  private root: HTMLDivElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private titleEl: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private showOne: HTMLButtonElement | null = null;
  private palette: Palette = { void: '#07080a', steel: '#5d666f', ink: '#eae2d0', accent: '#d9a441', warn: '#d06a5c' };
  private pixels: number = RELINK.BOARD_PX;
  private ticker: { cancel(): void } | null = null;
  private closeTimer: { cancel(): void } | null = null;
  private lastFrame = 0;
  private undoControls: (() => void) | null = null;
  private unregisterGame: (() => void) | null = null;

  // Input.
  private drag: { id: WireId; pointer: number; cell: Cell } | null = null;
  private cursor: Cell = BOARD.wires[0].ends[0];
  private cursorShown = false;
  /** The wire the keyboard has picked up. */
  private carrying: WireId | null = null;

  // What the board is showing beyond its wires.
  private stubs: Stub[] | null = null;
  /** ui-clock times: when the opening tangle started (or -1), and when the board was solved. */
  private introAt = -1;
  private solvedAt = -1;
  private readonly refused = new Map<number, number>();
  private ghost: WireId | null = null;
  private pointed: { id: WireId; until: number } | null = null;
  private buttonOffered = false;

  constructor(opts: { engineering: () => number; onSolved: () => void }) {
    this.opts = opts;
    this.unregisterSolver = registerSolver('relink', () => this.solveNow());
  }

  get solved(): boolean {
    return this.isSolved;
  }

  /** Opens the board where the player left it. The first time, ORION says what it is and the tangle plays. */
  open(): void {
    this.show(false);
  }

  /** For the tests and the debug harness: the stored solution, and then the same ending a player gets. */
  solveNow(): void {
    if (this.isSolved) return;
    if (!this.openNow) this.show(true);
    this.introAt = -1;
    this.letGo();
    this.game.drawEverySolution();
    this.succeed();
  }

  dispose(): void {
    this.unregisterSolver();
    if (this.openNow) PanelManager.close('relink');
    this.fx.dispose();
  }

  // ------------------------------------------------------------------ opening and closing

  private show(quiet: boolean): void {
    if (this.openNow || this.isSolved) return;
    this.build();
    PanelManager.open(this.root!, () => this.closed(), undefined, 'relink');
    this.openNow = true;
    this.undoControls = ControlsPanel.show('relink');
    this.unregisterGame = registerMiniGame({ name: 'relink', win: () => this.solveNow(), fail: () => this.reset() });
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('resize', this.onResize);

    if (!this.opened) {
      this.opened = true;
      const engineering = THEME_STATS ? this.opts.engineering() : 1;
      this.ladder = new HintLadder(hintTimes(RELINK, engineering), {
        orion: () => {
          orionSays('orion.relink.hint');
          const id = this.game.nextHintWire();
          if (id) this.pointed = { id, until: this.now() + POINT_SECONDS };
        },
        ghost: (showing) => (this.ghost = showing ? this.game.nextHintWire() : null),
        button: () => {
          this.buttonOffered = true;
          if (this.showOne) this.showOne.hidden = false;
        },
      });
      if (!quiet) {
        orionSays('orion.relink.open');
        // Reduced motion: the clean board, at once.
        if (!motion.reduced) this.playTangle();
      }
    }
    this.lastFrame = this.now();
    this.ticker = this.fx.every(EVERY_FRAME, () => this.frame());
    this.refreshStatus();
    this.draw();
    this.canvas!.focus({ preventScroll: true });
  }

  /** The "before" state: the bus's wires torn and tangled for a moment, then zipping back into their terminals. */
  private playTangle(): void {
    this.stubs = tangle();
    this.introAt = this.now();
    const started = this.introAt;
    this.fx.after(RELINK.SCRAMBLE_SECONDS, () => {
      // Closed (or solved by the harness) before the stubs pulled back: there is nothing to hear.
      if (this.openNow && this.introAt === started) ShipSounds.zip();
    });
  }

  /** Whether the opening tangle still holds the board: no move is taken until it has cleared. */
  private inIntro(): boolean {
    return this.introAt >= 0 && this.now() - this.introAt < RELINK.SCRAMBLE_SECONDS + RETRACT_SECONDS;
  }

  private build(): void {
    const root = document.createElement('div');
    root.className = 'panel relink-panel';
    root.innerHTML = `<div class="eyebrow relink-title"></div>
      <div class="relink-frame"><canvas class="relink-board" tabindex="0"></canvas></div>
      <div class="relink-row"><div class="relink-status" role="status"></div><button type="button" class="btn secondary relink-show-one" hidden></button></div>
      <div class="panel-foot relink-foot"><span><span class="keycap"></span><span class="relink-foot-reset"></span></span><span><span class="keycap">Esc</span><span class="relink-foot-close"></span></span></div>`;
    this.root = root;
    this.titleEl = root.querySelector('.relink-title');
    this.statusEl = root.querySelector('.relink-status');
    this.showOne = root.querySelector('.relink-show-one');
    this.canvas = root.querySelector('canvas');
    this.titleEl!.textContent = t('relink.header');
    this.showOne!.textContent = t('relink.showOne');
    this.showOne!.hidden = !this.buttonOffered;
    this.showOne!.addEventListener('click', () => this.drawOne());
    (root.querySelector('.relink-foot .keycap') as HTMLElement).textContent = BINDINGS.relinkReset.keys[0];
    (root.querySelector('.relink-foot-reset') as HTMLElement).textContent = t('controls.word.reset');
    (root.querySelector('.relink-foot-close') as HTMLElement).textContent = t('controls.word.close');

    const canvas = this.canvas!;
    canvas.setAttribute('aria-label', `${t('relink.header')}. ${t('relink.how')}`);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    // Right click clears a wire; the browser's own menu would cover the board.
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    const css = getComputedStyle(document.documentElement);
    const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    this.palette = {
      void: token('--void', this.palette.void),
      steel: token('--steel', this.palette.steel),
      ink: token('--ink', this.palette.ink),
      accent: token('--accent', this.palette.accent),
      warn: token('--warn', this.palette.warn),
    };
    this.size();
  }

  /**
   * The board's size on screen: 480 px at 1080p, scaling with the window's height, never with a
   * cell under 56 px unless the window itself is too small to hold that.
   */
  private size(): void {
    const canvas = this.canvas;
    if (!canvas) return;
    const ideal = RELINK.BOARD_PX * (window.innerHeight / 1080);
    const room = Math.min(window.innerWidth - 120, window.innerHeight - 250);
    this.pixels = Math.round(Math.min(room, Math.max(ideal, RELINK.MIN_CELL * BOARD.size)));
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.style.width = `${this.pixels}px`;
    canvas.style.height = `${this.pixels}px`;
    canvas.width = Math.round(this.pixels * ratio);
    canvas.height = Math.round(this.pixels * ratio);
  }

  private closed(): void {
    this.openNow = false;
    this.letGo();
    this.ticker?.cancel();
    this.ticker = null;
    this.closeTimer?.cancel();
    this.closeTimer = null;
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('resize', this.onResize);
    this.undoControls?.();
    this.undoControls = null;
    this.unregisterGame?.();
    this.unregisterGame = null;
    // A tangle cut short does not play again: the next opening shows the clean board.
    this.introAt = -1;
    this.stubs = null;
    this.ghost = null;
    this.refused.clear();
    this.root = this.canvas = null;
    this.titleEl = this.statusEl = this.showOne = null;
    if (this.isSolved && !this.reported) {
      this.reported = true;
      this.report();
    }
  }

  /**
   * Hands the solved board on, once no panel is up: if another panel took this one's place (Settings,
   * with O, inside the last second), what follows waits for that one to close too. A frame later in
   * any case, so the panel manager has finished closing before a cinematic takes the camera.
   */
  private report(): void {
    if (!PanelManager.isOpen) {
      this.fx.after(0, () => this.opts.onSolved());
      return;
    }
    const wait = this.fx.every(0.1, () => {
      if (PanelManager.isOpen) return;
      wait.cancel();
      this.opts.onSolved();
    });
  }

  private now(): number {
    return motion.clocks.ui.time;
  }

  // ------------------------------------------------------------------ moves

  /** Whether the board takes input right now. */
  private live(): boolean {
    return this.openNow && !this.isSolved && !this.inIntro();
  }

  /** Lets go of whatever the pointer or the keyboard is holding. */
  private letGo(): void {
    if (this.drag) this.game.putDown(this.drag.id);
    if (this.carrying) this.game.putDown(this.carrying);
    this.drag = null;
    this.carrying = null;
  }

  /** What a move that changed the board sounds like, and what follows from it. */
  private moved(kind: 'extended' | 'retraced' | 'connected' | 'none'): void {
    if (kind === 'extended') ShipSounds.cell();
    // The chord rises with each wire joined: the first plays its lowest note.
    else if (kind === 'connected') ShipSounds.wire(this.game.connectedCount - 1);
    this.changed();
  }

  /** A refused cell flashes red and buzzes. A wire that is simply finished, or out of reach, stays quiet. */
  private refuse(result: MoveResult): void {
    if (result.ok || (result.reason !== 'occupied' && result.reason !== 'terminal')) return;
    this.refused.set(result.cell[0] * BOARD.size + result.cell[1], this.now() + RELINK.REFUSE_SECONDS);
    ShipSounds.refuse();
  }

  private changed(): void {
    this.refreshStatus();
    if (this.game.solved) this.succeed();
    else this.draw();
  }

  private refreshStatus(): void {
    if (!this.statusEl || this.isSolved) return;
    const unfilled = this.game.connectedCount === BOARD.wires.length && !this.game.filled;
    this.statusEl.textContent = t(unfilled ? 'relink.unfilled' : 'relink.how');
    this.statusEl.classList.toggle('unfilled', unfilled);
  }

  private reset(): void {
    this.letGo();
    this.game.reset();
    ShipSounds.zip();
    this.changed();
  }

  private clearWire(id: WireId | null): void {
    if (!id || !this.game.path(id).length) return;
    if (this.drag?.id === id) this.drag = null;
    if (this.carrying === id) this.carrying = null;
    this.game.clear(id);
    ShipSounds.cell();
    this.changed();
  }

  /** "Show me one wire": the next wire of the stored solution, drawn for the player. */
  private drawOne(): void {
    if (!this.live()) return;
    const id = this.game.nextHintWire();
    if (!id) return;
    this.letGo();
    this.game.drawSolution(id);
    this.ghost = null;
    this.moved('connected');
    this.canvas?.focus({ preventScroll: true });
  }

  private succeed(): void {
    if (this.isSolved) return;
    this.isSolved = true;
    this.solvedAt = this.now();
    this.drag = null;
    this.carrying = null;
    this.ghost = null;
    this.pointed = null;
    this.root?.classList.add('solved');
    if (this.titleEl) this.titleEl.textContent = t('relink.solved');
    if (this.statusEl) {
      this.statusEl.textContent = '';
      this.statusEl.classList.remove('unfilled');
    }
    if (this.showOne) this.showOne.hidden = true;
    ShipSounds.relinkSolved();
    orionSays('orion.relink.solved');
    this.draw();
    this.closeTimer = this.fx.after(RELINK.SOLVED_CLOSE, () => PanelManager.close('relink'));
  }

  // ------------------------------------------------------------------ the pointer

  private cellAt(e: PointerEvent): Cell | null {
    const rect = this.canvas!.getBoundingClientRect();
    const col = Math.floor(((e.clientX - rect.left) / rect.width) * BOARD.size);
    const row = Math.floor(((e.clientY - rect.top) / rect.height) * BOARD.size);
    return row >= 0 && col >= 0 && row < BOARD.size && col < BOARD.size ? [row, col] : null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.live()) return;
    e.preventDefault();
    const cell = this.cellAt(e);
    if (!cell) return;
    this.cursorShown = false;
    if (e.button === 2) {
      this.clearWire(this.game.wireAt(cell[0], cell[1]) ?? this.game.terminalAt(cell[0], cell[1]));
      return;
    }
    if (e.button !== 0) return;
    this.letGo();
    const id = this.game.pickUp(cell[0], cell[1]);
    if (id) {
      this.drag = { id, pointer: e.pointerId, cell };
      this.canvas!.setPointerCapture(e.pointerId);
      this.cursor = cell;
    }
    this.changed();
  };

  private onPointerMove = (e: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || drag.pointer !== e.pointerId || !this.live()) return;
    const cell = this.cellAt(e);
    // Once per cell the pointer enters, not once per event: a refusal buzzes once.
    if (!cell || same(cell, drag.cell)) return;
    drag.cell = cell;
    this.dragTo(drag.id, cell);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.drag || this.drag.pointer !== e.pointerId) return;
    this.game.putDown(this.drag.id);
    this.drag = null;
    this.changed();
  };

  /**
   * Runs a wire toward the cell under the pointer, a neighbour at a time. A fast drag skips cells
   * and a slanting one clips corners, so the wire takes the steps between: the longer way first,
   * the other if that is shut. Only the cell the pointer is actually in can be refused out loud;
   * a corner the wire could not cut is not the player's mistake.
   */
  private dragTo(id: WireId, target: Cell): void {
    for (let steps = BOARD.size * 2; steps > 0; steps--) {
      const head = this.game.head(id);
      if (!head || same(head, target)) return;
      const dr = target[0] - head[0];
      const dc = target[1] - head[1];
      const options: Cell[] = [];
      if (dr) options.push([head[0] + Math.sign(dr), head[1]]);
      if (dc) options.push([head[0], head[1] + Math.sign(dc)]);
      if (Math.abs(dc) > Math.abs(dr)) options.reverse();
      let took = false;
      let shut: MoveResult | null = null;
      for (const option of options) {
        const result = this.game.extend(id, option[0], option[1]);
        if (result.ok) {
          this.moved(result.kind);
          took = true;
          break;
        }
        if (same(option, target)) shut = result;
      }
      if (this.isSolved) return;
      if (!took) {
        if (shut) this.refuse(shut);
        this.draw();
        return;
      }
    }
  }

  // ------------------------------------------------------------------ the keyboard

  private onKey = (e: KeyboardEvent): void => {
    if (!this.live() || e.ctrlKey || e.metaKey || e.altKey) return;
    // Space and Enter on the panel's own button press the button.
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
    const arrow = BINDINGS.relinkCursor.codes.indexOf(e.code);
    if (arrow >= 0) {
      e.preventDefault();
      // In the order the binding lists them: left, right, up, down.
      const [dr, dc] = [[0, -1], [0, 1], [-1, 0], [1, 0]][arrow];
      this.stepCursor(dr, dc);
    } else if (BINDINGS.relinkPick.codes.includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) this.pickOrPut();
    } else if (BINDINGS.relinkClear.codes.includes(e.code)) {
      e.preventDefault();
      this.cursorShown = true;
      this.clearWire(this.carrying ?? this.game.wireAt(this.cursor[0], this.cursor[1]) ?? this.game.terminalAt(this.cursor[0], this.cursor[1]));
    } else if (BINDINGS.relinkReset.codes.includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) this.reset();
    }
  };

  /** Moves the cursor a cell; with a wire picked up, the wire's end goes with it or the move is refused. */
  private stepCursor(dr: number, dc: number): void {
    this.cursorShown = true;
    const next: Cell = [this.cursor[0] + dr, this.cursor[1] + dc];
    if (next[0] < 0 || next[1] < 0 || next[0] >= BOARD.size || next[1] >= BOARD.size) return;
    if (!this.carrying) {
      this.cursor = next;
      this.draw();
      return;
    }
    const result = this.game.extend(this.carrying, next[0], next[1]);
    if (!result.ok) {
      this.refuse(result);
      this.draw();
      return;
    }
    this.cursor = next;
    // A wire that reaches its terminal is put down: there is nowhere further to take it.
    if (result.kind === 'connected') this.carrying = null;
    this.moved(result.kind);
  }

  private pickOrPut(): void {
    this.cursorShown = true;
    if (this.drag) return;
    if (this.carrying) {
      this.game.putDown(this.carrying);
      this.carrying = null;
    } else {
      this.carrying = this.game.pickUp(this.cursor[0], this.cursor[1]);
      if (this.carrying) ShipSounds.cell();
    }
    this.changed();
  }

  private onResize = (): void => {
    this.size();
    this.draw();
  };

  // ------------------------------------------------------------------ drawing

  /** One display frame while the panel is open: the hint clock, then the picture. */
  private frame(): void {
    const now = this.now();
    const dt = now - this.lastFrame;
    this.lastFrame = now;
    // Only time spent at the open, unsolved board counts toward a hint.
    if (!this.isSolved) this.ladder?.tick(dt);
    if (this.pointed && now >= this.pointed.until) this.pointed = null;
    this.draw();
  }

  private draw(): void {
    const canvas = this.canvas;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const now = this.now();
    const cell = this.pixels / BOARD.size;
    const centre = (c: Cell): [number, number] => [(c[1] + 0.5) * cell, (c[0] + 0.5) * cell];
    const still = motion.reduced;
    const p = this.palette;
    ctx.setTransform(canvas.width / this.pixels, 0, 0, canvas.height / this.pixels, 0, 0);
    ctx.clearRect(0, 0, this.pixels, this.pixels);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // The plate: a cell is a shallow socket with a hairline edge.
    const allJoined = this.game.connectedCount === BOARD.wires.length;
    for (let r = 0; r < BOARD.size; r++) {
      for (let c = 0; c < BOARD.size; c++) {
        const x = c * cell;
        const y = r * cell;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
        ctx.strokeStyle = p.steel;
        ctx.globalAlpha = 0.38;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 2.5, y + 2.5, cell - 5, cell - 5);
        ctx.globalAlpha = 1;
        // Joined but not full: the cells still dark pulse softly, so the eye finds them.
        if (allJoined && !this.isSolved && this.game.wireAt(r, c) === null) {
          ctx.fillStyle = p.accent;
          ctx.globalAlpha = still ? 0.16 : 0.12 + 0.08 * Math.sin(now * 4.2);
          ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
          ctx.globalAlpha = 1;
        }
        const until = this.refused.get(r * BOARD.size + c);
        if (until !== undefined) {
          if (now >= until) this.refused.delete(r * BOARD.size + c);
          else {
            ctx.fillStyle = p.warn;
            ctx.globalAlpha = 0.55;
            ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
            ctx.globalAlpha = 1;
          }
        }
      }
    }

    // A hint's ghost: the stored path of one wire, faint and dotted, under whatever is drawn.
    if (this.ghost) {
      const wire = WIRES.get(this.ghost)!;
      ctx.strokeStyle = wire.color;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = cell * 0.1;
      ctx.setLineDash([cell * 0.02, cell * 0.2]);
      ctx.beginPath();
      wire.solution.forEach((c, i) => (i ? ctx.lineTo(...centre(c)) : ctx.moveTo(...centre(c))));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // Wires: colour, and the wire's symbol stamped on every cell it crosses.
    const sinceSolved = this.solvedAt >= 0 ? now - this.solvedAt : -1;
    for (const wire of BOARD.wires) {
      const path = this.game.path(wire.id);
      if (path.length < 2) continue;
      const joined = this.game.isConnected(wire.id);
      ctx.strokeStyle = wire.color;
      ctx.lineWidth = cell * 0.3;
      ctx.shadowColor = wire.color;
      ctx.shadowBlur = joined ? cell * 0.28 : 0;
      ctx.globalAlpha = joined ? 1 : 0.82;
      ctx.beginPath();
      path.forEach((c, i) => (i ? ctx.lineTo(...centre(c)) : ctx.moveTo(...centre(c))));
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
      ctx.fillStyle = p.void;
      for (const c of path.slice(1, joined ? -1 : undefined)) {
        const [x, y] = centre(c);
        traceSymbol(ctx, wire.symbol, x, y, cell * 0.085);
        ctx.fill();
      }
      // Solved: light runs along every wire at once, from both terminals to the middle.
      if (sinceSolved >= 0 && sinceSolved < SOLVED_RUN_SECONDS && !still) {
        const k = sinceSolved / SOLVED_RUN_SECONDS;
        const along = (k * (path.length - 1)) / 2;
        ctx.fillStyle = p.ink;
        for (const at of [along, path.length - 1 - along]) {
          const i = Math.min(path.length - 2, Math.floor(at));
          const [ax, ay] = centre(path[i]);
          const [bx, by] = centre(path[i + 1]);
          ctx.beginPath();
          ctx.arc(ax + (bx - ax) * (at - i), ay + (by - ay) * (at - i), cell * 0.17, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Terminals: a disc in the wire's colour with its symbol cut in; a ring once the pair is joined.
    for (const wire of BOARD.wires) {
      const joined = this.game.isConnected(wire.id);
      for (const end of wire.ends) {
        const [x, y] = centre(end);
        if (this.pointed?.id === wire.id) {
          ctx.strokeStyle = wire.color;
          ctx.lineWidth = 2;
          ctx.globalAlpha = still ? 0.8 : 0.45 + 0.4 * Math.sin(now * 6);
          ctx.beginPath();
          ctx.arc(x, y, cell * (still ? 0.42 : 0.4 + 0.04 * Math.sin(now * 6)), 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = wire.color;
        ctx.shadowColor = wire.color;
        ctx.shadowBlur = joined ? cell * 0.35 : 0;
        ctx.beginPath();
        ctx.arc(x, y, cell * 0.31, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = p.void;
        traceSymbol(ctx, wire.symbol, x, y, cell * 0.17);
        ctx.fill();
        if (joined) {
          ctx.strokeStyle = p.ink;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, cell * 0.36, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    this.drawTangle(ctx, cell, now);

    // The keyboard's cursor: corner ticks round a cell, in the colour of the wire it carries.
    if (this.cursorShown && !this.isSolved) {
      const x = this.cursor[1] * cell;
      const y = this.cursor[0] * cell;
      const tick = cell * 0.24;
      ctx.strokeStyle = this.carrying ? WIRES.get(this.carrying)!.color : p.ink;
      ctx.lineWidth = this.carrying ? 3 : 2;
      ctx.beginPath();
      for (const [cx, cy, sx, sy] of [[x + 4, y + 4, 1, 1], [x + cell - 4, y + 4, -1, 1], [x + 4, y + cell - 4, 1, -1], [x + cell - 4, y + cell - 4, -1, -1]]) {
        ctx.moveTo(cx + sx * tick, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + sy * tick);
      }
      ctx.stroke();
    }
  }

  /** The opening's tangled stubs: held, sparking, then drawn back into their terminals. */
  private drawTangle(ctx: CanvasRenderingContext2D, cell: number, now: number): void {
    if (!this.stubs || this.introAt < 0) return;
    const elapsed = now - this.introAt;
    if (elapsed >= RELINK.SCRAMBLE_SECONDS + RETRACT_SECONDS) {
      this.stubs = null;
      this.introAt = -1;
      return;
    }
    // 1 while tangled, falling to 0 as the stubs pull back.
    const out = elapsed < RELINK.SCRAMBLE_SECONDS ? 1 : 1 - (elapsed - RELINK.SCRAMBLE_SECONDS) / RETRACT_SECONDS;
    // Sparks are decided per twelfth of a second, so they flicker at one rate on any display.
    const slot = Math.floor(elapsed * 12);
    this.stubs.forEach((stub, n) => {
      const x0 = (stub.from[1] + 0.5) * cell;
      const y0 = (stub.from[0] + 0.5) * cell;
      ctx.strokeStyle = stub.wire.color;
      ctx.lineWidth = cell * 0.14;
      ctx.setLineDash([cell * 0.16, cell * 0.12]);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      for (const [dx, dy] of stub.points) ctx.lineTo(x0 + dx * cell * out, y0 + dy * cell * out);
      ctx.stroke();
      ctx.setLineDash([]);
      const spark = Math.sin((slot + 1) * 12.9898 + n * 78.233) * 43758.5453;
      if (out === 1 && spark - Math.floor(spark) < 0.4) {
        const [dx, dy] = stub.points[stub.points.length - 1];
        ctx.fillStyle = this.palette.ink;
        ctx.beginPath();
        ctx.arc(x0 + dx * cell, y0 + dy * cell, cell * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }
}
