import { PAINT_CONTEXT } from '../core/paintCanvas';
import { SCREEN_W, SCREEN_H, INK } from './screenSpec';
import { drawText, textWidth } from './pixelFont';
import type { ScoreEntry } from './scoreRules';
import { grouped, RANKS } from './text';

/**
 * The cabinet screen's drawing kit (DECISIONS D-55): whole-pixel lines and frames in the cyan neon
 * the cabinet is lit in, the scanlines, the high-score table. Shared by the attract mode, which is
 * always loaded, and the arcade itself, which loads on first use.
 */

export function clear(g: CanvasRenderingContext2D, color: string = INK.bg): void {
  g.fillStyle = color;
  g.fillRect(0, 0, SCREEN_W, SCREEN_H);
}

export function rect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/**
 * A 1-pixel frame with its corners cut at 45 degrees by `cut` pixels, and a faint second line just
 * outside it as the neon's glow.
 */
export function frame(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, cut = 5, glow: string | null = INK.frameFaint): void {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  const edge = (c: string, o: number) => {
    g.fillStyle = c;
    const k = cut + (o > 0 ? 0 : 0);
    g.fillRect(x + k - o, y - o, w - 2 * k + 2 * o, 1);
    g.fillRect(x + k - o, y + h - 1 + o, w - 2 * k + 2 * o, 1);
    g.fillRect(x - o, y + k - o, 1, h - 2 * k + 2 * o);
    g.fillRect(x + w - 1 + o, y + k - o, 1, h - 2 * k + 2 * o);
    for (let i = 0; i < k; i++) {
      g.fillRect(x + k - i - 1 - o, y + i + 1 - o, 1, 1);
      g.fillRect(x + w - k + i + o, y + i + 1 - o, 1, 1);
      g.fillRect(x + k - i - 1 - o, y + h - 2 - i + o, 1, 1);
      g.fillRect(x + w - k + i + o, y + h - 2 - i + o, 1, 1);
    }
  };
  if (glow) edge(glow, 1);
  edge(color, 0);
}

/** A filled panel inside a frame. */
export function panel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, border: string, fill: string = INK.panel, cut = 5): void {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(x + cut, y);
  g.lineTo(x + w - cut, y);
  g.lineTo(x + w, y + cut);
  g.lineTo(x + w, y + h - cut);
  g.lineTo(x + w - cut, y + h);
  g.lineTo(x + cut, y + h);
  g.lineTo(x, y + h - cut);
  g.lineTo(x, y + cut);
  g.closePath();
  g.fill();
  frame(g, x, y, w, h, border, cut);
}

/** Three bars stepping down beside a heading, as the marquee carries them. */
export function bars(g: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1, color: string = INK.frame): void {
  g.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const w = 34 - i * 8;
    g.fillRect(dir > 0 ? x + i * 8 : x - w - i * 8, y + i * 4, w, 2);
  }
}

let lines: HTMLCanvasElement | null = null;
/** Every other row darkened a little: the tube's scanlines, drawn last over everything. */
export function scanlines(g: CanvasRenderingContext2D, alpha = 0.18): void {
  if (!lines) {
    lines = document.createElement('canvas');
    lines.width = SCREEN_W;
    lines.height = SCREEN_H;
    const l = lines.getContext('2d', PAINT_CONTEXT)!;
    l.fillStyle = '#000';
    for (let y = 1; y < SCREEN_H; y += 2) l.fillRect(0, y, SCREEN_W, 1);
  }
  g.globalAlpha = alpha;
  g.drawImage(lines, 0, 0);
  g.globalAlpha = 1;
}

/** The arcade's heading: OFF-WATCH with its bars, and the line under it. */
export function header(g: CanvasRenderingContext2D, title: string, sub: string, y = 10): void {
  const w = textWidth(title, 3);
  drawText(g, title, SCREEN_W / 2, y, INK.frame, 3, 'center');
  bars(g, SCREEN_W / 2 - w / 2 - 10, y + 6, -1);
  bars(g, SCREEN_W / 2 + w / 2 + 10, y + 6, 1);
  if (sub) drawText(g, sub, SCREEN_W / 2, y + 28, INK.dim, 1, 'center');
}

/**
 * A game's top five: rank, initials, score, when. `mark` highlights one row (a score just set),
 * blinking with `t`.
 */
export function scoreTable(g: CanvasRenderingContext2D, title: string, entries: ScoreEntry[], x: number, y: number, w: number, unit = '', mark = -1, t = 0): void {
  drawText(g, title, x + w / 2, y, INK.amber, 2, 'center');
  const top = y + 26;
  rect(g, x, top - 6, w, 1, INK.frameDim);
  for (let i = 0; i < 5; i++) {
    const e = entries[i];
    const ry = top + i * 20;
    const on = i === mark && Math.floor(t * 3) % 2 === 0;
    const ink = on ? INK.white : i === 0 ? INK.frame : INK.text;
    drawText(g, RANKS[i], x + 8, ry, INK.dim, 2);
    if (!e) {
      drawText(g, '---', x + 44, ry, INK.frameDim, 2);
      continue;
    }
    drawText(g, e.initials, x + 44, ry, ink, 2);
    const right = x + w - 112;
    drawText(g, grouped(e.score), unit ? right - textWidth(unit, 2) : right, ry, ink, 2, 'right');
    if (unit) drawText(g, unit, right, ry, ink, 2, 'right');
    drawText(g, e.when, x + w - 8, ry + 4, on ? INK.white : INK.dim, 1, 'right');
  }
  rect(g, x, top + 5 * 20 - 2, w, 1, INK.frameDim);
}

/**
 * The tube switching on or off, drawn over whatever the screen shows. `k` runs 0 to 1. On: a dot
 * that stretches into a bright line, then the picture opening out of the line. Off: the reverse, the
 * picture squeezed to a line and the line to a dot that fades.
 */
export function crt(g: CanvasRenderingContext2D, k: number, on: boolean): void {
  const p = Math.max(0, Math.min(1, on ? k : 1 - k));
  const W = SCREEN_W;
  const H = SCREEN_H;
  if (p >= 1) return;
  const lineEnd = 0.35;
  if (p < lineEnd) {
    // A line only, widening from a dot.
    const u = p / lineEnd;
    clear(g, '#000');
    const lw = Math.max(2, Math.round(W * u * u));
    g.fillStyle = `rgba(214,252,255,${0.35 + 0.65 * Math.min(1, u * 2)})`;
    g.fillRect(Math.round((W - lw) / 2), H / 2 - 1, lw, 2);
    return;
  }
  // The picture through a band that opens from the line.
  const u = (p - lineEnd) / (1 - lineEnd);
  const band = Math.max(2, Math.round(H * (1 - Math.pow(1 - u, 3))));
  const top = Math.round((H - band) / 2);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, top);
  g.fillRect(0, top + band, W, H - top - band);
  g.fillStyle = `rgba(214,252,255,${0.5 * (1 - u)})`;
  g.fillRect(0, top, W, band);
}
