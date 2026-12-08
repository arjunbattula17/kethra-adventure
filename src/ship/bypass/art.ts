import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { seededRandom } from './rules';

/**
 * The Bypass box's picture (BypassPanel.ts plays it): a riveted hotwire box on the bulkhead with its
 * cover swung open. The wiring diagram is printed inside the cover. The lock's feed drops from the
 * cabin bus at the top centre. The door's parts stand in a row along the bottom, each over its rating
 * plate, with their wires rising to bare copper ends. The BUS STABILITY gauge, the lock bolt with its
 * three notch lamps, and the red LOCK ISOLATED tag complete the box.
 *
 * Two layers, both SVG on the same grid, so text and hairlines stay sharp at any size:
 * - `buildArt` is everything that holds still; it repaints only when a part reacts or a hint pulses.
 * - `buildLive` sits on top and holds what moves: the feed's lead, the gauge's needle and arc, the
 *   bolt and its lamps, the spark. It also holds the click targets.
 *
 * The feed's copper end rests at the centre of a circle, and the wires' copper ends sit on that
 * circle, so it starts equally far from every wire.
 */

/** The drawing's own units. The panel scales both layers to fit the window. */
export const VIEW = { w: 1160, h: 560 } as const;

const NS = 'http://www.w3.org/2000/svg';
export function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent?: Element): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  parent?.appendChild(node);
  return node;
}

export interface Pt {
  x: number;
  y: number;
}
const f = (n: number): string => n.toFixed(1);
const at = (p: Pt): string => `${f(p.x)} ${f(p.y)}`;
const add = (p: Pt, d: Pt, k = 1): Pt => ({ x: p.x + d.x * k, y: p.y + d.y * k });

// ---------------------------------------------------------------------------------------- the doors

export type PartKind = 'coil' | 'motor' | 'lamp' | 'display' | 'relay';
export interface PartArt {
  kind: PartKind;
  /** The stencilled name on its rating plate; null where soot has taken it (door B). */
  name: StringKey | null;
  /** Its wire's insulation. */
  colour: string;
}
export interface DoorArt {
  /** The parts left to right along the bottom of the box. */
  parts: PartArt[];
  /** Which part each copper end's wire runs to; copper ends are numbered left to right, as the keys. */
  endToPart: readonly number[];
  /** The feed's insulation. */
  feed: string;
  /** Door B: scorched wires, soot in the box's corners, and the names burnt off the parts' plates. */
  sooty: boolean;
}

const YELLOW = '#e2b21f';
const RED = '#c8423c';
const BLUE = '#3a78d6';
const GREEN = '#3ba566';
/**
 * Door B's insulation: scorched, but each wire still its own colour, apart in hue and in lightness
 * (bone, orange, blue, green, violet), so one can be followed through the crossing by eye. None is
 * the feed's yellow: on this door the colour does not give the lock away.
 */
const SCORCHED = ['#cfc8b6', '#d07a2e', '#3f86d6', '#4ea660', '#a9569c'] as const;

/** What the wiring diagram on the cover calls each kind of part. */
const DIAGRAM: Record<PartKind, StringKey> = {
  coil: 'bypass.diagram.lock',
  motor: 'bypass.diagram.motor',
  lamp: 'bypass.diagram.lamp',
  display: 'bypass.diagram.display',
  relay: 'bypass.diagram.relay',
};

/**
 * Door A teaches: its lock's wire is the feed's colour, and every plate names its part. Door B's wires
 * cross on their way down and its plates have lost their names to the fire: only the ratings survive
 * there, and the diagram on the cover still names the parts in their order. Each end's reading is
 * BYPASS[door].volts (tuning.ts), in the order of the copper ends.
 */
export const DOORS: Record<'A' | 'B', DoorArt> = {
  A: {
    parts: [
      { kind: 'coil', name: 'bypass.part.lock', colour: YELLOW },
      { kind: 'motor', name: 'bypass.part.motor', colour: RED },
      { kind: 'lamp', name: 'bypass.part.lamp', colour: BLUE },
      { kind: 'display', name: 'bypass.part.display', colour: GREEN },
    ],
    endToPart: [0, 1, 2, 3],
    feed: YELLOW,
    sooty: false,
  },
  B: {
    parts: [
      { kind: 'lamp', name: null, colour: SCORCHED[0] },
      { kind: 'coil', name: null, colour: SCORCHED[1] },
      { kind: 'relay', name: null, colour: SCORCHED[2] },
      { kind: 'display', name: null, colour: SCORCHED[3] },
      { kind: 'motor', name: null, colour: SCORCHED[4] },
    ],
    // Short runs with four crossings, each wire its own colour (the playtests could not follow the
    // old knot of seven crossings). The lock's wire is still the fourth end.
    endToPart: [2, 0, 4, 1, 3],
    feed: '#a3851f',
    sooty: true,
  },
};

// ---------------------------------------------------------------------------------------- geometry

/** The wiring bay: the feed, the copper ends and the parts. */
const BAY = { x0: 292, x1: 848 };
/** Where the feed comes through the box, where its copper end rests, and how far the wires' ends are from it. */
export const FEED = { grommet: { x: 570, y: 128 }, rest: { x: 570, y: 212 }, reach: 118 };
/** Bare copper at each cut end. */
const COPPER = 18;
const PART_TOP = 396;
const PLATE = { y: 484, h: 40 };
export const GAUGE = { cx: 996, cy: 238, bezel: 104, face: 92, scale: 77, arc: 70, needle: 72, spread: 66 };
/** The bolt slides left in its housing, a notch at a time, as the lock is drawn. */
export const BOLT = { home: 1014, step: 16, y: 405, h: 30, w: 96 };
const LIGHTS = { x: 900, y: 420, gap: 24, r: 9 };
const LAMP = { x: 1104, y: 126 };

export interface End extends Pt {
  /** Outward from the feed's resting point: the direction the wire leaves its copper end. */
  ux: number;
  uy: number;
}

/** The copper ends, left to right, on a circle round the feed's resting point. */
export function endsFor(count: number): End[] {
  const span = 136;
  return Array.from({ length: count }, (_, i) => {
    const deg = count === 1 ? 0 : -span / 2 + (span * i) / (count - 1);
    const a = (deg * Math.PI) / 180;
    const ux = Math.sin(a);
    const uy = Math.cos(a);
    return { x: FEED.rest.x + ux * FEED.reach, y: FEED.rest.y + uy * FEED.reach, ux, uy };
  });
}

function partX(count: number, j: number): number {
  return BAY.x0 + ((BAY.x1 - BAY.x0) / count) * (j + 0.5);
}
function partWidth(count: number): number {
  return (BAY.x1 - BAY.x0) / count;
}

/** A smooth path through the points (Catmull-Rom, drawn as cubic Béziers). */
function smooth(pts: Pt[]): string {
  let d = `M ${at(pts[0])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C ${at(c1)} ${at(c2)} ${at(p2)}`;
  }
  return d;
}

/** Wire `i`'s insulation, from behind its copper end down to its part's terminal. */
export function wirePath(door: 'A' | 'B', i: number): string {
  const art = DOORS[door];
  const e = endsFor(art.endToPart.length)[i];
  const u = { x: e.ux, y: e.uy };
  const s = add(e, u, COPPER);
  const px = partX(art.parts.length, art.endToPart[i]);
  return smooth([s, add(s, u, art.sooty ? 22 : 32), { x: px, y: PART_TOP - 30 }, { x: px, y: PART_TOP + 2 }]);
}

/** Frayed strands at a copper end at `tip`, pointing along `dir`. */
function strands(tip: Pt, dir: Pt): string {
  const n = { x: -dir.y, y: dir.x };
  let d = '';
  for (const k of [-3.2, -1.6, 0, 1.6, 3.2]) {
    const from = add(add(tip, dir, -5), n, k * 0.5);
    const to = add(add(tip, dir, 3 + Math.abs(k) * 0.4), n, k);
    d += `M ${at(from)} L ${at(to)} `;
  }
  return d;
}

/** The feed's lead with its copper end at `tip`, pointing along `dir`. */
export function feedPaths(tip: Pt, dir: Pt): { cable: string; copper: string; strands: string } {
  const g = FEED.grommet;
  const c = add(tip, dir, -COPPER);
  return {
    cable: `M ${at(g)} C ${f(g.x)} ${f(g.y + 46)} ${at(add(c, dir, -44))} ${at(c)}`,
    copper: `M ${at(c)} L ${at(tip)}`,
    strands: strands(tip, dir),
  };
}

/** A point on the gauge's scale `at` of the way across (0..1), `r` from the pivot. */
function gaugePoint(along: number, r: number): Pt {
  const a = ((-GAUGE.spread + along * GAUGE.spread * 2) * Math.PI) / 180;
  return { x: GAUGE.cx + Math.sin(a) * r, y: GAUGE.cy - Math.cos(a) * r };
}
/** The needle's angle, in degrees from straight up, `along` of the way across the scale. */
export function needleAngle(along: number): number {
  return -GAUGE.spread + along * GAUGE.spread * 2;
}
/** The green arc from `from` to `to` (each 0..1 across the scale). */
export function arcPath(from: number, to: number): string {
  const a = gaugePoint(from, GAUGE.arc);
  const b = gaugePoint(to, GAUGE.arc);
  return `M ${at(a)} A ${GAUGE.arc} ${GAUGE.arc} 0 0 1 ${at(b)}`;
}

// ---------------------------------------------------------------------------------------- text

let measurer: CanvasRenderingContext2D | null = null;
/**
 * The largest size, from `px` down to `least`, at which `text` fits `width` in the stencil face
 * (Rajdhani 700, as the CSS draws it), with `spacing` em between letters.
 */
function fit(text: string, px: number, width: number, spacing: number, least: number): number {
  measurer ??= document.createElement('canvas').getContext('2d');
  if (!measurer) return px;
  for (let size = px; size > least; size -= 0.5) {
    measurer.font = `700 ${size}px Rajdhani, 'Segoe UI', sans-serif`;
    if (measurer.measureText(text).width + spacing * size * (text.length - 1) <= width) return size;
  }
  return least;
}
function stencil(text: string, x: number, y: number, px: number, width: number, cls: string, parent: Element, spacing = 0.04, least = 13): SVGTextElement {
  const size = fit(text, px, width, spacing, least);
  const node = el('text', { x: f(x), y: f(y), class: cls, 'text-anchor': 'middle', 'font-size': size, 'letter-spacing': `${spacing}em` }, parent);
  node.textContent = text;
  return node;
}

// ---------------------------------------------------------------------------------------- surfaces

let grimeUrl: string | null = null;
/** Grit, scratches and stains, made once as a tile and laid over every metal surface. */
function grime(): string {
  if (grimeUrl) return grimeUrl;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return '';
  const rnd = seededRandom(0x6b3d);
  // Stains first, wrapped round the tile's edges so the repeat does not show a seam.
  for (let i = 0; i < 7; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 18 + rnd() * 50;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const grad = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        grad.addColorStop(0, `rgba(58, 38, 22, ${0.16 + rnd() * 0.1})`);
        grad.addColorStop(1, 'rgba(58, 38, 22, 0)');
        g.fillStyle = grad;
        g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }
  for (let i = 0; i < 2600; i++) {
    const s = 0.4 + rnd() * 1.3;
    g.fillStyle = rnd() < 0.72 ? `rgba(0, 0, 0, ${0.1 + rnd() * 0.3})` : `rgba(255, 236, 210, ${0.03 + rnd() * 0.07})`;
    g.fillRect(rnd() * size, rnd() * size, s, s);
  }
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const a = rnd() * Math.PI;
    const len = 6 + rnd() * 40;
    g.strokeStyle = `rgba(255, 255, 255, ${0.03 + rnd() * 0.06})`;
    g.lineWidth = 0.6 + rnd() * 0.5;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  grimeUrl = c.toDataURL('image/png');
  return grimeUrl;
}

/** The gradients and patterns, with ids local to this door so two boxes never share one. */
function defs(root: SVGSVGElement, id: (name: string) => string): void {
  const d = el('defs', {}, root);
  const linear = (name: string, stops: [number, string][], x2 = 0, y2 = 1): void => {
    const g = el('linearGradient', { id: id(name), x1: 0, y1: 0, x2, y2 }, d);
    for (const [o, c] of stops) el('stop', { offset: o, 'stop-color': c }, g);
  };
  const radial = (name: string, stops: [number, string][], cx = 0.5, cy = 0.5, r = 0.5): void => {
    const g = el('radialGradient', { id: id(name), cx, cy, r }, d);
    for (const [o, c] of stops) el('stop', { offset: o, 'stop-color': c }, g);
  };
  linear('body', [[0, '#3b4248'], [0.45, '#262b30'], [1, '#15181b']]);
  linear('cover', [[0, '#30363b'], [1, '#1a1d21']], 1, 0.3);
  linear('steel', [[0, '#c4c7c4'], [0.5, '#979c9a'], [1, '#6e7472']], 0.25, 1);
  linear('steel-dark', [[0, '#4a5156'], [1, '#262b2f']]);
  linear('paper', [[0, '#d6cbac'], [0.6, '#c6b893'], [1, '#a8987a']], 1, 1);
  linear('cyl', [[0, 'rgba(0,0,0,0.55)'], [0.22, 'rgba(255,255,255,0.22)'], [0.4, 'rgba(255,255,255,0.05)'], [1, 'rgba(0,0,0,0.6)']], 1, 0);
  linear('motor', [[0, '#3b4146'], [0.25, '#a3a9ad'], [0.5, '#6a7175'], [1, '#22272b']], 1, 0);
  linear('chrome', [[0, '#eef1f2'], [0.3, '#7d8488'], [0.55, '#d3d7d9'], [1, '#3d4347']], 0.6, 1);
  linear('bolt', [[0, '#4b5156'], [0.3, '#e9ecee'], [0.55, '#9aa1a6'], [1, '#30353a']]);
  linear('tag', [[0, '#b3392f'], [1, '#7d221c']], 0.3, 1);
  linear('glass', [[0, 'rgba(255,255,255,0.34)'], [0.45, 'rgba(255,255,255,0.06)'], [1, 'rgba(255,255,255,0)']], 0.6, 1);
  linear('hazard-shade', [[0, 'rgba(0,0,0,0.15)'], [1, 'rgba(0,0,0,0.5)']]);
  radial('face', [[0, '#f3ebd5'], [0.75, '#e4d8b8'], [1, '#c3b490']]);
  radial('recess', [[0, '#16191c'], [1, '#08090b']], 0.5, 0.4, 0.75);
  radial('warm', [[0, 'rgba(255, 176, 96, 0.2)'], [1, 'rgba(255, 176, 96, 0)']], 1, 0, 0.85);
  radial('vignette', [[0.55, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.55)']], 0.55, 0.5, 0.75);
  radial('soot', [[0, 'rgba(6,5,4,0.78)'], [0.6, 'rgba(6,5,4,0.4)'], [1, 'rgba(6,5,4,0)']]);
  radial('screw', [[0, '#c3c8cb'], [0.55, '#6c7377'], [1, '#202427']], 0.38, 0.35, 0.65);
  radial('lamp-red', [[0, '#ffb3a4'], [0.35, '#ff3b2a'], [1, '#6a0c06']], 0.4, 0.38, 0.6);
  radial('lamp-green', [[0, '#d8ffd0'], [0.35, '#45e05a'], [1, '#0b4a14']], 0.4, 0.38, 0.6);
  radial('glow-red', [[0, 'rgba(255,60,40,0.55)'], [1, 'rgba(255,60,40,0)']]);
  radial('glow-green', [[0, 'rgba(80,255,110,0.5)'], [1, 'rgba(80,255,110,0)']]);
  radial('glow-blue', [[0, 'rgba(235,245,255,1)'], [0.25, 'rgba(140,190,255,0.85)'], [1, 'rgba(70,130,255,0)']]);
  radial('glow-warm', [[0, 'rgba(255,214,140,0.85)'], [1, 'rgba(255,170,80,0)']]);

  const grimeTile = el('pattern', { id: id('grime'), width: 256, height: 256, patternUnits: 'userSpaceOnUse' }, d);
  el('image', { href: grime(), width: 256, height: 256 }, grimeTile);
  const stripes = el('pattern', { id: id('hazard'), width: 30, height: 30, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(-45)' }, d);
  el('rect', { width: 30, height: 30, fill: '#15171a' }, stripes);
  el('rect', { width: 15, height: 30, fill: '#c99a2e' }, stripes);
  const brushed = el('pattern', { id: id('brushed'), width: 4, height: 3, patternUnits: 'userSpaceOnUse' }, d);
  el('rect', { width: 4, height: 1, fill: 'rgba(255,255,255,0.07)' }, brushed);
  const coil = el('pattern', { id: id('coil'), width: 6, height: 3.2, patternUnits: 'userSpaceOnUse' }, d);
  el('rect', { width: 6, height: 3.2, fill: '#8d4a1e' }, coil);
  el('rect', { width: 6, height: 1.8, fill: '#d08a4c' }, coil);
}

/** A chamfered rectangle's outline. */
function chamfer(x: number, y: number, w: number, h: number, c: number): string {
  return `${x + c},${y} ${x + w - c},${y} ${x + w},${y + c} ${x + w},${y + h - c} ${x + w - c},${y + h} ${x + c},${y + h} ${x},${y + h - c} ${x},${y + c}`;
}
function screw(x: number, y: number, r: number, parent: Element, url: (n: string) => string, turn = 30): void {
  el('circle', { cx: f(x), cy: f(y), r: r + 0.8, fill: 'rgba(0,0,0,0.6)' }, parent);
  el('circle', { cx: f(x), cy: f(y), r, fill: url('screw') }, parent);
  const a = (turn * Math.PI) / 180;
  const dx = Math.cos(a) * r * 0.7;
  const dy = Math.sin(a) * r * 0.7;
  el('line', { x1: f(x - dx), y1: f(y - dy), x2: f(x + dx), y2: f(y + dy), class: 'bx-screw-slot' }, parent);
}
/** A brushed steel plate, chamfered, screwed at its corners. */
function steelPlate(x: number, y: number, w: number, h: number, parent: Element, url: (n: string) => string, screws = true): SVGGElement {
  const g = el('g', { class: 'bx-steel' }, parent);
  el('polygon', { points: chamfer(x + 1, y + 2, w, h, 5), fill: 'rgba(0,0,0,0.55)' }, g);
  el('polygon', { points: chamfer(x, y, w, h, 5), fill: url('steel'), stroke: '#262a2d', 'stroke-width': 1.2 }, g);
  el('polygon', { points: chamfer(x, y, w, h, 5), fill: url('brushed') }, g);
  el('polygon', { points: chamfer(x, y, w, h, 5), fill: url('grime'), opacity: 0.5 }, g);
  el('polyline', { points: `${x + 5},${y + 1} ${x + w - 5},${y + 1}`, stroke: 'rgba(255,255,255,0.45)', 'stroke-width': 1 }, g);
  if (screws) {
    const r = Math.min(3, h / 9);
    for (const [sx, sy] of [[x + 7, y + 7], [x + w - 7, y + 7], [x + 7, y + h - 7], [x + w - 7, y + h - 7]]) screw(sx, sy, r, g, url, sx * 7 + sy);
  }
  return g;
}
function soot(x: number, y: number, rx: number, ry: number, parent: Element, url: (n: string) => string, opacity = 1): void {
  el('ellipse', { cx: x, cy: y, rx, ry, fill: url('soot'), opacity }, parent);
}

// ---------------------------------------------------------------------------------------- the box

export interface Art {
  root: SVGSVGElement;
  /** The parts, left to right, so one can react to a spark. */
  parts: SVGGElement[];
  /** The feed's rating plate: the reminder that pulses when the right wire goes unfound. */
  feedPlate: SVGGElement;
}

/**
 * Everything that holds still. `volts` are the copper ends' readings (BYPASS[door].volts); `torn` and
 * `pencilled` are door B's torn feed plate and, from Engineering 3, the digit pencilled back in.
 */
export function buildArt(door: 'A' | 'B', volts: readonly number[], opts: { torn: boolean; pencilled: boolean }): Art {
  const art = DOORS[door];
  const id = (name: string): string => `bx${door}-${name}`;
  const url = (name: string): string => `url(#${id(name)})`;
  const root = el('svg', { viewBox: `0 0 ${VIEW.w} ${VIEW.h}`, class: 'bx-art', 'aria-hidden': 'true' });
  defs(root, id);

  // The bulkhead behind the box, and the conduit that brings the cabin bus down to it.
  el('rect', { width: VIEW.w, height: VIEW.h, fill: '#0c0e10' }, root);
  el('rect', { width: VIEW.w, height: VIEW.h, fill: url('grime'), opacity: 0.8 }, root);
  for (const [x, w] of [[FEED.grommet.x - 14, 28], [FEED.grommet.x + 26, 18]] as const) {
    el('rect', { x, y: 0, width: w, height: 46, fill: url('motor') }, root);
    el('rect', { x: x - 4, y: 20, width: w + 8, height: 14, rx: 2, fill: url('chrome'), stroke: '#111', 'stroke-width': 1 }, root);
  }

  buildCover(root, art, url);

  // The box: a chamfered gunmetal shell, its grime, its bevel, and screws round the edge.
  const shell = chamfer(258, 40, 890, 508, 20);
  el('polygon', { points: shell, fill: url('body'), stroke: '#07080a', 'stroke-width': 2 }, root);
  el('polygon', { points: shell, fill: url('grime') }, root);
  el('polygon', { points: chamfer(262, 44, 882, 500, 18), fill: 'none', stroke: 'rgba(255,255,255,0.08)', 'stroke-width': 1.5 }, root);
  for (const [x, y] of [[278, 60], [1128, 60], [278, 528], [1128, 528], [703, 540], [440, 540], [966, 540]]) screw(x, y, 5.5, root, url, x + y);

  // The header: a band of hazard stripes, worn, with the stencilled name plate across its middle.
  const band = el('g', {}, root);
  el('polygon', { points: chamfer(290, 50, 826, 40, 8), fill: url('hazard') }, band);
  el('polygon', { points: chamfer(290, 50, 826, 40, 8), fill: url('hazard-shade') }, band);
  el('polygon', { points: chamfer(290, 50, 826, 40, 8), fill: url('grime') }, band);
  el('polygon', { points: chamfer(290, 50, 826, 40, 8), fill: 'none', stroke: 'rgba(0,0,0,0.7)', 'stroke-width': 1.5 }, band);
  steelPlate(598, 46, 210, 48, root, url, false);
  for (const x of [610, 796]) screw(x, 70, 4, root, url, x);
  const title = t('sign.box.label').toUpperCase();
  stencil(title, 704, 80, 30, 160, 'bx-stencil bx-title-shadow', root, 0.06, 20);
  stencil(title, 703, 79, 30, 160, 'bx-stencil bx-title', root, 0.06, 20);

  // The recess the hardware sits in, then the two back panels: the wiring bay and the instruments.
  el('rect', { x: 278, y: 100, width: 854, height: 434, rx: 4, fill: url('recess'), stroke: '#030405', 'stroke-width': 2 }, root);
  el('rect', { x: 286, y: 108, width: 568, height: 418, rx: 3, fill: '#15181b', stroke: 'rgba(255,255,255,0.05)' }, root);
  el('rect', { x: 286, y: 108, width: 568, height: 418, rx: 3, fill: url('grime') }, root);
  el('rect', { x: 866, y: 108, width: 258, height: 418, rx: 3, fill: '#191c20', stroke: 'rgba(255,255,255,0.06)' }, root);
  el('rect', { x: 866, y: 108, width: 258, height: 418, rx: 3, fill: url('grime') }, root);
  // The recess's shadow under the rim.
  el('rect', { x: 278, y: 100, width: 854, height: 24, fill: 'rgba(0,0,0,0.35)' }, root);
  for (const [x, y] of [[298, 120], [842, 120], [298, 514], [842, 514], [878, 120], [1112, 514]]) screw(x, y, 3.6, root, url, x - y);

  const feedPlate = buildFeedPlate(root, opts, url);
  buildTag(root, url);

  // The parts along the bottom, then their wires, then the copper ends on top.
  const parts = art.parts.map((p, j) => buildPart(root, art, p, j, volts[art.endToPart.indexOf(j)], url));
  const ends = endsFor(art.endToPart.length);
  const wires = el('g', { class: 'bx-wires' }, root);
  ends.forEach((e, i) => {
    const colour = art.parts[art.endToPart[i]].colour;
    const d = wirePath(door, i);
    el('path', { d, class: 'bx-insulation-edge' }, wires);
    el('path', { d, class: 'bx-insulation', stroke: colour }, wires);
    el('path', { d, class: art.sooty ? 'bx-insulation-shine sooty' : 'bx-insulation-shine', transform: 'translate(-1.2 -1.6)' }, wires);
    const u = { x: e.ux, y: e.uy };
    const s = add(e, u, COPPER);
    el('path', { d: `M ${at(s)} L ${at(e)}`, class: 'bx-copper' }, wires);
    el('path', { d: strands(e, { x: -u.x, y: -u.y }), class: 'bx-strands' }, wires);
  });
  // Brass terminals where the wires go into the parts.
  art.parts.forEach((_, j) => {
    const x = partX(art.parts.length, j);
    el('rect', { x: x - 6, y: PART_TOP - 6, width: 12, height: 12, rx: 2, fill: '#a7843f', stroke: '#3c2c10' }, root);
  });

  // The gauge, the bolt, the status lamp's socket.
  buildGauge(root, url, id);
  buildBoltPlate(root, door, url);
  el('circle', { cx: LAMP.x, cy: LAMP.y, r: 13, fill: url('chrome'), stroke: '#08090a' }, root);

  // Door B: soot where the fire reached, kept to bare metal. None of it lies over a wire, a plate or
  // a label: weathering never covers something the player has to read.
  if (art.sooty) {
    for (const [x, y, rx, ry, o] of [
      [322, 78, 46, 20, 0.6],
      [1096, 196, 34, 60, 0.45],
      [846, 300, 22, 110, 0.5],
    ] as const)
      soot(x, y, rx, ry, root, url, o);
  }

  // The light: a warm lamp off to the upper right, the corners falling away into the dark.
  el('rect', { width: VIEW.w, height: VIEW.h, fill: url('warm'), 'pointer-events': 'none' }, root);
  el('rect', { width: VIEW.w, height: VIEW.h, fill: url('vignette'), 'pointer-events': 'none' }, root);

  return { root, parts, feedPlate };
}

/** The cover, swung open on its hinges to the left, the wiring diagram printed on its inside. */
function buildCover(root: SVGSVGElement, art: DoorArt, url: (n: string) => string): void {
  const g = el('g', { class: 'bx-cover' }, root);
  // Its free edge is nearer the eye than its hinged one, so a touch taller.
  el('polygon', { points: '14,52 246,70 246,520 14,538', fill: url('cover'), stroke: '#07080a', 'stroke-width': 2 }, g);
  el('polygon', { points: '14,52 246,70 246,520 14,538', fill: url('grime') }, g);
  el('polygon', { points: '24,64 236,79 236,511 24,526', fill: 'none', stroke: 'rgba(255,255,255,0.07)', 'stroke-width': 2 }, g);
  for (const [x, y] of [[30, 72], [230, 86], [30, 518], [230, 504]]) screw(x, y, 4, g, url, x);
  // The paper: a little grit, and nothing over what is printed on it.
  const paper = '34,104 226,116 226,476 34,488';
  el('polygon', { points: paper, fill: url('paper'), stroke: 'rgba(40,30,20,0.6)' }, g);
  el('polygon', { points: paper, fill: url('grime'), opacity: 0.35 }, g);

  // FEED, the bus down its trunk, an arrow to each part's box: the parts top to bottom as they stand
  // left to right in the box. Large and dark on the pale paper, on both doors.
  const d = el('g', { class: 'bx-diagram' }, g);
  const count = art.parts.length;
  const top = 152;
  const bottom = 440;
  const ys = Array.from({ length: count }, (_, i) => top + ((bottom - top) * i) / (count - 1));
  el('rect', { x: 40, y: 275, width: 62, height: 44, class: 'bx-diagram-box' }, d);
  stencil(t('bypass.diagram.feed').toUpperCase(), 71, 305, 23, 54, 'bx-stencil bx-diagram-text', d, 0.02, 16);
  el('path', { d: `M 102 297 H 114 M 114 ${ys[0]} V ${ys[count - 1]}`, class: 'bx-diagram-line' }, d);
  ys.forEach((y, i) => {
    el('path', { d: `M 114 ${y} H 124`, class: 'bx-diagram-line' }, d);
    el('polygon', { points: `123,${y - 6} 133,${y} 123,${y + 6}`, class: 'bx-diagram-arrow' }, d);
    el('rect', { x: 134, y: y - 20, width: 88, height: 40, class: 'bx-diagram-box' }, d);
    stencil(t(DIAGRAM[art.parts[i].kind]).toUpperCase(), 178, y + 8, 23, 78, 'bx-stencil bx-diagram-text', d, 0.02, 15);
  });
  // The hinges.
  for (const y of [128, 410]) {
    el('rect', { x: 240, y, width: 26, height: 52, rx: 3, fill: url('steel-dark'), stroke: '#07080a' }, root);
    el('rect', { x: 250, y: y - 3, width: 6, height: 58, rx: 3, fill: url('chrome') }, root);
  }
}

/**
 * The feed's plate beside it: "FEED 12V · CABIN BUS". Door B's is torn through its second digit, and
 * the tear is marked as a question: an amber ring round the gap with a "?" in it. The missing digit
 * is on the lock's own plate under the bolt.
 */
function buildFeedPlate(root: SVGSVGElement, opts: { torn: boolean; pencilled: boolean }, url: (n: string) => string): SVGGElement {
  const g = el('g', { class: 'bx-feed-plate' }, root);
  const x = 308;
  const y = 116;
  const w = 236;
  const h = 40;
  el('polygon', { points: chamfer(x - 3, y - 3, w + 6, h + 6, 7), class: 'bx-pulse-ring' }, g);
  steelPlate(x, y, w, h, g, url, false);
  for (const sx of [x + 8, x + w - 8]) screw(sx, y + h / 2, 3, g, url, sx);
  const text = t(opts.torn ? 'bypass.sticker.torn' : 'bypass.sticker').toUpperCase();
  const hole = text.indexOf('_');
  const size = fit(text.replace('_', '2'), 23, w - 34, 0.04, 16);
  const line = y + 28;
  if (hole < 0) {
    stencil(text, x + w / 2, line, size, w - 34, 'bx-stencil bx-plate-text', g, 0.04, size);
    return g;
  }
  // Torn: the text in two halves either side of a gouge the width of one digit.
  measurer ??= document.createElement('canvas').getContext('2d');
  const m = measurer;
  const width = (s: string): number => {
    if (!m) return s.length * size * 0.5;
    m.font = `700 ${size}px Rajdhani, 'Segoe UI', sans-serif`;
    return m.measureText(s).width + 0.04 * size * s.length;
  };
  const before = text.slice(0, hole);
  const after = text.slice(hole + 1);
  const digit = width('2');
  const total = width(before) + digit + width(after);
  const left = x + w / 2 - total / 2;
  const a = el('text', { x: f(left), y: line, class: 'bx-stencil bx-plate-text', 'font-size': size, 'letter-spacing': '0.04em' }, g);
  a.textContent = before;
  const b = el('text', { x: f(left + width(before) + digit), y: line, class: 'bx-stencil bx-plate-text', 'font-size': size, 'letter-spacing': '0.04em' }, g);
  b.textContent = after;
  const gx = left + width(before) + digit / 2;
  el('polygon', { points: `${f(gx - 8)},${y + h} ${f(gx - 9)},${y + 24} ${f(gx - 5)},${y + 10} ${f(gx - 7)},${y} ${f(gx + 7)},${y} ${f(gx + 9)},${y + 14} ${f(gx + 7)},${y + 26} ${f(gx + 9)},${y + h}`, class: 'bx-gouge' }, g);
  if (opts.pencilled) {
    const pencilled = t('bypass.sticker.pencilled').toUpperCase();
    const p = el('text', { x: f(gx), y: line, class: 'bx-pencil', 'text-anchor': 'middle', transform: `rotate(-8 ${f(gx)} ${y + 20})` }, g);
    p.textContent = pencilled[hole] ?? '';
  } else {
    el('circle', { cx: f(gx), cy: y + h / 2, r: 15, class: 'bx-clue-ring' }, g);
    const q = el('text', { x: f(gx), y: line - 1, class: 'bx-stencil bx-clue', 'text-anchor': 'middle', 'font-size': size }, g);
    q.textContent = '?';
  }
  return g;
}

/** The connector the lock's own feed was pulled from, and the red tag hung on it. */
function buildTag(root: SVGSVGElement, url: (n: string) => string): void {
  const sx = 630;
  const sy = 116;
  el('rect', { x: sx, y: sy, width: 58, height: 34, rx: 3, fill: url('steel-dark'), stroke: '#050607', 'stroke-width': 1.5 }, root);
  el('rect', { x: sx + 7, y: sy + 7, width: 44, height: 20, rx: 2, fill: '#07080a' }, root);
  for (let i = 0; i < 4; i++) el('rect', { x: sx + 12 + i * 10, y: sy + 12, width: 5, height: 10, fill: '#8a7444' }, root);
  // The tag's wire, looped through the connector's lug.
  el('path', { d: `M ${sx + 54} ${sy + 4} C ${sx + 70} ${sy - 14} ${sx + 86} ${sy + 4} ${sx + 88} ${sy + 40}`, fill: 'none', stroke: '#8f9497', 'stroke-width': 1.4 }, root);
  const g = el('g', { class: 'bx-tag', transform: 'translate(775 182) rotate(6)' }, root);
  const w = 150;
  const h = 62;
  const shape = `${-w / 2 + 14},${-h / 2} ${w / 2},${-h / 2} ${w / 2},${h / 2} ${-w / 2 + 14},${h / 2} ${-w / 2},${h / 2 - 14} ${-w / 2},${-h / 2 + 14}`;
  el('polygon', { points: shape, fill: 'rgba(0,0,0,0.5)', transform: 'translate(3 4)' }, g);
  el('polygon', { points: shape, fill: url('tag'), stroke: '#3a0d09', 'stroke-width': 1.2 }, g);
  el('polygon', { points: shape, fill: url('grime') }, g);
  el('circle', { cx: -w / 2 + 12, cy: 0, r: 5.5, fill: '#d8d2c6', stroke: '#5c1a14', 'stroke-width': 2 }, g);
  el('circle', { cx: -w / 2 + 12, cy: 0, r: 2.6, fill: '#1a1a1a' }, g);
  stencil(t('bypass.tag.1').toUpperCase(), 9, -5, 17, w - 34, 'bx-stencil bx-tag-text', g, 0.03, 13);
  stencil(t('bypass.tag.2').toUpperCase(), 9, 18, 17, w - 34, 'bx-stencil bx-tag-text', g, 0.03, 13);
}

/** One part: its mount, its hardware, and its rating plate. */
function buildPart(root: SVGSVGElement, art: DoorArt, part: PartArt, j: number, volts: number, url: (n: string) => string): SVGGElement {
  const count = art.parts.length;
  const x = partX(count, j);
  const col = partWidth(count);
  const g = el('g', { class: `bx-part ${part.kind}` }, root);
  const mw = Math.min(col - 14, 108);
  el('rect', { x: f(x - mw / 2), y: PART_TOP - 10, width: f(mw), height: 92, rx: 3, fill: '#0f1113', stroke: '#040506', 'stroke-width': 1.5 }, g);
  el('rect', { x: f(x - mw / 2), y: PART_TOP - 10, width: f(mw), height: 92, rx: 3, fill: url('grime') }, g);
  for (const [sx, sy] of [[x - mw / 2 + 7, PART_TOP - 3], [x + mw / 2 - 7, PART_TOP - 3], [x - mw / 2 + 7, PART_TOP + 75], [x + mw / 2 - 7, PART_TOP + 75]]) screw(sx, sy, 3, g, url, sx);
  const hw = el('g', { class: 'bx-hardware' }, g);
  const top = PART_TOP;
  switch (part.kind) {
    case 'coil': {
      // The lock's solenoid: a copper winding in a steel frame, its plunger out of the top.
      el('rect', { x: x - 34, y: top + 4, width: 68, height: 70, rx: 3, fill: 'none', stroke: url('chrome'), 'stroke-width': 5 }, hw);
      el('rect', { x: x - 27, y: top + 16, width: 54, height: 48, fill: url('coil') }, hw);
      el('rect', { x: x - 27, y: top + 16, width: 54, height: 48, fill: url('cyl') }, hw);
      el('ellipse', { cx: x, cy: top + 40, rx: 40, ry: 34, class: 'bx-coil-glow', fill: url('glow-warm') }, hw);
      el('rect', { x: x - 30, y: top + 10, width: 60, height: 8, rx: 1, fill: url('chrome') }, hw);
      el('rect', { x: x - 30, y: top + 62, width: 60, height: 8, rx: 1, fill: url('chrome') }, hw);
      el('rect', { x: x - 5, y: top + 2, width: 10, height: 10, fill: url('chrome'), class: 'bx-plunger' }, hw);
      break;
    }
    case 'motor': {
      // The door's motor: a ribbed steel drum on its end, its shaft collar on top.
      el('rect', { x: x - 34, y: top + 14, width: 68, height: 58, rx: 4, fill: url('motor'), stroke: '#0a0b0c' }, hw);
      for (let rx = x - 28; rx <= x + 28; rx += 7) el('line', { x1: rx, y1: top + 20, x2: rx, y2: top + 66, stroke: 'rgba(0,0,0,0.55)', 'stroke-width': 2.4 }, hw);
      el('rect', { x: x - 38, y: top + 8, width: 76, height: 10, rx: 2, fill: url('chrome'), stroke: '#0a0b0c' }, hw);
      el('rect', { x: x - 38, y: top + 68, width: 76, height: 8, rx: 2, fill: url('steel-dark') }, hw);
      el('rect', { x: x - 12, y: top + 1, width: 24, height: 9, rx: 2, fill: url('chrome') }, hw);
      break;
    }
    case 'lamp': {
      // The door frame's lamp: a glass envelope round a filament, in a wire cage, on a brass base.
      el('ellipse', { cx: x, cy: top + 36, rx: 38, ry: 36, class: 'bx-lamp-glow', fill: url('glow-warm') }, hw);
      el('rect', { x: x - 18, y: top + 58, width: 36, height: 16, rx: 2, fill: '#9c7a38', stroke: '#3c2c10' }, hw);
      el('rect', { x: x - 20, y: top + 8, width: 40, height: 52, rx: 9, fill: 'rgba(190, 210, 225, 0.16)', stroke: 'rgba(230,240,250,0.45)', 'stroke-width': 1.5 }, hw);
      el('path', { d: `M ${x - 9} ${top + 52} V ${top + 30} l 3 -6 l 3 6 l 3 -6 l 3 6 l 3 -6 V ${top + 52}`, class: 'bx-filament' }, hw);
      for (const cx of [x - 24, x, x + 24]) el('line', { x1: cx, y1: top + 6, x2: cx, y2: top + 60, stroke: url('chrome'), 'stroke-width': 2 }, hw);
      el('rect', { x: x - 20, y: top + 8, width: 40, height: 52, rx: 9, fill: url('glass') }, hw);
      break;
    }
    case 'display': {
      // The door's display: a dark screen in a bezel, dead until it gets current.
      el('rect', { x: x - 38, y: top + 10, width: 76, height: 62, rx: 4, fill: '#1b1e21', stroke: '#050607', 'stroke-width': 1.5 }, hw);
      el('rect', { x: x - 30, y: top + 18, width: 60, height: 44, rx: 2, class: 'bx-screen' }, hw);
      const text = el('text', { x, y: top + 49, class: 'bx-screen-text', 'text-anchor': 'middle' }, hw);
      text.textContent = '88';
      el('rect', { x: x - 30, y: top + 18, width: 60, height: 44, rx: 2, fill: url('glass'), opacity: 0.6 }, hw);
      break;
    }
    case 'relay': {
      // A relay under a clear cap: its small coil and its contacts.
      el('rect', { x: x - 30, y: top + 54, width: 60, height: 20, rx: 2, fill: '#202427', stroke: '#050607' }, hw);
      el('rect', { x: x - 26, y: top + 8, width: 52, height: 48, rx: 4, fill: 'rgba(190, 210, 225, 0.14)', stroke: 'rgba(230,240,250,0.4)', 'stroke-width': 1.5 }, hw);
      el('rect', { x: x - 16, y: top + 22, width: 16, height: 26, fill: url('coil') }, hw);
      el('path', { d: `M ${x + 6} ${top + 48} V ${top + 22} M ${x + 16} ${top + 48} V ${top + 28} M ${x + 6} ${top + 22} L ${x + 18} ${top + 18}`, stroke: '#c8a45c', 'stroke-width': 2, fill: 'none', class: 'bx-contact' }, hw);
      el('rect', { x: x - 26, y: top + 8, width: 52, height: 48, rx: 4, fill: url('glass') }, hw);
      break;
    }
  }
  // The rating plate: the part's name stencilled over its rating. Door B's names are burnt off.
  const pw = Math.min(col - 8, 132);
  steelPlate(x - pw / 2, PLATE.y, pw, PLATE.h, g, url);
  const rating = t('bypass.rating', { v: String(volts) }).toUpperCase();
  if (part.name) {
    stencil(t(part.name).toUpperCase(), x, PLATE.y + 17, 16, pw - 26, 'bx-stencil bx-plate-text', g, 0.03, 13);
    stencil(rating, x, PLATE.y + 35, 16, pw - 26, 'bx-stencil bx-plate-text', g, 0.03, 13);
  } else {
    // The name's line is scorched away; the rating under it is whole.
    soot(x, PLATE.y + 8, pw * 0.4, 7, g, url, 0.8);
    stencil(rating, x, PLATE.y + 34, 21, pw - 26, 'bx-stencil bx-plate-text', g, 0.03, 15);
  }
  return g;
}

/** The BUS STABILITY gauge: a chrome bezel, a cream face, its scale. The arc and the needle are live. */
function buildGauge(root: SVGSVGElement, url: (n: string) => string, id: (n: string) => string): void {
  const { cx, cy } = GAUGE;
  el('circle', { cx, cy: cy + 5, r: GAUGE.bezel + 3, fill: 'rgba(0,0,0,0.6)' }, root);
  el('circle', { cx, cy, r: GAUGE.bezel, fill: url('chrome'), stroke: '#07080a', 'stroke-width': 1.5 }, root);
  el('circle', { cx, cy, r: GAUGE.face + 4, fill: '#15181b' }, root);
  el('circle', { cx, cy, r: GAUGE.face, fill: url('face') }, root);
  el('circle', { cx, cy, r: GAUGE.face, fill: url('grime'), opacity: 0.45 }, root);
  for (let i = 0; i < 6; i++) {
    const a = (i * 60 + 30) * (Math.PI / 180);
    screw(cx + Math.cos(a) * (GAUGE.bezel - 6), cy + Math.sin(a) * (GAUGE.bezel - 6), 3, root, url, i * 40);
  }
  // The scale: a line, a minor tick every twentieth, a major every fifth.
  const s0 = gaugePoint(0, GAUGE.scale);
  const s1 = gaugePoint(1, GAUGE.scale);
  el('path', { d: `M ${at(s0)} A ${GAUGE.scale} ${GAUGE.scale} 0 0 1 ${at(s1)}`, class: 'bx-scale' }, root);
  for (let i = 0; i <= 20; i++) {
    const major = i % 5 === 0;
    const a = gaugePoint(i / 20, GAUGE.scale);
    const b = gaugePoint(i / 20, GAUGE.scale - (major ? 13 : 7));
    el('line', { x1: f(a.x), y1: f(a.y), x2: f(b.x), y2: f(b.y), class: major ? 'bx-tick major' : 'bx-tick' }, root);
  }
  // BUS STABILITY, round the face under the scale.
  const r = 50;
  const span = (84 * Math.PI) / 180;
  const p0 = { x: cx - Math.sin(span) * r, y: cy - Math.cos(span) * r };
  const p1 = { x: cx + Math.sin(span) * r, y: cy - Math.cos(span) * r };
  el('path', { id: id('gauge-text'), d: `M ${at(p0)} A ${r} ${r} 0 0 1 ${at(p1)}`, fill: 'none' }, root);
  const label = el('text', { class: 'bx-stencil bx-gauge-text', 'text-anchor': 'middle' }, root);
  const tp = el('textPath', { href: `#${id('gauge-text')}`, startOffset: '50%' }, label);
  tp.textContent = t('bypass.gauge').toUpperCase();
}

/** The lock's bolt plate: three notch lamps and the housing the bolt slides back into. */
function buildBoltPlate(root: SVGSVGElement, door: 'A' | 'B', url: (n: string) => string): void {
  el('polygon', { points: chamfer(876, 376, 242, 96, 8), fill: url('steel-dark'), stroke: '#050607', 'stroke-width': 1.5 }, root);
  el('polygon', { points: chamfer(876, 376, 242, 96, 8), fill: url('grime') }, root);
  for (const [x, y] of [[886, 386], [1108, 386], [886, 462], [1108, 462]]) screw(x, y, 3.4, root, url, x);
  // The lamps' bezel.
  el('rect', { x: LIGHTS.x - 17, y: LIGHTS.y - 19, width: LIGHTS.gap * 2 + 34, height: 38, rx: 4, fill: '#0c0e10', stroke: 'rgba(255,255,255,0.08)' }, root);
  for (let i = 0; i < 3; i++) el('circle', { cx: LIGHTS.x + i * LIGHTS.gap, cy: LIGHTS.y, r: LIGHTS.r + 2.5, fill: '#050607' }, root);
  // The bolt's housing and collar.
  el('rect', { x: 968, y: BOLT.y - 8, width: 142, height: BOLT.h + 16, rx: 4, fill: '#0a0c0e', stroke: 'rgba(255,255,255,0.08)' }, root);
  el('rect', { x: 966, y: BOLT.y - 12, width: 14, height: BOLT.h + 24, rx: 2, fill: url('chrome'), stroke: '#07080a' }, root);
  if (door === 'B') {
    // Door B: the lock's own plate, riveted under the bolt. The torn feed plate's answer is here.
    steelPlate(876, 484, 242, 38, root, url);
    stencil(t('bypass.plate').toUpperCase(), 997, 512, 24, 206, 'bx-stencil bx-plate-text', root, 0.05, 16);
  } else {
    for (let i = 0; i < 6; i++) el('rect', { x: 920 + i * 26, y: 488, width: 14, height: 30, rx: 3, fill: '#07080a', stroke: 'rgba(255,255,255,0.06)' }, root);
  }
}

// ---------------------------------------------------------------------------------------- what moves

export interface Live {
  root: SVGSVGElement;
  feed: { edge: SVGPathElement; body: SVGPathElement; shine: SVGPathElement; copper: SVGPathElement; strands: SVGPathElement };
  /** The wire under the feed, drawn again on top so it can be followed through a tangle. */
  lift: { edge: SVGPathElement; body: SVGPathElement; shine: SVGPathElement };
  glint: SVGCircleElement;
  burst: SVGGElement;
  /** The joint's steady crackle once the lock is open. */
  joint: SVGGElement;
  arc: SVGPathElement;
  needle: SVGGElement;
  needleShadow: SVGGElement;
  bolt: SVGGElement;
  lights: SVGCircleElement[];
  lamp: SVGGElement;
  ends: SVGGElement[];
  parts: SVGGElement[];
  gauge: SVGGElement;
  /** The feed's copper end as something to take hold of: its grab area and its pulse ring, moved with the tip. */
  feedGrab: SVGGElement;
}

/** The moving layer. `label(i)` is copper end `i`'s accessible name. */
export function buildLive(door: 'A' | 'B', label: (i: number) => string, sparkLabel: string, feedLabel: string): Live {
  const art = DOORS[door];
  const id = (name: string): string => `bx${door}-live-${name}`;
  const url = (name: string): string => `url(#${id(name)})`;
  const root = el('svg', { viewBox: `0 0 ${VIEW.w} ${VIEW.h}`, class: 'bx-live', role: 'group' });
  const d = el('defs', {}, root);
  const radial = (name: string, stops: [number, string][]): void => {
    const g = el('radialGradient', { id: id(name) }, d);
    for (const [o, c] of stops) el('stop', { offset: o, 'stop-color': c }, g);
  };
  radial('blue', [[0, 'rgba(240,248,255,1)'], [0.25, 'rgba(150,200,255,0.85)'], [1, 'rgba(70,130,255,0)']]);
  radial('red', [[0, '#ffb3a4'], [0.35, '#ff3b2a'], [1, '#6a0c06']]);
  radial('green', [[0, '#d8ffd0'], [0.35, '#45e05a'], [1, '#0b4a14']]);
  radial('glow-red', [[0, 'rgba(255,60,40,0.6)'], [1, 'rgba(255,60,40,0)']]);
  radial('glow-green', [[0, 'rgba(80,255,110,0.55)'], [1, 'rgba(80,255,110,0)']]);
  const bolt = el('linearGradient', { id: id('bolt'), x1: 0, y1: 0, x2: 0, y2: 1 }, d);
  for (const [o, c] of [[0, '#4b5156'], [0.3, '#eef1f2'], [0.55, '#9aa1a6'], [1, '#2c3135']] as const) el('stop', { offset: o, 'stop-color': c }, bolt);
  const glass = el('linearGradient', { id: id('glass'), x1: 0, y1: 0, x2: 0.4, y2: 1 }, d);
  for (const [o, c] of [[0, 'rgba(255,255,255,0.4)'], [0.5, 'rgba(255,255,255,0.05)'], [1, 'rgba(255,255,255,0)']] as const) el('stop', { offset: o, 'stop-color': c }, glass);

  const ends = endsFor(art.endToPart.length);

  // The lifted wire, then the feed's lead over it.
  const lift = {
    edge: el('path', { d: '', class: 'bx-insulation-edge bx-lift-edge' }, root),
    body: el('path', { d: '', class: 'bx-insulation' }, root),
    shine: el('path', { d: '', class: art.sooty ? 'bx-insulation-shine sooty' : 'bx-insulation-shine', transform: 'translate(-1.2 -1.6)' }, root),
  };
  el('circle', { cx: FEED.grommet.x, cy: FEED.grommet.y, r: 17, fill: '#0b0c0d', stroke: '#2a2e31', 'stroke-width': 3 }, root);
  const feed = {
    edge: el('path', { d: '', class: 'bx-insulation-edge feed' }, root),
    body: el('path', { d: '', class: 'bx-insulation feed', stroke: art.feed }, root),
    shine: el('path', { d: '', class: 'bx-insulation-shine feed', transform: 'translate(-1.4 -1.4)' }, root),
    copper: el('path', { d: '', class: 'bx-copper feed' }, root),
    strands: el('path', { d: '', class: 'bx-strands feed' }, root),
  };
  el('circle', { cx: FEED.grommet.x, cy: FEED.grommet.y, r: 9, fill: 'none', stroke: '#16181a', 'stroke-width': 5 }, root);

  const glint = el('circle', { cx: 0, cy: 0, r: 13, class: 'bx-glint' }, root);
  const joint = el('g', { class: 'bx-joint' }, root);
  el('circle', { r: 52, fill: url('blue'), class: 'bx-joint-glow' }, joint);
  for (const [i, turn] of [[0, 0], [1, 0.5]] as const) {
    const flick = el('g', { class: `bx-joint-sparks s${i}` }, joint);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + turn;
      const r1 = 20 + ((k * 5 + i * 3) % 4) * 8;
      el('line', { x1: f(Math.cos(a) * 7), y1: f(Math.sin(a) * 7), x2: f(Math.cos(a) * r1), y2: f(Math.sin(a) * r1 + 3), class: k % 3 ? 'bx-spark-line' : 'bx-spark-line hot' }, flick);
    }
  }
  el('path', { d: 'M -16 -5 L -5 -2 L -9 7 L 3 2 L 14 10 M 2 -14 L 0 -3 L 10 -7', class: 'bx-crackle' }, joint);
  const burst = el('g', { class: 'bx-burst' }, root);
  el('circle', { r: 46, fill: url('blue'), class: 'bx-burst-glow' }, burst);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + (i % 2) * 0.2;
    const r0 = 6 + (i % 3) * 2;
    const r1 = 24 + ((i * 7) % 5) * 7;
    el('line', { x1: f(Math.cos(a) * r0), y1: f(Math.sin(a) * r0), x2: f(Math.cos(a) * r1), y2: f(Math.sin(a) * r1 + (i % 4) * 2), class: i % 3 ? 'bx-spark-line' : 'bx-spark-line hot' }, burst);
  }
  el('polygon', { points: '0,-13 3,-4 12,-6 6,1 11,9 2,5 -2,13 -4,4 -12,6 -6,0 -11,-8 -3,-5', class: 'bx-burst-core' }, burst);

  // The gauge's arc and needle, and the glass over them.
  const arc = el('path', { d: '', class: 'bx-arc' }, root);
  const needleShadow = el('g', { class: 'bx-needle-shadow', transform: 'translate(3 4)' }, root);
  const shadowInner = el('g', {}, needleShadow);
  el('path', { d: `M ${GAUGE.cx - 2.4} ${GAUGE.cy + 18} L ${GAUGE.cx} ${GAUGE.cy - GAUGE.needle} L ${GAUGE.cx + 2.4} ${GAUGE.cy + 18} Z`, fill: 'rgba(0,0,0,0.28)' }, shadowInner);
  const needle = el('g', { class: 'bx-needle' }, root);
  el('path', { d: `M ${GAUGE.cx - 2.6} ${GAUGE.cy + 18} L ${GAUGE.cx} ${GAUGE.cy - GAUGE.needle} L ${GAUGE.cx + 2.6} ${GAUGE.cy + 18} Z`, fill: '#c62d22' }, needle);
  el('circle', { cx: GAUGE.cx, cy: GAUGE.cy, r: 8, fill: '#1c1f22', stroke: '#050607', 'stroke-width': 1.5 }, root);
  el('circle', { cx: GAUGE.cx - 2, cy: GAUGE.cy - 2, r: 2.5, fill: 'rgba(255,255,255,0.35)' }, root);
  el('path', { d: `M ${GAUGE.cx - 78} ${GAUGE.cy - 20} A ${GAUGE.face} ${GAUGE.face} 0 0 1 ${GAUGE.cx + 40} ${GAUGE.cy - 82} Q ${GAUGE.cx - 30} ${GAUGE.cy - 60} ${GAUGE.cx - 78} ${GAUGE.cy - 20} Z`, fill: url('glass'), 'pointer-events': 'none' }, root);

  // The bolt and its three notch lamps; the box's status lamp.
  const boltG = el('g', { class: 'bx-bolt' }, root);
  el('rect', { x: 0, y: BOLT.y, width: BOLT.w, height: BOLT.h, rx: 5, fill: url('bolt'), stroke: '#15181b' }, boltG);
  el('rect', { x: BOLT.w - 10, y: BOLT.y + 2, width: 8, height: BOLT.h - 4, rx: 3, fill: 'rgba(0,0,0,0.25)' }, boltG);
  for (const gx of [18, 30]) el('line', { x1: gx, y1: BOLT.y + 2, x2: gx, y2: BOLT.y + BOLT.h - 2, stroke: 'rgba(0,0,0,0.35)', 'stroke-width': 1.5 }, boltG);
  const lights = [0, 1, 2].map((i) => {
    const c = el('circle', { cx: LIGHTS.x + i * LIGHTS.gap, cy: LIGHTS.y, r: LIGHTS.r, class: 'bx-notch' }, root);
    c.style.setProperty('--on', url('green'));
    return c;
  });
  const lamp = el('g', { class: 'bx-status-lamp' }, root);
  el('circle', { cx: LAMP.x, cy: LAMP.y, r: 26, fill: url('glow-red'), class: 'glow red' }, lamp);
  el('circle', { cx: LAMP.x, cy: LAMP.y, r: 26, fill: url('glow-green'), class: 'glow green' }, lamp);
  el('circle', { cx: LAMP.x, cy: LAMP.y, r: 9, fill: url('red'), class: 'bulb red' }, lamp);
  el('circle', { cx: LAMP.x, cy: LAMP.y, r: 9, fill: url('green'), class: 'bulb green' }, lamp);

  // The click targets: each copper end with its key, and on door A each part (its wire is plain to see).
  const targets = el('g', { class: 'bx-targets' }, root);
  const endGroups = ends.map((e, i) => {
    const g = el('g', { class: 'bx-end', role: 'button', tabindex: 0, 'aria-pressed': 'false', 'aria-label': label(i) }, targets);
    const u = { x: e.ux, y: e.uy };
    el('circle', { cx: f(e.x + u.x * 12), cy: f(e.y + u.y * 12), r: 30, class: 'bx-end-hit' }, g);
    const key = keyPos(e);
    el('rect', { x: f(key.x - 13), y: f(key.y - 13), width: 26, height: 26, rx: 4, class: 'bx-key' }, g);
    const text = el('text', { x: f(key.x), y: f(key.y + 6), class: 'bx-key-text', 'text-anchor': 'middle' }, g);
    text.textContent = String(i + 1);
    return g;
  });
  const parts =
    door === 'A'
      ? art.parts.map((_, j) => {
          const x = partX(art.parts.length, j);
          const w = partWidth(art.parts.length) - 8;
          const g = el('g', { class: 'bx-part-hit' }, targets);
          el('rect', { x: f(x - w / 2), y: PART_TOP - 14, width: f(w), height: PLATE.y + PLATE.h - PART_TOP + 14, rx: 4 }, g);
          return g;
        })
      : [];
  const gauge = el('g', { class: 'bx-gauge-hit', role: 'button', 'aria-label': sparkLabel }, targets);
  el('circle', { cx: GAUGE.cx, cy: GAUGE.cy, r: GAUGE.bezel }, gauge);
  // The feed's copper end, to drag onto a wire's end: a ring that pulses round it, and a grab area.
  // Last, so it is over everything else that takes a pointer. Placed at the tip by the panel.
  const feedGrab = el('g', { class: 'bx-feed-grab', 'aria-label': feedLabel }, targets);
  el('circle', { r: 22, class: 'bx-feed-pulse' }, feedGrab);
  el('circle', { r: 30, class: 'bx-feed-hit' }, feedGrab);

  return { root, feed, lift, glint, burst, joint, arc, needle, needleShadow: shadowInner, bolt: boltG, lights, lamp, ends: endGroups, parts, gauge, feedGrab };
}

/** Where copper end `e`'s key sits: just off its wire, on the side away from the parts. */
function keyPos(e: End): Pt {
  let p = { x: e.uy, y: -e.ux };
  if (p.y > 1e-6 || (Math.abs(p.y) <= 1e-6 && p.x < 0)) p = { x: -p.x, y: -p.y };
  return { x: e.x + e.ux * 30 + p.x * 26, y: e.y + e.uy * 30 + p.y * 26 };
}
