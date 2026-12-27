import * as THREE from 'three';
import { SOFA } from '../../interior/shipLayout';
import { buildShell, wallLines } from '../../interior/zoneShell';
import { block, glazed } from '../../interior/zoneKit';
import type { ZoneBuild } from '../../interior/zoneKit';
import { bar, cable, hanging, paintedLight, piping, print } from '../../interior/fittings';
import { bookRow, drumOf, mount, mug, onDeck, onWall, plant, rod, slab, stand, stripLamp, wallShelf } from '../../interior/furniture';
import { mulberry32 } from '../../../core/rng';
import { t } from '../../../content/strings';
import type { StringKey } from '../../../content/strings';
import { V, finish, handwritten, planks, plate, seat, solid, use, wallPanels, wallRun } from './common';

/**
 * The Staff Room (DECISIONS D-58), off the Commons: the one warm room in the ship. A wide sofa with its
 * back to the door looks out through a wide window; round it is what three people keep when they
 * live somewhere for a year. A kettle, too many mugs, a game nobody has finished.
 */
export async function buildStaffRoom(z: ZoneBuild): Promise<void> {
  const { zone: r, kit, group } = z;
  const { f, s } = kit;
  const PANE = { z0: 13.2, z1: 20.8, sill: 0.62, top: 3.3 };
  await buildShell(z, { lamps: false, seams: false, cuts: [{ side: 'e', lo: PANE.z0, hi: PANE.z1 }] });
  glazed(z, r.x1, PANE.z0, r.x1, PANE.z1, PANE.sill, PANE.top, r.height);
  solid(z, r.x1 - 0.12, PANE.z0, r.x1 + 0.4, PANE.z1, r.height);
  const L = wallLines(r);
  const wood = [finish(0x6b4a30, 0.72), finish(0x765337, 0.7), finish(0x62442c, 0.74), finish(0x7d5a3d, 0.7), finish(0x6f4d33, 0.73)];
  const woodDark = finish(0x4a3221, 0.76);
  const cream = finish(0xb8a98c, 0.82);
  const warm = plate(kit, 2.3, 1.75, 1.25);

  await z.kit.pause();
  // ---- boards underfoot, run toward the window, and a wainscot of the same.
  planks(z, r.x0 + 0.5, r.z0 + 0.5, r.x1 - 0.2, r.z1 - 0.5, wood, 0x57af);
  for (const [w, a0, a1] of [[L.n, r.x0 + 0.3, r.x1 - 0.3], [L.s, r.x0 + 0.3, r.x1 - 0.3], [L.w, r.z0 + 0.3, 15.65], [L.w, 18.35, r.z1 - 0.3]] as const) {
    wallPanels(z, w, a0, a1, 1.06, 2.95, warm, 1.5);
    const n = Math.round((a1 - a0) / 0.32);
    for (let i = 0; i < n; i++) wallRun(z, w, a0 + ((a1 - a0) * i) / n + 0.006, a0 + ((a1 - a0) * (i + 1)) / n - 0.006, 0.55, 0.86, 0.035, wood[(i * 7) % wood.length], 0.006);
    wallRun(z, w, a0, a1, 1.02, 0.06, 0.06, woodDark);
    wallRun(z, w, a0, a1, 0.06, 0.12, 0.05, woodDark);
    wallRun(z, w, a0, a1, 3.0, 0.06, 0.05, woodDark);
  }

  // ---- the window: two uprights, a wide sill to lean on, and the rail in front of it.
  const inner = r.x1 - 0.11;
  await z.kit.pause();
  for (const zz of [15.75, 18.25]) slab(group, 0.12, PANE.top - PANE.sill, 0.1, f.steelDark, r.x1 - 0.06, (PANE.top + PANE.sill) / 2, zz, 0.02);
  slab(group, 0.34, 0.06, PANE.z1 - PANE.z0, woodDark, inner - 0.1, PANE.sill + 0.05, 17, 0.016);
  slab(group, 0.08, 0.12, PANE.z1 - PANE.z0, woodDark, inner - 0.02, PANE.top + 0.05, 17, 0.016);
  const rx = inner - 0.62;
  for (const y of [0.98, 0.52]) block(group, bar(V(rx, y, PANE.z0 + 0.2), V(rx, y, PANE.z1 - 0.2), y > 0.9 ? 0.026 : 0.016, 10), y > 0.9 ? f.brass : f.steel, 0, 0, 0);
  for (let i = 0; i <= 5; i++) {
    const zz = PANE.z0 + 0.2 + (i * (PANE.z1 - PANE.z0 - 0.4)) / 5;
    rod(group, V(rx, 0, zz), V(rx, 0.98, zz), 0.02, f.steel, 8);
    drumOf(group, 0.045, 0.02, f.steelDark, rx, 0.01, zz, 10);
  }
  solid(z, rx - 0.06, PANE.z0, r.x1, PANE.z1, 1.1);
  z.props.push({ x0: rx - 0.05, x1: rx + 0.05, y0: 0, y1: 1, z0: PANE.z0 + 0.2, z1: PANE.z1 - 0.2 });
  await z.kit.pause();
  // A string of little lamps looped along the head of it.
  const hooks = Array.from({ length: 7 }, (_, i) => V(inner - 0.05, PANE.top - 0.06, PANE.z0 + 0.15 + (i * (PANE.z1 - PANE.z0 - 0.3)) / 6));
  const swag: THREE.Vector3[] = [];
  for (let i = 0; i < hooks.length - 1; i++) swag.push(...hanging(hooks[i], hooks[i + 1], 0.16, 5).slice(i ? 1 : 0));
  block(group, cable(swag, 0.006, 4, 2), f.black, 0, 0, 0);
  swag.forEach((p, i) => {
    block(group, new THREE.SphereGeometry(0.026, 8, 6), f.lensWarm, p.x, p.y - 0.035, p.z);
    if (i % 5 === 2) {
      const glow = paintedLight(s, 'halo', 1.5, 0.9, 0xffb765, 0.3);
      glow.position.set(p.x - 0.02, p.y - 0.05, p.z);
      glow.rotation.y = -Math.PI / 2;
      group.add(glow);
    }
  });

  await z.kit.pause();
  // ---- the sofa, on a rug, and what is round it.
  const rug = [finish(0x7d3f29, 0.98), finish(0xa88a5c, 0.98), f.navy];
  slab(group, 4.5, 0.014, 5.0, rug[0], 7.1, 0.013, 17, 0.004);
  for (const [w, d, k, y] of [[4.24, 4.74, 1, 0.0165], [4.1, 4.6, 0, 0.0172], [3.3, 3.8, 2, 0.0179], [3.16, 3.66, 0, 0.0186]] as const) slab(group, w, 0.01, d, rug[k], 7.1, y, 17, 0.003);
  for (let i = 0; i < 5; i++) {
    const lozenge = slab(group, 0.46, 0.01, 0.46, rug[i % 2 ? 2 : 1], 7.1, 0.0194 + (i % 2) * 0.0004, 15.6 + i * 0.7, 0.002);
    lozenge.rotation.y = Math.PI / 4;
    const eye = slab(group, 0.2, 0.01, 0.2, rug[0], 7.1, 0.0204, 15.6 + i * 0.7, 0.002);
    eye.rotation.y = Math.PI / 4;
  }
  stand(z, sofa(z, SOFA.length), SOFA.x, SOFA.z, Math.PI / 2);
  const low = lowTable(z, woodDark);
  stand(z, low, 7.72, 17, Math.PI / 2);
  stand(z, armchair(z), 7.65, 14.0, 0.95);
  await z.kit.pause();
  const lamp = new THREE.Group();
  drumOf(lamp, 0.17, 0.03, f.steelDark, 0, 0.015, 0, 18);
  block(lamp, piping([V(0, 0.02, 0), V(0, 1.72, 0), V(0.3, 1.9, 0)], 0.014, 0.3, 8), f.brass, 0, 0, 0);
  drumOf(lamp, 0.2, 0.24, cream, 0.3, 1.78, 0, 18, 0.13);
  drumOf(lamp, 0.17, 0.02, f.lensWarm, 0.3, 1.66, 0, 16);
  stand(z, lamp, 6.62, 13.2, -0.55, { bare: true });
  onDeck(z, paintedLight(s, 'pool', 2.6, 2.6, 0xffb868, 0.4), 7.1, 13.6, 0, 0.024);

  await z.kit.pause();
  // ---- the kitchenette, along the forward wall.
  mount(z, L.n, kitchenette(z, cream, woodDark), 1.05, 0);
  mount(z, L.n, stripLamp(kit, 2.6, f.lensWarm), 1.05, 1.68, { ghost: true, bare: true, out: 0.05 });
  onWall(z, L.n, paintedLight(s, 'cone', 3, 1.1, 0xffc27a, 0.42), 1.05, 1.2, 0.06);

  // ---- the game, left where it was.
  const G = { x: 2.3, z: 19.55 };
  stand(z, gameTable(z, woodDark), G.x, G.z, 0.2);
  stand(z, diner(z, f.clothRust), G.x - 1.05, G.z + 0.15, Math.PI / 2 + 0.2);
  stand(z, diner(z, f.clothBlue), G.x + 0.85, G.z - 0.75, -0.85);
  pendant(z, G.x, G.z, 1.95, cream);
  // Somewhere high to lean with a mug, between the kettle and the sofa.
  const B = { x: 3.45, z: 14.85 };
  stand(z, highTable(z, woodDark), B.x, B.z, 0.5);
  stand(z, barStool(z, f.clothBlue), B.x - 0.72, B.z + 0.2, 1.3);
  stand(z, barStool(z, f.clothRust), B.x + 0.45, B.z + 0.62, 3.7);
  pendant(z, B.x, B.z, 2.0, cream);
  stand(z, sofaBack(z, woodDark, cream), SOFA.x - 0.72, SOFA.z, -Math.PI / 2);
  onDeck(z, paintedLight(s, 'pool', 4.2, 4.2, 0xffb868, 0.34), G.x, G.z, 0, 0.02);
  onDeck(z, paintedLight(s, 'pool', 4.4, 4.4, 0xffb868, 0.36), B.x, B.z, 0, 0.02);
  onDeck(z, paintedLight(s, 'pool', 5.6, 5.6, 0xffb868, 0.2), 7.0, 17, 0, 0.0245);
  kit.fixtures.push(
    { zone: r.id, x: 6.6, y: 2.5, z: 17, color: 0xffc88a, intensity: 5, distance: 8.5, keep: 5 },
    { zone: r.id, x: B.x, y: 2.1, z: B.z, color: 0xffc88a, intensity: 3.4, distance: 6, keep: 1 },
    { zone: r.id, x: G.x, y: 2.0, z: G.z, color: 0xffc27e, intensity: 3.6, distance: 6.5, keep: 1 },
    { zone: r.id, x: 1.1, y: 2.3, z: 13.6, color: 0xffcf95, intensity: 3.6, distance: 6.5, keep: 1 },
    { zone: r.id, x: 7.0, y: 1.75, z: 13.6, color: 0xffb96e, intensity: 2.6, distance: 5 },
  );

  await z.kit.pause();
  // ---- the after wall: whose turn it is, books, a guitar in its case.
  const turns = new THREE.Group();
  slab(turns, 1.6, 1.12, 0.035, f.steel, 0, 0, 0.018, 0.012);
  const board = print(s, 'staff:rota', 1.52, 1.04, 320, paintRota);
  board.position.z = 0.0365;
  turns.add(board);
  slab(turns, 1.3, 0.03, 0.07, f.steel, 0, -0.57, 0.04, 0.008);
  await z.kit.pause();
  for (const [x, mat] of [[-0.3, f.wire.B], [-0.12, f.wire.R], [0.08, f.wire.G]] as const) block(turns, bar(V(x, -0.545, 0.05), V(x + 0.12, -0.545, 0.05), 0.009, 8), mat, 0, 0, 0);
  mount(z, L.s, turns, 0.95, 1.82, { ghost: true, bare: true });
  mount(z, L.s, books(z, woodDark), 4.75, 0);
  guitar(z, 6.55, r.z1 - 0.36);
  stand(z, plant(kit, 1.5, 0x9a, f.clothRust), 10.1, 21.35, 0.4);
  stand(z, plant(kit, 0.95, 0x2b, f.teal), 9.35, 21.5, 1.4);
  onWall(z, L.s, paintedLight(s, 'cone', 3, 2, 0xffc27a, 0.26), 4.75, 2.0, 0.06);

  await z.kit.pause();
  // ---- the crew, by the window.
  const crew = new THREE.Group();
  slab(crew, 1.62, 1.16, 0.05, woodDark, 0, 0, 0.025, 0.016);
  const faces = print(s, 'staff:crew', 1.5, 1.04, 330, paintCrew);
  faces.position.z = 0.0515;
  crew.add(faces);
  // Pinned in its top corners, clear of the names: a pressed leaf and a ticket.
  for (const [x, y, w, h, mat, lean] of [[0.63, 0.445, 0.2, 0.1, f.amber, 0.14], [-0.66, 0.44, 0.1, 0.16, f.leafPale, 0.3]] as const) slab(crew, w, h, 0.004, mat, x, y, 0.055, 0.001).rotation.z = lean;
  mount(z, L.n, crew, 8.75, 1.82, { ghost: true, bare: true });
  const picture = stripLamp(kit, 0.9, f.lensWarm);
  mount(z, L.n, picture, 8.75, 2.54, { ghost: true, bare: true });
  onWall(z, L.n, paintedLight(s, 'cone', 2, 1.5, 0xffc27a, 0.34), 8.75, 1.86, 0.06);

  await z.kit.pause();
  // ---- by the door: coats, boots, a shelf of odds and ends.
  const pegs = new THREE.Group();
  slab(pegs, 1.7, 0.12, 0.04, woodDark, 0, 0, 0.02, 0.01);
  for (let i = 0; i < 5; i++) rod(pegs, V(-0.68 + i * 0.34, -0.01, 0.03), V(-0.68 + i * 0.34, 0.03, 0.13), 0.012, f.brass, 8);
  for (const [x, mat, len] of [[-0.68, f.clothBlue, 0.78], [0, f.clothRust, 0.7], [0.34, f.olive, 0.86]] as const) {
    slab(pegs, 0.34, len, 0.13, mat, x, -len / 2 - 0.02, 0.1, 0.05);
    slab(pegs, 0.4, 0.14, 0.15, mat, x, -0.1, 0.1, 0.05);
    for (const side of [-1, 1]) slab(pegs, 0.1, len * 0.72, 0.11, mat, x + side * 0.19, -len * 0.42, 0.1, 0.04).rotation.z = side * 0.06;
  }
  mount(z, L.w, pegs, 13.9, 1.86, { ghost: true, bare: true });
  await z.kit.pause();
  const boots = new THREE.Group();
  for (const [x, mat] of [[-0.5, f.compositeDark], [-0.36, f.compositeDark], [0.05, f.black], [0.19, f.black]] as const) {
    slab(boots, 0.11, 0.26, 0.13, mat, x, 0.15, 0.1, 0.03);
    slab(boots, 0.11, 0.1, 0.28, mat, x, 0.06, 0.17, 0.03);
  }
  mount(z, L.w, boots, 13.9, 0, { ghost: true, out: 0.06 });
  const odds = wallShelf(kit, 1.5, 0.24);
  const some = bookRow(kit, 0.62, 0x51, 0.22);
  some.position.set(-0.36, 0.006, 0.12);
  odds.add(some);
  const sprig = plant(kit, 0.34, 0x77, f.ceramic);
  sprig.position.set(0.3, 0, 0.12);
  odds.add(sprig);
  drumOf(odds, 0.05, 0.12, f.brass, 0.58, 0.06, 0.12, 12);
  mount(z, L.w, odds, 20.35, 1.7, { ghost: true, bare: true });
  clock(z, 2.35);

  use(z, 'staff-sofa', V(SOFA.x, 0.6, SOFA.z), [1.1, 0.9, SOFA.length], { prompt: 'prompt.staff.sofa', range: 2.3, settle: seat(SOFA.x + 0.08, SOFA.z, 1.06, -Math.PI / 2, [6.82, 17], { pitch: 0.05 }) });
  use(z, 'staff-photo', V(8.75, 1.8, r.z0 + 0.2), [1.6, 1.2, 0.3], { prompt: 'prompt.staff.photo', range: 2.4, lines: ['orion.staff.photo'], settle: seat(8.75, 13.02, 1.78, 0, [8.8, 13.15], { reach: 0.5 }) });
}

const cloth = finish(0x8b6a44, 0.97);
const clothDeep = finish(0x7a5c3b, 0.97);

/** A deep sofa `L` long, facing +Z: three seats, loose back cushions, a throw over one arm. */
function sofa(z: ZoneBuild, L: number): THREE.Group {
  const g = new THREE.Group();
  const { f } = z.kit;
  slab(g, L - 0.1, 0.2, 0.86, clothDeep, 0, 0.21, 0, 0.05);
  for (const x of [-L / 2 + 0.25, L / 2 - 0.25]) for (const zz of [-0.34, 0.34]) drumOf(g, 0.03, 0.11, f.black, x, 0.055, zz, 8);
  slab(g, L - 0.06, 0.62, 0.24, clothDeep, 0, 0.56, -0.36, 0.09);
  for (const side of [-1, 1]) slab(g, 0.26, 0.42, 0.9, clothDeep, side * (L / 2 - 0.13), 0.44, 0.01, 0.09);
  const w = (L - 0.54) / 3;
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * w;
    slab(g, w - 0.02, 0.17, 0.66, cloth, x, 0.385, 0.08, 0.06);
    slab(g, w - 0.05, 0.44, 0.2, cloth, x, 0.67, -0.2, 0.08).rotation.x = -0.16;
  }
  const cushion = (x: number, y: number, zz: number, mat: THREE.Material, rx: number, rz: number) => {
    const c = slab(g, 0.42, 0.42, 0.15, mat, x, y, zz, 0.06);
    c.rotation.set(rx, 0, rz);
  };
  cushion(-L / 2 + 0.5, 0.66, -0.02, f.teal, -0.3, 0.12);
  cushion(-L / 2 + 0.84, 0.64, 0.02, f.amber, -0.34, -0.16);
  cushion(L / 2 - 0.52, 0.65, -0.01, f.navy, -0.32, -0.1);
  // The throw, over the arm and down onto the seat.
  slab(g, 0.4, 0.03, 0.66, f.clothSand, L / 2 - 0.15, 0.67, 0.02, 0.012);
  slab(g, 0.03, 0.34, 0.66, f.clothSand, L / 2 + 0.012, 0.5, 0.02, 0.012);
  slab(g, 0.36, 0.03, 0.6, f.clothSand, L / 2 - 0.42, 0.49, 0.06, 0.012).rotation.z = 0.35;
  return g;
}

/** An armchair in the sofa's cloth, facing +Z. */
function armchair(z: ZoneBuild): THREE.Group {
  const g = new THREE.Group();
  const { f } = z.kit;
  slab(g, 0.86, 0.2, 0.8, clothDeep, 0, 0.22, 0, 0.05);
  for (const x of [-0.34, 0.34]) for (const zz of [-0.3, 0.3]) drumOf(g, 0.028, 0.12, f.black, x, 0.06, zz, 8);
  slab(g, 0.84, 0.66, 0.2, clothDeep, 0, 0.6, -0.32, 0.08).rotation.x = -0.1;
  for (const side of [-1, 1]) slab(g, 0.18, 0.36, 0.8, clothDeep, side * 0.36, 0.44, 0.02, 0.07);
  slab(g, 0.52, 0.16, 0.6, cloth, 0, 0.4, 0.08, 0.06);
  slab(g, 0.5, 0.42, 0.16, cloth, 0, 0.68, -0.17, 0.07).rotation.x = -0.18;
  const book = slab(g, 0.17, 0.03, 0.23, f.clothRust, 0.36, 0.64, 0.14, 0.006);
  book.rotation.y = 0.3;
  return g;
}

/** A low table with the evening still on it. Long along X. */
function lowTable(z: ZoneBuild, top: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { f } = z.kit;
  slab(g, 1.7, 0.05, 0.74, top, 0, 0.385, 0, 0.018);
  slab(g, 1.5, 0.025, 0.54, f.compositeDark, 0, 0.15, 0, 0.01);
  for (const x of [-0.76, 0.76]) for (const zz of [-0.29, 0.29]) rod(g, V(x, 0, zz), V(x * 0.97, 0.37, zz * 0.95), 0.02, f.black, 8);
  for (const [x, zz, mat] of [[-0.5, 0.12, f.clothBlue], [0.26, -0.2, f.ceramic], [0.44, 0.14, f.clothRust]] as const) {
    const cup = mug(mat);
    cup.position.set(x, 0.41, zz);
    cup.rotation.y = x * 5;
    g.add(cup);
  }
  // Magazines, a bowl of something, a datapad left on.
  for (const [i, mat] of [f.wire.G, f.paper, f.wire.R].entries()) slab(g, 0.22, 0.01, 0.29, mat, -0.2 + i * 0.012, 0.416 + i * 0.011, -0.02, 0.002).rotation.y = 0.3 - i * 0.22;
  drumOf(g, 0.07, 0.06, f.teal, 0.05, 0.44, 0.17, 16, 0.12);
  for (let i = 0; i < 9; i++) block(g, new THREE.SphereGeometry(0.022, 6, 5), i % 2 ? f.amber : f.clothSand, 0.05 + Math.cos(i * 2.4) * 0.055, 0.475 + (i % 3) * 0.006, 0.17 + Math.sin(i * 2.4) * 0.055);
  slab(g, 0.17, 0.012, 0.24, f.black, 0.66, 0.417, -0.04, 0.004).rotation.y = -0.4;
  for (let i = 0; i < 4; i++) slab(g, 0.2, 0.05, 0.27, [f.clothBlue, f.olive, f.clothRust, f.bone][i], -0.42 + i * 0.26, 0.19, 0.03 * (i % 2), 0.006);
  return g;
}

/** Counter, cupboards, a sink, a kettle and every mug on the ship. */
function kitchenette(z: ZoneBuild, front: THREE.MeshStandardMaterial, top: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { f } = z.kit;
  const W = 3.3;
  slab(g, W, 0.78, 0.56, f.compositeDark, 0, 0.49, 0.29, 0.02);
  slab(g, W - 0.06, 0.1, 0.5, f.black, 0, 0.05, 0.26, 0.006);
  slab(g, W + 0.06, 0.05, 0.64, top, 0, 0.905, 0.32, 0.016);
  for (let i = 0; i < 5; i++) {
    const x = -W / 2 + (W / 5) * (i + 0.5);
    slab(g, W / 5 - 0.03, 0.68, 0.02, front, x, 0.5, 0.575, 0.01);
    slab(g, 0.18, 0.018, 0.03, f.brass, x, 0.77, 0.597, 0.005);
  }
  // Tiles behind it, two rows of them in three colours.
  for (let i = 0; i < 22; i++) for (let k = 0; k < 4; k++) slab(g, W / 22 - 0.008, 0.14, 0.012, [front, f.clothSand, f.teal][(i * 5 + k * 3) % 7 < 5 ? 0 : (i + k) % 2 ? 1 : 2], -W / 2 + (W / 22) * (i + 0.5), 1.02 + k * 0.148, 0.044, 0.004);
  // Cupboards over, and an open shelf of mugs at one end.
  slab(g, 2.0, 0.62, 0.34, f.compositeDark, -0.65, 2.08, 0.2, 0.016);
  for (let i = 0; i < 3; i++) {
    slab(g, 0.63, 0.56, 0.02, front, -1.31 + i * 0.66, 2.08, 0.38, 0.01);
    slab(g, 0.018, 0.12, 0.03, f.brass, -1.06 + i * 0.66, 1.9, 0.4, 0.004);
  }
  for (const y of [1.8, 2.12]) slab(g, 1.2, 0.03, 0.26, top, 1.0, y, 0.16, 0.008);
  for (const x of [0.42, 1.58]) slab(g, 0.03, 0.6, 0.26, top, x, 2.08, 0.16, 0.008);
  const mugs = [f.ceramic, f.clothBlue, f.clothRust, f.teal, f.bone, f.olive];
  for (let i = 0; i < 9; i++) {
    const cup = mug(mugs[(i * 5) % mugs.length]);
    cup.position.set(0.54 + i * 0.118, 2.135, 0.16);
    cup.rotation.y = i * 1.3;
    g.add(cup);
  }
  // Jars under them.
  for (let i = 0; i < 6; i++) {
    drumOf(g, 0.05, 0.16, [f.clothSand, f.soil, f.leafPale, f.paper, f.clothRust, f.amber][i], 0.56 + i * 0.18, 1.895, 0.16, 12);
    drumOf(g, 0.052, 0.025, f.brass, 0.56 + i * 0.18, 1.988, 0.16, 12);
  }
  // On the counter: the kettle on its ring, a stack of mugs, a sink with a tap, a toaster, a board.
  drumOf(g, 0.11, 0.025, f.black, -0.1, 0.942, 0.3, 18);
  drumOf(g, 0.1, 0.17, f.bright, -0.1, 1.04, 0.3, 18, 0.075);
  block(g, new THREE.SphereGeometry(0.075, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), f.bright, -0.1, 1.124, 0.3);
  drumOf(g, 0.014, 0.03, f.black, -0.1, 1.205, 0.3, 8);
  block(g, cable([V(-0.02, 1.08, 0.3), V(0.05, 1.1, 0.3), V(0.09, 1.16, 0.3)], 0.014, 6, 4), f.bright, 0, 0, 0);
  block(g, cable([V(-0.18, 1.0, 0.3), V(-0.25, 1.06, 0.3), V(-0.24, 1.16, 0.3), V(-0.16, 1.18, 0.3)], 0.011, 6, 4), f.black, 0, 0, 0);
  for (const [x, y, zz, i] of [[0.32, 0, 0.24, 0], [0.43, 0, 0.24, 1], [0.375, 0, 0.34, 2], [0.375, 0.095, 0.275, 3], [0.56, 0, 0.3, 4]] as const) {
    const cup = mug(mugs[i]);
    cup.position.set(x, 0.93 + y, zz);
    cup.rotation.y = i * 1.9;
    g.add(cup);
  }
  slab(g, 0.52, 0.012, 0.36, f.bright, -0.98, 0.933, 0.32, 0.004);
  slab(g, 0.46, 0.01, 0.3, f.steelDark, -0.98, 0.937, 0.32, 0.003);
  block(g, piping([V(-0.98, 0.93, 0.1), V(-0.98, 1.2, 0.1), V(-0.98, 1.2, 0.28), V(-0.98, 1.13, 0.28)], 0.013, 0.06, 8), f.brass, 0, 0, 0);
  slab(g, 0.3, 0.19, 0.18, f.clothRust, 1.16, 1.03, 0.27, 0.04);
  for (const dz of [-0.035, 0.035]) slab(g, 0.22, 0.01, 0.03, f.black, 1.16, 1.126, 0.27 + dz, 0.002);
  slab(g, 0.02, 0.05, 0.03, f.black, 1.32, 1.05, 0.27, 0.006);
  slab(g, 0.34, 0.025, 0.24, f.composite, 0.82, 0.945, 0.3, 0.008);
  slab(g, 0.18, 0.07, 0.1, finish(0xa5743a, 0.9), 0.82, 0.99, 0.3, 0.03);
  // A cloth over the drawer rail.
  slab(g, 0.24, 0.3, 0.012, f.teal, -0.66, 0.62, 0.612, 0.004);
  return g;
}

/** A round table with a game half played on it: a hexed chart of a drift, small ships, a spread of cards. */
function gameTable(z: ZoneBuild, top: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { f, s } = z.kit;
  drumOf(g, 0.62, 0.04, top, 0, 0.74, 0, 32);
  block(g, new THREE.TorusGeometry(0.62, 0.02, 6, 32).rotateX(Math.PI / 2), f.brass, 0, 0.74, 0);
  drumOf(g, 0.05, 0.7, f.steelDark, 0, 0.36, 0, 12);
  for (let i = 0; i < 4; i++) rod(g, V(0, 0.09, 0), V(Math.cos((i * Math.PI) / 2 + 0.78) * 0.38, 0.03, Math.sin((i * Math.PI) / 2 + 0.78) * 0.38), 0.028, f.steelDark, 8);
  slab(g, 0.68, 0.014, 0.68, f.compositeDark, 0, 0.768, 0, 0.004);
  const chart = print(s, 'staff:game', 0.64, 0.64, 256, paintGame);
  chart.rotation.x = -Math.PI / 2;
  chart.position.y = 0.7765;
  g.add(chart);
  // Two fleets, rocks, and one counter by itself out at the edge.
  const rng = mulberry32(0x6a3e);
  for (let i = 0; i < 12; i++) {
    const mine = i < 6;
    const a = (mine ? 0.6 : 3.4) + rng() * 1.6;
    const d = 0.08 + rng() * 0.2;
    const ship = block(g, new THREE.ConeGeometry(0.014, 0.044, 4).rotateX(Math.PI / 2), mine ? f.amber : f.teal, Math.cos(a) * d, 0.79, Math.sin(a) * d);
    ship.rotation.y = rng() * 6;
  }
  for (let i = 0; i < 9; i++) block(g, new THREE.IcosahedronGeometry(0.012 + rng() * 0.012, 0), f.grey, (rng() - 0.5) * 0.52, 0.786, (rng() - 0.5) * 0.52);
  drumOf(g, 0.017, 0.012, f.ledCyan, 0.27, 0.784, -0.26, 12);
  // Each player's hand, and what is left of the deck.
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) slab(g, 0.06, 0.003, 0.09, i % 2 ? f.paper : f.bone, side * 0.47 + (i - 1.5) * 0.012, 0.764 + i * 0.003, (i - 1.5) * 0.05, 0.001).rotation.y = (i - 1.5) * 0.22;
  slab(g, 0.065, 0.04, 0.095, f.navy, 0.1, 0.782, 0.44, 0.003);
  for (const [x, zz, mat] of [[-0.42, -0.3, f.ceramic], [0.36, 0.38, f.clothBlue]] as const) {
    const cup = mug(mat);
    cup.position.set(x, 0.762, zz);
    g.add(cup);
  }
  return g;
}

/** A tall round table with two mugs and a plate on it. */
function highTable(z: ZoneBuild, top: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { f } = z.kit;
  drumOf(g, 0.4, 0.035, top, 0, 1.05, 0, 28);
  block(g, new THREE.TorusGeometry(0.4, 0.016, 6, 28).rotateX(Math.PI / 2), f.brass, 0, 1.05, 0);
  drumOf(g, 0.035, 1.02, f.steelDark, 0, 0.52, 0, 12);
  drumOf(g, 0.27, 0.03, f.steelDark, 0, 0.015, 0, 22);
  block(g, new THREE.TorusGeometry(0.17, 0.011, 5, 20).rotateX(Math.PI / 2), f.brass, 0, 0.32, 0);
  for (const [x, zz, mat] of [[-0.18, 0.12, f.teal], [0.2, -0.05, f.bone]] as const) {
    const cup = mug(mat);
    cup.position.set(x, 1.07, zz);
    g.add(cup);
  }
  drumOf(g, 0.06, 0.012, f.ceramic, 0, 1.074, -0.17, 18, 0.1);
  for (let i = 0; i < 4; i++) block(g, new THREE.CylinderGeometry(0.03, 0.03, 0.012, 10), f.clothSand, Math.cos(i * 1.7) * 0.035, 1.087 + i * 0.008, -0.17 + Math.sin(i * 1.7) * 0.03);
  return g;
}

/** A tall stool with a padded seat. */
function barStool(z: ZoneBuild, pad: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { f } = z.kit;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.78;
    rod(g, V(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2), V(Math.cos(a) * 0.11, 0.68, Math.sin(a) * 0.11), 0.012, f.steelDark, 6);
  }
  block(g, new THREE.TorusGeometry(0.17, 0.01, 5, 18).rotateX(Math.PI / 2), f.brass, 0, 0.27, 0);
  drumOf(g, 0.17, 0.07, pad, 0, 0.71, 0, 18, 0.18);
  return g;
}

/** A narrow shelf that stands behind the sofa: a lamp, the radio, three frames, books. Faces +Z. */
function sofaBack(z: ZoneBuild, top: THREE.MeshStandardMaterial, shade: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { kit } = z;
  const { f, s } = kit;
  slab(g, 2.8, 0.04, 0.32, top, 0, 0.86, 0, 0.012);
  slab(g, 2.7, 0.03, 0.28, top, 0, 0.3, 0, 0.01);
  for (const x of [-1.34, 0, 1.34]) slab(g, 0.05, 0.84, 0.28, top, x, 0.43, 0, 0.012);
  for (const [cx, seed] of [[-0.68, 0x21], [0.66, 0x4c]] as const) {
    const row = bookRow(kit, 1.1, seed, 0.3);
    row.position.set(cx, 0.315, 0);
    g.add(row);
  }
  // The lamp.
  drumOf(g, 0.07, 0.02, f.brass, -1.08, 0.89, 0, 16);
  drumOf(g, 0.045, 0.2, f.teal, -1.08, 1.0, 0, 14, 0.03);
  drumOf(g, 0.13, 0.17, shade, -1.08, 1.18, 0, 18, 0.08);
  drumOf(g, 0.11, 0.012, f.lensWarm, -1.08, 1.1, 0, 16);
  const glow = paintedLight(s, 'halo', 1.1, 0.9, 0xffb868, 0.4);
  glow.position.set(-1.08, 1.12, 0.02);
  g.add(glow);
  // The radio, its needle lit.
  slab(g, 0.42, 0.22, 0.15, f.clothRust, 0.1, 0.99, 0, 0.03);
  slab(g, 0.2, 0.15, 0.01, f.compositeDark, 0.0, 0.99, 0.077, 0.004);
  for (let i = 0; i < 6; i++) slab(g, 0.18, 0.006, 0.004, f.brass, 0, 0.94 + i * 0.02, 0.084, 0.001);
  slab(g, 0.13, 0.04, 0.006, f.lensAmber, 0.2, 1.04, 0.077, 0.002);
  for (const dx of [-0.03, 0.05]) drumOf(g, 0.018, 0.02, f.brass, 0.19 + dx, 0.95, 0.082, 12).rotation.x = Math.PI / 2;
  rod(g, V(0.28, 1.1, -0.04), V(0.42, 1.46, -0.04), 0.004, f.bright, 5);
  // Frames, turned to the room.
  for (const [x, w, h, mat] of [[0.62, 0.15, 0.2, f.wire.B], [0.82, 0.2, 0.15, f.leafPale], [1.06, 0.14, 0.18, f.clothSand]] as const) {
    const frame = slab(g, w, h, 0.016, f.brass, x, 0.88 + h / 2, 0.02, 0.004);
    frame.rotation.x = -0.16;
    const face = slab(g, w - 0.03, h - 0.03, 0.004, mat, x, 0.88 + h / 2, 0.032, 0.001);
    face.rotation.x = -0.16;
  }
  return g;
}

/** A plain dining chair, facing +Z. */
function diner(z: ZoneBuild, pad: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { f } = z.kit;
  for (const x of [-0.2, 0.2]) {
    rod(g, V(x, 0, 0.19), V(x * 0.95, 0.44, 0.17), 0.014, f.steelDark, 8);
    rod(g, V(x, 0, -0.22), V(x * 0.95, 0.9, -0.25), 0.014, f.steelDark, 8);
  }
  slab(g, 0.44, 0.06, 0.42, pad, 0, 0.46, 0, 0.025);
  slab(g, 0.42, 0.26, 0.04, pad, 0, 0.8, -0.24, 0.02).rotation.x = -0.08;
  return g;
}

/** A shaded lamp on a cord, its lens at `y`. */
function pendant(z: ZoneBuild, x: number, zz: number, y: number, shade: THREE.MeshStandardMaterial): void {
  const { group: g, kit } = z;
  const { f, s } = kit;
  const H = z.zone.height;
  drumOf(g, 0.05, 0.03, f.brass, x, H - 0.015, zz, 12);
  rod(g, V(x, y + 0.24, zz), V(x, H, zz), 0.007, f.black, 6);
  drumOf(g, 0.25, 0.2, shade, x, y + 0.12, zz, 22, 0.09);
  drumOf(g, 0.21, 0.015, f.lensWarm, x, y + 0.015, zz, 20);
  drumOf(g, 0.035, 0.07, f.brass, x, y + 0.25, zz, 10);
  for (const turn of [0, Math.PI / 2]) {
    const glow = paintedLight(s, 'halo', 1.5, 1.1, 0xffb868, 0.26);
    glow.position.set(x, y + 0.02, zz);
    glow.rotation.y = turn;
    g.add(glow);
  }
  z.props.push({ x0: x - 0.25, x1: x + 0.25, y0: y, y1: H, z0: zz - 0.25, z1: zz + 0.25 });
}

/** Shelves of books and datapads, with the things that end up among books. */
function books(z: ZoneBuild, wood: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { kit } = z;
  const { f } = kit;
  const W = 2.5;
  const H = 2.3;
  slab(g, W, H - 0.06, 0.03, f.compositeDark, 0, H / 2, 0.02, 0.006);
  for (const x of [-W / 2 + 0.02, 0, W / 2 - 0.02]) slab(g, 0.04, H, 0.3, wood, x, H / 2, 0.16, 0.01);
  slab(g, W + 0.04, 0.05, 0.33, wood, 0, H, 0.165, 0.012);
  const bay = W / 2 - 0.08;
  for (let i = 0; i < 5; i++) {
    const y = 0.08 + i * 0.43;
    slab(g, W - 0.04, 0.03, 0.29, wood, 0, y, 0.16, 0.008);
    for (const [k, cx] of [-W / 4, W / 4].entries()) {
      const pick = (i * 2 + k) % 7;
      if (pick === 3) {
        // A model of the ship on a stand, and a rock from somewhere.
        slab(g, 0.34, 0.05, 0.08, f.enamelDim, cx - 0.1, y + 0.19, 0.17, 0.02);
        slab(g, 0.12, 0.09, 0.05, f.enamelDim, cx - 0.2, y + 0.22, 0.17, 0.02);
        for (const dz of [-0.07, 0.07]) slab(g, 0.16, 0.03, 0.04, f.amber, cx - 0.02, y + 0.18, 0.17 + dz, 0.012);
        rod(g, V(cx - 0.1, y + 0.02, 0.17), V(cx - 0.1, y + 0.17, 0.17), 0.008, f.brass, 6);
        drumOf(g, 0.06, 0.02, f.black, cx - 0.1, y + 0.025, 0.17, 14);
        block(g, new THREE.IcosahedronGeometry(0.075, 0), f.composite, cx + 0.34, y + 0.075, 0.17);
      } else if (pick === 5) {
        const p = plant(kit, 0.36, 0x31 + i, f.ceramic);
        p.position.set(cx + 0.3, y + 0.015, 0.16);
        g.add(p);
        const row = bookRow(kit, bay * 0.6, 0x90 + i * 7 + k, 0.29);
        row.position.set(cx - bay * 0.18, y + 0.016, 0.15);
        g.add(row);
      } else {
        const row = bookRow(kit, bay * (pick === 1 ? 0.78 : 0.98), 0x40 + i * 11 + k, 0.31);
        row.position.set(cx - (pick === 1 ? bay * 0.1 : 0), y + 0.016, 0.15);
        g.add(row);
      }
    }
  }
  return g;
}

/** A guitar in its case, leaning in the angle of the shelves and the wall. */
function guitar(z: ZoneBuild, x: number, zz: number): void {
  const g = new THREE.Group();
  const { f } = z.kit;
  const shell = finish(0x231d1a, 0.7);
  const body = new THREE.Group();
  g.add(body);
  const disc = (r: number, y: number) => block(body, new THREE.CylinderGeometry(r, r, 0.13, 22).rotateX(Math.PI / 2), shell, 0, y, 0);
  disc(0.21, 0.23);
  disc(0.165, 0.5);
  slab(body, 0.27, 0.24, 0.13, shell, 0, 0.38, 0, 0.03);
  slab(body, 0.125, 0.62, 0.11, shell, 0, 0.86, 0, 0.03);
  slab(body, 0.16, 0.2, 0.11, shell, 0, 1.18, 0, 0.03);
  for (const [px, y] of [[0.17, 0.42], [0.2, 0.2], [0.07, 0.9]] as const) slab(body, 0.03, 0.06, 0.1, f.brass, px, y, 0.02, 0.006);
  block(body, cable([V(-0.2, 0.32, 0), V(-0.29, 0.38, 0), V(-0.29, 0.5, 0), V(-0.17, 0.54, 0)], 0.014, 6, 4), f.black, 0, 0, 0);
  // Stickers from three ports.
  for (const [px, y, mat, lean] of [[-0.06, 0.26, f.amber, 0.3], [0.07, 0.2, f.teal, -0.2], [0.02, 0.52, f.red, 0.1]] as const) slab(body, 0.09, 0.055, 0.004, mat, px, y, 0.0665, 0.001).rotation.z = lean;
  body.rotation.x = -0.16;
  stand(z, g, x, zz, Math.PI, {});
}

/** A round clock, stopped, on the after wall. */
function clock(z: ZoneBuild, x: number): void {
  const { f } = z.kit;
  const g = new THREE.Group();
  block(g, new THREE.CylinderGeometry(0.2, 0.2, 0.05, 26).rotateX(Math.PI / 2), f.brass, 0, 0, 0.025);
  block(g, new THREE.CylinderGeometry(0.175, 0.175, 0.012, 26).rotateX(Math.PI / 2), f.paper, 0, 0, 0.048);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    slab(g, 0.012, i % 3 ? 0.022 : 0.04, 0.004, f.black, Math.sin(a) * 0.145, Math.cos(a) * 0.145, 0.056, 0.001).rotation.z = -a;
  }
  for (const [len, w, a] of [[0.09, 0.014, 3.24], [0.13, 0.009, 1.25]] as const) slab(g, w, len, 0.004, f.black, (Math.sin(a) * len) / 2, (Math.cos(a) * len) / 2, 0.059, 0.001).rotation.z = -a;
  mount(z, wallLines(z.zone).s, g, x, 2.55, { ghost: true, bare: true });
}

function paintRota(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#d9dcd8';
  g.fillRect(0, 0, w, h);
  // What was there before, not quite rubbed out.
  g.globalAlpha = 0.12;
  g.fillStyle = '#5c6a78';
  for (let i = 0; i < 5; i++) g.fillRect(20 + i * 50, 40 + ((i * 53) % 90), 90, 14);
  g.globalAlpha = 1;
  const px = h * 0.105;
  handwritten(g, t('staff.rota.title'), 14, h * 0.14, px * 1.15, '#1c3f86', 11);
  g.strokeStyle = '#1c3f86';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(14, h * 0.175);
  g.quadraticCurveTo(w * 0.3, h * 0.15, w * 0.58, h * 0.18);
  g.stroke();
  (['staff.rota.1', 'staff.rota.2', 'staff.rota.3'] as const).forEach((key, i) => handwritten(g, t(key), 20, h * (0.31 + i * 0.115), px * 0.88, ['#a22b22', '#1c6b40', '#1c3f86'][i], 40 + i * 17));
  handwritten(g, t('staff.rota.4'), 20, h * 0.68, px * 0.88, '#22262a', 90);
  handwritten(g, t('staff.rota.5'), 20, h * 0.83, px * 0.78, '#6a2f86', 120);
  handwritten(g, t('staff.rota.6'), 34, h * 0.94, px * 0.78, '#6a2f86', 150);
  // A small rocket, with feeling.
  g.strokeStyle = '#a22b22';
  g.lineWidth = 2;
  const x = w * 0.88;
  const y = h * 0.3;
  g.beginPath();
  g.moveTo(x, y - 24);
  g.quadraticCurveTo(x + 13, y - 6, x + 8, y + 16);
  g.lineTo(x - 8, y + 16);
  g.quadraticCurveTo(x - 13, y - 6, x, y - 24);
  g.moveTo(x - 8, y + 8);
  g.lineTo(x - 17, y + 20);
  g.moveTo(x + 8, y + 8);
  g.lineTo(x + 17, y + 20);
  g.moveTo(x - 4, y + 18);
  g.lineTo(x, y + 33);
  g.lineTo(x + 4, y + 18);
  g.stroke();
}

/** Four framed portraits, as shapes against the light: nobody's face, and everybody's shoulders. */
function paintCrew(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#6e5638';
  g.fillRect(0, 0, w, h);
  const rng = mulberry32(0xc04c);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(255,230,180,0.09)' : 'rgba(30,15,0,0.12)';
    g.fillRect(rng() * w, rng() * h, 2, 1.5);
  }
  g.fillStyle = '#d3cab3';
  g.font = `700 ${Math.round(h * 0.085)}px Rajdhani, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t('staff.photo.title'), w / 2, h * 0.085);
  const names: StringKey[] = ['staff.photo.carrow', 'staff.photo.mbeki', 'staff.photo.quill', 'staff.photo.lead'];
  names.forEach((key, i) => {
    const pw = w * 0.212;
    const ph = h * 0.6;
    const x = w * (0.03 + i * 0.243);
    const y = h * (0.17 + (i === 1 ? 0.012 : 0));
    g.save();
    g.translate(x + pw / 2, y + ph / 2);
    g.rotate([-0.02, 0.014, 0.004, -0.012][i]);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(-pw / 2 + 3, -ph / 2 + 4, pw, ph);
    // Not white: this close under the picture lamp, white paper glares.
    g.fillStyle = '#b3ab9a';
    g.fillRect(-pw / 2, -ph / 2, pw, ph);
    const sky = g.createLinearGradient(0, -ph / 2, 0, ph / 2);
    sky.addColorStop(0, ['#e0b878', '#8fb4c8', '#8ec4b8', '#c79aa0'][i]);
    sky.addColorStop(1, ['#a8713f', '#4c7790', '#3f7a72', '#7a5468'][i]);
    g.fillStyle = sky;
    const m = 6;
    g.fillRect(-pw / 2 + m, -ph / 2 + m, pw - m * 2, ph * 0.8 - m);
    g.beginPath();
    g.rect(-pw / 2 + m, -ph / 2 + m, pw - m * 2, ph * 0.8 - m);
    g.clip();
    g.fillStyle = ['#2c1f17', '#16242c', '#132320', '#271a22'][i];
    const cy = -ph * 0.09;
    const head = pw * 0.17;
    // Shoulders, neck, head; then what tells each from the others.
    g.beginPath();
    g.ellipse(0, ph * 0.34, pw * 0.4, ph * 0.24, 0, Math.PI, 0);
    g.fill();
    g.fillRect(-head * 0.42, cy, head * 0.84, ph * 0.22);
    g.beginPath();
    g.ellipse(0, cy, head, head * 1.22, 0, 0, Math.PI * 2);
    g.fill();
    if (i === 0) {
      // Hair in a bun, and goggles pushed up.
      g.beginPath();
      g.ellipse(head * 0.2, cy - head * 1.5, head * 0.5, head * 0.46, 0, 0, Math.PI * 2);
      g.fill();
      for (const side of [-1, 1]) {
        g.beginPath();
        g.arc(side * head * 0.46, cy - head * 0.86, head * 0.4, 0, Math.PI * 2);
        g.fill();
      }
    } else if (i === 1) {
      // A beard, and a collar turned up.
      g.beginPath();
      g.ellipse(0, cy + head * 0.62, head * 0.98, head * 0.92, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(-pw * 0.24, ph * 0.18);
      g.lineTo(-pw * 0.08, ph * 0.05);
      g.lineTo(pw * 0.08, ph * 0.05);
      g.lineTo(pw * 0.24, ph * 0.18);
      g.fill();
    } else if (i === 2) {
      // Hair cut square at the jaw.
      g.beginPath();
      g.moveTo(-head * 1.3, cy + head * 1.15);
      g.quadraticCurveTo(-head * 1.55, cy - head * 1.5, 0, cy - head * 1.42);
      g.quadraticCurveTo(head * 1.55, cy - head * 1.5, head * 1.3, cy + head * 1.15);
      g.closePath();
      g.fill();
    } else {
      // A hood, down over the brow: whoever was holding the camera got the light wrong.
      g.beginPath();
      g.ellipse(0, cy + head * 0.12, head * 1.5, head * 1.75, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    g.fillStyle = '#d3cab3';
    g.font = `700 ${Math.round(h * 0.062)}px Rajdhani, sans-serif`;
    g.textAlign = 'center';
    g.fillText(t(key), x + pw / 2, h * 0.92);
    g.fillStyle = '#c9402f';
    g.beginPath();
    g.arc(x + pw / 2, y + 4, 4, 0, Math.PI * 2);
    g.fill();
  });
}

/** The game's board: hexes of dark, a drift of dust across them, two harbours. */
function paintGame(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#101a2a';
  g.fillRect(0, 0, w, h);
  const rng = mulberry32(0xd21f);
  const cloud = (x: number, y: number, rad: number, c: string) => {
    const soft = g.createRadialGradient(x, y, 0, x, y, rad);
    soft.addColorStop(0, c);
    soft.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = soft;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  };
  for (let i = 0; i < 7; i++) cloud(w * (0.1 + i * 0.13), h * (0.75 - i * 0.09 + (rng() - 0.5) * 0.12), 42, i % 2 ? 'rgba(120,80,170,0.4)' : 'rgba(60,120,170,0.36)');
  g.strokeStyle = 'rgba(170,205,235,0.42)';
  g.lineWidth = 1;
  const R = 15;
  for (let row = 0; row < 11; row++) {
    for (let col = 0; col < 10; col++) {
      const x = 14 + col * R * 1.732 + (row % 2 ? R * 0.866 : 0);
      const y = 16 + row * R * 1.5;
      if (x > w - 10 || y > h - 10) continue;
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6;
        if (k) g.lineTo(x + Math.cos(a) * R * 0.94, y + Math.sin(a) * R * 0.94);
        else g.moveTo(x + Math.cos(a) * R * 0.94, y + Math.sin(a) * R * 0.94);
      }
      g.closePath();
      g.stroke();
      if (rng() < 0.12) {
        g.fillStyle = 'rgba(230,200,120,0.22)';
        g.fill();
      }
    }
  }
  for (const [x, y, c] of [[0.12, 0.12, '#e0a63a'], [0.88, 0.86, '#3fb0a8']] as const) {
    g.fillStyle = c;
    g.beginPath();
    g.arc(w * x, h * y, 11, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#dbe6f0';
  g.font = '700 17px Rajdhani, sans-serif';
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  g.fillText(t('staff.game'), w - 10, 14);
}
