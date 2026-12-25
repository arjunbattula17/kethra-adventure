import * as THREE from 'three';
import { TANKS } from '../../interior/shipLayout';
import { buildShell, wallLines, wallPoint } from '../../interior/zoneShell';
import { block } from '../../interior/zoneKit';
import type { ZoneBuild } from '../../interior/zoneKit';
import { Fused, bar, cable, chamferBox, fusedMaterial, hoop, lettering, paintedLight, piping, print, stillScreen } from '../../interior/fittings';
import { barrel, bottleRack, bundle, crate, drumOf, mount, onDeck, onWall, plant, screenGround, slab, stand, stripLamp, wallShelf } from '../../interior/furniture';
import { ShipSounds } from '../../../audio/shipSounds';
import { PAINT_CONTEXT } from '../../../core/paintCanvas';
import { motion } from '../../../motion';
import { mulberry32 } from '../../../core/rng';
import { t } from '../../../content/strings';
import { V, ceilingLight, deckPaint, finish, plate, solid, tiles, use, wallPanels, wallRun, wash } from './common';

/**
 * Life Support (DECISIONS D-58), off the port passage: where the ship breathes. Four tall tanks of green
 * water stand across the far end with the light coming through them and bubbles going up; round them
 * the ducts, fans and filters that carry what they make. Someone has been keeping a plant alive by the
 * door, and has left instructions.
 */

/** How long the fans run hard after the filter panel is pressed, in seconds. */
const PURGE = 5;

export async function buildLifeSupport(z: ZoneBuild): Promise<void> {
  const { zone: r, kit, group } = z;
  const { f, s } = kit;
  await buildShell(z, { lamps: false, seams: false });
  const L = wallLines(r);
  const pale = plate(kit, 1.5, 1.75, 1.7);
  const skirt = plate(kit, 0.75, 0.95, 0.95, true);
  const duct = finish(0x8b959a, 0.5, 0.55);
  const ductDark = finish(0x5f686d, 0.55, 0.5);
  const sea = finish(0x2f7f78, 0.6);

  tiles(z, r.x0 + 0.5, r.z0 + 0.5, r.x1 - 0.5, r.z1 - 0.5, 1.75, [deckPaint(kit, 0x86a5a6, 0.86), deckPaint(kit, 0x86a5a6, 0.78)]);
  await z.kit.pause();
  for (const [w, a0, a1] of [[L.n, r.x0 + 0.3, r.x1 - 0.3], [L.s, r.x0 + 0.3, r.x1 - 0.3], [L.e, 15.5, r.z1 - 0.3]] as const) {
    wallPanels(z, w, a0, a1, 1.0, 2.86, pale, 1.5);
    wallPanels(z, w, a0, a1, 0.1, 0.9, skirt, 1.5);
    wallRun(z, w, a0, a1, 0.95, 0.07, 0.06, sea);
  }
  wallPanels(z, L.w, r.z0 + 0.3, r.z1 - 0.3, 0.1, 5.8, plate(kit, 0.6, 0.85, 0.85, true), 1.8, 0.04);
  for (const x of [-36.2, -39.6]) ceilingLight(z, x, 14.6, 1.5, 0.3, { lens: f.lensCool, color: 0xc4f2ea, intensity: 3.2, distance: 8, pool: [4.4, 0.16] });

  await z.kit.pause();
  // ---- the four tanks.
  const T = TANKS;
  const glassTop = 4.3;
  const foot = 0.72;
  // Out from the wall on a plinth they share, with a gutter along its edge.
  slab(group, 2.2, 0.16, 7.5, f.steelDark, T.x - 0.1, 0.08, 16.05, 0.03);
  slab(group, 0.1, 0.02, 7.4, f.amber, T.x + 0.93, 0.165, 16.05, 0.004);
  slab(group, 0.3, 0.012, 7.4, f.black, T.x + 1.25, 0.008, 16.05, 0.003);
  await z.kit.pause();
  for (let i = 0; i < 30; i++) slab(group, 0.26, 0.014, 0.03, f.steel, T.x + 1.25, 0.013, 12.5 + i * 0.246, 0.002);
  T.z.forEach((zz, i) => {
    const g = new THREE.Group();
    g.position.set(T.x, 0.16, zz);
    group.add(g);
    // Its foot: a bolted ring, a skirt with louvres, a gauge.
    drumOf(g, T.radius + 0.14, 0.12, f.steel, 0, 0.06, 0, 30);
    drumOf(g, T.radius + 0.08, foot - 0.12, f.steelDark, 0, 0.12 + (foot - 0.12) / 2, 0, 28);
    drumOf(g, T.radius + 0.13, 0.09, f.steel, 0, foot, 0, 30);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      drumOf(g, 0.018, 0.04, f.bright, Math.cos(a) * (T.radius + 0.1), foot + 0.06, Math.sin(a) * (T.radius + 0.1), 6);
    }
    for (let k = 0; k < 5; k++) slab(g, 0.02, 0.016, 0.46, f.black, T.radius + 0.075, 0.24 + k * 0.06, 0, 0.003);
    // Three rails up the glass, and hoops round it.
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const rail = slab(g, 0.05, glassTop - foot, 0.07, f.steel, Math.cos(a) * (T.radius + 0.035), (glassTop + foot) / 2, Math.sin(a) * (T.radius + 0.035), 0.012);
      rail.rotation.y = -a;
    }
    for (const y of [1.9, 3.1]) block(g, hoop(T.radius + 0.045, 0.07, 28), f.steel, 0, y, 0);
    // Its head: a cap, a lamp shining down through the water, and the pipe away.
    drumOf(g, T.radius + 0.13, 0.1, f.steel, 0, glassTop, 0, 30);
    drumOf(g, T.radius + 0.08, 0.42, f.steelDark, 0, glassTop + 0.25, 0, 28, T.radius - 0.12);
    drumOf(g, 0.2, 0.2, duct, 0, glassTop + 0.54, 0, 18);
    block(g, piping([V(0, glassTop + 0.5, 0), V(0, glassTop + 1.08, 0), V(-1.6, glassTop + 1.08, 0)], 0.14, 0.26, 12), duct, 0, 0, 0);
    const plateSign = new THREE.Group();
    plateSign.position.set(T.radius + 0.15, 0.52, 0);
    plateSign.rotation.y = Math.PI / 2;
    g.add(plateSign);
    slab(plateSign, 0.62, 0.15, 0.02, f.black, 0, 0, 0, 0.005);
    const words = lettering(s, `${t('life.tank')} ${i + 1}`, 0.055, { opacity: 0.95, plain: true, px: 40 });
    words.position.z = 0.0115;
    plateSign.add(words);
    solid(z, T.x - 1.2, zz - 0.92, T.x + 0.86, zz + 0.92, 3);
    z.props.push({ x0: T.x - 0.82, x1: T.x + 0.82, y0: 0.16, y1: 5, z0: zz - 0.82, z1: zz + 0.82 });
    onDeck(z, paintedLight(s, 'pool', 3.4, 2.3, 0x3fe0b8, 0.26), T.x + 2.0, zz, 0, 0.014);
  });
  wash(z, L.w, 16.05, 2.6, 8.5, 5.6, 0x2fbf9c, 0.34, 0.06);
  kit.fixtures.push(
    { zone: r.id, x: T.x + 1.7, y: 2.6, z: 14.3, color: 0x5ff0cc, intensity: 6, distance: 7.5, keep: 5 },
    { zone: r.id, x: T.x + 1.7, y: 2.6, z: 17.8, color: 0x5ff0cc, intensity: 6, distance: 7.5, keep: 5 },
  );

  await z.kit.pause();
  // The water: one picture of light coming down through it, wrapped round all four, drifting; and the
  // bubbles, which are real enough to go round the back.
  const water = waterPicture();
  const waterMat = new THREE.MeshStandardMaterial({ map: water, emissiveMap: water, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.4, metalness: 0 });
  const inside = glassTop - foot - 0.1;
  const column = new THREE.InstancedMesh(new THREE.CylinderGeometry(T.radius - 0.03, T.radius - 0.03, inside, 26, 1, true), waterMat, T.z.length);
  column.name = 'tanks';
  const bead = new Fused().add(new THREE.IcosahedronGeometry(1, 0), finish(0xd8fff4, 0.42)).geometry();
  const { material: beadMat } = fusedMaterial();
  const N = 26;
  const beads = new THREE.InstancedMesh(bead, beadMat, N * T.z.length);
  beads.name = 'bubbles';
  const surface = new THREE.InstancedMesh(new THREE.CylinderGeometry(T.radius + 0.012, T.radius + 0.012, inside, 26, 1, true), kit.glass, T.z.length);
  surface.name = 'tank-glass';
  surface.renderOrder = 3;
  const m = new THREE.Matrix4();
  T.z.forEach((zz, i) => {
    m.makeRotationY(i * 1.7).setPosition(T.x, 0.16 + (glassTop + foot) / 2, zz);
    column.setMatrixAt(i, m);
    surface.setMatrixAt(i, m);
  });
  const rng = mulberry32(0x0b81e);
  const bubbles = Array.from({ length: N * T.z.length }, (_, i) => {
    // On the side of the tank that is seen, just inside the glass.
    const a = (rng() - 0.5) * 2.5;
    return { tank: Math.floor(i / N), a, y: rng() * inside, up: 0.12 + rng() * 0.26, size: 0.007 + rng() ** 2 * 0.026, wander: rng() * 6, rate: 0.6 + rng() * 1.2 };
  });
  await z.kit.pause();
  for (const mesh of [column, beads, surface]) {
    mesh.frustumCulled = false;
    group.add(mesh);
    kit.noMerge.add(mesh);
  }
  kit.animated.add(waterMat).add(beadMat);

  await z.kit.pause();
  // ---- the fans, in a duct along the forward wall: two of them, big as a door.
  const fans: { at: THREE.Vector3; speed: number }[] = [];
  const RAD = 0.84;
  const cy = 2.0;
  const trunk = wallPoint(L.n, -38.6, 0, 0);
  slab(group, 5.2, 2.3, 0.62, ductDark, -38.6, cy, trunk.z + 0.31, 0.05);
  for (const x of [-41.1, -38.6, -36.1]) slab(group, 0.12, 2.4, 0.7, f.steelDark, x, cy, trunk.z + 0.34, 0.02);
  await z.kit.pause();
  for (const x of [-39.85, -37.35]) {
    const face = trunk.z + 0.63;
    block(group, new THREE.TorusGeometry(RAD + 0.06, 0.07, 8, 34), f.steel, x, cy, face);
    block(group, new THREE.CylinderGeometry(RAD + 0.02, RAD + 0.02, 0.02, 34).rotateX(Math.PI / 2), f.black, x, cy, face - 0.02);
    fans.push({ at: V(x, cy, face + 0.05), speed: 1 });
    // The guard: hoops and spokes.
    for (const k of [0.24, 0.44, 0.64, 0.82]) block(group, new THREE.TorusGeometry(k, 0.008, 4, 30), f.bright, x, cy, face + 0.15);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      block(group, bar(V(x - Math.cos(a) * RAD, cy - Math.sin(a) * RAD, face + 0.155), V(x + Math.cos(a) * RAD, cy + Math.sin(a) * RAD, face + 0.155), 0.009, 5), f.bright, 0, 0, 0);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      block(group, new THREE.CylinderGeometry(0.02, 0.02, 0.02, 6).rotateX(Math.PI / 2), f.bright, x + Math.cos(a) * (RAD + 0.06), cy + Math.sin(a) * (RAD + 0.06), face + 0.075);
    }
    slab(group, 0.9, 0.09, 0.012, f.amber, x, cy - RAD - 0.2, face, 0.003);
  }
  await z.kit.pause();
  // Its near end, which the door looks at: an intake grille behind a bolted frame, and a name.
  const end = -35.99;
  slab(group, 0.05, 1.5, 0.5, f.steelDark, end, 2.05, trunk.z + 0.33, 0.014);
  for (let i = 0; i < 13; i++) slab(group, 0.05, 0.05, 0.42, f.steel, end + 0.02, 1.42 + i * 0.105, trunk.z + 0.33, 0.006).rotation.z = 0.5;
  slab(group, 0.03, 0.16, 0.44, f.amber, end + 0.01, 1.1, trunk.z + 0.33, 0.006);
  for (const y of [1.02, 2.98]) block(group, piping([V(end - 0.1, y, trunk.z + 0.5), V(end + 0.22, y, trunk.z + 0.5), V(end + 0.22, y > 2 ? 4.6 : 0, trunk.z + 0.5)], 0.045, 0.1, 10), y > 2 ? f.copper : sea, 0, 0, 0);
  solid(z, -41.3, r.z0, -35.7, trunk.z + 0.86, 3.2);
  z.props.push({ x0: -41.2, x1: -36, y0: 0.8, y1: 3.2, z0: trunk.z, z1: trunk.z + 0.8 });
  const handler = lettering(s, t('life.handler'), 0.09, { opacity: 0.9 });
  handler.position.set(-39.85, 3.03, trunk.z + 0.624);
  group.add(handler);
  // Out of the top of it, up, and away over the tanks and down the room.
  for (const x of [-40.4, -36.8]) block(group, piping([V(x, 3.1, trunk.z + 0.32), V(x, 5.1, trunk.z + 0.32), V(x, 5.1, r.z1 - 0.9)], 0.27, 0.5, 14), duct, 0, 0, 0);
  await z.kit.pause();
  for (const x of [-40.4, -36.8]) for (let zz = r.z0 + 1.4; zz < r.z1 - 1; zz += 1.7) block(group, new THREE.CylinderGeometry(0.3, 0.3, 0.09, 16).rotateX(Math.PI / 2), f.steelDark, x, 5.1, zz);
  bundle(group, kit, [V(r.x0 + 0.4, 5.45, 18.9), V(-41, 5.45, 18.9), V(-37, 5.45, 18.9), V(r.x1 - 0.4, 5.45, 18.9)], [f.wire.B, f.wire.G, f.wire.Y, f.wire.R], 0.026, 0.12);

  const blade = new THREE.InstancedMesh(fanShape(z), fusedMaterial().material, fans.length);
  blade.name = 'fans';
  blade.frustumCulled = false;
  group.add(blade);
  kit.noMerge.add(blade);
  kit.animated.add(blade.material as THREE.Material);

  await z.kit.pause();
  // ---- the filter panel, on the after wall: cartridges in a rack, and the button.
  const panel = filterPanel(z, sea);
  mount(z, L.s, panel, -38.2, 0, {});
  const lamp = new THREE.MeshStandardMaterial({ color: 0x0c2a22, roughness: 0.4, metalness: 0, emissive: 0x4fe0b0, emissiveIntensity: 0.6 });
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.05, 20).rotateX(-Math.PI / 2), lamp);
  button.name = 'filter-button';
  const press = wallPoint(L.s, -38.2, 1.18, 0.4);
  button.position.copy(press);
  group.add(button);
  kit.noMerge.add(button);
  kit.animated.add(lamp);
  let purge = 0;
  let spin = 0;
  let angle = 0;
  z.ticks.push((dt, elapsed) => {
    purge = Math.max(0, purge - dt);
    // Up to speed in half a second, and down over two.
    spin = THREE.MathUtils.damp(spin, purge > 0 ? 1 : 0, purge > 0 ? 4 : 1.4, dt);
    angle += dt * (1.5 + spin * 15) * (motion.reduced ? 0.25 : 1);
    fans.forEach((fan, i) => blade.setMatrixAt(i, m.makeRotationZ(i ? -angle : angle).setPosition(fan.at)));
    blade.instanceMatrix.needsUpdate = true;
    water.offset.y -= dt * (0.012 + spin * 0.02) * (motion.reduced ? 0 : 1);
    lamp.emissiveIntensity = purge > 0 ? 1.6 : 0.55 + 0.25 * Math.sin(elapsed * 1.8);
    button.position.z = press.z + (purge > PURGE - 0.3 ? 0.018 : 0);
    const rise = 1 + spin * 1.4;
    bubbles.forEach((b, i) => {
      if (!motion.reduced) b.y += dt * b.up * rise;
      if (b.y > inside) b.y -= inside;
      const a = b.a + Math.sin(elapsed * b.rate + b.wander) * 0.05;
      const rad = T.radius - 0.012;
      // Small as they leave the bottom, larger on the way up.
      const k = b.size * (0.6 + 0.6 * (b.y / inside));
      beads.setMatrixAt(i, m.makeScale(k, k * 1.15, k).setPosition(T.x + Math.cos(a) * rad, 0.16 + foot + 0.05 + b.y, T.z[b.tank] + Math.sin(a) * rad));
    });
    beads.instanceMatrix.needsUpdate = true;
  });

  await z.kit.pause();
  // ---- the rest of that wall: air in bottles, water in drums, spares in crates.
  mount(z, L.s, bottleRack(kit, 5, t('life.oxygen'), f.enamel), -35.2, 0, { out: 0.24 });
  stand(z, barrel(kit, sea, f.enamelDim), -41.05, 19.4, 0);
  stand(z, barrel(kit, sea, f.enamelDim), -40.42, 19.45, 0.8);
  onWall(z, L.s, lettering(s, t('life.water'), 0.1, { opacity: 0.8 }), -40.7, 1.6, 0.045);
  const c = crate(kit, 0.95, 0.56, 0.62, f.greyDark, t('life.filters'));
  stand(z, c, -36.1, 17.35, -0.35);
  cartridges(c, kit.f.enamelDim, sea, 0.52);
  stand(z, crate(kit, 0.62, 0.42, 0.5, f.olive), -37.05, 17.75, 0.5);
  // The cabin's air, by the numbers.
  const board = new THREE.Group();
  slab(board, 1.2, 0.86, 0.06, f.steelDark, 0, 0, 0.03, 0.014);
  const numbers = stillScreen(s, 'life:air', 1.08, 0.74, 230, paintAir);
  numbers.position.z = 0.0625;
  board.add(numbers);
  mount(z, L.e, board, 17.3, 1.85, { ghost: true, bare: true });
  mount(z, L.s, gauges(z), -40.7, 2.3, { ghost: true, bare: true });

  await z.kit.pause();
  // ---- the plant, on its own shelf in its own light, with its instructions.
  const shelf = wallShelf(kit, 0.95, 0.34);
  const green = plant(kit, 0.62, 0x6d, f.clothRust);
  green.position.set(-0.12, 0, 0.17);
  shelf.add(green);
  const can = new THREE.Group();
  drumOf(can, 0.055, 0.12, f.brass, 0, 0.06, 0, 14);
  block(can, cable([V(0.05, 0.05, 0), V(0.1, 0.09, 0), V(0.14, 0.15, 0)], 0.01, 6, 3), f.brass, 0, 0, 0);
  block(can, cable([V(-0.05, 0.03, 0), V(-0.1, 0.07, 0), V(-0.05, 0.12, 0)], 0.007, 5, 3), f.brass, 0, 0, 0);
  can.position.set(0.3, 0, 0.17);
  shelf.add(can);
  mount(z, L.e, shelf, 18.95, 1.24, { ghost: true, bare: true });
  const label = print(s, 'life:plant', 0.34, 0.15, 150, (g, w, h) => {
    g.fillStyle = '#e8dfc6';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#7a2f22';
    g.font = '700 17px Rajdhani, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const [a, b] = t('life.plant').split(' · ');
    g.fillText(a, w / 2, h * 0.32);
    g.fillText(b, w / 2, h * 0.7);
  });
  onWall(z, L.e, label, 19.3, 1.02, 0.045);
  mount(z, L.e, stripLamp(kit, 0.7, f.lensWarm), 18.95, 2.16, { ghost: true, bare: true });
  onWall(z, L.e, paintedLight(s, 'cone', 1.3, 1.1, 0xffc6e0, 0.4), 18.95, 1.62, 0.06);

  use(z, 'life-filter', V(-38.2, 1.25, r.z1 - 0.45), [1.5, 1.3, 0.6], {
    prompt: 'prompt.life.filter',
    range: 2.3,
    lines: ['orion.life.filter'],
    press: () => {
      purge = PURGE;
      ShipSounds.fans(PURGE);
    },
  });
}

/** Light through green water, tiled round a tank: slow curtains of it, brighter toward the top. */
function waterPicture(): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', PAINT_CONTEXT)!;
  g.fillStyle = '#0d5a52';
  g.fillRect(0, 0, W, H);
  const rng = mulberry32(0x3a7e);
  const wrap = (x: number, y: number, rad: number, colour: string, a: number) => {
    // Drawn again across each edge it reaches over, so that the picture tiles both ways.
    for (const ox of [-W, 0, W]) {
      for (const oy of [-H, 0, H]) {
        if (x + ox + rad < 0 || x + ox - rad > W || y + oy + rad < 0 || y + oy - rad > H) continue;
        const soft = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        soft.addColorStop(0, colour.replace('A', String(a)));
        soft.addColorStop(1, colour.replace('A', '0'));
        g.fillStyle = soft;
        g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
    }
  };
  for (let i = 0; i < 46; i++) wrap(rng() * W, rng() * H, 24 + rng() * 44, rng() > 0.4 ? 'rgba(70,214,176,A)' : 'rgba(8,64,66,A)', 0.2 + rng() * 0.24);
  // Caustics: thin bright threads.
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 40; i++) wrap(rng() * W, rng() * H, 5 + rng() * 11, 'rgba(170,255,226,A)', 0.12 + rng() * 0.2);
  g.globalCompositeOperation = 'source-over';
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1.6);
  return texture;
}

/** A fan's hub and seven swept blades, turning about Z. */
function fanShape(z: ZoneBuild): THREE.BufferGeometry {
  const { f } = z.kit;
  const a = new Fused();
  a.add(new THREE.CylinderGeometry(0.15, 0.17, 0.1, 20).rotateX(Math.PI / 2), f.steelDark);
  a.add(new THREE.CylinderGeometry(0.06, 0.1, 0.06, 16).rotateX(Math.PI / 2), f.amber, 0, 0, 0.07);
  for (let i = 0; i < 7; i++) {
    const turn = (i / 7) * Math.PI * 2;
    // A copy: the shape itself is shared by everything of its size (props.ts).
    const blade = chamferBox(0.6, 0.24, 0.014, 0.005).clone().rotateX(0.5).rotateZ(0.16).translate(0.44, 0.03, 0).rotateZ(turn);
    a.add(blade, f.steel);
  }
  return a.geometry();
}

/** Filter cartridges stood in an open crate. */
function cartridges(g: THREE.Object3D, body: THREE.Material, band: THREE.Material, y: number): void {
  for (let i = 0; i < 8; i++) {
    const x = -0.33 + (i % 4) * 0.22;
    const zz = i < 4 ? -0.13 : 0.13;
    drumOf(g, 0.085, 0.2, body, x, y + 0.08, zz, 14);
    drumOf(g, 0.088, 0.035, band, x, y + 0.13, zz, 14);
    drumOf(g, 0.03, 0.02, band, x, y + 0.19, zz, 10);
  }
}

/** The filter rack: two rows of cartridges in their sockets, gauges, and a hooded button. */
function filterPanel(z: ZoneBuild, accent: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { f, s, hazard } = z.kit;
  slab(g, 2.5, 2.5, 0.16, f.steelDark, 0, 1.3, 0.08, 0.03);
  slab(g, 2.6, 0.1, 0.4, f.steelDark, 0, 0.05, 0.2, 0.02);
  for (const x of [-1.2, 1.2]) slab(g, 0.08, 2.4, 0.26, f.steel, x, 1.28, 0.14, 0.016);
  const title = lettering(s, t('life.filters'), 0.1, { opacity: 0.9 });
  title.position.set(0, 2.38, 0.1625);
  g.add(title);
  for (let row = 0; row < 2; row++) {
    slab(g, 2.2, 0.06, 0.2, f.steel, 0, 1.62 + row * 0.36 - 0.12, 0.2, 0.012);
    for (let i = 0; i < 8; i++) {
      const x = -0.94 + i * 0.268;
      const y = 1.62 + row * 0.36;
      drumOf(g, 0.1, 0.24, i === 5 && row === 0 ? accent : f.enamelDim, x, y + 0.02, 0.24, 14);
      drumOf(g, 0.104, 0.03, accent, x, y + 0.1, 0.24, 14);
      drumOf(g, 0.034, 0.04, f.brass, x, y + 0.155, 0.24, 8);
      slab(g, 0.03, 0.014, 0.008, i === 5 && row === 0 ? f.ledAmber : f.ledGreen, x, y - 0.15, 0.304, 0.002);
    }
  }
  // The console below: a hood, the socket for the button, two gauges.
  slab(g, 1.5, 0.52, 0.22, f.greyDark, 0, 1.16, 0.26, 0.03);
  slab(g, 1.6, 0.05, 0.32, f.steelDark, 0, 1.43, 0.3, 0.012);
  block(g, new THREE.TorusGeometry(0.11, 0.022, 8, 24), f.amber, 0, 1.18, 0.375);
  const run = lettering(s, t('life.run'), 0.045, { opacity: 0.9 });
  run.position.set(0, 0.985, 0.3725);
  g.add(run);
  for (const x of [-0.48, 0.48]) {
    block(g, new THREE.CylinderGeometry(0.13, 0.13, 0.04, 22).rotateX(Math.PI / 2), f.steel, x, 1.17, 0.385);
    const dial = print(s, 'life:dial', 0.21, 0.21, 64, paintDial);
    dial.position.set(x, 1.17, 0.4065);
    g.add(dial);
    const needle = slab(g, 0.008, 0.08, 0.004, f.red, x + 0.012, 1.19, 0.41, 0.001);
    needle.rotation.z = x < 0 ? -0.5 : -0.9;
  }
  const band = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.12), hazard);
  band.position.set(0, 0.42, 0.1625);
  band.renderOrder = 1;
  g.add(band);
  for (const x of [-0.8, -0.4, 0.4, 0.8]) block(g, piping([V(x, 0.12, 0.3), V(x, 0.72, 0.3), V(x * 0.7, 0.92, 0.3)], 0.045, 0.1, 10), Math.abs(x) > 0.5 ? accent : f.steel, 0, 0, 0);
  return g;
}

/** A row of three big gauges on a plate. */
function gauges(z: ZoneBuild): THREE.Group {
  const g = new THREE.Group();
  const { f, s } = z.kit;
  slab(g, 1.24, 0.46, 0.05, f.steelDark, 0, 0, 0.025, 0.012);
  [-0.39, 0, 0.39].forEach((x, i) => {
    block(g, new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24).rotateX(Math.PI / 2), f.brass, x, 0, 0.07);
    const dial = print(s, 'life:dial', 0.3, 0.3, 64, paintDial);
    dial.position.set(x, 0, 0.0965);
    g.add(dial);
    const needle = slab(g, 0.01, 0.12, 0.004, f.red, x + 0.02, 0.03, 0.1, 0.001);
    needle.rotation.z = [-0.4, 0.3, -1.1][i];
  });
  return g;
}

function paintDial(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#1b2023';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#d9dcd4';
  g.beginPath();
  g.arc(w / 2, h / 2, w * 0.47, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = w * 0.07;
  g.strokeStyle = '#3f8f6a';
  g.beginPath();
  g.arc(w / 2, h / 2, w * 0.36, Math.PI * 0.8, Math.PI * 1.7);
  g.stroke();
  g.strokeStyle = '#b0402f';
  g.beginPath();
  g.arc(w / 2, h / 2, w * 0.36, Math.PI * 1.72, Math.PI * 2.2);
  g.stroke();
  g.fillStyle = '#22282c';
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (0.8 + i * 0.175);
    g.fillRect(w / 2 + Math.cos(a) * w * 0.27 - 1, h / 2 + Math.sin(a) * h * 0.27 - 1, 2, 2);
  }
}

function paintAir(g: CanvasRenderingContext2D, w: number, h: number): void {
  screenGround(g, w, h, '#5fd8b8', t('life.air'));
  g.textBaseline = 'middle';
  const rows: [string, string, number][] = [['O2', '20.9 %', 0.86], ['CO2', '0.04 %', 0.12], ['H2O', '44 %', 0.5]];
  rows.forEach(([name, value, k], i) => {
    const y = h * (0.36 + i * 0.17);
    g.fillStyle = '#bff5e6';
    g.font = '700 17px Rajdhani, sans-serif';
    g.textAlign = 'left';
    g.fillText(name, 14, y);
    g.textAlign = 'right';
    g.fillText(value, w - 14, y);
    g.globalAlpha = 0.25;
    g.fillStyle = '#5fd8b8';
    g.fillRect(56, y - 5, w - 136, 10);
    g.globalAlpha = 1;
    g.fillRect(56, y - 5, (w - 136) * k, 10);
  });
  g.fillStyle = '#5fd8b8';
  g.textAlign = 'center';
  g.font = '700 22px Rajdhani, sans-serif';
  g.fillText(t('life.good'), w / 2, h * 0.88);
}
