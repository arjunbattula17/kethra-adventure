import * as THREE from 'three';
import { EXTENT, ZONES } from '../interior/shipLayout';
import type { ZoneId } from '../interior/shipLayout';
import { buildShell, wallBox, wallFacing, wallLines, wallPoint } from '../interior/zoneShell';
import type { WallLine } from '../interior/zoneShell';
import { block, box3, extinguisher, metricBox, pipe, place, screen, stencil } from '../interior/zoneKit';
import type { ZoneBuild } from '../interior/zoneKit';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';

/**
 * The hallways (DECISIONS D-50): each is its shell, its wayfinding signs and whatever breaks up its
 * length. A sign's arrow is chosen where the sign is hung, for the way it is read from: on a board
 * across a hall, up is straight on; on a side wall, the arrow points along the hall.
 */
export const HALL_KIT_PIECES = ['Prop_Vent_Big', 'Prop_Chest', 'Prop_Crate3'];

export async function buildHall(z: ZoneBuild): Promise<void> {
  await buildShell(z);
  await DRESS[z.zone.id]?.(z);
}

/**
 * A dark plate behind a hall's walls, as a box from corner to corner. Walls meet with a hair between them here and
 * there, and only black space was behind it (a room behind a shut door is not drawn); Kethra hangs to port once the
 * ship is there, and would show as a line of light.
 */
function backing(z: ZoneBuild, [x0, x1]: [number, number], [y0, y1]: [number, number], [z0, z1]: [number, number]): void {
  block(z.group, metricBox(x1 - x0, y1 - y0, z1 - z0, [1, 1]), z.kit.m.recess, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).castShadow = false;
}

type Arrow = '←' | '↑' | '→';

/** A wayfinding string's words (content/strings.ts, sign.way.*), with the arrow that is right for where this sign hangs. */
function way(key: StringKey, arrow: Arrow): string {
  const words = t(key).replace(/\s*[←↑↓→]\s*/g, '');
  return arrow === '←' ? `← ${words}` : `${words} ${arrow}`;
}

/** How long a stencil's lettering runs on a plane `w` wide (wallsTextures.ts: 74 px letters, spaced, on 1024). */
const lettering = (text: string, w: number): number => text.length * 0.056 * w;

/** A sign plate on a wall at `a` along it: one stencilled line under another, over an amber rule. */
function wallSign(z: ZoneBuild, w: WallLine, a: number, lines: string[], y = 2.3, width = 2): void {
  const pitch = width * 0.15;
  const len = Math.max(...lines.map((line) => lettering(line, width))) + 0.3;
  const h = lines.length * pitch + 0.12;
  const plate = wallPoint(w, a, y, 0.015);
  block(z.group, wallBox(w, len, h, 0.03, [1, 1]), z.kit.m.recess, plate.x, plate.y, plate.z).castShadow = false;
  const rule = wallPoint(w, a, y - h / 2 + 0.03, 0.018);
  block(z.group, wallBox(w, len - 0.12, 0.022, 0.03, [1, 1]), z.kit.paint, rule.x, rule.y, rule.z).castShadow = false;
  lines.forEach((line, i) => {
    const p = wallPoint(w, a, y + 0.02 + ((lines.length - 1) / 2 - i) * pitch, 0.036);
    stencil(z.group, line, width, p.x, p.y, p.z, wallFacing(w));
  });
}

/**
 * A sign board hung across a hall at (x, zz), read from both ways along it: `front` faces along
 * `yaw` (0 faces +Z), `back` the other way. Each is rows of signs, a row given left to right as
 * its reader sees it.
 */
function overhead(z: ZoneBuild, x: number, zz: number, yaw: number, front: string[][], back: string[][], width = 2): void {
  const { m } = z.kit;
  const H = z.zone.height;
  const span = 3.4;
  const pitch = width * 0.15;
  const h = Math.max(front.length, back.length) * pitch + 0.12;
  const top = H - 0.5;
  const g = new THREE.Group();
  g.position.set(x, 0, zz);
  g.rotation.y = yaw;
  z.group.add(g);
  block(g, metricBox(span, h, 0.06, [1, 1]), m.recess, 0, top - h / 2, 0);
  for (const y of [top, top - h]) block(g, metricBox(span + 0.04, 0.03, 0.09, [1, 1]), m.rail, 0, y, 0);
  for (const side of [-1, 1]) block(g, metricBox(0.03, H - top, 0.03, [1, 1]), m.rail, side * 0.7, (H + top) / 2, 0);
  for (const [rows, face] of [[front, 1], [back, -1]] as const) {
    rows.forEach((row, i) => {
      const y = top - h / 2 + ((rows.length - 1) / 2 - i) * pitch;
      row.forEach((text, j) => stencil(g, text, width, face * (j - (row.length - 1) / 2) * (span / row.length), y, face * 0.034, face > 0 ? 0 : Math.PI));
    });
  }
}

/** A cable tray between two points at one height, along X or along Z, hung from the ceiling at `hang`. */
export function cableTray(z: ZoneBuild, x0: number, z0: number, x1: number, z1: number, y: number, hang: number): void {
  const { m, dark } = z.kit;
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const run = (l: number, h: number, d: number) => (alongX ? metricBox(l, h, d, [1, 1]) : metricBox(d, h, l, [1, 1]));
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, along: number, across: number, yy: number) => {
    const part = block(z.group, geo, mat, cx + (alongX ? along : across), yy, cz + (alongX ? across : along));
    part.castShadow = false;
    return part;
  };
  put(run(len, 0.025, 0.36), m.recess, 0, 0, y);
  for (const side of [-1, 1]) put(run(len, 0.08, 0.02), m.rail, 0, side * 0.18, y + 0.035);
  for (const [across, radius] of [[-0.1, 0.035], [0, 0.026], [0.09, 0.04]] as const) {
    const cable = put(new THREE.CylinderGeometry(radius, radius, len - 0.04, 6, 1, true), dark, 0, across, y + 0.0125 + radius);
    if (alongX) cable.rotation.z = Math.PI / 2;
    else cable.rotation.x = Math.PI / 2;
  }
  for (let along = -len / 2 + Math.min(1, len / 2); along < len / 2; along += 2) {
    for (const side of [-1, 1]) put(new THREE.BoxGeometry(0.02, hang - y, 0.02), m.rail, along, side * 0.18, (hang + y) / 2);
  }
}

/** A hall's own tray, down its length on one side of its lamps. */
function hallTray(z: ZoneBuild, axis: 'x' | 'z', side: 1 | -1): void {
  const r = z.zone;
  const y = r.height - 0.46;
  const off = side * 1.25;
  if (axis === 'x') cableTray(z, r.x0 + 0.12, (r.z0 + r.z1) / 2 + off, r.x1 - 0.12, (r.z0 + r.z1) / 2 + off, y, r.height);
  else cableTray(z, (r.x0 + r.x1) / 2 + off, r.z0 + 0.12, (r.x0 + r.x1) / 2 + off, r.z1 - 0.12, y, r.height);
}

/** The kit's long grille, set into a wall at `a` along it with its middle at `y`. */
export async function wallVent(z: ZoneBuild, w: WallLine, a: number, y: number): Promise<void> {
  const p = wallPoint(w, a, y, 0.07);
  const vent = await place(z.group, 'Prop_Vent_Big', p.x, p.y, p.z);
  vent.rotation.order = 'YXZ';
  vent.rotation.set(Math.PI / 2, wallFacing(w), 0);
}

/** The ship's deck plan on a wall screen, with a mark where the reader stands. */
function planScreen(z: ZoneBuild, w: WallLine, a: number, hereX: number, hereZ: number): void {
  const W = 1.0;
  const Hs = 1.6;
  const y = 1.75;
  const bezel = wallPoint(w, a, y, 0.07);
  block(z.group, wallBox(w, W + 0.14, Hs + 0.14, 0.14, [1, 1]), z.kit.dark, bezel.x, bezel.y, bezel.z);
  const plan = screen(z, z.group, W, Hs, (c, cw, ch) => {
    const ink = '#5cd1b0';
    c.fillStyle = '#04141a';
    c.fillRect(0, 0, cw, ch);
    c.strokeStyle = ink;
    c.lineWidth = 4;
    c.strokeRect(8, 8, cw - 16, ch - 16);
    c.fillStyle = ink;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '700 40px Rajdhani, sans-serif';
    c.fillText(`${t('sign.deck.code')} · ${t('sign.deck.label')}`, cw / 2, 50);
    // Bow up, as the minimap draws it with north up: the whole ship in the space under the title.
    const scale = Math.min((cw - 44) / (EXTENT.x1 - EXTENT.x0), (ch - 190) / (EXTENT.z1 - EXTENT.z0));
    const px = (x: number) => cw / 2 + (x - (EXTENT.x0 + EXTENT.x1) / 2) * scale;
    const py = (zz: number) => 96 + (zz - EXTENT.z0) * scale;
    for (const r of Object.values(ZONES)) {
      const room = r.kind === 'room';
      c.fillStyle = room ? 'rgba(92,209,176,0.16)' : 'rgba(92,209,176,0.07)';
      c.strokeStyle = room ? ink : 'rgba(92,209,176,0.5)';
      c.lineWidth = room ? 2.5 : 1.5;
      c.fillRect(px(r.x0), py(r.z0), (r.x1 - r.x0) * scale, (r.z1 - r.z0) * scale);
      c.strokeRect(px(r.x0), py(r.z0), (r.x1 - r.x0) * scale, (r.z1 - r.z0) * scale);
      if (!room) continue;
      c.fillStyle = ink;
      // Two short lines rather than one that runs out through the room's walls.
      const words = t(r.name as StringKey).split(' ');
      const lines = words.length > 1 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : words;
      let size = 13;
      const wide = (r.x1 - r.x0) * scale - 6;
      do c.font = `700 ${size}px Rajdhani, sans-serif`;
      while (Math.max(...lines.map((line) => c.measureText(line).width)) > wide && --size > 7);
      lines.forEach((line, i) => c.fillText(line, px((r.x0 + r.x1) / 2), py((r.z0 + r.z1) / 2) + (i - (lines.length - 1) / 2) * size));
    }
    const amber = '#f2b63d';
    c.fillStyle = amber;
    c.strokeStyle = amber;
    c.beginPath();
    c.arc(px(hereX), py(hereZ), 6, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(px(hereX), py(hereZ), 13, 0, Math.PI * 2);
    c.stroke();
    c.font = '700 30px Rajdhani, sans-serif';
    c.fillText(`● ${t('sign.plan.here')}`, cw / 2, ch - 44);
  });
  plan.mesh.position.copy(wallPoint(w, a, y, 0.142));
  plan.mesh.rotation.y = wallFacing(w);
}

/** Pipes along the foot of a wall from `a0` to `a1`, on brackets. */
function pipeRun(z: ZoneBuild, w: WallLine, a0: number, a1: number): void {
  const { m } = z.kit;
  for (const [y, radius] of [[0.42, 0.055], [0.62, 0.04], [0.8, 0.055]] as const) pipe(z.group, m.rail, wallPoint(w, a0, y, 0.17), wallPoint(w, a1, y, 0.17), radius);
  for (let a = a0 + 0.3; a < a1; a += 1.4) {
    const p = wallPoint(w, a, 0.6, 0.12);
    block(z.group, wallBox(w, 0.08, 0.62, 0.24, [1, 1]), m.recess, p.x, p.y, p.z);
  }
  for (const a of [a0, a1]) {
    const p = wallPoint(w, a, 0.6, 0.12);
    block(z.group, wallBox(w, 0.14, 0.7, 0.24, [1, 1]), m.rail, p.x, p.y, p.z);
  }
  const c0 = wallPoint(w, a0 - 0.07, 0, 0);
  const c1 = wallPoint(w, a1 + 0.07, 0, 0.26);
  z.colliders.push(box3(c0.x, 0, c0.z, c1.x, 1, c1.z));
}

/** Three pipes up a wall from deck to ceiling at `a`, clamped twice. */
function riser(z: ZoneBuild, w: WallLine, a: number): void {
  const { m } = z.kit;
  const H = z.zone.height;
  [0.055, 0.04, 0.055].forEach((radius, i) => pipe(z.group, m.rail, wallPoint(w, a + i * 0.16, 0, 0.12), wallPoint(w, a + i * 0.16, H, 0.12), radius));
  for (const y of [0.9, 2.7]) {
    const p = wallPoint(w, a + 0.16, y, 0.1);
    block(z.group, wallBox(w, 0.56, 0.08, 0.2, [1, 1]), m.recess, p.x, p.y, p.z);
  }
  const c0 = wallPoint(w, a - 0.1, 0, 0);
  const c1 = wallPoint(w, a + 0.42, 0, 0.22);
  z.colliders.push(box3(c0.x, 0, c0.z, c1.x, 3.2, c1.z));
}

/** A fire point: an extinguisher on its plate, under its name. */
function firePoint(z: ZoneBuild, w: WallLine, a: number): void {
  const plate = wallPoint(w, a, 0.85, 0.01);
  block(z.group, wallBox(w, 0.5, 1.0, 0.02, [1, 1]), z.kit.m.recess, plate.x, plate.y, plate.z).castShadow = false;
  const face = wallPoint(w, a, 0, 0.02);
  extinguisher(z, face.x, face.z, w.along === 'z' ? w.inward : 0, w.along === 'x' ? w.inward : 0);
  const sign = wallPoint(w, a, 1.62, 0.014);
  stencil(z.group, t('sign.fire'), 1.5, sign.x, sign.y, sign.z, wallFacing(w));
}

/** An air duct coming down a wall from the ceiling to a louvred outlet at `y`, above head height. */
function wallDuct(z: ZoneBuild, w: WallLine, a: number, y: number): void {
  const { m } = z.kit;
  const H = z.zone.height;
  const box = wallPoint(w, a, y, 0.14);
  block(z.group, wallBox(w, 1.3, 0.62, 0.28, [1, 1]), m.recess, box.x, box.y, box.z);
  const trunk = wallPoint(w, a, (H + y + 0.31) / 2, 0.11);
  block(z.group, wallBox(w, 0.6, H - y - 0.31, 0.22, [1, 1]), m.recess, trunk.x, trunk.y, trunk.z);
  for (const dy of [-0.33, 0.33]) {
    const edge = wallPoint(w, a, y + dy, 0.15);
    block(z.group, wallBox(w, 1.36, 0.04, 0.32, [1, 1]), m.rail, edge.x, edge.y, edge.z);
  }
  for (let k = -2; k <= 2; k++) {
    const slat = wallPoint(w, a, y + k * 0.1, 0.285);
    block(z.group, wallBox(w, 1.14, 0.03, 0.02, [1, 1]), m.rail, slat.x, slat.y, slat.z);
  }
}

/** Stowage along a wall from `a0`: two lockers on the deck and a shelf of boxes over them. */
async function stowage(z: ZoneBuild, w: WallLine, a0: number): Promise<void> {
  const { m } = z.kit;
  const len = 3.4;
  const yaw = wallFacing(w);
  const jobs: Promise<unknown>[] = [];
  for (const a of [a0 + 0.8, a0 + 2.6]) {
    const p = wallPoint(w, a, 0, 0.4);
    jobs.push(place(z.group, 'Prop_Chest', p.x, 0, p.z, yaw));
  }
  const shelf = wallPoint(w, a0 + len / 2, 1.3, 0.26);
  block(z.group, wallBox(w, len, 0.04, 0.52, [1, 1]), m.recess, shelf.x, shelf.y, shelf.z);
  for (const a of [a0 + 0.03, a0 + len / 2, a0 + len - 0.03]) {
    const post = wallPoint(w, a, 0.95, 0.49);
    block(z.group, wallBox(w, 0.05, 1.9, 0.05, [1, 1]), m.rail, post.x, post.y, post.z);
  }
  const lip = wallPoint(w, a0 + len / 2, 1.42, 0.5);
  block(z.group, wallBox(w, len, 0.03, 0.03, [1, 1]), m.rail, lip.x, lip.y, lip.z);
  for (const [a, turn] of [[a0 + 0.6, 0.2], [a0 + 1.3, -0.1], [a0 + 2.7, 0.35]] as const) {
    const p = wallPoint(w, a, 1.57, 0.27);
    jobs.push(place(z.group, 'Prop_Crate3', p.x, p.y, p.z, yaw + turn, 0.5));
  }
  const sign = wallPoint(w, a0 + len / 2, 2.3, 0.014);
  stencil(z.group, t('sign.stow'), 1.5, sign.x, sign.y, sign.z, yaw);
  const c0 = wallPoint(w, a0, 0, 0);
  const c1 = wallPoint(w, a0 + len, 0, 0.8);
  z.colliders.push(box3(c0.x, 0, c0.z, c1.x, 1.9, c1.z));
  await Promise.all(jobs);
}

const DRESS: Partial<Record<ZoneId, (z: ZoneBuild) => void | Promise<void>>> = {
  watchPass(z) {
    const L = wallLines(z.zone);
    hallTray(z, 'z', -1);
    wallSign(z, L.e, 10.4, [way('sign.way.commons', '→')]);
    wallSign(z, L.w, 10.4, [way('sign.way.watch', '→')]);
  },

  async foreSpine(z) {
    const L = wallLines(z.zone);
    hallTray(z, 'z', 1);
    overhead(z, -15.2, 5.4, 0, [[way('sign.way.turret', '←'), way('sign.way.bridge', '↑')]], [[way('sign.way.commons', '↑')]]);
    planScreen(z, L.w, 6.6, -15.2, 6.6);
    wallSign(z, L.e, 9.8, [way('sign.way.bridge', '←'), way('sign.way.commons', '→')]);
    await wallVent(z, L.e, 6.2, 0.62);
  },

  foreCorridor(z) {
    const L = wallLines(z.zone);
    // The far side of the hollow between this hall, the spine and the Flight Bay, from under the deck up; then where
    // the walls' two bands meet, inside the one shared with the Bridge and the one with the door to Comms.
    backing(z, [-21.12, -21.08], [-4, 4], [4.005, 11.995]);
    backing(z, [-33.2, -17.4], [2.9, 3.4], [-0.01, 0.01]);
    backing(z, [-33.21, -33.19], [2.9, 3.4], [0.02, 3.98]);
    hallTray(z, 'x', -1);
    // The spine's tray comes in over its mouth and joins this one.
    cableTray(z, -13.95, 0.93, -13.95, 4, z.zone.height - 0.46, z.zone.height);
    // Inside the corner with the spine on the port side, where the two walls stop short of each other at the foot.
    block(z.group, metricBox(1, 0.8, 0.38, [1, 1]), z.kit.m.recess, -17.704, 0.4, 4.194).castShadow = false;
    // Facing whoever comes up the spine: the Flight Bay and Comms to the left, the Deflectors to the right.
    wallSign(z, L.n, -19.3, [way('sign.way.turret', '←'), way('sign.way.comms', '←')]);
    wallSign(z, L.n, -11.3, [way('sign.way.deflectors', '→')]);
    wallSign(z, L.n, -27.2, [way('sign.way.bridge', '→'), way('sign.way.commons', '→')]);
    overhead(z, -25.2, 2, Math.PI / 2, [[way('sign.way.turret', '←'), way('sign.way.comms', '↑')]], [[way('sign.way.bridge', '←'), way('sign.way.commons', '→')]]);
    pipeRun(z, L.s, -24.8, -17.6);
    firePoint(z, L.e, 2);
    wallDuct(z, L.n, -23.2, 2.85);
  },

  async portPassage(z) {
    const L = wallLines(z.zone);
    // Where the two bands of the wall with the door to Life Support meet, and on beside Electrical.
    backing(z, [-33.21, -33.19], [2.9, 4.05], [12.02, 17.5]);
    hallTray(z, 'x', 1);
    overhead(z, -26.7, 14, Math.PI / 2, [[way('sign.way.turret', '→'), way('sign.way.lifeSupport', '↑')]], [[way('sign.way.commons', '↑'), way('sign.way.electrical', '→')]]);
    planScreen(z, L.s, -29.2, -29.2, 14);
    wallSign(z, L.s, -27.2, [way('sign.way.commons', '←'), way('sign.way.electrical', '←')]);
    await wallVent(z, L.s, -31.6, 0.62);
  },

  aftSpine(z) {
    const L = wallLines(z.zone);
    hallTray(z, 'z', 1);
    overhead(z, -15.2, 39, Math.PI, [[way('sign.way.aft', '↑')], [way('sign.way.security', '←'), way('sign.way.medBay', '→')]], [[way('sign.way.commons', '↑')]]);
    overhead(
      z,
      -15.2,
      49,
      Math.PI,
      [
        [way('sign.way.cargo', '↑'), way('sign.way.core', '↑')],
        [way('sign.way.engine.stbd', '←'), way('sign.way.engine.port', '→')],
      ],
      [[way('sign.way.commons', '↑')]],
    );
    planScreen(z, L.w, 46.6, -15.2, 46.6);
    riser(z, L.w, 40.6);
    firePoint(z, L.e, 41);
  },

  portLink(z) {
    const L = wallLines(z.zone);
    hallTray(z, 'z', -1);
    wallSign(z, L.s, -25.2, [way('sign.way.core', '←')]);
    wallSign(z, L.w, 66, [way('sign.way.engine.port', '→')]);
    wallSign(z, L.e, 66, [way('sign.way.core', '→')]);
    // Facing whoever steps out of the Drive Core, which was a bare wall.
    wallSign(z, L.w, 74, [way('sign.way.engine.port', '→'), way('sign.way.cargo', '→')]);
    pipeRun(z, L.w, 68.4, 71.6);
    const label = wallPoint(L.w, 70, 1.5, 0.014);
    stencil(z.group, t('sign.core.coolant'), 1.5, label.x, label.y, label.z, wallFacing(L.w));
  },

  async stbdLink(z) {
    const L = wallLines(z.zone);
    hallTray(z, 'z', 1);
    wallSign(z, L.s, -5.2, [way('sign.way.core', '→')]);
    wallSign(z, L.w, 66, [way('sign.way.engine.stbd', '→')]);
    wallSign(z, L.e, 66, [way('sign.way.core', '→')]);
    wallSign(z, L.e, 74, [way('sign.way.engine.stbd', '←'), way('sign.way.cargo', '←')]);
    await stowage(z, L.e, 68.3);
  },
};
