import { PAINT_CONTEXT } from '../core/paintCanvas';

/**
 * The cabinet's lettering: a 5 x 7 bitmap face drawn in code (DECISIONS D-55), so the screen is
 * crisp at any size and needs no font file. Each glyph is seven rows of five bits, written as
 * fourteen hex digits; lower case is drawn as upper case. A white sheet of every glyph is made once,
 * and a tinted copy per colour on first use, so a line of text is one drawImage per letter.
 */
const GLYPHS: Record<string, string> = {
  A: '0e11111f111111', B: '1e11111e11111e', C: '0e11101010110e', D: '1e11111111111e', E: '1f10101e10101f',
  F: '1f10101e101010', G: '0e11101711110f', H: '1111111f111111', I: '0e04040404040e', J: '0702020202120c',
  K: '11121418141211', L: '1010101010101f', M: '111b1515111111', N: '11111915131111', O: '0e11111111110e',
  P: '1e11111e101010', Q: '0e11111115120d', R: '1e11111e141211', S: '0f10100e01011e', T: '1f040404040404',
  U: '1111111111110e', V: '11111111110a04', W: '1111111515150a', X: '11110a040a1111', Y: '11110a04040404',
  Z: '1f01020408101f',
  '0': '0e11131519110e', '1': '040c040404040e', '2': '0e11010204081f', '3': '1f02040201110e', '4': '02060a121f0202',
  '5': '1f101e0101110e', '6': '0608101e11110e', '7': '1f010204080808', '8': '0e11110e11110e', '9': '0e11110f01020c',
  ' ': '00000000000000', '.': '00000000000c0c', ',': '000000000c0408', ':': '000c0c000c0c00', '-': '0000001f000000',
  '!': '04040404040004', '?': '0e110102040004', '/': '01010204081010', "'": '04040800000000', '·': '00000004000000',
  '>': '08040201020408', '<': '02040810080402', '+': '0004041f040400', '(': '02040808080402', ')': '08040202020408',
  '#': '0a0a1f0a1f0a0a', '%': '18190204081303', '*': '0004150e150400', '=': '00001f001f0000', '_': '0000000000001f',
  '←': '0004081f080400', '→': '0004021f020400', '↑': '040e1504040400', '↓': '00040404150e04',
  '★': '040e1f0e0a1100', '☆': '040a1b0a0a1100', '×': '00110a040a1100', '"': '0a0a0000000000',
};

export const GLYPH_W = 5;
export const GLYPH_H = 7;
/** Advance per letter at scale 1: the glyph and one pixel of space. */
export const ADVANCE = 6;

const ORDER = Object.keys(GLYPHS);
const INDEX = new Map(ORDER.map((ch, i) => [ch, i]));
let white: HTMLCanvasElement | null = null;
const tinted = new Map<string, HTMLCanvasElement>();

function sheet(): HTMLCanvasElement {
  if (white) return white;
  white = document.createElement('canvas');
  white.width = ORDER.length * ADVANCE;
  white.height = GLYPH_H;
  // In ordinary memory, as the screen it is drawn on is.
  const g = white.getContext('2d', PAINT_CONTEXT)!;
  g.fillStyle = '#fff';
  ORDER.forEach((ch, i) => {
    const hex = GLYPHS[ch];
    for (let row = 0; row < GLYPH_H; row++) {
      const bits = parseInt(hex.slice(row * 2, row * 2 + 2), 16);
      for (let col = 0; col < GLYPH_W; col++) if (bits & (1 << (GLYPH_W - 1 - col))) g.fillRect(i * ADVANCE + col, row, 1, 1);
    }
  });
  return white;
}

function tint(color: string): HTMLCanvasElement {
  let c = tinted.get(color);
  if (c) return c;
  const base = sheet();
  c = document.createElement('canvas');
  c.width = base.width;
  c.height = base.height;
  const g = c.getContext('2d', PAINT_CONTEXT)!;
  g.drawImage(base, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  tinted.set(color, c);
  return c;
}

/** The width in pixels of `text` at `scale`, with `gap` pixels between letters (one font pixel by default). */
export function textWidth(text: string, scale = 1, gap = scale): number {
  return text.length ? text.length * (GLYPH_W * scale + gap) - gap : 0;
}

/**
 * Draws `text` (a tighter `gap` fits a long title in) with its top-left at (x, y), or centred on x (`align` 'center') or ending at x
 * ('right'). Coordinates are rounded to whole pixels.
 */
export function drawText(g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, scale = 1, align: 'left' | 'center' | 'right' = 'left', gap = scale): void {
  const src = tint(color);
  const w = textWidth(text, scale, gap);
  let cx = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const cy = Math.round(y);
  for (let i = 0; i < text.length; i++) {
    let ch = text[i];
    let at = INDEX.get(ch);
    if (at === undefined) {
      ch = ch.toUpperCase();
      at = INDEX.get(ch) ?? INDEX.get('?')!;
    }
    if (ch !== ' ') g.drawImage(src, at * ADVANCE, 0, GLYPH_W, GLYPH_H, cx, cy, GLYPH_W * scale, GLYPH_H * scale);
    cx += GLYPH_W * scale + gap;
  }
}
