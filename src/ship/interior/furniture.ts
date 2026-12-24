import * as THREE from 'three';
import { mulberry32 } from '../../core/rng';
import { bar, cable, chamferBox, contactShadow, hanging, hoop, lettering, paintedLight, print, stillScreen } from './fittings';
import { block, box3 } from './zoneKit';
import type { ShipKit, ZoneBuild } from './zoneKit';
import { SKIN, wallFacing, wallPoint } from './zoneShell';
import type { WallLine } from './zoneShell';

/**
 * The furniture of the rooms behind the doors and the engine rooms (DECISIONS D-57), in the Watch
 * Room's idiom: chamfered shells, dark frames, latches and handles that read as something a hand
 * would use, amber where a thing is to be noticed. Each is a group that stands on y = 0 and faces its
 * own +Z; a room sets it down with `stand` or hangs it with `mount`, which also give it its shadow on
 * the deck and make it solid.
 */

type Mat = THREE.MeshStandardMaterial;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Adds a chamfered box to a group; one too thin for a chamfer to be seen is a plain box, at under half the triangles. */
export function slab(g: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, bevel = 0.018): THREE.Mesh {
  return block(g, Math.min(w, h, d) < 0.036 || bevel < 0.007 ? new THREE.BoxGeometry(w, h, d) : chamferBox(w, h, d, bevel), mat, x, y, z);
}
/** Adds an upright cylinder to a group. */
export function drumOf(g: THREE.Object3D, r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, sides = 14, top = r): THREE.Mesh {
  return block(g, new THREE.CylinderGeometry(top, r, h, sides), mat, x, y, z);
}
/** Adds a round bar between two points to a group. */
export function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, sides = 8): THREE.Mesh {
  return block(g, bar(a, b, r, sides), mat, 0, 0, 0);
}

export interface StandOpts {
  /** Height off the deck it stands at. */
  y?: number;
  /** Not solid: something small enough to step past, or that stands on something that already is. */
  ghost?: boolean;
  /** No shadow on the deck. */
  bare?: boolean;
  /** Extra room round it, in metres, that is solid too. */
  pad?: number;
}

/** Sets a thing down in a zone, turned by `yaw` (0 faces +Z, a quarter turn faces +X), solid and shadowed. */
export function stand<T extends THREE.Object3D>(z: ZoneBuild, thing: T, x: number, zz: number, yaw = 0, opts: StandOpts = {}): T {
  thing.position.set(x, opts.y ?? 0, zz);
  thing.rotation.y = yaw;
  z.group.add(thing);
  ground(z, thing, opts);
  return thing;
}

/** Hangs a thing on a wall at `along` it with its own origin at height `y`: its +Z faces into the room. */
export function mount<T extends THREE.Object3D>(z: ZoneBuild, w: WallLine, thing: T, along: number, y: number, opts: StandOpts & { out?: number } = {}): T {
  thing.position.copy(wallPoint(w, along, y, opts.out ?? 0));
  thing.rotation.y = wallFacing(w);
  z.group.add(thing);
  ground(z, thing, { ...opts, y });
  return thing;
}

const _box = new THREE.Box3();
function ground(z: ZoneBuild, thing: THREE.Object3D, opts: StandOpts): void {
  thing.updateWorldMatrix(true, true);
  _box.setFromObject(thing);
  const low = _box.min.y;
  z.props.push({ x0: _box.min.x, x1: _box.max.x, y0: low, y1: _box.max.y, z0: _box.min.z, z1: _box.max.z });
  if (!opts.ghost && _box.max.y > 0.25 && low < 1.9) {
    const p = opts.pad ?? 0;
    // Backed onto a wall it stands close to, so that nobody can be wedged between the two.
    const r = z.zone;
    const near = 0.7;
    const x0 = _box.min.x - r.x0 < near ? r.x0 : _box.min.x - p;
    const x1 = r.x1 - _box.max.x < near ? r.x1 : _box.max.x + p;
    const z0 = _box.min.z - r.z0 < near ? r.z0 : _box.min.z - p;
    const z1 = r.z1 - _box.max.z < near ? r.z1 : _box.max.z + p;
    z.colliders.push(box3(x0, Math.max(0, low), z0, x1, _box.max.y, z1));
  }
  if (opts.bare || low > 0.12) return;
  const shadow = contactShadow(z.kit.s, _box.max.x - _box.min.x, _box.max.z - _box.min.z);
  // Kept inside the room: a shadow under something against a wall must not reach through it.
  shadow.position.set((_box.min.x + _box.max.x) / 2, 0.011, (_box.min.z + _box.max.z) / 2);
  z.group.add(shadow);
}

/** A flat thing (lettering, a print) hung on a wall. */
export function onWall(z: ZoneBuild, w: WallLine, flat: THREE.Object3D, along: number, y: number, out = 0.012): void {
  flat.position.copy(wallPoint(w, along, y, out));
  flat.rotation.y = wallFacing(w);
  z.group.add(flat);
}
/** A flat thing lying on the deck, read by someone facing along `yaw` (0 the bow, a quarter turn to port). */
export function onDeck(z: ZoneBuild, flat: THREE.Object3D, x: number, zz: number, yaw = 0, y = 0.013): void {
  flat.rotation.set(-Math.PI / 2, 0, yaw);
  flat.position.set(x, y, zz);
  z.group.add(flat);
}

/** Painted light on the deck under a lamp. */
export function deckLight(z: ZoneBuild, x: number, zz: number, w: number, d: number, color: number, strength: number): void {
  onDeck(z, paintedLight(z.kit.s, 'pool', w, d, color, strength), x, zz, 0, 0.018);
}
/** Painted light down a wall from a lamp at height `top`. */
export function wallLight(z: ZoneBuild, w: WallLine, along: number, top: number, wide: number, tall: number, color: number, strength: number): void {
  onWall(z, w, paintedLight(z.kit.s, 'cone', wide, tall, color, strength), along, top - tall / 2, 0.02);
}

// ------------------------------------------------------------------------------------ small things

/** A mug, `r` about 0.04, standing on y = 0. */
export function mug(mat: Mat): THREE.Group {
  const g = new THREE.Group();
  drumOf(g, 0.038, 0.095, mat, 0, 0.0475, 0, 10, 0.043);
  block(g, new THREE.TorusGeometry(0.026, 0.007, 5, 10), mat, 0.05, 0.05, 0);
  return g;
}

/** A row of books and datapads `w` long, standing on y = 0 with their spines to +Z; some lean. */
export function bookRow(kit: ShipKit, w: number, seed: number, tall = 0.24): THREE.Group {
  const g = new THREE.Group();
  const rng = mulberry32(seed);
  const covers = [kit.f.clothBlue, kit.f.clothRust, kit.f.olive, kit.f.bone, kit.f.teal, kit.f.red, kit.f.compositeDark, kit.f.navy, kit.f.clothSand];
  let x = -w / 2;
  while (x < w / 2 - 0.03) {
    const thick = 0.022 + rng() * 0.036;
    const h = tall * (0.72 + rng() * 0.28);
    if (x + thick > w / 2) break;
    const book = block(g, new THREE.BoxGeometry(thick, h, 0.15 + rng() * 0.03), covers[Math.floor(rng() * covers.length)], x + thick / 2, h / 2, 0);
    if (rng() < 0.12) {
      book.rotation.z = -0.22;
      book.position.x += h * 0.1;
      x += h * 0.18;
    } else if (rng() < 0.4) block(g, new THREE.BoxGeometry(thick + 0.001, 0.012, 0.004), kit.f.amber, x + thick / 2, h * 0.78, 0.08);
    x += thick + 0.003;
    // A gap where one has been taken out.
    if (rng() < 0.08) x += 0.06;
  }
  return g;
}

/** A potted plant about `h` tall: leaves on stems, out of a pot of soil. */
export function plant(kit: ShipKit, h: number, seed: number, pot: Mat = kit.f.clothRust): THREE.Group {
  const g = new THREE.Group();
  const rng = mulberry32(seed);
  const r = h * 0.2;
  drumOf(g, r * 0.78, r * 1.5, pot, 0, r * 0.75, 0, 14, r);
  drumOf(g, r * 0.9, 0.012, kit.f.soil, 0, r * 1.47, 0, 14);
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng() * 0.7;
    const reach = h * (0.16 + rng() * 0.24);
    const up = h * (0.5 + rng() * 0.45);
    const tip = V(Math.cos(a) * reach, up, Math.sin(a) * reach);
    block(g, cable([V(0, r * 1.4, 0), V(tip.x * 0.35, up * 0.75, tip.z * 0.35), tip], 0.008, 4, 3), kit.f.leaf, 0, 0, 0);
    // A leaf: a flattened diamond, creased down its middle.
    const leaf = new THREE.BufferGeometry();
    const L = h * (0.2 + rng() * 0.1);
    const W = L * 0.36;
    leaf.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, L * 0.5, 0.02, W / 2, L, -0.03, 0, 0, 0, 0, L, -0.03, 0, L * 0.5, 0.02, -W / 2, 0, 0, 0, L, -0.03, 0, L * 0.5, 0.018, W / 2, 0, 0, 0, L * 0.5, 0.018, -W / 2, L, -0.03, 0]), 3));
    leaf.computeVertexNormals();
    const m = block(g, leaf, i % 3 ? kit.f.leaf : kit.f.leafPale, tip.x, tip.y, tip.z);
    m.rotation.set(0, -a, -0.35 + rng() * 0.7, 'YXZ');
  }
  return g;
}

/** A clipboard with a printed page, lying flat, its top to -Z. */
export function clipboard(kit: ShipKit, seed = 0): THREE.Group {
  const g = new THREE.Group();
  block(g, new THREE.BoxGeometry(0.23, 0.012, 0.31), kit.f.compositeDark, 0, 0.006, 0);
  const page = print(kit.s, `page:${seed % 3}`, 0.2, 0.27, 96, (c, w, h) => typedPage(c, w, h, seed));
  page.rotation.x = -Math.PI / 2;
  page.position.set(0, 0.0135, 0.008);
  g.add(page);
  slab(g, 0.09, 0.018, 0.03, kit.f.bright, 0, 0.018, -0.14, 0.004);
  return g;
}
/** A page of typing: a heading, lines, a stamp. */
export function typedPage(c: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  const rng = mulberry32(0x90a + seed);
  c.fillStyle = '#ddd6c4';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#2b2d30';
  c.fillRect(w * 0.12, h * 0.08, w * 0.5, h * 0.035);
  for (let y = h * 0.18; y < h * 0.86; y += h * 0.045) c.fillRect(w * 0.12, y, w * (0.45 + rng() * 0.32), Math.max(1, h * 0.012));
  c.strokeStyle = '#a5372a';
  c.lineWidth = 1.5;
  c.strokeRect(w * 0.6, h * 0.78, w * 0.28, h * 0.1);
}

// ------------------------------------------------------------------------------------ storage

/** A supply case: chamfered shell, dark corner posts and skid, latches, a label. */
export function crate(kit: ShipKit, w: number, h: number, d: number, mat: Mat, label = ''): THREE.Group {
  const g = new THREE.Group();
  const { f } = kit;
  slab(g, w, h - 0.05, d, mat, 0, h / 2 + 0.02, 0, 0.022);
  slab(g, w * 0.94, 0.06, d * 0.94, f.black, 0, 0.03, 0, 0.01);
  slab(g, w * 1.03, 0.05, d * 1.03, f.steelDark, 0, h - 0.035, 0, 0.012);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) slab(g, 0.05, h * 0.92, 0.05, f.steelDark, sx * (w / 2 - 0.018), h / 2, sz * (d / 2 - 0.018), 0.01);
  for (const sx of [-1, 1]) {
    slab(g, 0.07, 0.1, 0.03, f.bright, sx * w * 0.28, h - 0.08, d / 2 + 0.012, 0.006);
    rod(g, V((sx * w) / 2 + 0.02, h * 0.62, -0.07), V((sx * w) / 2 + 0.02, h * 0.62, 0.07), 0.012, f.black);
  }
  if (label) {
    const sign = lettering(kit.s, label, Math.min(0.06, w * 0.07), { opacity: 0.85 });
    sign.position.set(0, h * 0.5, d / 2 + 0.004);
    g.add(sign);
  }
  slab(g, w * 0.5, 0.018, 0.006, f.amber, 0, h * 0.5 - 0.075, d / 2 + 0.002, 0.002);
  return g;
}

export interface CabinetOpts {
  doors?: number;
  /** What the doors are finished in; the carcass is `mat`. */
  door?: Mat;
  /** A label over the doors. */
  label?: string;
  /** Louvres near the top of each door. */
  vents?: boolean;
  /** How far the first door stands open, in radians. */
  ajar?: number;
}
/** A standing cabinet or a run of lockers: carcass on a plinth, doors with handles and hinges. */
export function cabinet(kit: ShipKit, w: number, h: number, d: number, mat: Mat, opts: CabinetOpts = {}): THREE.Group {
  const g = new THREE.Group();
  const { f } = kit;
  const n = opts.doors ?? 2;
  slab(g, w, h - 0.1, d, mat, 0, h / 2 + 0.05, 0, 0.022);
  slab(g, w - 0.06, 0.1, d - 0.06, f.black, 0, 0.05, -0.01, 0.008);
  slab(g, w + 0.03, 0.045, d + 0.03, f.steelDark, 0, h - 0.01, 0, 0.012);
  const dw = w / n;
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + dw * (i + 0.5);
    const door = new THREE.Group();
    const open = i === 0 ? (opts.ajar ?? 0) : 0;
    door.position.set(cx - dw / 2 + 0.015, 0, d / 2);
    door.rotation.y = -open;
    g.add(door);
    const at = dw / 2 - 0.015;
    slab(door, dw - 0.03, h - 0.22, 0.028, opts.door ?? mat, at, h / 2 + 0.04, 0.012, 0.01);
    slab(door, dw - 0.12, h - 0.36, 0.008, f.steelDark, at, h / 2 + 0.02, 0.027, 0.003);
    slab(door, dw - 0.14, h - 0.38, 0.01, opts.door ?? mat, at, h / 2 + 0.02, 0.029, 0.003);
    slab(door, 0.022, Math.min(0.3, h * 0.2), 0.03, f.bright, at + dw * 0.36, h * 0.52, 0.045, 0.006);
    if (opts.vents) for (let k = 0; k < 4; k++) slab(door, dw * 0.46, 0.012, 0.008, f.black, at, h - 0.28 - k * 0.032, 0.035, 0.002);
    for (const hy of [0.22, 0.8]) drumOf(door, 0.014, 0.07, f.steelDark, 0.004, h * hy, 0.03, 8);
    if (open) slab(g, dw - 0.05, h - 0.24, 0.01, f.black, cx, h / 2 + 0.04, d / 2 + 0.002, 0.002);
  }
  if (opts.label) {
    const sign = lettering(kit.s, opts.label, 0.05, { opacity: 0.85 });
    sign.position.set(0, h - 0.075, d / 2 + 0.004);
    g.add(sign);
  }
  return g;
}

/** Open steel shelving `n` shelves high; returns the heights of the shelves' tops with it. */
export function shelving(kit: ShipKit, w: number, h: number, d: number, n: number): { g: THREE.Group; tops: number[] } {
  const g = new THREE.Group();
  const { f } = kit;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) slab(g, 0.045, h, 0.045, f.steelDark, sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02), 0.008);
    rod(g, V(sx * (w / 2 - 0.02), 0.12, -d / 2 + 0.03), V(sx * (w / 2 - 0.02), h - 0.12, d / 2 - 0.03), 0.01, f.steelDark, 6);
  }
  const tops: number[] = [];
  for (let i = 0; i < n; i++) {
    const y = 0.12 + (i * (h - 0.16)) / (n - 1);
    slab(g, w, 0.03, d, f.grey, 0, y, 0, 0.008);
    slab(g, w, 0.045, 0.014, f.steelDark, 0, y + 0.012, d / 2, 0.004);
    tops.push(y + 0.016);
  }
  return { g, tops };
}

/** A shelf on brackets, for a wall: its top is at the group's own height. */
export function wallShelf(kit: ShipKit, w: number, d = 0.26): THREE.Group {
  const g = new THREE.Group();
  slab(g, w, 0.03, d, kit.f.steelDark, 0, -0.015, d / 2, 0.008);
  slab(g, w, 0.035, 0.012, kit.f.amber, 0, 0.004, d - 0.004, 0.003);
  for (const sx of [-1, 1]) {
    slab(g, 0.03, 0.2, 0.03, kit.f.steelDark, sx * (w / 2 - 0.12), -0.11, 0.015, 0.006);
    rod(g, V(sx * (w / 2 - 0.12), -0.19, 0.02), V(sx * (w / 2 - 0.12), -0.03, d * 0.8), 0.01, kit.f.steelDark, 6);
  }
  return g;
}

/** Gas bottles in a welded rack, a chain across them. `tint` colours their shoulders. */
export function bottleRack(kit: ShipKit, n: number, label: string, tint: Mat): THREE.Group {
  const g = new THREE.Group();
  const { f } = kit;
  const pitch = 0.27;
  const w = n * pitch + 0.1;
  const tall = 1.12;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) slab(g, 0.05, tall, 0.05, f.steelDark, (sx * w) / 2, tall / 2, sz * 0.19, 0.008);
  for (const y of [0.16, 0.74, tall - 0.04]) for (const sz of [-1, 1]) slab(g, w, 0.045, 0.04, f.steelDark, 0, y, sz * 0.19, 0.008);
  slab(g, w, 0.03, 0.36, f.black, 0, 0.045, 0, 0.006);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.05 + pitch * (i + 0.5);
    drumOf(g, 0.105, 0.94, i % 2 ? f.grey : f.enamelDim, x, 0.53, 0, 14);
    block(g, new THREE.SphereGeometry(0.105, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2), tint, x, 1.0, 0);
    drumOf(g, 0.108, 0.07, tint, x, 0.86, 0, 14);
    drumOf(g, 0.03, 0.1, f.brass, x, 1.13, 0, 8);
    block(g, new THREE.TorusGeometry(0.045, 0.011, 4, 10).rotateX(Math.PI / 2), f.red, x, 1.19, 0);
  }
  slab(g, w - 0.06, 0.05, 0.02, f.amber, 0, 0.6, 0.2, 0.004);
  const sign = lettering(kit.s, label, 0.045, { opacity: 0.9 });
  sign.position.set(0, 0.74, 0.212);
  g.add(sign);
  return g;
}

/** A drum of oil, coolant or water, about 0.9 tall. */
export function barrel(kit: ShipKit, mat: Mat, band: Mat): THREE.Group {
  const g = new THREE.Group();
  drumOf(g, 0.28, 0.86, mat, 0, 0.45, 0, 18);
  for (const y of [0.05, 0.32, 0.6, 0.87]) block(g, hoop(0.292, 0.026, 16), kit.f.steelDark, 0, y, 0);
  drumOf(g, 0.284, 0.12, band, 0, 0.46, 0, 18);
  drumOf(g, 0.26, 0.012, kit.f.steelDark, 0, 0.885, 0, 18);
  drumOf(g, 0.035, 0.03, kit.f.brass, 0.13, 0.9, 0.05, 8);
  return g;
}

/** A waste bin with a swing lid. */
export function bin(kit: ShipKit, mat: Mat, lid: Mat): THREE.Group {
  const g = new THREE.Group();
  slab(g, 0.36, 0.56, 0.32, mat, 0, 0.3, 0, 0.03);
  slab(g, 0.4, 0.1, 0.36, lid, 0, 0.62, 0, 0.03);
  slab(g, 0.26, 0.012, 0.2, kit.f.black, 0, 0.673, 0.02, 0.004);
  slab(g, 0.16, 0.03, 0.05, kit.f.black, 0, 0.04, 0.17, 0.006);
  return g;
}

// ------------------------------------------------------------------------------------ work

/** A worktop on a steel frame: `w` long, `d` deep, its top at `h`; a lower shelf, and drawers at one end. */
export function bench(kit: ShipKit, w: number, d: number, h: number, top: Mat, opts: { drawers?: boolean; shelf?: boolean } = {}): THREE.Group {
  const g = new THREE.Group();
  const { f } = kit;
  slab(g, w, 0.05, d, top, 0, h - 0.025, 0, 0.014);
  slab(g, w - 0.04, 0.06, d - 0.06, f.steelDark, 0, h - 0.08, 0, 0.01);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) slab(g, 0.05, h - 0.1, 0.05, f.steelDark, sx * (w / 2 - 0.05), (h - 0.1) / 2, sz * (d / 2 - 0.05), 0.008);
  if (opts.shelf ?? true) slab(g, w - 0.1, 0.03, d - 0.1, f.greyDark, 0, 0.18, 0, 0.008);
  if (opts.drawers) {
    const dw = Math.min(0.46, w * 0.35);
    const x = w / 2 - dw / 2 - 0.06;
    slab(g, dw, h - 0.24, d - 0.1, f.greyDark, x, (h - 0.24) / 2 + 0.14, 0, 0.012);
    for (let i = 0; i < 3; i++) {
      const y = 0.26 + i * ((h - 0.32) / 3);
      slab(g, dw - 0.04, (h - 0.36) / 3 - 0.02, 0.02, f.grey, x, y, d / 2 - 0.045, 0.006);
      slab(g, 0.16, 0.018, 0.03, f.bright, x, y + 0.03, d / 2 - 0.028, 0.005);
    }
  }
  return g;
}

/** A round stool. */
export function stool(kit: ShipKit, seat: Mat, h = 0.5): THREE.Group {
  const g = new THREE.Group();
  drumOf(g, 0.17, 0.03, kit.f.steelDark, 0, 0.015, 0, 14, 0.15);
  drumOf(g, 0.03, h - 0.06, kit.f.bright, 0, h / 2, 0, 8);
  block(g, new THREE.TorusGeometry(0.13, 0.011, 5, 16).rotateX(Math.PI / 2), kit.f.steelDark, 0, h * 0.42, 0);
  drumOf(g, 0.17, 0.06, seat, 0, h - 0.02, 0, 16, 0.185);
  return g;
}

/** A tool cart: two trays on castors, a rail to push it by. Its top tray's floor is at 0.82. */
export function cart(kit: ShipKit, mat: Mat, w = 0.72, d = 0.46): THREE.Group {
  const g = new THREE.Group();
  const { f } = kit;
  for (const y of [0.22, 0.8]) {
    slab(g, w, 0.02, d, mat, 0, y, 0, 0.005);
    for (const sz of [-1, 1]) slab(g, w, 0.08, 0.014, mat, 0, y + 0.04, (sz * d) / 2, 0.004);
    for (const sx of [-1, 1]) slab(g, 0.014, 0.08, d, mat, (sx * w) / 2, y + 0.04, 0, 0.004);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    slab(g, 0.03, 0.74, 0.03, f.steelDark, sx * (w / 2 - 0.02), 0.47, sz * (d / 2 - 0.02), 0.005);
    block(g, new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10).rotateZ(Math.PI / 2), f.rubber, sx * (w / 2 - 0.02), 0.05, sz * (d / 2 - 0.02));
  }
  rod(g, V(w / 2 + 0.07, 0.92, -d / 2 + 0.03), V(w / 2 + 0.07, 0.92, d / 2 - 0.03), 0.014, f.bright);
  for (const sz of [-1, 1]) rod(g, V(w / 2, 0.82, sz * (d / 2 - 0.03)), V(w / 2 + 0.07, 0.92, sz * (d / 2 - 0.03)), 0.012, f.bright);
  return g;
}

/** A junction box for a wall: a labelled lid with bolts, or hanging open on its terminals and wires. Its middle is the group's origin. */
export function junctionBox(kit: ShipKit, w: number, h: number, label: string, open = false): THREE.Group {
  const g = new THREE.Group();
  const { f } = kit;
  const d = 0.13;
  slab(g, w, h, d, f.greyDark, 0, 0, d / 2, 0.012);
  slab(g, w + 0.04, h + 0.04, 0.012, f.steelDark, 0, 0, 0.006, 0.003);
  for (const sx of [-1, 1]) drumOf(g, 0.022, 0.05, f.brass, sx * w * 0.24, h / 2 + 0.02, d * 0.5, 8);
  if (!open) {
    slab(g, w - 0.03, h - 0.03, 0.014, f.grey, 0, 0, d + 0.004, 0.004);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) block(g, new THREE.CylinderGeometry(0.01, 0.01, 0.012, 6).rotateX(Math.PI / 2), f.bright, sx * (w / 2 - 0.035), sy * (h / 2 - 0.035), d + 0.014);
    const sign = lettering(kit.s, label, Math.min(0.036, h * 0.14), { opacity: 0.9 });
    sign.position.set(0, h * 0.12, d + 0.0125);
    g.add(sign);
    slab(g, 0.05, 0.014, 0.006, f.ledAmber, w * 0.28, -h * 0.28, d + 0.012, 0.002);
    return g;
  }
  // Open: a dark inside with two terminal strips and a loop of every colour between them.
  slab(g, w - 0.04, h - 0.04, 0.01, f.black, 0, 0, d + 0.001, 0.002);
  for (const sy of [-1, 1]) slab(g, w * 0.76, 0.03, 0.02, f.bone, 0, sy * h * 0.3, d + 0.012, 0.004);
  const colours = [f.wire.R, f.wire.B, f.wire.Y, f.wire.G, f.wire.V];
  colours.forEach((c, i) => {
    const x = -w * 0.3 + (i * w * 0.6) / 4;
    block(g, cable([V(x, h * 0.3, d + 0.02), V(x + 0.02, h * 0.12, d + 0.055), V(-x * 0.7, -h * 0.1, d + 0.05), V(-x * 0.8, -h * 0.3, d + 0.02)], 0.007, 5, 4), c, 0, 0, 0);
  });
  // Its lid, swung down on its lower edge.
  const lid = slab(g, w - 0.03, h - 0.03, 0.014, f.grey, 0, -h / 2 - 0.05, d + h * 0.42, 0.004);
  lid.rotation.x = -1.2;
  return g;
}

/** A monitor: bezel, foot or arm, and a still picture on it. Its screen's middle is `y` over the group's origin. */
export function monitor(kit: ShipKit, w: number, h: number, y: number, key: string, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void, opts: { foot?: boolean; px?: number; tilt?: number } = {}): THREE.Group {
  const g = new THREE.Group();
  const { f } = kit;
  const head = new THREE.Group();
  head.position.y = y;
  head.rotation.x = -(opts.tilt ?? 0);
  g.add(head);
  slab(head, w + 0.05, h + 0.05, 0.05, f.black, 0, 0, 0, 0.012);
  slab(head, w * 0.6, h * 0.5, 0.05, f.greyDark, 0, 0, -0.04, 0.014);
  const face = stillScreen(kit.s, key, w, h, opts.px ?? 256, paint);
  face.position.z = 0.0265;
  head.add(face);
  if (opts.foot ?? true) {
    slab(g, 0.05, Math.max(0.02, y - h * 0.2), 0.04, f.steelDark, 0, (y - h * 0.2) / 2, -0.05, 0.008);
    slab(g, w * 0.5, 0.018, 0.2, f.steelDark, 0, 0.009, -0.03, 0.006);
  }
  return g;
}

/** The look every still screen in these rooms shares: a dark ground, a ruled border, a title. */
export function screenGround(g: CanvasRenderingContext2D, w: number, h: number, ink: string, title = ''): void {
  g.fillStyle = '#04141a';
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.09;
  g.fillStyle = ink;
  for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 1);
  g.globalAlpha = 1;
  g.strokeStyle = ink;
  g.lineWidth = 2;
  g.strokeRect(4, 4, w - 8, h - 8);
  if (!title) return;
  g.fillStyle = ink;
  g.font = `700 ${Math.round(Math.min(h * 0.12, w * 0.085))}px Rajdhani, sans-serif`;
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText(title, w * 0.05, h * 0.05);
  g.fillRect(w * 0.05, h * 0.2, w * 0.9, 1.5);
}

// ------------------------------------------------------------------------------------ light

/** A strip lamp `len` long in a hooded housing, for a wall or a ceiling's underside: it shines along its own -Y. */
export function stripLamp(kit: ShipKit, len: number, lens: Mat = kit.f.lensWarm): THREE.Group {
  const g = new THREE.Group();
  slab(g, len, 0.07, 0.12, kit.f.steelDark, 0, 0, 0.06, 0.014);
  slab(g, len - 0.1, 0.022, 0.075, lens, 0, -0.038, 0.062, 0.006);
  for (const sx of [-1, 1]) slab(g, 0.03, 0.1, 0.13, kit.f.black, sx * (len / 2 - 0.015), 0, 0.062, 0.008);
  return g;
}

/** Cables in a bundle between hangers, sagging between each: one of every colour given. */
export function bundle(parent: THREE.Object3D, kit: ShipKit, hangers: THREE.Vector3[], colours: Mat[], radius: number, drop: number, ties = true): void {
  const n = colours.length;
  colours.forEach((mat, i) => {
    // Packed round one another: a ring of offsets, the first in the middle.
    const a = (i / Math.max(1, n - 1)) * Math.PI * 2;
    const off = i === 0 && n > 2 ? V(0, 0, 0) : V(Math.cos(a) * radius * 2.05, Math.sin(a) * radius * 2.05, 0);
    const along = hangers[hangers.length - 1].clone().sub(hangers[0]);
    // The ring lies across the way the bundle runs.
    if (Math.abs(along.x) > Math.abs(along.z)) off.set(0, off.y, off.x);
    const points: THREE.Vector3[] = [];
    for (let k = 0; k < hangers.length - 1; k++) {
      const run = hanging(hangers[k].clone().add(off), hangers[k + 1].clone().add(off), drop * (0.85 + (i % 3) * 0.12), 4);
      points.push(...(k ? run.slice(1) : run));
    }
    block(parent, cable(points, radius * (i % 2 ? 0.8 : 1.05), 5, 1), mat, 0, 0, 0);
  });
  if (!ties) return;
  for (const p of hangers) block(parent, new THREE.TorusGeometry(radius * 3.3, radius * 0.4, 4, 10), kit.f.black, p.x, p.y, p.z).rotation.y = Math.abs(hangers[1].x - hangers[0].x) > Math.abs(hangers[1].z - hangers[0].z) ? Math.PI / 2 : 0;
}

export { SKIN };
