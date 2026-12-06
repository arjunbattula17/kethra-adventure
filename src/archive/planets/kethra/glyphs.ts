/**
 * The Kindling's four signs, as outlines in a 100 x 100 box. The world carves them (canvas textures
 * on lamps, pavers and stations) and the task panels draw them (SVG), from the same paths, so a sign
 * met on the road is the sign met in a panel. Each sign has its own colour and is never told apart
 * by colour alone (docs/DESIGN.md, palette).
 */
export type Glyph = 'wave' | 'sun' | 'leaf' | 'ring';

export const GLYPHS: Glyph[] = ['wave', 'sun', 'leaf', 'ring'];

export const GLYPH_COLOUR: Record<Glyph, { hex: number; css: string; name: string }> = {
  wave: { hex: 0x6fb6ff, css: '#6fb6ff', name: 'azure' },
  sun: { hex: 0xf0c24a, css: '#f0c24a', name: 'gold' },
  leaf: { hex: 0x7ed48a, css: '#7ed48a', name: 'verdant' },
  ring: { hex: 0xd6e6ea, css: '#d6e6ea', name: 'pale' },
};

function wavePath(): string {
  const rows: string[] = [];
  for (const y of [32, 50, 68]) {
    let d = `M 14 ${y}`;
    for (let i = 1; i <= 24; i++) {
      const x = 14 + (i / 24) * 72;
      d += ` L ${x.toFixed(1)} ${(y - Math.sin((i / 24) * Math.PI * 2) * 7).toFixed(1)}`;
    }
    rows.push(d);
  }
  return rows.join(' ');
}

function sunPath(): string {
  let d = 'M 66 50 A 16 16 0 1 1 34 50 A 16 16 0 1 1 66 50';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    d += ` M ${(50 + Math.cos(a) * 25).toFixed(1)} ${(50 + Math.sin(a) * 25).toFixed(1)} L ${(50 + Math.cos(a) * 38).toFixed(1)} ${(50 + Math.sin(a) * 38).toFixed(1)}`;
  }
  return d;
}

/** Stroked, never filled: draw each with a round-capped line about 7 units wide. */
export const GLYPH_PATH: Record<Glyph, string> = {
  wave: wavePath(),
  sun: sunPath(),
  leaf: 'M 50 88 L 50 14 M 50 68 L 28 52 M 50 68 L 72 52 M 50 50 L 24 30 M 50 50 L 76 30 M 50 32 L 34 18 M 50 32 L 66 18',
  ring: 'M 84 50 A 34 34 0 1 1 16 50 A 34 34 0 1 1 84 50 M 64 50 A 14 14 0 1 1 36 50 A 14 14 0 1 1 64 50',
};

/** Strokes a sign on a canvas, centred on (cx, cy) and `size` across. */
export function strokeGlyph(ctx: CanvasRenderingContext2D, glyph: Glyph, cx: number, cy: number, size: number, width = 7): void {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 100, size / 100);
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(GLYPH_PATH[glyph]));
  ctx.restore();
}
