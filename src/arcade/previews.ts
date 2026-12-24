import { INK } from './screenSpec';
import { rect } from './draw';

/**
 * Each game's moving picture for the attract mode and the menu's cards (DECISIONS D-55): a few
 * seconds of the game, drawn in code from the time `t` alone (so it loops and costs nothing to keep),
 * inside the box (x, y, w, h).
 */

/** PERIMETER: the repair drone in its ring of hull plating, turning and firing at drifting rock. */
export function previewPerimeter(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number): void {
  const cx = Math.round(x + w / 2);
  const cy = Math.round(y + h / 2);
  const r = Math.min(w, h) * 0.32;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  // Rocks drifting in from three bearings, each broken just short of the ring.
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + 0.4;
    const phase = (t * 0.35 + i / 3) % 1;
    const d = r * (2.3 - phase * 1.2);
    rock(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 4, t + i, INK.steel);
  }
  // The ring: twelve plates, one of them cracked red.
  g.lineWidth = 2;
  for (let s = 0; s < 12; s++) {
    const a0 = (s / 12) * Math.PI * 2 + 0.04;
    const a1 = ((s + 1) / 12) * Math.PI * 2 - 0.04;
    g.strokeStyle = s === 7 && Math.floor(t * 4) % 2 ? INK.red : INK.frame;
    g.beginPath();
    g.arc(cx, cy, r, a0, a1);
    g.stroke();
  }
  // The drone and its beam.
  const aim = t * 1.3;
  hexagon(g, cx, cy, 4, INK.text);
  if (Math.floor(t * 3) % 2 === 0) {
    g.strokeStyle = INK.frame;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(cx + Math.cos(aim) * 6, cy + Math.sin(aim) * 6);
    g.lineTo(cx + Math.cos(aim) * r * 1.6, cy + Math.sin(aim) * r * 1.6);
    g.stroke();
  }
  rect(g, cx + Math.cos(aim) * 6 - 1, cy + Math.sin(aim) * 6 - 1, 2, 2, INK.frame);
  g.restore();
}

/** HULL BREAKER: a dome of riveted plates, rust coming away, the probe and the scanner sled. */
export function previewHull(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number): void {
  const cols = 8;
  const rows = 4;
  const pw = Math.floor((w - 8) / cols);
  const ph = 6;
  const ox = Math.round(x + (w - pw * cols) / 2);
  const oy = Math.round(y + 6);
  // The dome: rows narrow towards the top; a few plates already knocked loose (cycling with time).
  for (let r = 0; r < rows; r++) {
    const inset = rows - 1 - r;
    for (let c = inset; c < cols - inset; c++) {
      const gone = ((c * 7 + r * 3 + Math.floor(t * 1.5)) % 9) === 0;
      if (gone) continue;
      const px = ox + c * pw;
      const py = oy + r * (ph + 1);
      const kind = (c + r * 2) % 5;
      rect(g, px, py, pw - 1, ph, kind === 0 ? '#7a8a94' : kind === 1 ? '#a0612d' : '#6b7780');
      rect(g, px + 1, py + 1, 1, 1, '#c9d3d9');
      rect(g, px + pw - 3, py + 1, 1, 1, '#c9d3d9');
      if (kind === 2) rect(g, px + 3, py + 2, 3, 2, '#8a4a22');
      if (kind === 3) rect(g, px + 2, py + 3, pw - 5, 1, INK.amber);
    }
  }
  // The probe, bouncing in a triangle, and the sled following it.
  const u = (t * 0.6) % 1;
  const bx = x + 8 + Math.abs(((u * 2) % 2) - 1) * (w - 16);
  const by = y + h - 12 - Math.abs(Math.sin(u * Math.PI * 3)) * (h - 46);
  rect(g, bx - 1, by - 1, 3, 3, INK.white);
  rect(g, bx - 3, by + 2, 2, 1, INK.frameDim);
  const sled = Math.max(x + 2, Math.min(x + w - 22, bx - 10));
  rect(g, sled, y + h - 8, 20, 3, INK.frame);
  rect(g, sled + 2, y + h - 5, 16, 1, INK.frameDim);
}

/** CARGO SHIFT: the hold from above, crates, and the amber priority crate sliding onto the lift. */
export function previewCargo(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number): void {
  const n = 5;
  const cell = Math.floor(Math.min((w - 6) / n, (h - 6) / (n - 1)));
  const ox = Math.round(x + (w - cell * n) / 2);
  const oy = Math.round(y + (h - cell * (n - 1)) / 2);
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n; c++) rect(g, ox + c * cell, oy + r * cell, cell - 1, cell - 1, '#0b1a20');
  // The lift, on the right edge, flashing amber chevrons.
  const liftOn = Math.floor(t * 2) % 2 === 0;
  rect(g, ox + 4 * cell, oy + 1 * cell, cell - 1, cell - 1, liftOn ? '#3a2a0c' : '#241a08');
  rect(g, ox + 4 * cell + 2, oy + 1 * cell + cell / 2 - 1, cell - 5, 2, INK.amber);
  // Two plain crates and a stanchion.
  crate(g, ox + 1 * cell, oy + 0 * cell, cell, '#55636b');
  crate(g, ox + 2 * cell, oy + 2 * cell, cell, '#55636b');
  rect(g, ox + 3 * cell + cell / 2 - 2, oy + 3 * cell + cell / 2 - 2, 4, 4, INK.steel);
  // The priority crate: four seconds of sliding right, a pause on the lift, and back to start.
  const k = (t % 4) / 4;
  const slide = k < 0.2 ? 0 : k < 0.45 ? (k - 0.2) / 0.25 : 1;
  crate(g, ox + Math.round(slide * 4 * cell), oy + 1 * cell, cell, INK.amber);
}

export function crate(g: CanvasRenderingContext2D, x: number, y: number, cell: number, color: string): void {
  rect(g, x + 1, y + 1, cell - 3, cell - 3, color);
  rect(g, x + 1, y + 1, cell - 3, 1, '#ffffff33');
  rect(g, x + 2, y + cell / 2 - 1, cell - 5, 1, '#00000055');
}

export function hexagon(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, fill: string | null = null): void {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  g.strokeStyle = color;
  g.lineWidth = 1;
  g.stroke();
}

/** A rock chunk: seven uneven corners, turning. */
export function rock(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, spin: number, color: string): void {
  g.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + spin;
    const rr = r * (0.7 + 0.3 * Math.abs(Math.sin(i * 2.7)));
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fillStyle = color;
  g.fill();
}
