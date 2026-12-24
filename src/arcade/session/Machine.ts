import { SCREEN_W } from '../screenSpec';
import { scanlines } from '../draw';
import { Chip } from './chip';
import type { App, PointerKind, Screen } from './ui';
import { Menu } from './Menu';
import { GameShell } from './GameShell';
import type { GameId } from '../scoreRules';

/** A new page slides in over this long (the brief's §4: 300 ms). */
const SLIDE = 0.3;

/**
 * The arcade's screen: which page is up (the menu, a game, the high scores), the slide from one to
 * the next, and where keys and the mouse go. Draws everything into the one 480 x 300 canvas.
 */
export class Machine implements App {
  time = 0;
  private current: Screen;
  private leaving: Screen | null = null;
  private slide = 1;
  private dir: 1 | -1 = 1;
  private readonly home: Menu;
  /** Each game keeps its page (its best, its CARGO SHIFT level) while the arcade is up. */
  private readonly games = new Map<GameId, GameShell>();

  private readonly onExit: () => void;

  constructor(onExit: () => void) {
    this.onExit = onExit;
    this.home = new Menu(this);
    this.current = this.home;
  }

  /** The page now up (the test tools read its name). */
  get screen(): Screen {
    return this.current;
  }

  open(next: Screen, dir: 1 | -1 = 1): void {
    if (next === this.current) return;
    this.leaving = this.current;
    this.current = next;
    this.dir = dir;
    this.slide = 0;
  }

  menu(): void {
    this.open(this.home, -1);
  }

  exit(): void {
    this.onExit();
  }

  play(game: GameId): void {
    let shell = this.games.get(game);
    if (!shell) {
      shell = new GameShell(this, game);
      this.games.set(game, shell);
    }
    shell.toTitle();
    this.open(shell, 1);
  }

  update(dt: number): void {
    this.time += dt;
    if (this.slide < 1) {
      this.slide = Math.min(1, this.slide + dt / SLIDE);
      if (this.slide >= 1) this.leaving = null;
    }
    this.current.update(dt);
    Chip.music(this.current.tune);
  }

  draw(g: CanvasRenderingContext2D): void {
    g.imageSmoothingEnabled = false;
    if (this.leaving) {
      const k = this.slide;
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const off = Math.round(e * SCREEN_W) * this.dir;
      g.save();
      g.translate(-off, 0);
      this.leaving.draw(g, this.time);
      g.restore();
      g.save();
      g.translate(this.dir * SCREEN_W - off, 0);
      this.current.draw(g, this.time);
      g.restore();
    } else this.current.draw(g, this.time);
    scanlines(g);
  }

  key(code: string, down: boolean, repeat: boolean): void {
    if (code === 'Escape') {
      if (down && !repeat) this.current.escape();
      return;
    }
    this.current.key(code, down, repeat);
  }

  pointer(kind: PointerKind, x: number, y: number): void {
    // Mid-slide the page coming in is not yet where its buttons are drawn.
    if (this.leaving && kind !== 'move') return;
    this.current.pointer(kind, x, y);
  }

  blur(): void {
    this.current.blur?.();
  }

  stop(): void {
    Chip.music(null);
  }
}
