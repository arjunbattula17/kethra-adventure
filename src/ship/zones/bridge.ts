import * as THREE from 'three';
import { BOW, DRIVE_LEVER, SEATS, ZONES } from '../interior/shipLayout';
import { buildShell, lampLightY } from '../interior/zoneShell';
import { aimTarget, block, box3, chair, extinguisher, glazed, metricBox, place, screen, stencil } from '../interior/zoneKit';
import type { Screen, ZoneBuild } from '../interior/zoneKit';
import { lamp } from '../interior/roomKit';
import type { Lamp } from '../interior/roomKit';
import { Fused, bar, chamferBox, fusedMaterial, lettering } from '../interior/fittings';
import { t } from '../../content/strings';
import { dressBridge } from './dressing';

/** How one of the crew is, on the helm's list of them. */
export type CrewState = 'sleep' | 'critical' | 'awake';
export type CrewStates = Record<'quill' | 'carrow' | 'mbeki', CrewState>;

/**
 * The Bridge (DECISIONS D-50): the old pilot room's helm, chair and canopy at the ship's bow, in a
 * room cut to a wedge, with a navigation and a sensors station either side. The 02:14 log is on its desk,
 * and the drive's lever stands beside it. Every size comes from shipLayout.ts.
 */
export interface Bridge {
  seat: { target: THREE.Object3D; anchor: THREE.Vector3 };
  /** The helm's screens: 0 reads HELM LOCKED, and they come alive one by one as k goes to 1. `mode` is what they say then. */
  setHelm(k: number, mode?: 'live' | 'cold' | 'jump'): void;
  /** The crew status on the desk's starboard wing: how each of the three is shown to be. */
  setCrew(states: CrewStates): void;
  /** The recorder on the desk's port wing, with the 02:14 log on it: what the crosshair finds, and where it is. */
  recorder: { target: THREE.Object3D; anchor: THREE.Vector3 };
  /** The drive's lever: what the crosshair finds, where it is, and how far it is thrown, 0 to 1. */
  lever: { target: THREE.Object3D; anchor: THREE.Vector3; set(k: number, armed: boolean): void };
  /** The middle of the canopy glass. */
  canopy: THREE.Vector3;
}

export const BRIDGE_KIT_PIECES = ['Prop_Computer', 'Prop_Chest', 'Prop_Cable_1', 'Prop_Light_Wide'];

export async function buildBridge(z: ZoneBuild): Promise<Bridge> {
  const r = ZONES.bridge;
  const seat = SEATS.helm;
  const { kit, group, colliders } = z;
  const { m, dark } = kit;
  const H = r.height;
  const cx = (r.x0 + r.x1) / 2;
  const cut = BOW.cut;
  // The wedge: both forward corners cut back, and glass from one cut to the other.
  const plan: [number, number][] = [
    [r.x0, r.z1],
    [r.x0, r.z0 + cut],
    [r.x0 + cut, r.z0],
    [r.x1 - cut, r.z0],
    [r.x1, r.z0 + cut],
    [r.x1, r.z1],
  ];
  await buildShell(z, {
    plan,
    lamps: false,
    seams: false,
    cuts: [
      { side: 'n', lo: r.x0, hi: r.x1 },
      { side: 'w', lo: r.z0, hi: r.z0 + cut },
      { side: 'e', lo: r.z0, hi: r.z0 + cut },
    ],
  });

  await z.kit.pause();
  // The canopy: a pane across the bow and one down each cut, over a waist-high sill, leaning out.
  glazed(z, r.x0, r.z0 + cut, r.x0 + cut, r.z0, BOW.sill, BOW.top, H, -0.08);
  glazed(z, r.x0 + cut, r.z0, r.x1 - cut, r.z0, BOW.sill, BOW.top, H, -0.08);
  glazed(z, r.x1 - cut, r.z0, r.x1, r.z0 + cut, BOW.sill, BOW.top, H, -0.08);
  colliders.push(box3(r.x0, 0, r.z0 - 0.4, r.x1, H, r.z0 + 0.12));
  // The cuts, as steps half a metre deep.
  const step = 0.5;
  for (let zz = r.z0; zz < r.z0 + cut - 0.01; zz += step) {
    const reach = cut - (zz + step / 2 - r.z0) + 0.1;
    colliders.push(box3(r.x0 - 0.4, 0, zz, r.x0 + reach, H, zz + step), box3(r.x1 - reach, 0, zz, r.x1 + 0.4, H, zz + step));
  }
  // Ceiling lamps, clear of the cuts.
  const lamps: [number, number][] = [[cx - 4, r.z1 - 2], [cx + 4, r.z1 - 2], [cx, r.z1 - 2], [cx - 4, r.z1 - 6], [cx + 4, r.z1 - 6], [cx, r.z1 - 7]];
  const jobs: Promise<unknown>[] = lamps.map(([x, zz]) => place(group, 'Prop_Light_Wide', x + 0.66, H - 0.03, zz, 0));
  for (const [x, zz] of lamps) kit.fixtures.push({ zone: r.id, x, y: lampLightY(H), z: zz, color: 0xffe2b8, intensity: 1.5, distance: 9 });

  await z.kit.pause();
  // The helm: a wide low desk under the glass, a raised bank of three screens along its back, and
  // key banks on its sloped top. Built facing +Z as it always was, and turned to face the bow.
  const desk = new THREE.Group();
  desk.position.set(cx, 0, r.z0 + 0.72);
  desk.rotation.y = Math.PI;
  group.add(desk);
  block(desk, metricBox(4.6, 0.78, 0.9, [2, 2]), m.panel, 0, 0.39, 0);
  block(desk, metricBox(4.7, 0.05, 1.0, [1, 1]), m.rail, 0, 0.8, 0);
  const top = new THREE.Group();
  top.position.set(0, 0.86, -0.12);
  top.rotation.x = -0.32;
  desk.add(top);
  block(top, metricBox(4.5, 0.06, 0.62, [1, 1]), dark, 0, 0, 0);
  const keys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.018, 0.05), m.rail, 3 * 4 * 12);
  const at = new THREE.Matrix4();
  let n = 0;
  for (const bank of [-1.15, 0, 1.15]) for (let row = 0; row < 4; row++) for (let col = 0; col < 12; col++) keys.setMatrixAt(n++, at.makeTranslation(bank - 0.36 + col * 0.066, 0.04, -0.2 + row * 0.07));
  top.add(keys);
  kit.noMerge.add(keys);
  for (const side of [-1, 1]) {
    block(desk, metricBox(0.5, 1.05, 0.9, [2, 2]), m.recess, side * 2.6, 0.525, 0);
    block(desk, new THREE.CylinderGeometry(0.03, 0.03, 0.26, 10), m.bolt, side * 0.5, 0.98, -0.3).rotation.x = -0.4;
  }
  colliders.push(box3(cx - 2.9, 0, r.z0, cx + 2.9, 1.3, r.z0 + 1.25));

  await z.kit.pause();
  // The three screens. Locked, they read HELM LOCKED in amber; live, each draws its own readout.
  const live = [false, false, false];
  let helmMode: 'live' | 'cold' | 'jump' = 'live';
  const screens: Screen[] = [-1.15, 0, 1.15].map((x, i) => {
    const back = block(desk, metricBox(1.0, 0.6, 0.07, [1, 1]), dark, x, 1.34, 0.32);
    back.rotation.x = -0.16;
    const sc = screen(
      z,
      desk,
      0.9,
      0.5,
      (g, w, h) => {
        const on = live[i];
        g.fillStyle = on ? '#04141a' : '#1a1206';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = on ? '#5cd1b0' : '#d9a441';
        g.lineWidth = 4;
        g.strokeRect(8, 8, w - 16, h - 16);
        g.fillStyle = on ? '#5cd1b0' : '#d9a441';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '700 50px Rajdhani, sans-serif';
        g.font = `700 ${on && helmMode === 'cold' ? 38 : 50}px Rajdhani, sans-serif`;
        g.fillText(t(on ? `helm.${helmMode}` : 'helm.locked').toUpperCase(), w / 2, h * 0.3);
        if (!on) {
          g.strokeRect(w / 2 - 34, h * 0.56, 68, 52);
          g.beginPath();
          g.arc(w / 2, h * 0.56, 22, Math.PI, 0);
          g.stroke();
          return;
        }
        g.lineWidth = 3;
        if (i === 0) {
          g.beginPath();
          g.arc(w / 2, h * 0.66, 60, 0, Math.PI * 2);
          g.moveTo(w / 2 - 90, h * 0.66);
          g.lineTo(w / 2 + 90, h * 0.66);
          g.stroke();
        } else if (i === 1) {
          for (let b = 0; b < 9; b++) g.fillRect(70 + b * 44, h * 0.9 - (30 + ((b * 37) % 70)), 26, 30 + ((b * 37) % 70));
        } else {
          g.beginPath();
          g.moveTo(60, h * 0.86);
          g.bezierCurveTo(w * 0.35, h * 0.4, w * 0.6, h * 0.9, w - 60, h * 0.52);
          g.stroke();
          g.fillRect(w - 68, h * 0.52 - 8, 16, 16);
        }
      },
      { live: true },
    );
    sc.mesh.position.set(x, 1.34, 0.28);
    sc.mesh.rotation.set(-0.16, Math.PI, 0);
    sc.material.emissiveIntensity = 0.7;
    return sc;
  });
  await z.kit.pause();
  // The recorder, on the desk's port wing: one log, and the time it was made.
  const recorder = screen(
    z,
    desk,
    0.62,
    0.26,
    (g, w, h) => {
      g.fillStyle = '#140d04';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#d9a441';
      g.lineWidth = 4;
      g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#d9a441';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 44px Rajdhani, sans-serif';
      g.fillText(t('bridge.log'), w / 2, h / 2);
    },
    { live: true },
  );
  block(desk, metricBox(0.7, 0.34, 0.06, [1, 1]), dark, 1.95, 1.2, 0.3).rotation.x = -0.16;
  recorder.mesh.position.set(1.95, 1.2, 0.262);
  recorder.mesh.rotation.set(-0.16, Math.PI, 0);
  recorder.material.emissiveIntensity = 0.9;

  await z.kit.pause();
  // The crew's status, on its starboard wing: four names, and how each of them is.
  let states: CrewStates = { quill: 'sleep', carrow: 'sleep', mbeki: 'sleep' };
  const crew = screen(
    z,
    desk,
    0.72,
    0.4,
    (g, w, h) => {
      const ink = '#5cd1b0';
      g.fillStyle = '#04141a';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = ink;
      g.lineWidth = 4;
      g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = ink;
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.font = '700 34px Rajdhani, sans-serif';
      g.fillText(t('bridge.crew.title'), 26, 38);
      g.fillRect(26, 62, w - 52, 3);
      const tint = { sleep: '#7fb8ff', critical: '#ff6a5a', awake: ink } as const;
      const rows: [string, string, string][] = (['mbeki', 'quill', 'carrow'] as const).map((who) => [t(`bridge.crew.${who}`), t(`bridge.crew.${states[who]}`), tint[states[who]]]);
      rows.push([t('bridge.crew.lead'), t('bridge.crew.watch'), ink]);
      rows.forEach(([name, state, colour], i) => {
        const y = 94 + i * 52;
        g.fillStyle = '#cfe9e2';
        g.textAlign = 'left';
        g.font = '700 28px Rajdhani, sans-serif';
        g.fillText(name, 26, y);
        g.fillStyle = colour;
        g.textAlign = 'right';
        g.font = '700 25px Rajdhani, sans-serif';
        g.fillText(state, w - 26, y);
      });
    },
    { live: true },
  );
  block(desk, metricBox(0.8, 0.48, 0.06, [1, 1]), dark, -1.95, 1.24, 0.3).rotation.x = -0.16;
  crew.mesh.position.set(-1.95, 1.24, 0.262);
  crew.mesh.rotation.set(-0.16, Math.PI, 0);
  crew.material.emissiveIntensity = 0.9;

  await z.kit.pause();
  // The pilot's chair, facing the bow, with Mbeki's jacket over its back.
  const seatGroup = chair(kit);
  seatGroup.position.set(seat.x, 0, seat.z + 0.1);
  seatGroup.rotation.y = Math.PI;
  group.add(seatGroup);
  const cloth = new THREE.MeshStandardMaterial({ color: 0x1a2733, roughness: 0.95, metalness: 0 });
  block(seatGroup, metricBox(0.6, 0.5, 0.14, [1, 1]), cloth, 0, 1.12, -0.29).rotation.x = -0.12;
  block(seatGroup, metricBox(0.62, 0.07, 0.22, [1, 1]), cloth, 0, 1.36, -0.3);
  for (const side of [-1, 1]) block(seatGroup, metricBox(0.12, 0.34, 0.1, [1, 1]), cloth, side * 0.24, 1.02, -0.37).rotation.z = side * 0.06;
  block(group, new THREE.CylinderGeometry(0.42, 0.46, 0.06, 24), dark, seat.x, 0.03, seat.z + 0.1).castShadow = false;
  colliders.push(box3(seat.x - 0.42, 0, seat.z - 0.32, seat.x + 0.42, 1.5, seat.z + 0.55));

  await z.kit.pause();
  // A station against each side wall, aft of the cuts: navigation to port, sensors to starboard.
  for (const side of [-1, 1] as const) {
    const wallX = side < 0 ? r.x0 : r.x1;
    const zc = r.z0 + cut + 2.2;
    const st = new THREE.Group();
    st.position.set(wallX - side * 0.6, 0, zc);
    // Its own +Z is into the room.
    st.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(st);
    block(st, metricBox(2.4, 0.78, 0.8, [2, 2]), m.panel, 0, 0.39, 0);
    block(st, metricBox(2.5, 0.05, 0.9, [1, 1]), m.rail, 0, 0.8, 0);
    block(st, metricBox(2.3, 0.9, 0.08, [1, 1]), dark, 0, 1.5, -0.36);
    const sc = screen(z, st, 2.1, 0.72, (g, w, h) => {
      g.fillStyle = '#04121a';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#3aa0c8';
      g.fillStyle = '#3aa0c8';
      g.lineWidth = 3;
      g.strokeRect(6, 6, w - 12, h - 12);
      g.font = '700 30px Rajdhani, sans-serif';
      g.textBaseline = 'top';
      g.fillText(t(side < 0 ? 'sign.bridge.nav' : 'sign.bridge.sensors'), 18, 14);
      if (side < 0) {
        // A course plot: a grid, a curve, and the ship on it.
        g.globalAlpha = 0.35;
        for (let x = 40; x < w; x += 46) g.fillRect(x, 52, 1, h - 64);
        for (let y = 60; y < h; y += 30) g.fillRect(16, y, w - 32, 1);
        g.globalAlpha = 1;
        g.beginPath();
        g.moveTo(30, h - 24);
        g.bezierCurveTo(w * 0.3, h * 0.2, w * 0.62, h * 0.95, w - 40, h * 0.4);
        g.stroke();
        g.fillRect(w * 0.47 - 6, h * 0.56 - 6, 12, 12);
      } else {
        // A sweep, with returns.
        g.beginPath();
        for (const rad of [30, 60, 90]) {
          g.moveTo(w / 2 + rad, h - 16);
          g.arc(w / 2, h - 16, rad, 0, Math.PI, true);
        }
        g.stroke();
        for (const [a, d] of [[0.3, 70], [0.55, 44], [0.72, 82], [0.85, 58]]) g.fillRect(w / 2 + Math.cos(Math.PI * a) * d - 4, h - 16 - Math.sin(Math.PI * a) * d - 4, 8, 8);
      }
    });
    sc.mesh.position.set(0, 1.5, -0.315);
    const stool = chair(kit);
    stool.position.set(0, 0, 0.95);
    stool.rotation.y = Math.PI;
    st.add(stool);
    colliders.push(box3(wallX - side * 1.05, 0, zc - 1.25, wallX, 1.95, zc + 1.25), box3(wallX - side * 1.9, 0, zc - 0.35, wallX - side * 1.2, 1.4, zc + 0.35));
    stencil(group, t(side < 0 ? 'sign.bridge.nav' : 'sign.bridge.sensors'), 1.5, wallX - side * 0.112, 2.55, zc, side < 0 ? Math.PI / 2 : -Math.PI / 2);
  }

  await z.kit.pause();
  // Dressing: a wall computer and a chest by the door, cables, signs.
  jobs.push(
    place(group, 'Prop_Computer', r.x1 - 0.52, 0, r.z1 - 1.6, -Math.PI / 2),
    place(group, 'Prop_Chest', r.x0 + 1.1, 0, r.z1 - 0.6, Math.PI),
    place(group, 'Prop_Cable_1', cx + 1.9, 0.004, seat.z + 2.2, -0.5, 0.8),
  );
  colliders.push(box3(r.x1 - 0.9, 0, r.z1 - 2.0, r.x1, 1.6, r.z1 - 1.2), box3(r.x0 + 0.3, 0, r.z1 - 1.05, r.x0 + 1.9, 0.8, r.z1));
  extinguisher(z, r.x0 + 0.1, r.z1 - 2.4, 1, 0);
  stencil(group, t('sign.pilot.helm'), 2.0, cx, BOW.top + 0.75, r.z0 + 0.13, 0);
  stencil(group, t('sign.pilot.attitude'), 0.9, r.x1 - 0.112, 2.1, r.z1 - 3.2, -Math.PI / 2);
  await Promise.all(jobs);
  await dressBridge(z);

  await z.kit.pause();
  // The helm's own lamp, on the canopy's header under its name: amber while locked, sea-green once live.
  const helmLamp: Lamp = lamp(group, new THREE.BoxGeometry(0.4, 0.06, 0.03), cx, BOW.top + 0.42, r.z0 + 0.13);
  kit.noMerge.add(helmLamp.mesh);
  kit.ownLight.add(helmLamp.material);
  kit.animated.add(helmLamp.material);

  await z.kit.pause();
  // The drive's lever, on a pedestal within reach of the chair: a yellow bar as long as a forearm, in a gate.
  const { f, s } = kit;
  const D = DRIVE_LEVER;
  const stand = new THREE.Group();
  stand.position.set(D.x, 0, D.z);
  group.add(stand);
  block(stand, chamferBox(0.42, 0.72, 0.46, 0.04), f.greyDark, 0, 0.38, 0);
  block(stand, chamferBox(0.48, 0.06, 0.52, 0.014), f.steelDark, 0, 0.03, 0);
  block(stand, chamferBox(0.44, 0.09, 0.5, 0.02), f.black, 0, 0.78, 0);
  for (const side of [-1, 1]) block(stand, chamferBox(0.03, 0.1, 0.44, 0.008), f.amber, side * 0.12, 0.86, 0);
  const label = lettering(s, t('sign.core.label'), 0.045, { opacity: 0.95, plain: true });
  label.position.set(0, 0.6, 0.2325);
  stand.add(label);
  const throwBar = new Fused()
    .add(bar(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.44, 0), 0.022, 10), f.bright)
    .add(new THREE.CylinderGeometry(0.036, 0.036, 0.24, 16), f.amber, 0, 0.45, 0, 0, 0, Math.PI / 2)
    .add(new THREE.SphereGeometry(0.036, 12, 8), f.black, 0.12, 0.45, 0)
    .add(new THREE.SphereGeometry(0.036, 12, 8), f.black, -0.12, 0.45, 0)
    .add(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 16), f.steelDark, 0, 0, 0, 0, 0, Math.PI / 2);
  const { material: leverMat } = fusedMaterial();
  const lever = new THREE.Mesh(throwBar.geometry(), leverMat);
  lever.name = 'drive-lever';
  lever.position.set(D.x, 0.84, D.z);
  group.add(lever);
  kit.noMerge.add(lever);
  const armedLamp: Lamp = lamp(group, new THREE.BoxGeometry(0.3, 0.03, 0.02), D.x, 0.845, D.z + 0.255);
  kit.noMerge.add(armedLamp.mesh);
  kit.ownLight.add(armedLamp.material);
  kit.animated.add(armedLamp.material);
  colliders.push(box3(D.x - 0.26, 0, D.z - 0.28, D.x + 0.26, 1.0, D.z + 0.28));

  let shown = '';
  const wing = new THREE.Vector3(cx - 1.95, 1.2, r.z0 + 0.45);
  return {
    recorder: { target: aimTarget(z, 'helm-log-target', 0.95, 0.75, 0.6, wing.x, 1.15, wing.z + 0.1), anchor: wing },
    lever: {
      target: aimTarget(z, 'drive-lever-target', 0.6, 1.3, 0.7, D.x, 0.75, D.z),
      anchor: new THREE.Vector3(D.x, 1.25, D.z),
      set(k, armed) {
        lever.rotation.x = THREE.MathUtils.lerp(0.62, -0.72, k);
        armedLamp.set(armed ? 0xff5a3c : null, armed ? 2.6 : 0);
      },
    },
    seat: { target: aimTarget(z, 'helm-seat-target', 1.1, 1.6, 1.1, seat.x, 0.8, seat.z), anchor: new THREE.Vector3(seat.x, 1.5, seat.z) },
    canopy: new THREE.Vector3(cx, (BOW.top + BOW.sill) / 2, r.z0),
    setCrew(next) {
      states = next;
      crew.repaint();
    },
    setHelm(k, mode = 'live') {
      // Light travels: the screens come alive left to right, a third of the way apart.
      const lit = Math.min(3, Math.floor(k * 3 + 1e-6));
      const key = `${lit}${mode}`;
      if (key === shown) return;
      shown = key;
      const changed = mode !== helmMode;
      helmMode = mode;
      screens.forEach((sc, i) => {
        if (live[i] === i < lit && !(changed && live[i])) return;
        live[i] = i < lit;
        sc.material.emissiveIntensity = live[i] ? 1.25 : 0.7;
        sc.repaint();
      });
      helmLamp.set(lit >= 3 ? (mode === 'jump' ? 0xff8a4a : 0x5cd1b0) : 0xd9a441, lit >= 3 ? 2.4 : 1.2);
    },
  };
}
