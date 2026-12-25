import * as THREE from 'three';
import { buildShell, lampLightY, wallFacing, wallLines, wallPoint } from '../interior/zoneShell';
import { aimTarget, block, box3, metricBox, pipe, place, screen, stencil } from '../interior/zoneKit';
import type { AftCheck, Fixture, ZoneBuild } from '../interior/zoneKit';
import { PAINT_CONTEXT } from '../../core/paintCanvas';
import { t } from '../../content/strings';

/**
 * The Drive Core (DECISIONS D-50), the last room aft and the tallest: one column of light from the
 * deck to the ceiling ten metres up, banded by containment rings, inside a ring of railing the
 * player walks round and never through. Coolant mains rise beside it and run out to the side
 * walls; a console faces each of the three doorways from inside the railing.
 *
 * The column keeps its own light whatever the ship's power stage: setPower(0) is the blackout, a
 * faint slow pulse, and setPower(1) the routed ship, brighter and quicker. The pulse is well under
 * one a second and a small part of the glow, so nothing here flashes.
 */
export interface DriveCore {
  /** How much power the core has, 0 (the blackout) to 1. */
  setPower(k: number): void;
  /** Its three consoles, any of which the aft check can be made at. */
  check: AftCheck;
}

export const CORE_KIT_PIECES = ['Prop_Rail_Round_Big', 'Column_Large_Straight', 'Prop_Light_Wide'];

/** The railing's radius: the kit's quarter-round rail. */
const RING = 4;
const COLUMN = 1.05;
const GLOW = 0x8fe0ff;

/** Bands of light on a dark ground, repeating up the column; scrolled, they rise. */
function columnTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const g = canvas.getContext('2d', PAINT_CONTEXT)!;
  g.fillStyle = '#17607f';
  g.fillRect(0, 0, 64, 256);
  for (const [y, h, a] of [[64, 120, 1], [192, 70, 0.6]]) {
    const band = g.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    band.addColorStop(0, 'rgba(150,232,255,0)');
    band.addColorStop(0.5, `rgba(205,246,255,${a})`);
    band.addColorStop(1, 'rgba(150,232,255,0)');
    g.fillStyle = band;
    g.fillRect(0, y - h / 2, 64, h);
  }
  g.fillStyle = 'rgba(215,248,255,0.3)';
  for (const y of [8, 131, 143, 236]) g.fillRect(0, y, 64, 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 3);
  return texture;
}

export async function buildDriveCore(z: ZoneBuild): Promise<DriveCore> {
  const { zone: r, kit, group, colliders } = z;
  const { m, dark } = kit;
  const H = r.height;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  await buildShell(z, { lamps: false });
  const jobs: Promise<unknown>[] = [];
  const lines = wallLines(r);
  const round = (radius: number, h: number, mat: THREE.Material, y: number, sides = 24) => block(group, new THREE.CylinderGeometry(radius, radius, h, sides), mat, cx, y, cz);

  // ---- the core: a plinth, the column of light, containment rings up it, struts outside them,
  // and the plinth again under the ceiling.
  const FOOT = 0.9;
  const HEAD = H - 0.9;
  round(2.7, 0.4, m.recess, 0.2, 32);
  round(2.1, FOOT - 0.4, dark, 0.4 + (FOOT - 0.4) / 2, 32);
  round(2.1, 0.5, dark, HEAD + 0.25, 32);
  round(2.7, 0.4, m.recess, H - 0.2, 32);
  round(RING - 0.1, 0.02, m.recess, 0.01, 40).castShadow = false;

  const texture = columnTexture();
  await z.kit.pause();
  // A screen's feature set (a map that is also its glow), so no program the ship has not compiled.
  const glow = new THREE.MeshStandardMaterial({ color: 0x41606e, map: texture, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.3, roughness: 0.4, metalness: 0 });
  kit.animated.add(glow);
  kit.ownLight.add(glow);
  const column = block(group, new THREE.CylinderGeometry(COLUMN, COLUMN, HEAD - FOOT, 32, 1, true), glow, cx, (FOOT + HEAD) / 2, cz);
  column.castShadow = false;
  kit.noMerge.add(column);
  for (let y = FOOT + 0.75; y < HEAD - 0.3; y += 1.36) {
    round(COLUMN + 0.3, 0.26, m.rail, y);
    round(COLUMN + 0.42, 0.08, dark, y);
  }
  // Four struts, on the diagonals: none stands between a doorway and the column.
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    const strut = block(group, metricBox(0.42, HEAD - FOOT, 0.24, [1, 3]), dark, cx + Math.cos(a) * (COLUMN + 0.52), (FOOT + HEAD) / 2, cz + Math.sin(a) * (COLUMN + 0.52));
    strut.rotation.y = -a;
  }

  await z.kit.pause();
  // ---- the railing, a full ring of the kit's quarter-rounds, and what stops the player at it: a
  // disc of strips, since a collider is a box.
  for (let k = 0; k < 4; k++) jobs.push(place(group, 'Prop_Rail_Round_Big', cx, 0, cz, (k * Math.PI) / 2));
  const OUT = RING + 0.14;
  const STRIP = 0.5;
  for (let a = -OUT; a < OUT - 0.01; a += STRIP) {
    const b = Math.min(OUT, a + STRIP);
    const near = a < 0 && b > 0 ? 0 : Math.min(Math.abs(a), Math.abs(b));
    const half = Math.sqrt(OUT * OUT - near * near);
    colliders.push(box3(cx - half, 0, cz + a, cx + half, 3, cz + b));
  }

  await z.kit.pause();
  // ---- coolant: four mains up beside the column and out to the side walls overhead, then down
  // the walls to the deck.
  const MAIN_Y = 7.4;
  for (const sx of [-1, 1]) {
    const w = sx < 0 ? lines.w : lines.e;
    for (const sz of [-1, 1]) {
      const x = cx + sx * 1.5;
      const zz = cz + sz * 2.6;
      const wall = wallPoint(w, zz, MAIN_Y, 0.24);
      pipe(group, m.rail, new THREE.Vector3(x, 0.4, zz), new THREE.Vector3(x, MAIN_Y, zz), 0.17, 12);
      pipe(group, m.rail, new THREE.Vector3(x, MAIN_Y, zz), wall, 0.17, 12);
      pipe(group, m.rail, wall, new THREE.Vector3(wall.x, 0, zz), 0.17, 12);
      for (const p of [new THREE.Vector3(x, MAIN_Y, zz), wall]) block(group, new THREE.SphereGeometry(0.21, 12, 8), m.rail, p.x, p.y, p.z);
      for (const y of [0.52, 2.6, 5]) block(group, new THREE.CylinderGeometry(0.23, 0.23, 0.12, 12), m.bolt, x, y, zz);
      for (const y of [0.08, 1.5, 3.4]) block(group, new THREE.CylinderGeometry(0.23, 0.23, 0.12, 12), m.bolt, wall.x, y, zz);
      const c0 = wallPoint(w, zz - 0.24, 0, 0);
      const c1 = wallPoint(w, zz + 0.24, 0, 0.46);
      colliders.push(box3(c0.x, 0, c0.z, c1.x, 3.2, c1.z));
    }
  }
  const coolant = wallPoint(lines.w, cz - 3.6, 2.3, 0.012);
  stencil(group, t('sign.core.coolant'), 1.6, coolant.x, coolant.y, coolant.z, wallFacing(lines.w));

  await z.kit.pause();
  // ---- a console inside the railing facing each doorway, the three showing one picture.
  let online = false;
  const readout = screen(z, group, 0.96, 0.42, (g, w, h) => {
    const ink = online ? '#7fdcff' : '#d9a441';
    g.fillStyle = '#06141c';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = ink;
    g.lineWidth = 4;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = ink;
    g.textBaseline = 'middle';
    g.font = '700 40px Rajdhani, sans-serif';
    g.textAlign = 'left';
    g.fillText(t('sign.core.label'), 26, 40);
    g.textAlign = 'right';
    g.fillText(t(online ? 'core.screen.online' : 'core.screen.standby').toUpperCase(), w - 26, 40);
    const rows: [string, number][] = [
      [t('core.screen.containment'), 0.94],
      [t('sign.core.coolant'), online ? 0.81 : 0.66],
      [t('core.screen.output'), online ? 0.72 : 0.05],
    ];
    g.font = '600 26px Rajdhani, sans-serif';
    g.textAlign = 'left';
    for (const [i, [label, level]] of rows.entries()) {
      const y = 92 + i * 44;
      g.globalAlpha = 1;
      g.fillText(label.toUpperCase(), 26, y);
      g.globalAlpha = 0.25;
      g.fillRect(230, y - 11, w - 260, 22);
      g.globalAlpha = 1;
      g.fillRect(230, y - 11, (w - 260) * level, 22);
    }
  });
  const consoles: [number, number, number][] = [[0, -1, Math.PI], [-1, 0, -Math.PI / 2], [1, 0, Math.PI / 2]];
  const check: AftCheck = { targets: [], x: cx, z: cz - (RING - 0.75) };
  for (const [i, [nx, nz, yaw]] of consoles.entries()) {
    check.targets.push(aimTarget(z, `aft-check-driveCore-${i}`, 1.2, 1.5, 1.2, cx + nx * (RING - 0.75), 0.75, cz + nz * (RING - 0.75)));
    const stand = new THREE.Group();
    stand.position.set(cx + nx * (RING - 0.75), 0, cz + nz * (RING - 0.75));
    stand.rotation.y = yaw;
    group.add(stand);
    block(stand, metricBox(0.5, 0.86, 0.3, [1, 1]), dark, 0, 0.43, -0.08);
    const head = block(stand, metricBox(1.1, 0.54, 0.1, [1, 1]), dark, 0, 1.02, 0.04);
    head.rotation.x = -0.75;
    const face = i === 0 ? readout.mesh : new THREE.Mesh(readout.mesh.geometry, readout.material);
    face.position.set(0, 1.02 + Math.sin(0.75) * 0.056, 0.04 + Math.cos(0.75) * 0.056);
    face.rotation.x = -0.75;
    stand.add(face);
  }
  const notice = RING + 0.05;
  block(group, metricBox(1.9, 0.36, 0.03, [1, 1]), dark, cx, 0.56, cz - notice);
  stencil(group, t('sign.core.rail'), 1.8, cx, 0.56, cz - notice - 0.02, Math.PI);

  await z.kit.pause();
  // ---- the kit's tall buttress in each corner, clear of every doorway and of the way round.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx < 0 ? r.x0 + 0.94 : r.x1 - 0.94;
      const zz = sz < 0 ? r.z0 + 0.85 : r.z1 - 0.85;
      jobs.push(place(group, 'Column_Large_Straight', x, 0, zz, (-sx * Math.PI) / 2));
      colliders.push(box3(x - 1.2, 0, zz - 0.8, x + 1.2, 3.2, zz + 0.8));
    }
  }

  // ---- lamps: four on the ceiling outside the railing, and the column's own light to port and
  // starboard of it, two fixtures the light pool treats as lamps and this room swells with the
  // pulse. They reach no further than this room's walls: a light has no shadow, and one that
  // reached the Cargo Hold's ceiling through the wall raked it into a glint over the door.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = cx + sx * 5.6;
      const zz = cz + sz * 3.4;
      jobs.push(place(group, 'Prop_Light_Wide', x + 0.66, H - 0.03, zz, 0));
      kit.fixtures.push({ zone: r.id, x, y: lampLightY(H), z: zz, color: 0xffe2b8, intensity: 1.3, distance: 10 });
    }
  }
  const beams: Fixture[] = [-1, 1].map((s) => ({ zone: r.id, x: cx + s * 2.7, y: 3.4, z: cz, color: GLOW, intensity: 1, distance: 7.5 }));
  kit.fixtures.push(...beams);

  let power = 0;
  let phase = 0;
  const show = () => {
    const swell = 1 + 0.12 * Math.sin(phase);
    glow.emissiveIntensity = (0.3 + 1.3 * power) * swell;
    for (const f of beams) f.intensity = (1.4 + 2.2 * power) * swell;
  };
  z.ticks.push((dt) => {
    phase += dt * Math.PI * 2 * (0.18 + 0.3 * power);
    texture.offset.y -= dt * (0.03 + 0.15 * power);
    show();
  });
  show();

  await Promise.all(jobs);
  return {
    check,
    setPower(k) {
      power = THREE.MathUtils.clamp(k, 0, 1);
      show();
      if (power > 0.5 !== online) {
        online = power > 0.5;
        readout.repaint();
      }
    },
  };
}
