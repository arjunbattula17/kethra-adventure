import * as THREE from 'three';
import { ORION } from '../../content/tuning';
import { t } from '../../content/strings';
import { PAINT_CONTEXT } from '../../core/paintCanvas';
import { mulberry32 } from '../../core/rng';
import { motion } from '../../motion';
import { hipX } from './gait';
import type { GaitPose } from './gait';
import type { Lamp } from './mind';
import { AXLE_PIECE, LEG_PIECE, LEG_REACH, PAD_PIECE, PIECES, SLEEVE_PIECE, SLEEVE_REACH, posePieces } from './rig';

/**
 * ORION's body: four tall slabs of dark painted steel side by side on one axle. Each slab is a
 * sleeve that swings about the axle, a leg that slides out of the sleeve's lower end, and a flat
 * pad on the leg's ankle. It has no head, face or hands: what it is doing shows in how it stands
 * and in a few small lamps, amber and cool white, and a display the size of a hand.
 *
 * It is one mesh with one material, so one draw call on every tier. Its thirteen rigid pieces
 * (rig.ts) share that mesh: each frame the pose of the walk gives every piece its place, and the
 * vertices are written there. Nothing is written while it stands still or is out of sight, and
 * only twenty times a second when it is far off.
 *
 * The lamps are not lights. Their faces read a second set of texture coordinates into a strip of
 * eight texels, one a lamp, and lighting a lamp is writing its texel. The ship's power stages
 * (interior/power.ts) do not know this material; the caller says which state the lamps are in.
 */

/** How much of a slab stands above the axle; SLEEVE_REACH of it hangs below. */
const HEAD = ORION.HEIGHT - ORION.AXLE;
/** The upright edges of a sleeve are cut back this far. */
const CUT = 0.012;
/** The two bands let into a sleeve, as heights from the axle, and how deep they are let in. */
const BANDS = [
  [-0.03, 0.03],
  [-0.54, -0.5],
] as const;
const BAND_DEPTH = 0.006;
/** A leg, from the pad's underside up: where its ankle, its tapered end and its top are, and its half width and depth. */
const ANKLE = 0.018;
const SHIN_FOOT = 0.09;
const SHIN_TAPER = 0.14;
const SHIN_W = 0.088;
const SHIN_D = 0.116;
const SHIN_TOE = 0.066;
/**
 * A pad: half its width and depth, how much of each side and of each end is cut away at a corner,
 * and its thickness. It is narrow and its corners are cut so that, turned on its ankle, it stays
 * clear of the pad beside it.
 */
const PAD_W = 0.08;
const PAD_D = 0.125;
const PAD_CUT_W = 0.03;
const PAD_CUT_D = 0.07;
const PAD_H = 0.028;
/** The pad's outline from above, corner by corner. */
const PLATE: readonly (readonly [number, number])[] = [
  [PAD_W, -PAD_D + PAD_CUT_D],
  [PAD_W - PAD_CUT_W, -PAD_D],
  [-PAD_W + PAD_CUT_W, -PAD_D],
  [-PAD_W, -PAD_D + PAD_CUT_D],
  [-PAD_W, PAD_D - PAD_CUT_D],
  [-PAD_W + PAD_CUT_W, PAD_D],
  [PAD_W - PAD_CUT_W, PAD_D],
  [PAD_W, PAD_D - PAD_CUT_D],
];
/** A lamp's face stands this far proud of the steel it is set in. */
const PROUD = 0.0025;

/** The skin is painted once, this many pixels square. */
const SKIN = 1024;
/** A place on the skin: its left, bottom, right and top as texture coordinates. */
type Patch = readonly [number, number, number, number];
/** Half a pixel in from each edge, so the paint next door never shows. */
const patch = (x: number, y: number, w: number, h: number): Patch => [(x + 0.5) / SKIN, 1 - (y + h - 0.5) / SKIN, (x + w - 0.5) / SKIN, 1 - (y + 0.5) / SKIN];
const FACE_W = 172;
const FACE_H = 1000;
/** The four broad faces as someone facing the body sees them, left to right; the other side shows the same four. */
const FACES = [0, 1, 2, 3].map((k) => patch(4 + k * 176, 12, FACE_W, FACE_H));
const SIDE = patch(712, 12, 224, FACE_H);
const EDGE = patch(712, 12, 8, FACE_H);
const SHIN = patch(944, 12, 76, 420);
const SOLE = patch(944, 440, 76, 100);
const STEEL = patch(944, 548, 76, 60);
const CAP = patch(944, 616, 76, 100);
const BOSS = patch(944, 724, 76, 76);
const GLASS = patch(944, 808, 76, 40);

/** The lamps, as places in the strip of texels. 0 is unlit steel. */
const LAMP_TEXELS = 8;
const CORNER = 1;
const MARKER = 2;
const COLLAR = 3;
const LINE = 4;
const CURSOR = 7;
/**
 * What is lit on a broad face: which face (0 to 3, left to right as someone facing the body sees
 * them), from where to where across it (0 to 1, the same way), between which heights from the
 * axle, and which lamp it is. Lamp 0 is the display's dark glass, which the lines and the cursor
 * after it sit on. No two are a pair, side by side and alike: two lamps at one height read as eyes.
 */
const LIT: readonly (readonly [face: number, s0: number, s1: number, y0: number, y1: number, lamp: number])[] = [
  [0, 0.13, 0.25, 0.232, 0.256, CORNER],
  [1, 0.2, 0.8, 0.058, 0.068, COLLAR],
  [1, 0.2, 0.8, -0.235, -0.165, 0],
  [1, 0.26, 0.66, -0.187, -0.179, LINE],
  [1, 0.26, 0.54, -0.203, -0.195, LINE + 1],
  [1, 0.26, 0.6, -0.219, -0.211, LINE + 2],
  [1, 0.7, 0.75, -0.224, -0.21, CURSOR],
  [3, 0.74, 0.86, -0.628, -0.62, LINE],
  [3, 0.74, 0.86, -0.648, -0.64, LINE + 1],
  [3, 0.74, 0.86, -0.668, -0.66, LINE + 2],
];
/** The marker lamp on each outer side: between which heights from the axle, and half its width. */
const SIDE_LAMP = [0.198, 0.226, 0.014] as const;

type Point = readonly [number, number, number];

/** The mesh as it is being put together: plain lists, turned into typed arrays at the end. */
class Shell {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly uv: number[] = [];
  readonly lamp: number[] = [];
  readonly piece: number[] = [];
  readonly index: number[] = [];

  /**
   * One flat face of a piece. `out` is roughly the way it faces, which settles the order of its
   * corners; `at` gives each corner's place on the skin.
   */
  face(piece: number, corners: readonly Point[], out: Point, at: (p: Point) => readonly [number, number], lamp = 0): void {
    const [a, b, c] = corners;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const flip = nx * out[0] + ny * out[1] + nz * out[2] < 0;
    const length = Math.hypot(nx, ny, nz) * (flip ? -1 : 1);
    nx /= length;
    ny /= length;
    nz /= length;
    const first = this.position.length / 3;
    for (const p of corners) {
      this.position.push(p[0], p[1], p[2]);
      this.normal.push(nx, ny, nz);
      this.uv.push(...at(p));
      this.lamp.push((lamp + 0.5) / LAMP_TEXELS, 0.5);
      this.piece.push(piece);
    }
    for (let k = 1; k < corners.length - 1; k++) {
      if (flip) this.index.push(first, first + k + 1, first + k);
      else this.index.push(first, first + k, first + k + 1);
    }
  }
}

const within = (p: Patch, s: number, v: number): readonly [number, number] => [p[0] + s * (p[2] - p[0]), p[1] + v * (p[3] - p[1])];
/** How far up a sleeve a height from the axle is, 0 at its lower end to 1 at its top. */
const up = (y: number): number => (y + SLEEVE_REACH) / (SLEEVE_REACH + HEAD);

/**
 * A length of a sleeve between two heights: the slab's section with its upright edges cut, `inset`
 * smaller all round. Its ends are closed where they show.
 */
function sleeveLength(shell: Shell, slab: number, y0: number, y1: number, inset: number, ends: boolean): void {
  const piece = SLEEVE_PIECE + slab;
  const w = ORION.SLAB_W / 2 - inset;
  const d = ORION.SLAB_D / 2 - inset;
  const ring: [number, number][] = [
    [w, -d + CUT],
    [w - CUT, -d],
    [-w + CUT, -d],
    [-w, -d + CUT],
    [-w, d - CUT],
    [-w + CUT, d],
    [w - CUT, d],
    [w, d - CUT],
  ];
  // The front is -z. Facing it, the body's right is on the left: the faces are numbered as seen.
  const front = FACES[3 - slab];
  const back = FACES[slab];
  for (let k = 0; k < 8; k++) {
    const [ax, az] = ring[k];
    const [bx, bz] = ring[(k + 1) % 8];
    const out: Point = [(ax + bx) / 2, 0, (az + bz) / 2];
    const at =
      k === 1
        ? (p: Point) => within(front, (ORION.SLAB_W / 2 - p[0]) / ORION.SLAB_W, up(p[1]))
        : k === 5
          ? (p: Point) => within(back, (p[0] + ORION.SLAB_W / 2) / ORION.SLAB_W, up(p[1]))
          : k === 3
            ? (p: Point) => within(SIDE, (p[2] + ORION.SLAB_D / 2) / ORION.SLAB_D, up(p[1]))
            : k === 7
              ? (p: Point) => within(SIDE, (ORION.SLAB_D / 2 - p[2]) / ORION.SLAB_D, up(p[1]))
              : (p: Point) => within(EDGE, 0.5, up(p[1]));
    shell.face(piece, [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], out, at);
  }
  if (!ends) return;
  const flat = (p: Point) => within(CAP, (p[0] + ORION.SLAB_W / 2) / ORION.SLAB_W, (p[2] + ORION.SLAB_D / 2) / ORION.SLAB_D);
  shell.face(piece, ring.map(([x, z]): Point => [x, y1, z]), [0, 1, 0], flat);
  shell.face(piece, ring.map(([x, z]): Point => [x, y0, z]), [0, -1, 0], flat);
}

/** A box's four upright sides, between two heights. */
function sides(shell: Shell, piece: number, w: number, d: number, y0: number, y1: number, skin: Patch): void {
  const ring: [number, number][] = [
    [w, -d],
    [-w, -d],
    [-w, d],
    [w, d],
  ];
  for (let k = 0; k < 4; k++) {
    const [ax, az] = ring[k];
    const [bx, bz] = ring[(k + 1) % 4];
    const along = k % 2 === 0 ? w : d;
    shell.face(piece, [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], [(ax + bx) / 2, 0, (az + bz) / 2], (p) => within(skin, 0.5 + (k % 2 === 0 ? p[0] : p[2]) / (2 * along), (p[1] - y0) / (y1 - y0)));
  }
}

/** Eight points round a circle of radius 1, for the axle and the caps on its ends. */
const ROUND = Array.from({ length: 8 }, (_, k): [number, number] => [Math.cos((k + 0.5) * (Math.PI / 4)), Math.sin((k + 0.5) * (Math.PI / 4))]);

/** The whole mesh, unposed: tools/test-orion-walk.mjs measures it from here. */
export function buildShell(): Shell {
  const shell = new Shell();
  const w = ORION.SLAB_W / 2;
  const d = ORION.SLAB_D / 2;

  for (let slab = 0; slab < 4; slab++) {
    // The sleeve: three lengths with a band let in between each.
    let from = -SLEEVE_REACH;
    for (const [lo, hi] of [...BANDS].sort((a, b) => a[0] - b[0])) {
      sleeveLength(shell, slab, from, lo, 0, true);
      sleeveLength(shell, slab, lo, hi, BAND_DEPTH, false);
      from = hi;
    }
    sleeveLength(shell, slab, from, HEAD, 0, true);

    // The leg: a plain box that tapers fore and aft at its lower end, and the ankle under it.
    const leg = LEG_PIECE + slab;
    const shin = (p: Point, across: number) => within(SHIN, across, (p[1] - SHIN_FOOT) / (LEG_REACH - SHIN_FOOT));
    for (const side of [-1, 1]) {
      const z = side * SHIN_D;
      const toe = side * SHIN_TOE;
      const broad = (p: Point) => shin(p, 0.5 + p[0] / (2 * SHIN_W));
      shell.face(leg, [[-SHIN_W, SHIN_TAPER, z], [SHIN_W, SHIN_TAPER, z], [SHIN_W, LEG_REACH, z], [-SHIN_W, LEG_REACH, z]], [0, 0, side], broad);
      shell.face(leg, [[-SHIN_W, SHIN_FOOT, toe], [SHIN_W, SHIN_FOOT, toe], [SHIN_W, SHIN_TAPER, z], [-SHIN_W, SHIN_TAPER, z]], [0, -0.5, side], broad);
      const x = side * SHIN_W;
      shell.face(
        leg,
        [[x, LEG_REACH, -SHIN_D], [x, LEG_REACH, SHIN_D], [x, SHIN_TAPER, SHIN_D], [x, SHIN_FOOT, SHIN_TOE], [x, SHIN_FOOT, -SHIN_TOE], [x, SHIN_TAPER, -SHIN_D]],
        [side, 0, 0],
        (p) => shin(p, 0.5 + p[2] / (2 * SHIN_D)),
      );
    }
    shell.face(leg, [[-SHIN_W, SHIN_FOOT, -SHIN_TOE], [SHIN_W, SHIN_FOOT, -SHIN_TOE], [SHIN_W, SHIN_FOOT, SHIN_TOE], [-SHIN_W, SHIN_FOOT, SHIN_TOE]], [0, -1, 0], (p) => within(STEEL, 0.5 + p[0] / (2 * SHIN_W), 0.5));
    sides(shell, leg, 0.05, 0.045, ANKLE, SHIN_FOOT, STEEL);

    // The pad: a plate with its corners cut, and the turntable the ankle stands on.
    const pad = PAD_PIECE + slab;
    for (let k = 0; k < 8; k++) {
      const [ax, az] = PLATE[k];
      const [bx, bz] = PLATE[(k + 1) % 8];
      shell.face(pad, [[ax, 0, az], [bx, 0, bz], [bx, PAD_H, bz], [ax, PAD_H, az]], [ax + bx, 0, az + bz], (p) => within(STEEL, k / 8, p[1] / PAD_H));
    }
    shell.face(pad, PLATE.map(([x, z]): Point => [x, PAD_H, z]), [0, 1, 0], (p) => within(SOLE, 0.5 + p[0] / (2 * PAD_W), 0.5 + p[2] / (2 * PAD_D)));
    sides(shell, pad, 0.06, 0.055, PAD_H, PAD_H + 0.008, STEEL);
    shell.face(pad, [[-0.06, PAD_H + 0.008, -0.055], [0.06, PAD_H + 0.008, -0.055], [0.06, PAD_H + 0.008, 0.055], [-0.06, PAD_H + 0.008, 0.055]], [0, 1, 0], (p) => within(STEEL, 0.5 + p[0] / 0.2, 0.5 + p[2] / 0.2));
  }

  // The axle: a shaft through all four slabs, and a cap on each end of it.
  const end = hipX(ORION, 3) + w + 0.002;
  const round = (r: number, x: number) => ROUND.map(([c, s]): Point => [x, c * r, s * r]);
  const shaft0 = round(0.045, -end);
  const shaft1 = round(0.045, end);
  for (let k = 0; k < 8; k++) {
    const n = (k + 1) % 8;
    shell.face(AXLE_PIECE, [shaft0[k], shaft0[n], shaft1[n], shaft1[k]], [0, shaft0[k][1] + shaft0[n][1], shaft0[k][2] + shaft0[n][2]], (p) => within(STEEL, 0.5 + p[0] / (2 * end), k / 8));
  }
  for (const side of [-1, 1]) {
    const inner = round(0.072, side * end);
    const outer = round(0.072, side * (end + 0.03));
    for (let k = 0; k < 8; k++) {
      const n = (k + 1) % 8;
      shell.face(AXLE_PIECE, [inner[k], inner[n], outer[n], outer[k]], [0, inner[k][1] + inner[n][1], inner[k][2] + inner[n][2]], (p) => within(STEEL, k / 8, Math.abs(p[0]) > end + 0.01 ? 1 : 0));
    }
    shell.face(AXLE_PIECE, outer, [side, 0, 0], (p) => within(BOSS, 0.5 + (side * p[2]) / 0.144, 0.5 + p[1] / 0.144));
  }

  // The lamps and the display, the same on both broad sides.
  const glass = () => within(GLASS, 0.5, 0.5);
  for (const [face, s0, s1, y0, y1, lamp] of LIT) {
    for (const side of [-1, 1]) {
      const slab = side < 0 ? 3 - face : face;
      const z = side * (d + (lamp === 0 ? PROUD / 2 : PROUD));
      const x0 = -side * (w - s0 * ORION.SLAB_W);
      const x1 = -side * (w - s1 * ORION.SLAB_W);
      shell.face(SLEEVE_PIECE + slab, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, side], glass, lamp);
    }
  }
  // A marker lamp on each outer side.
  for (const side of [-1, 1]) {
    const x = side * (w + PROUD);
    shell.face(SLEEVE_PIECE + (side < 0 ? 0 : 3), [[x, SIDE_LAMP[0], -SIDE_LAMP[2]], [x, SIDE_LAMP[0], SIDE_LAMP[2]], [x, SIDE_LAMP[1], SIDE_LAMP[2]], [x, SIDE_LAMP[1], -SIDE_LAMP[2]]], [side, 0, 0], glass, MARKER);
  }
  return shell;
}

const PAINT = { panel: '#474d55', band: '#1b1e22', seam: '#0b0d10', lip: '#939ba5', steel: '#7f8791', bright: '#aab2bb', pad: '#262a30', ink: '#cdd2d8', amber: '#d9a441' };

/** Scuffs along the edges of a painted panel, down to the steel. */
function wear(g: CanvasRenderingContext2D, rand: () => number, x: number, y: number, w: number, h: number, amount: number): void {
  g.strokeStyle = PAINT.bright;
  g.lineWidth = 1.5;
  for (let k = 0; k < amount; k++) {
    const edge = Math.floor(rand() * 4);
    const along = rand();
    const sx = edge === 0 ? x + 1 + rand() * 4 : edge === 1 ? x + w - 1 - rand() * 4 : x + along * w;
    const sy = edge === 2 ? y + 1 + rand() * 4 : edge === 3 ? y + h - 1 - rand() * 4 : y + along * h;
    g.globalAlpha = 0.2 + rand() * 0.45;
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(sx + (edge > 1 ? 5 + rand() * 18 : rand() * 3 - 1.5), sy + (edge > 1 ? rand() * 3 - 1.5 : 5 + rand() * 24));
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** A seam cut into the paint: a dark line with a lip of light under it. */
function seam(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  g.fillStyle = PAINT.seam;
  g.fillRect(x, y, w, h);
  g.fillStyle = PAINT.lip;
  g.globalAlpha = 0.55;
  if (w >= h) g.fillRect(x, y + h, w, 1.5);
  else g.fillRect(x + w, y, 1.5, h);
  g.globalAlpha = 1;
}

/** A painted panel: its ground, lighter above and grimier below, wiped in streaks, a seam round it and worn edges. */
function panel(g: CanvasRenderingContext2D, rand: () => number, x: number, y: number, w: number, h: number): void {
  g.fillStyle = PAINT.panel;
  g.fillRect(x, y, w, h);
  const fall = g.createLinearGradient(0, y, 0, y + h);
  fall.addColorStop(0, 'rgba(255,255,255,0.1)');
  fall.addColorStop(0.45, 'rgba(255,255,255,0)');
  fall.addColorStop(1, 'rgba(0,0,0,0.3)');
  g.fillStyle = fall;
  g.fillRect(x, y, w, h);
  for (let k = 0; k < w / 4; k++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.1)';
    g.fillRect(x + rand() * w, y + rand() * h * 0.6, 1 + rand() * 2.5, h * (0.15 + rand() * 0.5));
  }
  const m = 7;
  seam(g, x + m, y + m, w - 2 * m, 3);
  seam(g, x + m, y + h - m - 3, w - 2 * m, 3);
  seam(g, x + m, y + m, 3, h - 2 * m);
  seam(g, x + w - m - 3, y + m, 3, h - 2 * m);
  wear(g, rand, x, y, w, h, (w + h) / 7);
}

function fastener(g: CanvasRenderingContext2D, x: number, y: number, r = 4.4): void {
  g.fillStyle = PAINT.seam;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = PAINT.bright;
  g.beginPath();
  g.arc(x - r * 0.15, y - r * 0.2, r * 0.6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = PAINT.seam;
  g.fillRect(x - r * 0.5, y - 0.6, r, 1.2);
}

/** A plate let into a panel and held by four fasteners. */
function plate(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  g.fillStyle = 'rgba(255,255,255,0.05)';
  g.fillRect(x, y, w, h);
  seam(g, x, y, w, 2.5);
  seam(g, x, y + h - 2.5, w, 2.5);
  seam(g, x, y, 2.5, h);
  seam(g, x + w - 2.5, y, 2.5, h);
  for (const fx of [x + 11, x + w - 11]) for (const fy of [y + 11, y + h - 11]) fastener(g, fx, fy, 3.4);
}

/** A grille of slats. */
function grille(g: CanvasRenderingContext2D, x: number, y: number, w: number, slats: number): void {
  for (let k = 0; k < slats; k++) seam(g, x, y + k * 13, w, 6);
}

/** The skin: every face of the body, painted once. */
function paintSkin(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SKIN;
  const g = canvas.getContext('2d', PAINT_CONTEXT)!;
  const rand = mulberry32(0x0410);
  g.fillStyle = PAINT.panel;
  g.fillRect(0, 0, SKIN, SKIN);
  /** A height from the axle as a row of a sleeve's picture. */
  const row = (y: number) => 12 + ((HEAD - y) / (SLEEVE_REACH + HEAD)) * FACE_H;
  /** A sleeve's three painted lengths, top to bottom: the head, the long middle, the skirt. */
  const lengths: [number, number][] = [
    [HEAD, BANDS[0][1]],
    [BANDS[0][0], BANDS[1][1]],
    [BANDS[1][0], -SLEEVE_REACH],
  ];

  for (let face = 0; face < 4; face++) {
    const x = 4 + face * 176;
    g.fillStyle = PAINT.band;
    g.fillRect(x, 12, FACE_W, FACE_H);
    for (const [top, bottom] of lengths) panel(g, rand, x, row(top), FACE_W, row(bottom) - row(top));
    for (const fx of [22, FACE_W - 22]) {
      fastener(g, x + fx, row(HEAD) + 22);
      fastener(g, x + fx, row(BANDS[0][1]) - 22);
      fastener(g, x + fx, row(BANDS[0][0]) + 22);
      fastener(g, x + fx, row(BANDS[1][1]) - 22);
      fastener(g, x + fx, row(BANDS[1][0]) + 22);
      fastener(g, x + fx, row(-SLEEVE_REACH) - 26);
    }
    // A seam across the long middle panel, never at the same height on two slabs side by side.
    seam(g, x + 7, row(-0.29 - 0.04 * ((face * 2) % 3)), FACE_W - 14, 3);
    // Which slab it is: one to four short marks at the top.
    g.fillStyle = PAINT.ink;
    g.globalAlpha = 0.85;
    for (let k = 0; k <= face; k++) g.fillRect(x + FACE_W - 44 - k * 9, row(HEAD) + 40, 4, 16);
    // Amber at the foot of the skirt, as the deck's keep-clear paint is.
    g.fillStyle = PAINT.amber;
    g.fillRect(x + 14, row(-SLEEVE_REACH) - 14, 30, 5);
    g.fillRect(x + FACE_W - 44, row(-SLEEVE_REACH) - 14, 30, 5);
    g.globalAlpha = 1;
  }
  // The two outer faces: a plate in the long panel and a grille in the skirt.
  for (const face of [0, 3]) {
    const x = 4 + face * 176;
    plate(g, x + 30, row(-0.1), FACE_W - 60, row(-0.24) - row(-0.1));
    grille(g, x + 40, row(-0.74), FACE_W - 80, 5);
  }
  grille(g, 4 + 2 * 176 + 40, row(-0.74), FACE_W - 80, 5);
  // A dark surround for each lamp and for the display.
  for (const [face, s0, s1, y0, y1, lamp] of LIT) {
    if (lamp >= LINE) continue;
    const pad = lamp === 0 ? 7 : 5;
    g.fillStyle = PAINT.seam;
    g.fillRect(4 + face * 176 + s0 * FACE_W - pad, row(y1) - pad, (s1 - s0) * FACE_W + 2 * pad, row(y0) - row(y1) + 2 * pad);
  }
  g.fillStyle = PAINT.seam;
  g.fillRect(4 + 3 * 176 + 0.74 * FACE_W - 5, row(-0.62) - 5, 0.12 * FACE_W + 10, row(-0.668) - row(-0.62) + 10);
  // The stencils.
  g.fillStyle = PAINT.ink;
  g.globalAlpha = 0.85;
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.save();
  g.translate(4 + 2 * 176 + FACE_W / 2, row(-0.17));
  g.rotate(-Math.PI / 2);
  g.font = '700 58px Rajdhani, sans-serif';
  g.fillText(t('orion.stencil.name'), 0, 3);
  g.restore();
  g.font = '700 17px Rajdhani, sans-serif';
  g.fillText(t('orion.stencil.frame'), 4 + 3 * 176 + FACE_W / 2, row(0.14));
  g.globalAlpha = 1;

  // A slab's narrow side: the same three lengths, and the bearing the axle runs in.
  g.fillStyle = PAINT.band;
  g.fillRect(712, 12, 224, FACE_H);
  for (const [top, bottom] of lengths) panel(g, rand, 712, row(top), 224, row(bottom) - row(top));
  g.fillStyle = PAINT.band;
  g.beginPath();
  g.arc(824, row(0), 84, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = PAINT.lip;
  g.lineWidth = 3;
  for (const r of [84, 52]) {
    g.beginPath();
    g.arc(824, row(0), r, 0, Math.PI * 2);
    g.stroke();
  }
  for (let k = 0; k < 6; k++) fastener(g, 824 + Math.cos((k * Math.PI) / 3) * 68, row(0) + Math.sin((k * Math.PI) / 3) * 68, 5);
  g.fillStyle = PAINT.seam;
  g.fillRect(824 - 0.5 * (SIDE_LAMP[2] / (ORION.SLAB_D / 2)) * 224 - 5, row(SIDE_LAMP[1]) - 5, (SIDE_LAMP[2] / (ORION.SLAB_D / 2)) * 224 + 10, row(SIDE_LAMP[0]) - row(SIDE_LAMP[1]) + 10);
  grille(g, 712 + 50, row(-0.74), 124, 5);
  // Its cut edge, worn to the steel.
  g.fillStyle = PAINT.steel;
  g.fillRect(712, 12, 8, FACE_H);
  for (let k = 0; k < 160; k++) {
    g.fillStyle = rand() < 0.5 ? PAINT.panel : PAINT.bright;
    g.globalAlpha = 0.6;
    g.fillRect(712 + rand() * 8, 12 + rand() * FACE_H, 2 + rand() * 4, 3 + rand() * 26);
  }
  g.globalAlpha = 1;

  // The leg: bare steel, brushed bright down its middle, with a mark every five centimetres.
  g.fillStyle = PAINT.steel;
  g.fillRect(944, 12, 76, 420);
  const sheen = g.createLinearGradient(944, 0, 1020, 0);
  sheen.addColorStop(0, 'rgba(0,0,0,0.35)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.16)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = sheen;
  g.fillRect(944, 12, 76, 420);
  g.fillStyle = PAINT.seam;
  for (let k = 1; k < 14; k++) g.fillRect(944 + (k % 2 ? 50 : 40), 12 + k * 29.6, k % 2 ? 20 : 30, 3);
  for (let k = 0; k < 40; k++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.14)';
    g.fillRect(944 + rand() * 76, 12 + rand() * 420, 1, 20 + rand() * 80);
  }

  // The pad's top, the bare steel of ankles and axle, a sleeve's ends, the axle's cap, the glass.
  g.fillStyle = PAINT.pad;
  g.fillRect(944, 440, 76, 100);
  g.strokeStyle = PAINT.lip;
  g.lineWidth = 3;
  g.beginPath();
  for (const [x, z] of PLATE) g.lineTo(982 + (x / PAD_W) * 33.5, 490 + (z / PAD_D) * 45.5);
  g.closePath();
  g.stroke();
  wear(g, rand, 944, 440, 76, 100, 40);
  g.fillStyle = PAINT.steel;
  g.fillRect(944, 548, 76, 60);
  for (let k = 0; k < 30; k++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.2)';
    g.fillRect(944, 548 + rand() * 60, 76, 1);
  }
  g.fillStyle = PAINT.panel;
  g.fillRect(944, 616, 76, 100);
  g.strokeStyle = PAINT.seam;
  g.lineWidth = 3;
  g.strokeRect(951.5, 623.5, 61, 85);
  g.fillStyle = PAINT.seam;
  g.fillRect(970, 656, 24, 20);
  fastener(g, 962, 634, 3);
  fastener(g, 1002, 698, 3);
  g.fillStyle = PAINT.steel;
  g.fillRect(944, 724, 76, 76);
  g.strokeStyle = PAINT.seam;
  g.lineWidth = 3;
  for (const r of [31, 15]) {
    g.beginPath();
    g.arc(982, 762, r, 0, Math.PI * 2);
    g.stroke();
  }
  for (let k = 0; k < 6; k++) fastener(g, 982 + Math.cos((k * Math.PI) / 3) * 23, 762 + Math.sin((k * Math.PI) / 3) * 23, 2.8);
  g.fillStyle = PAINT.amber;
  g.fillRect(979.5, 727, 5, 10);
  const pane = g.createLinearGradient(944, 808, 1020, 848);
  pane.addColorStop(0, '#0d1216');
  pane.addColorStop(1, '#05070a');
  g.fillStyle = pane;
  g.fillRect(944, 808, 76, 40);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

const _colour = new THREE.Color();

export class OrionBody {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** Which piece each vertex belongs to, and how many of them there are: the tools read where a pad's corners are from these. */
  readonly piece: Uint8Array;
  readonly position: THREE.BufferAttribute;
  private readonly normal: THREE.BufferAttribute;
  private readonly rest: Float32Array;
  private readonly restNormal: Float32Array;
  private readonly hips = [0, 1, 2, 3].map((slab) => hipX(ORION, slab));
  private readonly pieces = new Float64Array(PIECES * 12);
  private readonly texels = new Uint8Array(LAMP_TEXELS * 4);
  private readonly lamps: THREE.DataTexture;
  private readonly levels = new Float32Array(LAMP_TEXELS);
  private readonly amber = new THREE.Color(ORION.LAMP_AMBER);
  private readonly cool = new THREE.Color(ORION.LAMP_COOL);
  /** The pose the vertices were last written for, and how long ago the body was last stood. */
  private readonly posed = new Float64Array(22).fill(NaN);
  private waited = Infinity;
  private clock = 0;
  /** How many times the vertices have been written: the tools read it. */
  writes = 0;

  constructor() {
    const shell = buildShell();
    this.rest = new Float32Array(shell.position);
    this.restNormal = new Float32Array(shell.normal);
    this.piece = new Uint8Array(shell.piece);
    const geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(shell.position), 3).setUsage(THREE.DynamicDrawUsage);
    this.normal = new THREE.BufferAttribute(new Float32Array(shell.normal), 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('normal', this.normal);
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(shell.uv), 2));
    geometry.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(shell.lamp), 2));
    geometry.setIndex(shell.index);
    // Wide enough for its longest stride: it is never worked out again.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, ORION.HEIGHT / 2, 0), 1.55);

    this.lamps = new THREE.DataTexture(this.texels, LAMP_TEXELS, 1);
    this.lamps.channel = 1;
    this.lamps.magFilter = THREE.NearestFilter;
    this.lamps.minFilter = THREE.NearestFilter;
    for (let k = 0; k < LAMP_TEXELS; k++) this.texels[k * 4 + 3] = 255;
    this.lamps.needsUpdate = true;
    const material = new THREE.MeshStandardMaterial({ map: paintSkin(), roughness: 0.6, metalness: 0.35, emissive: 0xffffff, emissiveMap: this.lamps, emissiveIntensity: ORION.LAMP_GAIN });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'orion';
  }

  /** How many triangles it is drawn with. */
  get triangles(): number {
    return this.mesh.geometry.index!.count / 3;
  }

  /**
   * Stands the body as the walk has it and lights its lamps for `lamp`. `far` is true when it is a
   * long way from the eye: then it is stood and posed less often, the whole of it together, so a
   * planted pad stays where it is drawn. Call it only while the body is drawn.
   */
  update(dt: number, pose: GaitPose, lamp: Lamp, far: boolean): void {
    this.light(dt, lamp);
    this.waited += dt;
    if (far && this.waited < ORION.LOD_SECONDS) return;
    this.waited = 0;
    this.mesh.position.set(pose.x, 0, pose.z);
    this.mesh.rotation.y = pose.yaw;
    if (!this.moved(pose)) return;
    posePieces(pose, this.hips, this.pieces);
    const m = this.pieces;
    const rest = this.rest;
    const restNormal = this.restNormal;
    const position = this.position.array as Float32Array;
    const normal = this.normal.array as Float32Array;
    const piece = this.piece;
    for (let i = 0, j = 0; i < piece.length; i++, j += 3) {
      const o = piece[i] * 12;
      const x = rest[j];
      const y = rest[j + 1];
      const z = rest[j + 2];
      position[j] = m[o] * x + m[o + 1] * y + m[o + 2] * z + m[o + 3];
      position[j + 1] = m[o + 4] * x + m[o + 5] * y + m[o + 6] * z + m[o + 7];
      position[j + 2] = m[o + 8] * x + m[o + 9] * y + m[o + 10] * z + m[o + 11];
      const a = restNormal[j];
      const b = restNormal[j + 1];
      const c = restNormal[j + 2];
      normal[j] = m[o] * a + m[o + 1] * b + m[o + 2] * c;
      normal[j + 1] = m[o + 4] * a + m[o + 5] * b + m[o + 6] * c;
      normal[j + 2] = m[o + 8] * a + m[o + 9] * b + m[o + 10] * c;
    }
    this.position.needsUpdate = true;
    this.normal.needsUpdate = true;
    this.writes++;
  }

  /** Whether the pose differs from the one last written, which it then becomes. */
  private moved(pose: GaitPose): boolean {
    const was = this.posed;
    let moved = was[20] !== pose.axle || was[21] !== pose.roll;
    was[20] = pose.axle;
    was[21] = pose.roll;
    for (let i = 0; i < 4; i++) {
      const o = i * 5;
      if (was[o] !== pose.pitch[i] || was[o + 1] !== pose.length[i] || was[o + 2] !== pose.side[i] || was[o + 3] !== pose.padYaw[i] || was[o + 4] !== pose.padTilt[i]) moved = true;
      was[o] = pose.pitch[i];
      was[o + 1] = pose.length[i];
      was[o + 2] = pose.side[i];
      was[o + 3] = pose.padYaw[i];
      was[o + 4] = pose.padTilt[i];
    }
    return moved;
  }

  /** Brings each lamp toward its level for the state, and writes the texels if any changed. */
  private light(dt: number, lamp: Lamp): void {
    this.clock += dt;
    const want = ORION.LAMPS[lamp];
    const levels = this.levels;
    const k = Math.min(1, ORION.LAMP_RATE * dt);
    const steady = motion.reduced;
    let changed = false;
    for (let i = 1; i < LAMP_TEXELS; i++) {
      let to: number = want[i - 1];
      // A lamp blinks only to report something: here, that it is waiting for the player.
      if (i === CORNER && lamp === 'wait' && !steady && Math.sin(this.clock * ORION.WAIT_BLINK_HZ * Math.PI * 2) < 0) to *= ORION.WAIT_BLINK_LOW;
      // Talking, the display's lines fill in one after another.
      if (i >= LINE && i < CURSOR && lamp === 'talk' && !steady && Math.floor(this.clock * ORION.TALK_STEP_HZ) % 4 < i - LINE) to *= 0.3;
      // (As `levels` keeps it, or a lamp at rest would never be found unchanged.)
      const next = Math.abs(to - levels[i]) < 0.004 ? Math.fround(to) : levels[i] + (to - levels[i]) * k;
      if (next === levels[i]) continue;
      levels[i] = next;
      _colour.copy(i === COLLAR || (i >= LINE && i < CURSOR) ? this.cool : this.amber).multiplyScalar(next);
      this.texels[i * 4] = Math.round(_colour.r * 255);
      this.texels[i * 4 + 1] = Math.round(_colour.g * 255);
      this.texels[i * 4 + 2] = Math.round(_colour.b * 255);
      changed = true;
    }
    if (changed) this.lamps.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.map?.dispose();
    this.lamps.dispose();
    this.mesh.material.dispose();
  }
}
