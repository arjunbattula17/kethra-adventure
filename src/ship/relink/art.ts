import { BOARD } from './board';
import type { Cell, SystemKind, WireDef, WireId, WireSymbol } from './board';
import { BOW, CENTRELINE_X, CONSOLE, PORTALS, RELINK_TERMINAL, SEALED_IDS, SEATS, ZONES, ZONE_IDS } from '../interior/shipLayout';
import type { Portal, SealedId, ZoneId } from '../interior/shipLayout';
import { mulberry32 } from '../../core/rng';

/**
 * Relink's drawing: the ship's power bus as a blueprint of the whole ship, everything drawn in code.
 * The floor plan of interior/shipLayout.ts lies under the grid, bow at the top as on the minimap, so
 * each system's port is where that system is in the ship: the consoles in the Watch Room, the radio
 * in Comms, the door locks at the Turret Bay, the air plant in Life Support, the lights in the
 * Commons. The junction is a steel plate across its two cells on the aft spine, the engineering bus
 * coming up to it from the drive core; the breakers' tags are in their tap cells, and the two burnt
 * cells are scorched. What a joined circuit powers shows on the plan itself (paintShipLive).
 *
 * Every port is the same round connector (port()), at the breaker where a wire starts and at the
 * system where it ends, differing only by its wire's colour ring and symbol: a breaker's port and its
 * system's port are identical, so the two read as a pair.
 *
 * Everything that lies under the cables and never changes while the panel is open is painted once
 * into a cached layer (paintStatic); the panel paints the rest over it every frame. Sizes are in cells (`g.c`), so the
 * board scales as one piece.
 */

/** Room round the grid, in cells: the ship's bow and stern, and the radio's signal, run just past it. */
export const MARGIN = { left: 0.8, right: 0.8, top: 0.72, bottom: 0.72 } as const;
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

/** How often the port a dragged wire is heading for pulses (tuning.ts RELINK.TARGET_PULSE_HZ, passed in by the panel). */
let targetHz = 0.9;
export function setTargetPulse(hz: number): void {
  targetHz = hz;
}

/** The words stencilled on the hardware, from the string table. */
export interface Labels {
  system: Record<SystemKind, string>;
  /** A system's name as its cell's plate has it: short enough for a cell. */
  tag: Record<SystemKind, string>;
  rating: Record<WireId, string>;
  junction: readonly [string, string];
  /** The rooms' names on the plan, by zone or sealed room. */
  rooms: Record<string, string>;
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
/** Blueprint ink, and the brighter ink of the ship's walls. */
const BLUE = '120, 192, 240';
const WALL_INK = 'rgba(176, 224, 255, 0.95)';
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

// ---------------------------------------------------------------------------------- the ship's plan

/**
 * The floor plan under the grid, bow at the top and port on the left as on the minimap: metres to
 * cells. A wiring diagram, not a survey, so it is drawn a little wide for its length, which puts
 * each room on whole cells: Electrical on column 1, the Commons on columns 2 to 4, the engines out to
 * the board's edges, the bow and the drive core just past its top and bottom.
 */
const PLAN = { perCol: 8.6, perRow: 10.3, midZ: 34 } as const;
const planX = (g: Geo, x: number) => g.gx + (BOARD.cols / 2 + (x - CENTRELINE_X) / PLAN.perCol) * g.c;
const planY = (g: Geo, z: number) => g.gy + (BOARD.rows / 2 + (z - PLAN.midZ) / PLAN.perRow) * g.c;

/** A zone's footprint in pixels: left, top, width, height. */
function zoneBox(g: Geo, id: ZoneId): [number, number, number, number] {
  const z = ZONES[id];
  const x = planX(g, z.x0);
  const y = planY(g, z.z0);
  return [x, y, planX(g, z.x1) - x, planY(g, z.z1) - y];
}

/** A zone's outline as a path: a box, but for the Bridge, whose bow corners are cut. */
function zonePath(ctx: CanvasRenderingContext2D, g: Geo, id: ZoneId): void {
  const [x, y, w, h] = zoneBox(g, id);
  ctx.beginPath();
  if (id !== 'bridge') {
    ctx.rect(x, y, w, h);
    return;
  }
  const kx = (BOW.cut / PLAN.perCol) * g.c;
  const ky = (BOW.cut / PLAN.perRow) * g.c;
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + ky);
  ctx.lineTo(x + kx, y);
  ctx.lineTo(x + w - kx, y);
  ctx.lineTo(x + w, y + ky);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

/**
 * The rooms behind the six sealed doors. Nothing is built there, so the drawing gives each a plain
 * dashed box: metres fore and aft of its door, and how deep. Comms and Life Support are sized to
 * hold the cell their system's port is in.
 */
const SEALED_ROOMS: Record<SealedId, { fore: number; aft: number; depth: number }> = {
  comms: { fore: 9.5, aft: 2, depth: 6.8 },
  deflectors: { fore: 2, aft: 2, depth: 3.2 },
  lifeSupport: { fore: 1.6, aft: 9.5, depth: 6.8 },
  survey: { fore: 5, aft: 5, depth: 6.8 },
  infirmary: { fore: 4, aft: 4, depth: 6 },
  security: { fore: 4, aft: 4, depth: 6 },
};

/** A sealed room's box in metres: x0, x1, z0, z1. It lies on the side of its door where no zone is. */
function sealedRoom(id: SealedId): [number, number, number, number] {
  const p = PORTALS.find((q) => q.id === id)!;
  const room = SEALED_ROOMS[id];
  const out = p.low === null ? -1 : 1;
  const far = p.at + out * room.depth;
  return [Math.min(p.at, far), Math.max(p.at, far), p.centre - room.fore, p.centre + room.aft];
}

/** A door's two ends in pixels: across the opening, on the wall it stands in. */
function doorLine(g: Geo, p: Portal, at = p.at): [number, number, number, number] {
  const a = p.centre - p.width / 2;
  const b = p.centre + p.width / 2;
  return p.axis === 'z' ? [planX(g, a), planY(g, at), planX(g, b), planY(g, at)] : [planX(g, at), planY(g, a), planX(g, at), planY(g, b)];
}

/** Where each room's name is stencilled, in metres, and the room it has to fit across: clear of every port and tag. */
const ROOM_LABELS: readonly [string, number, number, number][] = [
  ['bridge', CENTRELINE_X, -5.5, 12],
  ['watch', 0, 5.2, 10],
  ['commons', -10.9, 32, 9],
  ['electrical', -29.2, 22.2, 7.4],
  ['turret', -27.2, 5.3, 11],
  ['cargo', -19.3, 63.5, 7],
  ['portEngine', -31.2, 56.5, 14],
  ['stbdEngine', 0.8, 56.5, 14],
  ['driveCore', CENTRELINE_X, 77.3, 12],
  ['comms', -36.6, -5.9, 6.2],
  ['lifeSupport', -36.6, 14.4, 6.4],
];

/** The air plant's duct: from Life Support's door along the port passage into the Commons, in metres. */
const AIR_DUCT = { x0: -33.2, x1: -19, z: 14 } as const;
/** The consoles the green circuit feeds: the Watch Room's and the Bridge's helm, as [x, z] in metres, and a desk's width. */
const CONSOLE_DESKS: readonly [number, number][] = [[CONSOLE.x, CONSOLE.z], [SEATS.helm.x, SEATS.helm.z]];
const DESK_METRES = 5;

// ---------------------------------------------------------------------------------- the static layer

/** Everything that does not change while the panel is open, painted once per size. */
export function paintStatic(ctx: CanvasRenderingContext2D, g: Geo, labels: Labels): void {
  paintBlueprint(ctx, g);
  paintShip(ctx, g);
  paintTiles(ctx, g);
  paintRoomNames(ctx, g, labels);
  for (const cell of BOARD.scorched) paintScorch(ctx, g, cell);
  paintJunction(ctx, g, labels);
}

function paintBlueprint(ctx: CanvasRenderingContext2D, g: Geo): void {
  const { c, gx, gy, w, h } = g;
  // The field: deep blueprint blue, lit from above, falling off to the corners.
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

  // The sheet's border: a double line with chamfered corners.
  const e = c * 0.1;
  ctx.strokeStyle = `rgba(${BLUE}, 0.55)`;
  ctx.lineWidth = 1.5;
  chamferPath(ctx, e, e, w - 2 * e, h - 2 * e, c * 0.45);
  ctx.stroke();
  ctx.strokeStyle = `rgba(${BLUE}, 0.22)`;
  ctx.lineWidth = 1;
  chamferPath(ctx, e + c * 0.07, e + c * 0.07, w - 2 * e - c * 0.14, h - 2 * e - c * 0.14, c * 0.4);
  ctx.stroke();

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

/**
 * The ship's floor plan from the layout table: every room and hallway filled and walled, a gap at
 * each open doorway, a bar across each door, a dashed box behind each sealed one, and the
 * engineering bus running up the aft spine from the drive core to the junction.
 */
function paintShip(ctx: CanvasRenderingContext2D, g: Geo): void {
  const { c } = g;
  const wall = Math.max(1.5, c * 0.026);
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  for (const id of SEALED_IDS) {
    const [x0, x1, z0, z1] = sealedRoom(id);
    const x = planX(g, x0);
    const y = planY(g, z0);
    ctx.fillStyle = `rgba(${BLUE}, 0.05)`;
    ctx.fillRect(x, y, planX(g, x1) - x, planY(g, z1) - y);
    ctx.strokeStyle = `rgba(${BLUE}, 0.5)`;
    ctx.lineWidth = 1;
    ctx.setLineDash([c * 0.07, c * 0.05]);
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(planX(g, x1) - x), Math.round(planY(g, z1) - y));
    ctx.setLineDash([]);
  }

  for (const id of ZONE_IDS) {
    zonePath(ctx, g, id);
    ctx.fillStyle = `rgba(${BLUE}, ${ZONES[id].kind === 'room' ? 0.3 : 0.16})`;
    ctx.fill();
  }
  ctx.strokeStyle = WALL_INK;
  ctx.lineWidth = wall;
  for (const id of ZONE_IDS) {
    zonePath(ctx, g, id);
    ctx.stroke();
  }

  // Open doorways: the wall rubbed out across the opening, on both rooms' sides of it.
  ctx.strokeStyle = '#0d2033';
  ctx.lineWidth = wall + 2;
  for (const p of PORTALS) {
    if ((p.kind !== 'open' && p.kind !== 'wide') || !p.low || !p.high) continue;
    for (const at of p.axis === 'z' ? [ZONES[p.low].z1, ZONES[p.high].z0] : [ZONES[p.low].x1, ZONES[p.high].x0]) {
      const [ax, ay, bx, by] = doorLine(g, p, at);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
  }
  // Doors: a heavy bar in the wall.
  ctx.strokeStyle = '#d9e6ee';
  ctx.lineWidth = wall + 1.5;
  for (const p of PORTALS) {
    if (p.kind !== 'locked' && p.kind !== 'sealed') continue;
    const [ax, ay, bx, by] = doorLine(g, p);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  // The engineering bus: a trunk from the drive core up the aft spine to the junction.
  const busX = planX(g, CENTRELINE_X);
  const core = ZONES.driveCore;
  const coreY = planY(g, (core.z0 + core.z1) / 2 - 1.5);
  const busTop = g.gy + (BOARD.junction[0][0] + 1) * c;
  ctx.strokeStyle = '#090b0d';
  ctx.lineWidth = c * 0.13;
  ctx.beginPath();
  ctx.moveTo(busX, coreY);
  ctx.lineTo(busX, busTop);
  ctx.stroke();
  ctx.strokeStyle = '#3a4249';
  ctx.lineWidth = c * 0.09;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(217, 164, 65, 0.7)';
  ctx.lineWidth = c * 0.028;
  ctx.setLineDash([c * 0.1, c * 0.07]);
  ctx.stroke();
  ctx.setLineDash([]);
  // The drive core itself: rings.
  ctx.strokeStyle = 'rgba(217, 164, 65, 0.75)';
  ctx.lineWidth = Math.max(1, c * 0.02);
  for (const r of [0.09, 0.16]) {
    ctx.beginPath();
    ctx.arc(busX, coreY, c * r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // The air plant's duct, dark until its circuit is joined (paintShipLive).
  ctx.strokeStyle = `rgba(${BLUE}, 0.3)`;
  ctx.lineWidth = Math.max(1.5, c * 0.03);
  ctx.setLineDash([c * 0.06, c * 0.06]);
  ctx.beginPath();
  ctx.moveTo(planX(g, AIR_DUCT.x0), planY(g, AIR_DUCT.z));
  ctx.lineTo(planX(g, AIR_DUCT.x1), planY(g, AIR_DUCT.z));
  ctx.stroke();
  ctx.setLineDash([]);

  // This panel, on Electrical's port wall.
  const hereX = planX(g, RELINK_TERMINAL.x);
  const hereY = planY(g, RELINK_TERMINAL.z);
  ctx.fillStyle = '#d9a441';
  ctx.beginPath();
  ctx.moveTo(hereX + c * 0.02, hereY - c * 0.06);
  ctx.lineTo(hereX + c * 0.11, hereY);
  ctx.lineTo(hereX + c * 0.02, hereY + c * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** The rooms' names, stencilled over the tiles. */
function paintRoomNames(ctx: CanvasRenderingContext2D, g: Geo, labels: Labels): void {
  const { c } = g;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = `rgba(${BLUE}, 0.8)`;
  for (const [id, x, z, across] of ROOM_LABELS) {
    const text = labels.rooms[id];
    if (!text) continue;
    fitText(ctx, text, c * 0.15, (across / PLAN.perCol) * c, c * 0.02);
    ctx.fillText(text, planX(g, x), planY(g, z));
  }
  ctx.letterSpacing = '0px';
}

/** Every cell the same: a recessed tile with a lit blueprint edge, clear enough for the ship's plan to show through. */
function paintTiles(ctx: CanvasRenderingContext2D, g: Geo): void {
  const { c, gx, gy } = g;
  const pad = tilePad(g);
  // The grid's bed, so the gaps between tiles read as one plate.
  ctx.fillStyle = 'rgba(2, 6, 10, 0.28)';
  ctx.fillRect(gx, gy, BOARD.cols * c, BOARD.rows * c);
  ctx.strokeStyle = `rgba(${BLUE}, 0.3)`;
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(gx) - 0.5, Math.round(gy) - 0.5, Math.round(BOARD.cols * c) + 1, Math.round(BOARD.rows * c) + 1);
  const tint = new Map<string, string>();
  for (const wire of BOARD.wires) for (const end of wire.ends) tint.set(String(end), wire.color);
  for (let r = 0; r < BOARD.rows; r++) {
    for (let col = 0; col < BOARD.cols; col++) {
      const x = gx + col * c + pad;
      const y = gy + r * c + pad;
      const s = c - 2 * pad;
      const grad = ctx.createLinearGradient(0, y, 0, y + s);
      grad.addColorStop(0, 'rgba(17, 34, 47, 0.34)');
      grad.addColorStop(1, 'rgba(10, 21, 32, 0.34)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, s, s);
      const colour = tint.get(String([r, col]));
      if (colour) {
        ctx.fillStyle = rgba(colour, 0.08);
        ctx.fillRect(x, y, s, s);
      }
      ctx.strokeStyle = `rgba(${BLUE}, 0.24)`;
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
  const px = fitText(ctx, a.length > b.length ? a : b, c * 0.19, w - c * 0.5, c * 0.03);
  ctx.fillText(a, x + w / 2, y + h / 2 - px * 0.58);
  ctx.fillText(b, x + w / 2, y + h / 2 + px * 0.62);
  ctx.shadowColor = 'transparent';
  ctx.shadowOffsetY = 0;
  ctx.letterSpacing = '0px';
}

// ---------------------------------------------------------------------------------- the systems

/**
 * A system's name on a dark plate along the bottom of its cell, its wire's colour on the plate's
 * edge: the counterpart of a breaker's tag along the top of its tap cell.
 */
function paintSystemTag(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef, text: string): void {
  const { c } = g;
  const [x, y] = cellCentre(g, wire.ends[1]);
  const pad = tilePad(g);
  const w = c - 2 * pad - c * 0.06;
  const h = Math.max(MIN_TEXT + 4, c * 0.2);
  const top = y + c / 2 - pad - c * 0.035 - h;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(x - w / 2, top + 1, w, h + 1);
  ctx.fillStyle = metalFill(ctx, top, h, '#454c53', '#1f2327');
  ctx.fillRect(x - w / 2, top, w, h);
  ctx.strokeStyle = 'rgba(160, 170, 178, 0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(x - w / 2) + 0.5, Math.round(top) + 0.5, Math.round(w) - 1, Math.round(h) - 1);
  const stripe = Math.max(2, c * 0.035);
  ctx.fillStyle = wire.color;
  ctx.fillRect(x - w / 2, top, stripe, h);
  ctx.fillStyle = '#dfe2e3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  fitText(ctx, text, c * 0.155, w - stripe - 4, c * 0.01, MIN_TEXT - 1);
  ctx.fillText(text, x + stripe / 2, top + h / 2 + 0.5);
  ctx.letterSpacing = '0px';
}

// ---------------------------------------------------------------------------------- live layer

/** Which ports are drawing the eye this frame: a hint's wire (both its ports), and the port a dragged wire is heading for. */
export interface PortMarks {
  pointed: WireId | null;
  target: Cell | null;
}

const isCell = (a: Cell | null, b: Cell) => a !== null && a[0] === b[0] && a[1] === b[1];

/**
 * What each circuit powers, shown on the plan where it is in the ship, under the wires: the Commons
 * lit, a lamp at every door, air moving along the duct from Life Support, the Watch Room's and the
 * Bridge's consoles, the radio's signal off the hull at Comms.
 */
export function paintShipLive(ctx: CanvasRenderingContext2D, g: Geo, live: Live): void {
  const { c } = g;
  for (const wire of BOARD.wires) {
    const on = live.on(wire.id);
    ctx.save();
    if (wire.system === 'lights') {
      if (on) {
        const [x, y, w, h] = zoneBox(g, 'commons');
        const glow = ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, Math.max(w, h) * 0.72);
        glow.addColorStop(0, 'rgba(226, 240, 255, 0.34)');
        glow.addColorStop(1, 'rgba(120, 178, 255, 0.12)');
        ctx.fillStyle = glow;
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#cfe4ff';
        ctx.shadowColor = wire.color;
        ctx.shadowBlur = c * 0.22;
        ctx.lineWidth = Math.max(1.5, c * 0.026);
        ctx.strokeRect(x, y, w, h);
      }
    } else if (wire.system === 'doors') {
      for (const p of PORTALS) {
        if (p.kind !== 'locked' && p.kind !== 'sealed') continue;
        const [ax, ay, bx, by] = doorLine(g, p);
        lamp(ctx, (ax + bx) / 2, (ay + by) / 2, c * 0.042, on ? wire.color : null);
      }
    } else if (wire.system === 'air') {
      if (on) {
        ctx.strokeStyle = wire.color;
        ctx.shadowColor = wire.color;
        ctx.shadowBlur = c * 0.16;
        ctx.lineWidth = Math.max(1.5, c * 0.034);
        ctx.lineCap = 'butt';
        ctx.setLineDash([c * 0.06, c * 0.06]);
        ctx.lineDashOffset = live.still ? 0 : -live.now * c * 0.5;
        ctx.beginPath();
        ctx.moveTo(planX(g, AIR_DUCT.x0), planY(g, AIR_DUCT.z));
        ctx.lineTo(planX(g, AIR_DUCT.x1), planY(g, AIR_DUCT.z));
        ctx.stroke();
      }
    } else if (wire.system === 'consoles') {
      const w = (DESK_METRES / PLAN.perCol) * c;
      const h = c * 0.1;
      for (const [dx, dz] of CONSOLE_DESKS) {
        const x = planX(g, dx) - w / 2;
        const y = planY(g, dz) - h / 2;
        ctx.fillStyle = '#05080a';
        ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
        if (on) {
          const grad = ctx.createLinearGradient(0, y, 0, y + h);
          grad.addColorStop(0, '#2fa37d');
          grad.addColorStop(1, '#0f4a40');
          ctx.fillStyle = grad;
          ctx.shadowColor = wire.color;
          ctx.shadowBlur = c * 0.25;
          ctx.fillRect(x, y, w, h);
          ctx.shadowBlur = 0;
          // A trace across the desk's screens.
          ctx.strokeStyle = 'rgba(170, 255, 214, 0.85)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let k = 0; k <= 10; k++) {
            const tx = x + (w * k) / 10;
            const ty = y + h * (0.5 + 0.3 * Math.sin(k * 1.3 + (live.still ? 0 : live.now * 3)));
            if (k === 0) ctx.moveTo(tx, ty);
            else ctx.lineTo(tx, ty);
          }
          ctx.stroke();
        } else {
          ctx.fillStyle = '#0b1419';
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = 'rgba(208, 106, 92, 0.6)';
          ctx.fillRect(x + w * 0.06, y + h * 0.25, h * 0.5, h * 0.5);
        }
      }
    } else {
      // The radio: its mast on the hull at Comms, and its signal going out to port.
      const [x0, , z0, z1] = sealedRoom('comms');
      const x = planX(g, x0);
      const y = planY(g, (z0 + z1) / 2);
      rivet(ctx, x, y, Math.max(1.5, c * 0.04));
      ctx.lineWidth = Math.max(1.5, c * 0.026);
      for (let k = 0; k < 3; k++) {
        const beat = live.still ? 1 : 0.5 + 0.5 * Math.sin(live.now * 5 - k * 1.1);
        ctx.strokeStyle = on ? rgba(wire.color, 0.35 + 0.6 * beat) : `rgba(${BLUE}, 0.22)`;
        if (on) {
          ctx.shadowColor = wire.color;
          ctx.shadowBlur = c * 0.14;
        }
        ctx.beginPath();
        ctx.arc(x, y, c * (0.12 + 0.1 * k), Math.PI * 0.72, Math.PI * 1.28);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

/**
 * Each system in its cell, over the cables: its port, the same connector as its breaker's and lit
 * when its wire is joined, and its name plate.
 */
export function paintSystemsLive(ctx: CanvasRenderingContext2D, g: Geo, tags: Record<SystemKind, string>, live: Live, marks: PortMarks): void {
  for (const wire of BOARD.wires) {
    port(ctx, g, wire, wire.ends[1], live.on(wire.id), marks.pointed === wire.id, isCell(marks.target, wire.ends[1]), live);
    paintSystemTag(ctx, g, wire, tags[wire.system].toUpperCase());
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

/**
 * A port: the one round connector every wire starts and ends at, a dark steel body with a ring in the
 * wire's colour and its symbol inside, glowing once joined. `pointed` is a hint's quick pulse;
 * `target` is the slower, gentler pulse on the port a dragged wire is heading for.
 */
function port(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef, cell: Cell, joined: boolean, pointed: boolean, target: boolean, live: Live): void {
  const { c } = g;
  const [x, y] = cellCentre(g, cell);
  if (target && !joined) {
    const k = live.still ? 0.5 : 0.5 + 0.5 * Math.sin(live.now * targetHz * Math.PI * 2);
    ctx.save();
    ctx.strokeStyle = wire.color;
    ctx.shadowColor = wire.color;
    ctx.shadowBlur = c * 0.18 * (0.4 + k);
    ctx.lineWidth = Math.max(1.5, c * 0.03);
    ctx.globalAlpha = 0.35 + 0.45 * k;
    ctx.beginPath();
    ctx.arc(x, y, c * (0.25 + 0.025 * k), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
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
  joined: boolean;
  pointed: boolean;
  /** A dragged wire is heading for this breaker's port. */
  target: boolean;
}

/**
 * A breaker in its tap cell: its tag above (number and rating, with its colour on the tag's edge),
 * and its port, the same connector as its system's.
 */
export function paintBreaker(ctx: CanvasRenderingContext2D, g: Geo, wire: WireDef, rating: string, state: BreakerState, live: Live): void {
  const { c } = g;
  const [x, y] = cellCentre(g, wire.ends[0]);
  const pad = tilePad(g);
  const inner = c - 2 * pad;
  port(ctx, g, wire, wire.ends[0], state.joined, state.pointed, state.target, live);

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
