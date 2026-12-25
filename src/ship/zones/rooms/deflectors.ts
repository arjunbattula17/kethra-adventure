import * as THREE from 'three';
import { EMITTER } from '../../interior/shipLayout';
import { buildShell, wallLines } from '../../interior/zoneShell';
import { block } from '../../interior/zoneKit';
import { traceHullPlan } from '../../../galaxy/title/shipPlan';
import type { ZoneBuild } from '../../interior/zoneKit';
import { Fused, bar, cable, chamferBox, fusedMaterial, lettering, paintedLight, piping } from '../../interior/fittings';
import { cart, drumOf, mount, onDeck, onWall, slab, stand, stripLamp } from '../../interior/furniture';
import { ShipSounds } from '../../../audio/shipSounds';
import { motion } from '../../../motion';
import { t } from '../../../content/strings';
import { LivePicture, V, ceilingLight, deckPaint, plate, solid, tiles, use, wallPanels, wallRun, wash } from './common';

/**
 * The Deflectors (DECISIONS D-58), off the fore corridor: a ring twice a person's height, turning slowly
 * on nothing, with the field that keeps dust off the hull standing in it like the skin of a bubble. The
 * banks beside it feed it; the board opposite shows the hull it covers, and the one square of it that
 * something got through.
 */

/** Seconds the banks take to fill once pressed, and to settle back. */
const FILL = 2.6;
const SETTLE = 9;
/** What they stand at when nobody has touched them, each its own. */
const REST = [0.52, 0.44, 0.6, 0.38, 0.55] as const;

export async function buildDeflectors(z: ZoneBuild): Promise<void> {
  const { zone: r, kit, group } = z;
  const { f, s, hazard } = kit;
  await buildShell(z, { lamps: false, seams: false });
  const L = wallLines(r);
  const steel = plate(kit, 0.85, 1.0, 1.25);
  const night = plate(kit, 0.6, 0.78, 1.05, true);

  tiles(z, r.x0 + 0.5, r.z0 + 0.5, r.x1 - 0.5, r.z1 - 0.5, 1.75, [deckPaint(kit, 0x7892b4, 0.8), deckPaint(kit, 0x7892b4, 0.72)]);
  await z.kit.pause();
  for (const [w, a0, a1] of [[L.w, r.z0 + 0.3, r.z1 - 0.3], [L.e, r.z0 + 0.3, r.z1 - 0.3], [L.n, -9.8, r.x1 - 0.3]] as const) {
    wallPanels(z, w, a0, a1, 1.0, 2.86, steel, 1.5);
    wallPanels(z, w, a0, a1, 0.1, 0.9, night, 1.5);
    wallRun(z, w, a0, a1, 0.95, 0.07, 0.06, f.steelDark);
  }
  wallPanels(z, L.s, r.x0 + 0.3, r.x1 - 0.3, 0.1, 5.8, night, 1.6, 0.05);
  ceilingLight(z, -10, 6.0, 1.2, 0.28, { lens: f.lensCool, color: 0xb4d0ff, intensity: 2.6, distance: 7, pool: [3.4, 0.12] });

  await z.kit.pause();
  // ---- the emitter: a fixed cradle, and the ring that turns in it.
  const E = { ...EMITTER, y: 2.75 };
  const R = E.radius;
  const g = new THREE.Group();
  g.position.set(E.x, 0, E.z);
  group.add(g);
  slab(g, 3.6, 0.22, 1.5, f.black, 0, 0.11, 0, 0.03);
  slab(g, 3.2, 0.3, 1.16, f.steelDark, 0, 0.34, 0, 0.05);
  slab(g, 3.3, 0.03, 0.03, f.amber, 0, 0.42, 0.59, 0.006);
  slab(g, 3.3, 0.03, 0.03, f.amber, 0, 0.42, -0.59, 0.006);
  // Four yokes with rollers that the ring rides in, two under it and two over.
  for (const side of [-1, 1]) {
    for (const up of [-1, 1]) {
      const a = up < 0 ? -Math.PI / 2 + side * 0.62 : Math.PI / 2 - side * 0.55;
      const x = Math.cos(a) * (R + 0.42);
      const y = E.y + Math.sin(a) * (R + 0.42);
      const far = up < 0 ? 0.3 : z.zone.height;
      slab(g, 0.34, Math.abs(far - y) + 0.1, 0.62, f.steelDark, x * 1.08, (y + far) / 2, 0, 0.04);
      const yoke = slab(g, 0.56, 0.42, 0.72, f.greyDark, x, y, 0, 0.05);
      yoke.rotation.z = a - Math.PI / 2;
      for (const zz of [-0.24, 0.24]) {
        const roll = drumOf(g, 0.12, 0.14, f.bright, Math.cos(a) * (R + 0.27), E.y + Math.sin(a) * (R + 0.27), zz, 14);
        roll.rotation.x = Math.PI / 2;
      }
      slab(g, 0.1, 0.1, 0.02, f.ledBlue, x, y, 0.365, 0.01).rotation.z = a;
    }
  }
  const ring = new THREE.Mesh(ringShape(z, R), undefined);
  const { material, glow } = fusedMaterial();
  ring.material = material;
  ring.name = 'emitter';
  ring.position.set(E.x, E.y, E.z);
  group.add(ring);
  kit.noMerge.add(ring);
  kit.animated.add(material);
  kit.ownLight.add(material);

  await z.kit.pause();
  // The field: a skin of light across it, rippling; two layers that turn against each other.
  const skin = new THREE.MeshBasicMaterial({ map: s.lightMat.map, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true });
  const field = new THREE.Mesh(fieldShape(z, R - 0.2), skin);
  field.name = 'field';
  field.position.copy(ring.position);
  field.renderOrder = 3;
  group.add(field);
  kit.noMerge.add(field);
  kit.animated.add(skin);
  kit.ownLight.add(skin);
  const light = { zone: r.id, x: E.x, y: 2.7, z: E.z - 1.7, color: 0x66b0ff, intensity: 5, distance: 8, keep: 6 };
  kit.fixtures.push(light, { zone: r.id, x: E.x, y: 2.7, z: E.z + 1.3, color: 0x66b0ff, intensity: 4, distance: 5.5, keep: 2 });
  onDeck(z, paintedLight(s, 'pool', 6.0, 6.4, 0x4f9dff, 0.36), E.x, E.z - 0.6, 0, 0.013);
  wash(z, L.s, E.x, E.y, 6.2, 5.6, 0x3f86ff, 0.36, 0.07);
  solid(z, E.x - 2.1, E.z - 0.76, E.x + 2.1, E.z + 0.76, 5);
  z.props.push({ x0: E.x - 2.5, x1: E.x + 2.5, y0: 0, y1: 5.4, z0: E.z - 0.75, z1: E.z + 0.75 });
  const name = lettering(s, t('deflect.field'), 0.12, { opacity: 0.9 });
  name.position.set(0, 0.32, -0.5845);
  name.rotation.y = Math.PI;
  g.add(name);

  await z.kit.pause();
  // Trunks as thick as an arm, out of the plinth and down through the deck.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = E.x + side * (1.1 + i * 0.26);
      block(group, cable([V(x, 0.36, E.z + 0.5), V(x + side * 0.05, 0.42, E.z + 0.86), V(x + side * 0.1, 0.2, E.z + 1.12), V(x + side * 0.1, -0.02, E.z + 1.2)], 0.07, 9, 5), [f.rubber, f.wire.B, f.rubber][i], 0, 0, 0);
      drumOf(group, 0.11, 0.05, f.steelDark, x + side * 0.1, 0.025, E.z + 1.2, 14);
    }
  }

  // ---- the rail in front of it, and the deck painted to say why.
  const rz = 7.55;
  await z.kit.pause();
  for (const y of [1.02, 0.56]) block(group, bar(V(-12.35, y, rz), V(-8.35, y, rz), y > 1 ? 0.028 : 0.018, 10), y > 1 ? f.amber : f.steel, 0, 0, 0);
  for (let i = 0; i <= 4; i++) {
    const x = -12.35 + i;
    slab(group, 0.05, 1.02, 0.05, f.steelDark, x, 0.51, rz, 0.01);
    slab(group, 0.14, 0.02, 0.14, f.steelDark, x, 0.01, rz, 0.004);
  }
  const notice = new THREE.Group();
  slab(notice, 1.9, 0.26, 0.03, f.black, 0, 0, 0, 0.008);
  const keep = lettering(s, t('deflect.keep'), 0.075, { color: 0xe0a63a, opacity: 0.95 });
  keep.position.z = 0.0165;
  notice.add(keep);
  notice.position.set(-10.35, 0.79, rz - 0.04);
  notice.rotation.y = Math.PI;
  group.add(notice);
  solid(z, -12.45, rz - 0.06, -8.25, rz + 0.06, 1.1);
  z.props.push({ x0: -12.4, x1: -8.3, y0: 0, y1: 1.05, z0: rz - 0.05, z1: rz + 0.05 });
  const band = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 0.22), hazard);
  band.rotation.x = -Math.PI / 2;
  band.position.set(-10.35, 0.014, rz - 0.28);
  band.renderOrder = 1;
  group.add(band);

  await z.kit.pause();
  // ---- the banks, down the starboard wall: five of them, each with its charge up the front.
  const x0 = r.x1 - 0.1;
  const BANK = { z: [5.15, 6.05, 6.95, 7.85, 8.75], h: 2.6, bar: 1.5 };
  BANK.z.forEach((zz, i) => {
    const b = new THREE.Group();
    slab(b, 0.8, BANK.h, 0.62, i % 2 ? f.greyDark : f.steelDark, 0, BANK.h / 2 + 0.1, 0, 0.04);
    slab(b, 0.84, 0.12, 0.66, f.black, 0, 0.06, 0, 0.01);
    slab(b, 0.86, 0.08, 0.68, f.steel, 0, BANK.h + 0.1, 0, 0.014);
    slab(b, 0.3, BANK.bar + 0.12, 0.04, f.black, 0, 1.62, 0.32, 0.012);
    for (let k = 0; k <= 10; k++) slab(b, k % 5 ? 0.04 : 0.07, 0.008, 0.006, f.bright, 0.2, 1.62 - BANK.bar / 2 + (k * BANK.bar) / 10, 0.334, 0.001);
    for (let k = 0; k < 4; k++) slab(b, 0.56, 0.02, 0.02, f.black, 0, 0.32 + k * 0.09, 0.312, 0.004);
    // Terminals on top, and the lead away.
    for (const sx of [-0.2, 0.2]) {
      drumOf(b, 0.09, 0.16, f.ceramic, sx, BANK.h + 0.22, 0, 14, 0.06);
      drumOf(b, 0.03, 0.08, f.copper, sx, BANK.h + 0.33, 0, 10);
    }
    block(b, piping([V(-0.2, BANK.h + 0.36, 0), V(-0.2, BANK.h + 0.62, 0), V(-0.2, BANK.h + 0.62, -0.24)], 0.024, 0.07, 8), f.copper, 0, 0, 0);
    mount(z, L.e, b, zz, 0, { out: 0.33 });
  });
  block(group, bar(V(x0 - 0.08, BANK.h + 0.62, 4.6), V(x0 - 0.08, BANK.h + 0.62, 9.9), 0.05, 10), f.copper, 0, 0, 0);
  block(group, piping([V(x0 - 0.08, BANK.h + 0.62, 9.9), V(x0 - 0.08, BANK.h + 1.3, 9.9), V(E.x + 1.4, BANK.h + 1.9, 9.6)], 0.06, 0.2, 10), f.copper, 0, 0, 0);
  mount(z, L.e, titled(z, t('deflect.banks'), 2.3), 6.95, 3.66, { ghost: true, bare: true });
  await z.kit.pause();
  // The charge itself: one lit column in each, as tall as it is full.
  const column = new Fused().add(new THREE.BoxGeometry(0.02, 1, 0.2).translate(0, 0.5, 0), f.ledBlue).geometry();
  const charge = fusedMaterial();
  charge.material.emissiveIntensity = 1;
  const bars = new THREE.InstancedMesh(column, charge.material, BANK.z.length);
  bars.name = 'charge';
  bars.frustumCulled = false;
  group.add(bars);
  kit.noMerge.add(bars);
  kit.animated.add(charge.material);
  kit.ownLight.add(charge.material);

  await z.kit.pause();
  // The panel they answer to, at the end of the row by the door.
  const panel = new THREE.Group();
  slab(panel, 0.62, 0.92, 0.12, f.steelDark, 0, 0, 0.06, 0.02);
  slab(panel, 0.5, 0.42, 0.03, f.greyDark, 0, 0.12, 0.13, 0.01);
  slab(panel, 0.2, 0.2, 0.05, f.amber, 0, 0.12, 0.155, 0.02);
  drumOf(panel, 0.07, 0.05, f.ledBlue, 0, 0.12, 0.19, 18).rotation.x = Math.PI / 2;
  const push = lettering(s, t('deflect.push'), 0.036, { opacity: 0.95, plain: true });
  push.position.set(0, -0.17, 0.1225);
  panel.add(push);
  await z.kit.pause();
  for (let i = 0; i < 5; i++) slab(panel, 0.05, 0.02, 0.012, i < 3 ? f.ledGreen : f.ledAmber, -0.16 + i * 0.08, -0.28, 0.124, 0.003);
  mount(z, L.n, panel, -8.6, 1.42, { ghost: true, bare: true });
  mount(z, L.n, stripLamp(kit, 0.6, f.lensWarm), -8.6, 2.16, { ghost: true, bare: true });
  onWall(z, L.n, paintedLight(s, 'cone', 1.2, 1.4, 0xffd29a, 0.32), -8.6, 1.5, 0.05);

  await z.kit.pause();
  // ---- the hull grid, on the port wall.
  const grid = new THREE.Group();
  slab(grid, 2.5, 1.66, 0.09, f.steelDark, 0, 0, 0.045, 0.02);
  const hull = new LivePicture(z, 288, 184, 4, paintHull);
  hull.quad(grid, 2.34, 2.34 * (184 / 288), 0, 0, 288, 184).position.z = 0.0925;
  mount(z, L.w, grid, 6.9, 1.98, { ghost: true, bare: true });
  hull.finish();
  mount(z, L.w, titled(z, t('deflect.grid'), 1.5), 6.9, 2.99, { ghost: true, bare: true });
  wash(z, L.w, 6.9, 1.9, 3.6, 2.6, 0x4fa0ff, 0.24, 0.1);
  // Work left under it.
  const tools = cart(kit, f.red, 0.74, 0.46);
  await z.kit.pause();
  for (const [x, zz, len, mat] of [[-0.18, -0.1, 0.26, f.bright], [-0.06, -0.02, 0.22, f.steel], [0.1, 0.06, 0.3, f.bright]] as const) block(tools, bar(V(x, 0.832, zz), V(x + len * 0.8, 0.832, zz + len * 0.3), 0.012, 6), mat, 0, 0, 0);
  slab(tools, 0.2, 0.12, 0.14, f.black, 0.2, 0.88, -0.1, 0.02);
  slab(tools, 0.44, 0.16, 0.26, f.olive, -0.06, 0.32, 0, 0.02);
  stand(z, tools, -12.55, 5.35, Math.PI / 2 + 0.12);

  let full = 0;
  /** How far up the banks are, and how far they were as the charge was pressed. */
  let up = 0;
  let was = 0;
  let turn = 0;
  let power = 1;
  kit.withLamps.push((level) => (power = level));
  const m = new THREE.Matrix4();
  z.ticks.push((dt, elapsed) => {
    full = Math.max(0, full - dt);
    // Up over FILL, held a moment, then down to where each of them likes to stand.
    const since = FILL + SETTLE - full;
    up = full > 0 ? (since < FILL ? THREE.MathUtils.lerp(was, 1, THREE.MathUtils.smoothstep(since / FILL, 0, 1)) : 1 - THREE.MathUtils.smoothstep((since - FILL - 2.5) / (SETTLE - 2.5), 0, 1)) : 0;
    BANK.z.forEach((zz, i) => {
      // One after another, not all together.
      const k = THREE.MathUtils.clamp(up * 1.5 - i * 0.12, 0, 1);
      const rest = REST[i] + (motion.reduced ? 0 : 0.02 * Math.sin(elapsed * 0.9 + i * 1.7));
      bars.setMatrixAt(i, m.makeScale(1, THREE.MathUtils.lerp(rest, 1, k) * BANK.bar, 1).setPosition(x0 - 0.33 - 0.352, 1.62 - BANK.bar / 2, zz));
    });
    bars.instanceMatrix.needsUpdate = true;
    charge.glow.value = power * (1 + up * 0.7);
    turn += dt * (0.16 + up * 0.5) * (motion.reduced ? 0.3 : 1);
    ring.rotation.z = turn;
    field.rotation.z = -turn * 1.6;
    const breath = 0.84 + 0.16 * Math.sin(elapsed * 1.3);
    glow.value = power * (0.8 + 0.2 * breath + up * 0.6);
    skin.color.setScalar(power * (0.62 * breath + up * 0.6));
    light.intensity = 5 * (0.82 + 0.18 * breath + up * 0.5);
  });

  use(z, 'deflect-charge', V(-8.6, 1.42, r.z0 + 0.25), [0.8, 1.1, 0.4], {
    prompt: 'prompt.deflect.charge',
    range: 2.2,
    lines: ['orion.deflect.charge'],
    press: () => {
      if (full > SETTLE) return;
      full = FILL + SETTLE;
      was = up;
      ShipSounds.charge(FILL);
    },
  });
}

/** A name on a dark plate, over the thing it names. */
function titled(z: ZoneBuild, words: string, w: number): THREE.Group {
  const g = new THREE.Group();
  slab(g, w, 0.24, 0.1, z.kit.f.black, 0, 0, 0.05, 0.014);
  const sign = lettering(z.kit.s, words, 0.1, { opacity: 0.9 });
  sign.position.z = 0.1015;
  g.add(sign);
  return g;
}

/** The ring: twelve heavy segments with a lit seam between each, coils round every third, all in one piece. */
function ringShape(z: ZoneBuild, R: number): THREE.BufferGeometry {
  const { f } = z.kit;
  const a = new Fused();
  const N = 12;
  for (let i = 0; i < N; i++) {
    const at = (i / N) * Math.PI * 2;
    const arc = (Math.PI * 2) / N;
    // A segment in three straight pieces.
    for (let k = 0; k < 3; k++) {
      const b = at + ((k - 1) * arc) / 3.3;
      a.add(chamferBox((R * arc) / 3.1, 0.3, 0.5, 0.04).clone().translate(0, R, 0).rotateZ(-b), i % 3 ? f.steelDark : f.greyDark);
      a.add(new THREE.BoxGeometry((R * arc) / 3.6, 0.03, 0.12).translate(0, R - 0.158, 0).rotateZ(-b), f.ledBlue);
    }
    // The clamp over the seam, and the seam alight on both faces.
    const seam = at + arc / 2;
    a.add(chamferBox(0.14, 0.4, 0.58, 0.03).clone().translate(0, R, 0).rotateZ(-seam), f.steel);
    for (const s of [-1, 1]) a.add(new THREE.BoxGeometry(0.05, 0.26, 0.02).translate(0, R, s * 0.295).rotateZ(-seam), f.ledCyan);
    if (i % 3 === 0) {
      for (const d of [-0.16, -0.08, 0, 0.08, 0.16]) a.add(new THREE.TorusGeometry(0.31, 0.03, 6, 14).rotateY(Math.PI / 2).translate(d, R, 0).rotateZ(-at), f.copper);
    } else {
      for (const s of [-1, 1]) a.add(chamferBox(0.36, 0.14, 0.03, 0.01).clone().translate(0, R, s * 0.262).rotateZ(-at), f.grey);
    }
  }
  return a.geometry();
}

/** The field across the ring: a soft disc with brighter rags of light near its edge. Reads the shared light sheet. */
function fieldShape(z: ZoneBuild, R: number): THREE.BufferGeometry {
  const { s } = z.kit;
  const parts: THREE.BufferGeometry[] = [];
  const put = (w: number, h: number, colour: number, strength: number, at: number, d: number, off: number) => {
    const p = paintedLight(s, 'halo', w, h, colour, strength).geometry;
    p.translate(0, d, off).rotateZ(at);
    parts.push(p.toNonIndexed());
  };
  put(R * 2.5, R * 2.5, 0x3f8cff, 0.42, 0, 0, 0);
  put(R * 1.5, R * 1.5, 0x7fd0ff, 0.22, 0, 0, 0.02);
  for (let i = 0; i < 11; i++) put(1.5, 0.62, i % 2 ? 0x5fb6ff : 0x8a9cff, 0.4, (i / 11) * Math.PI * 2, R * (0.72 + 0.12 * ((i * 5) % 3)), (i % 3) * 0.012 - 0.012);
  const total = parts.reduce((n, p) => n + p.getAttribute('position').count, 0);
  const geo = new THREE.BufferGeometry();
  for (const [key, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 4]] as const) {
    const out = new Float32Array(total * size);
    let at = 0;
    for (const p of parts) {
      out.set(p.getAttribute(key).array as Float32Array, at);
      at += p.getAttribute(key).count * size;
    }
    geo.setAttribute(key, new THREE.BufferAttribute(out, size));
  }
  return geo;
}

/** Where the Wren's plan (galaxy/title/shipPlan.ts) lies on the board: its bow to the left and its port side down, so many pixels to each metre of it. */
const BOARD = { x: 147, y: 78, scale: 12.4 } as const;
const onBoard = (x: number, z: number): [number, number] => [BOARD.x - x * BOARD.scale, BOARD.y - z * BOARD.scale];
const CELL = 11;
/** Fore, on the port side: what the sign says. */
const IMPACT = onBoard(4.35, -0.45);

/** The Wren from above in squares: all of them holding but one, which says so and goes on saying so. */
function paintHull(g: CanvasRenderingContext2D, seconds: number): void {
  const w = 288;
  const h = 184;
  g.fillStyle = '#04101c';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#4f9fe0';
  g.lineWidth = 2;
  g.strokeRect(4, 4, w - 8, h - 8);
  // Slow, and never quite off: two swells a second and a half apart, not a flash.
  const pulse = motion.reduced ? 0.8 : 0.55 + 0.45 * Math.sin(seconds * 3.4) * Math.sin(seconds * 1.1);
  const lit: [x: number, y: number, hit: boolean][] = [];
  traceHullPlan(g, onBoard);
  for (let x = CELL * Math.floor(BOARD.x / CELL - 6.3 * BOARD.scale / CELL); x < w; x += CELL) {
    for (let y = BOARD.y - 6 * CELL; y < BOARD.y + 6 * CELL; y += CELL) {
      if (g.isPointInPath(x + CELL / 2, y + CELL / 2)) lit.push([x, y, IMPACT[0] >= x && IMPACT[0] < x + CELL && IMPACT[1] >= y && IMPACT[1] < y + CELL]);
    }
  }
  g.strokeStyle = 'rgba(110,190,245,0.85)';
  g.lineWidth = 1.5;
  g.stroke();
  for (const [x, y, hit] of lit) {
    const soft = 0.16 + 0.1 * Math.sin(x * 0.7 + y * 0.31 + (motion.reduced ? 0 : seconds * 0.8));
    g.fillStyle = hit ? `rgba(255,96,70,${0.35 + 0.5 * Math.abs(pulse)})` : `rgba(86,170,236,${soft})`;
    g.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
    g.strokeStyle = hit ? '#ff7a60' : 'rgba(110,190,245,0.5)';
    g.lineWidth = hit ? 2 : 1;
    g.strokeRect(x + 1.5, y + 1.5, CELL - 3, CELL - 3);
  }
  g.strokeStyle = '#ff7a60';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(IMPACT[0], IMPACT[1] + CELL * 0.7);
  g.lineTo(IMPACT[0] + 6, 162);
  g.lineTo(IMPACT[0] + 14, 162);
  g.stroke();
  g.globalAlpha = 0.55 + 0.45 * Math.abs(pulse);
  g.fillStyle = '#ff8a70';
  g.font = '700 20px Rajdhani, sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(t('deflect.hit'), IMPACT[0] + 19, 163);
  g.globalAlpha = 1;
}
