import { SCREEN_W, INK } from '../screenSpec';
import { drawText } from '../pixelFont';
import { clear, frame, header, scoreTable } from '../draw';
import { GAMES } from '../games';
import { ArcadeScores } from '../scores';
import type { GameId } from '../scoreRules';
import { Chip } from './chip';
import { Buttons, dirOf, inside } from './ui';
import type { App, PointerKind, Screen } from './ui';

/**
 * The three high-score tables, one at a time: ← → (or the tabs) between games, BACK or Esc to the
 * menu. `mark` highlights a score just set.
 */
export class HighScores implements Screen {
  readonly tune = 'menu' as const;
  readonly name = 'scores';
  private game = 0;
  private mark: { game: GameId; rank: number } | null = null;
  private readonly back: Buttons;
  private readonly tabs = GAMES.map((_, i) => ({ x: 40 + i * 136, y: 50, w: 128, h: 16 }));

  private readonly app: App;

  constructor(app: App) {
    this.app = app;
    this.back = new Buttons([{ x: 180, y: 262, w: 120, h: 20, label: 'BACK' }], () => this.escape());
  }

  /** Opens on `game`'s table, `rank` blinking. */
  show(game: GameId, rank = -1): this {
    this.game = GAMES.findIndex((g) => g.id === game);
    this.mark = rank >= 0 ? { game, rank } : null;
    return this;
  }

  update(): void {}

  draw(g: CanvasRenderingContext2D, t: number): void {
    clear(g);
    frame(g, 4, 4, SCREEN_W - 8, 292, INK.frameDim, 8);
    header(g, 'HIGH SCORES', '', 8);
    this.tabs.forEach((tab, i) => {
      const on = i === this.game;
      frame(g, tab.x, tab.y, tab.w, tab.h, on ? INK.frame : INK.frameFaint, 3, null);
      drawText(g, GAMES[i].title, tab.x + tab.w / 2, tab.y + 5, on ? INK.amber : INK.dim, 1, 'center');
    });
    const info = GAMES[this.game];
    const mark = this.mark && this.mark.game === info.id ? this.mark.rank : -1;
    scoreTable(g, info.title, ArcadeScores.get().tables[info.id], 70, 82, 340, info.unit, mark, t);
    drawText(g, '← → TABLES', 70, 266, INK.frameDim, 1);
    this.back.draw(g, t);
  }

  key(code: string, down: boolean, repeat = false): void {
    if (!down) return;
    const d = dirOf(code);
    if (d === 1 || d === 3) {
      this.game = (this.game + (d === 1 ? 1 : 2)) % 3;
      Chip.blip();
      return;
    }
    this.back.key(code, down, repeat);
  }

  pointer(kind: PointerKind, x: number, y: number): void {
    if (kind === 'up') {
      const i = this.tabs.findIndex((tab) => inside(tab, x, y));
      if (i >= 0 && i !== this.game) {
        this.game = i;
        Chip.blip();
        return;
      }
    }
    this.back.pointer(kind, x, y);
  }

  escape(): void {
    Chip.back();
    this.mark = null;
    this.app.menu();
  }
}
