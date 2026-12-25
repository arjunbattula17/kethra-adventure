import * as THREE from 'three';
import { block } from '../interior/zoneKit';
import type { ZoneBuild } from '../interior/zoneKit';
import { bar, cable, piping, print, stillScreen } from '../interior/fittings';
import { bench, cabinet, crate, drumOf, mount, mug, plant, rod, shelving, slab, stand, stool } from '../interior/furniture';
import { wallLines } from '../interior/zoneShell';
import { mulberry32 } from '../../core/rng';
import { t } from '../../content/strings';
import { V, handwritten, use } from './rooms/common';

/**
 * What was added to the older rooms when tools/room-density.mjs found them thin (DECISIONS D-58): one more
 * thing worth walking over to in each, what would stand round it, and a line from ORION for looking.
 * All of it keeps clear of the ways the levels are walked.
 *
 * The Commons and Electrical are seen together from the busiest spot in the ship, so what they get is
 * in plain finishes only, which the batching draws with what is there already: no shadows, prints or
 * painted light of their own.
 */

/** The Commons: a bed of herbs under a lamp between the mess and the galley, and a small table by it. */
export async function dressCommons(z: ZoneBuild): Promise<void> {
  const { kit } = z;
  const { f } = kit;
  // Aft of the line out from the arcade cabinet on the starboard wall (OFF-WATCH, D-55), which keeps its deck clear.
  const x = -5.35;
  const zz = 30.0;
  const g = new THREE.Group();
  const W = 3.4;
  slab(g, W, 0.5, 1.0, f.composite, 0, 0.33, 0, 0.03);
  slab(g, W - 0.1, 0.1, 0.9, f.black, 0, 0.05, 0, 0.01);
  slab(g, W + 0.08, 0.05, 1.08, f.steelDark, 0, 0.6, 0, 0.014);
  slab(g, W - 0.08, 0.03, 0.92, f.soil, 0, 0.62, 0, 0.004);
  for (let i = 0; i < 9; i++) slab(g, 0.012, 0.44, 1.01, f.compositeDark, -W / 2 + ((i + 0.5) * W) / 9 + 0.19, 0.33, 0, 0.002);
  const rng = mulberry32(0x6e2b);
  for (let i = 0; i < 9; i++) {
    await kit.pause();
    const p = plant(kit, 0.34 + rng() * 0.26, 0x200 + i * 17, f.clothRust);
    p.position.set(-1.45 + (i % 5) * 0.72 + (i > 4 ? 0.36 : 0), 0.62, i > 4 ? 0.22 : -0.24);
    g.add(p);
    // Each with its name on a stick.
    slab(g, 0.07, 0.05, 0.006, i % 2 ? f.paper : f.amber, p.position.x + 0.13, 0.76, p.position.z + 0.12, 0.001);
    rod(g, V(p.position.x + 0.13, 0.63, p.position.z + 0.12), V(p.position.x + 0.13, 0.74, p.position.z + 0.12), 0.003, f.composite, 4);
  }
  // The lamp over it, on two posts; and the one tomato, up a cane.
  for (const s of [-1, 1]) rod(g, V(s * (W / 2 - 0.05), 0.6, 0), V(s * (W / 2 - 0.05), 1.72, 0), 0.02, f.steelDark, 8);
  slab(g, W, 0.07, 0.2, f.steelDark, 0, 1.75, 0, 0.014);
  slab(g, W - 0.2, 0.018, 0.13, f.lensWarm, 0, 1.707, 0, 0.004);
  rod(g, V(1.4, 0.62, 0), V(1.4, 1.34, 0), 0.007, f.clothSand, 5);
  for (const [dx, y] of [[0.05, 1.05], [-0.04, 1.2], [0.03, 0.9]] as const) block(g, new THREE.SphereGeometry(0.035, 10, 8), f.red, 1.4 + dx, y, 0.03);
  for (const y of [0.84, 1.0, 1.14, 1.28]) block(g, new THREE.IcosahedronGeometry(0.07, 0), f.leaf, 1.4 + (y > 1.1 ? 0.05 : -0.05), y, -0.02);
  stand(z, g, x, zz, 0, { bare: true });
  // A watering can on the corner of it.
  const can = new THREE.Group();
  drumOf(can, 0.09, 0.18, f.teal, 0, 0.09, 0, 14);
  block(can, cable([V(0.08, 0.06, 0), V(0.18, 0.13, 0), V(0.25, 0.24, 0)], 0.014, 6, 3), f.teal, 0, 0, 0);
  block(can, cable([V(-0.08, 0.04, 0), V(-0.16, 0.12, 0), V(-0.06, 0.2, 0)], 0.01, 5, 3), f.teal, 0, 0, 0);
  stand(z, can, x - 2.1, zz + 0.35, 0.5, { bare: true, ghost: true });

  await kit.pause();
  const round = new THREE.Group();
  drumOf(round, 0.46, 0.035, f.composite, 0, 0.74, 0, 28);
  drumOf(round, 0.04, 0.72, f.steelDark, 0, 0.37, 0, 10);
  drumOf(round, 0.26, 0.03, f.steelDark, 0, 0.015, 0, 20);
  for (const [dx, dz, mat] of [[-0.14, 0.1, f.ceramic], [0.2, -0.06, f.clothBlue]] as const) {
    const cup = mug(mat);
    cup.position.set(dx, 0.758, dz);
    round.add(cup);
  }
  slab(round, 0.17, 0.012, 0.24, f.black, 0.0, 0.764, -0.22, 0.004).rotation.y = 0.5;
  const tx = -9.25;
  stand(z, round, tx, zz - 0.4, 0, { bare: true });
  for (const a of [0.5, 2.6, 4.6]) stand(z, stool(kit, a > 4 ? f.clothRust : f.clothBlue, 0.47), tx + Math.cos(a) * 0.82, zz - 0.4 + Math.sin(a) * 0.82, 0, { bare: true });

  // ---- the port quarter, where the lockers used to run to: somewhere to keep fit on a year-long flight.
  const mat = new THREE.Group();
  slab(mat, 3.0, 0.03, 2.5, f.navy, 0, 0.015, 0, 0.01);
  for (const s of [-1, 1]) slab(mat, 2.8, 0.004, 0.05, f.clothSand, 0, 0.032, s * 1.1, 0.001);
  stand(z, mat, -18.55, 30.6, 0, { bare: true, ghost: true });
  // A bicycle that goes nowhere.
  const bike = new THREE.Group();
  for (const dz of [-0.45, 0.45]) slab(bike, 0.5, 0.06, 0.08, f.steelDark, 0, 0.03, dz, 0.012);
  slab(bike, 0.09, 0.09, 0.95, f.steelDark, 0, 0.09, 0, 0.014);
  block(bike, new THREE.CylinderGeometry(0.25, 0.25, 0.07, 26).rotateZ(Math.PI / 2), f.greyDark, 0, 0.36, -0.28);
  block(bike, new THREE.TorusGeometry(0.25, 0.022, 6, 26).rotateY(Math.PI / 2), f.bright, 0, 0.36, -0.28);
  rod(bike, V(0, 0.12, 0.16), V(0, 0.92, 0.3), 0.03, f.red, 8);
  rod(bike, V(0, 0.36, -0.28), V(0, 0.42, 0.16), 0.034, f.red, 8);
  rod(bike, V(0, 0.36, -0.28), V(0, 1.12, -0.42), 0.03, f.red, 8);
  slab(bike, 0.2, 0.07, 0.27, f.black, 0, 0.95, 0.31, 0.03);
  rod(bike, V(-0.24, 1.14, -0.38), V(0.24, 1.14, -0.38), 0.016, f.black, 8);
  slab(bike, 0.18, 0.12, 0.03, f.black, 0, 1.23, -0.44, 0.008).rotation.x = -0.4;
  slab(bike, 0.14, 0.08, 0.004, f.ledGreen, 0, 1.235, -0.423, 0.001).rotation.x = -0.4;
  for (const s of [-1, 1]) {
    rod(bike, V(s * 0.06, 0.4, 0.08), V(s * 0.09, 0.4 - s * 0.15, 0.08), 0.013, f.bright, 6);
    slab(bike, 0.09, 0.02, 0.1, f.rubber, s * 0.14, 0.4 - s * 0.15, 0.08, 0.006);
  }
  stand(z, bike, -19.3, 30.3, 0.5, { bare: true });
  // Weights on a rack, and a ball that has rolled off the mat.
  const rack = new THREE.Group();
  for (const s of [-1, 1]) slab(rack, 0.06, 0.8, 0.36, f.steelDark, s * 0.62, 0.4, 0, 0.012);
  for (const [y, n] of [[0.36, 4], [0.72, 4]] as const) {
    slab(rack, 1.24, 0.04, 0.26, f.steelDark, 0, y, 0, 0.01);
    for (let i = 0; i < n; i++) {
      const px = -0.45 + i * 0.3;
      block(rack, bar(V(px, y + 0.09, -0.1), V(px, y + 0.09, 0.1), 0.014, 6), f.bright, 0, 0, 0);
      for (const dz of [-0.09, 0.09]) block(rack, new THREE.CylinderGeometry(0.05 + i * 0.008, 0.05 + i * 0.008, 0.05, 6).rotateX(Math.PI / 2), i % 2 ? f.black : f.greyDark, px, y + 0.08, dz);
    }
  }
  stand(z, rack, -17.35, 31.35, -0.5, { bare: true });
  const ball = new THREE.Group();
  block(ball, new THREE.SphereGeometry(0.31, 20, 14), f.teal, 0, 0.31, 0);
  stand(z, ball, -17.0, 29.0, 0, { bare: true });

  use(z, 'commons-herbs', V(x, 0.95, zz), [3.4, 0.9, 1.0], { prompt: 'prompt.commons.herbs', range: 2.2, lines: ['orion.commons.herbs'] });
}

/** Electrical: a bench where a breaker is being mended, two drums of cable, and the battery that has been wheeled in. */
export function dressElectrical(z: ZoneBuild): void {
  const { kit } = z;
  const { f } = kit;
  const b = bench(kit, 2.2, 0.8, 0.88, f.composite, { drawers: true });
  // A breaker with its front off, a meter with its leads clipped on, a lamp on an arm, what came out of the breaker.
  slab(b, 0.42, 0.18, 0.34, f.greyDark, -0.3, 0.97, 0, 0.02);
  slab(b, 0.36, 0.02, 0.28, f.black, -0.3, 1.062, 0, 0.004);
  for (let i = 0; i < 4; i++) block(b, bar(V(-0.44 + i * 0.09, 1.075, -0.1), V(-0.44 + i * 0.09, 1.075, 0.1), 0.012, 6), i % 2 ? f.copper : f.brass, 0, 0, 0);
  slab(b, 0.2, 0.26, 0.1, f.amber, 0.16, 1.01, -0.18, 0.02);
  slab(b, 0.15, 0.08, 0.004, f.lensCool, 0.16, 1.07, -0.128, 0.001);
  drumOf(b, 0.03, 0.02, f.black, 0.16, 0.97, -0.125, 12).rotation.x = Math.PI / 2;
  for (const [dx, mat] of [[-0.03, f.wire.R], [0.03, f.black]] as const) block(b, cable([V(0.16 + dx, 0.92, -0.12), V(0.05, 0.9, 0.06), V(-0.1 + dx, 0.95, 0.12), V(-0.2 + dx * 2, 1.08, 0.04)], 0.006, 5, 4), mat, 0, 0, 0);
  for (let i = 0; i < 6; i++) drumOf(b, 0.012 + (i % 3) * 0.005, 0.02, i % 2 ? f.brass : f.bright, -0.82 + (i % 3) * 0.06, 0.89, 0.08 + Math.floor(i / 3) * 0.07, 8);
  rod(b, V(0.92, 0.88, -0.3), V(0.92, 1.34, -0.3), 0.012, f.steelDark, 6);
  rod(b, V(0.92, 1.34, -0.3), V(0.36, 1.52, -0.12), 0.012, f.steelDark, 6);
  drumOf(b, 0.1, 0.09, f.steelDark, 0.3, 1.48, -0.1, 16, 0.05);
  drumOf(b, 0.085, 0.012, f.lensWarm, 0.3, 1.432, -0.1, 14);
  const cup = mug(f.ceramic);
  cup.position.set(0.72, 0.88, 0.18);
  b.add(cup);
  stand(z, b, -29.3, 24.75, 0.0, { bare: true });
  stand(z, stool(kit, f.black, 0.62), -29.7, 25.6, 0, { bare: true });

  const drum = (x: number, zz: number, mat: THREE.MeshStandardMaterial, ry: number) => {
    const g = new THREE.Group();
    for (const y of [0.02, 0.5]) drumOf(g, 0.38, 0.04, f.composite, 0, y, 0, 22);
    drumOf(g, 0.3, 0.44, mat, 0, 0.26, 0, 22);
    for (let i = 0; i < 6; i++) block(g, new THREE.TorusGeometry(0.302, 0.012, 4, 22).rotateX(Math.PI / 2), mat, 0, 0.09 + i * 0.07, 0);
    drumOf(g, 0.06, 0.012, f.black, 0, 0.526, 0, 12);
    stand(z, g, x, zz, ry, { bare: true });
  };
  drum(-26.7, 24.6, f.wire.R, 0);
  drum(-26.75, 25.5, f.wire.B, 1);

  const cell = new THREE.Group();
  slab(cell, 1.3, 0.62, 0.62, f.greyDark, 0, 0.5, 0, 0.03);
  slab(cell, 1.34, 0.05, 0.66, f.steelDark, 0, 0.83, 0, 0.012);
  slab(cell, 1.3, 0.05, 0.6, f.black, 0, 0.16, 0, 0.01);
  for (const dx of [-0.5, 0.5]) for (const dz of [-0.24, 0.24]) block(cell, new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12).rotateX(Math.PI / 2), f.rubber, dx, 0.07, dz);
  for (let i = 0; i < 5; i++) slab(cell, 0.16, 0.3, 0.02, f.steelDark, -0.46 + i * 0.2, 0.5, 0.315, 0.006);
  for (let i = 0; i < 5; i++) slab(cell, 0.1, 0.02, 0.008, i < 4 ? f.ledGreen : f.ledAmber, -0.46 + i * 0.2, 0.7, 0.327, 0.002);
  for (const dx of [-0.36, 0.36]) {
    drumOf(cell, 0.05, 0.08, dx < 0 ? f.wire.R : f.black, dx, 0.89, 0, 12);
    block(cell, cable([V(dx, 0.93, 0), V(dx * 1.3, 1.1, -0.1), V(dx * 1.9, 0.6, -0.4), V(dx * 2.1, 0.02, -0.5)], 0.028, 7, 5), dx < 0 ? f.wire.R : f.rubber, 0, 0, 0);
  }
  rod(cell, V(-0.7, 0.86, -0.24), V(-0.7, 0.86, 0.24), 0.018, f.bright, 8);
  for (const dz of [-0.24, 0.24]) rod(cell, V(-0.62, 0.7, dz), V(-0.7, 0.86, dz), 0.014, f.bright, 6);
  stand(z, cell, -28.3, 19.45, 0.1, { bare: true });

  // Steps up to the trays, and a board stood out to say that the burnt cabinet is live.
  const steps = new THREE.Group();
  for (const s of [-1, 1]) {
    rod(steps, V(s * 0.24, 0, 0.42), V(s * 0.17, 1.72, 0), 0.022, f.amber, 8);
    rod(steps, V(s * 0.22, 0, -0.42), V(s * 0.16, 1.7, -0.02), 0.018, f.steel, 8);
  }
  for (let i = 0; i < 5; i++) slab(steps, 0.46 - i * 0.03, 0.03, 0.11, f.bright, 0, 0.3 + i * 0.3, 0.35 - i * 0.075, 0.006);
  slab(steps, 0.38, 0.04, 0.24, f.black, 0, 1.73, -0.01, 0.01);
  stand(z, steps, -31.7, 25.35, 1.9, { bare: true });
  const sign = new THREE.Group();
  for (const s of [-1, 1]) {
    const leaf = slab(sign, 0.42, 0.74, 0.018, f.amber, 0, 0.37, s * 0.12, 0.006);
    leaf.rotation.x = s * 0.3;
    const mark = slab(sign, 0.06, 0.26, 0.006, f.black, 0, 0.44, s * 0.115, 0.002);
    mark.rotation.x = s * 0.3;
    const dot = slab(sign, 0.06, 0.06, 0.006, f.black, 0, 0.23, s * 0.172, 0.002);
    dot.rotation.x = s * 0.3;
  }
  stand(z, sign, -31.4, 18.35, 0.2, { bare: true });

  use(z, 'elec-bench', V(-29.4, 1.05, 24.75), [2.0, 0.5, 0.8], { prompt: 'prompt.elec.bench', range: 2.1, lines: ['orion.elec.bench'] });
}

/** The Bridge: rails either side of the way to the helm, a plotting table to port, the ship's gyro to starboard. */
export async function dressBridge(z: ZoneBuild): Promise<void> {
  const { kit } = z;
  const { f, s } = kit;
  const L = wallLines(z.zone);
  for (const side of [-1, 1]) {
    const g = new THREE.Group();
    // Bent a little round the helm.
    for (const [y, r] of [[1.02, 0.028], [0.54, 0.018]] as const) block(g, piping([V(-1.5, y, 0.42), V(-0.5, y, 0.06), V(1.5, y, 0)], r, 0.5, 10), y > 1 ? f.brass : f.steel, 0, 0, 0);
    for (const [px, pz] of [[-1.46, 0.41], [-0.5, 0.075], [0.5, 0.03], [1.46, 0]] as const) {
      rod(g, V(px, 0, pz), V(px, 1.02, pz), 0.022, f.steelDark, 8);
      drumOf(g, 0.06, 0.02, f.steelDark, px, 0.01, pz, 12);
    }
    stand(z, mirrored(g, side > 0), -15.2 + side * 2.9, -6.6, 0, { bare: true });
  }

  await kit.pause();
  // ---- the plotting table: a lit glass top with the last fix on it.
  const table = new THREE.Group();
  drumOf(table, 0.5, 0.08, f.black, 0, 0.04, 0, 26);
  drumOf(table, 0.3, 0.74, f.steelDark, 0, 0.45, 0, 20, 0.42);
  drumOf(table, 0.78, 0.09, f.greyDark, 0, 0.86, 0, 34, 0.75);
  block(table, new THREE.TorusGeometry(0.78, 0.03, 8, 36).rotateX(Math.PI / 2), f.brass, 0, 0.87, 0);
  const plot = stillScreen(s, 'bridge:plot', 1.4, 1.4, 256, paintPlot);
  disc(plot, 36);
  plot.rotation.x = -Math.PI / 2;
  plot.position.y = 0.9065;
  table.add(plot);
  slab(table, 0.3, 0.008, 0.03, f.brass, -0.2, 0.912, 0.42, 0.002).rotation.y = 0.5;
  block(table, bar(V(0.3, 0.915, 0.3), V(0.42, 0.915, 0.42), 0.006, 6), f.red, 0, 0, 0);
  stand(z, table, -19.7, -3.6, 0.4);
  stand(z, stool(kit, f.navy, 0.62), -20.8, -3.1, 0);
  stand(z, stool(kit, f.navy, 0.62), -19.3, -2.45, 0);

  await kit.pause();
  // ---- the gyro: three rings in one another, on a pillar, turning.
  const pillar = new THREE.Group();
  drumOf(pillar, 0.36, 0.08, f.black, 0, 0.04, 0, 24);
  drumOf(pillar, 0.2, 0.78, f.steelDark, 0, 0.46, 0, 18, 0.15);
  drumOf(pillar, 0.26, 0.06, f.brass, 0, 0.86, 0, 24);
  block(pillar, new THREE.TorusGeometry(0.46, 0.02, 8, 36), f.brass, 0, 1.36, 0);
  for (const s2 of [-1, 1]) rod(pillar, V(s2 * 0.2, 0.88, 0), V(s2 * 0.36, 1.07, 0), 0.018, f.brass, 8);
  stand(z, pillar, -11.1, -3.7, 0.6);
  const spin = new THREE.Group();
  spin.position.set(-11.1, 1.36, -3.7);
  spin.rotation.y = 0.6;
  z.group.add(spin);
  const inner = new THREE.Mesh(gyroRings(), kit.f.brass);
  inner.name = 'gyro';
  spin.add(inner);
  kit.noMerge.add(inner);
  z.ticks.push((_dt, elapsed) => inner.rotation.set(elapsed * 0.23, elapsed * 0.37, 0));

  await kit.pause();
  // ---- along the after wall: suits to starboard of the chest, and two seats that fold down.
  mount(z, L.s, cabinet(kit, 1.8, 2.15, 0.52, f.greyDark, { doors: 3, vents: true, door: f.grey, label: t('sign.bridge.suits') }), -19.6, 0, { out: 0.27 });
  for (const x of [-11.6, -10.5]) {
    const seatG = new THREE.Group();
    slab(seatG, 0.6, 1.3, 0.06, f.steelDark, 0, 1.0, 0.03, 0.014);
    slab(seatG, 0.46, 0.52, 0.09, f.navy, 0, 1.12, 0.1, 0.03);
    slab(seatG, 0.46, 0.08, 0.42, f.navy, 0, 0.48, 0.27, 0.03);
    for (const dx of [-0.24, 0.24]) rod(seatG, V(dx, 0.5, 0.44), V(dx, 0.92, 0.06), 0.009, f.bright, 6);
    for (const dx of [-0.1, 0.1]) slab(seatG, 0.045, 0.5, 0.01, f.clothSand, dx, 1.13, 0.15, 0.003);
    slab(seatG, 0.26, 0.06, 0.02, f.bright, 0, 0.88, 0.155, 0.006);
    mount(z, L.s, seatG, x, 0);
  }

  // ---- two screens hung over the rails, for whoever is standing; and stowage down each side.
  for (const [side, key, paint] of [[-1, 'bridge:decks', paintDecks], [1, 'bridge:drift', paintPlot]] as const) {
    const g = new THREE.Group();
    slab(g, 1.5, 0.92, 0.09, f.black, 0, 0, 0, 0.02);
    const face = stillScreen(s, key, 1.38, 0.8, side < 0 ? 240 : 239, paint);
    face.position.z = 0.0475;
    g.add(face);
    if (side < 0) {
      const at = new THREE.Object3D();
      at.name = DECKS;
      at.position.z = 0.052;
      g.add(at);
    }
    for (const dx of [-0.5, 0.5]) rod(g, V(dx, 0.46, 0), V(dx, 1.7, 0), 0.018, f.steelDark, 8);
    slab(g, 1.3, 0.02, 0.05, f.ledCyan, 0, -0.475, 0, 0.005);
    g.rotation.x = 0.12;
    const hold = new THREE.Group();
    hold.add(g);
    stand(z, hold, -15.2 + side * 3.6, -7.0, -side * 0.24, { y: 3.3, bare: true, ghost: true });
  }
  for (const [w, a] of [[L.w, -2.6], [L.e, -3.5]] as const) mount(z, w, crate(kit, 1.5, 0.5, 0.5, w === L.w ? f.navy : f.olive, t('sign.stow')), a, 0, { out: 0.28 });
  const helmets = new THREE.Group();
  slab(helmets, 1.5, 0.05, 0.36, f.steelDark, 0, 0, 0.19, 0.012);
  for (let i = 0; i < 3; i++) {
    const helm = block(helmets, new THREE.SphereGeometry(0.15, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), [f.enamel, f.amber, f.enamel][i], -0.48 + i * 0.48, 0.09, 0.19);
    helm.scale.y = 1.08;
    slab(helmets, 0.2, 0.09, 0.03, f.black, -0.48 + i * 0.48, 0.1, 0.325, 0.012);
  }
  mount(z, L.w, helmets, -2.6, 1.5, { ghost: true, bare: true });

  mount(z, L.s, cabinet(kit, 0.72, 1.5, 0.46, f.greyDark, { doors: 1, door: f.red }), -9.2, 0, { out: 0.24 });
  // Rolled charts, stood in a drum where the glass begins.
  const tub = new THREE.Group();
  drumOf(tub, 0.2, 0.46, f.brass, 0, 0.23, 0, 18, 0.22);
  const rolls = mulberry32(0xc4a2);
  for (let i = 0; i < 7; i++) {
    const a = rolls() * 6.3;
    block(tub, bar(V(Math.cos(a) * 0.05, 0.08, Math.sin(a) * 0.05), V(Math.cos(a) * 0.17, 0.84 + rolls() * 0.26, Math.sin(a) * 0.17), 0.026, 10), [f.paper, f.bone, f.clothSand][i % 3], 0, 0, 0);
  }
  stand(z, tub, -21.9, -7.35, 0);

  use(z, 'bridge-plot', V(-19.7, 0.95, -3.6), [1.6, 0.5, 1.6], { prompt: 'prompt.bridge.plot', range: 2.1, lines: ['orion.bridge.plot'] });
}

/** The Flight Bay: what the thrusters run on, the star tracker's lens under repair, and who is winning. */
export function dressTurret(z: ZoneBuild): void {
  const { kit } = z;
  const { f, s } = kit;
  const L = wallLines(z.zone);
  // ---- the bank down the inboard wall, and its bus overhead to the dome.
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    slab(g, 0.74, 2.1, 0.6, i % 2 ? f.greyDark : f.steelDark, 0, 1.12, 0, 0.03);
    slab(g, 0.78, 0.1, 0.64, f.black, 0, 0.05, 0, 0.01);
    for (let k = 0; k < 9; k++) slab(g, 0.56, 0.03, 0.03, f.black, 0, 0.36 + k * 0.08, 0.3, 0.005);
    slab(g, 0.56, 0.6, 0.02, f.grey, 0, 1.56, 0.305, 0.008);
    for (let k = 0; k < 6; k++) slab(g, 0.4, 0.05, 0.012, k < 4 ? f.ledAmber : f.greyDark, 0, 1.36 + k * 0.08, 0.32, 0.003);
    for (const dx of [-0.18, 0.18]) {
      drumOf(g, 0.08, 0.2, f.ceramic, dx, 2.27, 0, 14, 0.05);
      for (const y of [2.22, 2.28]) drumOf(g, 0.1, 0.02, f.ceramic, dx, y, 0, 14);
    }
    mount(z, L.e, g, 7.35 + i * 0.86, 0, { out: 0.33 });
  }
  const { group } = z;
  const ex = z.zone.x1 - 0.42;
  for (const dx of [-0.18, 0.18]) {
    block(group, bar(V(ex, 2.4, 7.2 + dx), V(ex, 2.4, 9.25 + dx), 0.022, 8), f.copper, 0, 0, 0);
    block(group, piping([V(ex, 2.4, 9.25 + dx), V(ex, 5.2, 9.25 + dx), V(-31.4, 5.2, 9.25 + dx), V(-31.4, 5.2, 8 + dx), V(-32.4, 4.9, 8 + dx)], 0.05, 0.25, 9), f.rubber, 0, 0, 0);
  }
  for (let x = -23.5; x > -31; x -= 2) slab(group, 0.08, 0.86, 0.62, f.steelDark, x, 5.55, 9.25, 0.01);

  // ---- a lens being trued on its bench, in the middle of the floor where there is room to walk round it.
  const b = bench(kit, 1.9, 0.86, 0.86, f.grey, { drawers: true });
  slab(b, 0.5, 0.06, 0.4, f.black, -0.3, 0.89, 0, 0.014);
  block(b, new THREE.TorusGeometry(0.19, 0.026, 8, 28), f.brass, -0.3, 1.14, 0);
  block(b, new THREE.CylinderGeometry(0.18, 0.18, 0.05, 28).rotateX(Math.PI / 2), f.ledCyan, -0.3, 1.14, 0);
  for (const dx of [-0.21, 0.21]) rod(b, V(-0.3 + dx, 0.9, 0), V(-0.3 + dx * 0.98, 1.14, 0), 0.016, f.brass, 8);
  slab(b, 0.12, 0.12, 0.16, f.greyDark, 0.36, 0.96, 0, 0.02);
  drumOf(b, 0.03, 0.1, f.black, 0.26, 0.98, 0, 12).rotation.z = Math.PI / 2;
  rod(b, V(0.2, 0.98, 0), V(-0.26, 1.13, 0), 0.0025, f.ledRed, 4);
  slab(b, 0.24, 0.03, 0.16, f.clothBlue, 0.62, 0.875, 0.2, 0.01).rotation.y = 0.4;
  stand(z, b, -25.7, 7.9, Math.PI / 2 + 0.12);

  // ---- spare lenses in their cases on the after wall, and over them the tally.
  const { g: rack, tops } = shelving(kit, 1.9, 1.25, 0.46, 3);
  tops.slice(0, 2).forEach((y) => {
    for (let i = 0; i < 4; i++) {
      slab(rack, 0.4, 0.3, 0.36, i === 2 ? f.olive : f.greyDark, -0.69 + i * 0.46, y + 0.15, 0, 0.02);
      block(rack, new THREE.CylinderGeometry(0.1, 0.1, 0.012, 18).rotateX(Math.PI / 2), i === 2 ? f.amber : f.steel, -0.69 + i * 0.46, y + 0.16, 0.182);
    }
  });
  mount(z, L.s, rack, -26.1, 0, { out: 0.25 });
  const tally = new THREE.Group();
  slab(tally, 1.5, 0.92, 0.04, f.steelDark, 0, 0, 0.02, 0.01);
  const board = print(s, 'turret:tally', 1.42, 0.84, 250, paintTally);
  board.position.z = 0.0415;
  tally.add(board);
  mount(z, L.s, tally, -26.1, 1.98, { ghost: true, bare: true });
  // ---- the thrusters' coolant, on the forward wall.
  const tank = new THREE.Group();
  block(tank, new THREE.CylinderGeometry(0.36, 0.36, 1.7, 22).rotateZ(Math.PI / 2), f.enamelDim, 0, 0.78, 0);
  for (const dx of [-0.85, 0.85]) block(tank, new THREE.SphereGeometry(0.36, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(dx < 0 ? Math.PI / 2 : -Math.PI / 2).scale(0.5, 1, 1), f.enamelDim, dx, 0.78, 0);
  for (const dx of [-0.5, 0.5]) {
    slab(tank, 0.16, 0.46, 0.66, f.steelDark, dx, 0.24, 0, 0.02);
    block(tank, new THREE.TorusGeometry(0.372, 0.02, 6, 26).rotateY(Math.PI / 2), f.steelDark, dx, 0.78, 0);
  }
  slab(tank, 0.7, 0.14, 0.02, f.wire.B, 0, 0.78, 0.355, 0.006);
  block(tank, piping([V(0.2, 1.12, 0), V(0.2, 1.5, 0), V(0.9, 1.5, 0), V(0.9, 3.0, -0.2)], 0.045, 0.12, 9), f.wire.B, 0, 0, 0);
  block(tank, new THREE.TorusGeometry(0.08, 0.014, 6, 14).rotateX(Math.PI / 2), f.red, 0.2, 1.3, 0);
  mount(z, L.n, tank, -24.4, 0, { out: 0.4 });
  stand(z, crate(kit, 0.62, 0.44, 0.5, f.olive), -26.4, 4.6, 0.2);

  use(z, 'turret-tally', V(-26.1, 1.98, z.zone.z1 - 0.25), [1.5, 1.0, 0.3], { prompt: 'prompt.turret.tally', range: 2.4, lines: ['orion.turret.tally'] });
}

/** The Cargo Hold: a loader parked by the loading door, a scale and a desk to check things off at, posts at the doorways, tackle on the port wall. */
export function dressCargo(z: ZoneBuild): void {
  const { kit } = z;
  const { f } = kit;
  const L = wallLines(z.zone);
  // ---- the loader: a stubby electric truck with a mast and two forks, somebody's cushion on its seat.
  const g = new THREE.Group();
  slab(g, 0.92, 0.42, 1.1, f.amber, 0, 0.42, -0.25, 0.06);
  slab(g, 0.86, 0.5, 0.36, f.greyDark, 0, 0.56, -0.72, 0.08);
  slab(g, 0.96, 0.08, 1.2, f.black, 0, 0.2, -0.22, 0.02);
  for (const s of [-1, 1]) {
    for (const [dz, r] of [[0.16, 0.2], [-0.62, 0.17]] as const) {
      block(g, new THREE.CylinderGeometry(r, r, 0.16, 20).rotateZ(Math.PI / 2), f.rubber, s * 0.43, r, dz);
      block(g, new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.17, 14).rotateZ(Math.PI / 2), f.bright, s * 0.43, r, dz);
    }
    // The mast, the cage over the driver, the forks.
    slab(g, 0.07, 1.86, 0.09, f.steelDark, s * 0.3, 1.0, 0.4, 0.014);
    rod(g, V(s * 0.4, 0.62, 0.2), V(s * 0.38, 1.82, 0.05), 0.024, f.steelDark, 8);
    rod(g, V(s * 0.4, 0.8, -0.78), V(s * 0.38, 1.82, -0.6), 0.024, f.steelDark, 8);
    rod(g, V(s * 0.38, 1.82, 0.05), V(s * 0.38, 1.82, -0.6), 0.024, f.steelDark, 8);
    slab(g, 0.11, 0.05, 0.95, f.steel, s * 0.2, 0.1, 0.95, 0.012);
    slab(g, 0.11, 0.42, 0.05, f.steel, s * 0.2, 0.28, 0.48, 0.01);
  }
  for (const y of [0.36, 1.05, 1.9]) slab(g, 0.66, 0.08, 0.06, f.steelDark, 0, y, 0.44, 0.012);
  for (let i = 0; i < 4; i++) rod(g, V(-0.38, 1.82, 0.05 - i * 0.215), V(0.38, 1.82, 0.05 - i * 0.215), 0.014, f.steelDark, 6);
  slab(g, 0.44, 0.12, 0.4, f.clothBlue, 0, 0.7, -0.34, 0.05);
  slab(g, 0.44, 0.4, 0.1, f.black, 0, 0.94, -0.56, 0.04).rotation.x = -0.14;
  rod(g, V(0, 0.62, 0.16), V(0, 0.96, 0.0), 0.022, f.black, 8);
  block(g, new THREE.TorusGeometry(0.14, 0.016, 6, 20).rotateX(1.05), f.black, 0, 0.97, -0.01);
  drumOf(g, 0.05, 0.07, f.lensAmber, 0.3, 1.87, -0.5, 14);
  for (const s of [-1, 1]) drumOf(g, 0.05, 0.03, f.enamel, s * 0.3, 0.54, 0.31, 14).rotation.x = Math.PI / 2;
  slab(g, 0.5, 0.1, 0.006, f.black, 0, 0.42, 0.302, 0.002);
  stand(z, g, -9.75, 61.1, -1.95, {});
  // Its lead, plugged into nothing much.
  block(z.group, cable([V(-9.2, 0.4, 60.6), V(-8.7, 0.05, 60.4), V(-8.2, 0.03, 60.9), V(-7.6, 0.05, 60.75), V(-7.34, 0.9, 60.75)], 0.02, 6, 5), f.rubber, 0, 0, 0);

  // ---- a scale, and the desk it reports to.
  const scale = new THREE.Group();
  slab(scale, 0.95, 0.09, 0.95, f.steelDark, 0, 0.045, 0, 0.02);
  slab(scale, 0.85, 0.02, 0.85, f.steel, 0, 0.1, 0, 0.006);
  rod(scale, V(0, 0.1, -0.44), V(0, 1.18, -0.44), 0.03, f.steelDark, 10);
  slab(scale, 0.36, 0.24, 0.09, f.greyDark, 0, 1.28, -0.42, 0.02).rotation.x = -0.25;
  slab(scale, 0.26, 0.1, 0.006, f.ledAmber, 0, 1.3, -0.371, 0.002).rotation.x = -0.25;
  stand(z, scale, -10.1, 66.0, -0.35);
  const desk = bench(kit, 1.1, 0.5, 1.02, f.composite, { shelf: true });
  slab(desk, 0.24, 0.012, 0.32, f.paper, -0.2, 1.03, 0.02, 0.003).rotation.y = 0.2;
  slab(desk, 0.18, 0.05, 0.12, f.red, 0.24, 1.05, -0.05, 0.012);
  drumOf(desk, 0.035, 0.1, f.black, 0.42, 1.07, 0.1, 10);
  stand(z, desk, -8.65, 65.95, -Math.PI / 2);

  // ---- posts at the doorways, to take the knocks the frames would.
  for (const [x, zz] of [[-22.55, 56.05], [-22.55, 59.75], [-7.85, 56.05], [-7.85, 59.75], [-17.35, 66.75], [-13.05, 66.75]] as const) {
    const post = new THREE.Group();
    drumOf(post, 0.15, 0.03, f.steelDark, 0, 0.015, 0, 16);
    drumOf(post, 0.085, 0.92, f.amber, 0, 0.48, 0, 14);
    for (const y of [0.42, 0.68]) drumOf(post, 0.088, 0.1, f.black, 0, y, 0, 14);
    block(post, new THREE.SphereGeometry(0.085, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), f.amber, 0, 0.94, 0);
    stand(z, post, x, zz, 0);
  }

  // ---- the port wall: straps on their pegs, a hose on its reel, hard hats, and a hand truck stood up under them.
  const straps = new THREE.Group();
  slab(straps, 1.7, 0.16, 0.05, f.steelDark, 0, 0, 0.025, 0.012);
  for (let i = 0; i < 6; i++) {
    const x = -0.7 + i * 0.28;
    rod(straps, V(x, 0, 0.04), V(x, 0.03, 0.15), 0.012, f.bright, 6);
    block(straps, new THREE.TorusGeometry(0.1, 0.022, 5, 16), [f.amber, f.wire.B, f.amber, f.red, f.amber, f.wire.B][i], x, -0.1 - (i % 2) * 0.04, 0.09);
  }
  mount(z, L.w, straps, 61.4, 1.72, { ghost: true, bare: true });
  const reel = new THREE.Group();
  slab(reel, 0.72, 0.72, 0.05, f.steelDark, 0, 0, 0.025, 0.014);
  block(reel, new THREE.CylinderGeometry(0.31, 0.31, 0.03, 26).rotateX(Math.PI / 2), f.red, 0, 0, 0.2);
  for (const r of [0.17, 0.215, 0.26]) block(reel, new THREE.TorusGeometry(r, 0.024, 6, 26), f.rubber, 0, 0, 0.13);
  drumOf(reel, 0.06, 0.2, f.bright, 0, 0, 0.12, 14).rotation.x = Math.PI / 2;
  mount(z, L.w, reel, 64.2, 1.35, { ghost: true, bare: true });
  const hats = new THREE.Group();
  slab(hats, 1.1, 0.1, 0.04, f.steelDark, 0, 0, 0.02, 0.01);
  for (let i = 0; i < 3; i++) {
    const hat = block(hats, new THREE.SphereGeometry(0.14, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), [f.amber, f.enamel, f.amber][i], -0.36 + i * 0.36, -0.06, 0.16);
    hat.rotation.x = 0.35;
    block(hats, new THREE.CylinderGeometry(0.175, 0.175, 0.014, 18), [f.amber, f.enamel, f.amber][i], -0.36 + i * 0.36, -0.06, 0.18).rotation.x = 0.35;
  }
  mount(z, L.w, hats, 65.9, 1.8, { ghost: true, bare: true });
  const truck = new THREE.Group();
  for (const s of [-1, 1]) {
    rod(truck, V(s * 0.2, 0.12, 0.28), V(s * 0.2, 1.3, 0.1), 0.018, f.red, 8);
    block(truck, new THREE.CylinderGeometry(0.12, 0.12, 0.05, 16).rotateZ(Math.PI / 2), f.rubber, s * 0.25, 0.12, 0.2);
  }
  for (const [y, dz] of [[0.4, 0.24], [0.75, 0.18], [1.1, 0.13]] as const) rod(truck, V(-0.2, y, dz), V(0.2, y, dz), 0.012, f.red, 6);
  slab(truck, 0.42, 0.02, 0.24, f.steel, 0, 0.03, 0.4, 0.005);
  mount(z, L.w, truck, 62.75, 0, { bare: true });

  // Empty pallets, stacked not quite straight.
  const empties = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Group();
    p.position.y = i * 0.13;
    p.rotation.y = [0, 0.07, -0.05, 0.12][i];
    for (let k = 0; k < 5; k++) slab(p, 0.94, 0.02, 0.13, f.composite, 0, 0.115, -0.4 + k * 0.2, 0.004);
    for (const dx of [-0.42, 0, 0.42]) slab(p, 0.08, 0.1, 0.9, f.compositeDark, dx, 0.055, 0, 0.006);
    empties.add(p);
  }
  stand(z, empties, -22.5, 66.25, 0.1);

  use(z, 'cargo-loader', V(-9.75, 1.0, 61.1), [1.5, 1.7, 1.5], { prompt: 'prompt.cargo.loader', range: 2.4, lines: ['orion.cargo.loader'] });
}

/** A group as its own mirror image across X, its triangles wound to match. */
function mirrored(g: THREE.Group, flip: boolean): THREE.Group {
  if (!flip) return g;
  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geo = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
    for (const attr of Object.values(geo.attributes) as THREE.BufferAttribute[]) {
      for (let i = 0; i < attr.count; i += 3) {
        for (let k = 0; k < attr.itemSize; k++) {
          const v = attr.getComponent(i + 1, k);
          attr.setComponent(i + 1, k, attr.getComponent(i + 2, k));
          attr.setComponent(i + 2, k, v);
        }
      }
    }
    mesh.geometry = geo;
    mesh.position.x *= -1;
  });
  return g;
}

/** A square picture cut to a circle, `n` sided, its place on the sheet kept. */
function disc(mesh: THREE.Mesh, n: number): void {
  const old = mesh.geometry;
  old.computeBoundingBox();
  const uv = old.getAttribute('uv') as THREE.BufferAttribute;
  let [u0, v0, u1, v1] = [1, 1, 0, 0];
  for (let i = 0; i < uv.count; i++) {
    u0 = Math.min(u0, uv.getX(i));
    u1 = Math.max(u1, uv.getX(i));
    v0 = Math.min(v0, uv.getY(i));
    v1 = Math.max(v1, uv.getY(i));
  }
  const geo = new THREE.CircleGeometry(old.boundingBox!.max.x, n);
  const next = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < next.count; i++) next.setXY(i, u0 + next.getX(i) * (u1 - u0), v0 + next.getY(i) * (v1 - v0));
  mesh.geometry = geo;
}

/** The gyro's moving part: a ring, a second across it, and the weight they carry. */
function gyroRings(): THREE.BufferGeometry {
  const parts = [new THREE.TorusGeometry(0.38, 0.016, 8, 34), new THREE.TorusGeometry(0.3, 0.014, 8, 30).rotateY(Math.PI / 2), new THREE.CylinderGeometry(0.17, 0.17, 0.07, 26), new THREE.CylinderGeometry(0.012, 0.012, 0.6, 8)];
  const pos: number[] = [];
  const nor: number[] = [];
  for (const p of parts) {
    const g = p.toNonIndexed();
    pos.push(...(g.getAttribute('position').array as Float32Array));
    nor.push(...(g.getAttribute('normal').array as Float32Array));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  return geo;
}

/** The ship's decks as bars: how each part of her is, for somebody standing back from the helm. */
/** Where that readout hangs, by name, for the scene that changes it (wake/cine/readout.ts). */
export const DECKS = 'bridge-decks-readout';
/** Engine, hull, power and doors, 0 to 1. Under a half the bar is amber, under two fifths red. */
export function paintDecks(g: CanvasRenderingContext2D, w: number, h: number, values: readonly number[] = [0.86, 0.7, 0.94, 0.8]): void {
  g.fillStyle = '#04161c';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#5cd1b0';
  g.lineWidth = 2;
  g.strokeRect(4, 4, w - 8, h - 8);
  (['status.engine', 'status.hull', 'status.power', 'status.doors'] as const).forEach((key, i) => {
    const y = h * (0.2 + i * 0.2);
    g.fillStyle = '#cfeee6';
    g.font = '700 17px Rajdhani, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(t(key).toUpperCase(), 14, y);
    g.globalAlpha = 0.25;
    g.fillStyle = '#5cd1b0';
    g.fillRect(w * 0.42, y - 6, w * 0.5, 12);
    g.globalAlpha = 1;
    const k = values[i];
    g.fillStyle = k < 0.4 ? '#ff5a3c' : i === 1 || k < 0.5 ? '#f0b040' : '#5cd1b0';
    g.fillRect(w * 0.42, y - 6, w * 0.5 * k, 12);
    // Empty, its frame says so.
    if (k < 0.04) {
      g.strokeStyle = '#ff5a3c';
      g.strokeRect(w * 0.42, y - 6, w * 0.5, 12);
    }
  });
}

function paintPlot(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#04161c';
  g.fillRect(0, 0, w, h);
  const c = w / 2;
  g.strokeStyle = 'rgba(92,209,176,0.55)';
  g.lineWidth = 1.5;
  for (const k of [0.2, 0.36, 0.52, 0.68, 0.84, 0.97]) {
    g.beginPath();
    g.arc(c, c, c * k, 0, Math.PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.moveTo(c + Math.cos(a) * c * 0.2, c + Math.sin(a) * c * 0.2);
    g.lineTo(c + Math.cos(a) * c * 0.97, c + Math.sin(a) * c * 0.97);
    g.stroke();
  }
  const rng = mulberry32(0x9107);
  g.fillStyle = '#cfeee6';
  for (let i = 0; i < 40; i++) g.fillRect(rng() * w, rng() * h, 2, 2);
  g.strokeStyle = '#f0b040';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(w * 0.12, h * 0.72);
  g.quadraticCurveTo(w * 0.34, h * 0.7, w * 0.52, h * 0.48);
  g.stroke();
  g.fillStyle = '#f0b040';
  g.beginPath();
  g.arc(w * 0.52, h * 0.48, 6, 0, Math.PI * 2);
  g.fill();
  g.setLineDash([6, 7]);
  g.strokeStyle = '#ff7a68';
  g.beginPath();
  g.arc(w * 0.52, h * 0.48, 34, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#ff7a68';
  g.font = '700 26px Rajdhani, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('?', w * 0.7, h * 0.32);
}

/** Rocks dodged, in fives, in three hands. */
function paintTally(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#d5d9d4';
  g.fillRect(0, 0, w, h);
  handwritten(g, t('turret.tally.title'), 12, h * 0.17, h * 0.13, '#22262a', 9);
  g.fillStyle = '#22262a';
  g.fillRect(12, h * 0.22, w - 24, 2);
  ([['staff.photo.carrow', 19, '#1f4f9a'], ['staff.photo.mbeki', 23, '#a3322a'], ['staff.photo.lead', 11, '#1d6b46']] as const).forEach(([key, n, ink], i) => {
    const y = h * (0.42 + i * 0.22);
    handwritten(g, t(key), 12, y, h * 0.095, ink, 40 + i * 9);
    g.strokeStyle = ink;
    g.lineWidth = 2.4;
    for (let k = 0; k < n; k++) {
      const x = w * 0.46 + Math.floor(k / 5) * 27 + (k % 5) * 5;
      g.beginPath();
      if (k % 5 === 4) {
        g.moveTo(x - 23, y + 2);
        g.lineTo(x - 1, y - h * 0.1);
      } else {
        g.moveTo(x, y + 2);
        g.lineTo(x + 1.5, y - h * 0.11);
      }
      g.stroke();
    }
  });
}
