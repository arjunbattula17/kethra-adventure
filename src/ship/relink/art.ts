import { BOARD } from './board';
import type { Cell, SystemKind, WireDef } from './board';

/**
 * Relink's drawing (DECISIONS D-64): identical rounded cells on one flat ground, a round port at each end
 * of a circuit, and thick wires in the circuit's colour. Nothing on the board is there to look at: a cell is
 * either free or hatched, a port is a port, and the two ends of a circuit are drawn by the same call.
 *
 * Sizes are in cells (`g.c`, a cell and the gap beside it), so the board scales as one piece; the gap and the
 * corner radius are fixed in pixels.
 */

/** The board's colours. The five circuits' own are the board's data (board.ts). */
export const COLOURS = {
  ground: '#0e1217',
  cell: '#1a2129',
  blocked: '#0b0e12',
  hatch: 'rgba(255, 255, 255, 0.07)',
  refused: '#c23b40',
  label: '#ffffff',
  cursor: '#ffffff',
} as const;

/** Between two cells, a cell's corner radius, and the room left round the grid for a glow at its edge (CSS pixels). */
const GAP = 6;
const RADIUS = 8;
export const MARGIN = 14;
/** A wire's width, a port's ring and its centre, in cells. */
const WIRE = 0.6;
const RING = 0.265;
const RING_LINE = 0.06;
const CORE = 0.125;
/** Hovered, a port's centre grows to this. */
const CORE_HOVER = 0.17;

const FACE = "'Rajdhani', 'Segoe UI', system-ui, sans-serif";

/** Where things are, in CSS pixels: a cell's pitch and the grid's top left corner. */
export interface Geo {
  c: number;
  gx: number;
  gy: number;
  w: number;
  h: number;
}

export function geometry(cell: number): Geo {
  return { c: cell, gx: MARGIN, gy: MARGIN, w: BOARD.cols * cell + 2 * MARGIN, h: BOARD.rows * cell + 2 * MARGIN };
}

export const cellCentre = (g: Geo, cell: Cell): [number, number] => [g.gx + (cell[1] + 0.5) * g.c, g.gy + (cell[0] + 0.5) * g.c];

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A colour pulled toward white, 0 to 1. */
function lighter(hex: string, k: number): string {
  return `rgb(${rgb(hex).map((v) => Math.round(v + (255 - v) * k)).join(', ')})`;
}

function cellPath(ctx: CanvasRenderingContext2D, g: Geo, row: number, col: number): void {
  const s = g.c - GAP;
  ctx.beginPath();
  ctx.roundRect(g.gx + col * g.c + GAP / 2, g.gy + row * g.c + GAP / 2, s, s, RADIUS);
}

/** The cells: every free one alike, every blocked one alike. */
export function paintCells(ctx: CanvasRenderingContext2D, g: Geo): void {
  const blocked = new Set([...BOARD.junction, ...BOARD.scorched].map(String));
  for (let row = 0; row < BOARD.rows; row++) {
    for (let col = 0; col < BOARD.cols; col++) {
      const shut = blocked.has(String([row, col]));
      ctx.fillStyle = shut ? COLOURS.blocked : COLOURS.cell;
      cellPath(ctx, g, row, col);
      ctx.fill();
      if (!shut) continue;
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = COLOURS.hatch;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const x = g.gx + col * g.c;
      const y = g.gy + row * g.c;
      for (let d = 9; d < g.c * 2; d += 9) {
        ctx.moveTo(x + d, y);
        ctx.lineTo(x + d - g.c, y + g.c);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
}

/** A cell a wire was refused. */
export function paintRefused(ctx: CanvasRenderingContext2D, g: Geo, row: number, col: number): void {
  ctx.fillStyle = COLOURS.refused;
  cellPath(ctx, g, row, col);
  ctx.fill();
}

/** A hint's ghost: where one wire could go, thin and dotted. */
export function paintGhost(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef): void {
  ctx.save();
  ctx.strokeStyle = wire.color;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = g.c * 0.09;
  ctx.setLineDash([g.c * 0.01, g.c * 0.2]);
  ctx.beginPath();
  wire.solution.forEach((cell, i) => (i ? ctx.lineTo(...cellCentre(g, cell)) : ctx.moveTo(...cellCentre(g, cell))));
  ctx.stroke();
  ctx.restore();
}

export interface WireLook {
  joined: boolean;
  /** 0 to 1 and back, once, as the circuit is joined. */
  pulse: number;
}

/** A wire through its points. */
export function paintWire(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef, points: readonly [number, number][], look: WireLook): void {
  if (points.length < 2) return;
  ctx.save();
  ctx.strokeStyle = look.pulse > 0 ? lighter(wire.color, 0.45 * look.pulse) : wire.color;
  ctx.lineWidth = g.c * (WIRE + 0.07 * look.pulse);
  if (look.joined) {
    ctx.shadowColor = wire.color;
    ctx.shadowBlur = g.c * (0.24 + 0.4 * look.pulse);
  } else ctx.globalAlpha = 0.82;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.restore();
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
  ctx.save();
  ctx.fillStyle = COLOURS.ground;
  ctx.beginPath();
  ctx.arc(x, y, c * (RING + RING_LINE / 2), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = up > 0 ? lighter(wire.color, 0.35 * up) : wire.color;
  if (up > 0 || look.joined) {
    ctx.shadowColor = wire.color;
    ctx.shadowBlur = c * (look.joined ? 0.24 : 0) + c * 0.26 * up;
  }
  ctx.lineWidth = c * (RING_LINE + 0.02 * up);
  ctx.beginPath();
  ctx.arc(x, y, c * RING, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, c * (look.joined ? CORE_HOVER : CORE + (CORE_HOVER - CORE) * up), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A port's one word, under it, over any wire that leaves that way. */
export function paintLabel(ctx: CanvasRenderingContext2D, g: Geo, cell: Cell, text: string): void {
  const [x, y] = cellCentre(g, cell);
  const px = Math.max(10, Math.min(15, g.c * 0.17));
  ctx.save();
  ctx.font = `700 ${px}px ${FACE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = '0.4px';
  const at = y + g.c / 2 - GAP / 2 - px * 0.22;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(14, 18, 23, 0.85)';
  ctx.strokeText(text, x, at);
  ctx.fillStyle = COLOURS.label;
  ctx.fillText(text, x, at);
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
