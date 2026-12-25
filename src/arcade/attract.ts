import { SCREEN_W, SCREEN_H, INK } from './screenSpec';
import { drawText } from './pixelFont';
import { bars, clear, crt, frame, scanlines, scoreTable } from './draw';
import { GAMES, gameInfo } from './games';
import type { GameId } from './scoreRules';
import type { ArcadeData } from './scoreRules';

/**
 * The cabinet's attract mode (DECISIONS D-55): what the screen shows while nobody plays. A slow title,
 * then each game's name and moving picture, and the high-score tables, PERIMETER's twice a round, so
 * a curious player can read SVL's 02:09 without playing. Painted at most ten times a second, and only
 * while the cabinet is in view (ArcadeHost).
 */
type Slide = 'title' | { game: GameId } | { scores: GameId };
const SLIDES: Slide[] = ['title', { game: 'perimeter' }, { scores: 'perimeter' }, { game: 'hullBreaker' }, { scores: 'hullBreaker' }, 'title', { game: 'cargoShift' }, { scores: 'cargoShift' }, { scores: 'perimeter' }];
export const SLIDE_SECONDS = 4.5;
/** A slide comes up out of black over this long. */
const RISE_SECONDS = 0.25;

/** Which slide shows at time t (seconds since the attract mode began). */
export function attractSlide(t: number): number {
  return Math.floor(t / SLIDE_SECONDS) % SLIDES.length;
}

/** The slide at time t if nothing on it moves any more (a score table, once it is up), by its place in the round; else -1. */
export function attractStill(t: number): number {
  const slide = SLIDES[attractSlide(t)];
  return typeof slide === 'object' && 'scores' in slide && t % SLIDE_SECONDS >= RISE_SECONDS ? attractSlide(t) : -1;
}

/** Paints the attract mode at time `t`; `boot` is seconds since power came on (the tube switching on). */
export function paintAttract(g: CanvasRenderingContext2D, t: number, data: ArcadeData, boot = Infinity): void {
  g.imageSmoothingEnabled = false;
  clear(g);
  const slide = SLIDES[attractSlide(t)];
  const local = t % SLIDE_SECONDS;
  frame(g, 6, 6, SCREEN_W - 12, SCREEN_H - 12, INK.frameDim, 8);
  if (slide === 'title') {
    // The name, rising out of the dark, a glint running across it.
    const y = 92;
    drawText(g, 'OFF-WATCH', SCREEN_W / 2, y, INK.frame, 6, 'center');
    const glint = ((local * 0.45) % 1.4) * SCREEN_W - 60;
    g.save();
    g.beginPath();
    g.rect(glint, y, 18, 42);
    g.clip();
    drawText(g, 'OFF-WATCH', SCREEN_W / 2, y, INK.white, 6, 'center');
    g.restore();
    bars(g, 60, y + 16, -1);
    bars(g, SCREEN_W - 60, y + 16, 1);
    drawText(g, 'CREW RECREATION SYSTEM · ARK LTD', SCREEN_W / 2, y + 60, INK.dim, 1, 'center');
    drawText(g, 'PERIMETER   ·   HULL BREAKER   ·   CARGO SHIFT', SCREEN_W / 2, y + 92, INK.text, 1, 'center');
    if (Math.floor(local * 1.5) % 2 === 0) drawText(g, 'SWIPE CREW ID TO PLAY', SCREEN_W / 2, 232, INK.amber, 2, 'center');
  } else if ('game' in slide) {
    const info = gameInfo(slide.game);
    drawText(g, info.title, SCREEN_W / 2, 30, INK.amber, 3, 'center');
    frame(g, 120, 72, 240, 150, INK.frame, 6);
    info.preview(g, 124, 76, 232, 142, t);
    drawText(g, info.line, SCREEN_W / 2, 240, INK.text, 1, 'center');
    drawText(g, `${GAMES.findIndex((x) => x.id === slide.game) + 1} OF 3`, SCREEN_W / 2, 262, INK.dim, 1, 'center');
  } else {
    const info = gameInfo(slide.scores);
    drawText(g, 'HIGH SCORES', SCREEN_W / 2, 24, INK.frame, 3, 'center');
    scoreTable(g, info.title, data.tables[slide.scores], 70, 70, 340, info.unit);
  }
  // A slide comes up out of black, quickly.
  if (local < RISE_SECONDS) {
    g.fillStyle = `rgba(0,0,0,${1 - local / RISE_SECONDS})`;
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
  }
  scanlines(g);
  if (boot < 0.7) crt(g, boot / 0.7, true);
}
