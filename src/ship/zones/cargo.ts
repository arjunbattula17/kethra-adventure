import * as THREE from 'three';
import { ZONES, portal } from '../interior/shipLayout';
import { backing, buildShell, wallBox, wallFacing, wallLines, wallPoint } from '../interior/zoneShell';
import { aimTarget, block, box3, deckStripe, extinguisher, metricBox, pipe, place, stencil } from '../interior/zoneKit';
import type { AftCheck, ZoneBuild } from '../interior/zoneKit';
import { buildStencilTextTexture } from '../interior/wallsTextures';
import { PAINT_CONTEXT } from '../../core/paintCanvas';
import { t } from '../../content/strings';
import { dressCargo } from './dressing';

/**
 * The Cargo Hold (DECISIONS D-50): pallets of crates, barrels and one cage, none taller than 1.3 m,
 * so the whole hold and its four doorways read from any of them. The pallets stand in the four
 * quarters a 3 m cross of clear deck leaves between the doorways. A gantry spans the hold over the
 * sealed loading door in the starboard wall. Nothing here is on the way to the helm; the case left
 * hanging from the hoist is one of the four things aft that ORION asks to have looked over. The loader and
 * the tackle round it are dressing.ts's.
 */
export const CARGO_KIT_PIECES = ['Prop_Crate3', 'Prop_Crate4', 'Prop_Barrel_Large', 'Prop_Chest'];

/** The top of anything standing on the deck. */
const STACK_TOP = 1.3;
const PALLET = 0.08;
const CRATE = 1;
const HALF = 0.6;

type Load = 'crates' | 'halves' | 'barrels' | 'cage';

interface Pallet {
  x: number;
  z: number;
  w: number;
  d: number;
  load: Load;
  lash: 'net' | 'straps';
}

/** A diamond mesh, one repeat to the half metre: the cargo nets and the cage's sides. */
function netTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d', PAINT_CONTEXT)!;
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(176,164,128,0.96)';
  g.lineWidth = 7;
  g.lineCap = 'square';
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.moveTo(i * 64, 0);
    g.lineTo(i * 64 + 128, 128);
    g.moveTo(i * 64 + 128, 0);
    g.lineTo(i * 64, 128);
    g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export async function buildCargo(z: ZoneBuild): Promise<AftCheck> {
  const r = ZONES.cargo;
  const { kit, group, colliders } = z;
  const { m, dark } = kit;
  const W = r.x1 - r.x0;
  const cx = (r.x0 + r.x1) / 2;
  const lz = portal('cargoPort').centre;
  await buildShell(z);
  // Where the bands of its port wall meet.
  backing(z, [r.x0 - 0.01, r.x0 + 0.01], [2.9, 3.4], [r.z0 + 0.02, r.z1 - 0.02]);
  backing(z, [r.x0 - 0.01, r.x0 + 0.01], [4.8, 5.4], [r.z0 + 0.02, r.z1 - 0.02]);
  const jobs: Promise<unknown>[] = [];
  const lines = wallLines(r);

  await z.kit.pause();
  // The same feature set as the hazard chevrons (a map on a transparent ground), so no new program.
  const net = new THREE.MeshStandardMaterial({ map: netTexture(), roughness: 0.9, metalness: 0, transparent: true });
  const ark = new THREE.MeshBasicMaterial({ map: buildStencilTextTexture(t('sign.ark')), transparent: true, opacity: 0.8, depthWrite: false });

  const netPane = (w: number, h: number): THREE.Mesh => {
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 2, uv.getY(i) * h * 2);
    const pane = new THREE.Mesh(geo, net);
    pane.renderOrder = 2;
    group.add(pane);
    return pane;
  };
  /** A net drawn tight over a block: its top and four sides, from `y0` up to `y1`. */
  const netOver = (x: number, zz: number, w: number, d: number, y0: number, y1: number) => {
    const top = netPane(w, d);
    top.rotation.x = -Math.PI / 2;
    top.position.set(x, y1, zz);
    const h = y1 - y0;
    for (const s of [-1, 1]) {
      const a = netPane(w, h);
      a.position.set(x, y0 + h / 2, zz + (s * d) / 2);
      a.rotation.y = s > 0 ? 0 : Math.PI;
      const b = netPane(d, h);
      b.position.set(x + (s * w) / 2, y0 + h / 2, zz);
      b.rotation.y = (s * Math.PI) / 2;
    }
  };
  /** The owner's name on a crate's face: `nx`, `nz` is the way the face looks. */
  const mark = (x: number, y: number, zz: number, nx: number, nz: number) => {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1 * (192 / 1024)), ark);
    sign.position.set(x, y, zz);
    sign.rotation.y = Math.atan2(nx, nz);
    sign.renderOrder = 1;
    group.add(sign);
  };

  await z.kit.pause();
  // ---- pallets. West of the fore-and-aft lane and east of it, north of the cross lane and south.
  // The four forward ones are stowed hard into the fore corners; the rest stand clear of the walls,
  // a metre and more, so there is a way round them.
  const A = 5.7;
  const B = 3.4;
  const STOW_A = 6.66;
  const STOW_B = 4.36;
  const north = r.z0 + 1.86;
  const pallets: Pallet[] = [
    { x: cx - STOW_A, z: north, w: 2.08, d: 3.12, load: 'crates', lash: 'net' },
    { x: cx - STOW_B, z: north, w: 2.08, d: 3.12, load: 'barrels', lash: 'straps' },
    { x: cx + STOW_B, z: north, w: 2.08, d: 3.12, load: 'crates', lash: 'straps' },
    { x: cx + STOW_A, z: north, w: 2.08, d: 3.12, load: 'cage', lash: 'straps' },
    { x: cx - A, z: lz + 3, w: 2.08, d: 2.08, load: 'halves', lash: 'straps' },
    { x: cx - B, z: lz + 3, w: 2.08, d: 2.08, load: 'crates', lash: 'net' },
    { x: cx - A, z: lz + 6.2, w: 2.08, d: 2.08, load: 'barrels', lash: 'straps' },
    { x: cx - B, z: lz + 6.2, w: 2.08, d: 2.08, load: 'crates', lash: 'straps' },
    { x: cx + 3.1, z: lz + 3, w: 2.08, d: 2.08, load: 'crates', lash: 'net' },
    { x: cx + 3.1, z: lz + 6.2, w: 2.08, d: 2.08, load: 'halves', lash: 'straps' },
  ];

  for (const [i, p] of pallets.entries()) {
    const towardLane = p.x < cx ? 1 : -1;
    block(group, metricBox(p.w, PALLET, p.d, [1, 1]), dark, p.x, PALLET / 2, p.z).castShadow = false;
    let top = PALLET;
    if (p.load === 'crates') {
      top += CRATE;
      const nx = Math.round(p.w / 1.04);
      const nz = Math.round(p.d / 1.04);
      for (let a = 0; a < nx; a++) {
        for (let b = 0; b < nz; b++) {
          const x = p.x + (a - (nx - 1) / 2) * 1.04;
          const zz = p.z + (b - (nz - 1) / 2) * 1.04;
          jobs.push(place(group, 'Prop_Crate3', x, PALLET + CRATE / 2, zz, ((a + b + i) % 4) * (Math.PI / 2)));
          if (p.lash === 'straps' && (towardLane > 0 ? a === nx - 1 : a === 0)) mark(x + towardLane * (CRATE / 2 + 0.012), PALLET + 0.62, zz, towardLane, 0);
        }
      }
    } else if (p.load === 'halves') {
      // Half-height cases, two high: the stack limit painted on the wall.
      top += HALF * 2;
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          for (let c = 0; c < 2; c++) {
            if (c === 1 && (a * 3 + b + i) % 4 === 0) continue;
            jobs.push(place(group, 'Prop_Crate3', p.x + (a - 1) * 0.66, PALLET + HALF / 2 + c * HALF, p.z + (b - 1) * 0.66, ((a + b + c) % 4) * (Math.PI / 2), HALF));
          }
        }
      }
    } else if (p.load === 'barrels') {
      top += 1.11;
      const nz = Math.floor(p.d / 0.66);
      for (let a = 0; a < 3; a++) for (let b = 0; b < nz; b++) jobs.push(place(group, 'Prop_Barrel_Large', p.x + (a - 1) * 0.64, PALLET, p.z + (b - (nz - 1) / 2) * 0.66, (a * 3 + b) * 1.3));
    } else {
      // The cage: a frame with mesh sides, barrels and cases inside it.
      top = STACK_TOP;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) block(group, metricBox(0.06, STACK_TOP - PALLET, 0.06, [1, 1]), m.rail, p.x + sx * (p.w / 2 - 0.03), (STACK_TOP + PALLET) / 2, p.z + sz * (p.d / 2 - 0.03));
        block(group, metricBox(0.05, 0.05, p.d, [1, 1]), m.rail, p.x + sx * (p.w / 2 - 0.03), STACK_TOP - 0.025, p.z);
        block(group, metricBox(0.05, 0.05, p.d, [1, 1]), m.rail, p.x + sx * (p.w / 2 - 0.03), 0.7, p.z);
        block(group, metricBox(p.w, 0.05, 0.05, [1, 1]), m.rail, p.x, STACK_TOP - 0.025, p.z + sx * (p.d / 2 - 0.03));
        block(group, metricBox(p.w, 0.05, 0.05, [1, 1]), m.rail, p.x, 0.7, p.z + sx * (p.d / 2 - 0.03));
      }
      netOver(p.x, p.z, p.w - 0.02, p.d - 0.02, PALLET, STACK_TOP - 0.005);
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) jobs.push(place(group, 'Prop_Barrel_Large', p.x + (a - 0.5) * 0.7, PALLET, p.z - 0.95 + b * 0.68, a + b * 2.1));
      for (let a = 0; a < 2; a++) for (let c = 0; c < 2 - a; c++) jobs.push(place(group, 'Prop_Crate3', p.x + (a - 0.5) * 0.72, PALLET + HALF / 2 + c * HALF, p.z + 0.85, a * (Math.PI / 2), HALF));
    }

    if (p.load !== 'cage') {
      if (p.lash === 'net') netOver(p.x, p.z, p.w + 0.03, p.d + 0.03, PALLET, top + 0.02);
      else {
        // Two ratchet straps over the load, down to the pallet.
        const n = p.d > 2.5 ? 3 : 2;
        const h = top - PALLET;
        for (let s = 0; s < n; s++) {
          const zz = p.z + (s - (n - 1) / 2) * (p.d / n);
          const half = p.load === 'barrels' ? 0.9 : p.load === 'halves' ? 0.96 : p.w / 2 - 0.02;
          block(group, new THREE.BoxGeometry(half * 2 + 0.03, 0.012, 0.07), kit.paint, p.x, top + 0.006, zz).castShadow = false;
          for (const sx of [-1, 1]) block(group, new THREE.BoxGeometry(0.012, h, 0.07), kit.paint, p.x + sx * (half + 0.009), PALLET + h / 2, zz).castShadow = false;
          block(group, new THREE.BoxGeometry(0.05, 0.1, 0.1), m.bolt, p.x + towardLane * (half + 0.03), PALLET + h * 0.45, zz);
        }
      }
    }
    // A little wider than the pallet, so two side by side leave nothing to step into.
    colliders.push(box3(p.x - p.w / 2 - 0.11, 0, p.z - p.d / 2, p.x + p.w / 2 + 0.11, STACK_TOP, p.z + p.d / 2));
  }
  await z.kit.pause();
  // The stowed ones are solid back to the walls they stand against.
  for (const s of [-1, 1]) colliders.push(box3(cx + s * (W / 2), 0, r.z0, cx + s * (STOW_B - 1.15), STACK_TOP, north + 1.56));

  // ---- tie-down rails let into the deck either side of each row of pallets, a cleat every metre.
  const rows: [number, number, number, number][] = [
    [cx - STOW_A - 1.0, cx - STOW_B + 1.3, north, 3.12],
    [cx + STOW_B - 1.3, cx + STOW_A + 1.0, north, 3.12],
    [cx - A - 1.2, cx - B + 1.2, lz + 3, 2.08],
    [cx - A - 1.2, cx - B + 1.2, lz + 6.2, 2.08],
    [cx + 1.9, cx + 4.3, lz + 3, 2.08],
    [cx + 1.9, cx + 4.3, lz + 6.2, 2.08],
  ];
  for (const [x0, x1, zc, d] of rows) {
    for (const s of [-1, 1]) {
      const zz = zc + s * (d / 2 + 0.14);
      block(group, new THREE.BoxGeometry(x1 - x0, 0.016, 0.09), m.rail, (x0 + x1) / 2, 0.008, zz).castShadow = false;
      for (let x = x0 + 0.3; x < x1 - 0.1; x += 1.04) block(group, new THREE.BoxGeometry(0.12, 0.035, 0.12), m.bolt, x, 0.018, zz).castShadow = false;
    }
  }

  await z.kit.pause();
  // ---- lockers of loose gear along the aft wall, either side of the door to the Drive Core.
  for (const s of [-1, 1]) {
    for (const off of [3.7, 5.3, 6.9]) jobs.push(place(group, 'Prop_Chest', cx + s * off, 0, r.z1 - 0.52, Math.PI));
    colliders.push(box3(cx + s * 2.9, 0, r.z1 - 1.0, cx + s * 7.9, STACK_TOP, r.z1));
  }

  // ---- the loading door: sealed, and only ever seen shut. A ribbed leaf in a frame on the
  // starboard wall, chevrons along its foot, and a keep-clear apron on the deck in front of it.
  const e = lines.e;
  const doorZ = lz + 5.6;
  const DOOR_W = 5.6;
  const DOOR_H = 3.6;
  const on = (a: number, y: number, n: number) => wallPoint(e, a, y, n);
  const hang = (len: number, h: number, d: number, mat: THREE.Material, a: number, y: number, n: number) => {
    const p = on(a, y, n);
    return block(group, wallBox(e, len, h, d, [2, 2]), mat, p.x, p.y, p.z);
  };
  hang(DOOR_W, DOOR_H, 0.1, kit.leaf, doorZ, DOOR_H / 2, 0.05);
  for (const s of [-1, 1]) hang(0.32, DOOR_H + 0.3, 0.24, m.rail, doorZ + s * (DOOR_W / 2 + 0.16), (DOOR_H + 0.3) / 2, 0.12);
  hang(DOOR_W + 0.64, 0.34, 0.24, m.rail, doorZ, DOOR_H + 0.17, 0.12);
  for (let y = 0.95; y < DOOR_H - 0.2; y += 0.42) hang(DOOR_W - 0.1, 0.14, 0.07, dark, doorZ, y, 0.135);
  hang(0.1, DOOR_H, 0.05, m.recess, doorZ, DOOR_H / 2, 0.125);
  for (let i = 0; i < 5; i++) {
    const band = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W / 5, 0.56), kit.hazard);
    band.position.copy(on(doorZ + (i - 2) * (DOOR_W / 5), 0.36, 0.104));
    band.rotation.y = wallFacing(e);
    band.renderOrder = 1;
    group.add(band);
  }
  const sign = on(doorZ, DOOR_H + 0.75, 0.012);
  stencil(group, t('sign.cargo.load'), 2.8, sign.x, sign.y, sign.z, wallFacing(e));
  for (let i = 0; i < 7; i++) deckStripe(z, r.x1 - 1.55, doorZ + (i - 3) * 0.8, 0.8, 0.4, Math.PI / 2);
  const a0 = on(doorZ - DOOR_W / 2 - 0.32, 0, 0);
  const a1 = on(doorZ + DOOR_W / 2 + 0.32, 0, 0.25);
  colliders.push(box3(a0.x, 0, a0.z, a1.x, DOOR_H + 0.34, a1.z));

  await z.kit.pause();
  // ---- the gantry: a rail down each side wall, a beam across the hold on them, and the hoist on
  // the beam with a case hanging from it on the apron.
  const GANTRY_Y = 4.7;
  for (const w of [lines.w, lines.e]) {
    const p = wallPoint(w, (r.z0 + r.z1) / 2, GANTRY_Y, 0.16);
    block(group, wallBox(w, r.z1 - r.z0 - 0.5, 0.22, 0.32, [1, 1]), m.rail, p.x, p.y, p.z);
    for (let a = r.z0 + 2; a < r.z1; a += 4) {
      const q = wallPoint(w, a, GANTRY_Y - 0.36, 0.13);
      block(group, wallBox(w, 0.3, 0.5, 0.26, [1, 1]), m.recess, q.x, q.y, q.z);
    }
    const truck = wallPoint(w, doorZ, GANTRY_Y + 0.31, 0.2);
    block(group, wallBox(w, 1.0, 0.4, 0.44, [1, 1]), dark, truck.x, truck.y, truck.z);
  }
  block(group, metricBox(W - 0.5, 0.46, 0.3, [2, 1]), m.recess, cx, GANTRY_Y + 0.34, doorZ);
  for (const s of [-1, 1]) block(group, new THREE.BoxGeometry(W - 0.6, 0.07, 0.012), kit.paint, cx, GANTRY_Y + 0.2, doorZ + s * 0.157).castShadow = false;
  const hoistX = cx + 5.9;
  block(group, metricBox(0.8, 0.34, 0.62, [1, 1]), dark, hoistX, GANTRY_Y - 0.06, doorZ);
  block(group, new THREE.CylinderGeometry(0.16, 0.16, 0.5, 14).rotateZ(Math.PI / 2), m.rail, hoistX, GANTRY_Y - 0.28, doorZ);
  const hook = new THREE.Vector3(hoistX, 2.3, doorZ);
  pipe(group, m.rail, new THREE.Vector3(hoistX, GANTRY_Y - 0.3, doorZ), hook, 0.016, 6);
  block(group, new THREE.BoxGeometry(0.24, 0.3, 0.16), kit.paint, hook.x, hook.y - 0.1, hook.z);
  jobs.push(place(group, 'Prop_Crate4', hoistX, 0.56, doorZ, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) pipe(group, m.rail, new THREE.Vector3(hook.x, hook.y - 0.2, hook.z), new THREE.Vector3(hoistX + sx * 0.52, 1.13, doorZ + sz * 0.52), 0.012, 5);
  colliders.push(box3(hoistX - 0.62, 0, doorZ - 0.62, hoistX + 0.62, STACK_TOP, doorZ + 0.62));

  await z.kit.pause();
  // ---- signs, and a fire point by the fore door.
  const n = lines.n;
  const hold = wallPoint(n, cx - 4.6, 3.7, 0.012);
  stencil(group, t('sign.cargo.bay'), 3.4, hold.x, hold.y, hold.z, wallFacing(n), 0.7);
  const limit = wallPoint(lines.w, lz + 4.6, 2.2, 0.012);
  stencil(group, t('sign.cargo.limit'), 2.2, limit.x, limit.y, limit.z, wallFacing(lines.w));
  extinguisher(z, cx + 2.6, r.z0 + 0.1, 0, 1);

  await Promise.all(jobs);
  dressCargo(z);
  // The hanging case, from its foot to the hook over it.
  return { targets: [aimTarget(z, 'aft-check-cargo', 1.2, 2.3, 1.2, hoistX, 1.15, doorZ)], x: hoistX, z: doorZ };
}
