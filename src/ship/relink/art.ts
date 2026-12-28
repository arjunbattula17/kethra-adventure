import { BOARD } from './board';
import type { Cell, SystemKind, WireDef } from './board';
import { mulberry32 } from '../../core/rng';

/**
 * Relink's drawing (DECISIONS D-66): a frame of brushed metal with a screw in each corner, and in it the board: a
 * shallow plate for each cell a wire can take, and a vent over each it cannot. A port is an eight-sided housing with a
 * lamp in the circuit's colour, the same call for both ends of a circuit; a wire is a rubber-sheathed cable in that
 * colour, bent round its corners and clamped down. Whatever is metal is there to say where a wire cannot go or how it
 * is held; the only colours are the circuits'.
 *
 * Sizes are in cells (`g.c`, a cell and the gap beside it), so the board scales as one piece; the gap and the
 * corner radius are fixed in pixels. The panel is painted once per size; the light is from above and a little to the left.
 */

/** The board's colours. The five circuits' own are the board's data (board.ts). */
export const COLOURS = {
  recess: '#0c0f12',
  cell: ['#1b2026', '#20262c'],
  frame: ['#4b5158', '#363b41', '#282c31'],
  vent: ['#353a40', '#272b30'],
  slot: '#07090b',
  refused: '#c23b40',
  label: '#ffffff',
  cursor: '#ffffff',
} as const;

/** Between two cells, and a cell's corner radius (CSS pixels). */
const GAP = 6;
const RADIUS = 8;
/** The metal round the grid, and the strip of the recess showing inside it, in cells. */
export const FRAME = 0.46;
const LIP = 0.13;
/** A port: from its middle to a corner of its housing, to the inner edge of the bevel, the well in it, and the lamp in that. */
const HOUSING = 0.405;
const BEVEL = 0.325;
const WELL = 0.245;
const LAMP = 0.178;
/** A cable: its width, the radius it bends round, and the length of the metal on it. Cells between two clamps on a straight run. */
const CABLE = 0.265;
const BEND = 0.42;
const CLAMP = 0.15;
const CLAMP_EVERY = 3;

export const TAU = Math.PI * 2;
export const FACE = "'Rajdhani', 'Segoe UI', system-ui, sans-serif";

type XY = readonly [number, number];

/** Where things are, in CSS pixels: a cell's pitch and the grid's top left corner. */
export interface Geo {
  c: number;
  gx: number;
  gy: number;
  w: number;
  h: number;
}

export function geometry(cell: number): Geo {
  const m = Math.round(cell * FRAME);
  return { c: cell, gx: m, gy: m, w: BOARD.cols * cell + 2 * m, h: BOARD.rows * cell + 2 * m };
}

export const cellCentre = (g: Geo, cell: Cell): [number, number] => [g.gx + (cell[1] + 0.5) * g.c, g.gy + (cell[0] + 0.5) * g.c];

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A colour pulled toward white, 0 to 1, or toward black, 0 to -1. */
export function shade(hex: string, k: number, alpha = 1): string {
  const [r, g, b] = rgb(hex).map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const grey = (v: number, alpha = 1): string => `rgba(${Math.round(v * 0.94)}, ${Math.round(v * 0.985)}, ${Math.round(v * 1.04)}, ${alpha})`;

// ------------------------------------------------------------------ the panel

/** A rectangle with its corners cut off. */
export function chamfered(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cut: number): void {
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
}

export function down(ctx: CanvasRenderingContext2D, y: number, h: number, colours: readonly string[]): CanvasGradient {
  const fill = ctx.createLinearGradient(0, y, 0, y + h);
  colours.forEach((colour, i) => fill.addColorStop(i / (colours.length - 1), colour));
  return fill;
}

/** The grain of brushed metal, across whatever is clipped. */
function brushed(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, much: number, seed: number): void {
  const rand = mulberry32(seed);
  for (let i = (w * h * much) / 260; i > 0; i--) {
    ctx.fillStyle = rand() < 0.5 ? `rgba(255, 255, 255, ${0.012 + rand() * 0.03})` : `rgba(0, 0, 0, ${0.03 + rand() * 0.08})`;
    const long = 20 + rand() * w * 0.5;
    ctx.fillRect(x + rand() * (w + long) - long, y + rand() * h, long, 1);
  }
}

/** A cap screw let into the metal, with a six-sided socket. */
export function screw(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number): void {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  ctx.arc(x, y, r * 1.28, 0, TAU);
  ctx.fill();
  const face = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  face.addColorStop(0, '#8d959d');
  face.addColorStop(1, '#3a4046');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#0d1013';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) ctx.lineTo(x + r * 0.52 * Math.cos(turn + (i * TAU) / 6), y + r * 0.52 * Math.sin(turn + (i * TAU) / 6));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function cellPath(ctx: CanvasRenderingContext2D, g: Geo, row: number, col: number, inset = 0): void {
  const s = g.c - GAP - 2 * inset;
  ctx.beginPath();
  ctx.roundRect(g.gx + col * g.c + GAP / 2 + inset, g.gy + row * g.c + GAP / 2 + inset, s, s, Math.max(0, RADIUS - inset));
}

/** A cover over a cell no wire can take: raised, with three slots in it. */
function vent(ctx: CanvasRenderingContext2D, g: Geo, row: number, col: number): void {
  const { c } = g;
  const x = g.gx + col * c;
  const y = g.gy + row * c;
  ctx.fillStyle = down(ctx, y, c, COLOURS.vent);
  cellPath(ctx, g, row, col);
  ctx.fill();
  ctx.save();
  ctx.clip();
  brushed(ctx, x, y, c, c, 0.8, row * 31 + col);
  ctx.restore();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = down(ctx, y, c, ['rgba(255, 255, 255, 0.26)', 'rgba(255, 255, 255, 0.05)', 'rgba(0, 0, 0, 0.55)']);
  cellPath(ctx, g, row, col, 0.75);
  ctx.stroke();
  const tall = c * 0.085;
  const wide = c * 0.56;
  for (const at of [-0.2, 0, 0.2]) {
    const sy = y + c * (0.5 + at) - tall / 2;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.beginPath();
    ctx.roundRect(x + (c - wide) / 2, sy + 1.2, wide, tall, tall / 2);
    ctx.fill();
    ctx.fillStyle = COLOURS.slot;
    ctx.beginPath();
    ctx.roundRect(x + (c - wide) / 2, sy, wide, tall, tall / 2);
    ctx.fill();
  }
}

/** Everything that never changes: the frame and its screws, the recess, a plate for each free cell and a vent for each blocked one. */
export function paintPanel(ctx: CanvasRenderingContext2D, g: Geo): void {
  const { c, w, h } = g;
  // The frame, a little in from the canvas's edge for its own shadow.
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = c * 0.12;
  ctx.shadowOffsetY = c * 0.04;
  ctx.fillStyle = down(ctx, 0, h, COLOURS.frame);
  const e = c * 0.05;
  chamfered(ctx, e, e, w - 2 * e, h - 2 * e, c * 0.12);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.clip();
  brushed(ctx, 0, 0, w, h, 1, 11);
  ctx.restore();
  ctx.lineWidth = 2;
  ctx.strokeStyle = down(ctx, 0, h, ['rgba(255, 255, 255, 0.34)', 'rgba(255, 255, 255, 0.07)', 'rgba(0, 0, 0, 0.5)']);
  chamfered(ctx, e + 1, e + 1, w - 2 * e - 2, h - 2 * e - 2, c * 0.12);
  ctx.stroke();

  // The opening in it, its corners cut off to leave metal for the screws, and the recess behind.
  const x = g.gx - c * LIP;
  const y = g.gy - c * LIP;
  const iw = w - 2 * x;
  const ih = h - 2 * y;
  const cut = c * (2 * LIP + 0.02);
  ctx.lineWidth = c * 0.045;
  ctx.strokeStyle = down(ctx, y, ih, ['#15181b', '#2b3035', '#7b838b']);
  chamfered(ctx, x, y, iw, ih, cut);
  ctx.stroke();
  ctx.fillStyle = COLOURS.recess;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // The frame's shadow on it.
  ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
  ctx.shadowBlur = c * 0.16;
  ctx.shadowOffsetY = c * 0.05;
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#000000';
  ctx.stroke();
  ctx.restore();
  for (const [i, [sx, sy]] of ([[0, 0], [1, 0], [0, 1], [1, 1]] as const).entries()) screw(ctx, sx ? w - c * 0.265 : c * 0.265, sy ? h - c * 0.265 : c * 0.265, c * 0.088, 0.3 + i * 0.9);

  const blocked = new Set([...BOARD.junction, ...BOARD.scorched].map(String));
  for (let row = 0; row < BOARD.rows; row++) {
    for (let col = 0; col < BOARD.cols; col++) {
      if (blocked.has(String([row, col]))) {
        vent(ctx, g, row, col);
        continue;
      }
      const top = g.gy + row * c;
      ctx.fillStyle = down(ctx, top, c, COLOURS.cell);
      cellPath(ctx, g, row, col);
      ctx.fill();
      ctx.save();
      ctx.clip();
      brushed(ctx, g.gx + col * c, top, c, c, 0.5, row * 17 + col * 5);
      ctx.restore();
      ctx.lineWidth = 1;
      ctx.strokeStyle = down(ctx, top, c, ['rgba(0, 0, 0, 0.6)', 'rgba(0, 0, 0, 0.1)', 'rgba(255, 255, 255, 0.075)']);
      cellPath(ctx, g, row, col, 0.5);
      ctx.stroke();
    }
  }
}

/** A cell a wire was refused. */
export function paintRefused(ctx: CanvasRenderingContext2D, g: Geo, row: number, col: number): void {
  ctx.fillStyle = shade(COLOURS.refused, 0, 0.82);
  cellPath(ctx, g, row, col);
  ctx.fill();
}

/** A hint's ghost: where one wire could go, thin and dotted. */
export function paintGhost(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef): void {
  ctx.save();
  ctx.strokeStyle = wire.color;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = g.c * 0.09;
  ctx.setLineDash([g.c * 0.01, g.c * 0.2]);
  run(ctx, g, wire.solution.map((cell) => cellCentre(g, cell)));
  ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------------ a cable

/** The line of a cable through its points, bent round its corners. */
function run(ctx: CanvasRenderingContext2D, g: Geo, points: readonly XY[]): void {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    // Half the way to the next cell at the most, and no more than there is of a last piece that is being drawn.
    ctx.arcTo(x, y, nx, ny, Math.min(g.c * BEND, Math.hypot(nx - x, ny - y)));
  }
  ctx.lineTo(...points[points.length - 1]);
}

/** A piece of metal across a cable: `long` along it and `wide` across it, turned the way it runs. */
function band(ctx: CanvasRenderingContext2D, x: number, y: number, along: XY, long: number, wide: number, bright: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(along[1], along[0]));
  // Round, and lit from above whichever way it is turned: the bright line is nearer the side the light is on.
  const lit = along[0] !== 0 ? -Math.sign(along[0]) : Math.sign(along[1]);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.roundRect(-long / 2 - 1.5, -wide / 2 - 1.5, long + 3, wide + 3, 3);
  ctx.fill();
  const steel = ctx.createLinearGradient(0, (-wide / 2) * -lit, 0, (wide / 2) * -lit);
  for (const [at, v] of [[0, 62], [0.2, 128], [0.32, 214], [0.46, 146], [0.78, 74], [1, 34]] as const) steel.addColorStop(at, grey(Math.min(255, v * bright)));
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.roundRect(-long / 2, -wide / 2, long, wide, 2);
  ctx.fill();
  // Its two edges, turned over.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.fillRect(-long / 2, -wide / 2 + 1, 1.2, wide - 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(long / 2 - 1.2, -wide / 2 + 1, 1.2, wide - 2);
  ctx.restore();
}

export interface WireLook {
  joined: boolean;
  /** 0 to 1 and back, once, as the circuit is joined. */
  pulse: number;
}

const towards = (a: XY, b: XY): XY => [Math.sign(Math.round(b[0] - a[0])), Math.sign(Math.round(b[1] - a[1]))];

/** Where a cable is clamped down: on the way out of every bend, and now and then on a straight run. By the edges between cells, counted from its first. */
function clamps(points: readonly XY[], joined: boolean): number[] {
  const last = points.length - 2;
  const at = new Set<number>();
  let since = 0;
  for (let i = 1; i <= last; i++) {
    const [a, b] = [towards(points[i - 1], points[i]), towards(points[i], points[i + 1])];
    const turned = a[0] !== b[0] || a[1] !== b[1];
    since = turned ? CLAMP_EVERY : since + 1;
    if (since < CLAMP_EVERY) continue;
    since = 0;
    // Where it goes into a port there is a collar already: the clamp is on the way in to the bend.
    const k = joined && i === last ? i - 1 : i;
    if (k > 0) at.add(k);
  }
  return [...at];
}

/** A wire through its points: the cable, its clamps, and a collar where it goes into a port. */
export function paintWire(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef, points: readonly XY[], look: WireLook): void {
  if (points.length < 2) return;
  const { c } = g;
  const w = c * (CABLE + 0.03 * look.pulse);
  const stroke = (style: string, width: number, dx = 0, dy = 0) => {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    run(ctx, g, points);
    ctx.stroke();
    ctx.restore();
  };
  // Its shadow on the plates; and with current in it, its light on them.
  stroke('rgba(0, 0, 0, 0.2)', w * 1.42, 0, w * 0.2);
  stroke('rgba(0, 0, 0, 0.32)', w * 1.16, 0, w * 0.16);
  const live = (look.joined ? 0 : -0.24) + 0.3 * look.pulse;
  ctx.save();
  if (look.joined) {
    ctx.shadowColor = shade(wire.color, 0, 0.62 + 0.38 * look.pulse);
    ctx.shadowBlur = c * (0.3 + 0.36 * look.pulse) * ctx.getTransform().a;
  }
  stroke(shade(wire.color, -0.66), w);
  ctx.restore();
  // Round, from the dark of its underside up to a soft sheen along the side the light is on.
  for (const [wide, k, off] of [[0.9, -0.46, 0.025], [0.78, -0.28, 0.05], [0.66, -0.12, 0.075], [0.52, 0, 0.1], [0.36, 0.1, 0.13], [0.22, 0.24, 0.155], [0.1, 0.42, 0.175]] as const) stroke(shade(wire.color, Math.max(-0.9, k + live * (k > 0 ? 1 : 0.7))), w * wide, -w * off * 0.8, -w * off);

  for (const k of clamps(points, look.joined)) {
    const [a, b] = [points[k], points[k + 1]];
    const way = towards(a, b);
    // Only once the cable is past it.
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < c * 0.5) continue;
    band(ctx, a[0] + way[0] * c * 0.5, a[1] + way[1] * c * 0.5, way, c * CLAMP, w * 1.44, 0.86);
  }
  const collar = (from: XY, to: XY) => {
    const way = towards(from, to);
    band(ctx, from[0] + way[0] * c * 0.405, from[1] + way[1] * c * 0.405, way, c * 0.16, w * 1.3, 1);
  };
  collar(points[0], points[1]);
  const [end, before] = [points[points.length - 1], points[points.length - 2]];
  if (look.joined) collar(end, before);
  else {
    // The plug on a loose end.
    const way = towards(before, end);
    band(ctx, end[0] + way[0] * c * 0.05, end[1] + way[1] * c * 0.05, way, c * 0.17, w * 1.16, 1);
  }
}

// ------------------------------------------------------------------ a port

function octagon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) ctx.lineTo(x + r * Math.cos(TAU * ((i + 0.5) / 8)), y + r * Math.sin(TAU * ((i + 0.5) / 8)));
  ctx.closePath();
}

let made: { c: number; ratio: number; canvas: HTMLCanvasElement } | null = null;

/** The housing of a port, without its lamp: painted once for a size, and the same one for every port there is. */
function housing(c: number, ratio: number): HTMLCanvasElement {
  if (made && made.c === c && made.ratio === ratio) return made.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.ceil(c * ratio);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(ratio, ratio);
  const m = c / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = c * 0.07 * ratio;
  ctx.shadowOffsetY = c * 0.03 * ratio;
  ctx.fillStyle = '#0b0d0f';
  octagon(ctx, m, m, c * HOUSING);
  ctx.fill();
  ctx.restore();
  // The bevel, each face as bright as it is turned to the light.
  const [r1, r2] = [c * (HOUSING - 0.012), c * BEVEL];
  for (let i = 0; i < 8; i++) {
    const [a, b] = [TAU * ((i + 0.5) / 8), TAU * ((i + 1.5) / 8)];
    const facing = Math.cos((a + b) / 2) * -0.45 + Math.sin((a + b) / 2) * -0.89;
    ctx.fillStyle = grey(96 + 78 * facing);
    ctx.beginPath();
    ctx.moveTo(m + r1 * Math.cos(a), m + r1 * Math.sin(a));
    ctx.lineTo(m + r1 * Math.cos(b), m + r1 * Math.sin(b));
    ctx.lineTo(m + r2 * Math.cos(b), m + r2 * Math.sin(b));
    ctx.lineTo(m + r2 * Math.cos(a), m + r2 * Math.sin(a));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 10, 12, 0.5)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
  const face = ctx.createLinearGradient(m - r2, m - r2, m + r2, m + r2);
  face.addColorStop(0, '#5a6269');
  face.addColorStop(1, '#2b3035');
  ctx.fillStyle = face;
  octagon(ctx, m, m, r2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8, 10, 12, 0.7)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // The well: dark, its far lip catching the light.
  ctx.fillStyle = '#07090b';
  ctx.beginPath();
  ctx.arc(m, m, c * WELL, 0, TAU);
  ctx.fill();
  const lip = ctx.createLinearGradient(m, m - c * WELL, m, m + c * WELL);
  lip.addColorStop(0, '#15181b');
  lip.addColorStop(1, '#8b939b');
  ctx.strokeStyle = lip;
  ctx.lineWidth = c * 0.022;
  ctx.stroke();
  made = { c, ratio, canvas };
  return canvas;
}

export interface PortLook {
  joined: boolean;
  /** The pointer is on this port or on its partner, or its wire is held. */
  lit: boolean;
  /** 0 to 1: a hint is pointing at it. */
  called: number;
}

/** One end of a circuit. Both ends come through here with the same look, so they cannot differ. */
export function paintPort(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef, cell: Cell, look: PortLook): void {
  const { c } = g;
  const [x, y] = cellCentre(g, cell);
  const up = look.lit ? 1 : look.called;
  ctx.drawImage(housing(c, ctx.getTransform().a), x - c / 2, y - c / 2, c, c);
  // The lamp: a ring in it brighter than the rest.
  const r = c * (LAMP + 0.014 * up);
  const disc = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, k] of [[0, 0.2], [0.4, 0.04], [0.5, 0.06], [0.6, 0.42], [0.74, 0.3], [0.84, 0], [0.93, -0.16], [1, -0.5]] as const) disc.addColorStop(at, shade(wire.color, k + (k > -0.3 ? 0.3 * up : 0)));
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  // Its light, on the metal round it and not on itself: that would wash its colour out.
  const far = c * (0.4 + 0.12 * up);
  const much = 0.3 + (look.joined ? 0.14 : 0) + 0.4 * up;
  const light = ctx.createRadialGradient(x, y, r, x, y, far);
  light.addColorStop(0, shade(wire.color, 0, much));
  light.addColorStop(0.38, shade(wire.color, 0, much * 0.34));
  light.addColorStop(1, shade(wire.color, 0, 0));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(x, y, far, 0, TAU);
  ctx.arc(x, y, r, 0, TAU, true);
  ctx.fill();
  ctx.restore();
}

/** A port's one word, on a tag across the foot of its housing, over any wire that leaves that way. */
export function paintLabel(ctx: CanvasRenderingContext2D, g: Geo, cell: Cell, text: string): void {
  const [x, y] = cellCentre(g, cell);
  const px = Math.max(9.5, Math.min(16, g.c * 0.152));
  const tall = px * 1.22;
  ctx.save();
  ctx.font = `700 ${px}px ${FACE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = `${px * 0.05}px`;
  const wide = ctx.measureText(text).width + px * 0.8;
  const top = y + g.c / 2 - GAP / 2 - tall - 1;
  ctx.fillStyle = 'rgba(9, 11, 14, 0.92)';
  ctx.strokeStyle = 'rgba(150, 160, 170, 0.34)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x - wide / 2, top, wide, tall, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLOURS.label;
  ctx.fillText(text, x + px * 0.025, top + tall * 0.54);
  ctx.restore();
}

/** The keyboard's cursor: a line round a cell, in the colour of the wire it carries. */
export function paintCursor(ctx: CanvasRenderingContext2D, g: Geo, cell: Cell, colour: string | null): void {
  ctx.save();
  ctx.strokeStyle = colour ?? COLOURS.cursor;
  ctx.lineWidth = colour ? 3 : 2;
  cellPath(ctx, g, cell[0], cell[1]);
  ctx.stroke();
  ctx.restore();
}

export type Labels = Record<SystemKind, string>;
