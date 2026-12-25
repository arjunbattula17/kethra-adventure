import { SCREEN_W, SCREEN_H, INK } from '../screenSpec';
import { drawText } from '../pixelFont';
import { clear, frame, panel } from '../draw';
import { gameInfo } from '../games';
import { ArcadeScores } from '../scores';
import { best } from '../scoreRules';
import type { GameId } from '../scoreRules';
import { Chip } from './chip';
import type { TuneId } from './chip';
import { Buttons } from './ui';
import type { App, PointerKind, Screen } from './ui';
import { Initials } from './Initials';
import { grouped, memo } from '../text';
import { CargoShift } from './games/cargoShift/CargoShift';
import { HullBreaker } from './games/hullBreaker/HullBreaker';
import { Perimeter } from './games/perimeter/Perimeter';

/** The games' simulation runs at a fixed 60 steps a second; drawing interpolates between steps. */
export const STEP = 1 / 60;
/** At most this many steps are caught up in one frame (a hitch slows the game rather than jumping it). */
const MAX_STEPS = 6;

/**
 * What a game is to the shell: its rules and drawing, kept apart in the game's own modules. A game
 * draws its own playfield and score; the shell draws its title card, pause and result.
 */
export interface GameCore {
  readonly id: GameId;
  readonly tune: TuneId;
  /** Key caps and what they do, for the title card. */
  readonly controls: [string, string][];
  status: 'playing' | 'lost' | 'won';
  score: number;
  /** A new run. */
  start(): void;
  step(dt: number): void;
  draw(g: CanvasRenderingContext2D, alpha: number, t: number): void;
  key(code: string, down: boolean, repeat: boolean): void;
  pointer(kind: PointerKind, x: number, y: number): void;
  /** Lets go of every key and button: the game stops hearing them (paused, or another window in front). */
  release?(): void;
  /** The result card's heading and lines. */
  resultTitle(): string;
  resultLines(): string[];
  /** What RETRY says in the pause menu ("RETRY", or "RESTART LEVEL"). */
  readonly retryLabel: string;
  retry(): void;
  /** Set by the shell: a game with no end (CARGO SHIFT) records its score as it goes. */
  record?: (score: number) => void;
}

function makeCore(id: GameId): GameCore {
  if (id === 'cargoShift') return new CargoShift();
  if (id === 'hullBreaker') return new HullBreaker();
  return new Perimeter();
}

type Phase = 'title' | 'play' | 'paused' | 'result';

/**
 * One game's page: its title card with the controls and PLAY, the game itself on a fixed step, the
 * pause (Esc: RESUME, RETRY, MENU; Esc again goes to the menu), and the result with the score, the
 * best, RETRY and MENU, after the initials if the score made the table.
 */
export class GameShell implements Screen {
  phase: Phase = 'title';
  readonly core: GameCore;
  private acc = 0;
  /** Seconds since the run ended, before the result comes up. */
  private ending = -1;
  private mark = -1;
  /** When the result came up: keys held through the end of a run do not press its buttons. */
  private resultAt = 0;
  /** The result card's lines, made when the result comes up. */
  private resultLines: string[] = [];
  private markLine = '';
  private readonly topLine = memo((s: string) => s);
  private readonly titleButtons: Buttons;
  private readonly pauseButtons: Buttons;
  private readonly resultButtons: Buttons;

  private readonly app: App;
  readonly game: GameId;

  constructor(app: App, game: GameId) {
    this.app = app;
    this.game = game;
    this.core = makeCore(game);
    this.core.record = (score) => this.recordAsYouGo(score);
    const blip = () => Chip.blip();
    this.titleButtons = new Buttons(
      [
        { x: 130, y: 250, w: 100, h: 20, label: 'PLAY' },
        { x: 250, y: 250, w: 100, h: 20, label: 'MENU' },
      ],
      (i) => (i === 0 ? this.begin() : this.toMenu()),
      blip,
    );
    this.pauseButtons = new Buttons(
      [
        { x: 160, y: 118, w: 160, h: 20, label: 'RESUME' },
        { x: 160, y: 144, w: 160, h: 20, label: this.core.retryLabel },
        { x: 160, y: 170, w: 160, h: 20, label: 'MENU' },
      ],
      (i) => (i === 0 ? this.resume() : i === 1 ? this.retry() : this.toMenu()),
      blip,
    );
    this.resultButtons = new Buttons(
      [
        { x: 130, y: 214, w: 100, h: 20, label: 'RETRY' },
        { x: 250, y: 214, w: 100, h: 20, label: 'MENU' },
      ],
      (i) => (i === 0 ? this.retry() : this.toMenu()),
      blip,
    );
  }

  get name(): string {
    return `${this.game}:${this.phase}`;
  }

  get tune(): TuneId | null {
    return this.phase === 'title' ? 'menu' : this.phase === 'play' ? this.core.tune : null;
  }

  toTitle(): void {
    this.phase = 'title';
    this.titleButtons.focus = 0;
  }

  private begin(): void {
    Chip.confirm();
    this.core.start();
    this.acc = 0;
    this.ending = -1;
    this.mark = -1;
    this.phase = 'play';
  }

  private resume(): void {
    Chip.confirm();
    this.phase = 'play';
    this.acc = 0;
  }

  private retry(): void {
    Chip.confirm();
    this.core.retry();
    this.acc = 0;
    this.ending = -1;
    this.mark = -1;
    this.phase = 'play';
  }

  private toMenu(): void {
    Chip.back();
    this.app.menu();
  }

  update(dt: number): void {
    if (this.phase !== 'play') return;
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP && n < MAX_STEPS) {
      this.core.step(STEP);
      this.acc -= STEP;
      n++;
    }
    if (n === MAX_STEPS) this.acc = 0;
    if (this.core.status !== 'playing') {
      if (this.ending < 0) {
        this.ending = 0;
        if (this.core.status === 'lost') Chip.gameOver();
        else Chip.stageClear();
      }
      this.ending += dt;
      if (this.ending > 1.4) this.finish();
    }
  }

  /** The run is over: the initials if it made the table, then the result. */
  private finish(): void {
    const { score } = this.core;
    this.phase = 'result';
    this.resultAt = this.app.time;
    this.resultButtons.focus = 0;
    this.makeResult();
    if (ArcadeScores.rank(this.game, score) < 0) return;
    const info = gameInfo(this.game);
    this.app.open(
      new Initials(ArcadeScores.get().initials, info.title, `SCORE ${score.toLocaleString('en-US')}`, (initials) => {
        this.mark = ArcadeScores.record(this.game, score, initials);
        this.resultAt = this.app.time;
        this.makeResult();
        this.app.open(this, -1);
      }),
      1,
    );
  }

  private makeResult(): void {
    const table = ArcadeScores.get().tables[this.game];
    this.resultLines = [...this.core.resultLines(), `SCORE  ${grouped(this.core.score)}`, `BEST   ${grouped(best(table))}`];
    this.markLine = this.mark >= 0 ? `NEW HIGH SCORE · RANK ${this.mark + 1}` : '';
  }

  /** CARGO SHIFT's stars, recorded as they rise: initials the first time they make the table. */
  private recordAsYouGo(score: number): void {
    const data = ArcadeScores.get();
    if (ArcadeScores.hasOwn(this.game)) {
      ArcadeScores.recordOwn(this.game, score, data.initials);
      return;
    }
    if (ArcadeScores.rank(this.game, score) < 0) return;
    this.app.open(
      new Initials(data.initials, gameInfo(this.game).title, `★ ${score}`, (initials) => {
        ArcadeScores.recordOwn(this.game, score, initials);
        this.app.open(this, -1);
      }),
      1,
    );
  }

  draw(g: CanvasRenderingContext2D, t: number): void {
    if (this.phase === 'title') {
      this.drawTitle(g, t);
      return;
    }
    this.core.draw(g, this.phase === 'play' ? this.acc / STEP : 0, t);
    if (this.phase === 'paused') {
      dim(g);
      panel(g, 140, 76, 200, 126, INK.frame, INK.panel, 6);
      drawText(g, 'PAUSED', SCREEN_W / 2, 88, INK.amber, 2, 'center');
      this.pauseButtons.draw(g, t);
    } else if (this.phase === 'result') {
      dim(g);
      panel(g, 100, 50, 280, 196, INK.frame, INK.panel, 6);
      drawText(g, this.core.resultTitle(), SCREEN_W / 2, 64, this.core.status === 'won' ? INK.green : INK.red, 3, 'center');
      const lines = this.resultLines;
      for (let i = 0; i < lines.length; i++) drawText(g, lines[i], SCREEN_W / 2, 100 + i * 16, INK.text, 1, 'center');
      if (this.markLine && Math.floor(t * 3) % 2 === 0) drawText(g, this.markLine, SCREEN_W / 2, 100 + lines.length * 16 + 4, INK.amber, 1, 'center');
      this.resultButtons.draw(g, t);
    }
  }

  private drawTitle(g: CanvasRenderingContext2D, t: number): void {
    const info = gameInfo(this.game);
    clear(g);
    frame(g, 4, 4, SCREEN_W - 8, 292, INK.frameDim, 8);
    drawText(g, info.title, SCREEN_W / 2, 16, INK.amber, 3, 'center');
    drawText(g, info.line, SCREEN_W / 2, 44, INK.dim, 1, 'center');
    frame(g, 22, 64, 200, 150, INK.frame, 5);
    info.preview(g, 25, 67, 194, 144, t);
    drawText(g, 'CONTROLS', 240, 66, INK.frame, 1);
    this.core.controls.forEach(([keys, what], i) => {
      drawText(g, keys, 240, 82 + i * 14, INK.white, 1);
      drawText(g, what, 340, 82 + i * 14, INK.text, 1);
    });
    const data = ArcadeScores.get();
    const top = data.tables[this.game][0];
    if (top) drawText(g, this.topLine(`TOP  ${top.initials}  ${grouped(top.score)}${info.unit}`), 240, 200, INK.dim, 1);
    this.titleButtons.draw(g, t);
  }

  key(code: string, down: boolean, repeat: boolean): void {
    if (this.phase === 'title') this.titleButtons.key(code, down, repeat);
    else if (this.phase === 'paused') this.pauseButtons.key(code, down, repeat);
    else if (this.phase === 'result') {
      if (this.app.time - this.resultAt < 0.4) return;
      this.resultButtons.key(code, down, repeat);
    } else this.core.key(code, down, repeat);
  }

  pointer(kind: PointerKind, x: number, y: number): void {
    if (this.phase === 'title') this.titleButtons.pointer(kind, x, y);
    else if (this.phase === 'paused') this.pauseButtons.pointer(kind, x, y);
    else if (this.phase === 'result') this.resultButtons.pointer(kind, x, y);
    else this.core.pointer(kind, x, y);
  }

  escape(): void {
    if (this.phase === 'play') {
      if (this.core.status !== 'playing') return;
      Chip.back();
      this.pause();
    } else this.toMenu();
  }

  blur(): void {
    if (this.phase === 'play' && this.core.status === 'playing') this.pause();
  }

  private pause(): void {
    this.phase = 'paused';
    this.pauseButtons.focus = 0;
    this.core.release?.();
  }
}

function dim(g: CanvasRenderingContext2D): void {
  g.fillStyle = 'rgba(0,4,8,0.62)';
  g.fillRect(0, 0, SCREEN_W, SCREEN_H);
}
