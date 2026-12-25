import * as THREE from 'three';
import { CHART_TABLE } from '../../interior/shipLayout';
import { buildShell, wallLines } from '../../interior/zoneShell';
import { block } from '../../interior/zoneKit';
import type { ZoneBuild } from '../../interior/zoneKit';
import { Fused, bar, fusedMaterial, lettering, paintedLight, print, stillScreen } from '../../interior/fittings';
import { bin, bookRow, clipboard, crate, drumOf, monitor, mount, mug, onDeck, onWall, rod, screenGround, shelving, slab, stand, stripLamp } from '../../interior/furniture';
import { motion } from '../../../motion';
import { mulberry32 } from '../../../core/rng';
import { t } from '../../../content/strings';
import { V, arcSlab, ceilingLight, deckPaint, finish, handwritten, plate, seat, swivelChair, tiles, use, wallPanels, wallRun, wash } from './common';

/**
 * The Survey Office (DECISIONS D-58), off the Commons: what the ship was sent out to do, all of it in one
 * room. A round table with the Kessic Drift standing over it in light, turning slowly, and among its few
 * stars one that is only a question mark. Look at it and it answers, a little.
 */
export async function buildSurvey(z: ZoneBuild): Promise<void> {
  const { zone: r, kit, group } = z;
  const { f, s } = kit;
  await buildShell(z, { lamps: false, seams: false });
  const L = wallLines(r);
  const slate = plate(kit, 1.05, 1.15, 1.3);
  const wood = finish(0x5d432f, 0.76);
  const woodPale = finish(0x7a5b40, 0.74);
  const T = CHART_TABLE;

  tiles(z, r.x0 + 0.5, r.z0 + 0.5, r.x1 - 0.5, r.z1 - 0.5, 1.8, [deckPaint(kit, 0x8295ad, 0.86), deckPaint(kit, 0x8295ad, 0.78)]);
  await z.kit.pause();
  for (const [w, a0, a1] of [[L.n, r.x0 + 0.3, r.x1 - 0.3], [L.s, r.x0 + 0.3, r.x1 - 0.3], [L.e, r.z0 + 0.3, r.z1 - 0.3], [L.w, 27.4, r.z1 - 0.3], [L.w, r.z0 + 0.3, 24.6]] as const) {
    wallPanels(z, w, a0, a1, 1.0, 2.86, slate, 1.5);
    wallRun(z, w, a0, a1, 0.93, 0.08, 0.06, wood);
    wallRun(z, w, a0, a1, 2.92, 0.06, 0.05, wood);
  }
  for (const [x, zz] of [[1.2, 23.6], [8.6, 30.4]] as const) ceilingLight(z, x, zz, 1.1, 0.26, { lens: f.lensCool, color: 0xb9d2f4, intensity: 2.2, distance: 7, pool: [3.6, 0.12] });

  await z.kit.pause();
  // ---- the chart table, and round it a compass let into the floor.
  const g = new THREE.Group();
  drumOf(g, 1.02, 0.1, f.black, 0, 0.05, 0, 36);
  drumOf(g, 0.86, 0.62, f.steelDark, 0, 0.38, 0, 28, 1.02);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const fin = slab(g, 0.05, 0.56, 0.12, f.greyDark, Math.cos(a) * 0.95, 0.38, Math.sin(a) * 0.95, 0.012);
    fin.rotation.y = -a;
  }
  drumOf(g, T.radius, 0.09, f.greyDark, 0, 0.79, 0, 44, T.radius - 0.03);
  block(g, new THREE.TorusGeometry(T.radius, 0.045, 8, 48).rotateX(Math.PI / 2), wood, 0, 0.8, 0);
  drumOf(g, 1.12, 0.02, f.black, 0, 0.842, 0, 44);
  block(g, arcSlab(1.05, 1.08, 0, Math.PI * 2 - 0.001, 0.85, 0.858, 44), f.ledCyan, 0, 0, 0);
  block(g, arcSlab(0.5, 0.515, 0, Math.PI * 2 - 0.001, 0.85, 0.856, 36), f.ledCyan, 0, 0, 0);
  await z.kit.pause();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const mark = slab(g, i % 4 ? 0.04 : 0.09, 0.006, 0.008, i % 4 ? f.grey : f.amber, Math.cos(a) * 1.17, 0.8385, Math.sin(a) * 1.17, 0.001);
    mark.rotation.y = -a;
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    const eye = drumOf(g, 0.06, 0.05, f.steelDark, Math.cos(a) * 0.93, 0.87, Math.sin(a) * 0.93, 14, 0.045);
    eye.rotation.set(Math.sin(a) * -0.5, 0, Math.cos(a) * 0.5);
    drumOf(g, 0.03, 0.012, f.ledCyan, Math.cos(a) * 0.915, 0.898, Math.sin(a) * 0.915, 12);
  }
  await z.kit.pause();
  // Laid down on the rim: dividers, a rule, a pencil.
  for (const lean of [-0.12, 0.12]) block(g, bar(V(-1.14, 0.852, 0.42), V(-1.0 + lean * 0.4, 0.852, 0.62 + lean), 0.006, 6), f.brass, 0, 0, 0);
  slab(g, 0.05, 0.006, 0.34, f.clothSand, -1.12, 0.845, -0.34, 0.001).rotation.y = -0.32;
  stand(z, g, T.x, T.z, 0);
  for (const [r0, r1] of [[1.72, 1.75], [2.2, 2.215]] as const) block(group, arcSlab(r0, r1, 0, Math.PI * 2 - 0.001, 0.007, 0.0095, 56), f.brass, T.x, 0, T.z);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const long = i % 8 === 0;
    const tick = slab(group, long ? 0.38 : 0.12, 0.003, long ? 0.05 : 0.015, long ? f.amber : f.brass, T.x + Math.cos(a) * (long ? 1.99 : 1.83), 0.0085, T.z + Math.sin(a) * (long ? 1.99 : 1.83), 0.001);
    tick.rotation.y = -a;
  }

  await z.kit.pause();
  // ---- the Drift: a few dozen stars and what hangs between them, as one shape that turns.
  const { material, glow } = fusedMaterial();
  const drift = new Fused();
  const rng = mulberry32(0xd21f7);
  const SPAN = 1.05;
  const stars: THREE.Vector3[] = [];
  while (stars.length < 72) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * SPAN;
    // Few of them, and fewer toward one side: the edge of what anyone has charted.
    if (Math.cos(a - 0.9) * d > 0.52 && rng() < 0.85) continue;
    const p = V(Math.cos(a) * d, (rng() - 0.5) * 0.62 * (1 - d * 0.35), Math.sin(a) * d);
    if (stars.some((q) => q.distanceTo(p) < 0.1)) continue;
    stars.push(p);
    const k = 0.007 + rng() ** 3 * 0.018;
    drift.add(new THREE.OctahedronGeometry(k, 0), rng() > 0.82 ? f.lensWarm : rng() > 0.4 ? f.ledCyan : f.lensCool, p.x, p.y, p.z);
    // A thread down to the plane it is measured from.
    if (stars.length % 3 === 0) drift.add(bar(V(p.x, p.y, p.z), V(p.x, -0.4, p.z), 0.0012, 3), f.ledBlue);
  }
  await z.kit.pause();
  // The course: leg by leg from star to star, toward the empty side.
  const leg = [...stars].sort((p, q) => p.x * 0.62 + p.z * 0.78 - (q.x * 0.62 + q.z * 0.78)).filter((_, i) => i % 9 === 4);
  for (let i = 0; i < leg.length - 1; i++) drift.add(bar(leg[i], leg[i + 1], 0.0028, 4), f.lensAmber);
  for (const [r0, n] of [[0.36, 40], [0.7, 52], [1.04, 64]] as const) drift.add(new THREE.TorusGeometry(r0, 0.0016, 3, n).rotateX(Math.PI / 2), f.ledBlue, 0, -0.4, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI;
    drift.add(bar(V(-Math.cos(a) * 1.04, -0.4, -Math.sin(a) * 1.04), V(Math.cos(a) * 1.04, -0.4, Math.sin(a) * 1.04), 0.001, 3), f.ledBlue);
  }
  const chart = new THREE.Mesh(drift.geometry(), material);
  chart.name = 'drift-chart';
  chart.position.set(T.x, 1.42, T.z);
  group.add(chart);
  kit.noMerge.add(chart);
  kit.animated.add(material);
  kit.ownLight.add(material);
  await z.kit.pause();
  // Light standing over the table, and the haze of the Drift in it.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    const veil = paintedLight(s, 'cone', 2.3, 1.2, 0x46c8f0, 0.2);
    veil.rotation.set(0, a, Math.PI);
    veil.position.set(T.x, 1.4, T.z);
    group.add(veil);
    const haze = paintedLight(s, 'halo', 2.2, 0.85, [0x5f7bff, 0x46c8f0, 0x8a6cff][i], 0.3);
    haze.rotation.y = a + 0.5;
    haze.position.set(T.x, 1.44, T.z);
    group.add(haze);
  }
  const bed = paintedLight(s, 'pool', 2.4, 2.4, 0x46c8f0, 0.5);
  bed.rotation.x = -Math.PI / 2;
  bed.position.set(T.x, 0.862, T.z);
  group.add(bed);
  onDeck(z, paintedLight(s, 'pool', 6, 6, 0x4fb8e8, 0.3), T.x, T.z, 0, 0.012);
  kit.fixtures.push({ zone: r.id, x: T.x, y: 1.95, z: T.z, color: 0x86dcff, intensity: 5.5, distance: 7.5, keep: 6 });

  await z.kit.pause();
  // The one that is on no chart: a mark that keeps its face to whoever is looking, and a ring about it.
  const unknown = V(0.62, 0.1, 0.74);
  const mark = new THREE.Group();
  mark.name = 'unknown-star';
  const q = lettering(s, '?', 0.15, { color: 0xffc45a, opacity: 1, px: 90, plain: true });
  const ring = new THREE.Mesh(paintedLight(s, 'halo', 0.4, 0.4, 0xffb03a, 0.8).geometry, s.lightMat);
  const face = new THREE.MeshBasicMaterial({ map: s.decalMat.map, transparent: true, depthWrite: false, vertexColors: true });
  const flare = new THREE.MeshBasicMaterial({ map: s.lightMat.map, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true });
  q.material = face;
  ring.material = flare;
  q.position.z = 0.004;
  q.renderOrder = 4;
  ring.renderOrder = 3;
  mark.add(q, ring);
  await z.kit.pause();
  for (const m of [q, ring]) {
    kit.noMerge.add(m);
    kit.animated.add(m.material as THREE.Material);
    kit.ownLight.add(m.material as THREE.Material);
  }
  group.add(mark);
  let camera: THREE.Camera | null = null;
  chart.onBeforeRender = (_r, _s, cam) => {
    camera = cam;
  };
  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  let turn = 0.4;
  let heed = 0;
  let power = 1;
  kit.withLamps.push((level) => (power = level));
  z.ticks.push((dt, elapsed) => {
    // It holds still while it is being looked at.
    if (!motion.reduced) turn += dt * 0.085 * (1 - 0.85 * heed);
    chart.rotation.y = turn;
    glow.value = power * (0.92 + 0.08 * Math.sin(elapsed * 1.7));
    mark.position.copy(unknown).applyAxisAngle(UP, turn).add(chart.position);
    if (camera) {
      camera.getWorldPosition(eye);
      camera.getWorldDirection(look);
      const away = eye.clone().sub(mark.position);
      mark.rotation.y = Math.atan2(away.x, away.z);
      const seen = away.length() < 3.4 && -look.dot(away.normalize()) > 0.982;
      heed = THREE.MathUtils.damp(heed, seen ? 1 : 0, 5, dt);
    }
    // Left alone it winks slowly; looked at, it swells and beats, once a second and no faster.
    const idle = 0.62 + 0.38 * Math.sin(elapsed * 1.6);
    const beat = 0.5 + 0.5 * Math.sin(elapsed * Math.PI * 2 * 0.9);
    const k = motion.reduced ? 0.9 : THREE.MathUtils.lerp(idle, 0.8 + 0.2 * beat, heed);
    face.opacity = power * k;
    flare.color.setScalar(power * (0.35 + 0.3 * k + heed * 0.8 * beat));
    mark.scale.setScalar(1 + heed * (0.35 + (motion.reduced ? 0 : 0.16 * beat)));
  });

  await z.kit.pause();
  // ---- the fragment, under glass on its own stand by the way in.
  const lectern = new THREE.Group();
  slab(lectern, 0.52, 0.04, 0.4, f.black, 0, 0.02, 0, 0.012);
  slab(lectern, 0.16, 0.86, 0.12, f.steelDark, 0, 0.46, 0, 0.02);
  const desk = new THREE.Group();
  desk.position.set(0, 0.98, 0);
  desk.rotation.x = 0.62;
  lectern.add(desk);
  slab(desk, 0.96, 0.05, 0.56, wood, 0, 0, 0, 0.014);
  const frag = print(s, 'survey:fragment', 0.84, 0.46, 300, paintFragment);
  frag.rotation.x = -Math.PI / 2;
  frag.position.y = 0.0265;
  desk.add(frag);
  slab(desk, 0.94, 0.014, 0.02, f.brass, 0, 0.032, 0.262, 0.004);
  slab(desk, 0.94, 0.014, 0.02, f.brass, 0, 0.032, -0.262, 0.004);
  slab(desk, 0.84, 0.035, 0.07, f.brass, 0, 0.2, -0.28, 0.01);
  slab(desk, 0.76, 0.008, 0.03, f.lensWarm, 0, 0.179, -0.27, 0.002);
  await z.kit.pause();
  for (const x of [-0.38, 0.38]) rod(desk, V(x, 0.02, -0.28), V(x, 0.19, -0.3), 0.009, f.brass, 6);
  const lit = paintedLight(s, 'pool', 1.1, 0.7, 0xffd9a0, 0.35);
  lit.rotation.x = -Math.PI / 2;
  lit.position.y = 0.034;
  desk.add(lit);
  stand(z, lectern, 1.35, 24.35, -0.75);

  await z.kit.pause();
  // ---- the forward wall: the route so far, the contract, a desk.
  const route = new THREE.Group();
  slab(route, 3.3, 1.44, 0.07, f.steelDark, 0, 0, 0.035, 0.018);
  const plan = stillScreen(s, 'survey:route', 3.16, 1.3, 420, paintRoute);
  plan.position.z = 0.0725;
  route.add(plan);
  mount(z, L.n, route, 4.8, 1.98, { ghost: true, bare: true });
  wash(z, L.n, 4.8, 1.95, 4.6, 2.6, 0x59b8e0, 0.24, 0.09);
  await z.kit.pause();
  const contract = new THREE.Group();
  slab(contract, 0.74, 0.96, 0.04, wood, 0, 0, 0.02, 0.012);
  const deed = print(s, 'survey:contract', 0.6, 0.8, 210, paintContract);
  deed.position.z = 0.0415;
  contract.add(deed);
  mount(z, L.n, contract, 0.7, 1.85, { ghost: true, bare: true });
  mount(z, L.n, stripLamp(kit, 0.6, f.lensWarm), 0.7, 2.5, { ghost: true, bare: true });
  onWall(z, L.n, paintedLight(s, 'cone', 1.3, 1.5, 0xffd29a, 0.36), 0.7, 1.8, 0.05);
  mount(z, L.n, chest(z, woodPale, wood), 0.7, 0, { out: 0.4 });
  const planDesk = workDesk(z, woodPale, 0);
  mount(z, L.n, planDesk, 8.1, 0, { out: 0.36 });
  stand(z, swivelChair(kit, f.clothBlue), 7.95, 23.45, 3.0);

  await z.kit.pause();
  // ---- the far wall: photographs, and a string from each to the next.
  mount(z, L.e, pinboard(z, wood), 28.0, 1.88, { ghost: true, bare: true });
  for (const zz of [27.1, 28.9]) mount(z, L.e, stripLamp(kit, 1.2, f.lensWarm), zz, 2.78, { ghost: true, bare: true });
  onWall(z, L.e, paintedLight(s, 'cone', 3.6, 1.9, 0xffd29a, 0.36), 28.0, 1.95, 0.05);
  kit.fixtures.push({ zone: r.id, x: 9.4, y: 2.4, z: 28.0, color: 0xffd6a2, intensity: 3, distance: 6 });
  mount(z, L.e, workDesk(z, woodPale, 1), 24.95, 0, { out: 0.36 });
  stand(z, swivelChair(kit, f.clothRust), 9.05, 25.1, 1.45);
  stand(z, telescope(z), 9.7, 30.9, -0.7, { bare: true });

  // ---- the after wall: what they brought back.
  const { g: rack, tops } = shelving(kit, 3.6, 2.3, 0.5, 4);
  samples(z, rack, tops);
  mount(z, L.s, rack, 4.9, 0, { out: 0.27 });
  onWall(z, L.s, lettering(s, t('survey.samples'), 0.1, { opacity: 0.8 }), 4.9, 2.6, 0.05);
  onWall(z, L.s, paintedLight(s, 'cone', 4, 2.2, 0xbfe0ff, 0.2), 4.9, 1.8, 0.05);
  const c = crate(kit, 0.9, 0.5, 0.6, f.olive, t('sign.ark'));
  stand(z, c, 1.95, 31.35, Math.PI + 0.12);
  const small = crate(kit, 0.6, 0.36, 0.46, f.clothSand);
  stand(z, small, 1.9, 31.4, Math.PI - 0.2, { y: 0.5, ghost: true, bare: true });
  stand(z, bin(kit, f.greyDark, f.steelDark), 0.75, 31.5, 0);
  await z.kit.pause();
  // Rolled charts in a tub, by the door.
  const tub = new THREE.Group();
  drumOf(tub, 0.21, 0.5, f.greyDark, 0, 0.25, 0, 16, 0.23);
  const rolls = mulberry32(0x9d);
  for (let i = 0; i < 8; i++) {
    const a = rolls() * 6.3;
    const d = rolls() * 0.13;
    block(tub, bar(V(Math.cos(a) * d * 0.5, 0.1, Math.sin(a) * d * 0.5), V(Math.cos(a) * (d + 0.08), 0.85 + rolls() * 0.3, Math.sin(a) * (d + 0.08)), 0.026, 10), [f.paper, f.bone, f.clothSand][i % 3], 0, 0, 0);
  }
  stand(z, tub, -0.55, 28.6, 0);

  use(z, 'survey-chart', V(T.x, 1.1, T.z), [2.3, 1.3, 2.3], { prompt: 'prompt.survey.chart', range: 2.2, lines: ['orion.survey.chart'], settle: seat(T.x - 1.42, T.z - 0.1, 1.72, -Math.PI / 2, [T.x - 1.85, T.z - 0.1], { pitch: -0.2, reach: 0.9 }) });
}

const UP = new THREE.Vector3(0, 1, 0);

/** A plan chest: six shallow drawers, one not quite shut, and a lamp. */
function chest(z: ZoneBuild, front: THREE.MeshStandardMaterial, body: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { kit } = z;
  const { f, s } = kit;
  slab(g, 1.5, 0.82, 0.74, body, 0, 0.49, 0, 0.018);
  slab(g, 1.44, 0.08, 0.68, f.black, 0, 0.04, 0, 0.006);
  slab(g, 1.56, 0.04, 0.8, body, 0, 0.92, 0, 0.014);
  for (let i = 0; i < 6; i++) {
    const out = i === 3 ? 0.09 : 0;
    const y = 0.16 + i * 0.123;
    slab(g, 1.42, 0.108, 0.02 + out, front, 0, y, 0.375 + out / 2, 0.006);
    for (const x of [-0.42, 0.42]) {
      slab(g, 0.13, 0.02, 0.03, f.brass, x, y, 0.395 + out, 0.005);
      slab(g, 0.1, 0.03, 0.006, f.paper, x, y + 0.032, 0.388 + out, 0.001);
    }
  }
  const words = lettering(s, t('survey.drawers'), 0.045, { opacity: 0.85 });
  words.position.set(0, 0.84, 0.3865);
  g.add(words);
  // Charts left out on it, one held flat by a mug.
  slab(g, 0.9, 0.006, 0.56, f.paper, -0.16, 0.943, 0.02, 0.001).rotation.y = 0.05;
  slab(g, 0.7, 0.006, 0.48, f.bone, -0.05, 0.948, 0.05, 0.001).rotation.y = -0.09;
  const cup = mug(f.teal);
  cup.position.set(-0.3, 0.951, 0.16);
  g.add(cup);
  block(g, bar(V(0.12, 0.985, -0.22), V(0.66, 0.985, -0.14), 0.034, 12), f.paper, 0, 0, 0);
  block(g, bar(V(0.16, 0.98, -0.12), V(0.68, 0.98, -0.03), 0.03, 12), f.bone, 0, 0, 0);
  return g;
}

/** A desk with a terminal on it, facing +Z: `n` picks what is up on the screen and what is lying about. */
function workDesk(z: ZoneBuild, top: THREE.MeshStandardMaterial, n: number): THREE.Group {
  const g = new THREE.Group();
  const { kit } = z;
  const { f, s } = kit;
  slab(g, 1.8, 0.045, 0.72, top, 0, 0.745, 0, 0.014);
  for (const x of [-0.84, 0.84]) slab(g, 0.05, 0.72, 0.62, f.steelDark, x, 0.36, 0, 0.012);
  slab(g, 1.64, 0.3, 0.02, f.steelDark, 0, 0.55, -0.28, 0.006);
  slab(g, 0.42, 0.42, 0.58, f.greyDark, 0.6, 0.5, 0.0, 0.014);
  for (let i = 0; i < 2; i++) {
    slab(g, 0.38, 0.18, 0.02, f.grey, 0.6, 0.4 + i * 0.2, 0.295, 0.006);
    slab(g, 0.14, 0.016, 0.03, f.brass, 0.6, 0.44 + i * 0.2, 0.312, 0.004);
  }
  const head = monitor(kit, 0.62, 0.4, 0.34, `survey:screen${n}`, n ? paintSpectrum : paintSweep, { px: 200, tilt: -0.06 });
  head.position.set(-0.16, 0.768, -0.14);
  g.add(head);
  slab(g, 0.44, 0.018, 0.16, f.black, -0.16, 0.777, 0.16, 0.005);
  for (let row = 0; row < 3; row++) for (let c = 0; c < 11; c++) block(g, new THREE.BoxGeometry(0.028, 0.008, 0.032), f.grey, -0.34 + c * 0.036, 0.79, 0.12 + row * 0.04);
  // The lamp: jointed, and on.
  drumOf(g, 0.07, 0.02, f.steelDark, 0.62, 0.778, -0.2, 16);
  rod(g, V(0.62, 0.78, -0.2), V(0.74, 1.12, -0.22), 0.01, f.brass, 6);
  rod(g, V(0.74, 1.12, -0.22), V(0.46, 1.3, -0.08), 0.01, f.brass, 6);
  drumOf(g, 0.075, 0.1, f.red, 0.44, 1.26, -0.05, 16, 0.03).rotation.set(0.3, 0, 0.35);
  drumOf(g, 0.062, 0.012, f.lensWarm, 0.422, 1.212, -0.034, 14).rotation.set(0.3, 0, 0.35);
  const pool = paintedLight(s, 'pool', 1.0, 0.7, 0xffd29a, 0.5);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0.36, 0.7705, 0.04);
  g.add(pool);
  const board = clipboard(kit, 10 + n);
  board.position.set(0.3, 0.768, 0.14);
  board.rotation.y = -0.3;
  g.add(board);
  const cup = mug(n ? f.clothRust : f.clothBlue);
  cup.position.set(-0.68, 0.768, 0.12);
  g.add(cup);
  const row = bookRow(kit, 0.34, 0x60 + n, 0.22);
  row.position.set(-0.68, 0.768, -0.2);
  g.add(row);
  return g;
}

/** Photographs and notes on cork, joined up with red string. */
function pinboard(z: ZoneBuild, frame: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { f, s } = z.kit;
  const W = 3.3;
  const H = 1.5;
  slab(g, W, H, 0.03, f.composite, 0, 0, 0.015, 0.006);
  for (const [w, h, x, y] of [[W + 0.08, 0.06, 0, H / 2], [W + 0.08, 0.06, 0, -H / 2], [0.06, H, W / 2, 0], [0.06, H, -W / 2, 0]] as const) slab(g, w, h, 0.06, frame, x, y, 0.03, 0.01);
  const spots: [number, number, number, number, string][] = [
    [-1.28, 0.34, 0.44, 0.34, 'a'], [-0.66, 0.42, 0.4, 0.32, 'b'], [0.0, 0.3, 0.52, 0.4, 'c'], [0.7, 0.44, 0.42, 0.32, 'd'], [1.3, 0.28, 0.4, 0.34, 'e'],
    [-1.2, -0.34, 0.36, 0.44, 'f'], [-0.52, -0.3, 0.46, 0.34, 'g'], [0.34, -0.36, 0.4, 0.32, 'h'], [1.12, -0.34, 0.5, 0.38, 'i'],
  ];
  spots.forEach(([x, y, w, h, key], i) => {
    const p = print(s, `survey:pin-${key}`, w, h, 84, (c, pw, ph) => paintPhoto(c, pw, ph, i));
    p.position.set(x, y, 0.0335 + (i % 3) * 0.0006);
    p.rotation.z = ((i * 37) % 11) / 90 - 0.055;
    g.add(p);
    block(g, new THREE.SphereGeometry(0.014, 8, 6), i % 2 ? f.red : f.amber, x, y + h / 2 - 0.03, 0.045);
  });
  // The string: from each place to the next one that mattered, and all of it ending at the same picture.
  const path = [0, 5, 1, 6, 2, 7, 3, 8, 4, 2];
  for (let i = 0; i < path.length - 1; i++) {
    const a = spots[path[i]];
    const b = spots[path[i + 1]];
    block(g, bar(V(a[0], a[1] + a[3] / 2 - 0.03, 0.054), V(b[0], b[1] + b[3] / 2 - 0.03, 0.054), 0.004, 4), f.red, 0, 0, 0);
  }
  slab(g, 0.24, 0.17, 0.004, f.amber, 0.02, -0.02, 0.05, 0.001).rotation.z = 0.05;
  const note = lettering(s, '?', 0.11, { color: 0x1a1c20, opacity: 0.9, px: 90, plain: true });
  note.position.set(0.02, -0.02, 0.0535);
  note.rotation.z = 0.05;
  g.add(note);
  return g;
}

/** A brass telescope on a wooden tripod, pointed at nothing in the room. */
function telescope(z: ZoneBuild): THREE.Group {
  const g = new THREE.Group();
  const { f } = z.kit;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    rod(g, V(Math.cos(a) * 0.05, 1.12, Math.sin(a) * 0.05), V(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42), 0.02, f.composite, 8);
    rod(g, V(Math.cos(a) * 0.23, 0.55, Math.sin(a) * 0.23), V(0, 0.5, 0), 0.007, f.brass, 5);
  }
  drumOf(g, 0.07, 0.08, f.brass, 0, 1.15, 0, 16);
  slab(g, 0.05, 0.14, 0.09, f.brass, 0, 1.25, 0, 0.012);
  const tube = new THREE.Group();
  tube.position.y = 1.34;
  tube.rotation.x = -0.42;
  g.add(tube);
  block(tube, bar(V(0, 0, -0.4), V(0, 0, 0.52), 0.05, 16), f.enamel, 0, 0, 0);
  for (const [zz, rad, len] of [[0.52, 0.062, 0.12], [-0.42, 0.036, 0.16], [-0.53, 0.022, 0.1], [0.08, 0.055, 0.05]] as const) block(tube, new THREE.CylinderGeometry(rad, rad, len, 16).rotateX(Math.PI / 2), f.brass, 0, 0, zz);
  block(tube, new THREE.CylinderGeometry(0.052, 0.052, 0.006, 16).rotateX(Math.PI / 2), f.navy, 0, 0, 0.582);
  block(tube, bar(V(0.075, 0.03, -0.2), V(0.075, 0.03, 0.12), 0.012, 8), f.brass, 0, 0, 0);
  return g;
}

/** Cases, core tubes and lumps of other places, shelf by shelf. */
function samples(z: ZoneBuild, g: THREE.Group, tops: number[]): void {
  const { f } = z.kit;
  const rng = mulberry32(0x5a11);
  const rocks = [f.composite, f.heat[1], f.heat[2], f.clothSand, f.grey, f.olive];
  tops.forEach((y, i) => {
    let x = -1.68;
    while (x < 1.4) {
      const kind = Math.floor(rng() * 3);
      if (kind === 0) {
        // A carrying case with a handle.
        const w = 0.42;
        const h = 0.24 + rng() * 0.08;
        slab(g, w, h, 0.32, [f.olive, f.greyDark, f.amber][Math.floor(rng() * 3)], x + w / 2, y + h / 2, 0, 0.024);
        slab(g, w + 0.01, 0.02, 0.325, f.black, x + w / 2, y + h * 0.62, 0, 0.004);
        for (const dx of [-0.11, 0.11]) slab(g, 0.04, 0.06, 0.02, f.bright, x + w / 2 + dx, y + h * 0.62, 0.166, 0.004);
        slab(g, 0.12, 0.05, 0.004, f.paper, x + w / 2, y + h * 0.3, 0.1625, 0.001);
        x += w + 0.08;
      } else if (kind === 1) {
        // Core tubes stood in a rack.
        slab(g, 0.44, 0.05, 0.14, f.steelDark, x + 0.22, y + 0.04, 0.02, 0.008);
        for (let k = 0; k < 6; k++) {
          drumOf(g, 0.022, 0.26, f.enamelDim, x + 0.04 + k * 0.072, y + 0.15, 0.02, 10);
          drumOf(g, 0.0225, 0.1 + rng() * 0.12, rocks[Math.floor(rng() * rocks.length)], x + 0.04 + k * 0.072, y + 0.13, 0.02, 10);
          drumOf(g, 0.025, 0.03, f.wire.R, x + 0.04 + k * 0.072, y + 0.29, 0.02, 10);
        }
        x += 0.52;
      } else {
        // A stone on a card.
        slab(g, 0.24, 0.012, 0.2, f.black, x + 0.13, y + 0.006, 0.04, 0.003);
        const k = 0.07 + rng() * 0.05;
        const stone = block(g, new THREE.IcosahedronGeometry(k, 0), rocks[Math.floor(rng() * rocks.length)], x + 0.13, y + k * 0.8, 0.02);
        stone.rotation.set(rng() * 3, rng() * 3, 0);
        slab(g, 0.1, 0.04, 0.004, f.paper, x + 0.13, y + 0.03, 0.142, 0.001);
        x += 0.32;
      }
      if (rng() < 0.2 && i > 0) x += 0.24;
    }
  });
}

// ------------------------------------------------------------------------------------ pictures

function paintFragment(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#d8cfb6';
  g.fillRect(0, 0, w, h);
  const rng = mulberry32(0xf7a6);
  // Torn on two sides, scorched on one.
  g.fillStyle = '#2a241d';
  for (let y = 0; y < h; y += 3) g.fillRect(w - 5 - rng() * 11, y, 18, 3);
  for (let x = 0; x < w; x += 3) g.fillRect(x, h - 3 - rng() * 8, 3, 12);
  const burn = g.createRadialGradient(w, h, 4, w, h, w * 0.42);
  burn.addColorStop(0, 'rgba(40,24,10,0.85)');
  burn.addColorStop(1, 'rgba(90,60,30,0)');
  g.fillStyle = burn;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(60,80,100,0.35)';
  g.lineWidth = 1;
  for (let i = 1; i < 9; i++) g.strokeRect((w / 9) * i, 0, 0.01, h);
  for (let i = 1; i < 6; i++) g.strokeRect(0, (h / 6) * i, w, 0.01);
  g.fillStyle = '#26323e';
  for (let i = 0; i < 34; i++) {
    g.beginPath();
    g.arc(rng() * w * 0.86, h * 0.3 + rng() * h * 0.6, rng() > 0.85 ? 2.6 : 1.2, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = '#a5372a';
  g.lineWidth = 2.4;
  g.beginPath();
  g.arc(w * 0.7, h * 0.6, 17, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#a5372a';
  g.beginPath();
  g.arc(w * 0.7, h * 0.6, 3.6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1d2329';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.font = '700 21px Rajdhani, sans-serif';
  g.fillText(t('survey.fragment.1'), 12, 19);
  g.fillText(t('survey.fragment.2'), 12, 41);
}

function paintContract(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#e4ddca';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#8a7a52';
  g.lineWidth = 2;
  g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = '#1f2830';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 34px Rajdhani, sans-serif';
  g.fillText(t('survey.contract.maker'), w / 2, 40);
  g.font = '700 18px Rajdhani, sans-serif';
  g.fillText(t('survey.contract.title'), w / 2, 68);
  g.fillRect(30, 82, w - 60, 1.5);
  g.font = '600 15px Rajdhani, sans-serif';
  const words = t('survey.contract.body').split(' ');
  let line = '';
  let y = 104;
  for (const word of [...words, null]) {
    const next = word === null ? '' : line ? `${line} ${word}` : word;
    if (word === null || g.measureText(next).width > w - 44) {
      g.fillText(line, w / 2, y);
      y += 19;
      line = word ?? '';
    } else line = next;
  }
  g.fillStyle = 'rgba(31,40,48,0.5)';
  for (let i = 0; i < 3; i++) g.fillRect(28, y + 6 + i * 9, w - 56 - (i === 2 ? 60 : 0), 2);
  g.fillStyle = '#1f2830';
  g.font = '700 12px Rajdhani, sans-serif';
  g.textAlign = 'left';
  g.fillText(t('survey.contract.signed'), 26, h - 26);
  for (let i = 0; i < 3; i++) handwritten(g, ['I. Carrow', 'H. Mbeki', '- - -'][i], 78, h - 54 + i * 17, 14, '#22408a', 31 + i * 7);
  g.fillStyle = '#a5372a';
  g.beginPath();
  g.arc(w - 38, h - 38, 17, 0, Math.PI * 2);
  g.fill();
}

function paintRoute(g: CanvasRenderingContext2D, w: number, h: number): void {
  screenGround(g, w, h, '#58b7d8', t('survey.route'));
  const rng = mulberry32(0x2076);
  for (let i = 0; i < 150; i++) {
    const x = 14 + rng() * (w - 28);
    // Thinning out to the right: the edge.
    if (rng() < (x / w) ** 2 * 0.95) continue;
    g.fillStyle = `rgba(190,232,250,${0.25 + rng() * 0.6})`;
    const k = rng() > 0.9 ? 2.4 : 1.2;
    g.fillRect(x, 42 + rng() * (h - 56), k, k);
  }
  g.strokeStyle = '#f0b040';
  g.lineWidth = 2;
  const pts = [[0.05, 0.78], [0.16, 0.6], [0.27, 0.68], [0.38, 0.46], [0.5, 0.54], [0.61, 0.38], [0.72, 0.5], [0.81, 0.44]];
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)));
  g.stroke();
  for (const [x, y] of pts) {
    g.fillStyle = '#f0b040';
    g.fillRect(x * w - 3, y * h - 3, 6, 6);
  }
  g.setLineDash([5, 5]);
  g.beginPath();
  g.moveTo(0.81 * w, 0.44 * h);
  g.lineTo(0.93 * w, 0.34 * h);
  g.stroke();
  g.setLineDash([]);
  g.font = '700 24px Rajdhani, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('?', 0.945 * w, 0.32 * h);
  g.strokeStyle = 'rgba(255,96,80,0.85)';
  for (const [x, y] of [[0.33, 0.8], [0.56, 0.78], [0.7, 0.74]]) {
    g.beginPath();
    g.moveTo(x * w - 5, y * h - 5);
    g.lineTo(x * w + 5, y * h + 5);
    g.moveTo(x * w + 5, y * h - 5);
    g.lineTo(x * w - 5, y * h + 5);
    g.stroke();
  }
  g.fillStyle = '#ff7a68';
  g.font = '700 14px Rajdhani, sans-serif';
  g.fillText(t('survey.lost'), 0.53 * w, 0.9 * h);
}

function paintSweep(g: CanvasRenderingContext2D, w: number, h: number): void {
  screenGround(g, w, h, '#7fd0a8');
  g.strokeStyle = 'rgba(127,208,168,0.7)';
  g.lineWidth = 1.5;
  for (const k of [0.2, 0.34, 0.46]) {
    g.beginPath();
    g.arc(w * 0.4, h * 0.52, h * k, 0, Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(w * 0.4, h * 0.52);
  g.lineTo(w * 0.4 + h * 0.4, h * 0.3);
  g.stroke();
  g.fillStyle = '#d8ffe8';
  for (const [x, y] of [[0.3, 0.4], [0.52, 0.66], [0.44, 0.3]]) g.fillRect(w * x, h * y, 5, 5);
  for (let i = 0; i < 6; i++) g.fillRect(w * 0.74, h * (0.2 + i * 0.11), w * (0.08 + ((i * 29) % 11) / 90), 3);
}

function paintSpectrum(g: CanvasRenderingContext2D, w: number, h: number): void {
  screenGround(g, w, h, '#e0a85a');
  const rng = mulberry32(0x33);
  g.fillStyle = '#e0a85a';
  for (let i = 0; i < 30; i++) {
    const v = 0.12 + rng() * 0.2 + (Math.abs(i - 19) < 2 ? 0.42 : 0);
    g.fillRect(w * 0.08 + i * w * 0.028, h * (0.86 - v), w * 0.018, h * v);
  }
  g.fillStyle = '#ffe3b0';
  g.fillRect(w * 0.08, h * 0.87, w * 0.84, 2);
  g.fillRect(w * 0.06, h * 0.14, w * 0.4, 3);
  g.fillRect(w * 0.06, h * 0.2, w * 0.28, 3);
}

/** A small photograph: a wreck's bow, a field of dust, a world's limb, a reading. Nine of them, none quite clear. */
function paintPhoto(g: CanvasRenderingContext2D, w: number, h: number, n: number): void {
  const rng = mulberry32(0x700 + n * 31);
  g.fillStyle = n % 4 === 3 ? '#e6dfca' : '#e9e6de';
  g.fillRect(0, 0, w, h);
  const m = 4;
  g.save();
  g.beginPath();
  g.rect(m, m, w - m * 2, h - m * 3);
  g.clip();
  if (n % 4 === 3) {
    // A page of notes instead.
    for (let y = 10; y < h; y += 7) {
      g.fillStyle = 'rgba(40,50,70,0.7)';
      g.fillRect(8, y, (w - 18) * (0.5 + rng() * 0.5), 1.6);
    }
  } else {
    const dark = g.createLinearGradient(0, 0, w, h);
    dark.addColorStop(0, ['#0c1424', '#1a1028', '#101c20'][n % 3]);
    dark.addColorStop(1, ['#24406a', '#5a3560', '#2f5a58'][n % 3]);
    g.fillStyle = dark;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(255,255,255,${0.2 + rng() * 0.6})`;
      g.fillRect(rng() * w, rng() * h, 1, 1);
    }
    if (n % 3 === 0) {
      // A long dark ship, end on.
      g.fillStyle = '#05080d';
      g.beginPath();
      g.moveTo(w * 0.12, h * 0.62);
      g.lineTo(w * 0.5, h * 0.38);
      g.lineTo(w * 0.88, h * 0.46);
      g.lineTo(w * 0.86, h * 0.62);
      g.lineTo(w * 0.3, h * 0.74);
      g.fill();
      g.fillStyle = 'rgba(230,240,255,0.5)';
      g.fillRect(w * 0.5, h * 0.44, w * 0.3, 1.4);
    } else if (n % 3 === 1) {
      g.fillStyle = 'rgba(230,190,140,0.75)';
      g.beginPath();
      g.arc(w * 0.72, h * 0.9, w * 0.4, 0, Math.PI * 2);
      g.fill();
    } else {
      for (let i = 0; i < 9; i++) {
        g.fillStyle = `rgba(200,150,220,${0.1 + rng() * 0.2})`;
        g.beginPath();
        g.arc(rng() * w, rng() * h, 6 + rng() * 14, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#fff2c8';
      g.beginPath();
      g.arc(w * 0.5, h * 0.42, 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}
