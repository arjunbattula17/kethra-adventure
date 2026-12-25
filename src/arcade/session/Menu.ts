import { SCREEN_W, INK } from '../screenSpec';
import { drawText } from '../pixelFont';
import { clear, frame, header, panel, rect } from '../draw';
import { GAMES } from '../games';
import { ArcadeScores } from '../scores';
import { best } from '../scoreRules';
import { Chip } from './chip';
import { Buttons, wrap } from './ui';
import type { App, PointerKind, Screen } from './ui';
import { HighScores } from './HighScores';
import { grouped, memo } from '../text';
import { cargoStars, CARGO_MAX_STARS } from './games/cargoShift/levels';

const CARD = { y: 52, w: 148, h: 182, gap: 8 } as const;
const cardX = (i: number) => Math.round((SCREEN_W - (3 * CARD.w + 2 * CARD.gap)) / 2 + i * (CARD.w + CARD.gap));

/**
 * The OFF-WATCH menu (the brief's §4): the three games as cards, each with its moving picture, its
 * line and PLAY, and under them HIGH SCORES and EXIT. Arrows or WASD move, Enter or Space chooses,
 * the mouse hovers and clicks. Esc here leaves the cabinet.
 */
export class Menu implements Screen {
  readonly tune = 'menu' as const;
  readonly name = 'menu';
  private readonly buttons: Buttons;
  private readonly scores: HighScores;
  /** Each card's description, wrapped once. */
  private readonly lines = GAMES.map((game) => wrap(game.line, 23));
  private readonly bestText = GAMES.map(() => memo((n: number) => `BEST ${grouped(n)}`));
  private readonly starsText = memo((n: number) => `★ ${n} / ${CARGO_MAX_STARS}`);

  private readonly app: App;

  constructor(app: App) {
    this.app = app;
    this.scores = new HighScores(app);
    this.buttons = new Buttons(
      [
        ...GAMES.map((_, i) => ({ x: cardX(i), y: CARD.y, w: CARD.w, h: CARD.h, label: 'PLAY', custom: true })),
        { x: 92, y: 246, w: 144, h: 20, label: 'HIGH SCORES' },
        { x: 244, y: 246, w: 144, h: 20, label: 'EXIT' },
      ],
      (i) => this.press(i),
      () => Chip.blip(),
    );
  }

  /** Which item has the cursor: 0-2 the games, 3 the high scores, 4 exit. */
  get focus(): number {
    return this.buttons.focus;
  }

  private press(i: number): void {
    Chip.confirm();
    if (i < 3) this.app.play(GAMES[i].id);
    else if (i === 3) this.app.open(this.scores, 1);
    else this.app.exit();
  }

  update(): void {}

  draw(g: CanvasRenderingContext2D, t: number): void {
    clear(g);
    frame(g, 4, 4, SCREEN_W - 8, 292, INK.frameDim, 8);
    header(g, 'OFF-WATCH', 'CREW RECREATION SYSTEM · ARK LTD', 8);
    const data = ArcadeScores.get();
    GAMES.forEach((game, i) => {
      const x = cardX(i);
      const on = this.buttons.focus === i;
      panel(g, x, CARD.y, CARD.w, CARD.h, on ? INK.frame : INK.frameDim, on ? '#081c24' : INK.panel, 6);
      drawText(g, game.title, x + CARD.w / 2, CARD.y + 8, on ? INK.amber : INK.text, 2, 'center', 1);
      frame(g, x + 6, CARD.y + 26, CARD.w - 12, 80, on ? INK.frameDim : INK.frameFaint, 3, null);
      game.preview(g, x + 8, CARD.y + 28, CARD.w - 16, 76, on ? t : 0.6 + i);
      const lines = this.lines[i];
      for (let li = 0; li < lines.length; li++) drawText(g, lines[li], x + CARD.w / 2, CARD.y + 114 + li * 10, INK.dim, 1, 'center');
      const record = game.id === 'cargoShift' ? this.starsText(cargoStars(data.cargoBest)) : this.bestText[i](best(data.tables[game.id]));
      drawText(g, record, x + CARD.w / 2, CARD.y + 142, INK.text, 1, 'center');
      const by = CARD.y + CARD.h - 26;
      panel(g, x + 24, by, CARD.w - 48, 18, on ? INK.frame : INK.frameDim, on ? '#0c3540' : INK.panel, 4);
      drawText(g, 'PLAY', x + CARD.w / 2, by + 5, on ? INK.white : INK.text, 1, 'center');
      if (on && Math.floor(t * 2.5) % 2 === 0) {
        rect(g, x + 30, by + 7, 2, 4, INK.frame);
        rect(g, x + CARD.w - 32, by + 7, 2, 4, INK.frame);
      }
    });
    this.buttons.draw(g, t);
    drawText(g, '←→ CHOOSE · ENTER PLAY · ESC LEAVE', SCREEN_W / 2, 278, INK.frameDim, 1, 'center');
  }

  key(code: string, down: boolean, repeat = false): void {
    this.buttons.key(code, down, repeat);
  }

  pointer(kind: PointerKind, x: number, y: number): void {
    this.buttons.pointer(kind, x, y);
  }

  escape(): void {
    Chip.back();
    this.app.exit();
  }
}
