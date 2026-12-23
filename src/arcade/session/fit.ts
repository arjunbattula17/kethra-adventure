/**
 * How far in front of the cabinet's glass the camera stops so the screen fills the view (DECISIONS
 * D-55, the brief's §3). Pure, so tools/test-arcade-rules.mjs checks it against the three window
 * shapes the brief names.
 *
 * At distance d a camera with vertical field of view `fov` (degrees) sees a slice 2 d tan(fov/2) high
 * and `aspect` times that wide. The screen (w x h metres) fits when both of its sides fit:
 *   d = max(h / (2 tan(fov/2)), w / (2 tan(fov/2) aspect)) x margin
 * The margin leaves a sliver of bezel round the limiting side. On a window wider than the screen's
 * 16:10 the height limits, and the cabinet's bezel shows either side of the picture (it is
 * pillarboxed); on a narrower one the width limits and it is letterboxed.
 */
export function fitDistance(w: number, h: number, fovDeg: number, aspect: number, margin: number): number {
  const half = Math.tan(((fovDeg / 2) * Math.PI) / 180);
  return Math.max(h / (2 * half), w / (2 * half * aspect)) * margin;
}

/** The share of the window's width and height the screen takes at that distance. */
export function fillAt(w: number, h: number, fovDeg: number, aspect: number, d: number): { width: number; height: number } {
  const half = Math.tan(((fovDeg / 2) * Math.PI) / 180);
  const viewH = 2 * d * half;
  return { width: w / (viewH * aspect), height: h / viewH };
}
