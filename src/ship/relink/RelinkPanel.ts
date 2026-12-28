import './relink.css';
import { BOARD } from './board';
import type { Cell, SystemKind, WireDef, WireId } from './board';
import { HintLadder, RelinkGame, hintTimes } from './rules';
import type { MoveResult } from './rules';
import { cellCentre, FRAME, geometry, paintCursor, paintGhost, paintLabel, paintPanel, paintPort, paintRefused, paintWire } from './art';
import type { Geo, Labels } from './art';
import { Cabinet } from './cabinet';
import { paintScorch } from './cabinetArt';
import { ShipLive } from './shipLive';
import { RELINK, THEME_STATS } from '../../content/tuning';
import { BINDINGS } from '../../content/controls';
import { t } from '../../content/strings';
import { PanelManager } from '../../ui/PanelManager';
import { ControlsPanel } from '../../ui/ControlsPanel';
import { orionSays } from '../../ui/say';
import { ShipSounds } from '../../audio/shipSounds';
import { DUR, motion, MotionScope } from '../../motion';
import { registerMiniGame, registerSolver } from '../../debug/hooks';
import { gameState } from '../../core/GameState';

/**
 * Relink: the ship's power bus, on the wall panel in Electrical. Five circuits, each a pair of matching
 * ports on a 6 x 8 grid; run a wire from each port to its partner, never crossing another. This file is
 * the panel: it draws the board (rules.ts, art.ts) on a canvas and turns the mouse, a finger and the
 * keys into moves. The board's state lives here between openings, so Esc closes the panel and keeps
 * what was drawn. A circuit joined on the board answers in the ship (shipLive.ts).
 *
 * The board has the screen to itself while it is open (relink.css), but for the cabinet it hangs in
 * (cabinet.ts), which is dressing: one line over it says what to do, one under it has the two keys.
 * Help comes to someone who is stuck and to nobody else (rules.ts, HintLadder): a line from ORION,
 * the ghost of a wire, then a button that draws one.
 *
 * It opens through PanelManager, which pauses the game clock, so everything here that moves runs on the
 * ui clock. The picture is painted again only when something in it has changed.
 */

/** How long the ports of the wire ORION points at stay lit. */
const POINT_SECONDS = 5;
/** The ticker's period: shorter than any display's frame, so it fires on every one. */
const EVERY_FRAME = 1 / 240;

const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const WIRES = new Map<WireId, WireDef>(BOARD.wires.map((w) => [w.id, w]));

function labels(): Labels {
  return { consoles: t('relink.port.consoles'), radio: t('relink.port.radio'), lights: t('relink.port.lights'), air: t('relink.port.air'), doors: t('relink.port.doors') };
}

export class RelinkPanel {
  private readonly opts: { engineering: () => number; onSolved: () => void; onJoined?: (system: SystemKind) => void };
  private readonly game = new RelinkGame(BOARD);
  private readonly fx = new MotionScope('ui');
  private readonly ship = new ShipLive();
  private ladder: HintLadder | null = null;
  private readonly unregisterSolver: () => void;

  private isSolved = false;
  /** onSolved has been handed on (it is called once, however the panel came to close). */
  private reported = false;
  private opened = false;
  private openNow = false;

  /** What the board hangs in. It is kept from one opening to the next: it is a large picture to paint. */
  private readonly cabinet = new Cabinet();

  // What exists only while the panel is open.
  private root: HTMLDivElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private showOne: HTMLButtonElement | null = null;
  /** The cabinet is not where the board is yet: the window has another size, or this has just been made. */
  private unplaced = true;
  private geo: Geo = geometry(RELINK.MIN_CELL);
  private ratio = 1;
  private words: Labels | null = null;
  /** The panel never changes: painted once per size. */
  private panel: HTMLCanvasElement | null = null;
  private dirty = true;
  private ticker: { cancel(): void } | null = null;
  private closeTimer: { cancel(): void } | null = null;
  private lastFrame = 0;
  private undoControls: (() => void) | null = null;
  private unregisterGame: (() => void) | null = null;

  // Input.
  private drag: { id: WireId; pointer: number; cell: Cell } | null = null;
  /** Where the pointer is on the canvas, in the board's own pixels: a dragged wire's end leans to it. */
  private pointer: [number, number] | null = null;
  /** The circuit under the pointer: its two ports light together. */
  private hovered: WireId | null = null;
  /** The keyboard's cursor starts on the port the hints would start with: its way up is clear. */
  private cursor: Cell = WIRES.get(BOARD.hintOrder[0])!.ends[0];
  private cursorShown = false;
  /** The wire the keyboard has picked up. */
  private carrying: WireId | null = null;

  // What the board is showing beyond its wires, by the ui clock.
  private readonly joinedAt = new Map<WireId, number>();
  private readonly refused = new Map<number, number>();
  /** The cell last refused, until a move goes through: the performance record counts it once. */
  private lastRefused = -1;
  private ghost: WireId | null = null;
  private pointed: { id: WireId; until: number } | null = null;
  private buttonOffered = false;

  constructor(opts: { engineering: () => number; onSolved: () => void; onJoined?: (system: SystemKind) => void }) {
    this.opts = opts;
    this.unregisterSolver = registerSolver('relink', () => this.solveNow());
  }

  get solved(): boolean {
    return this.isSolved;
  }

  /** Opens the board where the player left it. */
  open(): void {
    this.show();
  }

  /** For the tests and the debug harness: the stored solution, and then the same ending a player gets. */
  solveNow(): void {
    if (this.isSolved) return;
    if (!this.openNow) this.show();
    this.letGo();
    this.game.drawEverySolution();
    this.succeed();
  }

  dispose(): void {
    this.unregisterSolver();
    if (this.openNow) PanelManager.close('relink');
    this.cabinet.release();
    this.ship.dispose();
    this.fx.dispose();
  }

  /**
   * The board as open() would show it, for PanelManager.warm behind the ship's loading cover: its
   * root, and a paint for each warm frame. open() builds the panel afresh.
   */
  warmPanel(): { root: HTMLElement; paint: () => void } | null {
    if (this.openNow || this.isSolved) return null;
    this.build();
    let warmed = 0;
    return {
      root: this.root!,
      paint: () => {
        if (this.openNow) return;
        this.paint();
        // Its door from both sides, a frame or two each.
        this.cabinet.stand(warmed++ > 1);
        this.cabinet.paint(this.now());
      },
    };
  }

  // ------------------------------------------------------------------ opening and closing

  private show(): void {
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
          gameState.noteHint('relink', 'orion');
          orionSays('orion.relink.hint');
          const id = this.game.nextHintWire();
          if (id) this.pointed = { id, until: this.now() + POINT_SECONDS };
        },
        ghost: (showing) => {
          if (showing) gameState.noteHint('relink', 'ghost');
          this.ghost = showing ? this.game.nextHintWire() : null;
          this.dirty = true;
        },
        button: () => {
          this.buttonOffered = true;
          if (this.showOne) this.showOne.hidden = false;
        },
      });
    }
    this.lastFrame = this.now();
    this.ticker = this.fx.every(EVERY_FRAME, () => this.frame());
    this.paint();
    this.cabinet.paint(this.lastFrame);
    this.cabinet.open(this.lastFrame);
    this.canvas!.focus({ preventScroll: true });
  }

  private build(): void {
    const root = document.createElement('div');
    root.className = 'panel relink-panel';
    root.innerHTML = `<h2 class="relink-line"><b></b><span></span></h2>
      <canvas class="relink-board" tabindex="0"></canvas>
      <div class="relink-foot"><button type="button" class="relink-show-one" hidden></button><span class="relink-keys"><b></b><span></span><i aria-hidden="true">·</i><b></b><span></span></span></div>`;
    this.root = root;
    const [title, how] = root.querySelectorAll('.relink-line > *');
    title.textContent = t('relink.header');
    how.textContent = t('relink.how');
    const [reset, resetWord, , close, closeWord] = root.querySelectorAll('.relink-keys > *');
    reset.textContent = BINDINGS.relinkReset.keys[0];
    resetWord.textContent = t('relink.reset');
    close.textContent = 'Esc';
    closeWord.textContent = t('controls.word.close');
    this.showOne = root.querySelector('.relink-show-one');
    this.showOne!.textContent = t('relink.showOne');
    this.showOne!.hidden = !this.buttonOffered;
    this.showOne!.addEventListener('click', () => this.drawOne());

    const canvas = (this.canvas = root.querySelector('canvas'))!;
    canvas.setAttribute('aria-label', `${t('relink.header')} ${t('relink.how')}`);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('pointerleave', () => this.hover(null));
    // Right click clears a wire; the browser's own menu would cover the board.
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.words = labels();
    root.prepend(this.cabinet.behind);
    root.append(this.cabinet.before);
    this.cabinet.joined(this.game.connectedCount, -1e3);
    this.size();
  }

  /** As large as the window has room for between the two lines, up to CELL_PX at 1080p; never under MIN_CELL unless the window itself is too small. */
  private size(): void {
    const canvas = this.canvas;
    if (!canvas) return;
    const roomW = (window.innerWidth - RELINK.SIDE_PX) / (BOARD.cols + 2 * FRAME);
    const roomH = (window.innerHeight - RELINK.CHROME_PX) / (BOARD.rows + 2 * FRAME);
    const most = Math.max(RELINK.MIN_CELL, RELINK.CELL_PX * (window.innerHeight / 1080));
    const cell = Math.max(24, Math.floor(Math.min(roomW, roomH, most)));
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    this.geo = geometry(cell);
    canvas.style.width = `${this.geo.w}px`;
    canvas.style.height = `${this.geo.h}px`;
    canvas.width = Math.round(this.geo.w * this.ratio);
    canvas.height = Math.round(this.geo.h * this.ratio);
    // For the tests and capture tools: where the grid is, in CSS pixels from the canvas's corner.
    canvas.dataset.grid = JSON.stringify({ x: this.geo.gx, y: this.geo.gy, cell, rows: BOARD.rows, cols: BOARD.cols });
    this.panel = document.createElement('canvas');
    this.panel.width = canvas.width;
    this.panel.height = canvas.height;
    const ctx = this.panel.getContext('2d');
    if (ctx) {
      ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
      paintPanel(ctx, this.geo);
      paintScorch(ctx, this.geo);
    }
    this.dirty = this.unplaced = true;
  }

  /** The cabinet round the board, wherever the page has put that: once the panel is on the page. */
  private place(): void {
    const { root, canvas, cabinet } = this;
    if (!root?.clientWidth || !canvas) return;
    this.unplaced = false;
    const line = root.querySelector<HTMLElement>('.relink-line')!;
    const board = { x: canvas.offsetLeft, y: canvas.offsetTop, w: this.geo.w, h: this.geo.h };
    cabinet.layout(root.clientWidth, root.clientHeight, board, line.offsetTop + line.offsetHeight, this.geo.c, this.ratio);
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
    this.ghost = null;
    this.hovered = null;
    this.pointer = null;
    this.refused.clear();
    this.root = this.canvas = this.panel = this.showOne = null;
    // It will not be opened again: once its picture has faded, the cabinet's canvases go.
    if (this.isSolved) this.fx.after(DUR.large, () => this.cabinet.release());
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
    return this.openNow && !this.isSolved;
  }

  /** Lets go of whatever the pointer or the keyboard is holding. */
  private letGo(): void {
    if (this.drag) this.game.putDown(this.drag.id);
    if (this.carrying) this.game.putDown(this.carrying);
    this.drag = null;
    this.carrying = null;
    this.dirty = true;
  }

  /** What a move that changed the board sounds like, and what follows from it. */
  private moved(kind: 'extended' | 'retraced' | 'connected' | 'none', id: WireId): void {
    this.lastRefused = -1;
    if (kind === 'extended') ShipSounds.cell();
    else if (kind === 'connected') {
      // The chord rises with each wire joined: the first plays its lowest note.
      ShipSounds.wire(this.game.connectedCount - 1);
      this.joinedAt.set(id, this.now());
      this.opts.onJoined?.(WIRES.get(id)!.system);
    }
    this.changed();
  }

  /** A refused cell flashes red and buzzes. A wire that is simply finished, or a cell out of reach, stays quiet. */
  private refuse(result: MoveResult): void {
    if (result.ok) return;
    if (result.reason !== 'occupied' && result.reason !== 'terminal' && result.reason !== 'blocked') return;
    const key = result.cell[0] * BOARD.cols + result.cell[1];
    this.refused.set(key, this.now() + RELINK.REFUSE_SECONDS);
    this.dirty = true;
    ShipSounds.refuse();
    // One mistake for each cell the wire is pushed at, however long the pointer leans on it.
    if (key !== this.lastRefused) {
      this.lastRefused = key;
      gameState.noteMistake('relink');
    }
  }

  private changed(): void {
    for (const wire of BOARD.wires) this.ship.set(wire.system, this.game.isConnected(wire.id));
    this.cabinet.joined(this.game.connectedCount, this.now());
    this.dirty = true;
    if (this.game.solved) this.succeed();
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
    gameState.noteHint('relink', 'button');
    this.letGo();
    this.game.drawSolution(id);
    this.ghost = null;
    this.moved('connected', id);
    this.canvas?.focus({ preventScroll: true });
  }

  private succeed(): void {
    if (this.isSolved) return;
    this.isSolved = true;
    gameState.notePuzzleSolved('relink');
    const now = this.now();
    for (const wire of BOARD.wires) this.joinedAt.set(wire.id, now);
    this.drag = null;
    this.carrying = null;
    this.ghost = null;
    this.pointed = null;
    this.hovered = null;
    this.root?.classList.add('solved');
    this.cabinet.joined(this.game.connectedCount, now);
    this.cabinet.solved(now);
    if (this.showOne) this.showOne.hidden = true;
    this.ship.finish();
    ShipSounds.relinkSolved();
    this.dirty = true;
    this.closeTimer = this.fx.after(RELINK.SOLVED_CLOSE, () => PanelManager.close('relink'));
  }

  // ------------------------------------------------------------------ the pointer

  /** A pointer's place in the board's own pixels. */
  private placeOf(e: PointerEvent): [number, number] {
    const rect = this.canvas!.getBoundingClientRect();
    const scale = rect.width / this.geo.w;
    return [(e.clientX - rect.left) / scale, (e.clientY - rect.top) / scale];
  }

  private cellAt(e: PointerEvent): Cell | null {
    const [x, y] = this.placeOf(e);
    const col = Math.floor((x - this.geo.gx) / this.geo.c);
    const row = Math.floor((y - this.geo.gy) / this.geo.c);
    return row >= 0 && col >= 0 && row < BOARD.rows && col < BOARD.cols ? [row, col] : null;
  }

  private hover(id: WireId | null): void {
    if (this.hovered === id) return;
    this.hovered = id;
    this.dirty = true;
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
      this.pointer = this.placeOf(e);
      this.canvas!.setPointerCapture(e.pointerId);
      this.cursor = cell;
    }
    this.changed();
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.live()) return;
    const { drag } = this;
    const cell = this.cellAt(e);
    if (!drag) {
      this.hover(cell && this.game.terminalAt(cell[0], cell[1]));
      return;
    }
    if (drag.pointer !== e.pointerId) return;
    this.pointer = this.placeOf(e);
    this.dirty = true;
    // Once per cell the pointer enters, not once per event: a refusal buzzes once.
    if (!cell || same(cell, drag.cell)) return;
    drag.cell = cell;
    this.dragTo(drag.id, cell);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.drag || this.drag.pointer !== e.pointerId) return;
    this.game.putDown(this.drag.id);
    this.drag = null;
    this.pointer = null;
    this.changed();
  };

  /**
   * Runs a wire toward the cell under the pointer, a neighbour at a time. A fast drag skips cells
   * and a slanting one clips corners, so the wire takes the steps between: the longer way first,
   * the other if that is shut. Only the cell the pointer is actually in can be refused out loud; a
   * corner the wire could not cut is not the player's mistake.
   */
  private dragTo(id: WireId, target: Cell): void {
    for (let steps = (BOARD.rows + BOARD.cols) * 2; steps > 0; steps--) {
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
          this.moved(result.kind, id);
          took = true;
          break;
        }
        if (same(option, target)) shut ??= result;
      }
      if (this.isSolved) return;
      if (!took) {
        if (shut) this.refuse(shut);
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
    this.dirty = true;
    const next: Cell = [this.cursor[0] + dr, this.cursor[1] + dc];
    if (next[0] < 0 || next[1] < 0 || next[0] >= BOARD.rows || next[1] >= BOARD.cols) return;
    if (!this.carrying) {
      this.cursor = next;
      return;
    }
    const id = this.carrying;
    const result = this.game.extend(id, next[0], next[1]);
    if (!result.ok) {
      this.refuse(result);
      return;
    }
    this.cursor = next;
    // A wire that reaches its partner is put down: there is nowhere further to take it.
    if (result.kind === 'connected') this.carrying = null;
    this.moved(result.kind, id);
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
    this.paint();
  };

  // ------------------------------------------------------------------ drawing

  /** One display frame while the panel is open: the hint clock, then the picture if it has changed. */
  private frame(): void {
    const now = this.now();
    const dt = now - this.lastFrame;
    this.lastFrame = now;
    // Only time spent at the open, unsolved board counts toward a hint.
    if (!this.isSolved) this.ladder?.tick(dt);
    if (this.pointed && now >= this.pointed.until) this.pointed = null;
    for (const [key, until] of this.refused) if (now >= until && this.refused.delete(key)) this.dirty = true;
    const moving = this.pointed !== null || [...this.joinedAt.values()].some((at) => now - at < RELINK.JOIN_PULSE + 0.05);
    if (this.dirty || moving) this.paint();
    this.cabinet.frame(now, dt);
  }

  /** A joined circuit's one pulse, 0 to 1 and back. */
  private pulse(id: WireId, now: number): number {
    const k = (now - (this.joinedAt.get(id) ?? -1e3)) / RELINK.JOIN_PULSE;
    return k < 0 || k > 1 ? 0 : Math.sin(Math.PI * k) * (motion.reduced ? 0.4 : 1);
  }

  /**
   * Where a dragged wire's end shows: out of the cell it is in toward the pointer, as far as the next cell's
   * edge, when the wire could go that way.
   */
  private lean(id: WireId): [number, number] | null {
    const head = this.game.head(id);
    if (!this.drag || !this.pointer || !head || this.game.isConnected(id)) return null;
    const [x, y] = cellCentre(this.geo, head);
    const dx = this.pointer[0] - x;
    const dy = this.pointer[1] - y;
    const across = Math.abs(dx) > Math.abs(dy);
    const next: Cell = across ? [head[0], head[1] + Math.sign(dx)] : [head[0] + Math.sign(dy), head[1]];
    const inside = next[0] >= 0 && next[1] >= 0 && next[0] < BOARD.rows && next[1] < BOARD.cols;
    const port = inside ? this.game.terminalAt(next[0], next[1]) : null;
    if (!inside || this.game.isBlocked(next[0], next[1]) || this.game.wireAt(next[0], next[1]) || (port && port !== id)) return null;
    const most = this.geo.c * 0.45;
    return across ? [x + Math.max(-most, Math.min(most, dx)), y] : [x, y + Math.max(-most, Math.min(most, dy))];
  }

  private paint(): void {
    const ctx = this.canvas?.getContext('2d');
    if (!this.canvas || !this.panel || !ctx || !this.words) return;
    if (this.unplaced) this.place();
    this.dirty = false;
    const now = this.now();
    const g = this.geo;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.panel, 0, 0);
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const key of this.refused.keys()) paintRefused(ctx, g, Math.floor(key / BOARD.cols), key % BOARD.cols);
    if (this.ghost) paintGhost(ctx, g, WIRES.get(this.ghost)!);
    const held = this.drag?.id ?? this.carrying;
    for (const wire of BOARD.wires) {
      const points = this.game.path(wire.id).map((cell) => cellCentre(g, cell));
      const tip = wire.id === held && points.length ? this.lean(wire.id) : null;
      if (tip) points.push(tip);
      paintWire(ctx, g, wire, points, { joined: this.game.isConnected(wire.id), pulse: this.pulse(wire.id, now) });
    }
    const called = this.pointed ? (motion.reduced ? 0.8 : 0.55 + 0.45 * Math.sin(now * 5)) : 0;
    for (const wire of BOARD.wires) {
      const look = { joined: this.game.isConnected(wire.id), lit: this.hovered === wire.id || held === wire.id, called: this.pointed?.id === wire.id ? called : 0 };
      for (const end of wire.ends) paintPort(ctx, g, wire, end, look);
    }
    for (const wire of BOARD.wires) for (const end of wire.ends) paintLabel(ctx, g, end, this.words[wire.system].toUpperCase());
    if (this.cursorShown && !this.isSolved) paintCursor(ctx, g, this.cursor, this.carrying ? WIRES.get(this.carrying)!.color : null);
  }
}
