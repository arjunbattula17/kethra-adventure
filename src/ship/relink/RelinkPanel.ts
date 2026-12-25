import './relink.css';
import { BOARD } from './board';
import type { Cell, SystemKind, WireDef, WireId } from './board';
import { HintLadder, RelinkGame, hintTimes } from './rules';
import type { MoveResult } from './rules';
import { ACROSS, DOWN, cellCentre, geometry, glowReach, paintBreaker, paintJunctionLamps, paintPulse, paintShipLive, paintShipMoving, paintStatic, paintSystemsLive, paintWire, pulseBox, rgba, setTargetPulse, shipMovingBoxes, traceSymbol } from './art';
import type { Box, Geo, Labels, Live } from './art';
import { ShipLive } from './shipLive';
import { ZONES, ZONE_IDS } from '../interior/shipLayout';
import { HUD, RELINK, THEME_STATS } from '../../content/tuning';
import { BINDINGS } from '../../content/controls';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { PanelManager } from '../../ui/PanelManager';
import { ControlsPanel } from '../../ui/ControlsPanel';
import { orionSays } from '../../ui/orion';
import { coachSeen, coachShowing, replayButton, showCoach } from '../../ui/CoachMark';
import type { CoachTour } from '../../ui/CoachMark';
import { ShipSounds } from '../../audio/shipSounds';
import { motion, MotionScope } from '../../motion';
import { registerMiniGame, registerSolver } from '../../debug/hooks';
import { mulberry32 } from '../../core/rng';
import { gameState } from '../../core/GameState';

/**
 * Relink: the ship's power bus, on the wall panel in Electrical. Five breakers round the engineering
 * bus on a 6 x 8 grid laid over the ship's floor plan; run each one's cable from its port to the
 * identical port at the system it powers, never crossing another wire. This file is the panel: it
 * draws the board (rules.ts, art.ts) on a canvas and turns the mouse, a finger and the keys into
 * moves. The board's state lives here between openings, so Esc closes the panel and keeps what was
 * drawn. A circuit joined on the board shows on its plan and answers in the ship (shipLive.ts).
 *
 * It opens through PanelManager, which pauses the game clock, so everything here that moves runs
 * on the ui clock. The first time it opens, one coach mark points at a breaker's port (ui/CoachMark.ts);
 * the hint ladder waits while it is up, and the ? in the corner shows it again.
 */

/** The save flag that marks Relink's coach mark as seen. */
const COACH_FLAG = 'coach_relink';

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
/** The wiring-standard plate lists the wires by voltage, highest first, as ARK Ltd prints it. */
const PLATE_ORDER: readonly WireId[] = ['R', 'B', 'Y', 'G', 'V'];

/** A part of the board kept painted on a canvas of its own, and what it shows. */
interface Layer {
  canvas: HTMLCanvasElement | null;
  key: string;
}

/** A tangled stub for the opening: a short broken wire from a terminal, in cell units from it. */
interface Stub {
  wire: WireDef;
  from: Cell;
  points: [number, number][];
}

/** Sparks are decided per twelfth of a second, so they flicker at one rate on any display. */
const sparkSlot = (elapsed: number): number => Math.floor(elapsed * 12);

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

/** The hardware's stencils and the rooms' names on the plan, from the string table. */
function labels(): Labels {
  const system = {} as Record<SystemKind, string>;
  const tag = {} as Record<SystemKind, string>;
  const rating = {} as Record<WireId, string>;
  for (const wire of BOARD.wires) {
    system[wire.system] = t(`relink.system.${wire.system}` as StringKey);
    tag[wire.system] = t(`relink.tag.${wire.system}` as StringKey);
    rating[wire.id] = t(`relink.rating.${wire.id}` as StringKey);
  }
  const rooms: Record<string, string> = {};
  for (const id of ZONE_IDS) if (ZONES[id].kind === 'room') rooms[id] = t(ZONES[id].name as StringKey);
  return { system, tag, rating, junction: [t('relink.junction.1'), t('relink.junction.2')], rooms };
}

/** A wire's symbol as a small inline SVG, for the wiring-standard plate. */
function symbolSvg(wire: WireDef): string {
  const shapes: Record<string, string> = {
    circle: '<circle cx="8" cy="8" r="4.2"/>',
    square: '<rect x="4.2" y="4.2" width="7.6" height="7.6"/>',
    triangle: '<path d="M8 3 L13 12 L3 12 Z"/>',
    diamond: '<path d="M8 2.6 L12.4 8 L8 13.4 L3.6 8 Z"/>',
    star: '<path d="M8 2.5 L9.5 6.4 L13.6 6.6 L10.4 9.2 L11.5 13.2 L8 10.9 L4.5 13.2 L5.6 9.2 L2.4 6.6 L6.5 6.4 Z"/>',
  };
  return `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">${shapes[wire.symbol]}</svg>`;
}

export class RelinkPanel {
  private readonly opts: { engineering: () => number; onSolved: () => void };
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

  // What exists only while the panel is open.
  private root: HTMLDivElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private titleEl: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private showOne: HTMLButtonElement | null = null;
  private geo: Geo = geometry(RELINK.MIN_CELL);
  private ratio = 1;
  /** Everything that never moves, painted once per size. */
  private staticLayer: HTMLCanvasElement | null = null;
  private words: Labels | null = null;
  /**
   * The rest of the board in three layers, painted again only when what they show changes (paintLayers):
   * the plan with what the circuits power, the cables, and the hardware over them. What moves by itself
   * is drawn between them.
   */
  private readonly layers: Layer[] = [{ canvas: null, key: '' }, { canvas: null, key: '' }, { canvas: null, key: '' }];
  /** What the moving parts depended on when the canvas was last drawn, and where they were then. */
  private shown = '';
  private shownBoxes: Box[] = [];
  private ticker: { cancel(): void } | null = null;
  private closeTimer: { cancel(): void } | null = null;
  private lastFrame = 0;
  private undoControls: (() => void) | null = null;
  private unregisterGame: (() => void) | null = null;

  // Input.
  private drag: { id: WireId; pointer: number; cell: Cell } | null = null;
  /** The keyboard's cursor starts on the breaker the hints would start with: its way up is clear. */
  private cursor: Cell = WIRES.get(BOARD.hintOrder[0])!.ends[0];
  private cursorShown = false;
  /** The wire the keyboard has picked up. */
  private carrying: WireId | null = null;

  // What the board is showing beyond its wires.
  private stubs: Stub[] | null = null;
  /** ui-clock times: when the opening tangle started (or -1), and when the board was solved. */
  private introAt = -1;
  private solvedAt = -1;
  private readonly refused = new Map<number, number>();
  /** The cell last refused, until a move goes through: the performance record counts it once. */
  private lastRefused = -1;
  private ghost: WireId | null = null;
  private pointed: { id: WireId; until: number } | null = null;
  private buttonOffered = false;
  private coach: CoachTour | null = null;
  private coachTimer: { cancel(): void } | null = null;

  constructor(opts: { engineering: () => number; onSolved: () => void }) {
    this.opts = opts;
    this.unregisterSolver = registerSolver('relink', () => this.solveNow());
    setTargetPulse(RELINK.TARGET_PULSE_HZ);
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
    this.endCoach();
    this.introAt = -1;
    this.letGo();
    this.game.drawEverySolution();
    this.succeed();
  }

  dispose(): void {
    this.unregisterSolver();
    if (this.openNow) PanelManager.close('relink');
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
    return {
      root: this.root!,
      paint: () => {
        if (!this.openNow) this.draw();
      },
    };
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
          gameState.noteHint('relink', 'orion');
          orionSays('orion.relink.hint');
          const id = this.game.nextHintWire();
          if (id) this.pointed = { id, until: this.now() + POINT_SECONDS };
        },
        ghost: (showing) => {
          if (showing) gameState.noteHint('relink', 'ghost');
          this.ghost = showing ? this.game.nextHintWire() : null;
        },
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
    // The coach mark, once per playthrough, after the tangle has cleared.
    if (!quiet && !coachSeen(COACH_FLAG)) {
      const wait = this.inIntro() ? RELINK.SCRAMBLE_SECONDS + RETRACT_SECONDS : HUD.COACH_DELAY;
      this.coachTimer = this.fx.after(wait, () => this.showTips());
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
    root.innerHTML = `<div class="relink-head"><h2 class="relink-title"></h2></div>
      <div class="relink-body">
        <div class="relink-frame"><canvas class="relink-board" tabindex="0"></canvas></div>
        <aside class="relink-plate"><div class="relink-plate-maker"></div><div class="relink-plate-title"></div><ul></ul></aside>
      </div>
      <div class="relink-row">
        <div class="relink-status" role="status"></div>
        <button type="button" class="btn secondary relink-show-one" hidden></button>
        <div class="relink-keys"><span><span class="keycap"></span><span class="relink-foot-reset"></span></span><span class="relink-keys-rule" aria-hidden="true"></span><span><span class="keycap">Esc</span><span class="relink-foot-close"></span></span></div>
      </div>`;
    this.root = root;
    this.titleEl = root.querySelector('.relink-title');
    this.statusEl = root.querySelector('.relink-status');
    this.showOne = root.querySelector('.relink-show-one');
    this.canvas = root.querySelector('canvas');
    this.titleEl!.textContent = t('relink.header');
    (root.querySelector('.relink-head') as HTMLElement).appendChild(replayButton(() => this.showTips()));
    this.showOne!.textContent = t('relink.showOne');
    this.showOne!.hidden = !this.buttonOffered;
    this.showOne!.addEventListener('click', () => this.drawOne());
    (root.querySelector('.relink-keys .keycap') as HTMLElement).textContent = BINDINGS.relinkReset.keys[0];
    (root.querySelector('.relink-foot-reset') as HTMLElement).textContent = t('controls.word.reset');
    (root.querySelector('.relink-foot-close') as HTMLElement).textContent = t('controls.word.close');

    // The wiring standard, as the hull's builder printed it.
    this.words = labels();
    const plate = root.querySelector('.relink-plate') as HTMLElement;
    plate.setAttribute('aria-label', `${t('relink.plate.maker')} ${t('relink.plate.title')}`);
    (plate.querySelector('.relink-plate-maker') as HTMLElement).textContent = t('relink.plate.maker');
    (plate.querySelector('.relink-plate-title') as HTMLElement).textContent = t('relink.plate.title');
    const list = plate.querySelector('ul')!;
    for (const id of PLATE_ORDER) {
      const wire = WIRES.get(id)!;
      const item = document.createElement('li');
      item.innerHTML = `<span class="relink-swatch" style="--wire: ${wire.color}">${symbolSvg(wire)}</span><span class="relink-rating"></span><span class="relink-system"></span>`;
      (item.querySelector('.relink-rating') as HTMLElement).textContent = this.words.rating[id];
      (item.querySelector('.relink-system') as HTMLElement).textContent = this.words.system[wire.system];
      list.appendChild(item);
    }

    const canvas = this.canvas!;
    canvas.setAttribute('aria-label', `${t('relink.header')}. ${t('relink.how')}`);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    // Right click clears a wire; the browser's own menu would cover the board.
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.size();
  }

  /**
   * The board's size on screen: a cell of CELL_PX at 1080p, scaling with the window's height, never
   * under MIN_CELL unless the window itself is too small to hold that. The wiring-standard plate
   * stands beside the board, or under it in a narrow window.
   */
  private size(): void {
    const canvas = this.canvas;
    if (!canvas) return;
    const stacked = window.innerWidth < RELINK.STACK_BELOW;
    const ideal = RELINK.CELL_PX * (window.innerHeight / 1080);
    const roomW = (window.innerWidth - (stacked ? RELINK.SIDE_PX : RELINK.SIDE_PX + RELINK.PLATE_PX)) / ACROSS;
    const roomH = (window.innerHeight - RELINK.CHROME_PX - (stacked ? RELINK.PLATE_STACKED_PX : 0)) / DOWN;
    const cell = Math.max(24, Math.floor(Math.min(roomW, roomH, Math.max(ideal, RELINK.MIN_CELL))));
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    this.geo = geometry(cell, this.ratio);
    const w = Math.round(this.geo.w);
    const h = Math.round(this.geo.h);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.width = Math.round(w * this.ratio);
    canvas.height = Math.round(h * this.ratio);
    // For the tests and capture tools: where the grid is, in CSS pixels from the canvas's corner.
    canvas.dataset.grid = JSON.stringify({ x: this.geo.gx, y: this.geo.gy, cell, rows: BOARD.rows, cols: BOARD.cols });
    this.paintStaticLayer();
  }

  private paintStaticLayer(): void {
    if (!this.canvas || !this.words) return;
    const layer = this.staticLayer ?? document.createElement('canvas');
    layer.width = this.canvas.width;
    layer.height = this.canvas.height;
    const ctx = layer.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    paintStatic(ctx, this.geo, this.words);
    this.staticLayer = layer;
    for (const other of this.layers) other.key = '';
  }

  /**
   * The coach mark: one, pointing at a breaker's port on the junction. The hint ladder and the board
   * wait while it is up.
   */
  private showTips(): void {
    this.coachTimer?.cancel();
    this.coachTimer = null;
    if (!this.openNow || this.isSolved) return;
    this.letGo();
    const wire = BOARD.wires[0];
    this.coach = showCoach(
      [
        {
          target: () => {
            const canvas = this.canvas;
            if (!canvas) return null;
            const box = canvas.getBoundingClientRect();
            const scale = box.width / this.geo.w;
            const [x, y] = cellCentre(this.geo, wire.ends[0]);
            const r = this.geo.c * 0.22 * scale;
            return new DOMRect(box.left + x * scale - r, box.top + y * scale - r, r * 2, r * 2);
          },
          title: 'coach.relink.title',
          body: 'coach.relink.body',
        },
      ],
      {
        flag: COACH_FLAG,
        onEnd: () => {
          this.coach = null;
          this.lastFrame = this.now();
          this.canvas?.focus({ preventScroll: true });
        },
      },
    );
  }

  private endCoach(): void {
    this.coachTimer?.cancel();
    this.coachTimer = null;
    this.coach?.end(true, true);
    this.coach = null;
  }

  private closed(): void {
    this.endCoach();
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
    this.staticLayer = null;
    for (const layer of this.layers) layer.canvas = null;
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

  /** Whether the board takes input right now: not while the tangle plays or a coach mark is up. */
  private live(): boolean {
    return this.openNow && !this.isSolved && !this.inIntro() && !coachShowing();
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
    this.lastRefused = -1;
    if (kind === 'extended') ShipSounds.cell();
    // The chord rises with each wire joined: the first plays its lowest note.
    else if (kind === 'connected') ShipSounds.wire(this.game.connectedCount - 1);
    this.changed();
  }

  /** A refused cell flashes red and buzzes. A wire that is simply finished, or a cell out of reach, stays quiet. */
  private refuse(result: MoveResult): void {
    if (result.ok) return;
    if (result.reason !== 'occupied' && result.reason !== 'terminal' && result.reason !== 'blocked') return;
    const key = result.cell[0] * BOARD.cols + result.cell[1];
    this.refused.set(key, this.now() + RELINK.REFUSE_SECONDS);
    ShipSounds.refuse();
    // One mistake for each cell the wire is pushed at, however long the pointer leans on it.
    if (key !== this.lastRefused) {
      this.lastRefused = key;
      gameState.noteMistake('relink');
    }
  }

  private changed(): void {
    for (const wire of BOARD.wires) this.ship.set(wire.system, this.game.isConnected(wire.id));
    this.refreshStatus();
    if (this.game.solved) this.succeed();
    else this.draw();
  }

  private refreshStatus(): void {
    if (!this.statusEl || this.isSolved) return;
    this.statusEl.textContent = t('relink.how');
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
    this.moved('connected');
    this.canvas?.focus({ preventScroll: true });
  }

  private succeed(): void {
    if (this.isSolved) return;
    this.isSolved = true;
    gameState.notePuzzleSolved('relink');
    this.solvedAt = this.now();
    this.drag = null;
    this.carrying = null;
    this.ghost = null;
    this.pointed = null;
    this.root?.classList.add('solved');
    if (this.titleEl) this.titleEl.textContent = t('relink.solved');
    if (this.statusEl) {
      this.statusEl.textContent = '';
      this.statusEl.classList.remove('warn');
    }
    if (this.showOne) this.showOne.hidden = true;
    this.ship.finish();
    ShipSounds.relinkSolved();
    orionSays('orion.relink.solved');
    this.draw();
    this.closeTimer = this.fx.after(RELINK.SOLVED_CLOSE, () => PanelManager.close('relink'));
  }

  // ------------------------------------------------------------------ the pointer

  private cellAt(e: PointerEvent): Cell | null {
    const rect = this.canvas!.getBoundingClientRect();
    const scale = rect.width / this.geo.w;
    const col = Math.floor(((e.clientX - rect.left) / scale - this.geo.gx) / this.geo.c);
    const row = Math.floor(((e.clientY - rect.top) / scale - this.geo.gy) / this.geo.c);
    return row >= 0 && col >= 0 && row < BOARD.rows && col < BOARD.cols ? [row, col] : null;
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
          this.moved(result.kind);
          took = true;
          break;
        }
        if (same(option, target)) shut ??= result;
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
    if (next[0] < 0 || next[1] < 0 || next[0] >= BOARD.rows || next[1] >= BOARD.cols) return;
    if (!this.carrying) {
      this.cursor = next;
      this.draw();
      return;
    }
    const id = this.carrying;
    const result = this.game.extend(id, next[0], next[1]);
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
    // Only time spent at the open, unsolved board counts toward a hint, and none while a coach mark is up.
    if (!this.isSolved && !coachShowing()) this.ladder?.tick(dt);
    if (this.pointed && now >= this.pointed.until) this.pointed = null;
    this.draw(false);
  }

  /** The port the held wire is heading for, while it has not got there: the one that looks the same as its start. */
  private target(): Cell | null {
    const held = this.drag?.id ?? this.carrying;
    const path = held ? this.game.path(held) : null;
    return held && path?.length && !this.game.isConnected(held) ? this.game.otherEnd(held, path[0]) : null;
  }

  /**
   * Draws the board: its layers, and between them what moves by itself. On a frame where none of the
   * layers changed only the boxes the moving parts are in, or were in a frame ago, are drawn again.
   */
  private draw(whole = true): void {
    const canvas = this.canvas;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !this.words) return;
    const now = this.now();
    const g = this.geo;
    const live: Live = { now, still: motion.reduced, on: (id) => this.isSolved || this.game.isConnected(id) };
    const target = this.target();
    const pointed = this.pointed?.id ?? null;
    const lights = this.runLights(live);
    const stubs = this.stubsNow(now);

    const shown = `${live.still}|${target}|${pointed}|${stubs}`;
    const changed = this.paintLayers(live);
    const all = whole || changed || shown !== this.shown;
    this.shown = shown;
    const boxes = shipMovingBoxes(g, live);
    if (target && !live.still) boxes.push(pulseBox(g, target));
    if (pointed && !live.still) for (const end of WIRES.get(pointed)!.ends) boxes.push(pulseBox(g, end));
    for (const { box } of lights) boxes.push(box);
    const parts = this.apart(all ? [[0, 0, canvas.width / this.ratio, canvas.height / this.ratio]] : [...boxes, ...this.shownBoxes]);
    this.shownBoxes = boxes;
    if (!parts.length) return;

    const [plan, cables, hardware] = this.layers;
    const board = () => ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    const lay = (layer: Layer) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      for (const [x, y, w, h] of parts) ctx.drawImage(layer.canvas!, x, y, w, h, x, y, w, h);
      board();
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const [x, y, w, h] of parts) ctx.clearRect(x, y, w, h);
    lay(plan);
    paintShipMoving(ctx, g, live);
    lay(cables);
    for (const { wire, x, y } of lights) {
      ctx.fillStyle = '#f4f1e8';
      ctx.shadowColor = wire.color;
      ctx.shadowBlur = g.c * 0.3;
      ctx.beginPath();
      ctx.arc(x, y, g.c * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    for (const wire of BOARD.wires) {
      for (const end of wire.ends) {
        if (target && same(target, end)) paintPulse(ctx, g, wire, end, 'target', live);
        if (pointed === wire.id) paintPulse(ctx, g, wire, end, 'pointed', live);
      }
    }
    lay(hardware);
    this.drawTangle(ctx, now);
  }

  /** Boxes on whole canvas pixels, any that overlap joined into one, so nothing is laid down twice. */
  private apart(boxes: readonly Box[]): [number, number, number, number][] {
    const { canvas, ratio } = this;
    const parts: [number, number, number, number][] = [];
    for (const [x0, y0, x1, y1] of boxes) {
      let left = Math.max(0, Math.floor(x0 * ratio));
      let top = Math.max(0, Math.floor(y0 * ratio));
      let right = Math.min(canvas!.width, Math.ceil(x1 * ratio));
      let bottom = Math.min(canvas!.height, Math.ceil(y1 * ratio));
      if (right <= left || bottom <= top) continue;
      for (let i = 0; i < parts.length; ) {
        const [x, y, w, h] = parts[i];
        if (x >= right || y >= bottom || x + w <= left || y + h <= top) {
          i++;
          continue;
        }
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x + w);
        bottom = Math.max(bottom, y + h);
        parts.splice(i, 1);
        // Grown, it may reach one already passed.
        i = 0;
      }
      parts.push([left, top, right - left, bottom - top]);
    }
    return parts;
  }

  /** Paints again whichever of the three layers shows something out of date. Returns whether any did. */
  private paintLayers(live: Live): boolean {
    const { now } = live;
    const g = this.geo;
    const c = g.c;
    const joined = BOARD.wires.map((wire) => (live.on(wire.id) ? wire.id : '')).join();
    for (const [key, until] of this.refused) if (now >= until) this.refused.delete(key);
    const [plan, cables, hardware] = this.layers;

    const a = this.repaint(plan, `${joined}|${[...this.refused.keys()]}`, (ctx) => {
      if (this.staticLayer) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(this.staticLayer, 0, 0);
        ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
      }
      // Refused cells flash red.
      const pad = Math.max(2, c * 0.04);
      for (const key of this.refused.keys()) {
        const r = Math.floor(key / BOARD.cols);
        const col = key % BOARD.cols;
        ctx.fillStyle = 'rgba(208, 106, 92, 0.6)';
        ctx.fillRect(g.gx + col * c + pad, g.gy + r * c + pad, c - 2 * pad, c - 2 * pad);
      }
      paintShipLive(ctx, g, live);
    });

    const b = this.repaint(cables, `${this.ghost}|${BOARD.wires.map((wire) => this.game.path(wire.id).join(' ')).join('|')}`, (ctx) => {
      // A hint's ghost: the stored path of one wire, faint and dotted, under whatever is drawn.
      if (this.ghost) {
        const wire = WIRES.get(this.ghost)!;
        ctx.strokeStyle = rgba(wire.color, 0.6);
        ctx.lineWidth = c * 0.1;
        ctx.setLineDash([c * 0.02, c * 0.2]);
        ctx.beginPath();
        wire.solution.forEach((cell, i) => (i ? ctx.lineTo(...cellCentre(g, cell)) : ctx.moveTo(...cellCentre(g, cell))));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // Wires: braided cable, the wire's symbol stamped on every cell it crosses.
      for (const wire of BOARD.wires) {
        const path = this.game.path(wire.id);
        if (path.length < 2) continue;
        const done = this.game.isConnected(wire.id);
        paintWire(ctx, g, wire, path.map((cell) => cellCentre(g, cell)), done);
        ctx.fillStyle = 'rgba(7, 9, 11, 0.85)';
        for (const cell of path.slice(1, done ? -1 : undefined)) {
          const [x, y] = cellCentre(g, cell);
          traceSymbol(ctx, wire.symbol, x, y, c * 0.06);
          ctx.fill();
        }
      }
    });

    const cursor = this.cursorShown && !this.isSolved ? `${this.cursor}|${this.carrying}` : '';
    const d = this.repaint(hardware, `${joined}|${cursor}`, (ctx) => {
      // The systems' ports, the junction's lamps, and the breakers over their cables.
      paintSystemsLive(ctx, g, this.words!.tag, live);
      paintJunctionLamps(ctx, g, live);
      for (const wire of BOARD.wires) paintBreaker(ctx, g, wire, live.on(wire.id));
      // The keyboard's cursor: corner ticks round a cell, in the colour of the wire it carries.
      if (!cursor) return;
      const x = g.gx + this.cursor[1] * c;
      const y = g.gy + this.cursor[0] * c;
      const tick = c * 0.22;
      ctx.strokeStyle = this.carrying ? WIRES.get(this.carrying)!.color : '#eae2d0';
      ctx.lineWidth = this.carrying ? 3 : 2;
      ctx.beginPath();
      for (const [cx, cy, sx, sy] of [[x + 3, y + 3, 1, 1], [x + c - 3, y + 3, -1, 1], [x + 3, y + c - 3, 1, -1], [x + c - 3, y + c - 3, -1, -1]]) {
        ctx.moveTo(cx + sx * tick, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + sy * tick);
      }
      ctx.stroke();
    });
    return a || b || d;
  }

  private repaint(layer: Layer, key: string, paint: (ctx: CanvasRenderingContext2D) => void): boolean {
    const { width, height } = this.canvas!;
    if (layer.canvas && layer.key === key) return false;
    const canvas = (layer.canvas ??= document.createElement('canvas'));
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    layer.key = key;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    paint(ctx);
    return true;
  }

  /** Solved: light runs along every wire at once, from both ends to the middle. Where each light is, and the box its glow fills. */
  private runLights(live: Live): { wire: WireDef; x: number; y: number; box: Box }[] {
    const since = this.solvedAt >= 0 ? live.now - this.solvedAt : -1;
    if (since < 0 || since >= SOLVED_RUN_SECONDS || live.still) return [];
    const g = this.geo;
    const reach = g.c * 0.12 + glowReach(g, g.c * 0.3);
    return BOARD.wires.flatMap((wire) => {
      const path = this.game.path(wire.id);
      if (path.length < 2) return [];
      const along = ((since / SOLVED_RUN_SECONDS) * (path.length - 1)) / 2;
      return [along, path.length - 1 - along].map((at) => {
        const i = Math.min(path.length - 2, Math.floor(at));
        const [ax, ay] = cellCentre(g, path[i]);
        const [bx, by] = cellCentre(g, path[i + 1]);
        const x = ax + (bx - ax) * (at - i);
        const y = ay + (by - ay) * (at - i);
        return { wire, x, y, box: [x - reach, y - reach, x + reach, y + reach] as const };
      });
    });
  }

  /** The opening's tangle as it stands this frame: it holds still between two flickers of its sparks, then pulls back on every frame. */
  private stubsNow(now: number): number {
    if (!this.stubs || this.introAt < 0) return -1;
    const elapsed = now - this.introAt;
    return elapsed < RELINK.SCRAMBLE_SECONDS ? sparkSlot(elapsed) : elapsed;
  }

  /** The opening's tangled stubs: held, sparking, then drawn back into their terminals. */
  private drawTangle(ctx: CanvasRenderingContext2D, now: number): void {
    if (!this.stubs || this.introAt < 0) return;
    const c = this.geo.c;
    const elapsed = now - this.introAt;
    if (elapsed >= RELINK.SCRAMBLE_SECONDS + RETRACT_SECONDS) {
      this.stubs = null;
      this.introAt = -1;
      return;
    }
    // 1 while tangled, falling to 0 as the stubs pull back.
    const out = elapsed < RELINK.SCRAMBLE_SECONDS ? 1 : 1 - (elapsed - RELINK.SCRAMBLE_SECONDS) / RETRACT_SECONDS;
    const slot = sparkSlot(elapsed);
    this.stubs.forEach((stub, n) => {
      const [x0, y0] = cellCentre(this.geo, stub.from);
      ctx.strokeStyle = stub.wire.color;
      ctx.lineWidth = c * 0.12;
      ctx.setLineDash([c * 0.16, c * 0.12]);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      for (const [dx, dy] of stub.points) ctx.lineTo(x0 + dx * c * out, y0 + dy * c * out);
      ctx.stroke();
      ctx.setLineDash([]);
      const spark = Math.sin((slot + 1) * 12.9898 + n * 78.233) * 43758.5453;
      if (out === 1 && spark - Math.floor(spark) < 0.4) {
        const [dx, dy] = stub.points[stub.points.length - 1];
        ctx.fillStyle = '#fff4d6';
        ctx.shadowColor = '#ffb347';
        ctx.shadowBlur = c * 0.2;
        ctx.beginPath();
        ctx.arc(x0 + dx * c, y0 + dy * c, c * 0.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    });
  }
}
