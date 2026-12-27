import * as THREE from 'three';
import { PAINT_CONTEXT } from '../../../core/paintCanvas';
import { mulberry32 } from '../../../core/rng';
import { block } from '../../interior/zoneKit';
import type { ShipKit } from '../../interior/zoneKit';
import { Fused, cable, chamferBox, decal, lettering, paintedLight, piping } from '../../interior/fittings';
import { drumOf, rod, slab } from '../../interior/furniture';
import { V } from './common';

/**
 * A cryo pod (DECISIONS D-58), built once and stood four times in the Med Bay: a tub on a
 * heavy pedestal, tilted back so that whoever is in it is seen lying there from across the room, under
 * a curved canopy in a chamfered steel frame, with coolant running from the pedestal into the deck.
 *
 * Built with the sleeper's head toward its own -X and their feet toward +X, the way out into the room.
 * Everything here stands still; what lives (the frost, the breathing, the panels) is medBay.ts's.
 */

/** The bed's tilt, the height of its middle, and its size: long, wide, and how far the canopy stands over it. */
export const BED = { tilt: (25 * Math.PI) / 180, y: 1.02, long: 2.36, wide: 0.98, arch: 0.4 } as const;

/** The canopy's curve: a low arch across the bed, `n` pieces round, each `m` along. `out` stands it off the glass. */
export function canopyShape(n = 14, m = 1, out = 0): THREE.BufferGeometry {
  const L = BED.long - 0.24;
  const half = BED.wide / 2 - 0.05 + out;
  const p: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const point = (i: number, k: number): [number, number, number] => {
    const a = (i / n) * Math.PI;
    // Flatter over the top than a half round: it is glass over a person, not a barrel.
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [(k / m - 0.5) * L, (BED.arch + out) * Math.sign(s) * Math.abs(s) ** 0.72, Math.sign(c) * Math.abs(c) ** 0.86 * half];
  };
  for (let k = 0; k <= m; k++) {
    for (let i = 0; i <= n; i++) {
      p.push(...point(i, k));
      uv.push(k / m, i / n);
      if (k === m || i === n) continue;
      const a = k * (n + 1) + i;
      const b = a + n + 1;
      index.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(index);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.computeVertexNormals();
  return geo;
}

/** The canopy's steel as one shape, for the ones that open (medBay.ts): the same ribs and rails as the one that stands open. */
export function canopySteel(kit: ShipKit): THREE.BufferGeometry {
  const { f } = kit;
  const L = BED.long - 0.24;
  const half = BED.wide / 2 - 0.05;
  const a = new Fused();
  const arch = (x: number, r: number, mat: THREE.MeshStandardMaterial, sides: number) => {
    const pts = Array.from({ length: 11 }, (_, i) => {
      const k = (i / 10) * Math.PI;
      const c = Math.cos(k);
      return V(x, (BED.arch + 0.012) * Math.abs(Math.sin(k)) ** 0.72, Math.sign(c) * Math.abs(c) ** 0.86 * (half + 0.012));
    });
    a.add(cable(pts, r, sides, 1), mat);
  };
  arch(-L / 2, 0.034, f.steel, 6);
  arch(L / 2, 0.034, f.steel, 6);
  arch(-L * 0.17, 0.018, f.steelDark, 5);
  for (const s of [-1, 1]) a.add(chamferBox(L + 0.1, 0.06, 0.07, 0.016), f.steel, 0, 0.012, s * (half + 0.004));
  return a.geometry();
}

/** How far the canopy swings up on its hinge at the head end, and that hinge, in the bed's frame. */
export const HINGE = { x: -BED.long / 2 + 0.1, y: 0.02, angle: 1.12 } as const;

/** The canopy's steel: a rib at each end, one over the shoulders, and a rail along each side. */
function canopyFrame(kit: ShipKit, g: THREE.Object3D): void {
  const { f } = kit;
  const L = BED.long - 0.24;
  const half = BED.wide / 2 - 0.05;
  const arch = (x: number, r: number, mat: THREE.Material, sides: number) => {
    const pts = Array.from({ length: 11 }, (_, i) => {
      const a = (i / 10) * Math.PI;
      const c = Math.cos(a);
      const s = Math.sin(a);
      return V(x, (BED.arch + 0.012) * Math.abs(s) ** 0.72, Math.sign(c) * Math.abs(c) ** 0.86 * (half + 0.012));
    });
    block(g, cable(pts, r, sides, 1), mat, 0, 0, 0);
  };
  arch(-L / 2, 0.034, f.steel, 6);
  arch(L / 2, 0.034, f.steel, 6);
  arch(-L * 0.17, 0.018, f.steelDark, 5);
  for (const s of [-1, 1]) slab(g, L + 0.1, 0.06, 0.07, f.steel, 0, 0.012, s * (half + 0.004), 0.016);
}

export interface CapsuleOpts {
  /** The name on its frame, and its number. */
  name: string;
  number: number;
  /** Its canopy stands open and nobody is in it. Otherwise it is built without one: the canopy that opens is medBay.ts's. */
  empty: boolean;
}

/** One capsule standing on y = 0, and the tilted frame its bed is built in, for what medBay.ts adds. */
export function buildCapsule(kit: ShipKit, o: CapsuleOpts): { g: THREE.Group; bed: THREE.Group } {
  const g = new THREE.Group();
  const { f, s } = kit;

  // ---- the pedestal: a stepped plinth, a trunk with cooling fins, a ram under the head end.
  slab(g, 1.86, 0.1, 1.02, f.black, 0.02, 0.05, 0, 0.02);
  slab(g, 1.7, 0.3, 0.84, f.steelDark, 0, 0.23, 0, 0.05);
  slab(g, 1.18, 0.42, 0.62, f.greyDark, -0.06, 0.55, 0, 0.05);
  for (let i = 0; i < 6; i++) for (const side of [-1, 1]) slab(g, 0.05, 0.3, 0.05, f.steelDark, -0.46 + i * 0.16, 0.56, side * 0.32, 0.012);
  for (const side of [-1, 1]) {
    slab(g, 1.3, 0.035, 0.02, f.amber, 0, 0.4, side * 0.425, 0.005);
    // A service hatch on each flank, bolted.
    slab(g, 0.5, 0.18, 0.02, f.grey, 0.46, 0.23, side * 0.425, 0.008);
    for (const dx of [-0.2, 0.2]) for (const dy of [-0.055, 0.055]) block(g, new THREE.CylinderGeometry(0.012, 0.012, 0.014, 6).rotateX(Math.PI / 2), f.bright, 0.46 + dx, 0.23 + dy, side * 0.438);
  }
  rod(g, V(-0.62, 0.4, 0), V(-0.86, 1.18, 0), 0.075, f.steelDark, 12);
  rod(g, V(-0.7, 0.66, 0), V(-0.88, 1.24, 0), 0.048, f.bright, 10);

  // ---- coolant: four lagged pipes out of the pedestal's flanks and down into collars in the deck.
  for (const side of [-1, 1]) {
    for (const [x, r, mat] of [[-0.62, 0.05, f.enamelDim], [-0.36, 0.036, f.wire.B]] as const) {
      block(g, piping([V(x, 0.62, side * 0.28), V(x, 0.62, side * 0.6), V(x, 0.02, side * 0.6)], r, 0.12, 8), mat, 0, 0, 0);
      drumOf(g, r + 0.035, 0.05, f.steelDark, x, 0.025, side * 0.6, 12);
      drumOf(g, r + 0.018, 0.06, f.bright, x, 0.34, side * 0.6, 10);
    }
  }

  // ---- the tub, tilted back.
  const bed = new THREE.Group();
  bed.position.y = BED.y;
  bed.rotation.z = -BED.tilt;
  g.add(bed);
  const L = BED.long;
  const W = BED.wide;
  slab(bed, L - 0.1, 0.2, W - 0.12, f.greyDark, 0, -0.2, 0, 0.05);
  for (const side of [-1, 1]) {
    slab(bed, L, 0.22, 0.09, f.enamelDim, 0, -0.09, side * (W / 2 - 0.03), 0.03);
    slab(bed, L - 0.3, 0.03, 0.02, f.steelDark, 0, -0.1, side * (W / 2 + 0.017), 0.006);
    // The rail a body is lifted by, on two brackets.
    rod(bed, V(-0.7, -0.03, side * (W / 2 + 0.07)), V(0.62, -0.03, side * (W / 2 + 0.07)), 0.016, f.bright, 8);
    for (const x of [-0.66, 0.58]) slab(bed, 0.05, 0.05, 0.07, f.steelDark, x, -0.03, side * (W / 2 + 0.04), 0.01);
  }
  slab(bed, 0.14, 0.3, W, f.enamelDim, -L / 2 + 0.02, -0.07, 0, 0.04);
  slab(bed, 0.12, 0.24, W, f.enamelDim, L / 2 - 0.02, -0.09, 0, 0.04);
  // The head end's housing: the cryo plant, with a grille and two hoses down to the pedestal.
  slab(bed, 0.34, 0.42, W - 0.16, f.steelDark, -L / 2 - 0.16, -0.05, 0, 0.05);
  for (let i = 0; i < 5; i++) slab(bed, 0.02, 0.26, 0.05, f.black, -L / 2 - 0.335, -0.05, -0.24 + i * 0.12, 0.004);
  for (const side of [-1, 1]) block(bed, cable([V(-L / 2 - 0.2, -0.2, side * 0.3), V(-L / 2 - 0.16, -0.62, side * 0.32), V(-L / 2 + 0.4, -0.72, side * 0.22), V(-L / 2 + 0.62, -0.42, side * 0.16)], 0.034, 7, 4), f.rubber, 0, 0, 0);

  // ---- inside: padding, a pillow, cold strips of light down both sides.
  slab(bed, L - 0.24, 0.06, W - 0.2, f.blanket, 0, -0.07, 0, 0.02);
  for (let i = 0; i < 5; i++) slab(bed, 0.36, 0.045, W - 0.26, i === 0 ? f.pillow : f.enamelDim, -L / 2 + 0.36 + i * 0.4, -0.03, 0, 0.02);
  for (const side of [-1, 1]) slab(bed, L - 0.36, 0.02, 0.02, f.ledBlue, 0, 0.0, side * (W / 2 - 0.095), 0.004);

  // ---- the name plate, across the foot where it is read from the room, and its number.
  const plate = new THREE.Group();
  plate.position.set(L / 2 + 0.045, -0.07, 0);
  plate.rotation.y = Math.PI / 2;
  bed.add(plate);
  slab(plate, W - 0.1, 0.13, 0.016, f.black, 0, 0, 0, 0.005);
  const name = lettering(s, o.name, 0.042, { opacity: 0.95, px: 40, plain: true });
  fit(name, W - 0.18);
  name.position.set(0, 0, 0.0105);
  plate.add(name);
  const number = lettering(s, String(o.number), 0.2, { color: 0xe0a63a, opacity: 0.85, px: 60 });
  number.position.set(0.66, 0.24, 0.427);
  g.add(number);
  const other = number.clone();
  other.position.z = -0.427;
  other.rotation.y = Math.PI;
  g.add(other);

  // ---- the canopy: shut over a sleeper, or stood up on its hinge at the head end.
  const canopy = new THREE.Group();
  if (o.empty) {
    const hinge = new THREE.Group();
    hinge.position.set(-L / 2 + 0.1, 0.02, 0);
    hinge.rotation.z = 1.12;
    canopy.position.x = L / 2 - 0.1;
    hinge.add(canopy);
    bed.add(hinge);
    // Its two gas struts.
    for (const side of [-1, 1]) {
      const a = V(-L / 2 + 0.72, -0.02, side * (W / 2 - 0.02));
      const b = V(-L / 2 + 0.1 + Math.cos(1.12) * 0.86, 0.02 + Math.sin(1.12) * 0.86, side * (W / 2 - 0.02));
      rod(bed, a, a.clone().lerp(b, 0.55), 0.02, f.black, 8);
      rod(bed, a, b, 0.011, f.bright, 6);
    }
    canopyFrame(kit, canopy);
    const glass = new THREE.Mesh(canopyShape(), kit.glass);
    glass.renderOrder = 3;
    canopy.add(glass);
  }

  if (o.empty) {
    // The shape of whoever last lay here, pressed into the padding, and the blanket they threw back.
    const hollow = decal(s, 'med:hollow', L - 0.3, W - 0.24, 256, 96, paintHollow, 0x05080c, 0.62);
    hollow.rotation.set(-Math.PI / 2, 0, 0);
    hollow.position.set(0, -0.004, 0);
    bed.add(hollow);
    const fold = (x: number, y: number, w: number, d: number, h: number, ry: number, rz = 0) => {
      const m = slab(bed, w, h, d, f.clothBlue, x, y, 0.02, 0.02);
      m.rotation.set(0, ry, rz);
    };
    fold(0.74, 0.02, 0.6, 0.66, 0.05, 0.05);
    fold(0.66, 0.065, 0.42, 0.62, 0.045, -0.07, 0.05);
    fold(0.58, 0.105, 0.26, 0.55, 0.04, 0.12, -0.1);
  }
  // Cold light lying in the bed.
  const glow = paintedLight(s, 'pool', L - 0.1, W + 0.1, 0x6fb4ff, o.empty ? 0.28 : 0.4);
  glow.rotation.set(-Math.PI / 2, 0, 0);
  glow.position.y = 0.02;
  bed.add(glow);
  if (!o.empty) {
    // And hanging in the cold air over whoever is asleep in it.
    const air = paintedLight(s, 'pool', L - 0.2, W, 0x4f9dff, 0.34);
    air.rotation.set(-Math.PI / 2, 0, 0);
    air.position.y = 0.27;
    bed.add(air);
  }
  return { g, bed };
}

/** Narrows lettering that would run wider than `w`. */
function fit(mesh: THREE.Mesh, w: number): void {
  mesh.geometry.computeBoundingBox();
  const b = mesh.geometry.boundingBox!;
  const k = w / (b.max.x - b.min.x);
  if (k < 1) mesh.scale.setScalar(k);
}

/** A soft hollow where a person lay on their back: a head, shoulders, two legs. White, for the sheet to tint. */
function paintHollow(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.filter = 'blur(5px)';
  g.fillStyle = 'rgba(255,255,255,0.85)';
  const cy = h / 2;
  const ell = (x: number, y: number, rx: number, ry: number) => {
    g.beginPath();
    g.ellipse(x * w, y, rx * w, ry * h, 0, 0, Math.PI * 2);
    g.fill();
  };
  ell(0.13, cy, 0.05, 0.13);
  ell(0.3, cy, 0.12, 0.27);
  ell(0.47, cy, 0.1, 0.2);
  for (const s of [-1, 1]) {
    ell(0.72, cy + s * h * 0.11, 0.2, 0.09);
    ell(0.38, cy + s * h * 0.33, 0.13, 0.05);
  }
  g.filter = 'none';
}

/**
 * Someone asleep, as they are seen through frosted glass: a head turned up on the pillow with a breathing
 * mask over it, and nothing drawn that could be called a face. In the bed's own frame.
 */
export function sleeper(kit: ShipKit, hair: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const { f } = kit;
  const L = BED.long;
  const head = block(g, new THREE.SphereGeometry(0.105, 14, 10), f.composite, -L / 2 + 0.36, 0.08, 0);
  head.scale.set(1.14, 0.94, 0.86);
  const cap = block(g, new THREE.SphereGeometry(0.112, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, -L / 2 + 0.335, 0.078, 0);
  cap.rotation.z = Math.PI * 0.36;
  cap.scale.set(1.05, 1.08, 0.94);
  // The mask over nose and mouth, its valve, and the hose away to one side.
  const mask = block(g, new THREE.SphereGeometry(0.062, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), f.enamelDim, -L / 2 + 0.41, 0.145, 0);
  mask.rotation.z = -0.35;
  drumOf(g, 0.02, 0.05, f.steelDark, -L / 2 + 0.425, 0.2, 0, 8);
  block(g, cable([V(-L / 2 + 0.425, 0.2, 0), V(-L / 2 + 0.5, 0.22, 0.12), V(-L / 2 + 0.42, 0.1, 0.27), V(-L / 2 + 0.24, 0.02, 0.36)], 0.014, 6, 4), f.enamelDim, 0, 0, 0);
  // Shoulders, above the blanket's edge.
  const shoulders = block(g, new THREE.SphereGeometry(0.2, 12, 8), f.navy, -L / 2 + 0.6, 0.02, 0);
  shoulders.scale.set(0.62, 0.62, 1.42);
  return g;
}

/** The blanket over a sleeper from the shoulders down: chest, folded hands, legs, feet. Its height is what breathes. */
export function blanketShape(kit: ShipKit): THREE.BufferGeometry {
  const L = BED.long;
  const x0 = -L / 2 + 0.6;
  const x1 = L / 2 - 0.2;
  const nx = 18;
  const nz = 12;
  const half = 0.37;
  const rise = (u: number, v: number): number => {
    // Along the body: chest, waist, thighs, shins, the feet standing up.
    const bump = (at: number, wide: number, h: number) => h * Math.exp(-(((u - at) / wide) ** 2));
    const spine = 0.075 + bump(0.12, 0.17, 0.105) + bump(0.36, 0.12, 0.035) + bump(0.56, 0.2, 0.02) + bump(0.945, 0.05, 0.085);
    // Across it: round over the trunk, two ridges over the legs.
    const legs = THREE.MathUtils.smoothstep(u, 0.42, 0.62);
    const round = Math.max(0, 1 - Math.abs(v) ** 2.6);
    const two = Math.max(0, 1 - Math.abs(v) ** 3) * (0.74 + 0.26 * Math.cos((Math.abs(v) - 0.38) * Math.PI * 1.7));
    // Hands folded under it.
    const hands = 0.03 * Math.exp(-(((u - 0.27) / 0.06) ** 2) - (v / 0.35) ** 2);
    return spine * THREE.MathUtils.lerp(round, two, legs) + hands;
  };
  const p: number[] = [];
  const at = (i: number, k: number): [number, number, number] => {
    const u = i / nx;
    const v = (k / nz) * 2 - 1;
    return [THREE.MathUtils.lerp(x0, x1, u), rise(u, v) + 0.004 * Math.sin(u * 40 + v * 9) * (1 - v * v), v * half * (1 - 0.1 * u)];
  };
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) p.push(...at(i, k));
  const piece = (from: number, to: number): THREE.BufferGeometry => {
    const index: number[] = [];
    for (let i = from; i < to; i++) {
      for (let k = 0; k < nz; k++) {
        const c = i * (nz + 1) + k;
        index.push(c, c + 1, c + nz + 2, c, c + nz + 2, c + nz + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  };
  // Its edge is turned down, showing the lining.
  return new Fused().add(piece(0, 2), kit.f.pillow).add(piece(2, nx), kit.f.blanket).geometry();
}

// ------------------------------------------------------------------------------------ frost

interface Needle {
  x: number;
  y: number;
  a: number;
  len: number;
  /** How early it grows, 0 first to 1 last. */
  at: number;
  twigs: { k: number; a: number; len: number }[];
}

/**
 * Frost on a canopy: feathers of ice that creep in from the glass's edges and draw back again, over
 * about a minute and a half, on a haze that is always there; and now and then a bead of water that runs
 * down the outside. Painted a few times a second on one small canvas both capsules show.
 */
export class Frost {
  private readonly needles: Needle[] = [];
  private readonly haze: HTMLCanvasElement;
  private readonly w: number;
  private readonly h: number;
  private readonly drops: { x: number; y: number; from: number; at: number; side: number }[] = [];
  private readonly rng = mulberry32(0x1ce);

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    const { rng } = this;
    // The canvas is the canopy laid flat: head to foot across it, one rail to the other down it.
    const n = 260;
    for (let i = 0; i < n; i++) {
      const edge = rng();
      let x: number;
      let y: number;
      let a: number;
      if (edge < 0.2) [x, y, a] = [0, rng() * h, 0];
      else if (edge < 0.42) [x, y, a] = [w, rng() * h, Math.PI];
      else if (edge < 0.71) [x, y, a] = [rng() * w, 0, Math.PI / 2];
      else [x, y, a] = [rng() * w, h, -Math.PI / 2];
      a += (rng() - 0.5) * 1.1;
      const len = (0.1 + rng() ** 2 * 0.3) * h;
      // A feather: barbs in pairs, shorter toward its tip.
      const twigs = Array.from({ length: 12 }, (_, k) => ({ k: 0.12 + Math.floor(k / 2) * 0.145, a: (k % 2 ? -1 : 1) * (0.95 + rng() * 0.15), len: (0.3 - Math.floor(k / 2) * 0.04) * (0.7 + rng() * 0.5) }));
      this.needles.push({ x, y, a, len, at: rng(), twigs });
    }
    this.haze = document.createElement('canvas');
    this.haze.width = w;
    this.haze.height = h;
    // In ordinary memory, like the canvas it is drawn into: read back off the graphics card, it cost 40 ms each time.
    const g = this.haze.getContext('2d', PAINT_CONTEXT)!;
    g.fillStyle = 'rgba(214,234,250,0.16)';
    g.fillRect(0, 0, w, h);
    const edge = (x0: number, y0: number, x1: number, y1: number, strength: number) => {
      const grad = g.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, `rgba(222,240,252,${strength})`);
      grad.addColorStop(1, 'rgba(222,240,252,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    };
    edge(0, 0, w * 0.2, 0, 0.55);
    edge(w, 0, w * 0.72, 0, 0.6);
    edge(0, 0, 0, h * 0.34, 0.62);
    edge(0, h, 0, h * 0.66, 0.62);
    // Grains of rime, thick at the edges and thinning inward.
    for (let i = 0; i < 5200; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const near = Math.min(x / w, 1 - x / w, (y / h) * 1.1, (1 - y / h) * 1.1);
      if (rng() < near * 4.4) continue;
      g.fillStyle = `rgba(240,249,255,${0.12 + rng() * 0.4 * (1 - near * 3)})`;
      g.fillRect(x, y, 1 + rng() * 1.6, 1 + rng() * 1.2);
    }
  }

  /** `still`: reduced motion, the frost as it is halfway and no water running. */
  paint(g: CanvasRenderingContext2D, seconds: number, still: boolean): void {
    const { w, h } = this;
    g.clearRect(0, 0, w, h);
    g.drawImage(this.haze, 0, 0);
    const level = still ? 0.6 : 0.55 + 0.45 * Math.sin((seconds / 90) * Math.PI * 2 - 0.6);
    g.lineCap = 'round';
    for (const n of this.needles) {
      const k = THREE.MathUtils.clamp((level * 1.5 - n.at * 0.5) / 1, 0.12, 1);
      const len = n.len * k;
      const dx = Math.cos(n.a);
      const dy = Math.sin(n.a);
      g.strokeStyle = `rgba(232,246,255,${0.26 + 0.3 * k})`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(n.x, n.y);
      g.lineTo(n.x + dx * len, n.y + dy * len);
      for (const t of n.twigs) {
        if (t.k > k) continue;
        const at = n.len * t.k;
        const x = n.x + dx * at;
        const y = n.y + dy * at;
        const reach = Math.min(n.len * t.len, (len - at) * 0.9);
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(n.a + t.a) * reach, y + Math.sin(n.a + t.a) * reach);
      }
      g.stroke();
    }
    if (still) return;
    // Water: it starts near the top of the arch and runs down one side of it, a little toward the foot.
    if (this.drops.length < 3 && this.rng() < 0.05) this.drops.push({ x: (0.25 + this.rng() * 0.6) * w, y: h * (0.42 + this.rng() * 0.16), from: 0, at: seconds, side: this.rng() < 0.5 ? -1 : 1 });
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      const run = (seconds - d.at) * h * 0.05;
      const y = d.y + d.side * run;
      const x = d.x + run * 0.35 + Math.sin(run * 0.12) * 2;
      if (y < 2 || y > h - 2) {
        this.drops.splice(i, 1);
        continue;
      }
      g.strokeStyle = 'rgba(240,250,255,0.28)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(d.x, d.y);
      g.lineTo(x, y);
      g.stroke();
      g.fillStyle = 'rgba(248,253,255,0.85)';
      g.beginPath();
      g.ellipse(x, y, 2.4, 3.4, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
}
