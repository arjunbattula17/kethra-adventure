import * as THREE from 'three';
import { SECURITY_DESK } from '../../interior/shipLayout';
import { buildShell, wallLines } from '../../interior/zoneShell';
import { block } from '../../interior/zoneKit';
import type { ZoneBuild } from '../../interior/zoneKit';
import { bar, cable, lettering, paintedLight, print, stillScreen } from '../../interior/fittings';
import { bench, cabinet, clipboard, crate, drumOf, mount, mug, onDeck, onWall, rod, screenGround, shelving, slab, stand, stool, stripLamp } from '../../interior/furniture';
import { loadPicture } from '../../../core/TextureLibrary';
import { mulberry32 } from '../../../core/rng';
import { t } from '../../../content/strings';
import type { StringKey } from '../../../content/strings';
import { V, arcSlab, ceilingLight, deckPaint, plate, seat, solid, swivelChair, tiles, use, wallPanels, wallRun, wash } from './common';

/**
 * Security (DECISIONS D-58), off the aft spine: a dim room lit by what it watches. A curved desk under a
 * wall of monitors that go round the ship's cameras, and in the middle of them the door-lock board,
 * which has the answer to a question the player may have been asking since the first locked door.
 */

/** The cameras' stills (tools/bake-cctv.mjs): four across, three down. */
const STILLS = { cols: 4, rows: 3 } as const;
/** Seconds a monitor stays on one camera. */
const HOLD = 5.2;

export async function buildSecurity(z: ZoneBuild): Promise<void> {
  const { zone: r, kit, group } = z;
  const { f, s } = kit;
  await buildShell(z, { lamps: false, seams: false });
  const L = wallLines(r);
  const night = plate(kit, 0.75, 0.9, 1.1, true);
  const slate = plate(kit, 0.95, 1.05, 1.2);

  tiles(z, r.x0 + 0.5, r.z0 + 0.5, r.x1 - 0.5, r.z1 - 0.5, 1.75, [deckPaint(kit, 0x7f93ad, 0.82), deckPaint(kit, 0x7f93ad, 0.74)]);
  await z.kit.pause();
  for (const [w, a0, a1] of [[L.n, r.x0 + 0.3, r.x1 - 0.3], [L.s, r.x0 + 0.3, r.x1 - 0.3]] as const) {
    wallPanels(z, w, a0, a1, 0.9, 2.7, slate, 1.6);
    wallRun(z, w, a0, a1, 0.8, 0.08, 0.05, f.steelDark);
    wallRun(z, w, a0, a1, 2.78, 0.05, 0.05, f.steelDark);
    wallRun(z, w, a0, a1, 2.735, 0.018, 0.045, f.ledBlue, 0.004);
  }
  for (const x of [-10.6, -6.8]) ceilingLight(z, x, 44, 1.2, 0.28, { lens: f.lensCool, color: 0xa9c6f2, intensity: 1.15, distance: 7.5, pool: [4, 0.13] });

  await z.kit.pause();
  // ---- the wall of monitors.
  const D = SECURITY_DESK;
  const face = r.x1 - 0.1;
  wallPanels(z, L.e, r.z0 + 0.3, r.z1 - 0.3, 0.12, 3.85, night, 1.85, 0.04);
  slab(group, 0.12, 2.5, 6.3, f.steelDark, face - 0.1, 2.23, D.z, 0.03);
  for (const y of [0.98, 3.48]) slab(group, 0.2, 0.07, 6.4, f.steel, face - 0.12, y, D.z, 0.014);
  const watch = lettering(s, t('sign.sec.monitors'), 0.1, { opacity: 0.8 });
  onWall(z, L.e, watch, D.z, 3.68, 0.05);
  // Eight of them round the board, two by two on each side, each on a camera of its own.
  const stills = loadPicture('cctv/cctv.jpg');
  const picture = new THREE.MeshStandardMaterial({ map: stills, emissiveMap: stills, emissive: 0xffffff, emissiveIntensity: 0.95, roughness: 0.4, metalness: 0 });
  kit.animated.add(picture);
  const quads = new THREE.BufferGeometry();
  const place: number[] = [];
  const normal: number[] = [];
  const uv = new Float32Array(8 * 6 * 2);
  const MW = 1.02;
  const MH = MW * (144 / 256);
  const spots: [number, number][] = [];
  await z.kit.pause();
  for (const side of [-1, 1]) for (const col of [0, 1]) for (const y of [2.62, 1.82]) spots.push([D.z + side * (1.6 + col * 1.12), y]);
  for (const [zz, y] of spots) {
    slab(group, 0.09, MH + 0.09, MW + 0.07, f.black, face - 0.2, y, zz, 0.014);
    slab(group, 0.02, 0.012, 0.03, f.ledGreen, face - 0.247, y - MH / 2 - 0.028, zz + MW / 2 - 0.05, 0.002);
    const x = face - 0.2465;
    // Facing -X, so its left is toward +Z... as someone at the desk sees it, toward -Z.
    const corner = (h: number, v: number) => [x, y + (v - 0.5) * MH, zz + (h - 0.5) * MW];
    for (const [h, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      place.push(...corner(h, v));
      normal.push(-1, 0, 0);
    }
  }
  quads.setAttribute('position', new THREE.BufferAttribute(new Float32Array(place), 3));
  quads.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normal), 3));
  quads.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const show = (monitor: number, camera: number) => {
    const u0 = (camera % STILLS.cols) / STILLS.cols;
    const v0 = 1 - (Math.floor(camera / STILLS.cols) + 1) / STILLS.rows;
    [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].forEach(([h, v], i) => uv.set([u0 + (0.002 + h * 0.996) / STILLS.cols, v0 + (0.004 + v * 0.992) / STILLS.rows], (monitor * 6 + i) * 2));
    quads.getAttribute('uv').needsUpdate = true;
  };
  const showing = spots.map((_, i) => i);
  showing.forEach((camera, i) => show(i, camera));
  const wall = new THREE.Mesh(quads, picture);
  wall.name = 'monitors';
  group.add(wall);
  kit.noMerge.add(wall);
  await z.kit.pause();
  // One monitor at a time moves on to a camera none of the others is on.
  let since = 0;
  let turn = 0;
  z.ticks.push((dt) => {
    since += dt;
    if (since < HOLD / spots.length) return;
    since = 0;
    turn = (turn + 3) % spots.length;
    let next = (showing[turn] + 1) % (STILLS.cols * STILLS.rows);
    while (showing.includes(next)) next = (next + 1) % (STILLS.cols * STILLS.rows);
    showing[turn] = next;
    show(turn, next);
  });

  await z.kit.pause();
  // The board in the middle: every door in the ship, and who shut three of them.
  const boardAt = V(face - 0.26, 2.2, D.z);
  slab(group, 0.12, 1.42, 1.98, f.black, face - 0.2, boardAt.y, D.z, 0.02);
  const locks = stillScreen(s, 'sec:locks', 1.86, 1.3, 420, paintLocks);
  locks.position.copy(boardAt).add(V(-0.0045, 0, 0));
  locks.rotation.y = -Math.PI / 2;
  group.add(locks);
  slab(group, 0.05, 0.03, 1.9, f.ledRed, face - 0.27, boardAt.y - 0.69, D.z, 0.006);
  kit.fixtures.push({ zone: r.id, x: -3.3, y: 2.3, z: D.z, color: 0x7fb6ff, intensity: 5, distance: 7.5, keep: 6 });
  onDeck(z, paintedLight(s, 'pool', 6.4, 5.6, 0x5fa2ff, 0.24), -3.9, D.z, 0, 0.018);
  wash(z, L.e, D.z, 2.2, 8, 3.6, 0x5fa2ff, 0.22, 0.3);
  solid(z, face - 0.35, D.z - 3.2, r.x1, D.z + 3.2, 3.6);
  z.props.push({ x0: face - 0.3, x1: face, y0: 0.95, y1: 3.5, z0: D.z - 3.2, z1: D.z + 3.2 });

  await z.kit.pause();
  // ---- the desk, bent round whoever sits at it.
  const open = 1.06;
  const desk = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => block(desk, geo, mat, 0, 0, 0);
  add(arcSlab(1.28, D.radius, -open, open, 0.73, 0.775, 22), f.greyDark);
  add(arcSlab(1.26, 1.31, -open, open, 0.725, 0.785, 22), f.amber);
  add(arcSlab(1.86, D.radius - 0.04, -open + 0.02, open - 0.02, 0.06, 0.73, 22), f.steelDark);
  add(arcSlab(1.82, D.radius + 0.01, -open + 0.03, open - 0.03, 0, 0.07, 22), f.black);
  add(arcSlab(1.96, D.radius - 0.02, -open + 0.02, open - 0.02, 0.775, 0.99, 22), f.steelDark);
  add(arcSlab(1.93, D.radius + 0.02, -open, open, 0.99, 1.02, 22), f.steel);
  add(arcSlab(D.radius - 0.038, D.radius - 0.02, -open + 0.05, open - 0.05, 0.32, 0.345, 22), f.ledBlue);
  await z.kit.pause();
  for (const a of [-open + 0.05, open - 0.05]) turnedAt(desk, a, 1.6, 0.5, 0.7, 0.05, f.steelDark, 0.38);
  await z.kit.pause();
  // Three slanted panels of keys and lamps, and between them what the watch left on it.
  const rng = mulberry32(0x5ec);
  for (const a of [-0.62, 0, 0.62]) {
    const p = new THREE.Group();
    p.position.set(Math.cos(a) * 1.64, 0.785, Math.sin(a) * 1.64);
    p.rotation.y = -a - Math.PI / 2;
    desk.add(p);
    const top = new THREE.Group();
    top.rotation.x = 0.2;
    top.position.y = 0.03;
    p.add(top);
    slab(top, 0.66, 0.035, 0.36, f.black, 0, 0, 0, 0.008);
    for (let row = 0; row < 4; row++) {
      for (let c = 0; c < 11; c++) {
        const lit = rng();
        block(top, new THREE.BoxGeometry(0.034, 0.014, 0.034), lit > 0.93 ? f.ledAmber : lit > 0.86 ? f.ledGreen : lit > 0.82 ? f.ledRed : f.grey, -0.26 + c * 0.044, 0.023, -0.09 + row * 0.045);
      }
    }
    for (let i = 0; i < 3; i++) drumOf(top, 0.018, 0.03, f.bright, 0.27, 0.03, -0.09 + i * 0.07, 10);
  }
  const onDesk = (thing: THREE.Object3D, a: number, rad: number, ry: number) => {
    thing.position.set(Math.cos(a) * rad, 0.777, Math.sin(a) * rad);
    thing.rotation.y = ry;
    desk.add(thing);
  };
  onDesk(mug(f.clothBlue), 0.34, 1.46, 0.8);
  onDesk(clipboard(kit, 7), -0.31, 1.52, -1.2);
  await z.kit.pause();
  // A desk microphone on a gooseneck, and the handset nobody has picked up.
  const mic = new THREE.Group();
  drumOf(mic, 0.055, 0.03, f.black, 0, 0.015, 0, 14);
  block(mic, cable([V(0, 0.03, 0), V(0, 0.16, 0), V(-0.05, 0.25, 0), V(-0.12, 0.27, 0)], 0.007, 6, 4), f.bright, 0, 0, 0);
  slab(mic, 0.05, 0.03, 0.03, f.black, -0.13, 0.268, 0, 0.01);
  slab(mic, 0.012, 0.008, 0.012, f.ledRed, 0.03, 0.033, 0, 0.002);
  onDesk(mic, 0.92, 1.62, -0.9);
  await z.kit.pause();
  const phone = new THREE.Group();
  slab(phone, 0.16, 0.05, 0.2, f.black, 0, 0.025, 0, 0.012);
  slab(phone, 0.05, 0.04, 0.2, f.greyDark, -0.04, 0.07, 0, 0.014);
  onDesk(phone, -0.93, 1.62, 1.1);
  stand(z, desk, D.x, D.z, 0, { ghost: true, bare: true });
  await z.kit.pause();
  // Its curve as boxes: a collider is one.
  for (let i = 0; i < 9; i++) {
    const a = -open + ((i + 0.5) / 9) * open * 2;
    const x = D.x + Math.cos(a) * ((1.28 + D.radius) / 2);
    const zz = D.z + Math.sin(a) * ((1.28 + D.radius) / 2);
    solid(z, x - 0.42, zz - 0.32, x + 0.42, zz + 0.32, 1.05);
  }
  const chair = swivelChair(kit, f.clothGrey);
  stand(z, chair, D.x - 0.45, D.z + 0.42, Math.PI / 2 + 0.55);

  // ---- the forward wall: the lever, the keys, the roster.
  mount(z, L.n, lockdown(z), -4.3, 1.55, { ghost: true, bare: true });
  mount(z, L.n, keyCabinet(z), -6.15, 1.6, { ghost: true, bare: true });
  await z.kit.pause();
  const roster = new THREE.Group();
  slab(roster, 1.66, 1.12, 0.04, f.steelDark, 0, 0, 0.02, 0.01);
  const sheet = print(s, 'sec:roster', 1.58, 1.04, 300, paintRoster);
  sheet.position.z = 0.0415;
  roster.add(sheet);
  slab(roster, 1.66, 0.05, 0.09, f.steel, 0, -0.58, 0.045, 0.01);
  for (const [x, mat] of [[-0.3, f.black], [-0.16, f.wire.B], [-0.05, f.wire.R]] as const) block(roster, bar(V(x, -0.545, 0.06), V(x + 0.11, -0.545, 0.06), 0.009, 8), mat, 0, 0, 0);
  mount(z, L.n, roster, -7.9, 1.72, { ghost: true, bare: true });
  mount(z, L.n, stripLamp(kit, 1.5, f.lensWarm), -7.9, 2.5, { ghost: true, bare: true });
  onWall(z, L.n, paintedLight(s, 'cone', 2, 1.8, 0xffdca8, 0.3), -7.9, 1.6, 0.05);
  await z.kit.pause();
  // A bench under it with a scanner tray, where a bag would be turned out.
  const search = bench(kit, 1.9, 0.62, 0.86, f.grey, { drawers: true });
  slab(search, 0.56, 0.05, 0.4, f.black, -0.5, 0.885, 0.02, 0.012);
  slab(search, 0.5, 0.012, 0.34, f.greyDark, -0.5, 0.913, 0.02, 0.003);
  drumOf(search, 0.03, 0.2, f.black, 0.1, 0.96, 0.05, 10).rotation.z = Math.PI / 2;
  mount(z, L.n, search, -7.9, 0, { out: 0.32 });
  stand(z, stool(kit, f.black, 0.6), -6.3, 41.25, 0);
  mount(z, L.n, cabinet(kit, 1.5, 2.0, 0.5, f.greyDark, { doors: 2, vents: true, door: f.grey, label: t('sign.ark') }), -12.05, 0, { out: 0.26 });

  // ---- the after wall: the cage, then the hand lamps' empty cradles.
  evidence(z, -12.75, -8.5, r.z1 - 0.1);
  mount(z, L.s, cradles(z), -6.95, 1.62, { ghost: true, bare: true });
  const lampsBench = bench(kit, 2.1, 0.55, 0.8, f.grey, { shelf: true });
  await z.kit.pause();
  for (const [x, w2, h2, mat] of [[-0.7, 0.42, 0.24, f.olive], [-0.2, 0.36, 0.2, f.greyDark]] as const) {
    const c = crate(kit, w2, h2, 0.36, mat);
    c.position.set(x, 0.195, 0);
    lampsBench.add(c);
  }
  slab(lampsBench, 0.3, 0.02, 0.22, f.black, 0.55, 0.81, 0.05, 0.005);
  mount(z, L.s, lampsBench, -6.95, 0, { out: 0.3 });
  onWall(z, L.s, paintedLight(s, 'cone', 2.4, 1.8, 0xbfd6ff, 0.22), -6.95, 1.75, 0.05);

  await z.kit.pause();
  // ---- what E does here.
  use(z, 'sec-desk', V(D.x - 0.4, 0.85, D.z + 0.35), [0.8, 1.3, 0.8], { prompt: 'prompt.sec.desk', settle: seat(D.x - 0.35, D.z + 0.05, 1.27, -Math.PI / 2, [D.x - 1.35, D.z - 0.5], { pitch: 0.1 }) });
  use(z, 'sec-board', boardAt.clone(), [0.3, 1.45, 2.0], { prompt: 'prompt.sec.board', range: 5, lines: ['orion.sec.board'] });
}

/** A slab standing along a radius of the desk's curve. */
function turnedAt(g: THREE.Object3D, a: number, rad: number, w: number, h: number, d: number, mat: THREE.Material, y: number): void {
  const m = slab(g, w, h, d, mat, Math.cos(a) * rad, y, Math.sin(a) * rad, 0.01);
  m.rotation.y = -a;
}

/** Every lock in the ship, as the board has them. */
function paintLocks(g: CanvasRenderingContext2D, w: number, h: number): void {
  screenGround(g, w, h, '#6fa8e8');
  const line = (words: string, px: number, x: number, y: number, colour: string, align: CanvasTextAlign = 'left') => {
    g.fillStyle = colour;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.font = `700 ${px}px Rajdhani, sans-serif`;
    g.fillText(words, x, y);
  };
  line(t('sec.board.title'), 30, 18, 28, '#dfeeff');
  g.fillStyle = '#6fa8e8';
  g.fillRect(18, 48, w - 36, 2);
  const shut: StringKey[] = ['sec.board.fore', 'sec.board.port', 'room.bridge'];
  shut.forEach((key, i) => {
    const y = 62 + i * 54;
    g.fillStyle = 'rgba(255,74,60,0.17)';
    g.fillRect(12, y, w - 24, 48);
    g.fillStyle = '#ff5f52';
    g.fillRect(12, y, 6, 48);
    line(t(key), 23, 30, y + 15, '#ffffff');
    line(t('sec.board.isolated'), 23, w - 22, y + 15, '#ff7a6c', 'right');
    line(t('sec.board.auth'), 19, w - 22, y + 36, '#ffc061', 'right');
  });
  const rest: StringKey[] = ['room.medBay', 'room.staffRoom', 'room.crewQuarters', 'room.survey', 'room.comms', 'room.deflectors'];
  rest.forEach((key, i) => {
    const x = i % 2 ? w / 2 + 8 : 18;
    const y = 238 + Math.floor(i / 2) * 19;
    line(t(key), 15, x, y, '#a9c6e8');
    line(t('sec.board.auto'), 15, x + w / 2 - 34, y, '#5fd0a0', 'right');
  });
}

/** The week's watches, inked in by hand over a printed grid. */
function paintRoster(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#c9ccc6';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#26303a';
  g.fillRect(0, 0, w, h * 0.16);
  g.fillStyle = '#e6e9e4';
  g.font = `700 ${Math.round(h * 0.105)}px Rajdhani, sans-serif`;
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillText(t('sec.roster.title'), 12, h * 0.085);
  const top = h * 0.2;
  const rows = 4;
  const cols = 7;
  const left = w * 0.31;
  const cw = (w - left - 8) / cols;
  const rh = (h - top - 10) / (rows + 0.6);
  g.strokeStyle = '#7d868c';
  g.lineWidth = 1;
  g.fillStyle = '#26303a';
  g.font = `700 ${Math.round(rh * 0.26)}px Rajdhani, sans-serif`;
  g.textAlign = 'center';
  for (let c = 0; c < cols; c++) g.fillText(String(17 + c), left + cw * (c + 0.5), top + rh * 0.28);
  const inks = ['#1f4f9a', '#a3322a', '#6a3f8a', '#1d6b46'];
  (['bridge.crew.carrow', 'bridge.crew.mbeki', 'bridge.crew.quill', 'bridge.crew.lead'] as const).forEach((key, i) => {
    const y = top + rh * (0.6 + i);
    g.fillStyle = '#26303a';
    g.textAlign = 'left';
    g.fillText(t(key), 10, y + rh / 2);
    for (let c = 0; c < cols; c++) {
      g.strokeRect(left + cw * c, y, cw, rh);
      if ((c + i) % 3 !== 2) {
        g.fillStyle = inks[i];
        g.globalAlpha = 0.75;
        g.fillRect(left + cw * c + 4, y + rh * (0.18 + 0.2 * ((c * 5 + i) % 3)), cw - 8, rh * 0.2);
        g.globalAlpha = 1;
      }
    }
  });
  // Someone has ringed the last day.
  g.strokeStyle = '#a3322a';
  g.lineWidth = 2.5;
  g.beginPath();
  g.ellipse(left + cw * 6.5, top + rh * 0.28, cw * 0.42, rh * 0.2, -0.1, 0, Math.PI * 2);
  g.stroke();
}

/** The lockdown lever: a red bar in a yoke, in a frame nobody could brush against by accident. */
function lockdown(z: ZoneBuild): THREE.Group {
  const g = new THREE.Group();
  const { f, s, hazard } = z.kit;
  slab(g, 0.74, 1.04, 0.07, f.steelDark, 0, 0, 0.035, 0.018);
  slab(g, 0.6, 0.72, 0.03, f.greyDark, 0, -0.08, 0.08, 0.01);
  const band = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.1), hazard);
  band.position.set(0, 0.36, 0.0725);
  band.renderOrder = 1;
  g.add(band);
  const words = lettering(s, t('sign.sec.lockdown'), 0.055, { opacity: 0.95 });
  words.position.set(0, -0.47, 0.0725);
  g.add(words);
  for (const x of [-0.13, 0.13]) {
    slab(g, 0.05, 0.36, 0.12, f.steel, x, -0.12, 0.14, 0.014);
    rod(g, V(x, -0.2, 0.17), V(x * 0.8, 0.12, 0.34), 0.02, f.bright, 8);
  }
  block(g, bar(V(-0.17, 0.13, 0.345), V(0.17, 0.13, 0.345), 0.034, 12), f.red, 0, 0, 0);
  block(g, bar(V(-0.17, -0.2, 0.17), V(0.17, -0.2, 0.17), 0.022, 10), f.bright, 0, 0, 0);
  for (const [y, mat] of [[0.2, f.ledGreen], [-0.36, f.red]] as const) slab(g, 0.05, 0.05, 0.02, mat, 0.24, y, 0.1, 0.006);
  // A wire seal through it, unbroken.
  block(g, cable([V(-0.13, 0.02, 0.2), V(-0.2, -0.08, 0.2), V(-0.22, -0.2, 0.14)], 0.004, 4, 4), f.brass, 0, 0, 0);
  slab(g, 0.03, 0.05, 0.008, f.paper, -0.22, -0.24, 0.12, 0.002);
  return g;
}

/** A shallow glass-fronted cabinet of keys on hooks. Two of the hooks are empty. */
function keyCabinet(z: ZoneBuild): THREE.Group {
  const g = new THREE.Group();
  const { f, s, glass } = z.kit;
  slab(g, 0.86, 1.02, 0.02, f.black, 0, 0, 0.012, 0.004);
  for (const [w, h, x, y] of [[0.05, 1.06, -0.43, 0], [0.05, 1.06, 0.43, 0], [0.9, 0.05, 0, 0.53], [0.9, 0.05, 0, -0.53]] as const) slab(g, w, h, 0.13, f.steelDark, x, y, 0.065, 0.012);
  const tags = [f.wire.R, f.wire.B, f.wire.Y, f.wire.G, f.enamel];
  const rng = mulberry32(0x3e7);
  for (let row = 0; row < 4; row++) {
    slab(g, 0.76, 0.02, 0.02, f.steel, 0, 0.4 - row * 0.24, 0.03, 0.004);
    for (let c = 0; c < 7; c++) {
      const x = -0.33 + c * 0.11;
      const y = 0.4 - row * 0.24;
      block(g, new THREE.CylinderGeometry(0.004, 0.004, 0.04, 5).rotateX(Math.PI / 2), f.bright, x, y - 0.004, 0.05);
      if ((row === 1 && c === 4) || (row === 2 && c === 1)) continue;
      const lean = (rng() - 0.5) * 0.3;
      const key = new THREE.Group();
      key.position.set(x, y - 0.01, 0.062);
      key.rotation.z = lean;
      g.add(key);
      block(key, new THREE.TorusGeometry(0.013, 0.0035, 4, 8), f.bright, 0, -0.012, 0);
      slab(key, 0.012, 0.075, 0.005, rng() > 0.5 ? f.brass : f.bright, 0, -0.06, 0, 0.001);
      slab(key, 0.022, 0.018, 0.005, f.bright, 0.008, -0.09, 0, 0.001);
      slab(key, 0.034, 0.046, 0.006, tags[Math.floor(rng() * tags.length)], -0.014, -0.045, 0.006, 0.002);
    }
  }
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.98), glass);
  pane.position.z = 0.118;
  pane.renderOrder = 3;
  g.add(pane);
  slab(g, 0.03, 0.1, 0.03, f.bright, 0.38, 0, 0.135, 0.005);
  const words = lettering(s, t('sign.sec.keys'), 0.06, { opacity: 0.85 });
  words.position.set(0, 0.63, 0.02);
  g.add(words);
  return g;
}

/** A rack of cradles for hand lamps, every one of them empty: somebody took the lot. */
function cradles(z: ZoneBuild): THREE.Group {
  const g = new THREE.Group();
  const { f, s } = z.kit;
  slab(g, 2.0, 0.86, 0.05, f.steelDark, 0, 0, 0.025, 0.012);
  for (let row = 0; row < 2; row++) {
    for (let c = 0; c < 6; c++) {
      const x = -0.8 + c * 0.32;
      const y = 0.18 - row * 0.4;
      slab(g, 0.24, 0.3, 0.04, f.black, x, y, 0.065, 0.012);
      // The cup a lamp's grip stands in, two contacts, an open clip, and a light that says nothing is there.
      slab(g, 0.13, 0.08, 0.1, f.greyDark, x, y - 0.1, 0.13, 0.016);
      slab(g, 0.08, 0.012, 0.05, f.black, x, y - 0.056, 0.14, 0.003);
      for (const dx of [-0.02, 0.02]) slab(g, 0.012, 0.03, 0.008, f.brass, x + dx, y - 0.02, 0.088, 0.002);
      for (const dx of [-0.05, 0.05]) slab(g, 0.014, 0.05, 0.05, f.bright, x + dx, y + 0.08, 0.105, 0.004);
      slab(g, 0.03, 0.012, 0.006, f.ledAmber, x + 0.08, y + 0.125, 0.087, 0.002);
    }
  }
  const words = lettering(s, t('sign.sec.lamps'), 0.055, { opacity: 0.85 });
  words.position.set(0, 0.385, 0.052);
  g.add(words);
  block(g, cable([V(0.95, -0.36, 0.04), V(1.12, -0.5, 0.05), V(1.12, -0.75, 0.04)], 0.014, 6, 4), f.rubber, 0, 0, 0);
  return g;
}

/** The evidence store: a caged corner of shelves behind steel mesh, chained shut and taped. */
function evidence(z: ZoneBuild, x0: number, x1: number, back: number): void {
  const { group: g, kit } = z;
  const { f, s } = kit;
  const deep = 1.35;
  const front = back - deep;
  const H = 2.5;
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  // Shelves of boxes with tags on.
  const rng = mulberry32(0xe71d);
  for (const sx of [x0 + w * 0.26, x0 + w * 0.74]) {
    const { g: unit, tops } = shelving(kit, w * 0.44, 2.0, 0.5, 4);
    tops.slice(0, 4).forEach((y, i) => {
      for (let x = -w * 0.2; x < w * 0.2 - 0.12; x += 0.36) {
        if (rng() < 0.22) continue;
        const h = 0.16 + rng() * 0.2;
        const c = slab(unit, 0.3, h, 0.36, [f.clothSand, f.olive, f.greyDark, f.compositeDark][Math.floor(rng() * 4)], x + 0.17, y + h / 2, 0, 0.014);
        c.rotation.y = (rng() - 0.5) * 0.14;
        if (i > 0) slab(unit, 0.09, 0.06, 0.004, f.paper, x + 0.17, y + h * 0.5, 0.186, 0.001);
      }
    });
    stand(z, unit, sx, back - 0.3, Math.PI, { ghost: true, bare: true });
  }
  // The cage: posts, rails, and a lattice of flat bars.
  for (let i = 0; i <= 4; i++) slab(g, 0.06, H, 0.06, f.steelDark, x0 + (w * i) / 4, H / 2, front, 0.01);
  for (const y of [0.06, 0.95, H - 0.03]) slab(g, w, 0.06, 0.05, f.steelDark, cx, y, front, 0.01);
  slab(g, 0.05, 0.06, deep, f.steelDark, x1, H - 0.03, front + deep / 2, 0.01);
  slab(g, 0.05, 0.06, deep, f.steelDark, x1, 0.06, front + deep / 2, 0.01);
  for (let x = x0 + 0.12; x < x1 - 0.05; x += 0.12) block(g, new THREE.BoxGeometry(0.012, H - 0.1, 0.006), f.steel, x, H / 2, front - 0.004);
  for (let y = 0.2; y < H - 0.05; y += 0.12) block(g, new THREE.BoxGeometry(w, 0.012, 0.006), f.steel, cx, y, front + 0.004);
  for (let zz = front + 0.12; zz < back; zz += 0.12) block(g, new THREE.BoxGeometry(0.006, H - 0.1, 0.012), f.steel, x1, H / 2, zz);
  for (let y = 0.2; y < H - 0.05; y += 0.12) block(g, new THREE.BoxGeometry(0.006, 0.012, deep), f.steel, x1 + 0.004, y, front + deep / 2);
  // Its gate, chained, with two strips of tape across.
  const gate = x0 + w * 0.375;
  slab(g, 0.2, 0.3, 0.07, f.greyDark, gate + w * 0.12, 1.15, front - 0.03, 0.012);
  drumOf(g, 0.035, 0.05, f.brass, gate + w * 0.12, 1.02, front - 0.09, 10).rotation.x = Math.PI / 2;
  for (let i = 0; i < 9; i++) block(g, new THREE.TorusGeometry(0.026, 0.007, 4, 8), f.bright, gate + w * 0.12 - 0.14 + i * 0.036, 1.12 - Math.sin((i / 8) * Math.PI) * 0.09, front - 0.07).rotation.y = i % 2 ? 1.4 : 0.2;
  for (const lean of [-0.16, 0.13]) {
    const tape = slab(g, w * 0.52, 0.075, 0.004, f.amber, gate + 0.1, 1.5 + lean * 0.9, front - 0.052, 0.001);
    tape.rotation.z = lean;
  }
  slab(g, w * 0.62, 0.26, 0.03, f.black, cx, H - 0.24, front - 0.03, 0.008);
  const words = lettering(s, t('sign.sec.evidence'), 0.075, { opacity: 0.9 });
  words.position.set(cx, H - 0.24, front - 0.0465);
  words.rotation.y = Math.PI;
  g.add(words);
  solid(z, x0 - 0.4, front - 0.05, x1 + 0.05, z.zone.z1, H);
  z.props.push({ x0, x1, y0: 0, y1: H, z0: front, z1: back });
}
