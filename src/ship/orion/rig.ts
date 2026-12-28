/**
 * Where each rigid piece of ORION's body is for a pose of the walk (gait.ts). There are thirteen:
 * the axle, and for each of the four slabs its sleeve, the leg that slides in the sleeve, and the
 * pad on the leg's ankle. A sleeve swings about the axle; its leg swings with it and slides to
 * reach the pad; the pad lies flat wherever the walk put it, turned on its ankle. The body leans about
 * the deck under it; the pads do not.
 *
 * Each piece is given as a turn and a shift from its own axes to the frame's (x to the frame's
 * right, y up, -z its front, the deck at y = 0 under the middle of the axle). A sleeve's own axes
 * start on the axle; a leg's and a pad's start at the middle of the pad's underside, the leg's y
 * running up the slab and the pad's straight up.
 *
 * No imports, so the tests load it straight into Node. posePieces() allocates nothing.
 */
import type { GaitPose } from './gait';

export const PIECES = 13;
export const AXLE_PIECE = 0;
/** The first of the four sleeves, legs and pads; slab `i`'s is that many further on. */
export const SLEEVE_PIECE = 1;
export const LEG_PIECE = 5;
export const PAD_PIECE = 9;
/** A sleeve hangs this far below the axle. */
export const SLEEVE_REACH = 0.86;
/** A leg stands this far up its slab from the pad's underside, so that much less than the walk's length of it is its top below the axle. */
export const LEG_REACH = 0.8;

function put(out: Float64Array, piece: number, xx: number, xy: number, xz: number, tx: number, yx: number, yy: number, yz: number, ty: number, zx: number, zy: number, zz: number, tz: number): void {
  const o = piece * 12;
  out[o] = xx;
  out[o + 1] = xy;
  out[o + 2] = xz;
  out[o + 3] = tx;
  out[o + 4] = yx;
  out[o + 5] = yy;
  out[o + 6] = yz;
  out[o + 7] = ty;
  out[o + 8] = zx;
  out[o + 9] = zy;
  out[o + 10] = zz;
  out[o + 11] = tz;
}

/** Leans a piece over: turns it about the line on the deck the frame goes along. */
function lean(out: Float64Array, piece: number, cos: number, sin: number): void {
  const o = piece * 12;
  for (let k = 0; k < 4; k++) {
    const x = out[o + k];
    const y = out[o + 4 + k];
    out[o + k] = x * cos - y * sin;
    out[o + 4 + k] = x * sin + y * cos;
  }
}

/**
 * Fills `out` with twelve numbers a piece: the three rows of its turn, each followed by that row's
 * shift, so a point of the piece is at (row · point + shift) in the frame.
 *
 * @param hips each slab's place along the axle (gait.ts, hipX)
 */
export function posePieces(pose: GaitPose, hips: ArrayLike<number>, out: Float64Array): void {
  put(out, AXLE_PIECE, 1, 0, 0, 0, 0, 1, 0, pose.axle, 0, 0, 1, 0);
  const cr = Math.cos(pose.roll);
  const sr = Math.sin(pose.roll);
  for (let i = 0; i < 4; i++) {
    const c = Math.cos(pose.pitch[i]);
    const s = Math.sin(pose.pitch[i]);
    const hip = hips[i];
    put(out, SLEEVE_PIECE + i, 1, 0, 0, hip, 0, c, -s, pose.axle, 0, s, c, 0);
    // The middle of the pad's underside: a leg's length down the slab from the axle.
    const y = pose.axle - pose.length[i] * c;
    const z = -pose.length[i] * s;
    put(out, LEG_PIECE + i, 1, 0, 0, hip, 0, c, -s, y, 0, s, c, z);
    // (The leg ends that far off the deck as the leaning body measures it: this is how far off it is.)
    const up = y * cr + (hip + pose.side[i]) * sr;
    const cy = Math.cos(pose.padYaw[i]);
    const sy = Math.sin(pose.padYaw[i]);
    const ct = Math.cos(pose.padTilt[i]);
    const st = Math.sin(pose.padTilt[i]);
    put(out, PAD_PIECE + i, cy, sy * st, sy * ct, hip + pose.side[i], 0, ct, -st, up, -sy, cy * st, cy * ct, z);
  }
  if (sr !== 0) for (let piece = AXLE_PIECE; piece < PAD_PIECE; piece++) lean(out, piece, cr, sr);
}
