import * as THREE from 'three';
import { BOW, CENTRELINE_X, STATUS_COLUMN, ZONES, WREN_IDS } from '../interior/shipLayout';
import { SKIN, buildShell, wallBox, wallFacing, wallLines, wallPoint } from '../interior/zoneShell';
import type { WallLine } from '../interior/zoneShell';
import { block, box3, extinguisher, metricBox, nameplate, place, screen, stencil } from '../interior/zoneKit';
import type { ZoneBuild } from '../interior/zoneKit';
import { PAINT_CONTEXT } from '../../core/paintCanvas';
import { motion } from '../../motion';
import { t } from '../../content/strings';
import { dressCommons } from './dressing';
import { buildCrewTable, signalAt } from './roundTable';
import type { CrewTable } from './roundTable';
import type { StringKey } from '../../content/strings';
import type { ArcadeCabinet } from './arcadeCabinet';

/**
 * The Commons (DECISIONS D-50): the hub every way through the ship crosses, 24 m square under a
 * 9 m ceiling with a ring of high windows, and in its middle the ship status column.
 *
 * The north-west half is bare deck on purpose: the first level's walk runs from the Watch Room's
 * passage (north-east corner) straight to Electrical's doorway and to the port passage (both in the
 * west wall), and nothing stands within 1.5 m of either line. The mess tables are east of the
 * column, the galley along the aft wall's starboard half, the lockers and the notice board in the
 * port quarter aft of Electrical's doorway.
 */
export interface StatusColumn {
  /**
   * What the column shows: 'fault' flickers red (the blackout), 'lit' draws the ship's outline with `k` of
   * its sections powered, 0 to 1, bow to stern, and 'signal' the wave every screen shows as it surges.
   */
  set(state: 'fault' | 'lit' | 'signal', k?: number): void;
}

export const COMMONS_KIT_PIECES = ['Prop_Crate3'];

/** The mess tables: three straight rows running athwartships, east of the column. */
const MESS = { x: -6.65, length: 5.5, rows: [18.0, 20.9, 23.8], seats: 6, pitch: 0.85 } as const;
/** The gallery ledge under the high windows: its top, and how far it stands out of the wall. */
const GALLERY = { y: 5.86, depth: 1.0 } as const;
/** The status column's display: a band round the pillar at eye height. */
const BAND = { y0: 1.05, y1: 3.05, radius: 1.125 } as const;

type Point = [number, number, number];

/** A cylinder whose side carries metres over [4, 3], as metricBox's faces do. */
function metricCylinder(r: number, h: number, sides = 24, rTop = r): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(rTop, r, h, sides);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const around = (Math.PI * 2 * Math.max(r, rTop)) / 4;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, (uv.getY(i) * h) / 3);
  return geo;
}

/** One shape at many places. */
function many(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, at: Point[]): void {
  const mesh = new THREE.InstancedMesh(geo, mat, at.length);
  const m = new THREE.Matrix4();
  at.forEach(([x, y, zz], i) => mesh.setMatrixAt(i, m.makeTranslation(x, y, zz)));
  parent.add(mesh);
}

/** Text broken into lines no wider than `width`. */
function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** A pinned sheet of paper on a canvas, a little askew, with its lines of print. */
function sheet(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tilt: number, paper: string, size: number, lines: string[], title?: string): void {
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.rotate(tilt);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(-w / 2 + 5, -h / 2 + 6, w, h);
  g.fillStyle = paper;
  g.fillRect(-w / 2, -h / 2, w, h);
  g.fillStyle = '#b3261e';
  g.beginPath();
  g.arc(0, -h / 2 + 14, 7, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1d1f22';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  let ty = -h / 2 + 30;
  if (title) {
    g.font = `700 ${Math.round(size * 1.25)}px Rajdhani, sans-serif`;
    g.fillText(title, -w / 2 + 22, ty);
    ty += size * 1.25 + 8;
    g.fillRect(-w / 2 + 22, ty, w - 44, 3);
    ty += 14;
  }
  g.font = `600 ${size}px Rajdhani, sans-serif`;
  for (const text of lines) {
    for (const line of wrap(g, text, w - 44)) {
      g.fillText(line, -w / 2 + 22, ty);
      ty += size * 1.15;
    }
    ty += size * 0.3;
  }
  g.restore();
}

/** Printed paper on a wall: a lit canvas, dark in the blackout like everything else that is not a lamp. */
function poster(parent: THREE.Object3D, w: number, h: number, px: number, paint: (g: CanvasRenderingContext2D, cw: number, ch: number) => void, at: THREE.Vector3, yaw: number): void {
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = Math.round((px * h) / w);
  paint(canvas.getContext('2d', PAINT_CONTEXT)!, canvas.width, canvas.height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0 }));
  mesh.position.copy(at);
  mesh.rotation.y = yaw;
  parent.add(mesh);
}

export async function buildCommons(z: ZoneBuild): Promise<{ column: StatusColumn; arcade: ArcadeCabinet; table: CrewTable }> {
  await buildShell(z);
  const loose = {
    ceramic: new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.5, metalness: 0 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x2f4a63, roughness: 0.95, metalness: 0 }),
    coffee: new THREE.MeshStandardMaterial({ color: 0x1a0f08, roughness: 0.15, metalness: 0 }),
  };
  const { pause } = z.kit;
  const column = statusColumn(z);
  await pause();
  messTables(z, loose);
  await pause();
  galley(z, loose);
  await pause();
  await lockers(z, loose);
  await pause();
  noticeCorner(z, loose);
  signs(z);
  await pause();
  overhead(z);
  await pause();
  await dressCommons(z);
  await pause();
  const table = buildCrewTable(z);
  await pause();
  // In a chunk of its own, fetched here behind the ship's loading cover: not part of the first download.
  const { buildArcadeCabinet } = await import('./arcadeCabinet');
  const arcade = buildArcadeCabinet(z);
  return { column, arcade, table };
}

type Loose = Record<'ceramic' | 'cloth' | 'coffee', THREE.MeshStandardMaterial>;

const mug = (): THREE.BufferGeometry => new THREE.CylinderGeometry(0.042, 0.036, 0.095, 10);

/** Bow to stern: the order the column's sections light in. */
const SECTIONS = [...WREN_IDS].sort((a, b) => ZONES[a].z0 + ZONES[a].z1 - (ZONES[b].z0 + ZONES[b].z1));

function statusColumn(z: ZoneBuild): StatusColumn {
  const { kit, group, colliders } = z;
  const { m, dark } = kit;
  const C = STATUS_COLUMN;
  const H = z.zone.height;
  const col = new THREE.Group();
  col.position.set(C.x, 0, C.z);
  group.add(col);
  const ring = (mat: THREE.Material, r: number, h: number, y: number, rTop = r) => block(col, new THREE.CylinderGeometry(rTop, r, h, 40), mat, 0, y, 0);

  // The deck round it: a disc of tread plate inside an amber ring.
  const disc = new THREE.CircleGeometry(2.6, 48);
  const uv = disc.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * 1.3, 0.5 + (uv.getY(i) - 0.5) * 1.3);
  const plate = block(col, disc, kit.tread, 0, 0.007, 0);
  plate.rotation.x = -Math.PI / 2;
  plate.castShadow = false;
  const edge = block(col, new THREE.RingGeometry(2.6, 2.7, 48), kit.paint, 0, 0.009, 0);
  edge.rotation.x = -Math.PI / 2;
  edge.castShadow = false;

  // The pillar: a plinth, the display band between two bezels, and a ribbed shaft up into a collar.
  ring(dark, 1.5, 0.4, 0.2, 1.4);
  ring(kit.led, 1.2, 0.05, 0.425);
  block(col, metricCylinder(C.radius, BAND.y0 - 0.4, 40), m.recess, 0, (BAND.y0 + 0.4) / 2, 0);
  for (const y of [BAND.y0 - 0.02, BAND.y1 + 0.02]) ring(m.rail, 1.18, 0.08, y);
  for (const y of [BAND.y0 - 0.08, BAND.y1 + 0.08]) ring(kit.led, 1.2, 0.03, y);
  const shaft = BAND.y1 + 0.06;
  block(col, metricCylinder(C.radius, H - shaft, 40), m.panel, 0, (H + shaft) / 2, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    block(col, metricBox(0.09, H - shaft - 0.9, 0.05, [1, 1]), m.rail, Math.sin(a) * 1.115, (H + shaft - 0.9) / 2, Math.cos(a) * 1.115).rotation.y = a;
  }
  for (const y of [5.0, 7.0]) ring(m.rail, 1.17, 0.1, y);
  ring(m.rail, 1.13, 0.5, H - 0.7, 1.5);
  block(col, metricCylinder(1.5, 0.45, 40), m.recess, 0, H - 0.225, 0);
  colliders.push(box3(C.x - 1.3, 0, C.z - 1.3, C.x + 1.3, H, C.z + 1.3));

  // The display: one picture of the ship's plan, bow up as the minimap has it north-up, repeated
  // four times round the band so it reads from every doorway.
  let state: 'fault' | 'lit' | 'signal' = 'lit';
  let lit = SECTIONS.length;
  let phase = 0;
  const zMin = Math.min(...SECTIONS.map((id) => ZONES[id].z0));
  const zMax = Math.max(...SECTIONS.map((id) => ZONES[id].z1));
  const sc = screen(
    z,
    col,
    (Math.PI * 2 * BAND.radius) / 4,
    BAND.y1 - BAND.y0,
    (g, w, h) => {
      const fault = state !== 'lit';
      const ink = fault ? '#ff5a4f' : '#5cd1b0';
      g.fillStyle = fault ? '#170606' : '#04141a';
      g.fillRect(0, 0, w, h);
      g.fillStyle = ink;
      g.globalAlpha = 0.1;
      for (let y = 0; y < h; y += 22) g.fillRect(0, y, w, 1);
      g.globalAlpha = 1;
      g.strokeStyle = ink;
      g.lineWidth = 3;
      g.strokeRect(12, 12, w - 24, h - 24);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 42px Rajdhani, sans-serif';
      g.fillText(t(state === 'signal' ? 'commons.status.drill' : 'sign.commons.status'), w / 2, 48);
      if (state === 'signal') {
        g.lineWidth = 5;
        g.beginPath();
        for (let x = 16; x <= w - 16; x += 4) {
          const y = h * 0.52 - signalAt((x / w) * 9 + phase) * h * 0.27;
          if (x === 16) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
        g.font = '700 44px Rajdhani, sans-serif';
        g.fillText('02:09', w / 2, h - 46);
        return;
      }

      const top = 84;
      const bottom = h - 78;
      const s = (bottom - top) / (zMax - zMin);
      const px = (x: number) => w / 2 + (x - CENTRELINE_X) * s;
      const py = (zz: number) => top + (zz - zMin) * s;
      g.lineWidth = 2;
      SECTIONS.forEach((id, i) => {
        const r = ZONES[id];
        const on = !fault && i < lit;
        g.beginPath();
        if (id === 'bridge') {
          g.moveTo(px(r.x0), py(r.z1));
          g.lineTo(px(r.x0), py(r.z0 + BOW.cut));
          g.lineTo(px(r.x0 + BOW.cut), py(r.z0));
          g.lineTo(px(r.x1 - BOW.cut), py(r.z0));
          g.lineTo(px(r.x1), py(r.z0 + BOW.cut));
          g.lineTo(px(r.x1), py(r.z1));
          g.closePath();
        } else g.rect(px(r.x0), py(r.z0), (r.x1 - r.x0) * s, (r.z1 - r.z0) * s);
        if (on) {
          g.globalAlpha = 0.34;
          g.fill();
        }
        g.globalAlpha = on || fault ? 1 : 0.38;
        g.stroke();
        g.globalAlpha = 1;
      });
      // Where the reader stands.
      g.fillStyle = '#d9a441';
      g.fillRect(px(C.x) - 5, py(C.z) - 5, 10, 10);

      g.fillStyle = ink;
      if (fault || lit >= SECTIONS.length) {
        g.font = '700 32px Rajdhani, sans-serif';
        g.fillText(t(fault ? 'commons.status.fault' : 'commons.status.ok'), w / 2, h - 44);
      } else {
        g.strokeRect(70, h - 56, w - 140, 22);
        g.fillRect(70, h - 56, ((w - 140) * lit) / SECTIONS.length, 22);
      }
    },
    { live: true, px: 512 },
  );
  sc.mesh.geometry.dispose();
  sc.mesh.geometry = new THREE.CylinderGeometry(BAND.radius, BAND.radius, BAND.y1 - BAND.y0, 48, 1, true);
  sc.mesh.position.y = (BAND.y0 + BAND.y1) / 2;
  // A face's middle, not its seam, towards each wall.
  sc.mesh.rotation.y = -Math.PI / 4;
  const map = sc.material.map!;
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.set(4, 1);
  map.needsUpdate = true;

  // In the blackout the band breathes, slowly: one swell every three seconds, never a flash.
  let painted = 0;
  z.ticks.push((dt, elapsed) => {
    if (state === 'signal') {
      phase += dt * 3.4;
      sc.material.emissiveIntensity = 1;
      if ((painted += dt) > 0.09) {
        painted = 0;
        sc.repaint();
      }
      return;
    }
    if (state !== 'fault') return;
    sc.material.emissiveIntensity = motion.reduced ? 0.7 : 0.62 + 0.2 * Math.sin(elapsed * 2.1) + 0.08 * Math.sin(elapsed * 0.83 + 1);
  });

  let shown = 'lit1';
  return {
    set(next, k = 1) {
      const n = next !== 'lit' ? 0 : Math.min(SECTIONS.length, Math.floor(k * SECTIONS.length + 1e-6));
      const key = `${next}${n}`;
      if (key === shown) return;
      shown = key;
      state = next;
      lit = n;
      if (next === 'lit') sc.material.emissiveIntensity = 1;
      sc.repaint();
    },
  };
}

function messTables(z: ZoneBuild, loose: Loose): void {
  const { kit, group, colliders } = z;
  const { m, dark } = kit;
  const { x, length: L } = MESS;
  const posts: Point[] = [];
  const seats: Point[] = [];
  const feet: Point[] = [];
  for (const zc of MESS.rows) {
    block(group, metricBox(L, 0.05, 0.86, [2, 2]), m.rail, x, 0.765, zc);
    block(group, metricBox(L - 0.2, 0.1, 0.6, [2, 2]), m.recess, x, 0.69, zc);
    for (const dx of [-2.1, 0, 2.1]) {
      block(group, metricBox(0.14, 0.64, 0.46, [1, 1]), dark, x + dx, 0.32, zc);
      block(group, metricBox(0.3, 0.03, 1.42, [1, 1]), m.rail, x + dx, 0.015, zc);
    }
    for (const side of [-1, 1]) {
      // The stools are fixed: each stands on the rail that ties its row to the table's feet.
      block(group, metricBox(L - 0.6, 0.05, 0.05, [1, 1]), m.rail, x, 0.1, zc + side * 0.68);
      for (let i = 0; i < MESS.seats; i++) {
        const sx = x + (i - (MESS.seats - 1) / 2) * MESS.pitch;
        feet.push([sx, 0.02, zc + side * 0.68]);
        posts.push([sx, 0.24, zc + side * 0.68]);
        seats.push([sx, 0.485, zc + side * 0.68]);
      }
    }
    colliders.push(box3(x - L / 2 - 0.05, 0, zc - 0.9, x + L / 2 + 0.05, 0.95, zc + 0.9));
  }
  many(group, new THREE.CylinderGeometry(0.14, 0.16, 0.04, 12), m.rail, feet);
  many(group, new THREE.CylinderGeometry(0.045, 0.045, 0.44, 8), m.rail, posts);
  many(group, new THREE.CylinderGeometry(0.2, 0.17, 0.07, 16), dark, seats);

  // What the last sitting left: trays, mugs, a cloth.
  const [a, b, c] = MESS.rows;
  for (const [tx, tz, yaw] of [[x - 1.6, a + 0.1, 0.2], [x + 1.9, c - 0.12, -0.3], [x + 0.4, b + 0.05, 1.4]]) block(group, metricBox(0.42, 0.02, 0.3, [1, 1]), m.rail, tx, 0.8, tz).rotation.y = yaw;
  many(group, mug(), loose.ceramic, [[x - 1.52, 0.858, a + 0.14], [x - 0.3, 0.838, a - 0.2], [x + 2.3, 0.838, b + 0.18], [x - 2.2, 0.838, b - 0.1], [x + 1.95, 0.858, c - 0.1], [x - 0.9, 0.838, c + 0.22]]);
  block(group, metricBox(0.3, 0.03, 0.2, [1, 1]), loose.cloth, x + 0.9, 0.805, a - 0.15).rotation.y = 0.4;
}

function galley(z: ZoneBuild, loose: Loose): void {
  const { kit, group, colliders, zone: r } = z;
  const { m, dark } = kit;
  const lines = wallLines(r);
  const S = r.z1 - SKIN;
  const E = r.x1 - SKIN;

  // The back counter, along the aft wall from the cold store to the starboard corner.
  const x0 = -11.4;
  const len = E - x0;
  const cx = (E + x0) / 2;
  block(group, metricBox(len, 0.76, 0.7, [2, 2]), m.panel, cx, 0.48, S - 0.35);
  block(group, metricBox(len, 0.1, 0.6, [2, 2]), dark, cx, 0.05, S - 0.3);
  block(group, metricBox(len, 0.05, 0.76, [2, 2]), dark, cx, 0.885, S - 0.38);
  block(group, metricBox(len, 0.62, 0.03, [2, 2]), m.recess, cx, 1.22, S - 0.015);
  const seams: Point[] = [];
  const pulls: Point[] = [];
  for (let x = x0 + 0.9; x < E - 0.3; x += 0.9) {
    seams.push([x, 0.48, S - 0.705]);
    pulls.push([x - 0.45, 0.74, S - 0.715]);
  }
  many(group, new THREE.BoxGeometry(0.014, 0.72, 0.012), dark, seams);
  many(group, new THREE.BoxGeometry(0.26, 0.03, 0.03), m.rail, pulls);
  colliders.push(box3(x0, 0, S - 0.78, E, 1.0, S));

  // Cupboards over its port end, lit from beneath; an open shelf of mugs over the rest.
  block(group, metricBox(5.8, 0.8, 0.4, [2, 2]), m.panel, -8.5, 1.95, S - 0.2);
  block(group, new THREE.BoxGeometry(5.4, 0.02, 0.05), kit.lens, -8.5, 1.54, S - 0.3);
  many(group, new THREE.BoxGeometry(0.014, 0.76, 0.012), dark, [-10.43, -9.47, -8.5, -7.53, -6.57].map((x): Point => [x, 1.95, S - 0.405]));
  block(group, metricBox(3.7, 0.04, 0.3, [1, 1]), m.rail, -3.35, 1.6, S - 0.15);
  many(group, mug(), loose.ceramic, [0, 1, 2, 3, 4, 5, 6].map((i): Point => [-4.9 + i * 0.2, 1.668, S - 0.16]));
  poster(group, 0.9, 0.42, 512, (g, w, h) => {
    g.fillStyle = '#2b2a27';
    g.fillRect(0, 0, w, h);
    sheet(g, 14, 12, w - 28, h - 24, -0.02, '#e3ddcc', 50, [t('commons.notice.3')]);
  }, new THREE.Vector3(-3.0, 2.15, S - 0.012), wallFacing(lines.s));
  stencil(group, t('sign.commons.galley'), 2.2, -7.2, 2.68, S - 0.012, wallFacing(lines.s));

  // On the counter: the coffee machine, a sink, a hob with a pan left on it.
  const top = 0.91;
  block(group, metricBox(0.5, 0.6, 0.42, [1, 1]), dark, -2.5, top + 0.3, S - 0.36);
  block(group, new THREE.BoxGeometry(0.2, 0.07, 0.012), kit.lens, -2.5, top + 0.48, S - 0.574);
  block(group, metricBox(0.2, 0.06, 0.14, [1, 1]), m.rail, -2.5, top + 0.22, S - 0.62);
  block(group, metricBox(0.44, 0.03, 0.2, [1, 1]), m.rail, -2.5, top + 0.015, S - 0.66);
  block(group, new THREE.CylinderGeometry(0.1, 0.1, 0.18, 12), loose.coffee, -2.5, top + 0.69, S - 0.3);
  block(group, mug(), loose.ceramic, -2.5, top + 0.078, S - 0.64);
  block(group, new THREE.BoxGeometry(0.7, 0.012, 0.42), dark, -6.2, top + 0.002, S - 0.4);
  block(group, new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8), m.rail, -6.2, top + 0.15, S - 0.12);
  block(group, new THREE.BoxGeometry(0.03, 0.03, 0.2), m.rail, -6.2, top + 0.3, S - 0.2);
  block(group, new THREE.BoxGeometry(0.8, 0.012, 0.5), dark, -9.6, top + 0.002, S - 0.38);
  block(group, new THREE.CylinderGeometry(0.15, 0.13, 0.08, 14), dark, -9.4, top + 0.05, S - 0.4);
  block(group, new THREE.BoxGeometry(0.22, 0.02, 0.03), m.rail, -9.16, top + 0.08, S - 0.4);
  block(group, new THREE.BoxGeometry(0.7, 0.4, 0.012), dark, -9.6, 0.5, S - 0.706);
  block(group, new THREE.BoxGeometry(0.6, 0.03, 0.03), m.rail, -9.6, 0.74, S - 0.73);

  // The cold store closes the galley's port end, a stride short of the aft doorway.
  block(group, metricBox(1.0, 2.35, 0.9, [2, 2]), m.panel, -11.9, 1.175, S - 0.45);
  block(group, new THREE.BoxGeometry(0.014, 2.2, 0.012), dark, -11.9, 1.15, S - 0.906);
  many(group, new THREE.BoxGeometry(0.03, 0.5, 0.04), m.rail, [[-11.97, 1.2, S - 0.92], [-11.83, 1.2, S - 0.92]]);
  block(group, new THREE.BoxGeometry(0.8, 0.12, 0.012), dark, -11.9, 2.2, S - 0.906);
  poster(group, 0.7, 0.34, 512, (g, w, h) => {
    g.fillStyle = '#2b2a27';
    g.fillRect(0, 0, w, h);
    sheet(g, 12, 10, w - 24, h - 20, 0.015, '#d9a441', 54, [t('commons.notice.1')]);
  }, new THREE.Vector3(-12.412, 1.6, S - 0.45), -Math.PI / 2);
  colliders.push(box3(-12.4, 0, S - 0.9, -11.4, 2.35, S));

  // The serving counter, an aisle forward of the back one, open at both ends: a tray rail along
  // its mess side and a warming shelf over it.
  const ix = -7.5;
  const iz = 33.3;
  block(group, metricBox(7.8, 0.85, 0.8, [2, 2]), m.panel, ix, 0.525, iz);
  block(group, metricBox(7.7, 0.1, 0.7, [2, 2]), dark, ix, 0.05, iz);
  block(group, metricBox(7.9, 0.05, 0.9, [2, 2]), dark, ix, 0.975, iz);
  for (const dz of [0.14, 0.24]) block(group, new THREE.CylinderGeometry(0.018, 0.018, 7.6, 8), m.rail, ix, 0.86, iz - 0.4 - dz).rotation.z = Math.PI / 2;
  many(group, new THREE.BoxGeometry(0.04, 0.04, 0.3), m.rail, [-3.7, -1.85, 0, 1.85, 3.7].map((dx): Point => [ix + dx, 0.84, iz - 0.55]));
  block(group, metricBox(7.4, 0.04, 0.32, [1, 1]), m.rail, ix, 1.4, iz);
  many(group, new THREE.BoxGeometry(0.05, 0.4, 0.05), m.rail, [-3.6, -1.8, 0, 1.8, 3.6].map((dx): Point => [ix + dx, 1.2, iz]));
  block(group, new THREE.BoxGeometry(6.8, 0.02, 0.05), kit.lens, ix, 1.37, iz);
  block(group, metricBox(0.42, 0.1, 0.3, [1, 1]), m.rail, ix - 3.2, 1.05, iz - 0.05);
  block(group, new THREE.CylinderGeometry(0.16, 0.1, 0.12, 14), loose.ceramic, ix + 1.2, 1.06, iz + 0.1);
  many(group, mug(), loose.ceramic, [[ix + 2.6, 1.048, iz - 0.1], [ix + 2.78, 1.048, iz + 0.12], [ix - 1.1, 1.048, iz + 0.05]]);
  block(group, new THREE.BoxGeometry(8.6, 0.004, 0.06), kit.paint, ix + 0.1, 0.008, 32.2).castShadow = false;
  colliders.push(box3(ix - 3.95, 0, iz - 0.68, ix + 3.95, 1.45, iz + 0.45));

  // The water station, on the starboard wall forward of the galley.
  const w = lines.e;
  const a = 30.2;
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, along: number, y: number, n: number) => {
    const p = wallPoint(w, along, y, n);
    return block(group, geo, mat, p.x, p.y, p.z);
  };
  put(wallBox(w, 1.8, 2.1, 0.45, [2, 2]), m.panel, a, 1.05, 0.225);
  put(wallBox(w, 1.4, 0.78, 0.02, [1, 1]), dark, a, 1.3, 0.455);
  put(wallBox(w, 1.3, 0.04, 0.22, [1, 1]), m.rail, a, 0.93, 0.54);
  for (const side of [-1, 1]) {
    put(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), m.rail, a + side * 0.3, 1.5, 0.52);
    put(wallBox(w, 0.06, 0.6, 0.02, [1, 1]), kit.led, a + side * 0.8, 1.35, 0.455);
  }
  put(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 10), loose.ceramic, a, 1.42, 0.5);
  const sign = wallPoint(w, a, 2.36, 0.012);
  stencil(group, t('sign.commons.water'), 1.1, sign.x, sign.y, sign.z, wallFacing(w));
  const c0 = wallPoint(w, a - 0.9, 0, 0);
  const c1 = wallPoint(w, a + 0.9, 0, 0.66);
  colliders.push(box3(c0.x, 0, c0.z, c1.x, 2.1, c1.z));
  // Aft of the water station: OFF-WATCH stands where it hung (DECISIONS D-55).
  extinguisher(z, E, 32.2, -1, 0);
}

async function lockers(z: ZoneBuild, loose: Loose): Promise<void> {
  const { kit, group, colliders, zone: r } = z;
  const { m, dark } = kit;
  const w = wallLines(r).w;
  // As many as fit between the door to the crew's quarters and the aft wall.
  const COUNT = 7;
  const WIDE = 0.6;
  const hi = r.z1 - SKIN;
  const lo = hi - COUNT * WIDE;
  const mid = (lo + hi) / 2;
  const at = (a: number, y: number, n: number): Point => wallPoint(w, a, y, n).toArray();
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, a: number, y: number, n: number) => block(group, geo, mat, ...at(a, y, n));

  put(wallBox(w, COUNT * WIDE, 1.9, 0.55, [2, 2]), m.panel, mid, 1.05, 0.275);
  put(wallBox(w, COUNT * WIDE, 0.1, 0.5, [2, 2]), dark, mid, 0.05, 0.25);
  put(wallBox(w, COUNT * WIDE + 0.04, 0.04, 0.58, [2, 2]), m.rail, mid, 2.02, 0.29);
  const seams: Point[] = [];
  const slats: Point[] = [];
  const pulls: Point[] = [];
  const tags: Point[] = [];
  for (let i = 0; i < COUNT; i++) {
    const door = lo + (i + 0.5) * WIDE;
    if (i) seams.push(at(lo + i * WIDE, 1.05, 0.556));
    for (const y of [1.7, 1.76, 1.82]) slats.push(at(door, y, 0.556));
    pulls.push(at(door + 0.2, 1.1, 0.57));
    tags.push(at(door, 1.52, 0.555));
  }
  many(group, wallBox(w, 0.014, 1.84, 0.012, [1, 1]), dark, seams);
  many(group, wallBox(w, 0.34, 0.02, 0.012, [1, 1]), dark, slats);
  many(group, wallBox(w, 0.03, 0.16, 0.035, [1, 1]), m.rail, pulls);
  many(group, wallBox(w, 0.16, 0.05, 0.008, [1, 1]), kit.paint, tags);

  // One left open, a jacket still on its hook.
  const open = lo + 2.5 * WIDE;
  put(wallBox(w, 0.54, 1.8, 0.012, [1, 1]), dark, open, 1.05, 0.558);
  put(wallBox(w, 0.36, 0.62, 0.05, [1, 1]), loose.cloth, open, 1.35, 0.59);
  const leaf = new THREE.Group();
  leaf.position.set(...at(open - WIDE / 2, 0, 0.56));
  leaf.rotation.y = 1.25;
  group.add(leaf);
  block(leaf, metricBox(0.02, 1.84, 0.58, [1, 1]), m.panel, 0, 1.05, 0.29);

  const name = wallPoint(w, mid, 2.5, 0.012);
  stencil(group, t('sign.commons.lockers'), 2.4, name.x, name.y, name.z, wallFacing(w));
  const c0 = wallPoint(w, lo, 0, 0);
  const c1 = wallPoint(w, hi, 0, 0.58);
  colliders.push(box3(c0.x, 0, c0.z, c1.x, 2.05, c1.z));

  // A changing bench in front, bolted down, and kit stowed on top.
  const bx = c1.x + 1.35;
  block(group, metricBox(0.4, 0.05, 2.6, [1, 1]), m.rail, bx, 0.46, mid);
  many(group, metricBox(0.3, 0.44, 0.06, [1, 1]), dark, [-1.1, 0, 1.1].map((dz): Point => [bx, 0.22, mid + dz]));
  block(group, metricBox(0.3, 0.06, 0.22, [1, 1]), loose.cloth, bx, 0.515, mid - 0.8).rotation.y = 0.2;
  many(group, new THREE.BoxGeometry(0.28, 0.2, 0.11), dark, [[bx - 0.05, 0.1, mid + 0.5], [bx - 0.02, 0.1, mid + 0.65]]);
  colliders.push(box3(bx - 0.22, 0, mid - 1.3, bx + 0.22, 0.5, mid + 1.3));
  await Promise.all([
    place(group, 'Prop_Crate3', c0.x + 0.3, 2.29, lo + 0.45, 0.2, 0.5),
    place(group, 'Prop_Crate3', c0.x + 0.3, 2.29, hi - 0.45, 0.4, 0.5),
  ]);
}

function noticeCorner(z: ZoneBuild, loose: Loose): void {
  const { kit, group, colliders, zone: r } = z;
  const { m, dark } = kit;
  const w = wallLines(r).s;
  const S = r.z1 - SKIN;
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, a: number, y: number, n: number) => {
    const p = wallPoint(w, a, y, n);
    return block(group, geo, mat, p.x, p.y, p.z);
  };

  // The notice board: the watch rota, and what the crew pinned round it.
  const bx = -19.3;
  put(wallBox(w, 3.1, 1.6, 0.04, [1, 1]), m.rail, bx, 1.7, 0.02);
  poster(group, 3.0, 1.5, 1024, (g, cw, ch) => {
    g.fillStyle = '#2b2a27';
    g.fillRect(0, 0, cw, ch);
    sheet(g, 40, 40, 560, ch - 80, -0.012, '#e3ddcc', 34, [t('commons.rota.1'), t('commons.rota.2'), t('commons.rota.3'), t('commons.rota.4')], t('commons.rota.title'));
    sheet(g, 640, 50, 340, 190, 0.03, '#d9a441', 34, [t('commons.notice.2')]);
    sheet(g, 660, 280, 310, 150, -0.025, '#e3ddcc', 34, [t('commons.notice.1')]);
  }, wallPoint(w, bx, 1.7, 0.045), wallFacing(w));

  // The duty desk beside it, hard against the lockers, and its lamp.
  const dx = -23.76;
  put(wallBox(w, 1.4, 0.72, 0.6, [2, 2]), m.panel, dx, 0.36, 0.3);
  put(wallBox(w, 1.5, 0.04, 0.66, [1, 1]), m.rail, dx, 0.74, 0.33);
  put(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 8), m.rail, dx + 0.55, 0.96, 0.12);
  put(new THREE.BoxGeometry(0.22, 0.03, 0.1), dark, dx + 0.47, 1.17, 0.16);
  put(new THREE.BoxGeometry(0.18, 0.012, 0.06), kit.lens, dx + 0.47, 1.15, 0.16);
  put(new THREE.BoxGeometry(0.22, 0.012, 0.3), loose.ceramic, dx - 0.2, 0.767, 0.3).rotation.y = 0.2;
  colliders.push(box3(dx - 0.75, 0, S - 0.68, dx + 0.75, 0.8, S));
  extinguisher(z, -21.8, S, 0, -1);
}

function signs(z: ZoneBuild): void {
  const { kit, group, zone: r } = z;
  const lines = wallLines(r);
  const N = r.z0 + SKIN;
  const S = r.z1 - SKIN;
  const W = r.x0 + SKIN;
  const E = r.x1 - SKIN;

  // Over each doorway that leads into a passage, where the passage goes. (A doorway into a room
  // carries the room's name already: doorway.ts.)
  nameplate(group, kit, t('sign.way.bridge'), 1.8, CENTRELINE_X, 3.3, N + 0.012, 0);
  nameplate(group, kit, t('sign.way.watch'), 1.8, -3.2, 3.3, N + 0.012, 0);
  nameplate(group, kit, t('sign.way.aft'), 2.2, CENTRELINE_X, 3.3, S - 0.012, Math.PI);
  nameplate(group, kit, t('room.turret'), 1.8, W + 0.012, 3.3, 14, Math.PI / 2);

  // Two boards for someone standing in the room: on the forward wall, the Turret Bay is to the
  // left; on the port wall between its doorways, Electrical is to the left.
  const board = (w: WallLine, key: StringKey, a: number) => {
    const back = wallPoint(w, a, 2.5, 0.015);
    block(group, wallBox(w, 2.3, 0.56, 0.03, [1, 1]), kit.dark, back.x, back.y, back.z);
    const face = wallPoint(w, a, 2.5, 0.036);
    stencil(group, t(key), 2.0, face.x, face.y, face.z, wallFacing(w), 1);
  };
  board(lines.n, 'sign.way.turret', -23.2);
  board(lines.w, 'sign.way.electrical', 18);

  // On the deck before every opening, the room it leads to, read as you walk at it.
  const deck = (key: StringKey, x: number, zz: number, turn: number) => {
    const s = stencil(group, t(key), 2.4, x, 0.012, zz, 0, 0.5);
    s.rotation.set(-Math.PI / 2, 0, turn);
  };
  deck('room.bridge', CENTRELINE_X, N + 2.3, 0);
  deck('room.watch', -3.2, N + 2.3, 0);
  deck('room.turret', W + 2.3, 14, Math.PI / 2);
  deck('room.electrical', W + 2.3, 22, Math.PI / 2);
  deck('room.cargo', CENTRELINE_X, S - 2.3, Math.PI);
  deck('room.survey', E - 2.3, 26, -Math.PI / 2);
  deck('room.staffRoom', E - 2.3, 17, -Math.PI / 2);
  deck('room.crewQuarters', W + 2.3, 30.2, Math.PI / 2);
  extinguisher(z, W, 19.5, 1, 0);
}

function overhead(z: ZoneBuild): void {
  const { kit, group, zone: r } = z;
  const { m, dark } = kit;
  const H = r.height;
  const C = STATUS_COLUMN;

  // The gallery: a ledge right round the room under the high windows, on a bracket at every bay
  // line, with a rail along its edge and a light strip beneath it.
  for (const w of Object.values(wallLines(r))) {
    // The fore and aft ledges run wall to wall; the side ones fit between them.
    const inset = SKIN + (w.along === 'z' ? GALLERY.depth : 0);
    const lo = w.lo + inset;
    const hi = w.hi - inset;
    const len = hi - lo;
    const mid = (lo + hi) / 2;
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material, a: number, y: number, n: number) => {
      const p = wallPoint(w, a, y, n);
      return block(group, geo, mat, p.x, p.y, p.z);
    };
    put(wallBox(w, len, 0.14, GALLERY.depth, [2, 2]), m.recess, mid, GALLERY.y - 0.07, GALLERY.depth / 2);
    put(wallBox(w, len, 0.18, 0.04, [2, 2]), m.rail, mid, GALLERY.y - 0.07, GALLERY.depth + 0.02);
    put(wallBox(w, len - 0.4, 0.03, 0.04, [1, 1]), kit.led, mid, GALLERY.y - 0.17, GALLERY.depth - 0.04);
    put(wallBox(w, len, 0.06, 0.06, [1, 1]), m.rail, mid, GALLERY.y + 0.96, GALLERY.depth - 0.05);
    put(wallBox(w, len, 0.04, 0.04, [1, 1]), m.rail, mid, GALLERY.y + 0.5, GALLERY.depth - 0.05);
    const posts: Point[] = [];
    const brackets: Point[] = [];
    for (let a = w.lo + 2; a < w.hi - 0.01; a += 2) if (a > lo && a < hi) posts.push(wallPoint(w, a, GALLERY.y + 0.48, GALLERY.depth - 0.05).toArray());
    for (let a = w.lo + 4; a < w.hi - 0.01; a += 4) brackets.push(wallPoint(w, a, GALLERY.y - 0.4, 0.4).toArray());
    many(group, wallBox(w, 0.05, 0.96, 0.05, [1, 1]), m.rail, posts);
    many(group, wallBox(w, 0.12, 0.52, 0.8, [1, 1]), m.rail, brackets);
  }

  // The roof over the column: a square of girders hung under the beams, braced back to the collar.
  const G = 4;
  for (const side of [-1, 1]) {
    block(group, metricBox(G * 2 + 0.3, 0.5, 0.3, [2, 2]), m.recess, C.x, H - 0.55, C.z + side * G);
    block(group, metricBox(0.3, 0.5, G * 2 - 0.3, [2, 2]), m.recess, C.x + side * G, H - 0.55, C.z);
    block(group, metricBox(G * 2 + 0.4, 0.05, 0.4, [1, 1]), m.rail, C.x, H - 0.825, C.z + side * G);
    block(group, metricBox(0.4, 0.05, G * 2 - 0.4, [1, 1]), m.rail, C.x + side * G, H - 0.825, C.z);
    for (const other of [-1, 1]) {
      const reach = (1.5 + G * Math.SQRT2) / 2 / Math.SQRT2;
      block(group, metricBox(0.16, 0.2, G * Math.SQRT2 - 1.5, [1, 1]), m.rail, C.x + side * reach, H - 0.55, C.z + other * reach).rotation.y = Math.atan2(side, other);
    }
  }

  // Two air ducts athwartships, each turning up into the roof short of the walls.
  const x0 = r.x0 + 2.6;
  const x1 = r.x1 - 2.6;
  const cx = (x0 + x1) / 2;
  const y = 7.85;
  const bands: Point[] = [];
  const rods: Point[] = [];
  const outlets: Point[] = [];
  for (const dz of [16, 32]) {
    block(group, metricCylinder(0.42, x1 - x0, 14), m.recess, cx, y, dz).rotation.z = Math.PI / 2;
    for (const x of [x0, x1]) {
      block(group, new THREE.SphereGeometry(0.42, 14, 8), m.recess, x, y, dz);
      block(group, metricCylinder(0.42, H - y, 14), m.recess, x, (H + y) / 2, dz);
    }
    for (let x = x0 + 2.35; x < x1 - 1; x += 4.7) {
      bands.push([x, y, dz]);
      rods.push([x, (H + y) / 2, dz - 0.3], [x, (H + y) / 2, dz + 0.3]);
    }
    for (const x of [cx - 6, cx, cx + 6]) outlets.push([x, y - 0.47, dz]);
  }
  const band = new THREE.CylinderGeometry(0.46, 0.46, 0.14, 14);
  band.rotateZ(Math.PI / 2);
  many(group, band, m.rail, bands);
  many(group, new THREE.BoxGeometry(0.04, H - y, 0.04), m.rail, rods);
  many(group, metricBox(0.9, 0.12, 0.5, [1, 1]), dark, outlets);

  // Four high-bay lamps, hung under the shell's own lamps and lit by the same fixtures.
  const rodsDown: Point[] = [];
  const shades: Point[] = [];
  const rims: Point[] = [];
  const lenses: Point[] = [];
  for (const x of [-19.2, -7.2]) {
    for (const zz of [18, 30]) {
      rodsDown.push([x, (H + 7.14) / 2, zz]);
      shades.push([x, 6.95, zz]);
      rims.push([x, 6.76, zz]);
      lenses.push([x, 6.745, zz]);
    }
  }
  many(group, new THREE.CylinderGeometry(0.03, 0.03, H - 7.14, 8), m.rail, rodsDown);
  many(group, new THREE.CylinderGeometry(0.5, 0.85, 0.38, 24), dark, shades);
  many(group, new THREE.CylinderGeometry(0.87, 0.87, 0.05, 24), m.rail, rims);
  many(group, new THREE.CylinderGeometry(0.66, 0.66, 0.03, 24), kit.lens, lenses);
}
