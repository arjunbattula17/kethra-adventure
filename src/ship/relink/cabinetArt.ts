import { mulberry32 } from '../../core/rng';
import { t } from '../../content/strings';
import { RELINK_CABINET as C } from '../../content/tuning';
import { TAU, down, grey, screw, shade } from './art';
import type { Geo } from './art';
import { BOARD } from './board';
import { AMBER, BLACK, COOL, cable, spot, steel, words } from './materials';
import type { Ctx } from './materials';

/**
 * What is painted round Relink's board (cabinet.ts, DECISIONS D-67): the steel cabinet it hangs in, pried open. Behind the
 * board a dark back plate under a cool strip light; at its left what has been torn out and burnt, at its right the gauge,
 * the breakers, the lamps and the label. All of it is duller than the board and none of it is in a circuit's colour, so
 * that nothing here can be taken for a wire. Its door is doorArt.ts's.
 *
 * Sizes are in `u`, a cell of the board, or less where the window has little room beside it. Everything in this file holds
 * still; what moves (the loose cables, the needle, the breakers, the lamps) has its own calls, for a canvas over this one.
 */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** With less than this to a cell of the cabinet's (CSS pixels) there is no room beside the board, and nothing is put there. */
export const LEAST = 14;

/** Where everything is, in CSS pixels from the window's corner. */
export interface Plan {
  w: number;
  h: number;
  u: number;
  board: Box;
  /** The cabinet's opening, the width of the steel round it, and how far in its back plate is, as drawn. */
  hole: Box;
  rim: number;
  deep: number;
  /** The room at each side of the board: from the cabinet's edge to the board's frame. */
  sides: readonly [Box, Box];
  duct: Box;
  /** The burnt connector's place, on its rail. */
  plug: Box;
  /** Where the sparking cable has marked the board's frame. */
  scorch: { x: number; y: number };
  gauge: { x: number; y: number; r: number };
  breakers: readonly Box[];
  lamps: Box;
  label: Box;
  conduit: { x: number; y: number };
  /** The door's hinge, its size, and how much of it, from the hinge, the window shows once it is open. */
  door: Box & { seen: number };
}

/** How far down the board's left edge the sparking cable has marked its frame, as a share of the board's height. */
const SCORCH = 0.53;

/** Where on the dial a load is, 0 to 1: from the lower left, over the top, to the lower right. */
const dial = (k: number): number => ((150 + 240 * k) * Math.PI) / 180;

/** `clear`: how far down the line over the board reaches. Nothing at the sides begins above that. */
export function planCabinet(w: number, h: number, board: Box, clear: number, cell: number): Plan {
  const side = Math.max(0, Math.min(board.x, w - board.x - board.w));
  const bay = Math.min(C.BAY * cell, side * C.BAY_MOST);
  const u = bay / C.BAY;
  const rim = u * 0.25;
  const lip = Math.max(4, Math.min(cell * 0.11, board.y * 0.25));
  const hole = { x: board.x - bay, y: lip, w: board.w + 2 * bay, h: h - 2 * lip };
  const deep = u * 0.28;
  const from = Math.max(clear + u * 0.12, hole.y + deep + u * 0.1);
  const room = hole.y + hole.h - from;
  const right = board.x + board.w;
  // Half way between the cables tied along the frame and the cabinet's wall.
  const mid = right + u * 1.2;
  const r = u * 0.7;
  const gauge = { x: mid, y: from + r, r };
  const row = gauge.y + r + u * 0.19;
  const wide = u * 0.44;
  const breakers = Array.from({ length: C.BREAKERS.COUNT }, (_, i) => ({ x: mid + (i - (C.BREAKERS.COUNT - 1) / 2) * u * 0.49 - wide / 2, y: row, w: wide, h: u * 0.76 }));
  const lamps = { x: mid - u * 0.72, y: row + u * 0.76 + u * 0.15, w: u * 1.44, h: u * 0.2 };
  const label = { x: mid - u * 0.76, y: lamps.y + lamps.h + u * 0.24, w: u * 1.52, h: u * 0.72 };
  const doorW = hole.w + 2 * rim;
  const eye = C.DOOR.EYE * w;
  const turn = (C.DOOR.OPEN * Math.PI) / 180;
  const hinge = hole.x - rim;
  return {
    w,
    h,
    u,
    board,
    hole,
    rim,
    deep,
    sides: [
      { x: hole.x, y: hole.y, w: bay, h: hole.h },
      { x: right, y: hole.y, w: bay, h: hole.h },
    ],
    duct: { x: hole.x + deep, y: from, w: bay - deep - u * 0.26, h: u * 0.42 },
    plug: { x: hole.x + deep + u * 0.62, y: from + Math.min(room * 0.7, u * 6.9), w: u * 0.94, h: u * 0.62 },
    scorch: { x: board.x, y: board.y + board.h * SCORCH },
    gauge,
    breakers,
    lamps,
    label,
    conduit: { x: right + u * 1.42, y: label.y + label.h + u * 0.46 },
    door: { x: hinge, y: 0, w: doorW, h, seen: Math.min(doorW, (hinge * eye) / ((w / 2) * Math.sin(turn) - eye * Math.cos(turn)) + u * 0.1) },
  };
}

// ------------------------------------------------------------------ what burnt

/** Soot, where something burnt: a dark middle, uneven at the edge and thrown outward, and a brown tide line round it. */
function soot(ctx: Ctx, x: number, y: number, rx: number, ry: number, much: number, seed: number): void {
  const rand = mulberry32(seed);
  spot(ctx, x, y, rx * 1.25, ry * 1.2, '70, 40, 18', much * 0.5);
  for (let i = 0; i < 8; i++) {
    const a = rand() * TAU;
    const off = 0.5 * rand();
    const size = 0.42 + rand() * 0.4;
    spot(ctx, x + Math.cos(a) * rx * off, y + Math.sin(a) * ry * off, rx * size, ry * size, BLACK, much * (0.24 + rand() * 0.2));
  }
  for (let i = 0; i < 26; i++) {
    const a = rand() * TAU;
    const [from, to] = [0.3 + rand() * 0.3, 0.75 + rand() * 0.5];
    ctx.strokeStyle = `rgba(6, 5, 4, ${(much * (0.08 + rand() * 0.2)).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.8, rx * (0.012 + rand() * 0.03));
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * rx * from, y + Math.sin(a) * ry * from);
    ctx.lineTo(x + Math.cos(a) * rx * to, y + Math.sin(a) * ry * to);
    ctx.stroke();
  }
  spot(ctx, x, y, rx * 0.5, ry * 0.45, BLACK, much * 0.8);
}

/** Smoke's way up a wall from whatever is burning at its foot: thick there, wider and thinner as it climbs. */
function plume(ctx: Ctx, x: number, y: number, wide: number, tall: number, much: number, seed: number): void {
  const rand = mulberry32(seed);
  for (let i = 0; i < 22; i++) {
    const k = i / 21;
    const w = wide * (0.42 + 0.7 * k) * (0.8 + rand() * 0.4);
    spot(ctx, x + (rand() - 0.5) * wide * 0.8 * k + wide * 0.2 * Math.sin(k * 4.4), y - tall * k, w, tall * 0.16, i % 3 ? BLACK : '58, 34, 16', much * 0.42 * (1 - k) ** 1.3);
  }
}

/** The mark the sparking cable has left on the board's frame, painted on to it: on the steel alone, and nowhere in the opening. */
export function paintScorch(ctx: Ctx, g: Geo): void {
  const y = g.h * SCORCH;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, g.gx - g.c * 0.165, g.h);
  ctx.clip();
  soot(ctx, g.c * 0.05, y, g.c * 0.42, g.c * 0.8, 1, 9);
  // The arc has bitten into the edge: bare metal, and beads of it that ran.
  const rand = mulberry32(4);
  for (let i = 0; i < 6; i++) {
    const [bx, by] = [g.c * (0.055 + rand() * 0.05), y + (rand() - 0.5) * g.c * 0.26];
    const r = g.c * (0.006 + rand() * 0.011);
    ctx.fillStyle = rand() < 0.5 ? '#84705a' : '#54453a';
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ the cabinet, from outside in

/** The wall it is let into, in the amber of the emergency lights: only the right of it shows, past the door. */
function wall(ctx: Ctx, p: Plan): void {
  const { w, h, u } = p;
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  steel(ctx, 0, h, ['#1b1f23', '#14171a', '#0d0f11']);
  if (u < LEAST) return;
  const from = p.hole.x + p.hole.w + p.rim;
  // Its plates, and two conduits down it.
  for (const y of [h * 0.31, h * 0.74]) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(from, y, w - from, 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(from, y + 2, w - from, 1);
    for (let x = from + u * 0.3; x < w; x += u * 1.4) screw(ctx, x, y - u * 0.16, u * 0.045, x);
  }
  for (const [at, wide] of [[0.86, 0.3], [1.3, 0.2]] as const) {
    const x = from + u * at;
    const pipe = ctx.createLinearGradient(x - (u * wide) / 2, 0, x + (u * wide) / 2, 0);
    for (const [k, v] of [[0, 22], [0.3, 62], [0.5, 50], [1, 16]] as const) pipe.addColorStop(k, grey(v));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.fillRect(x - (u * wide) / 2 - u * 0.1, 0, u * wide, h);
    ctx.fillStyle = pipe;
    ctx.fillRect(x - (u * wide) / 2, 0, u * wide, h);
    for (let y = h * 0.16 + at * u; y < h; y += h * 0.34) {
      ctx.fillStyle = grey(48);
      ctx.fillRect(x - u * wide * 0.7, y, u * wide * 1.4, u * 0.14);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(x - u * wide * 0.7, y, u * wide * 1.4, 1);
    }
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  spot(ctx, w + u * 0.5, h * 0.1, w * 0.34, h * 0.8, AMBER, 0.34);
  ctx.restore();
}

/** The steel round the opening, its rubber seal, the door's hinges and the keepers its latches go into. */
function rim(ctx: Ctx, p: Plan): void {
  const { hole, u, h } = p;
  const outer = { x: hole.x - p.rim, w: hole.w + 2 * p.rim };
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(outer.x + outer.w, 0, u * 0.16, h);
  ctx.beginPath();
  ctx.rect(outer.x, -2, outer.w, h + 4);
  ctx.rect(hole.x, hole.y, hole.w, hole.h);
  steel(ctx, 0, h, ['#565d64', '#40464c', '#2c3135'], 'evenodd');
  // Its edges: turned to the strip light inside, to the room's amber outside.
  const side = (x: number, wide: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, 0, wide, h);
  };
  side(outer.x, 1.5, 'rgba(255, 255, 255, 0.24)');
  side(outer.x + outer.w - 2, 2, 'rgba(255, 170, 84, 0.5)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  spot(ctx, outer.x + outer.w, h * 0.1, u * 0.7, h * 0.7, AMBER, 0.24);
  ctx.restore();
  ctx.lineWidth = u * 0.06;
  ctx.strokeStyle = '#0a0b0c';
  ctx.strokeRect(hole.x - u * 0.03, hole.y - u * 0.03, hole.w + u * 0.06, hole.h + u * 0.06);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
  ctx.strokeRect(hole.x - u * 0.065, hole.y - u * 0.065, hole.w + u * 0.13, hole.h + u * 0.13);
  for (const k of [0.13, 0.5, 0.87]) {
    const y = h * k;
    const tall = u * 0.86;
    const wide = u * 0.2;
    const knuckle = ctx.createLinearGradient(outer.x - wide / 2, 0, outer.x + wide / 2, 0);
    for (const [at, v] of [[0, 30], [0.35, 150], [0.55, 96], [1, 26]] as const) knuckle.addColorStop(at, grey(v));
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(outer.x - wide / 2 - 1, y - tall / 2 + (i * tall) / 3 - 1, wide + 2, tall / 3 + 1);
      ctx.fillStyle = knuckle;
      ctx.fillRect(outer.x - wide / 2, y - tall / 2 + (i * tall) / 3, wide, tall / 3 - 1.5);
    }
  }
  for (const k of [0.24, 0.42]) {
    const x = hole.x + hole.w + p.rim * 0.32;
    ctx.fillStyle = '#08090a';
    ctx.beginPath();
    ctx.roundRect(x, h * k, p.rim * 0.4, u * 0.42, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

/** Inside: four short walls going back to a plate, the strip light under the top one, and the shadow of the board. */
function inside(ctx: Ctx, p: Plan): void {
  const { hole, deep, u, board } = p;
  const [x0, y0, x1, y1] = [hole.x, hole.y, hole.x + hole.w, hole.y + hole.h];
  const v = Math.min(deep * 0.55, hole.y * 1.4);
  const quad = (...at: number[]) => {
    ctx.beginPath();
    for (let i = 0; i < at.length; i += 2) ctx.lineTo(at[i], at[i + 1]);
    ctx.closePath();
  };
  ctx.beginPath();
  ctx.rect(x0 + deep, y0 + v, hole.w - 2 * deep, hole.h - 2 * v);
  steel(ctx, y0, hole.h, ['#2d343a', '#20252a', '#191d21', '#121518']);
  quad(x0, y0, x0 + deep, y0 + v, x0 + deep, y1 - v, x0, y1);
  steel(ctx, y0, hole.h, ['#343b41', '#23282d', '#17191c']);
  quad(x1, y0, x1 - deep, y0 + v, x1 - deep, y1 - v, x1, y1);
  steel(ctx, y0, hole.h, ['#2b3137', '#1a1e22', '#101215']);
  quad(x0, y0, x1, y0, x1 - deep, y0 + v, x0 + deep, y0 + v);
  steel(ctx, y0, v, ['#1b1f23', '#262c31']);
  quad(x0, y1, x1, y1, x1 - deep, y1 - v, x0 + deep, y1 - v);
  steel(ctx, y1 - v, v, ['#1d2125', '#15181b']);
  // Dark in the corners where they meet.
  for (const [x, way] of [[x0 + deep, 1], [x1 - deep, -1]] as const) {
    const corner = ctx.createLinearGradient(x, 0, x + way * u * 0.34, 0);
    corner.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
    corner.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = corner;
    ctx.fillRect(Math.min(x, x + way * u * 0.34), y0 + v, u * 0.34, hole.h - 2 * v);
  }

  // The strip light, and what it lights: bright on the plate close under it, and hardly there half way down.
  const long = board.w * 0.94;
  const lx = board.x + (board.w - long) / 2;
  const tall = Math.max(4, Math.min(u * 0.075, board.y * 0.16));
  const ly = y0 + v * 0.55;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, hole.w, hole.h);
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  spot(ctx, x0 + hole.w / 2, ly, hole.w * 0.62, hole.h * 0.5, COOL, 0.2);
  spot(ctx, x0 + hole.w / 2, ly, hole.w * 0.5, hole.h * 0.13, COOL, 0.3);
  // The room's own light reaches in past the door, to the side away from it.
  spot(ctx, x0 + deep, hole.h * 0.62, u * 1.7, hole.h * 0.42, AMBER, 0.13);
  ctx.restore();
  ctx.fillStyle = '#15191d';
  ctx.beginPath();
  ctx.roundRect(lx - u * 0.12, ly - tall * 0.9, long + u * 0.24, tall * 1.9, tall * 0.5);
  ctx.fill();
  const tube = ctx.createLinearGradient(lx, 0, lx + long, 0);
  for (const [at, c] of [[0, '#7f9aab'], [0.04, '#e6f6ff'], [0.96, '#e6f6ff'], [1, '#7f9aab']] as const) tube.addColorStop(at, c);
  ctx.fillStyle = tube;
  ctx.beginPath();
  ctx.roundRect(lx, ly - tall * 0.42, long, tall * 0.84, tall * 0.42);
  ctx.fill();

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = u * 0.42 * ctx.getTransform().a;
  ctx.shadowOffsetY = u * 0.12 * ctx.getTransform().a;
  ctx.fillStyle = '#0b0d0f';
  ctx.fillRect(board.x + u * 0.08, board.y + u * 0.08, board.w - u * 0.16, board.h - u * 0.16);
  ctx.restore();
}

// ------------------------------------------------------------------ the left: what is torn out

/** Slotted trunking, broken into: the loose cables hang out of the bottom of it (cabinet.ts). */
function duct(ctx: Ctx, p: Plan): void {
  const { duct: d, u } = p;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillRect(d.x + u * 0.05, d.y + u * 0.07, d.w, d.h);
  ctx.beginPath();
  ctx.rect(d.x, d.y, d.w, d.h);
  steel(ctx, d.y, d.h, ['#4d545a', '#3b4147', '#2b3035']);
  const every = u * 0.135;
  const rand = mulberry32(5);
  for (let x = d.x + every * 0.6; x < d.x + d.w - every * 0.5; x += every) {
    const broken = rand() < 0.24;
    ctx.fillStyle = '#0c0e10';
    ctx.fillRect(x, d.y + d.h * (broken ? 0.3 : 0.44), every * 0.42, d.h * (broken ? 0.72 : 0.46));
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.fillRect(d.x, d.y, d.w, 1.2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(d.x, d.y + d.h * 0.3, d.w, 1.2);
}

/** The connector the sparking cable was in, on its rail: two terminals that are whole, and it, melted, with its soot over it. */
function plug(ctx: Ctx, p: Plan): void {
  const { plug: b, u, hole, deep } = p;
  const left = hole.x + deep;
  const right = p.board.x - u * 0.16;
  plume(ctx, b.x + b.w * 0.8, b.y + b.h * 0.3, u * 0.46, u * 2.1, 1, 21);
  const y = b.y + b.h * 0.36;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.fillRect(left, y + u * 0.06, right - left, u * 0.24);
  ctx.beginPath();
  ctx.rect(left, y, right - left, u * 0.24);
  steel(ctx, y, u * 0.24, ['#767e85', '#4b5157', '#6b7278', '#2f3438']);
  for (let x = left + u * 0.1; x < right; x += u * 0.24) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(x, y + u * 0.09, u * 0.12, u * 0.06);
  }
  // A cable's stump, down and away into the floor of the cabinet, and one from each terminal that is whole.
  const floor = hole.y + hole.h;
  const down_ = (x: number, to: number, wide: number, colour: string) => {
    const path = new Path2D();
    path.moveTo(x, b.y + b.h * 0.8);
    path.bezierCurveTo(x, b.y + b.h + u * 0.9, to, floor - u * 1.3, to, floor + 4);
    cable(ctx, path, wide, colour, 0.8);
  };
  ctx.lineCap = 'butt';
  down_(left + u * 0.17, left + u * 0.2, u * 0.085, '#4b4f53');
  down_(left + u * 0.41, left + u * 0.36, u * 0.085, '#5a5341');
  down_(b.x + b.w * 0.45, left + u * 0.84, u * 0.17, '#45291f');
  for (const x of [left + u * 0.07, left + u * 0.31]) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(x + 2, b.y - u * 0.02 + 3, u * 0.2, b.h * 1.02);
    ctx.beginPath();
    ctx.rect(x, b.y - u * 0.02, u * 0.2, b.h * 1.02);
    steel(ctx, b.y, b.h, ['#6f7068', '#54564f', '#3c3e39']);
    for (const k of [0.2, 0.78]) screw(ctx, x + u * 0.1, b.y + b.h * k, u * 0.05, k * 9);
  }
  // Itself: it has run at one corner and set again.
  const [x, w, h] = [b.x, b.w, b.h];
  const body = new Path2D();
  body.moveTo(x, b.y + h * 0.08);
  body.lineTo(x + w * 0.06, b.y);
  body.lineTo(x + w * 0.62, b.y + h * 0.02);
  body.bezierCurveTo(x + w * 0.76, b.y + h * 0.03, x + w * 0.84, b.y + h * 0.16, x + w * 0.96, b.y + h * 0.2);
  body.bezierCurveTo(x + w * 1.02, b.y + h * 0.34, x + w * 0.95, b.y + h * 0.5, x + w * 0.99, b.y + h * 0.7);
  body.bezierCurveTo(x + w * 1.01, b.y + h * 1.02, x + w * 0.9, b.y + h * 1.3, x + w * 0.86, b.y + h * 1.04);
  body.bezierCurveTo(x + w * 0.8, b.y + h * 0.92, x + w * 0.74, b.y + h * 1.0, x + w * 0.7, b.y + h * 1.02);
  body.bezierCurveTo(x + w * 0.66, b.y + h * 1.2, x + w * 0.6, b.y + h * 1.12, x + w * 0.58, b.y + h * 1.0);
  body.lineTo(x + w * 0.05, b.y + h);
  body.lineTo(x, b.y + h * 0.92);
  body.closePath();
  ctx.save();
  ctx.translate(3, 4);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fill(body);
  ctx.restore();
  ctx.fillStyle = down(ctx, b.y, h, ['#3d3a35', '#2a2723', '#171513']);
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  spot(ctx, x + w * 0.88, b.y + h * 0.6, w * 0.6, h * 0.9, BLACK, 0.95);
  spot(ctx, x + w * 0.56, b.y + h * 0.5, w * 0.24, h * 0.7, '120, 62, 22', 0.4);
  ctx.restore();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(255, 236, 210, 0.16)';
  ctx.stroke(body);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const px = x + w * (0.17 + col * 0.21);
      const py = b.y + h * (0.32 + row * 0.38);
      const gone = col === 3 || (col === 2 && row === 1);
      ctx.fillStyle = '#060606';
      ctx.beginPath();
      ctx.arc(px, py, u * 0.062, 0, TAU);
      ctx.fill();
      if (gone) continue;
      ctx.fillStyle = col === 2 ? '#5b3a1e' : '#a57a3f';
      ctx.beginPath();
      ctx.arc(px, py, u * 0.036, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 240, 210, 0.35)';
      ctx.beginPath();
      ctx.arc(px - u * 0.012, py - u * 0.012, u * 0.012, 0, TAU);
      ctx.fill();
    }
  }
}

// ------------------------------------------------------------------ the right: what is still in its place

/** Five cables from the breakers, tied along the board's frame, and down through the floor. */
function bundle(ctx: Ctx, p: Plan): void {
  const { u, board, hole } = p;
  const x = board.x + board.w + u * 0.17;
  const top = p.breakers[0].y + p.breakers[0].h * 0.8;
  const from = p.breakers[0].x + p.breakers[0].w * 0.6;
  const floor = hole.y + hole.h;
  const turn = u * 1.15;
  ctx.lineCap = 'butt';
  // Where each is held to the frame.
  const ties = [0.16, 0.42, 0.7, 0.93].map((k) => top + turn + (floor - top - turn - u * 0.3) * k);
  for (const y of ties) {
    ctx.beginPath();
    ctx.rect(board.x + board.w - u * 0.07, y - u * 0.075, u * 0.16, u * 0.15);
    steel(ctx, y - u * 0.075, u * 0.15, ['#8a9299', '#474d53']);
  }
  (['#3b4046', '#4d332d', '#38423c', '#575039', '#353e48'] as const).forEach((colour, i) => {
    const off = (i - 2) * u * 0.064;
    const path = new Path2D();
    path.moveTo(from + off * 1.5, top);
    path.bezierCurveTo(from + off * 1.5, top + turn * 0.7, x + off, top + turn * 0.42, x + off, top + turn);
    // They do not lie quite straight between two ties.
    let y = top + turn;
    for (const [k, to] of [...ties, floor + 4].entries()) {
      const sag = Math.sin(i * 2.1 + k * 1.7) * u * 0.022;
      path.bezierCurveTo(x + off + sag, y + (to - y) * 0.35, x + off + sag, y + (to - y) * 0.65, x + off, to);
      y = to;
    }
    cable(ctx, path, u * 0.078, colour, 0.8);
  });
  for (const [i, y] of ties.entries()) {
    const wide = u * 0.42;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((i % 2 ? 1 : -1) * 0.05);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(-wide / 2, -u * 0.02, wide, u * 0.09);
    ctx.fillStyle = down(ctx, -u * 0.04, u * 0.08, ['#b4b2a8', '#7d7c75']);
    ctx.fillRect(-wide / 2, -u * 0.04, wide, u * 0.08);
    ctx.fillRect(wide * 0.26, -u * 0.066, u * 0.1, u * 0.13);
    // Its tail, cut long.
    ctx.strokeStyle = '#8f8d84';
    ctx.lineWidth = u * 0.045;
    ctx.beginPath();
    ctx.moveTo(wide * 0.4, 0);
    ctx.quadraticCurveTo(wide * 0.62, u * 0.02, wide * 0.6, u * (0.13 + 0.05 * (i % 3)));
    ctx.stroke();
    ctx.restore();
  }
}

/** The dial of BUS LOAD, without its needle. */
function gauge(ctx: Ctx, p: Plan): void {
  const { x, y, r } = p.gauge;
  const disc = (radius: number, style: string | CanvasGradient, dx = 0, dy = 0) => {
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, radius, 0, TAU);
    ctx.fill();
  };
  disc(r * 1.05, 'rgba(0, 0, 0, 0.5)', r * 0.04, r * 0.08);
  const ring = ctx.createLinearGradient(x - r, y - r, x + r * 0.8, y + r);
  for (const [at, v] of [[0, 170], [0.35, 92], [0.6, 60], [1, 112]] as const) ring.addColorStop(at, grey(v));
  disc(r, ring);
  disc(r * 0.9, '#0d0f11');
  const face = ctx.createRadialGradient(x - r * 0.2, y - r * 0.3, 0, x, y, r * 0.86);
  for (const [at, c] of [[0, '#c3baa0'], [0.7, '#a89f84'], [1, '#746c59']] as const) face.addColorStop(at, c);
  disc(r * 0.86, face);
  const arc = (from: number, to: number, wide: number, colour: string) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = r * wide;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.68, dial(from), dial(to));
    ctx.stroke();
  };
  ctx.lineCap = 'butt';
  arc(0, 0.12, 0.11, '#8f3129');
  arc(0.12, C.LOAD.GREEN, 0.025, '#2a2823');
  arc(C.LOAD.GREEN, 1, 0.13, '#2f8a4c');
  for (let i = 0; i <= 20; i++) {
    const a = dial(i / 20);
    const long = i % 5 === 0 ? 0.17 : 0.085;
    ctx.strokeStyle = '#23211d';
    ctx.lineWidth = Math.max(1, r * (i % 5 === 0 ? 0.034 : 0.018));
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.76, y + Math.sin(a) * r * 0.76);
    ctx.lineTo(x + Math.cos(a) * r * (0.76 - long), y + Math.sin(a) * r * (0.76 - long));
    ctx.stroke();
  }
  // Its figures, clear of where the needle rests and of where it ends up.
  for (const [k, off, n] of [[0.085, 0.5, '0'], [0.5, 0.42, '50'], [1.03, 0.46, '100']] as const) words(ctx, n, x + Math.cos(dial(k)) * r * off, y + Math.sin(dial(k)) * r * off, r * 0.18, '#2a2823', { space: 0 });
  words(ctx, t('relink.cabinet.load'), x, y + r * 0.56, r * 0.205, '#23211d', { space: 0.03 });
}

/** The three breakers on their rail, without their levers; and the bar the five lamps are in. */
function breakers(ctx: Ctx, p: Plan): void {
  const { u, breakers: all, lamps } = p;
  const [a, z] = [all[0], all[all.length - 1]];
  const ry = a.y + a.h * 0.32;
  ctx.beginPath();
  ctx.rect(a.x - u * 0.16, ry, z.x + z.w - a.x + u * 0.32, u * 0.26);
  steel(ctx, ry, u * 0.26, ['#767e85', '#4b5157', '#6b7278', '#2f3438']);
  for (const b of all) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.roundRect(b.x + 3, b.y + 4, b.w, b.h, u * 0.03);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, u * 0.03);
    steel(ctx, b.y, b.h, ['#5b6167', '#474d52', '#31363a']);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // The step its switch is on, the slot in it, and a terminal above and below.
    ctx.fillStyle = down(ctx, b.y + b.h * 0.2, b.h * 0.6, ['#30353a', '#24282c']);
    ctx.fillRect(b.x, b.y + b.h * 0.2, b.w, b.h * 0.6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(b.x, b.y + b.h * 0.2, b.w, 1);
    ctx.fillStyle = '#08090a';
    ctx.beginPath();
    ctx.roundRect(b.x + b.w * 0.24, b.y + b.h * 0.27, b.w * 0.52, b.h * 0.46, u * 0.03);
    ctx.fill();
    for (const k of [0.1, 0.9]) screw(ctx, b.x + b.w / 2, b.y + b.h * k, u * 0.045, b.x * k);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(lamps.x + 2, lamps.y + 3, lamps.w, lamps.h);
  ctx.beginPath();
  ctx.roundRect(lamps.x, lamps.y, lamps.w, lamps.h, lamps.h * 0.3);
  steel(ctx, lamps.y, lamps.h, ['#1d2023', '#0e1012']);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** HIGH VOLTAGE: a yellow plate, dulled and chipped, with a bolt in a triangle. */
function label(ctx: Ctx, p: Plan): void {
  const { label: b, u } = p;
  const [big, small] = t('relink.cabinet.warning').split(' · ');
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  ctx.rotate(-0.012);
  ctx.translate(-b.w / 2, -b.h / 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(2, 3, b.w, b.h);
  ctx.beginPath();
  ctx.roundRect(0, 0, b.w, b.h, u * 0.04);
  steel(ctx, 0, b.h, ['#ad8a2a', '#95741f', '#785b17']);
  const ink = '#15130e';
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.2, u * 0.024);
  ctx.beginPath();
  ctx.roundRect(u * 0.045, u * 0.045, b.w - u * 0.09, b.h - u * 0.09, u * 0.025);
  ctx.stroke();
  const [tx, ty, s] = [b.w * 0.17, b.h * 0.38, u * 0.21];
  ctx.fillStyle = ink;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(tx, ty - s);
  ctx.lineTo(tx + s * 0.98, ty + s * 0.72);
  ctx.lineTo(tx - s * 0.98, ty + s * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ad8a2a';
  ctx.beginPath();
  for (const [x, y] of [[0.12, -0.62], [-0.3, 0.12], [-0.02, 0.12], [-0.14, 0.6], [0.32, -0.12], [0.04, -0.12]] as const) ctx.lineTo(tx + x * s, ty + y * s);
  ctx.closePath();
  ctx.fill();
  words(ctx, big, b.w * 0.63, b.h * 0.36, u * 0.215, ink, { space: 0.02, most: b.w * 0.62 });
  words(ctx, small, b.w * 0.5, b.h * 0.76, u * 0.132, ink, { space: 0.03, most: b.w * 0.88 });
  // Chips, and a corner that has lifted.
  const rand = mulberry32(77);
  ctx.fillStyle = 'rgba(30, 34, 38, 0.85)';
  for (let i = 0; i < 9; i++) {
    const along = rand();
    const edge = rand() < 0.5 ? rand() * u * 0.03 : b.h - rand() * u * 0.03;
    ctx.beginPath();
    ctx.arc(along * b.w, edge, u * (0.008 + rand() * 0.02), 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(b.w - u * 0.15, 0);
  ctx.lineTo(b.w, u * 0.11);
  ctx.lineTo(b.w, 0);
  ctx.closePath();
  ctx.fillStyle = '#20262b';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(b.w - u * 0.15, 0);
  ctx.lineTo(b.w, u * 0.11);
  ctx.lineTo(b.w - u * 0.13, u * 0.12);
  ctx.closePath();
  ctx.fillStyle = '#7e6a3a';
  ctx.fill();
  ctx.restore();
}

/** A conduit out of the cabinet's wall, cut short: two cables hang out of it. */
function conduit(ctx: Ctx, p: Plan): void {
  const { u, conduit: at, hole, deep } = p;
  const right = hole.x + hole.w - deep;
  const wide = u * 0.32;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.fillRect(at.x, at.y - wide / 2 + u * 0.08, right - at.x, wide);
  ctx.beginPath();
  ctx.rect(at.x, at.y - wide / 2, right - at.x, wide);
  steel(ctx, at.y - wide / 2, wide, ['#3b4147', '#858d94', '#4c5258', '#1c1f22']);
  ctx.beginPath();
  ctx.rect(right - u * 0.14, at.y - wide * 0.66, u * 0.14, wide * 1.32);
  steel(ctx, at.y - wide * 0.66, wide * 1.32, ['#4a5056', '#979fa6', '#50565c', '#202327']);
  // Its open end.
  ctx.fillStyle = '#8b9299';
  ctx.beginPath();
  ctx.ellipse(at.x, at.y, wide * 0.24, wide / 2, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#070809';
  ctx.beginPath();
  ctx.ellipse(at.x, at.y, wide * 0.18, wide * 0.4, 0, 0, TAU);
  ctx.fill();
}

/** Somebody's screwdriver, in a spring clip on the cabinet's edge. */
function screwdriver(ctx: Ctx, p: Plan): void {
  const { hole, rim: wide, u, h } = p;
  ctx.save();
  ctx.translate(hole.x + hole.w + wide * 0.56, h * 0.6);
  ctx.rotate(0.03);
  const r = u * 0.098;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.fillRect(-r * 0.6, 0, r * 2, u * 0.74);
  ctx.fillRect(r * 0.2, u * 0.7, r * 0.7, u * 0.85);
  // The shaft, and its blade.
  const shaft = ctx.createLinearGradient(-r * 0.3, 0, r * 0.3, 0);
  for (const [at, v] of [[0, 70], [0.35, 214], [0.6, 130], [1, 52]] as const) shaft.addColorStop(at, grey(v));
  ctx.fillStyle = shaft;
  ctx.fillRect(-r * 0.27, u * 0.7, r * 0.54, u * 0.74);
  ctx.beginPath();
  ctx.moveTo(-r * 0.27, u * 1.42);
  ctx.lineTo(-r * 0.42, u * 1.52);
  ctx.lineTo(-r * 0.3, u * 1.62);
  ctx.lineTo(r * 0.3, u * 1.62);
  ctx.lineTo(r * 0.42, u * 1.52);
  ctx.lineTo(r * 0.27, u * 1.42);
  ctx.closePath();
  ctx.fill();
  // The handle: dull orange, ribbed, with a dark cap.
  const handle = ctx.createLinearGradient(-r, 0, r, 0);
  for (const [at, c] of [[0, '#5a2a10'], [0.3, '#c06a2c'], [0.55, '#9c5020'], [1, '#3a1a0a']] as const) handle.addColorStop(at, c);
  ctx.fillStyle = handle;
  ctx.beginPath();
  ctx.moveTo(-r, u * 0.09);
  ctx.quadraticCurveTo(-r, 0, 0, 0);
  ctx.quadraticCurveTo(r, 0, r, u * 0.09);
  ctx.lineTo(r, u * 0.52);
  ctx.quadraticCurveTo(r * 0.62, u * 0.6, r * 0.72, u * 0.66);
  ctx.lineTo(r * 0.5, u * 0.72);
  ctx.lineTo(-r * 0.5, u * 0.72);
  ctx.lineTo(-r * 0.72, u * 0.66);
  ctx.quadraticCurveTo(-r * 0.62, u * 0.6, -r, u * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(20, 8, 2, 0.4)';
  for (const x of [-0.5, 0.05, 0.6]) ctx.fillRect(r * x, u * 0.1, r * 0.17, u * 0.4);
  // The clip.
  ctx.beginPath();
  ctx.roundRect(-r * 1.35, u * 0.84, r * 2.7, u * 0.13, 2);
  steel(ctx, u * 0.84, u * 0.13, ['#aeb5bb', '#5b6167']);
  ctx.restore();
}

/** The whole of the cabinet that holds still, as large as the window. */
export function paintCabinet(ctx: Ctx, p: Plan): void {
  wall(ctx, p);
  inside(ctx, p);
  // Beside a board that all but fills the window there is steel, and no room for anything on it.
  const room = p.u >= LEAST;
  if (room) {
    soot(ctx, p.scorch.x + p.u * 0.02, p.scorch.y, p.u * 0.6, p.u * 0.78, 0.85, 9);
    duct(ctx, p);
    plug(ctx, p);
    bundle(ctx, p);
    breakers(ctx, p);
    gauge(ctx, p);
    label(ctx, p);
    conduit(ctx, p);
  }
  rim(ctx, p);
  if (room) screwdriver(ctx, p);
}

// ------------------------------------------------------------------ what moves

/** Where a cable hangs and what it is: from its top, how long, how wide, how it bends by itself, and its colour. */
export interface Loose {
  /** Which side of the board: 0 left, 1 right. */
  side: 0 | 1;
  x: number;
  y: number;
  long: number;
  wide: number;
  bend: number;
  colour: string;
  phase: number;
  sparks?: boolean;
}

/** The cables hanging out at each side: three from the trunking, the longest of which sparks, and two from the conduit. */
export function looseCables(p: Plan): Loose[] {
  if (p.u < LEAST) return [];
  const { u, duct: d, conduit: c, scorch } = p;
  const y = d.y + d.h * 0.86;
  const x = (k: number) => p.board.x - k * u;
  return [
    { side: 0, x: x(1.7), y, long: Math.min(u * 2.9, (scorch.y - y) * 0.68), wide: u * 0.135, bend: -0.16, colour: '#4a4f54', phase: 0.4 },
    { side: 0, x: x(0.62), y, long: Math.min(u * 1.75, (scorch.y - y) * 0.42), wide: u * 0.1, bend: 0.12, colour: '#77736a', phase: 2.6 },
    { side: 0, x: x(1.16), y, long: scorch.y - y - u * 0.1, wide: u * 0.165, bend: 0.36, colour: '#543226', phase: 1.5, sparks: true },
    { side: 1, x: c.x + u * 0.05, y: c.y + u * 0.03, long: u * 1.5, wide: u * 0.11, bend: 0.2, colour: '#6b6458', phase: 3.4 },
    { side: 1, x: c.x - u * 0.02, y: c.y + u * 0.05, long: u * 2.35, wide: u * 0.14, bend: -0.3, colour: '#43484d', phase: 0.9 },
  ];
}

/** A loose cable as it hangs, swung by `swing` radians: from its top to the copper at its end. Returns the end, and which way it points. */
export function paintLoose(ctx: Ctx, c: Loose, u: number, swing: number): { x: number; y: number; way: number } {
  const n = 12;
  const at = (s: number): [number, number] => {
    // It leaves sideways out of the conduit, and hangs from there; and it remembers how it was coiled.
    const out = c.side === 1 ? -u * 0.16 * Math.sin(Math.min(1, s * 5) * (Math.PI / 2)) : 0;
    const bend = c.bend * u * (0.9 * Math.sin(s * 2.7) - 0.25 * Math.sin(s * 6.1));
    return [c.x + out + bend + Math.sin(swing) * c.long * s ** 1.4, c.y + c.long * s * Math.cos(swing)];
  };
  const path = new Path2D();
  let [px, py] = at(0);
  path.moveTo(px, py);
  let way = Math.PI / 2;
  for (let i = 1; i <= n; i++) {
    const [x, y] = at(i / n);
    way = Math.atan2(y - py, x - px);
    path.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
    if (i === n) path.lineTo(x, y);
    [px, py] = [x, y];
  }
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  cable(ctx, path, c.wide, c.colour);
  // The cut end: the sheath's edge, what is inside it, and the strands, every one its own way.
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(way);
  const w = c.wide;
  ctx.fillStyle = shade(c.colour, -0.8);
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.16, w * 0.5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#77705f';
  ctx.fillRect(0, -w * 0.26, w * 0.5, w * 0.52);
  const rand = mulberry32(Math.round(c.phase * 100));
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const k = (i - 4) / 4;
    const long = w * (0.85 + rand() * 0.95);
    ctx.strokeStyle = rand() < 0.4 ? '#c98d52' : '#8a572c';
    ctx.lineWidth = Math.max(0.8, w * 0.07);
    ctx.beginPath();
    ctx.moveTo(w * 0.46, k * w * 0.2);
    ctx.quadraticCurveTo(w * 0.5 + long * 0.5, k * w * 0.3, w * 0.46 + long, k * w * (0.75 + rand() * 0.5) + (rand() - 0.5) * w * 0.3);
    ctx.stroke();
  }
  ctx.restore();
  return { x: px + Math.cos(way) * w * 0.9, y: py + Math.sin(way) * w * 0.9, way };
}

/** The spark off a cable's end, `k` of the way through it: a small star of short lines, a little light, and two embers falling. */
export function paintSpark(ctx: Ctx, x: number, y: number, u: number, k: number, seed: number): void {
  const rand = mulberry32(seed);
  const bright = (1 - k) ** 1.6;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  spot(ctx, x, y, u * 0.55, u * 0.55, '120, 176, 255', 0.34 * bright);
  spot(ctx, x, y, u * 0.12, u * 0.12, '236, 246, 255', 0.95 * bright);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 7; i++) {
    let a = rand() * TAU;
    let [px, py] = [x, y];
    const far = u * C.SPARK.REACH * (0.35 + rand() * 0.65) * (0.4 + 0.6 * Math.min(1, k * 4));
    ctx.strokeStyle = `rgba(214, 232, 255, ${(0.85 * bright).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.8, u * 0.013);
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let step = 0; step < 3; step++) {
      a += (rand() - 0.5) * 1.5;
      px += Math.cos(a) * (far / 3);
      py += Math.sin(a) * (far / 3);
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const way = (rand() - 0.5) * u * 0.5;
    const ey = y + u * (0.1 + 0.85 * k * k) + rand() * u * 0.1;
    ctx.fillStyle = `rgba(255, 176, 84, ${(0.9 * (1 - k)).toFixed(3)})`;
    ctx.fillRect(x + way * k, ey, u * 0.022, u * 0.022);
  }
  ctx.restore();
}

/** The needle of BUS LOAD at `load`, 0 to 1, and the glass over it. */
export function paintNeedle(ctx: Ctx, p: Plan, load: number): void {
  const { x, y, r } = p.gauge;
  const blade = (dx: number, dy: number, style: string) => {
    ctx.save();
    ctx.translate(x + dx, y + dy);
    ctx.rotate(dial(load));
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, -r * 0.045);
    ctx.lineTo(r * 0.7, -r * 0.01);
    ctx.lineTo(r * 0.7, r * 0.01);
    ctx.lineTo(-r * 0.2, r * 0.045);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  blade(r * 0.02, r * 0.045, 'rgba(0, 0, 0, 0.3)');
  blade(0, 0, '#7c1d15');
  const hub = ctx.createRadialGradient(x - r * 0.03, y - r * 0.04, 0, x, y, r * 0.11);
  hub.addColorStop(0, '#6a7178');
  hub.addColorStop(1, '#14171a');
  ctx.fillStyle = hub;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.11, 0, TAU);
  ctx.fill();
  // The glass: the strip light in the top of it, and a soft sheen down one side.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.86, 0, TAU);
  ctx.clip();
  const sheen = ctx.createLinearGradient(x - r * 0.8, y - r * 0.8, x + r * 0.3, y + r * 0.4);
  sheen.addColorStop(0, 'rgba(226, 242, 255, 0.26)');
  sheen.addColorStop(0.42, 'rgba(226, 242, 255, 0.05)');
  sheen.addColorStop(0.44, 'rgba(226, 242, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  ctx.restore();
}

/** A breaker's lever, from tripped (0, down) to made (1, up), and the flag that says which. */
export function paintLever(ctx: Ctx, b: Box, up: number): void {
  const x = b.x + b.w * 0.29;
  const w = b.w * 0.42;
  const y = b.y + b.h * 0.5;
  const throw_ = b.h * 0.2;
  const tip = y + throw_ * Math.cos(Math.PI * up);
  const flag = up < 0.5 ? '#a3372c' : '#37a35c';
  ctx.fillStyle = flag;
  const behind = up < 0.5 ? b.y + b.h * 0.3 : b.y + b.h * 0.58;
  ctx.fillRect(x, behind, w, b.h * 0.12);
  // It stands out toward the eye half way, and is a thick slab of plastic all the way.
  const out = Math.sin(Math.PI * up);
  const top = Math.min(tip, y) - b.h * (0.04 + 0.03 * out);
  const tall = Math.abs(tip - y) + b.h * (0.09 + 0.1 * out);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(x + 2, top + 3, w, tall);
  ctx.fillStyle = down(ctx, top, tall, ['#e2dfd3', '#b9b5a6', '#7f7c70']);
  ctx.beginPath();
  ctx.roundRect(x, top, w, tall, b.w * 0.07);
  ctx.fill();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  for (const k of [0.3, 0.5, 0.7]) ctx.fillRect(x + w * 0.16, top + tall * k, w * 0.68, 1.2);
}

/** The five lamps: as many green as there are circuits joined, the rest red. `fresh`: how new the last of them is, 1 to 0. */
export function paintLamps(ctx: Ctx, p: Plan, joined: number, fresh: number): void {
  const { lamps: b } = p;
  const n = BOARD.wires.length;
  const step = b.w / n;
  for (let i = 0; i < n; i++) {
    const on = i < joined;
    const colour = on ? '#46d67c' : '#c8382e';
    const x = b.x + step * (i + 0.5);
    const y = b.y + b.h / 2;
    const w = step * 0.56;
    const h = b.h * 0.42;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    spot(ctx, x, y, step * 0.72, b.h * 1.15, on ? '70, 214, 124' : '200, 56, 46', on ? 0.34 + (i === joined - 1 ? 0.4 * fresh : 0) : 0.2);
    ctx.restore();
    ctx.fillStyle = shade(colour, on ? 0.1 : -0.12);
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, h * 0.4);
    ctx.fill();
    ctx.fillStyle = shade(colour, 0.55, 0.8);
    ctx.fillRect(x - w * 0.34, y - h * 0.3, w * 0.68, Math.max(1, h * 0.18));
  }
}

/** One speck of dust in the air, at its place in a side. */
export function paintSpeck(ctx: Ctx, x: number, y: number, r: number, much: number, warm: boolean): void {
  ctx.fillStyle = `rgba(${warm ? '255, 204, 150' : '196, 226, 246'}, ${much.toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}
