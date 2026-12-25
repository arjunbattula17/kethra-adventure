import * as THREE from 'three';
import { RELINK_TERMINAL, ZONES } from '../interior/shipLayout';
import { SKIN, buildShell, wallFacing, wallLines, wallPoint } from '../interior/zoneShell';
import type { WallLine } from '../interior/zoneShell';
import { aimTarget, block, box3, deckStripe, extinguisher, metricBox, nameplate, pipe, place, screen, stencil } from '../interior/zoneKit';
import type { Fixture, ZoneBuild } from '../interior/zoneKit';
import { lamp } from '../interior/roomKit';
import { buildBreakerPanelTexture } from '../interior/starfieldWindowTextures';
import { buildFloorStainTexture } from '../ShipTextures';
import { cableTray, wallVent } from './halls';
import { t } from '../../content/strings';
import { WAKE } from '../../content/tuning';
import { dressElectrical } from './dressing';

/**
 * Electrical (DECISIONS D-50): the ship's breakers, and on its port wall, facing the doorway, the
 * power board that Relink is played on. The board's red fault lamp blinks until the power is
 * routed; it is the one thing in the blacked-out ship that asks to be walked to.
 *
 * Twelve breaker cabinets stand along the fore and aft walls, six a side, with the way from the
 * doorway to the board clear between them. Their cables go up into trays that run round to the
 * board, and under tread covers across the deck. One cabinet, by the board, has burnt out.
 */
export interface RelinkTerminal {
  /** What the crosshair aims at. */
  target: THREE.Object3D;
  /** Where the objective arrow points. */
  anchor: THREE.Vector3;
  /** The fault lamp and the board's own screen: blinking red until the power is routed. */
  setFault(on: boolean): void;
}

export const ELECTRICAL_KIT_PIECES = ['Prop_Chest', 'Prop_Vent_Big'];

/** A row of cabinets: how many, how long, how deep and how tall. */
const ROW = { count: 6, length: 6, depth: 0.5, top: 2.25 } as const;
/** Where the trays run: their height, and how far off the wall. */
const TRAY = { y: 3.0, off: 0.3 } as const;
/** The burnt cabinet: second from the board in the fore row. */
const BURNT = 1;

export async function buildElectrical(z: ZoneBuild): Promise<RelinkTerminal> {
  const r = ZONES.electrical;
  const { kit, group, colliders } = z;
  const { m, dark } = kit;
  const H = r.height;
  await buildShell(z);
  const L = wallLines(r);
  const west = r.x0 + SKIN;
  const east = r.x1 - SKIN;
  const rowMid = west + ROW.length / 2;
  const rowEnd = west + ROW.length;

  const faces = [0, 1, 2, 3].map((seed) => new THREE.MeshStandardMaterial({ map: buildBreakerPanelTexture(seed + 2), roughness: 0.6, metalness: 0.3 }));
  const soot = new THREE.MeshBasicMaterial({ map: buildFloorStainTexture('scorch'), transparent: true, opacity: 0.9, depthWrite: false });
  breakerRow(z, L.n, rowMid, 1, faces, soot, BURNT);
  breakerRow(z, L.s, rowMid, 7, faces, soot, null);
  const frontN = r.z0 + SKIN + ROW.depth;
  const frontS = r.z1 - SKIN - ROW.depth;
  colliders.push(box3(west, 0, r.z0, rowEnd, ROW.top + 0.05, frontN + 0.05), box3(west, 0, frontS - 0.05, rowEnd, ROW.top + 0.05, r.z1));
  await z.kit.pause();
  // The burnt cabinet's door stands open into the room.
  const burntX = rowMid - ROW.length / 2 + BURNT + 0.5;
  colliders.push(box3(burntX - 0.48, 0, frontN, burntX + 0.12, ROW.top, frontN + 0.78));

  // The bus transformer fills the corner between the fore row and the doorway wall.
  const tx = (rowEnd + east) / 2;
  const tw = east - rowEnd;
  const tz = r.z0 + SKIN;
  block(group, metricBox(tw - 0.04, 0.1, 0.72, [1, 1]), dark, tx, 0.05, tz + 0.4);
  block(group, metricBox(tw - 0.04, 1.55, 0.8, [2, 2]), m.recess, tx, 0.875, tz + 0.4);
  block(group, metricBox(tw, 0.06, 0.86, [1, 1]), m.rail, tx, 1.68, tz + 0.42);
  for (let i = 0; i < 9; i++) block(group, metricBox(0.03, 0.85, 0.07, [1, 1]), m.rail, tx - 0.6 + i * 0.15, 0.62, tz + 0.83);
  for (const side of [-1, 1]) {
    block(group, new THREE.CylinderGeometry(0.07, 0.1, 0.34, 10), dark, tx + side * 0.4, 1.88, tz + 0.4);
    block(group, new THREE.CylinderGeometry(0.035, 0.035, 0.1, 8), m.rail, tx + side * 0.4, 2.1, tz + 0.4);
    pipe(group, dark, new THREE.Vector3(tx + side * 0.4, 2.1, tz + 0.4), new THREE.Vector3(tx + side * 0.4, TRAY.y, tz + TRAY.off), 0.03);
  }
  const band = new THREE.Mesh(new THREE.PlaneGeometry(tw - 0.2, 0.16), kit.hazard);
  band.position.set(tx, 1.5, tz + 0.806);
  band.renderOrder = 1;
  group.add(band);
  stencil(group, t('sign.elec.hazard'), 1.5, tx, 1.25, tz + 0.812, 0);
  colliders.push(box3(rowEnd, 0, r.z0, r.x1, 1.9, tz + 0.9));

  await z.kit.pause();
  // Spares, in the other corner, and the fire point by the doorway.
  await place(group, 'Prop_Chest', tx, 0, r.z1 - SKIN - 0.4, Math.PI);
  colliders.push(box3(rowEnd, 0, r.z1 - SKIN - 0.8, r.x1, 0.75, r.z1));
  extinguisher(z, east, 24.5, -1, 0);
  await wallVent(z, L.e, 25.8, 2.3);

  // Trays: one over each row, and from each along the port wall to the board, where the cables drop into it.
  const T = RELINK_TERMINAL;
  const trayN = r.z0 + SKIN + TRAY.off;
  const trayS = r.z1 - SKIN - TRAY.off;
  const trayW = west + TRAY.off;
  cableTray(z, west, trayN, east, trayN, TRAY.y, H);
  cableTray(z, west, trayS, east, trayS, TRAY.y, H);
  cableTray(z, trayW, trayN, trayW, T.z - 1.55, TRAY.y, H);
  cableTray(z, trayW, T.z + 1.55, trayW, trayS, TRAY.y, H);
  for (const side of [-1, 1]) {
    for (const [across, radius] of [[-0.1, 0.035], [0, 0.026], [0.09, 0.04]] as const) {
      pipe(group, dark, new THREE.Vector3(trayW + across, TRAY.y + 0.04, T.z + side * 1.57), new THREE.Vector3(trayW + across - 0.05, 2.76, T.z + side * 1.36), radius, 6);
    }
  }
  for (let i = 0; i < ROW.count; i++) {
    const x = rowMid - ROW.length / 2 + i + 0.5;
    for (const zz of [trayN, trayS]) pipe(group, dark, new THREE.Vector3(x, ROW.top, zz), new THREE.Vector3(x, TRAY.y, zz), 0.03);
  }

  await z.kit.pause();
  // Under the deck the same runs lie in channels with tread covers: one before each row, one along the board.
  const chanN = frontN + 0.55;
  const chanS = frontS - 0.55;
  const chanW = west + 0.85;
  for (const zz of [chanN, chanS]) block(group, metricBox(east - 0.4 - west - 0.2, 0.012, 0.5, [4, 4]), kit.tread, (west + 0.2 + east - 0.4) / 2, 0.006, zz).castShadow = false;
  block(group, metricBox(0.5, 0.012, chanS - chanN - 0.5, [4, 4]), kit.tread, chanW, 0.006, (chanN + chanS) / 2).castShadow = false;
  deckStripe(z, rowMid, chanN + 0.36, ROW.length, 0.14);
  deckStripe(z, rowMid, chanS - 0.36, ROW.length, 0.14);

  const high = (w: WallLine, key: 'sign.elec.breakers' | 'sign.elec.hazard') => {
    const p = wallPoint(w, rowMid, 3.75, 0.014);
    stencil(group, t(key), 2.6, p.x, p.y, p.z, wallFacing(w));
  };
  high(L.n, 'sign.elec.breakers');
  high(L.s, 'sign.elec.hazard');

  dressElectrical(z);
  return buildTerminal(z, west, m, dark, colliders, group);
}

/**
 * Six cabinets against a wall, numbered from `first`: each a body, a door with its breaker panel
 * and a louvre under it. `burnt` is the one whose door hangs open on a gutted, sooted inside.
 */
function breakerRow(z: ZoneBuild, w: WallLine, mid: number, first: number, faces: THREE.MeshStandardMaterial[], soot: THREE.Material, burnt: number | null): void {
  const { m, dark } = z.kit;
  const g = new THREE.Group();
  g.position.copy(wallPoint(w, mid, 0, 0));
  // Its own +Z is out of the wall; on the aft wall that turns its +X to port.
  g.rotation.y = wallFacing(w);
  z.group.add(g);
  const D = ROW.depth;
  block(g, metricBox(ROW.length, 0.1, D - 0.06, [1, 1]), m.recess, 0, 0.05, D / 2 - 0.03);
  block(g, metricBox(ROW.length + 0.04, 0.05, D + 0.04, [1, 1]), m.rail, 0, ROW.top - 0.025, D / 2 + 0.02);
  const decal = (parent: THREE.Object3D, wide: number, tall: number, x: number, y: number, zz: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, tall), soot);
    mesh.position.set(x, y, zz);
    mesh.renderOrder = 1;
    parent.add(mesh);
    return mesh;
  };
  const door = (parent: THREE.Object3D, x: number, zz: number, face: THREE.Material) => {
    block(parent, metricBox(0.86, 1.9, 0.02, [1, 1]), dark, x, 1.2, zz + 0.01);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.99), face);
    panel.position.set(x, 1.45, zz + 0.022);
    parent.add(panel);
    for (let k = 0; k < 4; k++) block(parent, metricBox(0.56, 0.025, 0.012, [1, 1]), m.rail, x, 0.42 + k * 0.07, zz + 0.024);
    block(parent, metricBox(0.03, 0.22, 0.04, [1, 1]), m.rail, x + 0.37, 0.8, zz + 0.036);
  };
  for (let i = 0; i < ROW.count; i++) {
    const x = -ROW.length / 2 + i + 0.5;
    const number = String(first + i).padStart(2, '0');
    if (i !== burnt) {
      block(g, metricBox(0.98, 2.1, D, [2, 2]), m.panel, x, 1.15, D / 2);
      door(g, x, D, faces[(first + i) % faces.length]);
      stencil(g, number, 1.2, x, 2.06, D + 0.024, 0, 0.7);
      continue;
    }
    // Gutted: a back, a head and a foot, with what is left of the bars and breakers inside.
    block(g, metricBox(0.98, 2.1, 0.04, [1, 1]), dark, x, 1.15, 0.02);
    block(g, metricBox(0.98, 0.2, D, [1, 1]), dark, x, 2.1, D / 2);
    block(g, metricBox(0.98, 0.3, D, [1, 1]), dark, x, 0.25, D / 2);
    for (const off of [-0.22, 0, 0.22]) block(g, metricBox(0.05, 1.5, 0.03, [1, 1]), dark, x + off, 1.2, 0.07);
    block(g, metricBox(0.62, 0.24, 0.2, [1, 1]), dark, x + 0.04, 1.55, 0.18).rotation.z = 0.16;
    block(g, metricBox(0.5, 0.2, 0.18, [1, 1]), dark, x - 0.08, 0.95, 0.16).rotation.z = -0.1;
    const swing = new THREE.Group();
    swing.position.set(x - 0.43, 0, D);
    swing.rotation.y = -0.95;
    g.add(swing);
    door(swing, 0.43, 0, faces[(first + i) % faces.length]);
    decal(swing, 0.86, 1.9, 0.43, 1.2, 0.045);
    decal(swing, 0.86, 1.9, 0.43, 1.2, -0.004).rotation.y = Math.PI;
    // Soot up the wall over it, across its neighbours and on the deck in front.
    for (const [wide, tall, y] of [[2.6, 3.2, 3.5], [1.5, 2.2, 3.1], [1.1, 1.4, 2.8]] as const) decal(g, wide, tall, x, y, 0.012);
    decal(g, 1.4, 0.24, x, ROW.top + 0.01, D / 2 + 0.02).rotation.x = -Math.PI / 2;
    for (const side of [-1, 1]) for (const tall of [2.0, 1.3]) decal(g, 1.0, tall, x + side * 0.92, 1.5, D + 0.046);
    for (const wide of [2.2, 1.3]) decal(g, wide, wide, x + 0.15, 0.018, D + 0.75).rotation.x = -Math.PI / 2;
  }
}

function buildTerminal(z: ZoneBuild, face: number, m: ZoneBuild['kit']['m'], dark: THREE.Material, colliders: THREE.Box3[], group: THREE.Group): RelinkTerminal {
  const T = RELINK_TERMINAL;
  const { kit } = z;
  // A slab of a panel standing off the wall: a surround, the board's screen, and a shelf of keys.
  const g = new THREE.Group();
  g.name = 'relink-terminal';
  g.position.set(face, 0, T.z);
  // Its own +Z is out of the wall, into the room (+X).
  g.rotation.y = Math.PI / 2;
  group.add(g);
  block(g, metricBox(3.0, 2.5, 0.22, [2, 2]), m.panel, 0, 1.45, 0.11);
  block(g, metricBox(3.14, 0.08, 0.3, [1, 1]), m.rail, 0, 2.74, 0.15);
  block(g, metricBox(3.14, 0.08, 0.3, [1, 1]), m.rail, 0, 0.2, 0.15);
  for (const side of [-1, 1]) block(g, metricBox(0.08, 2.5, 0.3, [1, 1]), m.rail, side * 1.53, 1.45, 0.15);
  block(g, metricBox(2.5, 1.5, 0.05, [1, 1]), dark, 0, 1.78, 0.235);
  block(g, metricBox(2.4, 0.07, 0.42, [1, 1]), m.rail, 0, 0.95, 0.4).rotation.x = 0.22;
  block(g, metricBox(2.3, 0.05, 0.34, [1, 1]), dark, 0, 0.99, 0.4).rotation.x = 0.22;
  let fault = true;
  // The board's red falls on the deck and the wall round it while the fault stands, so that it is found from
  // across the Commons. A fixture for the light pool like any other (never a light of its own), and
  // gone from the list with the fault: the lit room's lights are shared out as they always were.
  const glow: Fixture = { zone: 'electrical', x: face + 1.1, y: 2.95, z: T.z, color: 0xff3b30, intensity: 3, distance: 7, keep: 8, own: true };
  kit.fixtures.push(glow);
  // It goes down as the ship's lamps come up, so no red is left on the wall once the board is green.
  const strength = glow.intensity;
  kit.withLamps.push((level) => (glow.intensity = strength * THREE.MathUtils.clamp((1 - level) / 0.85, 0, 1)));
  const board = screen(
    z,
    g,
    2.36,
    1.36,
    (c, w, h) => {
      c.fillStyle = fault ? '#1a0406' : '#04141a';
      c.fillRect(0, 0, w, h);
      const ink = fault ? '#ff3b30' : '#5cd1b0';
      c.strokeStyle = ink;
      c.fillStyle = ink;
      c.lineWidth = 6;
      c.strokeRect(14, 14, w - 28, h - 28);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '700 64px Rajdhani, sans-serif';
      c.fillText(t(fault ? 'relink.fault' : 'relink.solved').toUpperCase(), w / 2, h * 0.3);
      // The bus: five feeders off one bar, broken while the fault stands.
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(60, h * 0.56);
      c.lineTo(w - 60, h * 0.56);
      for (let i = 0; i < 5; i++) {
        const x = 90 + (i * (w - 180)) / 4;
        c.moveTo(x, h * 0.56);
        c.lineTo(x, fault && i % 2 === 0 ? h * 0.66 : h * 0.84);
      }
      c.stroke();
      c.font = '700 28px Rajdhani, sans-serif';
      c.fillText(t('sign.elec.bus'), w / 2, h * 0.92);
    },
    { live: true, px: 1024 },
  );
  board.mesh.position.set(0, 1.78, 0.262);
  const light = lamp(g, new THREE.SphereGeometry(0.06, 14, 10), 0, 2.92, 0.2);
  light.mesh.name = 'relink-fault-lamp';
  kit.noMerge.add(light.mesh);
  kit.ownLight.add(light.material);
  kit.animated.add(light.material);
  block(g, metricBox(0.3, 0.16, 0.16, [1, 1]), dark, 0, 2.84, 0.12);
  nameplate(group, kit, t('sign.elec.bus'), 1.8, face + 0.012, 3.3, T.z, Math.PI / 2);
  colliders.push(box3(face - 0.1, 0, T.z - 1.6, face + 0.62, 2.8, T.z + 1.6));
  z.ticks.push(() => {
    if (fault) light.set((performance.now() / 1000) * WAKE.LAMP_HZ % 1 < 0.5 ? 0xff3b30 : null, 3);
  });
  return {
    target: aimTarget(z, 'relink-terminal-target', 0.8, 2.2, 2.8, face + 0.3, 1.5, T.z),
    anchor: new THREE.Vector3(face + 0.7, 3.05, T.z),
    setFault(on) {
      fault = on;
      const at = kit.fixtures.indexOf(glow);
      if (on && at < 0) kit.fixtures.push(glow);
      else if (!on && at >= 0) kit.fixtures.splice(at, 1);
      light.set(on ? 0xff3b30 : 0x46c27a, on ? 3 : 1.6);
      board.material.emissiveIntensity = on ? 1 : 0.8;
      board.repaint();
    },
  };
}
