import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAINT_CONTEXT } from '../../../core/paintCanvas';
import { mulberry32 } from '../../../core/rng';
import { aimTarget, block, box3, metricBox } from '../../interior/zoneKit';
import type { Settle, ShipKit, Use, ZoneBuild } from '../../interior/zoneKit';
import { chamferBox, paintedLight } from '../../interior/fittings';
import { SKIN, wallFacing, wallPoint } from '../../interior/zoneShell';
import type { WallLine } from '../../interior/zoneShell';
import { deckLight, drumOf, onWall, rod, slab } from '../../interior/furniture';

/**
 * What the eight rooms off the way to the helm share beyond the ship's furniture (DECISIONS D-57):
 * ceiling lights, wall panelling, pictures that move, and things the player can settle at.
 */
export const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** A plain finish of a room's own. Untextured, it still draws with everything else plain in its zone. */
export const finish = (color: number, roughness: number, metalness = 0): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/**
 * The kit's painted plate in another colour, its grain and rivets kept. It has the same pictures as the
 * plate on every wall, so the two still draw together. Each number is how many times the wall's own red, green and blue: 1 is the wall as it is.
 */
export function plate(kit: ShipKit, r: number, g: number, b: number, dark = false): THREE.MeshStandardMaterial {
  const mat = (dark ? kit.m.recess : kit.m.panel).clone();
  mat.color.setRGB(mat.color.r * r, mat.color.g * g, mat.color.b * b);
  mat.metalness *= 0.35;
  return mat;
}
/** The painted deck in another colour, for a room's own floor. */
export function deckPaint(kit: ShipKit, color: number, k = 1): THREE.MeshStandardMaterial {
  const mat = kit.deck.clone();
  mat.color.setHex(color).multiplyScalar(k);
  // Matt all over: the deck's burnished patches mirror the ship's reflection map at a low angle, which in a
  // small dim room looked like sun coming in through a skylight.
  mat.roughness = 3;
  return mat;
}

/** A shape at a point, turned by `ry`, in a group: shorthand for `slab` where a yaw is wanted. */
export function turned(g: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, ry: number, bevel?: number): THREE.Mesh {
  const mesh = slab(g, w, h, d, mat, x, y, z, bevel);
  mesh.rotation.y = ry;
  return mesh;
}

export interface CeilingLight {
  /** The lamp's lens, and the light it throws. */
  lens: THREE.MeshStandardMaterial;
  color: number;
  intensity: number;
  distance: number;
  keep?: number;
  /** The pool of painted light under it: how wide, and how strong (0: none). */
  pool?: [number, number];
}
/** A lamp let into the ceiling, `w` along X by `d` along Z, with a real light in it for the pool and a painted one under it. */
export function ceilingLight(z: ZoneBuild, x: number, zz: number, w: number, d: number, o: CeilingLight): void {
  const H = z.zone.height;
  const { f } = z.kit;
  slab(z.group, w + 0.14, 0.09, d + 0.14, f.steelDark, x, H - 0.045, zz, 0.02);
  slab(z.group, w, 0.02, d, o.lens, x, H - 0.096, zz, 0.006);
  for (const s of [-1, 1]) slab(z.group, 0.03, 0.03, d + 0.02, f.black, x + (s * w) / 4, H - 0.105, zz, 0.006);
  z.kit.fixtures.push({ zone: z.zone.id, x, y: Math.min(H - 1, 3.2), z: zz, color: o.color, intensity: o.intensity, distance: o.distance, keep: o.keep });
  if (o.pool) deckLight(z, x, zz, o.pool[0], o.pool[0], o.color, o.pool[1]);
  z.props.push({ x0: x - w / 2, x1: x + w / 2, y0: H - 0.1, y1: H, z0: zz - d / 2, z1: zz + d / 2 });
}

/**
 * Panels on a wall from `a0` to `a1` along it and `y0` to `y1` up it, in a row: plain coated boards with
 * a dark gap between them, held by a bright button in each corner. Openings and fittings are the
 * caller's to leave room for.
 */
export function wallPanels(z: ZoneBuild, w: WallLine, a0: number, a1: number, y0: number, y1: number, mat: THREE.MeshStandardMaterial, pitch = 1, out = 0.03): void {
  const n = Math.max(1, Math.round((a1 - a0) / pitch));
  const step = (a1 - a0) / n;
  const h = y1 - y0;
  for (let i = 0; i < n; i++) {
    const p = wallPoint(w, a0 + step * (i + 0.5), (y0 + y1) / 2, out / 2);
    const len = step - 0.025;
    // In one of the ship's own plates the grain runs on at its own size; in a plain finish the edges are eased.
    const board = new THREE.Mesh(mat.map ? metricBox(w.along === 'x' ? len : out, h, w.along === 'x' ? out : len) : w.along === 'x' ? chamferBox(len, h, out, 0.008) : chamferBox(out, h, len, 0.008), mat);
    board.position.copy(p);
    z.group.add(board);
  }
}

/** A long low rail or skirting along a wall. */
export function wallRun(z: ZoneBuild, w: WallLine, a0: number, a1: number, y: number, h: number, out: number, mat: THREE.Material, bevel = 0.008): void {
  const p = wallPoint(w, (a0 + a1) / 2, y, out / 2);
  const len = a1 - a0;
  slab(z.group, w.along === 'x' ? len : out, h, w.along === 'x' ? out : len, mat, p.x, p.y, p.z, bevel);
}

/** A soft wash of painted light lying on a wall. */
export function wash(z: ZoneBuild, w: WallLine, a: number, y: number, wide: number, tall: number, color: number, strength: number, out = 0.05): void {
  onWall(z, w, paintedLight(z.kit.s, 'halo', wide, tall, color, strength), a, y, out);
}

/**
 * A picture that moves, for the screens of one room: a canvas repainted a few times a second, only while
 * the room is drawn, and shown on any number of quads, each on its own piece of it. All of them are
 * one draw call. Put the quads up with `quad`, then call `finish` once every one is in its place.
 *
 * Anything `paint` draws from (a picture made beforehand) must be a canvas in ordinary memory too
 * (PAINT_CONTEXT): one on the graphics card is read back at every repaint, 40 to 60 ms on an Intel UHD.
 */
export class LivePicture {
  readonly material: THREE.MeshStandardMaterial;
  readonly canvas = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly quads: THREE.Mesh[] = [];
  private readonly z: ZoneBuild;
  private readonly paint: (g: CanvasRenderingContext2D, seconds: number) => void;

  constructor(z: ZoneBuild, w: number, h: number, hz: number, paint: (g: CanvasRenderingContext2D, seconds: number) => void) {
    this.z = z;
    this.paint = paint;
    this.canvas.width = w;
    this.canvas.height = h;
    this.g = this.canvas.getContext('2d', PAINT_CONTEXT)!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.material = new THREE.MeshStandardMaterial({ map: this.texture, emissiveMap: this.texture, emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.4, metalness: 0 });
    z.kit.animated.add(this.material);
    // Each picture starts at its own moment, so that two of them are not repainted in one frame.
    let since = (w % 7) / 7 / hz;
    z.ticks.push((dt, elapsed) => {
      since += dt;
      if (since < 1 / hz) return;
      since = 0;
      this.repaint(elapsed);
    });
    this.repaint(0);
  }

  repaint(seconds: number): void {
    this.paint(this.g, seconds);
    this.texture.needsUpdate = true;
  }

  /** A quad `w` by `h` metres showing the piece of the canvas at (px, py), `pw` by `ph` pixels, facing its own +Z. */
  quad(parent: THREE.Object3D, w: number, h: number, px: number, py: number, pw: number, ph: number): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    const { width, height } = this.canvas;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (px + uv.getX(i) * pw) / width, 1 - (py + (1 - uv.getY(i)) * ph) / height);
    const mesh = new THREE.Mesh(geo, this.material);
    parent.add(mesh);
    this.quads.push(mesh);
    return mesh;
  }

  /** All of the quads as one mesh, where they stand. */
  finish(): THREE.Mesh {
    this.z.group.updateWorldMatrix(true, true);
    const geos = this.quads.map((q) => {
      q.updateWorldMatrix(true, false);
      return q.geometry.applyMatrix4(q.matrixWorld);
    });
    for (const q of this.quads) q.removeFromParent();
    const mesh = new THREE.Mesh(mergeGeometries(geos, false)!, this.material);
    mesh.name = `live-${this.z.zone.id}`;
    this.z.group.add(mesh);
    this.z.kit.noMerge.add(mesh);
    return mesh;
  }
}

/** A use of something (zoneKit.ts, Use), with a box for the crosshair to find round it. */
export function use(z: ZoneBuild, id: string, at: THREE.Vector3, size: [number, number, number], rest: Omit<Use, 'id' | 'target'>): Use {
  const u: Use = { id, target: aimTarget(z, `use-${id}`, size[0], size[1], size[2], at.x, at.y, at.z), ...rest };
  z.uses.push(u);
  return u;
}

/** Where the player sits: the eye over (x, z), facing `yaw`, and where they stand up to. */
export function seat(x: number, zz: number, eye: number, yaw: number, stand: [number, number], opts: { pitch?: number; reach?: number } = {}): Settle {
  return { x, z: zz, eye, yaw, pitch: opts.pitch ?? 0, reach: opts.reach ?? 1.9, stand: { x: stand[0], z: stand[1] } };
}

/** Words as somebody wrote them on a board or a page: each letter leaning and riding its own way. Returns how far along it got. */
export function handwritten(g: CanvasRenderingContext2D, words: string, x: number, y: number, px: number, colour: string, seed: number): number {
  g.save();
  g.font = `italic 400 ${px}px 'Atkinson Hyperlegible', 'Segoe Print', cursive`;
  g.fillStyle = colour;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  let n = seed;
  for (const ch of words) {
    n = (n * 9301 + 49297) % 233280;
    const k = n / 233280 - 0.5;
    g.save();
    g.translate(x, y + k * px * 0.12);
    g.rotate(k * 0.16 - 0.03);
    g.fillText(ch, 0, 0);
    g.restore();
    x += g.measureText(ch).width * (0.97 + k * 0.06);
  }
  g.restore();
  return x;
}

/** Something in the way that no single thing's own box says: a run of furniture, a machine and its pipework. */
export function solid(z: ZoneBuild, x0: number, z0: number, x1: number, z1: number, y1: number, y0 = 0): void {
  z.colliders.push(box3(x0, y0, z0, x1, y1, z1));
}

/** Cloth hanging in folds from `a` to `b` in plan, `top` to `bottom`, seen from both sides. */
export function hangingCloth(a: THREE.Vector3, b: THREE.Vector3, top: number, bottom: number, folds: number, deep: number): THREE.BufferGeometry {
  const n = folds * 4;
  const along = b.clone().sub(a);
  const out = V(-along.z, 0, along.x).normalize();
  const p: number[] = [];
  const at = (i: number, y: number, flare: number) => {
    const k = i / n;
    const s = Math.sin(k * folds * Math.PI * 2) * deep * flare;
    return [a.x + along.x * k + out.x * s, y, a.z + along.z * k + out.z * s];
  };
  for (let i = 0; i < n; i++) {
    const q = [at(i, top, 0.6), at(i, bottom, 1.15), at(i + 1, bottom, 1.15), at(i + 1, top, 0.6)];
    for (const k of [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]) p.push(...q[k]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  geo.computeVertexNormals();
  return geo;
}

/** Floorboards from (x0, z0) to (x1, z1), run along X and broken in courses, a random board of `mats` each. */
export function planks(z: ZoneBuild, x0: number, z0: number, x1: number, z1: number, mats: THREE.MeshStandardMaterial[], seed: number, wide = 0.29, long = 2.4): void {
  const rng = mulberry32(seed);
  const n = Math.max(1, Math.round((z1 - z0) / wide));
  const w = (z1 - z0) / n;
  for (let row = 0; row < n; row++) {
    for (let x = x0 - (row % 3) * long * 0.33; x < x1; x += long) {
      const a = Math.max(x0, x);
      const b = Math.min(x1, x + long);
      if (b - a < 0.05) continue;
      const board = new THREE.Mesh(new THREE.PlaneGeometry(b - a - 0.008, w - 0.01).rotateX(-Math.PI / 2), mats[Math.floor(rng() * mats.length)]);
      board.position.set((a + b) / 2, 0.006, z0 + w * (row + 0.5));
      z.group.add(board);
    }
  }
}

/** A floor of big square tiles from (x0, z0) to (x1, z1), laid over the deck with a dark joint between them. */
export function tiles(z: ZoneBuild, x0: number, z0: number, x1: number, z1: number, size: number, mats: THREE.MeshStandardMaterial[], top = 0.006): void {
  const nx = Math.max(1, Math.round((x1 - x0) / size));
  const nz = Math.max(1, Math.round((z1 - z0) / size));
  const sx = (x1 - x0) / nx;
  const sz = (z1 - z0) / nz;
  for (let i = 0; i < nx; i++) {
    for (let k = 0; k < nz; k++) {
      const geo = new THREE.PlaneGeometry(sx - 0.02, sz - 0.02).rotateX(-Math.PI / 2);
      const x = x0 + sx * (i + 0.5);
      const zz = z0 + sz * (k + 0.5);
      // The deck's own grain, in metres over 4, running on from tile to tile.
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
      const p = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let v = 0; v < uv.count; v++) uv.setXY(v, (x + p.getX(v)) / 4, (zz + p.getZ(v)) / 4);
      const tile = new THREE.Mesh(geo, mats[(i * 7 + k * 3) % mats.length]);
      tile.position.set(x, top, zz);
      z.group.add(tile);
    }
  }
}

export { SKIN, wallFacing, wallPoint };

/** A slab bent round (0, 0) in plan: from radius `r0` to `r1`, between angles `a0` and `a1` (0 along +X, a quarter turn along +Z), `y0` to `y1`. */
export function arcSlab(r0: number, r1: number, a0: number, a1: number, y0: number, y1: number, pieces = 16): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i <= pieces; i++) {
    const a = a0 + ((a1 - a0) * i) / pieces;
    if (i) shape.lineTo(Math.cos(a) * r1, -Math.sin(a) * r1);
    else shape.moveTo(Math.cos(a) * r1, -Math.sin(a) * r1);
  }
  for (let i = pieces; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / pieces;
    shape.lineTo(Math.cos(a) * r0, -Math.sin(a) * r0);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 1 });
  return geo.rotateX(-Math.PI / 2).translate(0, y0, 0);
}

/** An office chair on castors, facing its own +Z: a padded seat and a tall ribbed back on a gas column. */
export function swivelChair(kit: ShipKit, cloth: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const { f } = kit;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const x = Math.cos(a) * 0.27;
    const z = Math.sin(a) * 0.27;
    rod(g, V(0, 0.12, 0), V(x, 0.075, z), 0.022, f.steelDark, 6);
    block(g, new THREE.CylinderGeometry(0.03, 0.03, 0.05, 8).rotateZ(Math.PI / 2), f.rubber, x, 0.03, z);
  }
  drumOf(g, 0.032, 0.3, f.bright, 0, 0.27, 0, 10);
  drumOf(g, 0.05, 0.1, f.black, 0, 0.18, 0, 10);
  slab(g, 0.34, 0.05, 0.34, f.black, 0, 0.42, 0, 0.012);
  slab(g, 0.52, 0.1, 0.5, cloth, 0, 0.49, 0.01, 0.045);
  const back = new THREE.Group();
  back.position.set(0, 0.56, -0.23);
  back.rotation.x = -0.13;
  g.add(back);
  slab(back, 0.09, 0.5, 0.03, f.steelDark, 0, 0.12, -0.05, 0.008);
  slab(back, 0.48, 0.56, 0.08, cloth, 0, 0.36, 0, 0.036);
  for (let i = 0; i < 3; i++) slab(back, 0.38, 0.022, 0.012, f.black, 0, 0.2 + i * 0.16, 0.042, 0.004);
  slab(back, 0.3, 0.16, 0.07, cloth, 0, 0.76, 0, 0.03);
  slab(back, 0.05, 0.1, 0.03, f.steelDark, 0, 0.66, -0.01, 0.006);
  for (const s of [-1, 1]) {
    slab(g, 0.04, 0.22, 0.05, f.steelDark, s * 0.29, 0.58, -0.02, 0.01);
    slab(g, 0.07, 0.035, 0.28, f.black, s * 0.29, 0.7, 0.03, 0.014);
  }
  return g;
}
