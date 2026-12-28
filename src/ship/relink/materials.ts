import { mulberry32 } from '../../core/rng';
import { FACE, down, shade } from './art';

/**
 * What Relink's cabinet is made of (cabinetArt.ts, doorArt.ts): worn steel, light and the want of it, rubber cable, and
 * words, printed and in somebody's hand.
 */

export type Ctx = CanvasRenderingContext2D;

let grain: HTMLCanvasElement | null = null;
/** Brushed steel, and what years of hands and tools have done to it: a tile, to lay over anything flat. */
function grainTile(): HTMLCanvasElement {
  if (grain) return grain;
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const rand = mulberry32(0x5eed);
  for (let i = 0; i < 560; i++) {
    g.fillStyle = rand() < 0.5 ? `rgba(255, 255, 255, ${0.008 + rand() * 0.024})` : `rgba(0, 0, 0, ${0.03 + rand() * 0.07})`;
    const long = 40 + rand() * 280;
    const x = rand() * W;
    const y = Math.floor(rand() * H);
    for (const at of [x, x - W]) g.fillRect(at, y, long, 1);
  }
  for (let i = 0; i < 240; i++) {
    g.fillStyle = rand() < 0.75 ? `rgba(0, 0, 0, ${0.08 + rand() * 0.2})` : `rgba(255, 240, 220, ${0.02 + rand() * 0.05})`;
    const s = 0.5 + rand() * 1.4;
    g.fillRect(rand() * W, rand() * H, s, s);
  }
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x = 30 + rand() * (W - 90);
    const y = 20 + rand() * (H - 40);
    const a = (rand() - 0.5) * 1.6;
    const long = 10 + rand() * 40;
    g.strokeStyle = `rgba(255, 255, 255, ${0.03 + rand() * 0.05})`;
    g.lineWidth = 0.5 + rand() * 0.5;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long);
    g.stroke();
  }
  return (grain = canvas);
}

/** Steel in whatever path is up: a coat of colour, top to bottom, and its grain. */
export function steel(ctx: Ctx, y: number, h: number, colours: readonly string[], rule: CanvasFillRule = 'nonzero'): void {
  ctx.fillStyle = down(ctx, y, h, colours);
  ctx.fill(rule);
  ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat')!;
  ctx.fill(rule);
}

/** Light, or the want of it: a soft spot of a colour ("r, g, b"), as wide and as tall as asked. */
export function spot(ctx: Ctx, x: number, y: number, rx: number, ry: number, colour: string, much: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [at, k] of [[0, 1], [0.25, 0.78], [0.5, 0.42], [0.75, 0.13], [1, 0]] as const) g.addColorStop(at, `rgba(${colour}, ${(much * k).toFixed(4)})`);
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}
export const COOL = '150, 208, 244';
export const AMBER = '255, 158, 66';
export const BLACK = '4, 4, 5';

/** A cable along a path: rubber in a dull colour, round, lit from above and a little to the left. */
export function cable(ctx: Ctx, path: Path2D, wide: number, colour: string, lit = 1): void {
  const stroke = (style: string, width: number, dx = 0, dy = 0) => {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke(path);
    ctx.restore();
  };
  stroke('rgba(0, 0, 0, 0.34)', wide * 1.14, wide * 0.16, wide * 0.3);
  stroke(shade(colour, -0.72), wide);
  for (const [width, k, off] of [[0.8, -0.45, 0.04], [0.6, -0.2, 0.09], [0.36, 0.02 * lit, 0.14], [0.14, 0.2 * lit, 0.19]] as const) stroke(shade(colour, k), wide * width, -wide * off, -wide * off * 0.7);
}

export const words = (ctx: Ctx, text: string, x: number, y: number, px: number, colour: string, opts: { align?: CanvasTextAlign; space?: number; most?: number } = {}): void => {
  ctx.font = `700 ${px}px ${FACE}`;
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = `${px * (opts.space ?? 0.04)}px`;
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y, opts.most);
  ctx.letterSpacing = '0px';
};

/** Words in somebody's hand: each letter leaning and riding its own way. */
export function written(ctx: Ctx, text: string, x: number, y: number, px: number, colour: string, seed: number): number {
  const rand = mulberry32(seed);
  ctx.font = `italic 400 ${px}px 'Atkinson Hyperlegible', 'Segoe Print', cursive`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = colour;
  for (const letter of text) {
    const k = rand() - 0.5;
    ctx.save();
    ctx.translate(x, y + k * px * 0.12);
    ctx.rotate(k * 0.16 - 0.03);
    ctx.fillText(letter, 0, 0);
    ctx.restore();
    x += ctx.measureText(letter).width * (0.97 + k * 0.06);
  }
  return x;
}
