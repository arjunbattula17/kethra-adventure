import { INK } from '../screenSpec';
import { drawText, textWidth } from '../pixelFont';
import { panel, rect } from '../draw';
import type { GameId } from '../scoreRules';
import type { TuneId } from './chip';

export type PointerKind = 'move' | 'down' | 'up';

/** One page of the arcade: the menu, a game, the high scores, the initials. */
export interface Screen {
  /** Real seconds since the last frame (capped). */
  update(dt: number): void;
  draw(g: CanvasRenderingContext2D, t: number): void;
  key(code: string, down: boolean, repeat: boolean): void;
  /** In the canvas's own pixels. */
  pointer(kind: PointerKind, x: number, y: number): void;
  /** Esc: what it means is the page's (DECISIONS D-55, the brief's §6). */
  escape(): void;
  /** The window lost focus: a game pauses. */
  blur?(): void;
  /** The tune this page plays. */
  readonly tune: TuneId | null;
}

/** What a page can ask of the arcade. */
export interface App {
  readonly time: number;
  open(next: Screen, dir?: 1 | -1): void;
  menu(): void;
  exit(): void;
  play(game: GameId): void;
}

/** Arrow keys and WASD as a direction: 0 up, 1 right, 2 down, 3 left; -1 for any other key. */
export function dirOf(code: string): -1 | 0 | 1 | 2 | 3 {
  switch (code) {
    case 'ArrowUp':
    case 'KeyW':
      return 0;
    case 'ArrowRight':
    case 'KeyD':
      return 1;
    case 'ArrowDown':
    case 'KeyS':
      return 2;
    case 'ArrowLeft':
    case 'KeyA':
      return 3;
    default:
      return -1;
  }
}

export const isConfirm = (code: string): boolean => code === 'Enter' || code === 'NumpadEnter' || code === 'Space';

/** Splits text into lines of at most `max` characters, at spaces. */
export function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && next.length > max) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export interface Button {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  /** Drawn by the owner (a card), not as a plain button. */
  custom?: boolean;
}

export const inside = (b: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h;

export function drawButton(g: CanvasRenderingContext2D, b: Button, focused: boolean, t: number): void {
  panel(g, b.x, b.y, b.w, b.h, focused ? INK.frame : INK.frameDim, focused ? '#0c3540' : INK.panel, 4);
  // Large letters when the button is tall enough and they fit; tighter-set if they only fit that way.
  const big = b.h >= 20 && textWidth(b.label, 2, 1) <= b.w - 20;
  const scale = big ? 2 : 1;
  const gap = big && textWidth(b.label, 2) > b.w - 20 ? 1 : scale;
  drawText(g, b.label, b.x + b.w / 2, b.y + Math.round((b.h - 7 * scale) / 2), focused ? INK.white : INK.text, scale, 'center', gap);
  if (focused && Math.floor(t * 2.5) % 2 === 0) {
    rect(g, b.x + 5, b.y + b.h / 2 - 2, 2, 4, INK.frame);
    rect(g, b.x + b.w - 7, b.y + b.h / 2 - 2, 2, 4, INK.frame);
  }
}

/**
 * Buttons a player moves between with the arrows (to the nearest one that way) or the mouse
 * (hovering focuses), and presses with Enter, Space or a click.
 */
export class Buttons {
  focus = 0;
  items: Button[];
  private readonly onPress: (index: number) => void;
  private readonly onMove: () => void;

  constructor(items: Button[], onPress: (index: number) => void, onMove: () => void = () => {}) {
    this.items = items;
    this.onPress = onPress;
    this.onMove = onMove;
  }

  /** `repeat`: the key is held from before. It moves on, but presses nothing. */
  key(code: string, down: boolean, repeat = false): boolean {
    if (!down) return false;
    const d = dirOf(code);
    if (d >= 0) {
      const next = this.nearest(d as 0 | 1 | 2 | 3);
      if (next >= 0 && next !== this.focus) {
        this.focus = next;
        this.onMove();
      }
      return true;
    }
    if (isConfirm(code)) {
      if (!repeat) this.onPress(this.focus);
      return true;
    }
    return false;
  }

  pointer(kind: PointerKind, x: number, y: number): boolean {
    const i = this.items.findIndex((b) => inside(b, x, y));
    if (i < 0) return false;
    if (kind === 'move' && i !== this.focus) {
      this.focus = i;
      this.onMove();
    }
    if (kind === 'up') {
      this.focus = i;
      this.onPress(i);
    }
    return true;
  }

  draw(g: CanvasRenderingContext2D, t: number): void {
    this.items.forEach((b, i) => {
      if (!b.custom) drawButton(g, b, i === this.focus, t);
    });
  }

  private nearest(d: 0 | 1 | 2 | 3): number {
    const from = this.items[this.focus];
    const fx = from.x + from.w / 2;
    const fy = from.y + from.h / 2;
    const ux = [0, 1, 0, -1][d];
    const uy = [-1, 0, 1, 0][d];
    let best = -1;
    let bestScore = Infinity;
    this.items.forEach((b, i) => {
      if (i === this.focus) return;
      const dx = b.x + b.w / 2 - fx;
      const dy = b.y + b.h / 2 - fy;
      const along = dx * ux + dy * uy;
      if (along <= 4) return;
      const across = Math.abs(dx * uy - dy * ux);
      const score = along + across * 2;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });
    return best;
  }
}
