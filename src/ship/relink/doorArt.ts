import { mulberry32 } from '../../core/rng';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { TAU, chamfered, down, screw, shade } from './art';
import { BOARD } from './board';
import { LEAST } from './cabinetArt';
import { AMBER, COOL, spot, steel, words, written } from './materials';
import type { Ctx } from './materials';

/**
 * The door of Relink's cabinet, from both sides (cabinet.ts swings it): plain steel outside, and inside what the crew have
 * put up there over the years. A plate that says what this is, scratched; the wiring diagram, faded; and Carrow's checklist
 * on a clipboard. Sizes are in `u`, as in cabinetArt.ts.
 */

/** Its outside, for as long as it is shut: plain steel, what is in here, and a handle. */
export function paintDoorFront(ctx: Ctx, w: number, h: number, u: number): void {
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  steel(ctx, 0, h, ['#5c6369', '#444a50', '#2f3438']);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  spot(ctx, w, h * 0.1, w * 0.8, h * 0.9, AMBER, 0.2);
  ctx.restore();
  ctx.lineWidth = u * 0.05;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  chamfered(ctx, u * 0.42, u * 0.42, w - u * 0.84, h - u * 0.84, u * 0.3);
  ctx.stroke();
  ctx.lineWidth = u * 0.02;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  chamfered(ctx, u * 0.45, u * 0.46, w - u * 0.9, h - u * 0.9, u * 0.3);
  ctx.stroke();
  words(ctx, t('relink.cabinet.plate'), w / 2, h * 0.36, u * 0.62, 'rgba(12, 13, 14, 0.62)', { space: 0.06, most: w * 0.8 });
  const s = u * 0.62;
  const [x, y] = [w / 2, h * 0.55];
  ctx.fillStyle = '#b08a24';
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.lineTo(x + s, y + s * 0.74);
  ctx.lineTo(x - s, y + s * 0.74);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#15130e';
  ctx.beginPath();
  for (const [bx, by] of [[0.12, -0.56], [-0.28, 0.16], [-0.02, 0.16], [-0.14, 0.62], [0.32, -0.06], [0.04, -0.06]] as const) ctx.lineTo(x + bx * s, y + by * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0c0e10';
  ctx.beginPath();
  ctx.roundRect(w - u * 1.3, h * 0.44, u * 0.5, u * 1.2, u * 0.08);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(w - u * 1.12, h * 0.44 + u * 0.12, u * 0.15, u * 0.96, u * 0.07);
  steel(ctx, h * 0.44, u, ['#a3abb2', '#5b6167']);
}

/** The plate riveted inside the door: what this is, for whoever has it open. */
function namePlate(ctx: Ctx, x: number, y: number, w: number, u: number): number {
  const h = u * 0.5;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(x + 2, y + 3, w, h);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, u * 0.04);
  steel(ctx, y, h, ['#9aa1a6', '#798086', '#5a6066']);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (const sx of [x + u * 0.13, x + w - u * 0.13]) screw(ctx, sx, y + h / 2, u * 0.05, sx);
  words(ctx, t('relink.cabinet.plate'), x + w / 2 + 0.8, y + h * 0.54 + 1, u * 0.27, 'rgba(255, 255, 255, 0.22)', { space: 0.05, most: w - u * 0.5 });
  words(ctx, t('relink.cabinet.plate'), x + w / 2, y + h * 0.54, u * 0.27, '#1c2023', { space: 0.05, most: w - u * 0.5 });
  // Scratched, by whatever has been dragged across it.
  const rand = mulberry32(31);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let i = 0; i < 17; i++) {
    const sx = x + rand() * w;
    const sy = y + rand() * h;
    const a = -0.5 + rand() * 0.34;
    const long = u * (0.15 + rand() * 0.7);
    ctx.strokeStyle = i % 4 ? `rgba(226, 232, 236, ${0.22 + rand() * 0.3})` : 'rgba(20, 22, 24, 0.5)';
    ctx.lineWidth = 0.7 + rand() * 0.9;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(a) * long, sy + Math.sin(a) * long);
    ctx.stroke();
  }
  ctx.restore();
  return h;
}

/** The wiring diagram: a bus and what hangs off it, by name. It is a schematic, and says nothing of how a wire runs on the board. */
function diagram(ctx: Ctx, x: number, y: number, w: number, u: number): number {
  const h = w * 1.12;
  const px = w / 2.75;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(0.014);
  ctx.translate(-w / 2, -h / 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.fillRect(3, 4, w, h);
  const paper = ctx.createLinearGradient(0, 0, w, h);
  for (const [at, c] of [[0, '#8f8b77'], [0.5, '#a29d86'], [1, '#7f7a66']] as const) paper.addColorStop(at, c);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(60, 74, 84, 0.12)';
  for (let k = 0.2; k < w / px; k += 0.2) ctx.fillRect(k * px, 0, 0.7, h);
  for (let k = 0.2; k < h / px; k += 0.2) ctx.fillRect(0, k * px, w, 0.7);
  const ink = 'rgba(38, 42, 44, 0.72)';
  words(ctx, t('relink.cabinet.diagram'), w / 2, px * 0.24, px * 0.2, ink, { space: 0.05, most: w * 0.9 });
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = Math.max(1, px * 0.05);
  ctx.beginPath();
  ctx.moveTo(px * 0.32, px * 0.52);
  ctx.lineTo(px * 0.32, h - px * 0.3);
  ctx.stroke();
  const names = ['consoles', 'radio', 'lights', 'doors', 'air'] as const;
  names.forEach((name, i) => {
    const ly = px * 0.74 + (i * (h - px * 1.2)) / (names.length - 1);
    const wire = BOARD.wires.find((one) => one.system === name)!;
    ctx.lineWidth = Math.max(1, px * 0.03);
    // The breaker on its line: a gap, and the arm that shuts it.
    ctx.strokeStyle = shade(wire.color, -0.45, 0.62);
    ctx.beginPath();
    ctx.moveTo(px * 0.32, ly);
    ctx.lineTo(px * 0.68, ly);
    ctx.lineTo(px * 0.92, ly - px * 0.12);
    ctx.moveTo(px * 0.95, ly);
    ctx.lineTo(px * 1.5, ly);
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.strokeRect(px * 1.5, ly - px * 0.13, px * 1.0, px * 0.26);
    words(ctx, t(`relink.port.${name}`).toUpperCase(), px * 2.0, ly + px * 0.01, px * 0.15, ink, { space: 0.02, most: px * 0.92 });
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(px * 0.32, ly, px * 0.045, 0, TAU);
    ctx.fill();
  });
  // Folded in four for years, and a mug has stood on it.
  for (const [fx, fy, fw, fh] of [[w / 2, 0, 1.2, h], [0, h / 2, w, 1.2]] as const) {
    ctx.fillStyle = 'rgba(40, 34, 22, 0.26)';
    ctx.fillRect(fx, fy, fw, fh);
    ctx.fillStyle = 'rgba(255, 250, 232, 0.16)';
    ctx.fillRect(fx + (fw < fh ? 1.4 : 0), fy + (fw < fh ? 0 : 1.4), fw, fh);
  }
  ctx.strokeStyle = 'rgba(84, 50, 20, 0.3)';
  ctx.lineWidth = px * 0.05;
  ctx.beginPath();
  ctx.arc(w * 0.78, h * 0.9, px * 0.36, 0.4, 5.6);
  ctx.stroke();
  // Tape.
  ctx.fillStyle = 'rgba(176, 142, 66, 0.72)';
  for (const [tx, ty, a] of [[0, 0, -0.7], [w, 0, 0.75], [w, h, -0.7], [0, h, 0.8]] as const) {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(a);
    ctx.fillRect(-u * 0.24, -u * 0.075, u * 0.48, u * 0.15);
    ctx.restore();
  }
  ctx.restore();
  return h;
}

/** Carrow's checklist, on a clipboard hung from a hook. */
function clipboard(ctx: Ctx, x: number, y: number, w: number): number {
  const px = w / 2.3;
  const h = px * 2.95;
  ctx.save();
  ctx.translate(x + w / 2, y);
  ctx.rotate(-0.022);
  ctx.translate(-w / 2, 0);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.roundRect(4, 5, w, h, px * 0.08);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, px * 0.08);
  steel(ctx, 0, h, ['#5a422b', '#4a3522', '#382818']);
  const paper = down(ctx, 0, h, ['#b6b2a0', '#a9a592', '#918d7b']);
  ctx.fillStyle = paper;
  ctx.fillRect(px * 0.14, px * 0.2, w - px * 0.28, h - px * 0.34);
  words(ctx, t('relink.cabinet.list'), w / 2, px * 0.56, px * 0.23, 'rgba(32, 34, 36, 0.86)', { space: 0.08, most: w * 0.8 });
  ctx.fillStyle = 'rgba(32, 34, 36, 0.5)';
  ctx.fillRect(px * 0.26, px * 0.72, w - px * 0.52, 1.2);
  const pen = 'rgba(28, 44, 92, 0.9)';
  const lines = ([1, 2, 3, 4, 5] as const).map((n) => t(`relink.cabinet.list.${n}` as StringKey));
  lines.forEach((line, i) => {
    const ly = px * (0.98 + i * 0.335);
    ctx.strokeStyle = 'rgba(32, 34, 36, 0.7)';
    ctx.lineWidth = Math.max(1, px * 0.016);
    ctx.strokeRect(px * 0.27, ly - px * 0.1, px * 0.14, px * 0.14);
    // Everything but the last two is done.
    if (i < 3) {
      ctx.strokeStyle = pen;
      ctx.lineWidth = Math.max(1.2, px * 0.036);
      ctx.beginPath();
      ctx.moveTo(px * 0.27, ly - px * 0.03);
      ctx.lineTo(px * 0.33, ly + px * 0.04);
      ctx.lineTo(px * 0.47, ly - px * 0.17);
      ctx.stroke();
    }
    written(ctx, line, px * 0.53, ly + px * 0.05, px * 0.158, pen, 40 + i * 7);
  });
  written(ctx, t('relink.cabinet.list.who'), px * 0.78, px * 2.68, px * 0.158, pen, 91);
  // The clip.
  ctx.beginPath();
  ctx.moveTo(w * 0.27, px * 0.04);
  ctx.lineTo(w * 0.36, -px * 0.12);
  ctx.lineTo(w * 0.64, -px * 0.12);
  ctx.lineTo(w * 0.73, px * 0.04);
  ctx.lineTo(w * 0.73, px * 0.3);
  ctx.lineTo(w * 0.27, px * 0.3);
  ctx.closePath();
  steel(ctx, -px * 0.12, px * 0.42, ['#b4bbc0', '#7a8187', '#4c5257']);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#23282c';
  ctx.beginPath();
  ctx.arc(w / 2, px * 0.03, px * 0.06, 0, TAU);
  ctx.fill();
  ctx.restore();
  return h;
}

/**
 * The inside of the door, as much of it as the window shows: the hinge is at the right edge of the picture. What is on it
 * keeps close to the hinge, where it is turned least and nearest.
 */
export function paintDoorInside(ctx: Ctx, w: number, h: number, u: number): void {
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  steel(ctx, 0, h, ['#4c5359', '#3a4046', '#2a2f33']);
  if (u < LEAST) return;
  // The pressed panel in it, the seal round that, and its rivets.
  const lip = u * 0.24;
  ctx.fillStyle = '#0b0c0d';
  ctx.fillRect(w - lip, 0, u * 0.09, h);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(w - lip - 1.5, 0, 1.5, h);
  for (let y = u * 0.5; y < h; y += u * 1.5) screw(ctx, w - u * 0.075, y, u * 0.035, y);
  const wide = Math.min(u * 2.75, (w - lip) * 0.86);
  const x = w - lip - u * 0.16 - wide;
  const k = wide / 2.75;
  const top = h * 0.075;
  const plate = namePlate(ctx, x, top, wide, k);
  // The rest shares what is left, and leaves air between.
  const [tallD, tallC] = [wide * 1.12, wide * 0.8 * (2.95 / 2.3)];
  const room = h * 0.95 - top - plate;
  const fit = Math.min(1, room / (tallD + tallC + k * 0.9));
  const gap = (room - (tallD + tallC) * fit) / 3;
  diagram(ctx, x + (wide * (1 - fit)) / 2, top + plate + gap, wide * fit, k * fit);
  clipboard(ctx, x + (wide * (1 - 0.8 * fit)) / 2, top + plate + gap * 2 + tallD * fit, wide * 0.8 * fit);
  // It is away from the light, and the board is what there is to look at. Cool from inside the cabinet, amber from the room.
  ctx.fillStyle = 'rgba(9, 10, 12, 0.3)';
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  spot(ctx, w, 0, w * 0.9, h * 0.62, COOL, 0.13);
  spot(ctx, 0, h * 0.3, w * 0.9, h * 0.8, AMBER, 0.12);
  ctx.restore();
  const fold = ctx.createLinearGradient(w, 0, w - u * 0.7, 0);
  fold.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  fold.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = fold;
  ctx.fillRect(w - u * 0.7, 0, u * 0.7, h);
  ctx.fillStyle = down(ctx, 0, h, ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.12)', 'rgba(0, 0, 0, 0.5)']);
  ctx.fillRect(0, 0, w, h);
}
