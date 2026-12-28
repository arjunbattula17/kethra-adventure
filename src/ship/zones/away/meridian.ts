import * as THREE from 'three';
import { mulberry32 } from '../../../core/rng';
import { t } from '../../../content/strings';
import { motion } from '../../../motion';
import { Fused, bar, chamferBox, decal, fusedMaterial, lettering, paintedLight, print } from '../../interior/fittings';
import { bench, crate, drumOf, mount, mug, onDeck, onWall, rod, slab, stand } from '../../interior/furniture';
import { aimTarget, block, box3, glazed } from '../../interior/zoneKit';
import type { ShipKit, ZoneBuild } from '../../interior/zoneKit';
import { buildShell, wallLines } from '../../interior/zoneShell';
import { V, solid, swivelChair, wallPanels } from '../rooms/common';
import type { Spot } from '../storyPieces';

/**
 * The Meridian (the story bible, level 5): what is left of an ARK freighter eight months cold. Three rooms in a
 * line, no power and no air, frost on everything, and whatever was put down when they left still adrift: the
 * hatch, the berths with Teo's bunk in them, and the bridge with the last log and the rack of power cells.
 *
 * Built with the Wren's own kit, in a copy of it whose lamps and light strips are dead.
 */
export interface Meridian {
  /** Where the player comes in, and goes out. */
  hatch: Spot;
  bunk: Spot;
  drawing: Spot;
  /** The locker with something worth having in it. */
  locker: Spot;
  /** The rack, and whether its one good cell is still in it. */
  rack: Spot & { cell(there: boolean): void };
}

const HULL = 0x4d5a63;

/** The Wren's kit with its lamps dead, for a ship whose power is not the Wren's. */
export function deadKit(kit: ShipKit): ShipKit {
  const dead = new THREE.MeshStandardMaterial({ color: 0x1b2126, roughness: 0.6, metalness: 0.1 });
  return { ...kit, led: dead, lens: dead };
}

/** Frost, as it grows on cold plate: thick at one edge and thinning in feathers. */
function rime(g: CanvasRenderingContext2D, w: number, h: number): void {
  const rng = mulberry32(0x1ce5);
  for (let i = 0; i < 900; i++) {
    const x = rng() * w;
    const y = h - rng() ** 1.9 * h * 0.92;
    const k = 1 - (h - y) / h;
    g.fillStyle = `rgba(235,246,255,${(0.05 + 0.26 * k) * rng()})`;
    g.beginPath();
    g.arc(x, y, 1 + rng() * 7 * k, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(240,250,255,0.35)';
  g.lineWidth = 1;
  for (let i = 0; i < 70; i++) {
    let x = rng() * w;
    let y = h;
    g.beginPath();
    g.moveTo(x, y);
    const n = 4 + Math.floor(rng() * 7);
    for (let k = 0; k < n; k++) {
      x += (rng() - 0.5) * 16;
      y -= rng() * h * 0.11;
      g.lineTo(x, y);
    }
    g.stroke();
  }
}

export async function buildMeridian(spine: ZoneBuild, berths: ZoneBuild, bridge: ZoneBuild): Promise<Meridian> {
  const { kit } = spine;
  const { f, s } = kit;
  const { material: plain, glow } = fusedMaterial();
  kit.animated.add(plain);
  kit.ownLight.add(plain);
  void glow;
  const hull = new THREE.MeshStandardMaterial({ color: HULL, roughness: 0.7, metalness: 0.15 });
  const ice = new THREE.MeshStandardMaterial({ color: 0xc9dde8, roughness: 0.35, metalness: 0 });
  await buildShell(spine, { lamps: false, cuts: [{ side: 's', lo: 82.9, hi: 85.1 }] });
  await kit.pause();
  await buildShell(berths, { lamps: false });
  await kit.pause();
  await buildShell(bridge, { lamps: false, cuts: [{ side: 'n', lo: 79, hi: 89 }] });
  await kit.pause();

  /** Frost up a wall from the deck, and icicles where there is something for them to hang from. */
  const frost = (z: ZoneBuild, side: 'n' | 's' | 'w' | 'e', a: number, wide: number, tall: number, k = 0.75) => {
    const w = wallLines(z.zone)[side];
    onWall(z, w, decal(s, 'meridian:rime', wide, tall, 256, 160, rime, 0xffffff, k), a, tall / 2, 0.05);
  };
  const icicles = (z: ZoneBuild, x: number, y: number, zz: number, n: number, seed: number, alongX = true) => {
    const rng = mulberry32(seed);
    for (let i = 0; i < n; i++) {
      const l = 0.08 + rng() * 0.34;
      const o = (i / n - 0.5) * n * 0.13 + rng() * 0.05;
      block(z.group, new THREE.ConeGeometry(0.012 + l * 0.05, l, 6).rotateX(Math.PI), ice, x + (alongX ? o : 0), y - l / 2, zz + (alongX ? 0 : o));
    }
  };

  // ---- the spine: the hatch they left open, and the stars in it.
  const S = spine.zone;
  const hx = 84;
  for (const side of [-1, 1]) slab(spine.group, 0.2, 2.7, 0.34, hull, hx + side * 1.0, 1.35, S.z1 + 0.02, 0.05);
  slab(spine.group, 2.2, 0.3, 0.34, hull, hx, 2.68, S.z1 + 0.02, 0.05);
  slab(spine.group, 2.2, 1.3, 0.12, hull, hx, 3.45, S.z1 + 0.02, 0.03);
  slab(spine.group, 2.2, 0.12, 0.4, f.steelDark, hx, 0.03, S.z1, 0.02);
  // The door itself, swung out and stuck there, with the ship's name on the inside of it.
  const leaf = new THREE.Group();
  leaf.position.set(hx - 0.92, 0, S.z1 + 0.12);
  leaf.rotation.y = -1.9;
  spine.group.add(leaf);
  slab(leaf, 1.76, 2.44, 0.12, hull, 0.9, 1.32, 0, 0.06);
  slab(leaf, 1.4, 2.0, 0.06, f.steelDark, 0.9, 1.32, 0.07, 0.03);
  drumOf(leaf, 0.24, 0.05, f.amber, 0.9, 1.3, 0.12, 20).rotation.x = Math.PI / 2;
  spine.colliders.push(box3(S.x0, 0, S.z1 - 0.25, S.x1, 3, S.z1 + 0.2));
  const L = wallLines(S);
  const [kind, name] = t('eva.sign').split(' · ');
  // Between two frames, on both sides of whoever comes in by the hatch.
  for (const [w, a] of [[L.w, 22.05], [L.e, 22.05]] as const) {
    onWall(spine, w, lettering(s, name, 0.34, { opacity: 0.75, px: 90 }), a, 2.1, 0.06);
    onWall(spine, w, lettering(s, kind, 0.12, { opacity: 0.6 }), a, 2.38, 0.06);
  }
  frost(spine, 'w', 26, 3.6, 2.4);
  frost(spine, 'e', 22, 3.4, 1.9);
  frost(spine, 'e', 26.4, 2.8, 2.6, 0.9);
  icicles(spine, 84, 2.72, 20.4, 12, 5);
  icicles(spine, 82.4, 3.9, 25, 9, 6, false);
  stand(spine, crate(kit, 0.8, 0.5, 0.6, f.olive, t('sign.ark')), 82.65, 22.1, 0.35, { bare: true });
  await kit.pause();

  // ---- the berths: three bunks a side, two high, made up and left; Teo's is the lower one abeam of the way through.
  const Bz = berths.zone;
  const bed = (x: number, zz: number, yaw: number, cloth: THREE.MeshStandardMaterial, slept: boolean) => {
    const g = new THREE.Group();
    for (const y of [0.42, 1.55]) {
      slab(g, 2.02, 0.09, 0.86, f.steelDark, 0, y, 0, 0.02);
      slab(g, 1.94, 0.13, 0.8, f.pillow, 0, y + 0.1, 0, 0.05);
      slab(g, 1.34, 0.05, 0.84, y < 1 ? cloth : f.blanket, 0.28, y + 0.18, 0, 0.022);
      slab(g, 0.42, 0.11, 0.6, f.enamelDim, -0.72, y + 0.2, 0, 0.05);
      if (y < 1 && slept) slab(g, 0.5, 0.1, 0.7, cloth, 0.1, y + 0.23, 0.05, 0.04).rotation.set(0, 0.3, 0.06);
      // Strapped down, as beds are where there may be no weight.
      for (const dx of [-0.2, 0.6]) slab(g, 0.05, 0.012, 0.86, f.amber, dx, y + 0.215, 0, 0.003);
    }
    for (const dx of [-0.98, 0.98]) for (const dz of [-0.4, 0.4]) slab(g, 0.06, 2.1, 0.06, f.steelDark, dx, 1.05, dz, 0.012);
    for (let i = 0; i < 4; i++) rod(g, V(0.9, 0.62 + i * 0.26, 0.44), V(0.62, 0.62 + i * 0.26, 0.44), 0.013, f.bright, 6);
    stand(berths, g, x, zz, yaw, { bare: true });
    return g;
  };
  bed(78.72, 13.7, Math.PI / 2, f.clothRust, false);
  bed(78.72, 16.2, Math.PI / 2, f.olive, true);
  bed(78.72, 18.6, Math.PI / 2, f.clothGrey, false);
  bed(89.28, 16.1, -Math.PI / 2, f.clothBlue, true);
  bed(89.28, 13.6, -Math.PI / 2, f.clothSand, false);
  await kit.pause();
  // Teo's bunk: the name on its rail, a scarf's twin, a shelf of books strapped in, and what is taped over it.
  const east = wallLines(Bz).e;
  const tag = lettering(s, `${t('name.teo')} · NAV`, 0.055, { color: 0xffd98a, opacity: 0.95, plain: true, px: 44 });
  tag.rotation.y = -Math.PI / 2;
  tag.position.set(88.838, 1.47, 16.1);
  berths.group.add(tag);
  const art = print(s, 'meridian:drawing', 0.4, 0.3, 300, paintHalfShip);
  onWall(berths, east, art, 16.45, 1.06, 0.075);
  for (const [da, dy, turn] of [[-0.2, 0.14, 0.7], [0.2, 0.15, -0.6], [0.19, -0.14, 0.8], [-0.2, -0.14, -0.7]] as const) {
    const tape = slab(berths.group, 0.004, 0.035, 0.09, f.amber, east.line - 0.102, 1.06 + dy, 16.45 + da, 0.001);
    tape.rotation.x = turn;
  }
  onWall(berths, east, print(s, 'meridian:chart', 0.34, 0.26, 180, paintLittleChart), 15.72, 1.12, 0.074);
  const teosLight = { zone: Bz.id, x: 88.0, y: 1.6, z: 16.3, color: 0xffcf9a, intensity: 2.2, distance: 4, own: true as const, keep: 3 };
  kit.fixtures.push(teosLight);
  // A lamp of their own, clipped to the rail, that has outlasted the ship.
  slab(berths.group, 0.06, 0.05, 0.06, f.black, 88.86, 1.36, 15.4, 0.012);
  const night = new THREE.Mesh(new Fused().add(new THREE.SphereGeometry(0.03, 12, 8), f.lensWarm).geometry(), plain);
  night.name = 'teo-lamp';
  night.position.set(88.83, 1.31, 15.4);
  berths.group.add(night);
  kit.noMerge.add(night);
  const halo = paintedLight(s, 'halo', 0.9, 0.9, 0xffc48a, 0.45);
  halo.rotation.y = -Math.PI / 2;
  halo.position.set(88.8, 1.3, 15.4);
  berths.group.add(halo);

  // A locker with its door ajar, and what they had been eating.
  const lockers = new THREE.Group();
  slab(lockers, 1.9, 1.96, 0.5, hull, 0, 0.98, 0.25, 0.02);
  for (let i = 0; i < 3; i++) {
    slab(lockers, 0.58, 1.78, 0.03, f.greyDark, -0.63 + i * 0.63, 1, i === 1 ? 0.62 : 0.51, 0.01).rotation.y = i === 1 ? -0.55 : 0;
    slab(lockers, 0.03, 0.2, 0.03, f.bright, -0.4 + i * 0.63, 1.05, i === 1 ? 0.72 : 0.54, 0.006);
  }
  mount(berths, wallLines(Bz).s, lockers, 80.6, 0);
  mount(berths, wallLines(Bz).s, benchSeat(kit), 87.6, 0);
  const table = new THREE.Group();
  slab(table, 1.5, 0.05, 0.8, f.composite, 0, 0.74, 0, 0.012);
  drumOf(table, 0.06, 0.7, f.steelDark, 0, 0.37, 0, 12);
  drumOf(table, 0.32, 0.03, f.steelDark, 0, 0.015, 0, 20);
  for (const [dx, dz, m] of [[-0.4, 0.1, f.ceramic], [0.3, -0.2, f.teal]] as const) {
    const cup = mug(m);
    cup.position.set(dx, 0.765, dz);
    table.add(cup);
    slab(table, 0.06, 0.008, 0.06, ice, dx, 0.862, dz, 0.003);
  }
  stand(berths, table, 81.7, 15.4, 0.3, { bare: true });
  frost(berths, 'n', 80.5, 4.2, 2.2);
  frost(berths, 'n', 87.8, 3.6, 1.8);
  frost(berths, 'e', 18.7, 2.4, 2.6, 0.9);
  frost(berths, 's', 88.2, 3.2, 2.0);
  icicles(berths, 84, 2.72, 12.4, 12, 9);
  icicles(berths, 88.9, 1.5, 13.6, 7, 10, false);
  await kit.pause();

  // ---- the bridge: a row of dead glass across the bow, two dead consoles, and the rack.
  const G = bridge.zone;
  glazed(bridge, 79, G.z0, 89, G.z0, 1.0, 3.2, G.height, -0.05);
  solid(bridge, 79, G.z0 - 0.4, 89, G.z0 + 0.14, G.height);
  const desk = new THREE.Group();
  slab(desk, 5.6, 0.76, 0.8, hull, 0, 0.38, 0, 0.04);
  slab(desk, 5.7, 0.05, 0.9, f.steelDark, 0, 0.785, 0, 0.016);
  for (const dx of [-1.8, 0, 1.8]) {
    const head = slab(desk, 1.3, 0.62, 0.07, f.black, dx, 1.16, 0.3, 0.02);
    head.rotation.x = -0.18;
    const pane = slab(desk, 1.16, 0.48, 0.012, f.steelDark, dx, 1.16, 0.258, 0.004);
    pane.rotation.x = -0.18;
  }
  for (let i = 0; i < 40; i++) slab(desk, 0.05, 0.014, 0.05, i % 7 ? f.grey : f.red, -2.4 + (i % 20) * 0.25, 0.816, -0.24 + Math.floor(i / 20) * 0.09, 0.004);
  // Its three seats face the glass: built facing the room, and turned.
  stand(bridge, desk, 84, 5.35, Math.PI, { bare: true });
  stand(bridge, swivelChair(kit, f.clothRust), 82.1, 6.6, Math.PI + 0.3, { bare: true });
  stand(bridge, swivelChair(kit, f.clothRust), 85.9, 6.55, Math.PI - 0.9, { bare: true });
  wallPanels(bridge, wallLines(G).s, 78.3, 82.4, 1, 2.7, f.greyDark, 1.2);
  const rack = new THREE.Group();
  slab(rack, 0.66, 2.0, 0.5, hull, 0, 1.0, 0.25, 0.03);
  slab(rack, 0.54, 1.7, 0.03, f.black, 0, 1.02, 0.5, 0.01);
  for (let i = 0; i < 4; i++) {
    slab(rack, 0.5, 0.03, 0.12, f.steelDark, 0, 0.36 + i * 0.42, 0.54, 0.008);
    if (i === 2) continue;
    // Three dead ones, cracked and white.
    drumOf(rack, 0.09, 0.3, f.greyDark, 0.02, 0.55 + i * 0.42, 0.54, 16);
    drumOf(rack, 0.094, 0.1, ice, 0.02, 0.62 + i * 0.42, 0.54, 16);
  }
  const words = lettering(s, 'POWER CELLS', 0.06, { opacity: 0.85 });
  words.position.set(0, 2.08, 0.505);
  rack.add(words);
  mount(bridge, wallLines(G).e, rack, 8.7, 0);
  const good = new THREE.Mesh(cellShape(kit), plain);
  good.name = 'power-cell';
  good.position.set(G.x1 - 0.1 - 0.54, 1.39, 8.7 + 0.02);
  bridge.group.add(good);
  kit.noMerge.add(good);
  const cellLight = { zone: G.id, x: G.x1 - 1.2, y: 1.5, z: 8.7, color: 0x6fe0a8, intensity: 3, distance: 4.5, own: true as const, keep: 2.5 };
  kit.fixtures.push(cellLight);
  // What light there is: the far glow, through the glass.
  kit.fixtures.push({ zone: G.id, x: 84, y: 2.4, z: 6.2, color: 0x9db8ff, intensity: 5, distance: 11, own: true, keep: 4 });
  onDeck(bridge, paintedLight(s, 'pool', 9, 5, 0x7f9dff, 0.34), 84, 7.4, 0, 0.016);
  frost(bridge, 'w', 7, 4.2, 2.7, 0.95);
  frost(bridge, 'w', 10.6, 2.6, 2.1);
  frost(bridge, 'e', 11, 1.8, 2.3);
  icicles(bridge, 84, 3.22, 4.3, 26, 12);
  icicles(bridge, 79.4, 3.9, 8, 10, 13, false);
  await kit.pause();

  // ---- adrift: what was put down, and has been turning in the dark since.
  const bits = new Fused();
  const { material: loose } = fusedMaterial();
  kit.animated.add(loose);
  const shapes = [
    bits.add(chamferBox(0.2, 0.02, 0.28, 0.006), f.paper).geometry(),
    new Fused().add(new THREE.CylinderGeometry(0.04, 0.036, 0.1, 12, 1, true), f.ceramic).add(new THREE.CircleGeometry(0.036, 12), f.ceramic, 0, -0.05, 0, Math.PI / 2).add(new THREE.TorusGeometry(0.026, 0.007, 5, 10), f.ceramic, 0.05, 0, 0).geometry(),
    new Fused().add(new THREE.IcosahedronGeometry(0.045, 0), ice).geometry(),
    new Fused().add(bar(V(-0.09, 0, 0), V(0.09, 0, 0), 0.011, 6), f.bright).add(chamferBox(0.05, 0.03, 0.02, 0.005), f.red, 0.09, 0, 0).geometry(),
  ];
  const rng = mulberry32(0x7eed);
  for (const [z, count] of [[spine, 5], [berths, 9], [bridge, 7]] as const) {
    const r = z.zone;
    shapes.forEach((geo, kind) => {
      const n = kind === 2 ? count * 2 : Math.ceil(count / 3);
      const mesh = new THREE.InstancedMesh(geo, loose, n);
      mesh.name = `adrift-${r.id}-${kind}`;
      mesh.frustumCulled = false;
      z.group.add(mesh);
      kit.noMerge.add(mesh);
      const at = Array.from({ length: n }, () => ({ x: r.x0 + 0.8 + rng() * (r.x1 - r.x0 - 1.6), y: 0.7 + rng() * 2.4, z: r.z0 + 0.9 + rng() * (r.z1 - r.z0 - 1.8), a: rng() * 6, b: rng() * 6, w: 0.1 + rng() * 0.25, k: 0.5 + rng() * 0.8 }));
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const put = (time: number) => {
        at.forEach((p, i) => {
          q.setFromEuler(e.set(p.a + time * p.w, p.b + time * p.w * 0.7, 0));
          m.compose(V(p.x + Math.sin(time * 0.09 + p.a) * 0.16, p.y + Math.sin(time * 0.13 + p.b) * 0.12, p.z), q, V(p.k, p.k, p.k));
          mesh.setMatrixAt(i, m);
        });
        mesh.instanceMatrix.needsUpdate = true;
      };
      put(0);
      z.ticks.push((_dt, elapsed) => {
        if (!motion.reduced) put(elapsed);
      });
    });
  }

  const spot = (z: ZoneBuild, name: string, x: number, y: number, zz: number, size: [number, number, number]): Spot => ({ target: aimTarget(z, name, ...size, x, y, zz), anchor: new THREE.Vector3(x, y + 0.3, zz) });
  return {
    hatch: spot(spine, 'meridian-hatch', hx, 1.4, S.z1 - 0.1, [2.2, 2.4, 0.6]),
    bunk: spot(berths, 'meridian-bunk', 89.1, 0.65, 15.7, [0.9, 0.7, 1.2]),
    drawing: spot(berths, 'meridian-drawing', 89.75, 1.1, 16.45, [0.4, 0.5, 0.6]),
    locker: spot(berths, 'meridian-locker', 80.6, 1.0, 19.5, [2.0, 2.0, 0.8]),
    rack: {
      ...spot(bridge, 'meridian-rack', 89.4, 1.2, 8.7, [1.0, 2.0, 1.0]),
      cell(there) {
        good.visible = there;
        cellLight.intensity = there ? 3 : 0;
      },
    },
  };
}

function benchSeat(kit: ShipKit): THREE.Group {
  return bench(kit, 1.6, 0.42, 0.46, kit.f.clothRust);
}

/** A pod's power cell: a canister with a handle, and a band that says it is charged. */
export function cellShape(kit: ShipKit): THREE.BufferGeometry {
  const { f } = kit;
  return new Fused()
    .add(new THREE.CylinderGeometry(0.09, 0.09, 0.26, 20), f.enamel)
    .add(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 20), f.steelDark, 0, -0.13, 0)
    .add(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 20), f.steelDark, 0, 0.13, 0)
    .add(new THREE.CylinderGeometry(0.0925, 0.0925, 0.035, 20, 1, true), f.ledGreen, 0, 0.03, 0)
    .add(new THREE.TorusGeometry(0.045, 0.011, 7, 16, Math.PI), f.amber, 0, 0.155, 0)
    .geometry();
}

/**
 * Half of a child's drawing of a ship with far too many windows, torn down the middle: this half is the bow,
 * with one of the two who drew it waving out of the top. The other half, with the other of them, is over the
 * player's own bunk (`stern`).
 */
export function paintHalfShip(g: CanvasRenderingContext2D, w: number, h: number, stern = false): void {
  g.fillStyle = '#e9e1c9';
  g.fillRect(0, 0, w, h);
  g.save();
  if (stern) {
    g.translate(w, 0);
    g.scale(-1, 1);
  }
  const wob = mulberry32(stern ? 41 : 23);
  const line = (pts: [number, number][], colour: string, width: number) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, y], i) => {
      const px = x * w + (wob() - 0.5) * 4;
      const py = y * h + (wob() - 0.5) * 4;
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    });
    g.stroke();
  };
  // Sky in blue crayon, side to side.
  for (let i = 0; i < 26; i++) line([[0.02 + wob() * 0.1, i / 26], [0.5, i / 26 + 0.02], [0.98 - wob() * 0.1, i / 26]], 'rgba(70,110,190,0.28)', 7);
  g.fillStyle = '#d9553f';
  g.beginPath();
  g.moveTo(0, h * 0.3);
  if (stern) {
    // Square at the back, with a block of engines on it and the fire coming out.
    g.lineTo(w * 0.66, h * 0.3);
    g.lineTo(w * 0.7, h * 0.72);
    g.lineTo(0, h * 0.72);
    g.closePath();
    g.fill();
    line([[0, 0.3], [0.66, 0.3], [0.7, 0.72], [0, 0.72]], '#5c2018', 4);
    g.fillStyle = '#77716a';
    for (const y of [0.34, 0.55]) g.fillRect(w * 0.69, h * y, w * 0.1, h * 0.14);
    for (let i = 0; i < 12; i++) {
      const y = (i < 6 ? 0.35 : 0.56) + (i % 6) * 0.024;
      line([[0.8, y], [0.87 + wob() * 0.1, y + (wob() - 0.5) * 0.05]], i % 2 ? '#f08a24' : '#e8b52c', 5);
    }
  } else {
    g.lineTo(w * 0.58, h * 0.3);
    g.quadraticCurveTo(w * 0.97, h * 0.42, w * 0.95, h * 0.54);
    g.quadraticCurveTo(w * 0.8, h * 0.72, 0, h * 0.72);
    g.closePath();
    g.fill();
    line([[0, 0.3], [0.58, 0.3], [0.86, 0.4], [0.95, 0.53], [0.8, 0.66], [0.4, 0.72], [0, 0.72]], '#5c2018', 4);
  }
  g.fillStyle = '#ffe07a';
  for (let r = 0; r < 4; r++) for (let c = 0; c < (stern ? 7 : 9 - (r % 2)); c++) g.fillRect(w * (0.03 + c * 0.083 + r * 0.012), h * (0.35 + r * 0.088), w * 0.05, h * 0.052);
  // Stars, and whoever drew this half waving out of the top of it: the taller of them is on the other's.
  for (const [x, y] of [[0.2, 0.12], [0.7, 0.14], [0.88, 0.82], [0.3, 0.88], [0.55, 0.9]]) {
    line([[x - 0.03, y], [x + 0.03, y]], '#e8b52c', 4);
    line([[x, y - 0.04], [x, y + 0.04]], '#e8b52c', 4);
  }
  const top = stern ? 0.11 : 0.15;
  line([[0.42, 0.3], [0.42, top + 0.04]], '#2b2b2b', 4);
  line([[0.36, top + 0.02], [0.42, top + 0.09], [0.48, top + 0.01]], '#2b2b2b', 4);
  g.fillStyle = '#e3a878';
  g.beginPath();
  g.arc(w * 0.42, h * top, w * 0.03, 0, Math.PI * 2);
  g.fill();
  // The tear, down the middle of the ship.
  g.fillStyle = '#2a2a2c';
  g.beginPath();
  g.moveTo(0, 0);
  for (let y = 0; y <= h; y += 9) g.lineTo(4 + wob() * 9, y);
  g.lineTo(0, h);
  g.closePath();
  g.fill();
  g.restore();
}

function paintLittleChart(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#d8cfb2';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#3a4a66';
  g.lineWidth = 1.4;
  const rng = mulberry32(0x6a9);
  for (let i = 0; i < 40; i++) {
    g.beginPath();
    g.arc(rng() * w, rng() * h, 1 + rng() * 5, 0, Math.PI * 2);
    g.stroke();
  }
  g.strokeStyle = '#b8402e';
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(8, h - 14);
  g.bezierCurveTo(w * 0.3, h * 0.5, w * 0.4, h * 0.9, w * 0.62, h * 0.52);
  g.bezierCurveTo(w * 0.72, h * 0.3, w * 0.8, h * 0.4, w - 12, 12);
  g.stroke();
}
