import * as THREE from 'three';
import { RELINK_TERMINAL, ZONES } from '../interior/shipLayout';
import { buildShell } from '../interior/zoneShell';
import { aimTarget, block, box3, metricBox, screen, stencil } from '../interior/zoneKit';
import type { ZoneBuild } from '../interior/zoneKit';
import { lamp } from '../interior/roomKit';
import { t } from '../../content/strings';
import { WAKE } from '../../content/tuning';

/**
 * Electrical (DECISIONS D-50): the ship's breakers, and on its port wall, facing the doorway, the
 * power board that Relink is played on. The board's red fault lamp blinks until the power is
 * routed; it is the one thing in the blacked-out ship that asks to be walked to.
 */
export interface RelinkTerminal {
  /** What the crosshair aims at. */
  target: THREE.Object3D;
  /** Where the objective arrow points. */
  anchor: THREE.Vector3;
  /** The fault lamp and the board's own screen: blinking red until the power is routed. */
  setFault(on: boolean): void;
}

export const ELECTRICAL_KIT_PIECES: string[] = [];

export async function buildElectrical(z: ZoneBuild): Promise<RelinkTerminal> {
  const r = ZONES.electrical;
  const { kit, group, colliders } = z;
  const { m, dark } = kit;
  await buildShell(z);
  return buildTerminal(z, r.x0 + 0.1, m, dark, colliders, group);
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
  stencil(group, t('sign.elec.bus'), 1.8, face + 0.012, 3.3, T.z, Math.PI / 2);
  colliders.push(box3(face - 0.1, 0, T.z - 1.6, face + 0.62, 2.8, T.z + 1.6));
  z.ticks.push(() => {
    if (fault) light.set((performance.now() / 1000) * WAKE.LAMP_HZ % 1 < 0.5 ? 0xff3b30 : null, 3);
  });
  return {
    target: aimTarget(z, 'relink-terminal-target', 0.8, 2.2, 2.8, face + 0.3, 1.5, T.z),
    anchor: new THREE.Vector3(face + 0.7, 3.05, T.z),
    setFault(on) {
      fault = on;
      light.set(on ? 0xff3b30 : 0x46c27a, on ? 3 : 1.6);
      board.material.emissiveIntensity = on ? 1 : 0.8;
      board.repaint();
    },
  };
}
