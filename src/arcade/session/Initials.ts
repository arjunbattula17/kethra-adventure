import { SCREEN_W, INK } from '../screenSpec';
import { drawText } from '../pixelFont';
import { clear, frame, header, panel, rect } from '../draw';
import { stepInitial } from '../scoreRules';
import { Chip } from './chip';
import { Buttons, dirOf, inside, isConfirm } from './ui';
import type { PointerKind, Screen } from './ui';

const SLOT = { y: 120, w: 40, h: 48, gap: 16 } as const;
const slotX = (i: number) => SCREEN_W / 2 - (3 * SLOT.w + 2 * SLOT.gap) / 2 + i * (SLOT.w + SLOT.gap);

/**
 * Three initials for a score that made a table (the brief's §7): ↑ ↓ change the letter, ← → move
 * between the three, Enter takes them. The mouse clicks the arrows over and under each letter, and OK.
 */
export class Initials implements Screen {
  readonly tune = 'menu' as const;
  readonly name = 'initials';
  private slot = 0;
  private readonly ok: Buttons;

  private initials: string;
  private readonly title: string;
  private readonly line: string;
  private readonly done: (initials: string) => void;

  constructor(initials: string, title: string, line: string, done: (initials: string) => void) {
    this.initials = initials;
    this.title = title;
    this.line = line;
    this.done = done;
    this.ok = new Buttons([{ x: 190, y: 226, w: 100, h: 20, label: 'OK' }], () => this.finish());
  }

  update(): void {}

  draw(g: CanvasRenderingContext2D, t: number): void {
    clear(g);
    frame(g, 4, 4, SCREEN_W - 8, 292, INK.frameDim, 8);
    header(g, 'NEW HIGH SCORE', '', 8);
    drawText(g, this.title, SCREEN_W / 2, 52, INK.amber, 2, 'center');
    drawText(g, this.line, SCREEN_W / 2, 74, INK.text, 1, 'center');
    drawText(g, 'ENTER YOUR INITIALS', SCREEN_W / 2, 94, INK.dim, 1, 'center');
    for (let i = 0; i < 3; i++) {
      const x = slotX(i);
      const on = i === this.slot;
      panel(g, x, SLOT.y, SLOT.w, SLOT.h, on ? INK.frame : INK.frameDim, on ? '#0c3540' : INK.panel, 4);
      if (!on || Math.floor(t * 3) % 2 === 0) drawText(g, this.initials[i], x + SLOT.w / 2, SLOT.y + 10, on ? INK.white : INK.text, 4, 'center');
      drawText(g, '↑', x + SLOT.w / 2, SLOT.y - 14, on ? INK.frame : INK.frameDim, 1, 'center');
      drawText(g, '↓', x + SLOT.w / 2, SLOT.y + SLOT.h + 6, on ? INK.frame : INK.frameDim, 1, 'center');
    }
    rect(g, slotX(this.slot), SLOT.y + SLOT.h + 18, SLOT.w, 1, INK.frame);
    this.ok.draw(g, t);
    drawText(g, '↑↓ LETTER · ←→ MOVE · ENTER DONE', SCREEN_W / 2, 262, INK.frameDim, 1, 'center');
  }

  key(code: string, down: boolean, repeat = false): void {
    if (!down) return;
    const d = dirOf(code);
    if (d === 0 || d === 2) {
      this.initials = stepInitial(this.initials, this.slot, d === 0 ? 1 : -1);
      Chip.tick();
    } else if (d === 1 || d === 3) {
      this.slot = Math.max(0, Math.min(2, this.slot + (d === 1 ? 1 : -1)));
      Chip.blip();
    } else if (isConfirm(code)) {
      if (!repeat) this.finish();
    }
    else if (/^Key[A-Z]$/.test(code) || /^Digit\d$/.test(code)) {
      // Typing a letter puts it in the slot and steps on.
      const ch = code.slice(-1);
      this.initials = this.initials.slice(0, this.slot) + ch + this.initials.slice(this.slot + 1);
      this.slot = Math.min(2, this.slot + 1);
      Chip.tick();
    }
  }

  pointer(kind: PointerKind, x: number, y: number): void {
    if (kind === 'up') {
      for (let i = 0; i < 3; i++) {
        const sx = slotX(i);
        if (inside({ x: sx, y: SLOT.y - 20, w: SLOT.w, h: 18 }, x, y)) {
          this.slot = i;
          this.initials = stepInitial(this.initials, i, 1);
          Chip.tick();
          return;
        }
        if (inside({ x: sx, y: SLOT.y + SLOT.h, w: SLOT.w, h: 18 }, x, y)) {
          this.slot = i;
          this.initials = stepInitial(this.initials, i, -1);
          Chip.tick();
          return;
        }
        if (inside({ x: sx, y: SLOT.y, w: SLOT.w, h: SLOT.h }, x, y)) {
          this.slot = i;
          Chip.blip();
          return;
        }
      }
    }
    this.ok.pointer(kind, x, y);
  }

  /** Esc takes the initials as they stand: a score is never lost to a key. */
  escape(): void {
    this.finish();
  }

  private finish(): void {
    Chip.confirm();
    this.done(this.initials);
  }
}
