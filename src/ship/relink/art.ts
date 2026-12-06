import { BOARD } from './board';
import type { Cell, SystemKind, WireDef, WireId, WireSymbol } from './board';
import { mulberry32 } from '../../core/rng';

/**
 * Relink's drawing: the cabin power bus as a blueprint of the cabin, every piece of hardware drawn
 * in code. The board's grid sits in the middle; the systems it powers stand round it in the margins,
 * on the cabin's walls, each with a stencilled plate: the navigation console's screens above, the
 * radio and the lights on the port wall, the air plant on the starboard wall, the two aft doors
 * below. The junction is a steel plate across its two cells, the breakers' tags and run meters are
 * in their tap cells, and the two burnt cells are scorched.
 *
 * Everything that never changes while the panel is open is painted once into a cached layer
 * (paintStatic); the panel paints the rest over it every frame. Sizes are in cells (`g.c`), so the
 * board scales as one piece.
 */

/** Room round the grid for the hardware, in cells. */
export const MARGIN = { left: 1.35, right: 1.5, top: 1.05, bottom: 1.0 } as const;
/** The whole picture's size, in cells. */
export const ACROSS = BOARD.cols + MARGIN.left + MARGIN.right;
export const DOWN = BOARD.rows + MARGIN.top + MARGIN.bottom;

/** Where things are, in CSS pixels: a cell's size and the grid's top left corner. */
export interface Geo {
  c: number;
  gx: number;
  gy: number;
  w: number;
  h: number;
}

export function geometry(cell: number): Geo {
  return { c: cell, gx: MARGIN.left * cell, gy: MARGIN.top * cell, w: ACROSS * cell, h: DOWN * cell };
}

/** The words stencilled on the hardware, from the string table. */
export interface Labels {
  system: Record<SystemKind, string>;
  rating: Record<WireId, string>;
  junction: readonly [string, string];
  navigation: string;
}

/** What the hardware's lights show this frame. */
export interface Live {
  now: number;
  /** Reduced motion: nothing spins or flickers. */
  still: boolean;
  /** Whether a wire is joined, so its system has power. */
  on: (id: WireId) => boolean;
}

const DISPLAY = "Rajdhani, 'Segoe UI', system-ui, sans-serif";
/** Blueprint ink. */
const BLUE = '120, 192, 240';
/** The smallest stencil, in CSS pixels, however small the board. */
const MIN_TEXT = 10;

export const cellCentre = (g: Geo, cell: Cell): [number, number] => [g.gx + (cell[1] + 0.5) * g.c, g.gy + (cell[0] + 0.5) * g.c];
const tilePad = (g: Geo) => Math.max(2, g.c * 0.04);

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgba(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
/** A colour pulled toward black (k < 0) or white (k > 0). */
function shade(hex: string, k: number): string {
  const t = k < 0 ? 0 : 255;
  const f = Math.abs(k);
  const [r, g, b] = rgb(hex).map((v) => Math.round(v + (t - v) * f));
  return `rgb(${r}, ${g}, ${b})`;
}

function font(px: number, weight = 700): string {
  return `${weight} ${Math.round(px * 10) / 10}px ${DISPLAY}`;
}

/** Text fitted into a width: the size comes down (never below `least`) and then the spacing. */
function fitText(ctx: CanvasRenderingContext2D, text: string, px: number, width: number, spacing: number, least = MIN_TEXT): number {
  let size = Math.max(least, px);
  for (let i = 0; i < 8; i++) {
    ctx.font = font(size);
    ctx.letterSpacing = `${spacing}px`;
    if (ctx.measureText(text).width <= width || size <= least) break;
    size = Math.max(least, size * 0.92);
  }
  ctx.font = font(size);
  if (ctx.measureText(text).width > width) ctx.letterSpacing = '0px';
  return size;
}

function rivet(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  grad.addColorStop(0, '#9aa1a7');
  grad.addColorStop(0.55, '#4b5258');
  grad.addColorStop(1, '#15181b');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function chamferPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number): void {
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y);
  ctx.lineTo(x + w, y + k);
  ctx.lineTo(x + w, y + h - k);
  ctx.lineTo(x + w - k, y + h);
  ctx.lineTo(x + k, y + h);
  ctx.lineTo(x, y + h - k);
  ctx.lineTo(x, y + k);
  ctx.closePath();
}

/** Dark gunmetal with a lit top edge: the body of every piece of hardware. */
function metalFill(ctx: CanvasRenderingContext2D, y: number, h: number, light = '#3c4349', dark = '#171a1e'): CanvasGradient {
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, light);
  grad.addColorStop(0.5, shadeMid(light, dark));
  grad.addColorStop(1, dark);
  return grad;
}
function shadeMid(a: string, b: string): string {
  const x = rgb(a);
  const y = rgb(b);
  return `rgb(${x.map((v, i) => Math.round((v + y[i]) / 2)).join(', ')})`;
}

/** A stencilled name plate, centred on (x, y): the label every system wears. */
function namePlate(ctx: CanvasRenderingContext2D, g: Geo, text: string, x: number, y: number, maxWidth: number): void {
  const px = fitText(ctx, text, g.c * 0.17, maxWidth - g.c * 0.3, g.c * 0.018);
  const w = Math.min(maxWidth, ctx.measureText(text).width + g.c * 0.34);
  const h = px * 1.6;
  const left = x - w / 2;
  const top = y - h / 2;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  chamferPath(ctx, left - 1, top - 1, w + 2, h + 3, h * 0.22);
  ctx.fill();
  ctx.fillStyle = metalFill(ctx, top, h, '#454c53', '#1f2327');
  chamferPath(ctx, left, top, w, h, h * 0.2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160, 170, 178, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
  rivet(ctx, left + h * 0.24, y, Math.max(1.2, h * 0.08));
  rivet(ctx, left + w - h * 0.24, y, Math.max(1.2, h * 0.08));
  ctx.fillStyle = '#dfe2e3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
  ctx.shadowOffsetY = 1;
  ctx.fillText(text, x, y + px * 0.06);
  ctx.shadowColor = 'transparent';
  ctx.shadowOffsetY = 0;
  ctx.letterSpacing = '0px';
}

/** A wire's symbol as a path centred on (x, y), `r` from centre to edge. */
export function traceSymbol(ctx: CanvasRenderingContext2D, symbol: WireSymbol, x: number, y: number, r: number): void {
  ctx.beginPath();
  if (symbol === 'circle') {
    ctx.arc(x, y, r * 0.82, 0, Math.PI * 2);
  } else if (symbol === 'square') {
    ctx.rect(x - r * 0.72, y - r * 0.72, r * 1.44, r * 1.44);
  } else if (symbol === 'triangle') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.92, y + r * 0.68);
    ctx.lineTo(x - r * 0.92, y + r * 0.68);
    ctx.closePath();
  } else if (symbol === 'diamond') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.8, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.8, y);
    ctx.closePath();
  } else {
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 === 0 ? r : r * 0.44;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
      else ctx.lineTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
    }
    ctx.closePath();
  }
}

// ---------------------------------------------------------------------------------- placement

/** Which wall a system's cell is on, as the step from its cell out to the hardware. */
function outward(cell: Cell): [number, number] {
  if (cell[0] === 0) return [0, -1];
  if (cell[0] === BOARD.rows - 1) return [0, 1];
  if (cell[1] === 0) return [-1, 0];
  return [1, 0];
}

/** Where each system's hardware stands: its body's box and its name plate's centre, in pixels. */
interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
  plateX: number;
  plateY: number;
  plateMax: number;
}

function place(g: Geo, wire: WireDef): Place {
  const { c, gx, gy } = g;
  const [px, py] = cellCentre(g, wire.ends[1]);
  switch (wire.system) {
    case 'screens': {
      const w = c * 1.62;
      const h = c * 0.44;
      return { x: px - w / 2, y: gy - c * 0.93, w, h, plateX: px, plateY: gy - c * 0.25, plateMax: c * 1.3 };
    }
    case 'air': {
      const s = c * 1.08;
      const x = gx + BOARD.cols * c + c * 0.26;
      return { x, y: py - s * 0.62, w: s, h: s, plateX: x + s / 2, plateY: py + s * 0.38 + c * 0.2, plateMax: c * 1.38 };
    }
    case 'doors': {
      const y = gy + BOARD.rows * c + c * 0.36;
      return { x: gx + c * 1.1, y, w: c * 4.8, h: c * 0.46, plateX: px, plateY: y + c * 0.22, plateMax: c * 1.05 };
    }
    default: {
      // The radio and the lights: boxes on the port wall.
      const w = c * 0.88;
      const h = c * 0.6;
      const x = gx - c * 1.16;
      return { x, y: py - h * 0.78, w, h, plateX: x + w / 2, plateY: py + h * 0.22 + c * 0.17, plateMax: c * 1.2 };
    }
  }
}

// ---------------------------------------------------------------------------------- the static layer

/** Everything that does not change while the panel is open, painted once per size. */
export function paintStatic(ctx: CanvasRenderingContext2D, g: Geo, labels: Labels): void {
  paintBlueprint(ctx, g, labels);
  paintTiles(ctx, g);
  for (const cell of BOARD.scorched) paintScorch(ctx, g, cell);
  for (const wire of BOARD.wires) paintConduit(ctx, g, wire);
  for (const wire of BOARD.wires) paintHardware(ctx, g, wire, labels);
  for (const wire of BOARD.wires) paintPortBezel(ctx, g, wire.ends[1]);
  paintJunction(ctx, g, labels);
}

function paintBlueprint(ctx: CanvasRenderingContext2D, g: Geo, labels: Labels): void {
  const { c, gx, gy, w, h } = g;
  // The field: deep blueprint blue, lit from above the console, falling off to the corners.
  const field = ctx.createRadialGradient(w * 0.5, h * 0.34, c * 0.5, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  field.addColorStop(0, '#132a40');
  field.addColorStop(0.55, '#0a1827');
  field.addColorStop(1, '#040910');
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, w, h);

  // Drafting grid: quarter cells faint, whole cells stronger, aligned with the board.
  const step = c / 4;
  ctx.lineWidth = 1;
  for (let i = -Math.ceil(gx / step); gx + i * step <= w; i++) {
    const x = Math.round(gx + i * step) + 0.5;
    ctx.strokeStyle = `rgba(${BLUE}, ${i % 4 === 0 ? 0.075 : 0.032})`;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let i = -Math.ceil(gy / step); gy + i * step <= h; i++) {
    const y = Math.round(gy + i * step) + 0.5;
    ctx.strokeStyle = `rgba(${BLUE}, ${i % 4 === 0 ? 0.075 : 0.032})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // The cabin's hull: a double wall line with chamfered corners, the drawing's outline.
  const e = c * 0.1;
  ctx.strokeStyle = `rgba(${BLUE}, 0.55)`;
  ctx.lineWidth = 1.5;
  chamferPath(ctx, e, e, w - 2 * e, h - 2 * e, c * 0.45);
  ctx.stroke();
  ctx.strokeStyle = `rgba(${BLUE}, 0.22)`;
  ctx.lineWidth = 1;
  chamferPath(ctx, e + c * 0.07, e + c * 0.07, w - 2 * e - c * 0.14, h - 2 * e - c * 0.14, c * 0.4);
  ctx.stroke();

  // The navigation console along the forward wall, in outline; its screens are drawn as hardware.
  const top = gy - c * 0.98;
  ctx.strokeStyle = `rgba(${BLUE}, 0.42)`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(gx - c * 0.12, top, BOARD.cols * c + c * 0.24, c * 0.56, c * 0.08);
  ctx.stroke();
  // Instrument outlines beside the screens.
  for (let i = 0; i < 3; i++) {
    ctx.strokeRect(Math.round(gx + c * (3.72 + i * 0.72)) + 0.5, Math.round(top + c * 0.13) + 0.5, Math.round(c * 0.52), Math.round(c * 0.3));
  }
  ctx.fillStyle = `rgba(${BLUE}, 0.85)`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  fitText(ctx, labels.navigation.toUpperCase(), c * 0.17, c * 1.45, c * 0.025);
  ctx.fillText(labels.navigation.toUpperCase(), gx + c * 0.02, top + c * 0.28);
  ctx.letterSpacing = '0px';

  // Dimension ticks along the grid's edges: a drawing, not a game board.
  ctx.strokeStyle = `rgba(${BLUE}, 0.35)`;
  for (let col = 0; col <= BOARD.cols; col++) {
    const x = Math.round(gx + col * c) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, gy + BOARD.rows * c + c * 0.04);
    ctx.lineTo(x, gy + BOARD.rows * c + c * 0.12);
    ctx.stroke();
  }
  for (let row = 0; row <= BOARD.rows; row++) {
    const y = Math.round(gy + row * c) + 0.5;
    ctx.beginPath();
    ctx.moveTo(gx + BOARD.cols * c + c * 0.04, y);
    ctx.lineTo(gx + BOARD.cols * c + c * 0.12, y);
    ctx.stroke();
  }
}

/** Every cell the same: a recessed tile with a lit blueprint edge. */
function paintTiles(ctx: CanvasRenderingContext2D, g: Geo): void {
  const { c, gx, gy } = g;
  const pad = tilePad(g);
  // The grid's bed, so the gaps between tiles read as one plate.
  ctx.fillStyle = 'rgba(2, 6, 10, 0.55)';
  ctx.fillRect(gx, gy, BOARD.cols * c, BOARD.rows * c);
  ctx.strokeStyle = `rgba(${BLUE}, 0.7)`;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(gx - 0.75, gy - 0.75, BOARD.cols * c + 1.5, BOARD.rows * c + 1.5);
  const tint = new Map<string, string>();
  for (const wire of BOARD.wires) for (const end of wire.ends) tint.set(String(end), wire.color);
  for (let r = 0; r < BOARD.rows; r++) {
    for (let col = 0; col < BOARD.cols; col++) {
      const x = gx + col * c + pad;
      const y = gy + r * c + pad;
      const s = c - 2 * pad;
      const grad = ctx.createLinearGradient(0, y, 0, y + s);
      grad.addColorStop(0, '#11222f');
      grad.addColorStop(1, '#0a1520');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, s, s);
      const colour = tint.get(String([r, col]));
      if (colour) {
        ctx.fillStyle = rgba(colour, 0.08);
        ctx.fillRect(x, y, s, s);
      }
      ctx.strokeStyle = `rgba(${BLUE}, 0.62)`;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(s) - 1, Math.round(s) - 1);
      // A lit top edge and a shadowed bottom one: the tile sits below the plate.
      ctx.strokeStyle = 'rgba(190, 228, 255, 0.10)';
      ctx.beginPath();
      ctx.moveTo(x + 2, Math.round(y) + 2.5);
      ctx.lineTo(x + s - 2, Math.round(y) + 2.5);
      ctx.stroke();
      // Corner crosses where four tiles meet.
      if (r > 0 && col > 0) {
        const cx = Math.round(gx + col * c) + 0.5;
        const cy = Math.round(gy + r * c) + 0.5;
        ctx.strokeStyle = `rgba(${BLUE}, 0.45)`;
        ctx.beginPath();
        ctx.moveTo(cx - pad * 1.2, cy);
        ctx.lineTo(cx + pad * 1.2, cy);
        ctx.moveTo(cx, cy - pad * 1.2);
        ctx.lineTo(cx, cy + pad * 1.2);
        ctx.stroke();
      }
    }
  }
}

/** A burnt-through cell: charred to the plate, cracked, soot over its edge, its outline still there. */
function paintScorch(ctx: CanvasRenderingContext2D, g: Geo, cell: Cell): void {
  const { c } = g;
  const [x, y] = cellCentre(g, cell);
  const random = mulberry32(0x5c0 + cell[0] * 31 + cell[1] * 7);
  const pad = tilePad(g);
  // Soot spilling past the tile.
  const soot = ctx.createRadialGradient(x, y, c * 0.1, x, y, c * 0.78);
  soot.addColorStop(0, 'rgba(0, 0, 0, 0.75)');
  soot.addColorStop(0.6, 'rgba(10, 6, 4, 0.35)');
  soot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = soot;
  ctx.fillRect(x - c, y - c, c * 2, c * 2);
  // The char, inside the tile.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - c / 2 + pad, y - c / 2 + pad, c - 2 * pad, c - 2 * pad);
  ctx.clip();
  const burn = ctx.createRadialGradient(x, y, 0, x, y, c * 0.62);
  burn.addColorStop(0, '#050302');
  burn.addColorStop(0.45, '#1a0f08');
  burn.addColorStop(0.8, '#2a1a10');
  burn.addColorStop(1, '#1b1410');
  ctx.fillStyle = burn;
  ctx.fillRect(x - c, y - c, c * 2, c * 2);
  // The hole: a ragged blotch.
  ctx.fillStyle = '#010101';
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const rad = c * (0.18 + random() * 0.16);
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  // Cracks running out from it, their ends still hot.
  for (let i = 0; i < 6; i++) {
    let a = random() * Math.PI * 2;
    let px = x + Math.cos(a) * c * 0.2;
    let py = y + Math.sin(a) * c * 0.2;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
    ctx.lineWidth = Math.max(1, c * 0.018);
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let k = 0; k < 3; k++) {
      a += (random() - 0.5) * 0.9;
      const len = c * (0.08 + random() * 0.08);
      px += Math.cos(a) * len;
      py += Math.sin(a) * len;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // Embers round the hole's lip.
  for (let i = 0; i < 9; i++) {
    const a = random() * Math.PI * 2;
    const rad = c * (0.22 + random() * 0.1);
    ctx.fillStyle = `rgba(255, ${Math.round(110 + random() * 60)}, 40, ${0.35 + random() * 0.4})`;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * rad, y + Math.sin(a) * rad, Math.max(0.8, c * (0.008 + random() * 0.012)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Its outline, scorched orange but still a cell.
  ctx.strokeStyle = 'rgba(220, 120, 60, 0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(x - c / 2 + pad) + 0.5, Math.round(y - c / 2 + pad) + 0.5, Math.round(c - 2 * pad) - 1, Math.round(c - 2 * pad) - 1);
}

/** The pipe from a system's port out to its hardware, its colour band painted on. */
function paintConduit(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef): void {
  const { c } = g;
  const [x, y] = cellCentre(g, wire.ends[1]);
  const [dx, dy] = outward(wire.ends[1]);
  const p = place(g, wire);
  // Out to the hardware's near edge.
  const reach = wire.system === 'screens' ? y - (p.y + p.h) : wire.system === 'doors' ? p.y - y : wire.system === 'air' ? p.x - x : x - (p.x + p.w);
  const x2 = x + dx * reach;
  const y2 = y + dy * reach;
  ctx.lineCap = 'butt';
  ctx.strokeStyle = '#090b0d';
  ctx.lineWidth = c * 0.17;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = '#2e353b';
  ctx.lineWidth = c * 0.12;
  ctx.stroke();
  ctx.strokeStyle = rgba(wire.color, 0.55);
  ctx.lineWidth = c * 0.035;
  ctx.stroke();
  // Clamps along it.
  ctx.strokeStyle = '#59626a';
  ctx.lineWidth = Math.max(1, c * 0.03);
  for (const k of [0.62, 0.86]) {
    const cx = x + (x2 - x) * k;
    const cy = y + (y2 - y) * k;
    ctx.beginPath();
    ctx.moveTo(cx - dy * c * 0.1, cy - dx * c * 0.1);
    ctx.lineTo(cx + dy * c * 0.1, cy + dx * c * 0.1);
    ctx.stroke();
  }
  ctx.lineCap = 'round';
}

/** The square steel bezel a system's port sits in. */
function paintPortBezel(ctx: CanvasRenderingContext2D, g: Geo, cell: Cell): void {
  const { c } = g;
  const [x, y] = cellCentre(g, cell);
  const s = c * 0.6;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.roundRect(x - s / 2 - 1, y - s / 2, s + 2, s + 3, c * 0.07);
  ctx.fill();
  ctx.fillStyle = metalFill(ctx, y - s / 2, s, '#3d444a', '#16191c');
  ctx.beginPath();
  ctx.roundRect(x - s / 2, y - s / 2, s, s, c * 0.06);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150, 160, 168, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const k = s * 0.36;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) rivet(ctx, x + sx * k, y + sy * k, Math.max(1.1, c * 0.022));
}

/** The junction: one steel plate across its two cells, its seam showing, stencilled. */
function paintJunction(ctx: CanvasRenderingContext2D, g: Geo, labels: Labels): void {
  const { c } = g;
  const cells = BOARD.junction;
  const [r0, c0] = cells[0];
  const pad = tilePad(g) + c * 0.03;
  const x = g.gx + c0 * c + pad;
  const y = g.gy + r0 * c + pad;
  const w = cells.length * c - 2 * pad;
  const h = c - 2 * pad;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.beginPath();
  ctx.roundRect(x - 1, y + 1, w + 2, h + 2, c * 0.16);
  ctx.fill();
  ctx.fillStyle = metalFill(ctx, y, h, '#4a5157', '#15181b');
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, c * 0.15);
  ctx.fill();
  ctx.strokeStyle = 'rgba(170, 178, 186, 0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Wear: a few scuffs.
  const random = mulberry32(0x1c7);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  for (let i = 0; i < 7; i++) {
    const sx = x + random() * w;
    const sy = y + random() * h;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (random() - 0.5) * c * 0.4, sy + (random() - 0.5) * c * 0.1);
    ctx.stroke();
  }
  // The seam where its two cells meet.
  const seam = Math.round(g.gx + (c0 + 1) * c) + 0.5;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.beginPath();
  ctx.moveTo(seam, y + 3);
  ctx.lineTo(seam, y + h - 3);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200, 210, 218, 0.14)';
  ctx.beginPath();
  ctx.moveTo(seam + 1, y + 3);
  ctx.lineTo(seam + 1, y + h - 3);
  ctx.stroke();
  for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) rivet(ctx, x + c * 0.1 + sx * (w - c * 0.2), y + c * 0.1 + sy * (h - c * 0.2), Math.max(1.2, c * 0.026));
  // Stencil: two lines, dark on the plate, worn.
  ctx.fillStyle = 'rgba(214, 219, 222, 0.82)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowOffsetY = 1;
  const [a, b] = labels.junction.map((s) => s.toUpperCase());
  const px = fitText(ctx, b, c * 0.19, w - c * 0.5, c * 0.03);
  ctx.fillText(a, x + w / 2, y + h / 2 - px * 0.58);
  ctx.fillText(b, x + w / 2, y + h / 2 + px * 0.62);
  ctx.shadowColor = 'transparent';
  ctx.shadowOffsetY = 0;
  ctx.letterSpacing = '0px';
}

// ---------------------------------------------------------------------------------- hardware

function paintHardware(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef, labels: Labels): void {
  const p = place(g, wire);
  const { c } = g;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = c * 0.12;
  ctx.shadowOffsetY = c * 0.04;
  if (wire.system === 'screens') {
    // Three monitors in one housing.
    ctx.fillStyle = metalFill(ctx, p.y, p.h, '#3a4147', '#121518');
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, p.h, c * 0.05);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(160, 170, 178, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (const r of screenFaces(g, p)) {
      ctx.fillStyle = '#05080a';
      ctx.fillRect(r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2);
    }
  } else if (wire.system === 'radio') {
    // A comms set: a boxed transceiver with an antenna mast.
    ctx.strokeStyle = '#4b535a';
    ctx.lineWidth = Math.max(1.5, c * 0.03);
    ctx.beginPath();
    ctx.moveTo(p.x + p.w * 0.22, p.y);
    ctx.lineTo(p.x + p.w * 0.22, p.y - c * 0.36);
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    rivet(ctx, p.x + p.w * 0.22, p.y - c * 0.38, Math.max(1.5, c * 0.035));
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.fillStyle = metalFill(ctx, p.y, p.h, '#454c52', '#16191c');
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, p.h, c * 0.05);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(160, 170, 178, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Speaker grille.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.lineWidth = Math.max(1, c * 0.018);
    for (let i = 0; i < 5; i++) {
      const gy = p.y + p.h * (0.24 + i * 0.13);
      ctx.beginPath();
      ctx.moveTo(p.x + p.w * 0.1, gy);
      ctx.lineTo(p.x + p.w * 0.52, gy);
      ctx.stroke();
    }
    // The tuning dial's bezel; its light is drawn live.
    const [dx, dy, dr] = radioDial(g, p);
    ctx.fillStyle = '#0b0d0f';
    ctx.beginPath();
    ctx.arc(dx, dy, dr * 1.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6b737a';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (wire.system === 'lights') {
    // A wall light: a housing with a glass tube and cooling fins.
    ctx.fillStyle = metalFill(ctx, p.y, p.h, '#41484e', '#15181b');
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, p.h, c * 0.05);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(160, 170, 178, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const t = lightTube(p);
    ctx.fillStyle = '#07090b';
    ctx.beginPath();
    ctx.roundRect(t[0] - 2, t[1] - 2, t[2] + 4, t[3] + 4, c * 0.05);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.lineWidth = Math.max(1, c * 0.02);
    for (let i = 0; i < 4; i++) {
      const fy = p.y + p.h * (0.2 + i * 0.2);
      ctx.beginPath();
      ctx.moveTo(p.x + p.w * 0.5, fy);
      ctx.lineTo(p.x + p.w * 0.9, fy);
      ctx.stroke();
    }
  } else if (wire.system === 'air') {
    // The air plant: a square housing round a shrouded fan; its blades are drawn live.
    ctx.fillStyle = metalFill(ctx, p.y, p.h, '#454c52', '#121417');
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, p.h, c * 0.08);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(160, 170, 178, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) rivet(ctx, p.x + c * 0.09 + sx * (p.w - c * 0.18), p.y + c * 0.09 + sy * (p.h - c * 0.18), Math.max(1.2, c * 0.028));
    const [fx, fy, fr] = fan(p);
    ctx.fillStyle = '#050607';
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5d666f';
    ctx.lineWidth = Math.max(1.5, c * 0.03);
    ctx.stroke();
  } else {
    // The two aft doors either side of the plate: heavy slabs with hazard edges.
    for (const [x, w] of doorSlabs(g, p)) {
      ctx.fillStyle = metalFill(ctx, p.y, p.h, '#3e454b', '#16191c');
      ctx.fillRect(x, p.y, w, p.h);
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(160, 170, 178, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x) + 0.5, Math.round(p.y) + 0.5, Math.round(w) - 1, Math.round(p.h) - 1);
      // Recessed panel and a hazard band along the top.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(x + w * 0.08, p.y + p.h * 0.42, w * 0.84, p.h * 0.36);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 1, p.y + 1, w - 2, p.h * 0.24);
      ctx.clip();
      const band = c * 0.12;
      for (let i = -2; i * band < w + p.h; i++) {
        ctx.fillStyle = i % 2 ? '#15171a' : 'rgba(217, 164, 65, 0.75)';
        ctx.beginPath();
        ctx.moveTo(x + i * band, p.y + p.h * 0.24);
        ctx.lineTo(x + (i + 1) * band, p.y + p.h * 0.24);
        ctx.lineTo(x + (i + 1) * band + p.h * 0.24, p.y);
        ctx.lineTo(x + i * band + p.h * 0.24, p.y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    }
  }
  ctx.restore();
  namePlate(ctx, g, labels.system[wire.system].toUpperCase(), p.plateX, p.plateY, p.plateMax);
}

function screenFaces(g: Geo, p: Place): [number, number, number, number][] {
  const inset = g.c * 0.06;
  const gap = g.c * 0.05;
  const w = (p.w - inset * 2 - gap * 2) / 3;
  return [0, 1, 2].map((i) => [p.x + inset + i * (w + gap), p.y + inset, w, p.h - inset * 2]);
}
function radioDial(g: Geo, p: Place): [number, number, number] {
  return [p.x + p.w * 0.76, p.y + p.h * 0.48, g.c * 0.09];
}
function lightTube(p: Place): [number, number, number, number] {
  return [p.x + p.w * 0.12, p.y + p.h * 0.16, p.w * 0.26, p.h * 0.68];
}
function fan(p: Place): [number, number, number] {
  return [p.x + p.w / 2, p.y + p.h / 2, p.w * 0.38];
}
function doorSlabs(g: Geo, p: Place): [number, number][] {
  const gap = g.c * 1.3;
  const w = (p.w - gap) / 2;
  return [[p.x, w], [p.x + w + gap, w]];
}

// ---------------------------------------------------------------------------------- live layer

/** The systems' own lights, and each port's ring: lit when its wire is joined. */
export function paintSystemsLive(ctx: CanvasRenderingContext2D, g: Geo, live: Live, pointed: WireId | null): void {
  const { c } = g;
  for (const wire of BOARD.wires) {
    const on = live.on(wire.id);
    const p = place(g, wire);
    ctx.save();
    if (wire.system === 'screens') {
      screenFaces(g, p).forEach(([x, y, w, h], i) => {
        if (!on) {
          ctx.fillStyle = '#0b1419';
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = 'rgba(208, 106, 92, 0.6)';
          ctx.fillRect(x + w * 0.08, y + h * 0.12, w * 0.16, h * 0.16);
          return;
        }
        const grad = ctx.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, '#1d6b56');
        grad.addColorStop(1, '#0c3a33');
        ctx.fillStyle = grad;
        ctx.shadowColor = '#46c27a';
        ctx.shadowBlur = c * 0.25;
        ctx.fillRect(x, y, w, h);
        ctx.shadowBlur = 0;
        // Readouts: a trace on the first, bars on the second, a chart on the third.
        ctx.strokeStyle = 'rgba(170, 255, 214, 0.85)';
        ctx.fillStyle = 'rgba(170, 255, 214, 0.75)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (i === 0) {
          for (let k = 0; k <= 8; k++) {
            const tx = x + (w * k) / 8;
            const ty = y + h * (0.5 + 0.28 * Math.sin(k * 1.3 + (live.still ? 0 : live.now * 3)));
            if (k === 0) ctx.moveTo(tx, ty);
            else ctx.lineTo(tx, ty);
          }
          ctx.stroke();
        } else if (i === 1) {
          for (let k = 0; k < 4; k++) ctx.fillRect(x + w * (0.12 + k * 0.2), y + h * (0.3 + 0.1 * k), w * 0.12, h * (0.6 - 0.1 * k));
        } else {
          ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.32, 0, Math.PI * 2);
          ctx.moveTo(x + w * 0.2, y + h / 2);
          ctx.lineTo(x + w * 0.8, y + h / 2);
          ctx.stroke();
        }
      });
    } else if (wire.system === 'radio') {
      const [x, y, r] = radioDial(g, p);
      ctx.fillStyle = on ? wire.color : '#2a2333';
      if (on) {
        ctx.shadowColor = wire.color;
        ctx.shadowBlur = c * 0.25;
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      // The needle.
      const a = on ? -Math.PI / 4 + (live.still ? 0 : Math.sin(live.now * 1.7) * 0.5) : Math.PI * 0.75;
      ctx.strokeStyle = on ? '#f4efff' : '#55505c';
      ctx.lineWidth = Math.max(1, c * 0.018);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85);
      ctx.stroke();
    } else if (wire.system === 'lights') {
      const [x, y, w, h] = lightTube(p);
      if (on) {
        ctx.shadowColor = '#9cc8ff';
        ctx.shadowBlur = c * 0.45;
        ctx.fillStyle = '#e6f2ff';
      } else ctx.fillStyle = '#26303b';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, w / 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = on ? 'rgba(61, 139, 253, 0.35)' : 'rgba(255, 255, 255, 0.05)';
      ctx.fillRect(x + w * 0.62, y + h * 0.1, w * 0.18, h * 0.8);
    } else if (wire.system === 'air') {
      const [x, y, r] = fan(p);
      const spin = on && !live.still ? live.now * 7 : 0.4;
      ctx.fillStyle = on ? '#6d767e' : '#3a4147';
      for (let k = 0; k < 5; k++) {
        const a = spin + (k * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + Math.cos(a + 0.5) * r * 0.9, y + Math.sin(a + 0.5) * r * 0.9, x + Math.cos(a + 0.25) * r * 0.92, y + Math.sin(a + 0.25) * r * 0.92);
        ctx.lineTo(x + Math.cos(a - 0.2) * r * 0.9, y + Math.sin(a - 0.2) * r * 0.9);
        ctx.closePath();
        ctx.fill();
      }
      // The guard over the blades.
      ctx.strokeStyle = 'rgba(120, 130, 138, 0.55)';
      ctx.lineWidth = 1;
      for (const k of [0.45, 0.75]) {
        ctx.beginPath();
        ctx.arc(x, y, r * k, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.lineTo(x + r, y);
      ctx.moveTo(x, y - r);
      ctx.lineTo(x, y + r);
      ctx.stroke();
      rivet(ctx, x, y, r * 0.16);
      // Status lamp in the housing's corner.
      lamp(ctx, p.x + p.w - c * 0.13, p.y + p.h - c * 0.13, c * 0.04, on ? wire.color : null);
    } else {
      for (const [x, w] of doorSlabs(g, p)) lamp(ctx, x + w * 0.5, p.y + p.h * 0.6, c * 0.04, on ? wire.color : null);
    }
    ctx.restore();

    // The port's ring.
    const [x, y] = cellCentre(g, wire.ends[1]);
    socket(ctx, g, wire, x, y, on, pointed === wire.id, live);
  }
}

/** A small status lamp: a colour when lit, a dull red when not. */
function lamp(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string | null): void {
  ctx.fillStyle = colour ?? '#4a1f1b';
  if (colour) {
    ctx.shadowColor = colour;
    ctx.shadowBlur = r * 4;
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

/** A terminal: a ring in the wire's colour with its symbol inside, glowing once joined. */
function socket(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef, x: number, y: number, joined: boolean, pointed: boolean, live: Live): void {
  const { c } = g;
  if (pointed) {
    ctx.strokeStyle = wire.color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = live.still ? 0.85 : 0.45 + 0.4 * Math.sin(live.now * 6);
    ctx.beginPath();
    ctx.arc(x, y, c * (live.still ? 0.3 : 0.28 + 0.035 * Math.sin(live.now * 6)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  const knob = ctx.createRadialGradient(x - c * 0.05, y - c * 0.06, c * 0.02, x, y, c * 0.2);
  knob.addColorStop(0, '#5f676e');
  knob.addColorStop(0.7, '#262b30');
  knob.addColorStop(1, '#0c0e10');
  ctx.fillStyle = knob;
  ctx.beginPath();
  ctx.arc(x, y, c * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = joined ? wire.color : rgba(wire.color, 0.7);
  ctx.lineWidth = c * 0.045;
  if (joined) {
    ctx.shadowColor = wire.color;
    ctx.shadowBlur = c * 0.3;
  }
  ctx.beginPath();
  ctx.arc(x, y, c * 0.135, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#07090b';
  ctx.beginPath();
  ctx.arc(x, y, c * 0.105, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = joined ? shade(wire.color, 0.35) : wire.color;
  traceSymbol(ctx, wire.symbol, x, y, c * 0.065);
  ctx.fill();
}

/** Each breaker's lamp on the junction plate, on the edge facing its tap. */
export function paintJunctionLamps(ctx: CanvasRenderingContext2D, g: Geo, live: Live): void {
  const { c } = g;
  const pad = tilePad(g) + c * 0.03;
  for (const wire of BOARD.wires) {
    const tap = wire.ends[0];
    const home = BOARD.junction.find((j) => Math.abs(j[0] - tap[0]) + Math.abs(j[1] - tap[1]) === 1);
    if (!home) continue;
    const [jx, jy] = cellCentre(g, home);
    const dx = tap[1] - home[1];
    const dy = tap[0] - home[0];
    const reach = c / 2 - pad - c * 0.09;
    // Off-centre along the edge, so a lamp never sits on the stencil.
    const along = dx === 0 ? (home[1] === BOARD.junction[0][1] ? -1 : 1) * c * 0.22 : 0;
    lamp(ctx, jx + dx * reach + along, jy + dy * reach, c * 0.038, live.on(wire.id) ? wire.color : null);
  }
}

export interface BreakerState {
  used: number;
  joined: boolean;
  /** The meter flashes red: a move was refused for want of cable. */
  flash: boolean;
  pointed: boolean;
}

/**
 * A breaker in its tap cell: its tag above (number and rating, with its colour on the tag's edge),
 * its socket, and its run meter under it: cable laid of cable allowed.
 */
export function paintBreaker(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef, rating: string, state: BreakerState, live: Live): void {
  const { c } = g;
  const [x, y] = cellCentre(g, wire.ends[0]);
  const pad = tilePad(g);
  const inner = c - 2 * pad;
  socket(ctx, g, wire, x, y, state.joined, state.pointed, live);

  // The tag.
  const text = `${wire.breaker} ${rating.toUpperCase()}`;
  const tagH = Math.max(MIN_TEXT + 4, c * 0.2);
  const tagW = inner - c * 0.06;
  const tagY = y - c / 2 + pad + c * 0.035;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(x - tagW / 2, tagY + 1, tagW, tagH + 1);
  const tag = ctx.createLinearGradient(0, tagY, 0, tagY + tagH);
  tag.addColorStop(0, '#c9ccc6');
  tag.addColorStop(1, '#8d918b');
  ctx.fillStyle = tag;
  ctx.fillRect(x - tagW / 2, tagY, tagW, tagH);
  const stripe = Math.max(2, c * 0.035);
  ctx.fillStyle = wire.color;
  ctx.fillRect(x - tagW / 2, tagY, stripe, tagH);
  ctx.fillStyle = '#14171a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // The longest tag (CB-2 COMMS) may go a pixel under the stencils' least size to stay on its tag.
  fitText(ctx, text, c * 0.155, tagW - stripe - 4, c * 0.01, MIN_TEXT - 1);
  ctx.fillText(text, x + stripe / 2, tagY + tagH / 2 + 0.5);
  ctx.letterSpacing = '0px';

  // The run meter: a dark readout, filled in the wire's colour as cable is laid.
  const meterH = Math.max(MIN_TEXT + 4, c * 0.2);
  const meterW = inner - c * 0.2;
  const meterY = y + c / 2 - pad - c * 0.035 - meterH;
  const full = state.used >= wire.run;
  ctx.fillStyle = '#04070a';
  ctx.fillRect(x - meterW / 2, meterY, meterW, meterH);
  ctx.fillStyle = state.flash ? 'rgba(208, 106, 92, 0.75)' : rgba(wire.color, state.joined ? 0.45 : 0.3);
  ctx.fillRect(x - meterW / 2, meterY, (meterW * (state.flash ? 1 : Math.min(1, state.used / wire.run))), meterH);
  ctx.strokeStyle = state.flash ? '#d06a5c' : full && !state.joined ? '#d9a441' : 'rgba(120, 140, 155, 0.7)';
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(x - meterW / 2) + 0.5, Math.round(meterY) + 0.5, Math.round(meterW) - 1, Math.round(meterH) - 1);
  const reading = `${state.used} / ${wire.run}`;
  ctx.fillStyle = state.flash ? '#ffe2dc' : full && !state.joined ? '#f0c060' : '#e6ebee';
  fitText(ctx, reading, c * 0.155, meterW - 4, 0.5);
  ctx.fillText(reading, x, meterY + meterH / 2 + 0.5);
  ctx.letterSpacing = '0px';
}

/** A cable: a dark sheath, the colour, a braid, a highlight; glowing once it is joined. */
export function paintWire(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef, points: [number, number][], joined: boolean): void {
  const { c } = g;
  if (points.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const trace = () => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  };
  ctx.globalAlpha = joined ? 1 : 0.88;
  trace();
  if (joined) {
    ctx.shadowColor = wire.color;
    ctx.shadowBlur = c * 0.32;
  }
  ctx.strokeStyle = shade(wire.color, -0.6);
  ctx.lineWidth = c * 0.21;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = joined ? wire.color : shade(wire.color, -0.15);
  ctx.lineWidth = c * 0.15;
  ctx.stroke();
  // The braid: alternating bands across the sheath.
  ctx.setLineDash([c * 0.028, c * 0.036]);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.26)';
  ctx.stroke();
  ctx.lineDashOffset = c * 0.032;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = c * 0.09;
  ctx.stroke();
  ctx.setLineDash([]);
  // A highlight along its top edge.
  ctx.translate(-c * 0.022, -c * 0.026);
  trace();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = Math.max(1, c * 0.026);
  ctx.stroke();
  ctx.restore();
}
