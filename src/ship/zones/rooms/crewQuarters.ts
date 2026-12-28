import * as THREE from 'three';
import { CABINS } from '../../interior/shipLayout';
import { buildShell, wallLines } from '../../interior/zoneShell';
import { block } from '../../interior/zoneKit';
import type { ZoneBuild } from '../../interior/zoneKit';
import { Fused, bar, chamferBox, fusedMaterial, lettering, paintedLight, print } from '../../interior/fittings';
import { bin, bookRow, drumOf, mount, mug, onDeck, onWall, plant, rod, slab, stand, stool, stripLamp, wallShelf } from '../../interior/furniture';
import { ShipSounds } from '../../../audio/shipSounds';
import { ease, motion } from '../../../motion';
import { paintHalfShip } from '../away/meridian';
import { mulberry32 } from '../../../core/rng';
import { t } from '../../../content/strings';
import { V, deckPaint, finish, handwritten, hangingCloth, planks, plate, seat, solid, tiles, use, wallPanels, wallRun, wash } from './common';

/**
 * The Crew Quarters (DECISIONS D-58), off the Commons by the lockers: a short corridor with the ship's
 * crest lit at the end of it, and three cabins opening off one side, each a bunk, a locker, a desk that
 * folds down, and whatever its owner could not leave behind. Carrow's smells of oil. Mbeki's is tidy. The
 * third is the player's, and the bed has not been slept in.
 */
const OWNERS = ['carrow', 'mbeki', 'lead'] as const;
type Owner = (typeof OWNERS)[number];
/** The opening in each cabin's front, and the cabins' back wall. */
const GAP = 2.1;

export async function buildCrewQuarters(z: ZoneBuild): Promise<void> {
  const { zone: r, kit, group } = z;
  const { f, s } = kit;
  await buildShell(z, { lamps: false, seams: false });
  const L = wallLines(r);
  const hall = plate(kit, 1.35, 1.3, 1.25);
  const wall = finish(0xa8947a, 0.84);
  tiles(z, r.x0 + 0.5, r.z0 + 0.5, r.x1 - 0.5, CABINS.front, 1.75, [deckPaint(kit, 0x9a948a, 0.9), deckPaint(kit, 0x9a948a, 0.82)]);
  const dado = plate(kit, 0.95, 0.85, 0.75, true);
  const H = r.height;
  const front = CABINS.front;
  const back = r.z1 - 0.1;

  await z.kit.pause();
  // ---- the corridor: a runner down it, a rail along the wall, low lamps at ankle height.
  const runner = [finish(0x2d3f52, 0.98), finish(0x8c6a3c, 0.98)];
  slab(group, 13.3, 0.012, 1.5, runner[0], -32.2, 0.012, 30.2, 0.004);
  for (const side of [-1, 1]) slab(group, 13.3, 0.004, 0.07, runner[1], -32.2, 0.0185, 30.2 + side * 0.66, 0.001);
  wallPanels(z, L.n, r.x0 + 0.3, r.x1 - 0.3, 1.08, 2.8, hall, 1.5);
  wallPanels(z, L.n, r.x0 + 0.3, r.x1 - 0.3, 0.1, 0.98, dado, 1.5);
  wallRun(z, L.n, r.x0 + 0.3, r.x1 - 0.3, 1.03, 0.07, 0.06, f.steelDark);
  wallRun(z, L.n, r.x0 + 0.3, r.x1 - 0.3, 2.86, 0.06, 0.06, f.steelDark);
  const railZ = r.z0 + 0.2;
  block(group, bar(V(r.x0 + 0.5, 1.03, railZ), V(r.x1 - 0.5, 1.03, railZ), 0.022, 10), f.brass, 0, 0, 0);
  await z.kit.pause();
  for (let x = r.x0 + 0.7; x < r.x1 - 0.4; x += 1.62) rod(group, V(x, 1.03, r.z0 + 0.1), V(x, 1.03, railZ), 0.012, f.steel, 6);
  for (const x of [-27, -30.6, -34.2, -37.8]) {
    slab(group, 0.34, 0.07, 0.03, f.steelDark, x, 0.4, r.z0 + 0.15, 0.008);
    slab(group, 0.28, 0.03, 0.01, f.lensAmber, x, 0.4, r.z0 + 0.169, 0.003);
    onDeck(z, paintedLight(s, 'pool', 1.6, 1.3, 0xffb060, 0.3), x, r.z0 + 0.62, 0, 0.022);
  }
  for (const x of [-28.4, -34.6]) {
    mount(z, L.n, stripLamp(kit, 1.3, f.lensWarm), x, 2.7, { ghost: true, bare: true });
    onWall(z, L.n, paintedLight(s, 'cone', 2, 1.9, 0xffd49a, 0.34), x, 1.74, 0.07);
  }
  kit.fixtures.push(
    { zone: r.id, x: -28.4, y: 2.6, z: 29.6, color: 0xffd9a6, intensity: 3.4, distance: 7 },
    { zone: r.id, x: -34.4, y: 2.6, z: 29.8, color: 0xffd9a6, intensity: 3.4, distance: 7 },
    { zone: r.id, x: -37.7, y: 2.4, z: 30.2, color: 0xffcf90, intensity: 4, distance: 5.5, keep: 3 },
  );
  await z.kit.pause();
  // Along that wall: somewhere to sit and pull boots on, the laundry, a plant doing better than expected.
  const benchSeat = new THREE.Group();
  slab(benchSeat, 1.7, 0.07, 0.38, runner[0], 0, 0.45, 0, 0.025);
  slab(benchSeat, 1.66, 0.05, 0.34, f.composite, 0, 0.4, 0, 0.012);
  for (const x of [-0.72, 0.72]) slab(benchSeat, 0.06, 0.38, 0.32, f.steelDark, x, 0.19, 0, 0.012);
  slab(benchSeat, 1.4, 0.02, 0.28, f.steelDark, 0, 0.12, 0, 0.006);
  for (const [x, mat] of [[-0.42, f.compositeDark], [-0.28, f.compositeDark], [0.3, f.navy], [0.44, f.navy]] as const) slab(benchSeat, 0.1, 0.1, 0.26, mat, x, 0.18, 0.02, 0.03);
  mount(z, L.n, benchSeat, -31.4, 0, { out: 0.24 });
  const laundry = bin(kit, f.clothSand, f.steelDark);
  slab(laundry, 0.2, 0.1, 0.16, f.clothBlue, 0.02, 0.7, 0.02, 0.04).rotation.y = 0.4;
  stand(z, laundry, -33.0, 28.45, 0);
  stand(z, plant(kit, 1.05, 0x1f, f.teal), -36.1, 28.5, 0.6);

  await z.kit.pause();
  // ---- the end of it: the ship's crest, lit from under and over.
  const crest = new THREE.Group();
  block(crest, new THREE.CylinderGeometry(1.0, 1.0, 0.06, 40).rotateX(Math.PI / 2), f.steelDark, 0, 0, 0.05);
  block(crest, new THREE.TorusGeometry(0.98, 0.035, 8, 44), f.brass, 0, 0, 0.08);
  const face = print(s, 'crew:crest', 1.86, 1.86, 256, paintCrest);
  round(face, 40);
  face.position.z = 0.0825;
  crest.add(face);
  mount(z, L.w, crest, 30.2, 1.95, { ghost: true, bare: true });
  wallPanels(z, L.w, r.z0 + 0.3, front - 0.05, 0.12, 3.5, plate(kit, 0.8, 0.9, 1.0, true), 1.2, 0.04);
  wash(z, L.w, 30.2, 1.95, 3.7, 3.6, 0xffc27a, 0.42, 0.06);
  await z.kit.pause();
  for (const y of [0.62, 3.28]) {
    slab(group, 0.12, 0.06, 1.5, f.steelDark, r.x0 + 0.18, y, 30.2, 0.014);
    slab(group, 0.07, 0.014, 1.4, f.lensWarm, r.x0 + 0.185, y + (y < 1 ? 0.034 : -0.034), 30.2, 0.003);
  }
  const words = lettering(s, t('crew.crest'), 0.09, { opacity: 0.85 });
  onWall(z, L.w, words, 30.2, 0.84, 0.07);

  await z.kit.pause();
  // ---- the three cabins.
  const doors: { pivot: THREE.Vector3; open: number; to: number }[] = [];
  const mid = (front + back) / 2;
  const deep = back - front;
  for (const [i, who] of OWNERS.entries()) {
    const cx = CABINS.x[i];
    const half = CABINS.width / 2;
    // The party walls, and the front round the opening.
    if (i < OWNERS.length - 1) {
      block(group, chamferBox(0.12, H, deep, 0.01), f.greyDark, cx - half, H / 2, mid);
      solid(z, cx - half - 0.06, front, cx - half + 0.06, r.z1, H);
    }
    for (const side of [-1, 1]) {
      const a = cx + (side * GAP) / 2;
      const b = cx + side * (half - (i === (side < 0 ? OWNERS.length - 1 : 0) ? 0.1 : 0.06));
      const w = Math.abs(b - a);
      slab(group, w, H, 0.12, f.greyDark, (a + b) / 2, H / 2, front, 0.01);
      slab(group, w - 0.12, 1.75, 0.025, FRONTS[who], (a + b) / 2, 1.95, front - 0.07, 0.008);
      slab(group, w - 0.12, 0.86, 0.025, f.steelDark, (a + b) / 2, 0.55, front - 0.07, 0.008);
      solid(z, Math.min(a, b), front - 0.07, Math.max(a, b), front + 0.07, H);
      slab(group, 0.09, 2.5, 0.2, f.steelDark, a - side * 0.02, 1.25, front, 0.016);
      slab(group, 0.016, 2.2, 0.012, f.amber, a - side * 0.02, 1.2, front - 0.106, 0.003);
    }
    slab(group, GAP + 0.12, H - 2.5, 0.12, f.greyDark, cx, (H + 2.5) / 2, front, 0.01);
    slab(group, GAP + 0.14, 0.1, 0.22, f.steelDark, cx, 2.5, front, 0.016);
    // Whose it is.
    const plateW = 1.5;
    slab(group, plateW, 0.24, 0.05, f.black, cx, 2.76, front - 0.08, 0.012);
    const name = lettering(s, t(`staff.photo.${who}`), 0.1, { opacity: 0.9 });
    name.rotation.y = Math.PI;
    name.position.set(cx, 2.76, front - 0.1065);
    group.add(name);
    const number = lettering(s, String(i + 1), 0.34, { color: 0xe0a63a, opacity: 0.75, px: 60 });
    number.rotation.y = Math.PI;
    number.position.set(cx + GAP / 2 + 0.62, 2.2, front - 0.0835);
    group.add(number);
    // A curtain on a rail inside the opening, pushed to one side.
    const curtain = [f.clothRust, f.clothBlue, f.clothSand][i];
    block(group, bar(V(cx - GAP / 2, 2.4, front + 0.13), V(cx + GAP / 2, 2.4, front + 0.13), 0.014, 8), f.steel, 0, 0, 0);
    block(group, hangingCloth(V(cx - GAP / 2 + 0.02, 0, front + 0.15), V(cx - GAP / 2 + 0.4, 0, front + 0.15), 2.38, 0.12, 5, 0.05), curtain, 0, 0, 0);
    await z.kit.pause();
    cabin(z, who, cx, front + 0.06, back, wall, curtain);
    doors.push({ pivot: V(cx - half + 0.24, 0, front + 0.64), open: 0, to: 0 });
  }

  await z.kit.pause();
  // ---- the lockers' doors: one shape, three of them, each on its own hinge.
  const { material } = fusedMaterial();
  const leaf = new THREE.InstancedMesh(lockerDoor(z), material, OWNERS.length);
  leaf.name = 'locker-doors';
  leaf.frustumCulled = false;
  group.add(leaf);
  kit.noMerge.add(leaf);
  kit.animated.add(material);
  const pose = () => {
    doors.forEach((d, i) => leaf.setMatrixAt(i, _m.makeRotationY(Math.PI / 2 - ease.standard(d.open) * 1.85).setPosition(d.pivot)));
    leaf.instanceMatrix.needsUpdate = true;
  };
  pose();
  z.ticks.push((dt) => {
    let moved = false;
    for (const d of doors) {
      if (d.open === d.to) continue;
      d.open = motion.reduced ? d.to : THREE.MathUtils.clamp(d.open + Math.sign(d.to - d.open) * (dt / 0.6), 0, 1);
      moved = true;
    }
    if (moved) pose();
  });

  OWNERS.forEach((who, i) => {
    const d = doors[i];
    use(z, `crew-locker-${who}`, V(d.pivot.x + 0.1, 1.05, d.pivot.z + 0.28), [0.55, 1.9, 0.62], {
      prompt: 'prompt.crew.locker',
      range: 2.1,
      press: () => {
        d.to = d.to ? 0 : 1;
        ShipSounds.locker(d.to === 1);
      },
    });
  });
  const desk = deskOf(1);
  use(z, 'crew-letter', V(desk.x - 0.1, 0.82, desk.z + 0.12), [0.34, 0.16, 0.42], { prompt: 'prompt.crew.letter', range: 2, settle: seat(desk.x - 0.27, desk.z + 0.12, 1.12, -Math.PI / 2, [desk.x - 0.75, desk.z + 0.1], { pitch: -1.02, reach: 0.4 }) });
  use(z, 'crew-bunk', V(CABINS.x[2] + 0.2, 0.65, back - 0.6), [1.9, 0.7, 0.95], { prompt: 'prompt.crew.bunk', range: 2.3, lines: ['orion.crew.bunk'], settle: seat(CABINS.x[2] + 0.2, back - 0.82, 1.16, 0, [CABINS.x[2] + 0.2, back - 1.52], { reach: 2.2 }) });
}

const _m = new THREE.Matrix4();
/** How far the lining stands off the hull behind the bunks. */
const LINING = 0.125;
const WAINSCOT = [finish(0x6f5038, 0.76), finish(0x7a5a40, 0.74), finish(0x674a33, 0.78)];
const BOARDS = [finish(0x5b4634, 0.76), finish(0x66503c, 0.74), finish(0x524030, 0.78), finish(0x6d5641, 0.75)];

/** The middle of a cabin's fold-down desk, against its starboard wall. */
const deskOf = (i: number) => ({ x: CABINS.x[i] + CABINS.width / 2 - 0.36, z: CABINS.front + 1.45 });

/** Each cabin's front in its own quiet colour. */
const FRONTS: Record<Owner, THREE.MeshStandardMaterial> = { carrow: finish(0x9a5f3c, 0.8), mbeki: finish(0x46749c, 0.8), lead: finish(0x6b7f63, 0.8) };

/** Cuts a square print to a circle, `n` sided. */
function round(mesh: THREE.Mesh, n: number): void {
  const old = mesh.geometry;
  old.computeBoundingBox();
  const R = old.boundingBox!.max.x;
  const uv = old.getAttribute('uv') as THREE.BufferAttribute;
  let [u0, v0, u1, v1] = [1, 1, 0, 0];
  for (let i = 0; i < uv.count; i++) {
    u0 = Math.min(u0, uv.getX(i));
    u1 = Math.max(u1, uv.getX(i));
    v0 = Math.min(v0, uv.getY(i));
    v1 = Math.max(v1, uv.getY(i));
  }
  const geo = new THREE.CircleGeometry(R, n);
  const next = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < next.count; i++) next.setXY(i, u0 + next.getX(i) * (u1 - u0), v0 + next.getY(i) * (v1 - v0));
  mesh.geometry = geo;
}

function lockerDoor(z: ZoneBuild): THREE.BufferGeometry {
  const { f } = z.kit;
  const a = new Fused();
  const W = 0.56;
  a.add(chamferBox(W, 1.86, 0.024, 0.008), f.grey, W / 2, 1.04, 0);
  a.add(chamferBox(W - 0.1, 1.66, 0.01, 0.004), f.greyDark, W / 2, 1.04, 0.014);
  for (let i = 0; i < 4; i++) a.add(new THREE.BoxGeometry(0.3, 0.014, 0.008), f.black, W / 2, 1.74 - i * 0.04, 0.021);
  a.add(chamferBox(0.022, 0.2, 0.03, 0.005), f.bright, W - 0.07, 1.06, 0.03);
  a.add(new THREE.BoxGeometry(0.16, 0.05, 0.004), f.paper, W / 2, 1.5, 0.0205);
  // Inside: a mirror, and a strip of tape.
  a.add(new THREE.BoxGeometry(0.2, 0.28, 0.006), f.bright, W / 2, 1.5, -0.015);
  a.add(new THREE.BoxGeometry(0.12, 0.09, 0.004), f.amber, W / 2 + 0.02, 1.16, -0.014);
  return a.geometry();
}

/** One cabin: `cx` its middle, from `z0` at the opening to `z1` at the bunk's wall. */
function cabin(z: ZoneBuild, who: Owner, cx: number, z0: number, z1: number, wall: THREE.MeshStandardMaterial, accent: THREE.MeshStandardMaterial): void {
  const { group: g, kit, zone: r } = z;
  const { f, s } = kit;
  const half = CABINS.width / 2;
  const own = OWNERS.indexOf(who);
  const L = wallLines(r);
  const west = cx - half + (own === 2 ? 0.1 : 0.06);
  const east = cx + half - (own === 0 ? 0.1 : 0.06);
  // Lining on three sides, a mat, a lamp in the ceiling.
  // Painted board above, tongued boards below; deep enough on the bunk's wall to bury the hull's own ribs.
  wallPanels(z, L.s, west + 0.04, east - 0.04, 1.12, 3.3, wall, 1.1, LINING);
  const boards = Math.round((east - west) / 0.31);
  for (let i = 0; i < boards; i++) wallRun(z, L.s, west + ((east - west) * i) / boards + 0.005, west + ((east - west) * (i + 1)) / boards - 0.005, 0.58, 0.96, LINING, WAINSCOT[(i * 5) % WAINSCOT.length], 0.006);
  wallRun(z, L.s, west, east, 1.08, 0.06, LINING + 0.03, f.compositeDark);
  wallRun(z, L.s, west, east, 3.34, 0.06, LINING + 0.02, f.compositeDark);
  for (const [x, side] of [[west, 1], [east, -1]] as const) {
    const deep = z1 - z0 - 0.06;
    const mid = (z0 + z1) / 2;
    for (let i = 0; i < 3; i++) slab(g, 0.024, 2.16, deep / 3 - 0.02, wall, x + side * 0.012, 2.21, mid - deep / 2 + (deep * (i + 0.5)) / 3, 0.007);
    const n = Math.round(deep / 0.31);
    for (let i = 0; i < n; i++) slab(g, 0.03, 0.96, deep / n - 0.01, WAINSCOT[(i * 3 + own) % WAINSCOT.length], x + side * 0.015, 0.58, mid - deep / 2 + (deep * (i + 0.5)) / n, 0.006);
    slab(g, 0.06, 0.06, deep, f.compositeDark, x + side * 0.03, 1.08, mid, 0.008);
    slab(g, 0.05, 0.06, deep, f.compositeDark, x + side * 0.025, 3.34, mid, 0.008);
    slab(g, 0.05, 0.12, deep, f.compositeDark, x + side * 0.025, 0.06, mid, 0.008);
  }
  planks(z, west, z0 - 0.12, east, z1, BOARDS, 0x3d + own * 7, 0.24, 1.9);
  slab(g, 1.7, 0.014, 1.1, accent, cx + 0.1, 0.012, z0 + 1.75, 0.004);
  slab(g, 1.5, 0.004, 0.9, f.clothSand, cx + 0.1, 0.0205, z0 + 1.75, 0.001);
  slab(g, 1.4, 0.005, 0.8, accent, cx + 0.1, 0.0215, z0 + 1.75, 0.001);

  // ---- the bunk along the back wall, its head to port: drawers under, a shelf and a lamp over.
  const made = who === 'lead';
  const bunk = new THREE.Group();
  slab(bunk, 2.12, 0.36, 0.94, f.steelDark, 0, 0.2, 0, 0.03);
  for (const x of [-0.68, 0, 0.68]) {
    slab(bunk, 0.64, 0.24, 0.02, f.grey, x, 0.2, 0.475, 0.01);
    slab(bunk, 0.2, 0.018, 0.03, f.brass, x, 0.25, 0.495, 0.005);
  }
  slab(bunk, 2.02, 0.16, 0.86, f.pillow, 0, 0.45, 0, 0.05);
  slab(bunk, 0.05, 0.42, 0.94, f.steelDark, -1.05, 0.52, 0, 0.014);
  slab(bunk, 0.05, 0.3, 0.94, f.steelDark, 1.05, 0.46, 0, 0.014);
  const pillow = slab(bunk, 0.36, 0.12, 0.56, f.pillow, -0.78, 0.585, made ? 0 : 0.04, 0.05);
  if (made) {
    // Nobody has been in it: sheet tight, blanket squared off across the foot.
    slab(bunk, 1.98, 0.03, 0.88, accent, 0.02, 0.53, 0, 0.012);
    slab(bunk, 0.24, 0.034, 0.88, f.pillow, -0.44, 0.534, 0, 0.012);
    for (let i = 0; i < 3; i++) slab(bunk, 0.46, 0.045, 0.7, f.olive, 0.68, 0.57 + i * 0.046, 0, 0.018);
  } else {
    pillow.rotation.y = 0.2;
    // Slept in, and got out of.
    slab(bunk, 1.2, 0.07, 0.84, accent, 0.36, 0.555, 0.02, 0.03).rotation.y = -0.04;
    slab(bunk, 0.7, 0.08, 0.66, accent, 0.16, 0.6, -0.06, 0.035).rotation.set(0.05, 0.24, -0.04);
    slab(bunk, 0.34, 0.09, 0.5, accent, -0.22, 0.6, 0.1, 0.04).rotation.set(0.1, -0.3, 0.1);
  }
  stand(z, bunk, cx, z1 - 0.62, Math.PI);
  const shelf = wallShelf(kit, 1.5, 0.22);
  mount(z, L.s, shelf, cx + 0.1, 1.72, { ghost: true, bare: true, out: LINING });
  // The reading lamp, over the pillow: warm, and on.
  const lx = cx + 0.74;
  z1 -= 0.1;
  slab(g, 0.12, 0.09, 0.05, f.black, lx, 1.4, z1 - 0.07, 0.012);
  rod(g, V(lx, 1.4, z1 - 0.09), V(lx - 0.1, 1.44, z1 - 0.32), 0.009, f.brass, 6);
  drumOf(g, 0.05, 0.09, f.steelDark, lx - 0.11, 1.41, z1 - 0.34, 14, 0.03).rotation.set(-0.35, 0, 0.12);
  drumOf(g, 0.042, 0.012, f.lensWarm, lx - 0.115, 1.363, z1 - 0.355, 12).rotation.set(-0.35, 0, 0.12);
  const spill = paintedLight(s, 'pool', 1.5, 1.0, 0xffc27a, 0.5);
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(lx - 0.25, 0.655, z1 - 0.52);
  g.add(spill);
  onWall(z, L.s, paintedLight(s, 'halo', 1.9, 1.5, 0xffc27a, 0.5), lx - 0.1, 1.3, LINING + 0.012);
  onDeck(z, paintedLight(s, 'pool', 3.4, 2.9, 0xffc58a, 0.36), cx, z0 + 1.7, 0, 0.0265);
  kit.fixtures.push({ zone: r.id, x: cx + 0.35, y: 2.15, z: z0 + 2.0, color: 0xffcf98, intensity: 6, distance: 5.2, keep: 1.2 });

  // ---- the locker, in the port forward corner. Its door is crewQuarters' own.
  const lz = z0 + 0.28;
  const lockerX = west + 0.27;
  slab(g, 0.02, 1.94, 0.6, f.greyDark, west + 0.02, 1.03, lz + 0.3, 0.004);
  for (const dz of [-0.0, 0.6]) slab(g, 0.5, 1.94, 0.025, f.greyDark, lockerX, 1.03, lz + dz, 0.006);
  for (const y of [0.05, 1.99]) slab(g, 0.52, 0.06, 0.64, f.steelDark, lockerX, y, lz + 0.3, 0.012);
  slab(g, 0.46, 0.02, 0.56, f.steelDark, lockerX, 1.62, lz + 0.3, 0.004);
  block(g, bar(V(lockerX, 1.56, lz + 0.03), V(lockerX, 1.56, lz + 0.57), 0.011, 8), f.bright, 0, 0, 0);
  for (const [i, mat] of [accent, f.navy, f.clothGrey].entries()) slab(g, 0.34, 0.86 - i * 0.07, 0.1, mat, lockerX, 1.1 + i * 0.03, lz + 0.14 + i * 0.13, 0.035);
  for (const dz of [0.42, 0.52]) slab(g, 0.27, 0.12, 0.09, f.compositeDark, lockerX, 0.15, lz + dz, 0.03);
  if (who === 'carrow') {
    // Ear defenders, and a tin of coffee.
    block(g, new THREE.TorusGeometry(0.085, 0.012, 6, 14, Math.PI), f.black, lockerX, 1.7, lz + 0.2);
    for (const dx of [-0.085, 0.085]) drumOf(g, 0.045, 0.045, f.amber, lockerX + dx, 1.69, lz + 0.2, 12).rotation.z = Math.PI / 2;
    drumOf(g, 0.055, 0.14, f.red, lockerX - 0.05, 1.7, lz + 0.44, 14);
  } else if (who === 'mbeki') {
    // A flight helmet, its visor up.
    const helm = block(g, new THREE.SphereGeometry(0.13, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), f.enamel, lockerX, 1.74, lz + 0.26);
    helm.scale.set(1.1, 1, 1);
    slab(g, 0.02, 0.07, 0.2, f.black, lockerX + 0.135, 1.72, lz + 0.26, 0.008);
    slab(g, 0.2, 0.02, 0.03, f.amber, lockerX, 1.855, lz + 0.26, 0.006);
  } else {
    // Sample tubes in a case.
    slab(g, 0.24, 0.1, 0.3, f.olive, lockerX, 1.69, lz + 0.26, 0.014);
    for (let i = 0; i < 4; i++) drumOf(g, 0.016, 0.1, f.enamel, lockerX, 1.78, lz + 0.16 + i * 0.066, 8);
  }
  solid(z, r.x0 > west - 0.3 ? r.x0 : west - 0.08, z0 - 0.1, west + 0.56, lz + 0.64, 2.05);
  z.props.push({ x0: west, x1: west + 0.54, y0: 0, y1: 2, z0: lz, z1: lz + 0.6 });

  // ---- the desk, let down on its chains from the starboard wall, and a stool.
  const { x: dx, z: dz } = deskOf(own);
  slab(g, 0.6, 0.035, 1.05, f.composite, dx, 0.745, dz, 0.012);
  slab(g, 0.02, 0.05, 1.05, f.brass, dx - 0.305, 0.745, dz, 0.005);
  for (const side of [-1, 1]) {
    rod(g, V(dx - 0.27, 0.76, dz + side * 0.49), V(east - 0.02, 1.2, dz + side * 0.49), 0.007, f.bright, 5);
    slab(g, 0.03, 0.09, 0.05, f.steelDark, east - 0.02, 1.2, dz + side * 0.49, 0.008);
  }
  solid(z, dx - 0.3, dz - 0.53, east + 0.1, dz + 0.53, 1.0);
  z.props.push({ x0: dx - 0.3, x1: east, y0: 0.7, y1: 1.2, z0: dz - 0.53, z1: dz + 0.53 });
  stand(z, stool(kit, accent, 0.46), dx - 0.72, dz - 0.62, 0);
  // Pinned over it, on this wall: what each of them looks at.
  const hang = (thing: THREE.Object3D, y: number, zz: number, lean = 0) => {
    thing.position.set(east - 0.03, y, zz);
    thing.rotation.set(0, -Math.PI / 2, lean, 'YXZ');
    g.add(thing);
  };
  const lay = (thing: THREE.Object3D, ox: number, oz: number, ry = 0) => {
    thing.position.set(dx + ox, 0.7635, dz + oz);
    thing.rotation.y = ry;
    g.add(thing);
  };
  const top = (thing: THREE.Object3D, ox: number) => {
    // On the shelf over the bunk.
    thing.position.set(cx + 0.1 + ox, 1.724, z1 - 0.14);
    thing.rotation.y += Math.PI;
    g.add(thing);
  };
  if (who === 'carrow') {
    // Two people's cabin: a line of amber tape down the deck and up the wall, and on the far side of it everything squared away.
    slab(g, 0.05, 0.003, z1 - z0 - 0.2, f.amber, cx - 0.5, 0.0245, (z0 + z1) / 2, 0.001);
    slab(g, 0.05, 2.1, 0.004, f.amber, cx - 0.5, 2.18, z1 - LINING - 0.012, 0.001);
    slab(g, 0.4, 0.06, 0.3, f.teal, west + 0.5, 0.05, z1 - 1.5, 0.02);
    const neat = bookRow(kit, 0.34, 0x77, 0.21);
    neat.position.set(west + 0.5, 0.085, z1 - 1.5);
    neat.rotation.y = Math.PI / 2;
    g.add(neat);
    hang(print(s, 'crew:engine', 1.05, 0.66, 260, paintEngine), 1.72, dz + 0.08, 0.012);
    hang(print(s, 'crew:engine2', 0.44, 0.52, 120, paintGears), 1.62, dz + 0.98, -0.05);
    for (const [y, zz] of [[2.02, dz - 0.4], [2.04, dz + 0.56], [1.42, dz - 0.4], [1.41, dz + 0.55]] as const) slab(g, 0.004, 0.05, 0.13, f.amber, east - 0.033, y, zz, 0.001).rotation.x = 0.5;
    // The tool roll, open, every pocket full; and three rolls of the amber tape that holds this ship together.
    const roll = new THREE.Group();
    slab(roll, 0.34, 0.012, 0.62, f.clothSand, 0, 0.006, 0, 0.004);
    slab(roll, 0.14, 0.02, 0.62, f.composite, 0.09, 0.014, 0, 0.006);
    for (let i = 0; i < 8; i++) {
      const zz = -0.26 + i * 0.074;
      block(roll, bar(V(-0.13, 0.024, zz), V(0.1, 0.024, zz), 0.008, 6), i % 3 ? f.bright : f.steel, 0, 0, 0);
      slab(roll, 0.07, 0.026, 0.026, [f.red, f.amber, f.black][i % 3], 0.1, 0.028, zz, 0.008);
    }
    lay(roll, -0.06, -0.12, 0.06);
    for (const [ox, oz, y] of [[0.02, 0.36, 0], [0.03, 0.365, 0.05], [-0.16, 0.4, 0]] as const) {
      const tape = new THREE.Group();
      block(tape, new THREE.TorusGeometry(0.05, 0.024, 8, 20).rotateX(Math.PI / 2), f.amber, 0, y + 0.025, 0);
      lay(tape, ox, oz);
    }
    const cup = mug(f.ceramic);
    lay(cup, 0.16, 0.22, 1);
    top(bookRow(kit, 0.6, 0x31, 0.24), 0.38);
    const cog = new THREE.Group();
    gear(cog, f.brass, 0.1, 10);
    top(cog, -0.1);
    const cog2 = new THREE.Group();
    gear(cog2, f.steel, 0.065, 8);
    top(cog2, -0.32);
    // Overalls on a hook by the bunk.
    slab(g, 0.12, 0.95, 0.36, f.amber, west + 0.08, 1.25, z1 - 1.35, 0.05);
    slab(g, 0.13, 0.12, 0.44, f.amber, west + 0.08, 1.7, z1 - 1.35, 0.04);
    slab(g, 0.13, 0.04, 0.38, f.steelDark, west + 0.082, 1.3, z1 - 1.35, 0.01);
  } else if (who === 'mbeki') {
    // The freighter, framed, and lit; the letter under it.
    const frame = new THREE.Group();
    slab(frame, 1.02, 0.68, 0.04, f.compositeDark, 0, 0, 0.02, 0.012);
    const old = print(s, 'crew:freighter', 0.9, 0.56, 256, paintFreighter);
    old.position.z = 0.0415;
    frame.add(old);
    hang(frame, 1.72, dz + 0.05);
    const lampStrip = stripLamp(kit, 0.6, f.lensWarm);
    hang(lampStrip, 2.16, dz + 0.05);
    const letter = print(s, 'crew:letter', 0.24, 0.312, 300, paintLetter);
    letter.rotation.set(-Math.PI / 2, 0, -Math.PI / 2 + 0.05);
    letter.position.set(dx - 0.09, 0.7675, dz + 0.12);
    g.add(letter);
    block(g, bar(V(dx - 0.05, 0.775, dz - 0.11), V(dx + 0.06, 0.775, dz - 0.18), 0.007, 8), f.navy, 0, 0, 0);
    slab(g, 0.16, 0.004, 0.23, f.paper, dx + 0.15, 0.766, dz - 0.3, 0.001).rotation.y = 0.2;
    const cup = mug(f.clothBlue);
    lay(cup, 0.17, 0.42, 2);
    slab(g, 0.05, 0.16, 0.05, f.brass, dx + 0.18, 0.84, dz - 0.05, 0.012);
    top(bookRow(kit, 0.86, 0x62, 0.23), 0.26);
    top(plant(kit, 0.3, 0x18, f.ceramic), -0.46);
    slab(g, 0.02, 0.32, 0.44, f.navy, west + 0.03, 1.62, z1 - 1.3, 0.006);
    const wings = slab(g, 0.012, 0.07, 0.26, f.brass, west + 0.045, 1.62, z1 - 1.3, 0.004);
    wings.rotation.x = 0.02;
  } else {
    hang(print(s, 'crew:chart', 1.05, 0.7, 256, paintChart), 1.72, dz + 0.05, 0.01);
    hang(print(s, 'crew:chart2', 0.44, 0.54, 120, paintStars), 1.6, dz + 0.96, 0.04);
    // The patch, in a frame of its own, over the bunk's foot.
    const patch = new THREE.Group();
    slab(patch, 0.46, 0.46, 0.03, f.black, 0, 0, 0.015, 0.01);
    const badge = print(s, 'crew:crest', 0.38, 0.38, 256, paintCrest);
    round(badge, 28);
    badge.position.z = 0.0315;
    patch.add(badge);
    mount(z, L.s, patch, cx - 0.98, 1.66, { ghost: true, bare: true, out: LINING });
    // Taped up under the shelf, where they can see it lying down: the stern half of the drawing in the Meridian
    // (away/meridian.ts), and a photograph of the two who drew it.
    const half = print(s, 'crew:drawing', 0.4, 0.3, 260, (g2, w, h) => paintHalfShip(g2, w, h, true));
    half.rotation.z = -0.05;
    onWall(z, L.s, half, cx - 0.02, 1.33, LINING + 0.02);
    const photo = print(s, 'crew:photo', 0.17, 0.21, 120, paintTwo);
    photo.rotation.z = 0.07;
    onWall(z, L.s, photo, cx - 0.38, 1.3, LINING + 0.02);
    for (const [ox, y] of [[-0.2, 1.47], [0.17, 1.48], [-0.38, 1.4]] as const) onWall(z, L.s, slab(new THREE.Group(), 0.09, 0.03, 0.002, f.amber, 0, 0, 0, 0.0005), cx + ox, y, LINING + 0.023);
    // A theodolite on its legs, a drone's case, instruments squared up on the desk.
    const tripod = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      rod(tripod, V(0, 1.0, 0), V(Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32), 0.014, f.amber, 6);
    }
    drumOf(tripod, 0.07, 0.05, f.steelDark, 0, 1.02, 0, 14);
    slab(tripod, 0.12, 0.2, 0.11, f.enamel, 0, 1.15, 0, 0.02);
    drumOf(tripod, 0.045, 0.26, f.black, 0, 1.18, 0.02, 14).rotation.x = Math.PI / 2;
    drumOf(tripod, 0.038, 0.012, f.ledCyan, 0, 1.18, 0.153, 14).rotation.x = Math.PI / 2;
    stand(z, tripod, west + 0.46, z1 - 1.5, 0.9, { bare: true });
    const pad = new THREE.Group();
    slab(pad, 0.2, 0.014, 0.28, f.black, 0, 0.007, 0, 0.004);
    slab(pad, 0.17, 0.004, 0.24, f.ledCyan, 0, 0.0155, 0, 0.001);
    lay(pad, -0.04, -0.14);
    for (let i = 0; i < 3; i++) block(g, bar(V(dx + 0.12, 0.772, dz + 0.12 + i * 0.035), V(dx - 0.06, 0.772, dz + 0.12 + i * 0.035), 0.006, 6), [f.wire.R, f.wire.B, f.black][i], 0, 0, 0);
    const compass = new THREE.Group();
    drumOf(compass, 0.05, 0.018, f.brass, 0, 0.009, 0, 18);
    drumOf(compass, 0.042, 0.004, f.paper, 0, 0.019, 0, 18);
    lay(compass, 0.13, -0.38);
    top(bookRow(kit, 0.7, 0x95, 0.23), 0.34);
    for (const [ox, rad, mat] of [[-0.16, 0.055, f.composite], [-0.3, 0.04, f.heat[1]], [-0.42, 0.048, f.clothSand]] as const) {
      const rock = new THREE.Group();
      block(rock, new THREE.IcosahedronGeometry(rad, 0), mat, 0, rad * 0.8, 0);
      top(rock, ox);
    }
  }
}

/** A spare gear standing on its edge. */
function gear(g: THREE.Object3D, mat: THREE.Material, rad: number, teeth: number): void {
  block(g, new THREE.CylinderGeometry(rad, rad, 0.03, 20).rotateX(Math.PI / 2), mat, 0, rad * 1.15, 0);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    slab(g, rad * 0.32, rad * 0.32, 0.03, mat, Math.cos(a) * rad * 1.05, rad * 1.15 + Math.sin(a) * rad * 1.05, 0, 0.004).rotation.z = a;
  }
}

// ------------------------------------------------------------------------------------ paper

/** The ship's crest: a small bird on the wing over the curve of a world, and the star it steers by. */
function paintCrest(g: CanvasRenderingContext2D, w: number, h: number): void {
  const c = w / 2;
  g.fillStyle = '#13212e';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#c99a45';
  g.lineWidth = w * 0.018;
  g.beginPath();
  g.arc(c, c, c * 0.93, 0, Math.PI * 2);
  g.stroke();
  // The world's edge, and two orbits.
  g.fillStyle = '#2c5a6c';
  g.beginPath();
  g.arc(c, h * 1.24, w * 0.62, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(160,210,225,0.55)';
  g.lineWidth = w * 0.008;
  for (const k of [0.7, 0.8]) {
    g.beginPath();
    g.arc(c, h * 1.24, w * k, Math.PI * 1.12, Math.PI * 1.88);
    g.stroke();
  }
  // The bird: a round body, a short cocked tail, one wing up.
  g.fillStyle = '#e9dcc0';
  g.beginPath();
  g.ellipse(c - w * 0.02, h * 0.47, w * 0.135, h * 0.105, -0.3, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(c + w * 0.105, h * 0.375, w * 0.068, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(c + w * 0.16, h * 0.36);
  g.lineTo(c + w * 0.245, h * 0.345);
  g.lineTo(c + w * 0.165, h * 0.395);
  g.fill();
  g.beginPath();
  g.moveTo(c - w * 0.12, h * 0.46);
  g.lineTo(c - w * 0.27, h * 0.3);
  g.lineTo(c - w * 0.22, h * 0.29);
  g.lineTo(c - w * 0.06, h * 0.4);
  g.fill();
  g.fillStyle = '#c99a45';
  g.beginPath();
  g.moveTo(c + w * 0.05, h * 0.45);
  g.quadraticCurveTo(c - w * 0.05, h * 0.16, c - w * 0.2, h * 0.15);
  g.quadraticCurveTo(c - w * 0.13, h * 0.34, c - w * 0.08, h * 0.5);
  g.fill();
  g.fillStyle = '#13212e';
  g.beginPath();
  g.arc(c + w * 0.122, h * 0.36, w * 0.012, 0, Math.PI * 2);
  g.fill();
  // The star.
  g.fillStyle = '#fff0c8';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 ? w * 0.018 : w * 0.07;
    if (i) g.lineTo(c + w * 0.24 + Math.cos(a) * rad, h * 0.21 + Math.sin(a) * rad);
    else g.moveTo(c + w * 0.24 + Math.cos(a) * rad, h * 0.21 + Math.sin(a) * rad);
  }
  g.fill();
}

const blueprint = (g: CanvasRenderingContext2D, w: number, h: number) => {
  g.fillStyle = '#23486e';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(210,230,250,0.14)';
  g.lineWidth = 1;
  for (let x = 0; x < w; x += 12) g.strokeRect(x + 0.5, 0, 0.01, h);
  for (let y = 0; y < h; y += 12) g.strokeRect(0, y + 0.5, w, 0.01);
  g.strokeStyle = '#dcecfa';
  g.fillStyle = '#dcecfa';
  g.lineWidth = 1.5;
  g.strokeRect(5, 5, w - 10, h - 10);
};

/** The drive in section, as the engine rooms have it, with notes in another hand. */
function paintEngine(g: CanvasRenderingContext2D, w: number, h: number): void {
  blueprint(g, w, h);
  const y = h * 0.54;
  g.beginPath();
  g.moveTo(w * 0.08, y - 22);
  g.lineTo(w * 0.2, y - 30);
  g.lineTo(w * 0.2, y + 30);
  g.lineTo(w * 0.08, y + 22);
  g.closePath();
  g.rect(w * 0.2, y - 34, w * 0.32, 68);
  g.rect(w * 0.52, y - 40, w * 0.24, 80);
  g.moveTo(w * 0.76, y - 30);
  g.lineTo(w * 0.92, y - 40);
  g.lineTo(w * 0.92, y + 40);
  g.lineTo(w * 0.76, y + 30);
  g.stroke();
  for (let i = 0; i < 4; i++) {
    g.strokeRect(w * (0.225 + i * 0.074), y - 62, w * 0.045, 30 - (i % 2) * 7);
    g.beginPath();
    g.moveTo(w * (0.247 + i * 0.074), y - 34);
    g.lineTo(w * (0.247 + i * 0.074), y - 12);
    g.stroke();
  }
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.ellipse(w * (0.55 + i * 0.045), y, 5, 46, 0, 0, Math.PI * 2);
    g.stroke();
  }
  g.setLineDash([5, 4]);
  g.beginPath();
  g.moveTo(w * 0.05, y);
  g.lineTo(w * 0.95, y);
  g.stroke();
  g.setLineDash([]);
  g.font = '700 15px Rajdhani, sans-serif';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillText(t('crew.engine'), 12, 18);
  g.strokeStyle = '#e8b04a';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(w * 0.4, y - 48, 22, 20, 0.2, 0, Math.PI * 2);
  g.moveTo(w * 0.47, y - 60);
  g.lineTo(w * 0.6, h * 0.12);
  g.stroke();
  g.fillStyle = '#e8b04a';
  for (const [x, yy, len] of [[0.61, 0.1, 62], [0.61, 0.16, 44]] as const) g.fillRect(w * x, h * yy, len, 2.5);
}

function paintGears(g: CanvasRenderingContext2D, w: number, h: number): void {
  blueprint(g, w, h);
  for (const [x, y, rad, n] of [[0.42, 0.38, 26, 12], [0.7, 0.66, 17, 9]] as const) {
    g.beginPath();
    for (let i = 0; i <= n * 4; i++) {
      const a = (i / (n * 4)) * Math.PI * 2;
      const k = i % 4 < 2 ? rad : rad * 0.82;
      if (i) g.lineTo(w * x + Math.cos(a) * k, h * y + Math.sin(a) * k);
      else g.moveTo(w * x + k, h * y);
    }
    g.stroke();
    g.beginPath();
    g.arc(w * x, h * y, rad * 0.3, 0, Math.PI * 2);
    g.stroke();
  }
}

/** An old freighter against a dock's lights: long, plain, twenty years of somebody's life. */
function paintFreighter(g: CanvasRenderingContext2D, w: number, h: number): void {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#2b2335');
  sky.addColorStop(0.62, '#86583f');
  sky.addColorStop(1, '#3c2a26');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#f0c27a';
  g.beginPath();
  g.arc(w * 0.76, h * 0.5, h * 0.17, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1b1719';
  g.fillRect(0, h * 0.78, w, h * 0.22);
  // The hull: a run of holds between a blunt bow and the drive block.
  g.fillStyle = '#241f24';
  g.beginPath();
  g.moveTo(w * 0.1, h * 0.55);
  g.lineTo(w * 0.17, h * 0.44);
  g.lineTo(w * 0.27, h * 0.43);
  g.lineTo(w * 0.29, h * 0.3);
  g.lineTo(w * 0.37, h * 0.3);
  g.lineTo(w * 0.38, h * 0.43);
  g.lineTo(w * 0.8, h * 0.44);
  g.lineTo(w * 0.9, h * 0.38);
  g.lineTo(w * 0.9, h * 0.68);
  g.lineTo(w * 0.8, h * 0.64);
  g.lineTo(w * 0.15, h * 0.66);
  g.closePath();
  g.fill();
  g.fillStyle = '#39302f';
  for (let i = 0; i < 6; i++) g.fillRect(w * (0.4 + i * 0.064), h * 0.47, w * 0.055, h * 0.14);
  g.fillStyle = '#f3cf8a';
  for (let i = 0; i < 5; i++) g.fillRect(w * (0.3 + i * 0.013), h * 0.335, 2, 3);
  for (let i = 0; i < 14; i++) g.fillRect(w * (0.05 + i * 0.07), h * (0.83 + (i % 3) * 0.03), 2, 2);
  g.fillStyle = 'rgba(240,226,196,0.92)';
  g.font = '700 13px Rajdhani, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t('crew.freighter'), w / 2, h * 0.94);
}

/** Mbeki's letter, in Mbeki's hand. */
function paintLetter(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#e8e0cb';
  g.fillRect(0, 0, w, h);
  // Folded in three, once, and small.
  g.fillStyle = 'rgba(90,70,40,0.13)';
  for (const y of [0.335, 0.67]) g.fillRect(0, h * y, w, 2);
  g.fillRect(w * 0.5, 0, 1.5, h);
  const ink = '#22304c';
  const left = 20;
  const px = 17;
  const pitch = 23;
  let y = 38;
  let seed = 71;
  const write = (words: string) => {
    let line = '';
    g.font = `italic 400 ${px}px 'Atkinson Hyperlegible', 'Segoe Print', cursive`;
    for (const word of [...words.split(' '), null]) {
      const next = word === null ? '' : line ? `${line} ${word}` : word;
      if (word === null || g.measureText(next).width > w - left * 2 - 6) {
        handwritten(g, line, left, y, px, ink, (seed += 13));
        y += pitch;
        line = word ?? '';
      } else line = next;
    }
  };
  write(t('crew.letter.to'));
  y += 6;
  for (const line of t('log.letter.body').replace(/^[^:]*: /, '').split('. ')) {
    write(line.endsWith('.') ? line : `${line}.`);
    y += 4;
  }
  y += 14;
  handwritten(g, t('crew.letter.from'), w * 0.52, y, px * 1.2, ink, 400);
  // Stamped, by whoever found it.
  g.save();
  g.translate(w * 0.24, h * 0.93);
  g.rotate(-0.09);
  g.strokeStyle = g.fillStyle = 'rgba(166,50,40,0.75)';
  g.lineWidth = 2.5;
  g.strokeRect(-48, -14, 96, 26);
  g.font = '700 18px Rajdhani, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t('crew.letter.unsent'), 0, 0);
  g.restore();
}

/** A photograph with a white edge: two children in the last of the sun, one a head taller, an arm round the other. */
function paintTwo(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#efe9dc';
  g.fillRect(0, 0, w, h);
  const [x0, y0, pw, ph] = [w * 0.07, h * 0.06, w * 0.86, h * 0.76];
  const sky = g.createLinearGradient(0, y0, 0, y0 + ph);
  sky.addColorStop(0, '#8fb0c4');
  sky.addColorStop(0.62, '#f3cf97');
  sky.addColorStop(0.63, '#8a7a4c');
  sky.addColorStop(1, '#5f5534');
  g.fillStyle = sky;
  g.fillRect(x0, y0, pw, ph);
  const child = (x: number, tall: number, shirt: string, hair: string) => {
    const foot = y0 + ph * 0.95;
    const r = w * 0.062;
    g.fillStyle = '#3b3f4a';
    g.fillRect(x - r, foot - tall * 0.4, r * 0.85, tall * 0.4);
    g.fillRect(x + r * 0.15, foot - tall * 0.4, r * 0.85, tall * 0.4);
    g.fillStyle = shirt;
    g.fillRect(x - r * 1.25, foot - tall * 0.78, r * 2.5, tall * 0.42);
    g.fillStyle = '#d9a27c';
    g.beginPath();
    g.arc(x, foot - tall * 0.89, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = hair;
    g.beginPath();
    g.arc(x, foot - tall * 0.92, r * 1.08, Math.PI, Math.PI * 2);
    g.fill();
  };
  child(w * 0.39, h * 0.58, '#c9552f', '#3a261b');
  child(w * 0.6, h * 0.46, '#4d86a8', '#4a3020');
  g.strokeStyle = '#c9552f';
  g.lineWidth = w * 0.045;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(w * 0.44, h * 0.4);
  g.lineTo(w * 0.61, h * 0.47);
  g.stroke();
}

function paintChart(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#e2dac4';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(50,70,90,0.35)';
  g.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    g.beginPath();
    g.arc(w * 0.28, h * 1.05, i * 34, -Math.PI, 0);
    g.stroke();
  }
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI + (i / 6) * Math.PI;
    g.beginPath();
    g.moveTo(w * 0.28, h * 1.05);
    g.lineTo(w * 0.28 + Math.cos(a) * 300, h * 1.05 + Math.sin(a) * 300);
    g.stroke();
  }
  const rng = mulberry32(0xc4a7);
  g.fillStyle = '#26323e';
  const pts: [number, number][] = [];
  for (let i = 0; i < 46; i++) {
    const x = rng() * w;
    const y = 22 + rng() * (h - 30);
    const big = rng() > 0.86;
    if (big) pts.push([x, y]);
    g.beginPath();
    g.arc(x, y, big ? 3 : 1.2, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = '#a5372a';
  g.lineWidth = 2;
  g.beginPath();
  pts.sort((a, b) => a[0] - b[0]).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
  g.beginPath();
  g.arc(w * 0.86, h * 0.3, 14, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#a5372a';
  g.font = '700 22px Rajdhani, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('?', w * 0.86, h * 0.31);
  g.fillStyle = '#26323e';
  g.font = '700 14px Rajdhani, sans-serif';
  g.textAlign = 'left';
  g.fillText(t('crew.chart'), 8, 12);
}

function paintStars(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#12202e';
  g.fillRect(0, 0, w, h);
  const rng = mulberry32(0x57a5);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(230,240,255,${0.3 + rng() * 0.7})`;
    const k = rng() > 0.92 ? 2.4 : 1.1;
    g.fillRect(rng() * w, rng() * h, k, k);
  }
  g.strokeStyle = 'rgba(224,166,58,0.85)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(w * 0.2, h * 0.76);
  g.lineTo(w * 0.42, h * 0.52);
  g.lineTo(w * 0.62, h * 0.58);
  g.lineTo(w * 0.78, h * 0.24);
  g.stroke();
}
