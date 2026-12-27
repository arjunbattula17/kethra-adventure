import * as THREE from 'three';
import { mulberry32 } from '../../../core/rng';
import { t } from '../../../content/strings';
import { motion } from '../../../motion';
import { Fused, cable, chamferBox, fusedMaterial, hanging, lettering, paintedLight, print } from '../../interior/fittings';
import { barrel, bench, bookRow, cabinet, cart, crate, drumOf, mount, mug, onDeck, onWall, plant, rod, shelving, slab, stand, stool } from '../../interior/furniture';
import { aimTarget, block, box3, glazed } from '../../interior/zoneKit';
import type { ZoneBuild } from '../../interior/zoneKit';
import { buildShell, wallLines } from '../../interior/zoneShell';
import { LivePicture, V, hangingCloth, planks, solid, swivelChair } from '../rooms/common';
import type { Spot } from '../storyPieces';

/**
 * Vessek Anchorage's docking hall (the story bible, level 6): what three hundred people have made out of the
 * ships that never left. One big room of other ships' plating, warm where the Wren is cool: strings of bulbs,
 * awnings, washing, a stove, somebody's garden. The harbourmaster's desk is to port, Teo's map of the gap to
 * starboard, and across the far end a long window looks out on the ships.
 */
export interface Anchorage {
  /** The way back to the Wren. */
  lock: Spot;
  desk: Spot;
  map: Spot;
  /** The crate with the stabiliser in it, on the desk once it has been bargained for. */
  crate(there: boolean): void;
  /** Teo's map: how much of the way through the gap is drawn on it, 0 to 1. */
  route(k: number): void;
}

/** Where everybody in the hall stands, and the way they face (0 looks down +Z). */
export const ANCHORAGE_PLACES = {
  brask: { x: 114.35, z: 5.4, yaw: 0.35 },
  teoIn: { x: 126.6, z: 3.0, yaw: -0.6 },
  teo: { x: 118.4, z: 7.6, yaw: 0.7 },
  teoMap: { x: 128.4, z: 7.05, yaw: 0.05 },
  dweller1: { x: 130.9, z: 14.7, yaw: -1.9 },
  dweller2: { x: 112.4, z: 13.2, yaw: 1.3 },
  dweller3: { x: 124.9, z: 11.9, yaw: 2.7 },
  child: { x: 113.35, z: 12.1, yaw: 0.6 },
} as const;

export async function buildAnchorage(lock: ZoneBuild, hall: ZoneBuild): Promise<Anchorage> {
  const { kit, group } = hall;
  const { f, s } = kit;
  const r = hall.zone;
  await buildShell(lock);
  await kit.pause();
  await buildShell(hall, { lamps: false, seams: false, cuts: [{ side: 'n', lo: 114, hi: 130 }] });
  await kit.pause();
  const L = wallLines(r);
  const { material: plain } = fusedMaterial();
  kit.animated.add(plain);

  // ---- the lock: the Wren's own hatch at the end of it, and a welcome.
  const K = lock.zone;
  slab(lock.group, 2.4, 2.9, 0.2, f.greyDark, 122, 1.45, K.z1 - 0.12, 0.05);
  slab(lock.group, 1.9, 2.4, 0.12, kit.leaf, 122, 1.25, K.z1 - 0.24, 0.05);
  slab(lock.group, 1.9, 0.06, 0.02, f.ledGreen, 122, 2.55, K.z1 - 0.31, 0.005);
  const wren = lettering(s, t('sign.deck.label'), 0.24, { opacity: 0.9, px: 80 });
  wren.position.set(122, 1.75, K.z1 - 0.305);
  wren.rotation.y = Math.PI;
  lock.group.add(wren);
  lock.colliders.push(box3(K.x0, 0, K.z1 - 0.34, K.x1, 3, K.z1));

  // ---- the shell, clad in other ships: plates of every colour, none of them square, three of them named.
  const paints = [0x7a4a34, 0x4d5f58, 0x5c5a4c, 0x4a586a, 0x6d5f45, 0x54443c].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, metalness: 0.12 }));
  const rng = mulberry32(0xa2c0);
  for (const [w, from, to] of [[L.w, r.z0 + 0.4, r.z1 - 0.4], [L.e, r.z0 + 0.4, r.z1 - 0.4], [L.s, r.x0 + 0.4, 119.8], [L.s, 124.2, r.x1 - 0.4]] as const) {
    let a: number = from;
    while (a < to - 0.5) {
      const wide = Math.min(to - a, 1.5 + rng() * 2.1);
      let y = 0.12;
      while (y < 5.4) {
        const tall = 1 + rng() * 1.5;
        const plate = new THREE.Group();
        slab(plate, wide - 0.04, tall - 0.05, 0.06, paints[Math.floor(rng() * paints.length)], 0, 0, 0.03, 0.02);
        for (const dx of [-1, 1]) for (const dy of [-1, 1]) block(plate, new THREE.CylinderGeometry(0.022, 0.022, 0.02, 6).rotateX(Math.PI / 2), f.steel, dx * (wide / 2 - 0.1), dy * (tall / 2 - 0.1), 0.07);
        plate.rotation.z = (rng() - 0.5) * 0.02;
        onWall(hall, w, plate, a + wide / 2, y + tall / 2, 0.02);
        y += tall;
      }
      a += wide;
    }
  }
  await kit.pause();
  for (const [w, a, y, name, turn] of [[L.w, 9.5, 3.9, 'CORMORANT', 0.05], [L.e, 6.4, 4.2, 'ARK LTD · PLOVER', -0.04], [L.s, 114.8, 4.1, 'HALCYON', 0.03]] as const) {
    const sign = lettering(s, name, 0.42, { opacity: 0.55, px: 72 });
    sign.rotation.z = turn;
    const holder = new THREE.Group();
    holder.add(sign);
    onWall(hall, w, holder, a, y, 0.115);
  }
  const place = lettering(s, t('room.anchorage'), 0.36, { color: 0xe8c79a, opacity: 0.95, px: 80 });
  onWall(hall, L.s, place, 122, 3.55, 0.14);
  planks(hall, 111.2, 2.2, 132.8, 17.6, [f.composite, f.compositeDark, f.composite], 0x91, 0.34, 2.8);
  await kit.pause();

  // ---- the long window, and the ships beyond it.
  glazed(hall, 114, r.z0, 130, r.z0, 0.9, 4.6, r.height);
  for (let x = 116.6; x < 130; x += 2.7) slab(group, 0.14, 3.8, 0.2, f.steelDark, x, 2.75, r.z0 + 0.05, 0.02);
  solid(hall, 114, r.z0 - 0.4, 130, r.z0 + 0.2, r.height);
  mount(hall, L.n, bench(kit, 3.4, 0.5, 0.46, f.composite), 122, 0);

  // ---- strings of bulbs from wall to wall, and the light they give.
  const bulbs = new Fused();
  const glowing: [number, number, number][] = [];
  const string = (a: THREE.Vector3, b: THREE.Vector3, drop: number, n: number) => {
    const pts = hanging(a, b, drop, 8);
    block(group, cable(pts, 0.012, 4, 3), f.black, 0, 0, 0);
    const curve = new THREE.CatmullRomCurve3(pts);
    for (let i = 1; i < n; i++) {
      const p = curve.getPoint(i / n);
      bulbs.add(new THREE.SphereGeometry(0.045, 8, 6), f.lensWarm, p.x, p.y - 0.07, p.z);
      glowing.push([p.x, p.y, p.z]);
    }
  };
  string(V(110.2, 5.2, 3), V(133.8, 5.6, 6.5), 0.9, 16);
  string(V(110.2, 5.5, 11.5), V(133.8, 5.0, 9.5), 1.0, 16);
  string(V(110.2, 4.9, 17), V(133.8, 5.4, 16), 0.8, 15);
  string(V(116, 5.5, 19.6), V(114.2, 5.2, 0.4), 0.7, 12);
  string(V(129, 5.3, 19.6), V(130, 5.4, 0.4), 0.8, 12);
  const { material: warm, glow } = fusedMaterial();
  kit.animated.add(warm);
  kit.ownLight.add(warm);
  const lights = new THREE.Mesh(bulbs.geometry(), warm);
  lights.name = 'bulbs';
  group.add(lights);
  kit.noMerge.add(lights);
  for (const [x, zz, k] of [[114.6, 6.4, 1.3], [121.6, 8.4, 1], [128.4, 8.2, 1.25], [113.6, 13.6, 1], [122, 15, 0.9], [130, 14.6, 1.1]] as const) {
    kit.fixtures.push({ zone: r.id, x, y: 3.6, z: zz, color: 0xffb86a, intensity: 9 * k, distance: 10, own: true });
    onDeck(hall, paintedLight(s, 'pool', 6.4, 6.4, 0xffb060, 0.3), x, zz, 0, 0.03);
  }
  hall.ticks.push((_dt, elapsed) => (glow.value = 1 + 0.05 * Math.sin(elapsed * 7) * Math.sin(elapsed * 1.3)));
  await kit.pause();

  // ---- the harbourmaster's desk: half a wing, a ledger's worth of shelves behind it, one lamp, the crate.
  const desk = new THREE.Group();
  slab(desk, 2.9, 0.07, 1.0, f.steel, 0, 0.79, 0, 0.03);
  slab(desk, 2.4, 0.03, 0.8, f.composite, 0, 0.835, 0, 0.008);
  for (const dx of [-1.1, 1.1]) slab(desk, 0.46, 0.75, 0.8, f.greyDark, dx, 0.38, 0, 0.03);
  slab(desk, 0.4, 0.04, 0.3, f.compositeDark, -0.3, 0.87, 0.02, 0.01).rotation.y = 0.12;
  slab(desk, 0.36, 0.02, 0.27, f.paper, -0.3, 0.898, 0.02, 0.004).rotation.y = 0.12;
  drumOf(desk, 0.1, 0.02, f.brass, 1.0, 0.86, -0.2, 18);
  rod(desk, V(1.0, 0.86, -0.2), V(1.0, 1.22, -0.2), 0.012, f.brass, 8);
  block(desk, new THREE.CylinderGeometry(0.05, 0.15, 0.13, 20, 1, true), f.teal, 1.0, 1.25, -0.2);
  drumOf(desk, 0.045, 0.03, f.lensWarm, 1.0, 1.21, -0.2, 14);
  const cup = mug(f.clothRust);
  cup.position.set(0.55, 0.85, 0.22);
  desk.add(cup);
  // Bolts, counted into a tray.
  slab(desk, 0.34, 0.03, 0.22, f.black, 0.2, 0.865, 0.28, 0.008);
  for (let i = 0; i < 22; i++) drumOf(desk, 0.012, 0.03, i % 3 ? f.steel : f.brass, 0.07 + (i % 8) * 0.037, 0.89, 0.21 + Math.floor(i / 8) * 0.06, 6);
  stand(hall, desk, 114.6, 6.75, 0.35);
  stand(hall, swivelChair(kit, f.clothSand), 113.5, 4.4, 0.9, { bare: true });
  const books = shelving(kit, 2.2, 2.2, 0.4, 4);
  books.tops.forEach((y, i) => {
    const row = bookRow(kit, 1.9, 0x70 + i, 0.26);
    row.position.set(0, y, 0.2);
    books.g.add(row);
  });
  mount(hall, L.w, books.g, 4.2, 0);
  const box = new Fused()
    .add(chamferBox(0.56, 0.3, 0.4, 0.03), f.enamel, 0, 0.15, 0)
    .add(chamferBox(0.58, 0.04, 0.42, 0.012), f.steelDark, 0, 0.2, 0)
    .add(new THREE.BoxGeometry(0.16, 0.05, 0.004), f.ledCyan, 0, 0.11, 0.203)
    .add(new THREE.TorusGeometry(0.05, 0.012, 6, 14, Math.PI), f.amber, 0, 0.3, 0)
    .geometry();
  const parcel = new THREE.Mesh(box, plain);
  parcel.name = 'stabiliser';
  parcel.position.set(115.35, 0.85, 6.6);
  parcel.rotation.y = 0.2;
  group.add(parcel);
  kit.noMerge.add(parcel);
  parcel.visible = false;
  await kit.pause();

  // ---- Teo's table: a sheet of glass over a lamp, and the field drawn on it, with the way through.
  const table = new THREE.Group();
  drumOf(table, 1.08, 0.06, f.steelDark, 0, 0.86, 0, 40);
  drumOf(table, 0.12, 0.8, f.steelDark, 0, 0.42, 0, 16);
  drumOf(table, 0.5, 0.04, f.steelDark, 0, 0.02, 0, 28);
  block(table, new THREE.TorusGeometry(1.08, 0.03, 8, 44).rotateX(Math.PI / 2), f.brass, 0, 0.89, 0);
  for (const [x, zz] of [[0.78, 0.42], [-0.7, 0.5]] as const) {
    const m = mug(x > 0 ? f.clothSand : f.ceramic);
    m.position.set(x, 0.9, zz);
    table.add(m);
  }
  stand(hall, table, 128.4, 8.6, 0);
  let drawn = 0;
  const chart = new LivePicture(hall, 420, 420, 10, (g, seconds) => paintGap(g, 420, seconds, drawn));
  chart.material.name = 'gap-map';
  const face = chart.quad(group, 1.86, 1.86, 0, 0, 420, 420);
  // Read from the fore side, where Teo stands to it, and by whoever leans over.
  face.position.set(128.4, 0.897, 8.6);
  face.rotation.x = -Math.PI / 2;
  chart.finish();
  kit.fixtures.push({ zone: r.id, x: 128.4, y: 1.7, z: 8.6, color: 0x7fd4ff, intensity: 2.6, distance: 4.5, own: true, keep: 3 });
  // Eight months of notes pinned up behind.
  const pins = new THREE.Group();
  slab(pins, 3.0, 1.7, 0.05, f.compositeDark, 0, 0, 0.03, 0.012);
  for (let i = 0; i < 13; i++) {
    const sheet = print(s, `gap:note${i % 4}`, 0.42, 0.32, 130, (g, w, h) => paintNote(g, w, h, i % 4));
    sheet.position.set(-1.2 + (i % 5) * 0.6 + (rng() - 0.5) * 0.08, 0.5 - Math.floor(i / 5) * 0.5 + (rng() - 0.5) * 0.06, 0.06 + i * 0.0006);
    sheet.rotation.z = (rng() - 0.5) * 0.14;
    pins.add(sheet);
  }
  mount(hall, L.e, pins, 9.6, 1.9, { ghost: true, bare: true, out: 0.09 });
  await kit.pause();

  // ---- everybody else's: a stove with a pipe up into the roof, stalls under awnings, a garden, washing.
  const stove = new THREE.Group();
  drumOf(stove, 0.42, 0.9, f.black, 0, 0.55, 0, 22);
  drumOf(stove, 0.46, 0.05, f.steelDark, 0, 1.02, 0, 22);
  slab(stove, 0.34, 0.26, 0.05, f.steelDark, 0, 0.5, 0.41, 0.02);
  slab(stove, 0.24, 0.15, 0.02, f.lensAmber, 0, 0.5, 0.44, 0.01);
  drumOf(stove, 0.09, 6.6, f.steel, 0, 4.3, -0.1, 12);
  drumOf(stove, 0.15, 0.18, f.copper, 0.12, 1.14, 0.08, 16);
  stand(hall, stove, 123.4, 13.2, 0.4);
  kit.fixtures.push({ zone: r.id, x: 123.7, y: 0.9, z: 13.9, color: 0xff8a3a, intensity: 4, distance: 5, own: true, keep: 2 });
  for (const [x, zz] of [[122.2, 14.3], [124.7, 14.5]] as const) stand(hall, stool(kit, f.clothRust, 0.44), x, zz, 0, { bare: true });

  const stall = async (x: number, zz: number, yaw: number, cloth: THREE.MeshStandardMaterial, seed: number) => {
    const g = new THREE.Group();
    slab(g, 2.2, 0.06, 0.8, f.composite, 0, 0.86, 0, 0.014);
    for (const dx of [-1, 1]) {
      slab(g, 0.07, 0.86, 0.7, f.compositeDark, dx, 0.43, 0, 0.012);
      rod(g, V(dx * 1.05, 0, -0.38), V(dx * 1.05, 2.4, -0.38), 0.025, f.steelDark, 8);
      rod(g, V(dx * 1.05, 0, 0.62), V(dx * 1.05, 2.05, 0.62), 0.025, f.steelDark, 8);
    }
    block(g, hangingCloth(V(-1.15, 0, 0.62), V(1.15, 0, 0.62), 2.06, 1.76, 9, 0.05), cloth, 0, 0, 0);
    slab(g, 2.36, 0.025, 1.08, cloth, 0, 2.23, 0.12, 0.004).rotation.x = 0.34;
    const pick = mulberry32(seed);
    for (let i = 0; i < 11; i++) {
      const mat = [f.amber, f.red, f.leaf, f.bone, f.teal, f.brass][Math.floor(pick() * 6)];
      const px = -0.92 + (i % 6) * 0.36;
      const pz = -0.18 + Math.floor(i / 6) * 0.36;
      if (pick() < 0.5) block(g, new THREE.SphereGeometry(0.05 + pick() * 0.03, 10, 7), mat, px, 0.94, pz);
      else slab(g, 0.12 + pick() * 0.1, 0.1 + pick() * 0.1, 0.12, mat, px, 0.95, pz, 0.014);
    }
    stand(hall, g, x, zz, yaw);
    await kit.pause();
  };
  await stall(131.9, 13.4, -Math.PI / 2, f.clothRust, 3);
  await stall(131.9, 16.9, -Math.PI / 2, f.teal, 8);
  await stall(111.9, 15.6, Math.PI / 2, f.clothBlue, 5);
  // The garden: four troughs under one stolen lamp.
  for (let i = 0; i < 3; i++) {
    const trough = new THREE.Group();
    slab(trough, 1.5, 0.42, 0.5, f.compositeDark, 0, 0.21, 0, 0.02);
    slab(trough, 1.42, 0.03, 0.42, f.soil, 0, 0.42, 0, 0.006);
    for (let k = 0; k < 4; k++) {
      const p = plant(kit, 0.34 + rng() * 0.3, 0x500 + i * 10 + k, f.clothRust);
      p.position.set(-0.52 + k * 0.35, 0.34, 0);
      trough.add(p);
    }
    stand(hall, trough, 118.2 + i * 1.75, 18.75, 0, { bare: true });
  }
  mount(hall, L.w, cabinet(kit, 1.6, 1.9, 0.5, f.olive, { doors: 2 }), 11.2, 0, { out: 0.1 });
  stand(hall, barrel(kit, f.clothRust, f.amber), 133.0, 11.1, 0.4);
  stand(hall, barrel(kit, f.navy, f.enamelDim), 132.3, 10.9, 1.1);
  stand(hall, crate(kit, 1.0, 0.6, 0.7, f.olive, t('sign.ark')), 111.4, 1.6, 0.2);
  stand(hall, crate(kit, 0.8, 0.5, 0.6, f.navy), 112.5, 1.5, -0.3);
  stand(hall, cart(kit, f.amber), 119.4, 11.3, 1.2);
  const line = [V(110.3, 3.5, 14.4), V(118, 3.6, 19.4)] as const;
  block(group, cable(hanging(line[0], line[1], 0.35, 6), 0.007, 4, 3), f.bone, 0, 0, 0);
  for (const [k, w, tall, mat] of [[0.2, 0.5, 0.7, f.clothSand], [0.38, 0.36, 0.5, f.clothBlue], [0.52, 0.56, 0.8, f.pillow], [0.7, 0.4, 0.56, f.clothRust], [0.84, 0.3, 0.42, f.teal]] as const) {
    const p = line[0].clone().lerp(line[1], k);
    const g = new THREE.Group();
    block(g, hangingCloth(V(-w / 2, 0, 0), V(w / 2, 0, 0), 0, -tall, 3, 0.02), mat, 0, 0, 0);
    g.position.set(p.x, p.y - 0.35 * 4 * k * (1 - k), p.z);
    g.rotation.y = -Math.atan2(line[1].z - line[0].z, line[1].x - line[0].x);
    group.add(g);
  }
  // The notice board, with what has been tried; and somebody's picture of the only sky they know.
  const board = new THREE.Group();
  for (const dx of [-0.62, 0.62]) rod(board, V(dx, 0, 0), V(dx, 1.95, 0), 0.03, f.compositeDark, 8);
  slab(board, 1.4, 0.95, 0.05, f.composite, 0, 1.42, 0, 0.012);
  const tried = print(s, 'anchorage:tried', 1.1, 0.72, 330, paintTried);
  tried.position.set(0, 1.42, 0.027);
  board.add(tried);
  slab(board, 1.3, 0.05, 0.34, f.composite, 0, 0.9, 0.14, 0.01);
  stand(hall, board, 118.6, 15.2, 0.25);
  const sky = print(s, 'anchorage:sky', 0.5, 0.38, 200, paintOneLight);
  onWall(hall, L.w, sky, 7.2, 1.55, 0.13);
  slab(group, 0.5, 0.42, 0.42, f.composite, 110.75, 0.21, 7.2, 0.02);
  hall.colliders.push(box3(110, 0, 6.9, 111.1, 1, 7.5));
  await kit.pause();

  const spot = (z: ZoneBuild, name: string, x: number, y: number, zz: number, size: [number, number, number]): Spot => ({ target: aimTarget(z, name, ...size, x, y, zz), anchor: new THREE.Vector3(x, y + 0.4, zz) });
  return {
    lock: spot(lock, 'anchorage-lock', 122, 1.3, K.z1 - 0.3, [2.0, 2.4, 0.6]),
    desk: spot(hall, 'anchorage-desk', 114.6, 1.0, 6.75, [2.8, 1.0, 1.1]),
    map: spot(hall, 'anchorage-map', 128.4, 1.0, 8.6, [2.0, 0.7, 2.0]),
    crate(there) {
      parcel.visible = there;
    },
    route(k) {
      drawn = k;
    },
  };
}

/** The debris field as Teo has it: thousands of dots, and one way through them. */
export function paintGap(g: CanvasRenderingContext2D, size: number, seconds: number, drawn: number): void {
  g.fillStyle = '#04131c';
  g.fillRect(0, 0, size, size);
  const c = size / 2;
  g.save();
  g.beginPath();
  g.arc(c, c, c - 3, 0, Math.PI * 2);
  g.clip();
  const rng = mulberry32(0x9a9);
  const way = (k: number): [number, number] => {
    // In from the lower left, two bends, and out narrow at the upper right.
    const p = [[0.06, 0.9], [0.3, 0.72], [0.42, 0.5], [0.4, 0.36], [0.56, 0.28], [0.74, 0.36], [0.95, 0.1]];
    const u = k * (p.length - 1);
    const i = Math.min(p.length - 2, Math.floor(u));
    const f2 = u - i;
    const s = f2 * f2 * (3 - 2 * f2);
    return [(p[i][0] + (p[i + 1][0] - p[i][0]) * f2) * size, (p[i][1] + (p[i + 1][1] - p[i][1]) * s) * size];
  };
  for (let i = 0; i < 520; i++) {
    const x = rng() * size;
    const y = rng() * size;
    let near = Infinity;
    for (let k = 0; k <= 12; k++) {
      const [wx, wy] = way(k / 12);
      near = Math.min(near, Math.hypot(x - wx, y - wy));
    }
    if (near < 17) continue;
    g.fillStyle = `rgba(143,208,255,${0.2 + rng() * 0.55})`;
    const r = 0.8 + rng() * 2.6;
    g.fillRect(x, y, r, r);
  }
  g.strokeStyle = 'rgba(127,212,255,0.28)';
  g.lineWidth = 1;
  for (const k of [0.3, 0.6, 0.9]) {
    g.beginPath();
    g.arc(c, c, c * k, 0, Math.PI * 2);
    g.stroke();
  }
  if (drawn > 0) {
    g.strokeStyle = '#ffc45e';
    g.lineWidth = 4.5;
    g.lineCap = 'round';
    g.beginPath();
    for (let k = 0; k <= 60 * drawn; k++) {
      const [x, y] = way(k / 60);
      if (k) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
    const [x, y] = way(motion.reduced ? drawn : ((seconds * 0.16) % 1) * drawn);
    g.fillStyle = '#fff3d4';
    g.beginPath();
    g.arc(x, y, 6, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function paintNote(g: CanvasRenderingContext2D, w: number, h: number, kind: number): void {
  g.fillStyle = ['#e2d9bd', '#d9d2c6', '#cfd8d2', '#e6dcc4'][kind];
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#34405a';
  g.fillStyle = '#34405a';
  g.lineWidth = 1.5;
  const rng = mulberry32(0x40 + kind);
  if (kind % 2 === 0) for (let i = 0; i < 8; i++) g.fillRect(10, 12 + i * 10, 30 + rng() * (w - 56), 2);
  else {
    g.beginPath();
    for (let x = 8; x < w - 8; x += 6) {
      const y = h * 0.5 + Math.sin(x * 0.07 + kind) * h * 0.22 + (rng() - 0.5) * 6;
      if (x === 8) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    for (let i = 0; i < 14; i++) g.strokeRect(rng() * w, rng() * h, 2, 2);
  }
  g.fillStyle = '#b8402e';
  g.beginPath();
  g.arc(w / 2, 6, 3, 0, Math.PI * 2);
  g.fill();
}

/** Four marks, each struck through. */
function paintTried(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#ddd3b8';
  g.fillRect(0, 0, w, h);
  g.fillStyle = g.strokeStyle = '#2c2f36';
  g.font = '700 30px Rajdhani, sans-serif';
  g.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) {
    const y = h * (0.2 + i * 0.2);
    g.fillText(String(i + 1), 18, y);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(54, y);
    g.bezierCurveTo(w * 0.35, y - 16 + i * 6, w * 0.5, y + 14, w * (0.88 - i * 0.12), y);
    g.stroke();
    g.strokeStyle = '#b8402e';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(w * (0.88 - i * 0.12) - 11, y - 11);
    g.lineTo(w * (0.88 - i * 0.12) + 11, y + 11);
    g.moveTo(w * (0.88 - i * 0.12) + 11, y - 11);
    g.lineTo(w * (0.88 - i * 0.12) - 11, y + 11);
    g.stroke();
    g.strokeStyle = '#2c2f36';
  }
}

/** A child's sky: black crayon, and one yellow light that never moves. */
function paintOneLight(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#e6dec6';
  g.fillRect(0, 0, w, h);
  const rng = mulberry32(0x51);
  g.strokeStyle = 'rgba(28,30,44,0.55)';
  g.lineWidth = 6;
  for (let i = 0; i < 44; i++) {
    g.beginPath();
    g.moveTo(rng() * 14, rng() * h);
    g.lineTo(w - rng() * 14, rng() * h);
    g.stroke();
  }
  g.fillStyle = '#f2c230';
  g.beginPath();
  g.arc(w * 0.68, h * 0.34, 15, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#f2c230';
  g.lineWidth = 3;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    g.beginPath();
    g.moveTo(w * 0.68 + Math.cos(a) * 20, h * 0.34 + Math.sin(a) * 20);
    g.lineTo(w * 0.68 + Math.cos(a) * 31, h * 0.34 + Math.sin(a) * 31);
    g.stroke();
  }
}
