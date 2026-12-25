import { SCREEN_W, INK } from '../../../screenSpec';
import { drawText } from '../../../pixelFont';
import { clear, frame, panel, rect } from '../../../draw';
import { ArcadeScores } from '../../../scores';
import { Chip } from '../../chip';
import { Buttons, dirOf, inside, isConfirm } from '../../ui';
import type { PointerKind } from '../../ui';
import type { GameCore } from '../../GameShell';
import { CargoBoard, DX, DY, starsFor } from './rules';
import type { Dir } from './rules';
import { CARGO_LEVELS, cargoStars } from './levels';
import { int, memo, STARS } from '../../../text';

const CELL = 26;
/** Crates slide this many cells a second on screen (the rules move them at once). */
const SLIDE_SPEED = 16;
const BOARD = { cx: 318, cy: 160 } as const;

/** The 3 x 5 stencil letters a crate is marked with. */
const MICRO: Record<string, number[]> = {
  P: [6, 5, 6, 4, 4],
  R: [6, 5, 6, 5, 5],
  I: [7, 2, 2, 2, 7],
  O: [2, 5, 5, 5, 2],
  T: [7, 2, 2, 2, 2],
  Y: [5, 5, 2, 2, 2],
  A: [2, 5, 7, 5, 5],
  K: [5, 5, 6, 5, 5],
  L: [4, 4, 4, 4, 7],
  F: [7, 4, 6, 4, 4],
};
function micro(g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string): void {
  g.fillStyle = color;
  for (let i = 0; i < text.length; i++) {
    const rows = MICRO[text[i]];
    if (!rows) continue;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (rows[r] & (4 >> c)) g.fillRect(x + i * 4 + c, y + r, 1, 1);
  }
}

type Mode = 'select' | 'level' | 'solved';

/**
 * CARGO SHIFT (the brief's §5.3): rules in rules.ts, levels in levels.ts, this is the play. Choose
 * a level; click a crate (or put the cursor on it with the arrows and press Space), then choose a
 * direction: the arrow keys, or one of the arrow tabs beside it. Z or Backspace undoes, R resets.
 */
export class CargoShift implements GameCore {
  readonly id = 'cargoShift' as const;
  readonly tune = 'cargo' as const;
  readonly retryLabel = 'RESTART LEVEL';
  readonly controls: [string, string][] = [
    ['CLICK', 'CHOOSE A CRATE'],
    ['ARROWS · WASD', 'SLIDE IT'],
    ['SPACE', 'CHOOSE BY KEYS'],
    ['Z · BACKSPACE', 'UNDO'],
    ['R', 'RESET THE LEVEL'],
    ['ESC', 'PAUSE'],
  ];
  status: 'playing' | 'lost' | 'won' = 'playing';
  score = 0;
  record?: (score: number) => void;

  mode: Mode = 'select';
  level = 0;
  board: CargoBoard | null = null;
  moves = 0;
  selected = -1;
  private cursor = 0;
  private history: number[][] = [];
  private anim: { crate: number; from: number; to: number; k: number; len: number } | null = null;
  private lastStars = 0;
  private wasBest: number | null = null;
  private readonly pick: Buttons;
  private readonly after: Buttons;
  /** The arrow tabs beside the chosen crate: at most four, kept and refilled. */
  private readonly tabList = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, w: 0, h: 0, dir: 0 as Dir }));
  private tabCount = 0;
  private readonly selectLine = memo((n: number) => `CHOOSE A HOLD · ★ ${n} / ${CARGO_LEVELS.length * 3}`);
  private readonly holdLine = memo((i: number) => `HOLD ${i + 1} · ${CARGO_LEVELS[i].name}`);
  private readonly bestLine = memo((n: number) => `YOUR BEST ${n}`);
  private readonly totalLine = memo((n: number) => `TOTAL ★ ${n}`);
  private youLine = '';
  private readonly shortNames = CARGO_LEVELS.map((l) => (l.name.length > 12 ? l.name.slice(0, 12) : l.name));

  constructor() {
    this.pick = new Buttons(
      CARGO_LEVELS.map((_, i) => ({ x: 70 + (i % 4) * 88, y: 86 + Math.floor(i / 4) * 78, w: 76, h: 64, label: `${i + 1}`, custom: true })),
      (i) => this.open(i),
      () => Chip.blip(),
    );
    this.after = new Buttons(
      [
        { x: 166, y: 210, w: 100, h: 20, label: 'NEXT' },
        { x: 282, y: 210, w: 100, h: 20, label: 'LEVELS' },
      ],
      (i) => (i === 0 && this.level + 1 < CARGO_LEVELS.length ? this.open(this.level + 1) : this.toSelect()),
      () => Chip.blip(),
    );
  }

  private unlocked(i: number): boolean {
    const best = ArcadeScores.get().cargoBest;
    return i === 0 || best[i - 1] !== null || best[i] !== null;
  }

  start(): void {
    this.score = cargoStars(ArcadeScores.get().cargoBest);
    this.toSelect();
  }

  retry(): void {
    if (this.mode === 'select') return;
    this.open(this.level);
  }

  private toSelect(): void {
    this.mode = 'select';
    const best = ArcadeScores.get().cargoBest;
    const next = best.findIndex((b) => b === null);
    this.pick.focus = next < 0 ? 0 : next;
  }

  private open(i: number): void {
    if (!this.unlocked(i)) {
      Chip.deny();
      return;
    }
    Chip.confirm();
    this.level = i;
    this.board = new CargoBoard(CARGO_LEVELS[i]);
    this.moves = 0;
    this.selected = -1;
    this.history = [];
    this.anim = null;
    this.cursor = this.board.crates[0];
    this.place();
    this.mode = 'level';
  }

  /** The board's top-left corner on the screen (set by place()). */
  private ox = 0;
  private oy = 0;

  private place(): void {
    const b = this.board!;
    this.ox = Math.round(BOARD.cx - (b.w * CELL) / 2);
    this.oy = Math.round(BOARD.cy - (b.h * CELL) / 2);
  }

  private cellAt(x: number, y: number): number {
    const b = this.board!;
    const { ox, oy } = this;
    const cx = Math.floor((x - ox) / CELL);
    const cy = Math.floor((y - oy) / CELL);
    return cx < 0 || cy < 0 || cx >= b.w || cy >= b.h ? -1 : cy * b.w + cx;
  }

  /** Slides the chosen crate; false if it cannot go that way. */
  slide(dir: Dir): boolean {
    const b = this.board;
    if (!b || this.selected < 0 || this.anim || this.mode !== 'level') return false;
    const before = b.crates.slice();
    const moved = b.slide(this.selected, dir);
    if (!moved) {
      Chip.deny();
      return false;
    }
    this.history.push(before);
    this.moves++;
    const [from, to] = moved;
    const fx = from % b.w;
    const tx = to % b.w;
    const len = Math.abs(tx - fx) + Math.abs((to - tx) / b.w - (from - fx) / b.w);
    this.anim = { crate: this.selected, from, to, k: 0, len };
    this.cursor = to;
    Chip.slide();
    return true;
  }

  undo(): void {
    if (!this.board || !this.history.length || this.mode !== 'level') return;
    this.anim = null;
    this.board.crates = this.history.pop()!;
    this.moves--;
    Chip.back();
  }

  reset(): void {
    if (this.mode !== 'level') return;
    this.open(this.level);
  }

  private solvedNow(): void {
    const data = ArcadeScores.get();
    const min = CARGO_LEVELS[this.level].best;
    this.wasBest = data.cargoBest[this.level];
    data.cargoBest[this.level] = this.wasBest === null ? this.moves : Math.min(this.wasBest, this.moves);
    ArcadeScores.save();
    this.lastStars = starsFor(this.moves, min);
    this.youLine = `YOU: ${this.moves} · BEST: ${min}`;
    const before = this.score;
    this.score = cargoStars(data.cargoBest);
    this.mode = 'solved';
    this.after.focus = this.level + 1 < CARGO_LEVELS.length ? 0 : 1;
    Chip.solved();
    if (this.score > before) this.record?.(this.score);
  }

  step(dt: number): void {
    if (!this.anim) return;
    this.anim.k += (dt * SLIDE_SPEED) / Math.max(1, this.anim.len);
    if (this.anim.k >= 1) {
      this.anim = null;
      Chip.stop();
      if (this.board?.solved && this.mode === 'level') this.solvedNow();
    }
  }

  key(code: string, down: boolean, repeat = false): void {
    if (!down) return;
    if (this.mode === 'select') {
      this.pick.key(code, down, repeat);
      return;
    }
    if (this.mode === 'solved') {
      this.after.key(code, down, repeat);
      return;
    }
    const b = this.board!;
    if (code === 'KeyZ' || code === 'Backspace') return this.undo();
    if (code === 'KeyR') return this.reset();
    const d = dirOf(code) as Dir | -1;
    if (d !== -1) {
      if (this.selected >= 0) this.slide(d);
      else {
        const x = (this.cursor % b.w) + DX[d];
        const y = Math.floor(this.cursor / b.w) + DY[d];
        if (x >= 0 && y >= 0 && x < b.w && y < b.h) {
          this.cursor = y * b.w + x;
          Chip.blip();
        }
      }
      return;
    }
    if (isConfirm(code)) {
      if (this.selected >= 0) this.selected = -1;
      else {
        const c = b.crateAt(this.cursor);
        if (c >= 0) this.selected = c;
        else Chip.deny();
      }
      Chip.tick();
    }
  }

  pointer(kind: PointerKind, x: number, y: number): void {
    if (this.mode === 'select') {
      this.pick.pointer(kind, x, y);
      return;
    }
    if (this.mode === 'solved') {
      this.after.pointer(kind, x, y);
      return;
    }
    if (kind !== 'down') return;
    this.fillTabs();
    for (let i = 0; i < this.tabCount; i++) {
      if (!inside(this.tabList[i], x, y)) continue;
      this.slide(this.tabList[i].dir);
      return;
    }
    const cell = this.cellAt(x, y);
    if (cell < 0) return;
    this.cursor = cell;
    const c = this.board!.crateAt(cell);
    this.selected = c >= 0 && c !== this.selected ? c : -1;
    if (c >= 0) Chip.tick();
  }

  /** The arrow tabs beside the chosen crate, one for each way it can slide, into tabList. */
  private fillTabs(): void {
    this.tabCount = 0;
    const b = this.board;
    if (!b || this.selected < 0 || this.anim) return;
    const ox = Math.round(BOARD.cx - (b.w * CELL) / 2);
    const oy = Math.round(BOARD.cy - (b.h * CELL) / 2);
    const at = b.crates[this.selected];
    const cx = ox + (at % b.w) * CELL;
    const cy = oy + Math.floor(at / b.w) * CELL;
    for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
      if (b.target(this.selected, d) < 0) continue;
      const t = this.tabList[this.tabCount++];
      t.x = cx + DX[d] * CELL + 3;
      t.y = cy + DY[d] * CELL + 3;
      t.w = CELL - 6;
      t.h = CELL - 6;
      t.dir = d;
    }
  }

  draw(g: CanvasRenderingContext2D, _alpha: number, t: number): void {
    clear(g);
    frame(g, 4, 4, SCREEN_W - 8, 292, INK.frameDim, 8);
    if (this.mode === 'select') return this.drawSelect(g, t);
    this.drawLevel(g, t);
    if (this.mode === 'solved') this.drawSolved(g, t);
  }

  private drawSelect(g: CanvasRenderingContext2D, t: number): void {
    drawText(g, 'CARGO SHIFT', SCREEN_W / 2, 16, INK.amber, 3, 'center');
    drawText(g, this.selectLine(this.score), SCREEN_W / 2, 50, INK.dim, 1, 'center');
    const best = ArcadeScores.get().cargoBest;
    this.pick.items.forEach((b, i) => {
      const on = i === this.pick.focus;
      const open = this.unlocked(i);
      panel(g, b.x, b.y, b.w, b.h, on ? INK.frame : open ? INK.frameDim : INK.frameFaint, on ? '#0c3540' : INK.panel, 5);
      drawText(g, int(i + 1), b.x + b.w / 2, b.y + 8, open ? (on ? INK.white : INK.text) : INK.frameDim, 3, 'center');
      drawText(g, this.shortNames[i], b.x + b.w / 2, b.y + 36, open ? INK.dim : INK.frameDim, 1, 'center');
      if (!open) drawText(g, 'LOCKED', b.x + b.w / 2, b.y + 50, INK.frameDim, 1, 'center');
      else {
        const s = best[i] === null ? 0 : starsFor(best[i]!, CARGO_LEVELS[i].best);
        drawText(g, STARS[s], b.x + b.w / 2, b.y + 50, s ? INK.amber : INK.frameDim, 1, 'center');
      }
    });
    if (Math.floor(t * 2) % 2 === 0) drawText(g, 'ARROWS CHOOSE · ENTER OPENS', SCREEN_W / 2, 256, INK.frameDim, 1, 'center');
  }

  private drawLevel(g: CanvasRenderingContext2D, t: number): void {
    const b = this.board!;
    // The side panel: which hold, the moves, the record, the keys.
    drawText(g, 'CARGO SHIFT', 16, 16, INK.amber, 2);
    drawText(g, this.holdLine(this.level), 16, 38, INK.text, 1);
    drawText(g, 'MOVES', 16, 62, INK.dim, 1);
    drawText(g, int(this.moves), 16, 74, INK.white, 3);
    const best = ArcadeScores.get().cargoBest[this.level];
    if (best !== null) drawText(g, this.bestLine(best), 16, 104, INK.dim, 1);
    micro(g, 'PRIORITY', 16, 130, INK.amber);
    rect(g, 16, 138, 12, 12, '#d9952b');
    drawText(g, '→ LIFT', 34, 141, INK.text, 1);
    drawText(g, 'Z UNDO', 16, 236, INK.frameDim, 1);
    drawText(g, 'R RESET', 16, 248, INK.frameDim, 1);
    drawText(g, 'ESC PAUSE', 16, 260, INK.frameDim, 1);

    const { ox, oy } = this;
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const i = y * b.w + x;
        const px = ox + x * CELL;
        const py = oy + y * CELL;
        const f = b.fixed[i];
        if (f === 1) {
          rect(g, px, py, CELL, CELL, '#1d2429');
          rect(g, px, py, CELL, 1, '#3a454d');
          rect(g, px + 3, py + 3, 1, 1, '#4c5962');
          rect(g, px + CELL - 4, py + CELL - 4, 1, 1, '#4c5962');
          continue;
        }
        rect(g, px, py, CELL, CELL, '#0a161b');
        rect(g, px, py, CELL, 1, '#112229');
        rect(g, px, py, 1, CELL, '#112229');
        if (i === b.lift) {
          const on = Math.floor(t * 2) % 2 === 0;
          rect(g, px + 1, py + 1, CELL - 2, CELL - 2, on ? '#3a2a0c' : '#2a1e08');
          frame(g, px + 2, py + 2, CELL - 4, CELL - 4, INK.amber, 2, null);
          micro(g, 'LIFT', px + 6, py + 10, INK.amber);
        }
        if (f === 2) {
          rect(g, px + 7, py + 7, CELL - 14, CELL - 14, '#59636c');
          rect(g, px + 7, py + 7, CELL - 14, 2, '#8a96a0');
          rect(g, px + 9, py + 12, CELL - 18, 2, '#2a3238');
        }
      }
    }
    // Floor markings: amber lines by the lift.
    const lx = b.lift % b.w;
    const ly = Math.floor(b.lift / b.w);
    for (let d = 0; d < 4; d++) {
      const nx = lx + DX[d];
      const ny = ly + DY[d];
      if (nx < 0 || ny < 0 || nx >= b.w || ny >= b.h || b.fixed[ny * b.w + nx]) continue;
      const px = ox + nx * CELL;
      const py = oy + ny * CELL;
      for (let s = 4; s < CELL - 4; s += 6) rect(g, px + (DX[d] ? CELL / 2 - 1 : s), py + (DY[d] ? CELL / 2 - 1 : s), DX[d] ? 2 : 3, DY[d] ? 2 : 3, '#5a4214');
    }

    // The crates, the one sliding drawn where it is on its way.
    b.crates.forEach((cell, c) => {
      let x = cell % b.w;
      let y = Math.floor(cell / b.w);
      if (this.anim && this.anim.crate === c) {
        const k = Math.min(1, this.anim.k);
        const e = 1 - (1 - k) * (1 - k);
        const fx = this.anim.from % b.w;
        const fy = Math.floor(this.anim.from / b.w);
        x = fx + (x - fx) * e;
        y = fy + (y - fy) * e;
      }
      const px = Math.round(ox + x * CELL);
      const py = Math.round(oy + y * CELL);
      const pri = c === 0;
      rect(g, px + 2, py + 2, CELL - 4, CELL - 4, pri ? '#d9952b' : '#56636c');
      rect(g, px + 2, py + 2, CELL - 4, 1, pri ? '#ffcf7a' : '#8a98a2');
      rect(g, px + 2, py + CELL - 3, CELL - 4, 1, pri ? '#7a4f12' : '#2c353b');
      for (const rx of [6, CELL - 7]) rect(g, px + rx, py + 3, 1, CELL - 6, pri ? '#a8701d' : '#3d474e');
      if (pri) {
        micro(g, 'PRIO', px + 6, py + 6, '#2a1a04');
        micro(g, 'RITY', px + 6, py + 13, '#2a1a04');
      } else micro(g, 'ARK', px + 8, py + 10, '#25303a');
      if (c === this.selected) frame(g, px, py, CELL, CELL, INK.white, 2, null);
    });

    // The arrow tabs and the keyboard cursor.
    this.fillTabs();
    for (let i = 0; i < this.tabCount; i++) {
      const tab = this.tabList[i];
      panel(g, tab.x, tab.y, tab.w, tab.h, INK.frame, '#0c3540', 3);
      drawText(g, '↑→↓←'[tab.dir], tab.x + tab.w / 2, tab.y + 6, INK.white, 1, 'center');
    }
    if (this.selected < 0 && Math.floor(t * 3) % 3 !== 0) {
      const cx = ox + (this.cursor % b.w) * CELL;
      const cy = oy + Math.floor(this.cursor / b.w) * CELL;
      frame(g, cx - 1, cy - 1, CELL + 2, CELL + 2, INK.frame, 3, null);
    }
  }

  private drawSolved(g: CanvasRenderingContext2D, t: number): void {
    g.fillStyle = 'rgba(0,4,8,0.55)';
    g.fillRect(0, 0, SCREEN_W, 300);
    panel(g, 152, 76, 244, 166, INK.frame, INK.panel, 6);
    drawText(g, 'LOADED', 274, 90, INK.green, 3, 'center');
    drawText(g, this.youLine, 274, 128, INK.white, 1, 'center');
    drawText(g, STARS[this.lastStars], 274, 146, INK.amber, 3, 'center');
    if (this.wasBest !== null && this.moves < this.wasBest && Math.floor(t * 3) % 2 === 0) drawText(g, 'NEW PERSONAL BEST', 274, 180, INK.amber, 1, 'center');
    drawText(g, this.totalLine(this.score), 274, 194, INK.dim, 1, 'center');
    this.after.draw(g, t);
  }

  resultTitle(): string {
    return 'HOLD CLEAR';
  }

  resultLines(): string[] {
    return [];
  }
}
