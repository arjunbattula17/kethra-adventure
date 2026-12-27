import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAINT_CONTEXT } from '../../core/paintCanvas';
import { mulberry32 } from '../../core/rng';
import { buildBarGlowTexture, buildFloorPoolTexture, buildRadialGlowTexture, buildWallConeTexture } from './lightingTextures';
import { copyBuffers, readSurfaceAttributes, writeSurfaceAttributes } from './materialMerge';
import { chamferBox } from './props';

/**
 * What the engine rooms and the rooms behind the doors are furnished with (DECISIONS D-58): plain
 * finishes, sheets that every room's lettering, prints, still screens and painted light share, and
 * the shapes more than one of them uses.
 *
 * The rule behind all of it is the ship's draw-call budget. The batching (batchStaticGeometry.ts)
 * already draws every untextured surface of a zone in one call whatever its colour, so a finish here
 * has no texture: a room can use thirty of them for the price of one. Anything that needs a picture
 * takes a piece of a shared sheet instead of a canvas of its own, so a room's whole lettering is one
 * more call, its prints another, and eight rooms cost four textures, not two hundred.
 */

// ------------------------------------------------------------------------------------ finishes

const finish = (color: number, roughness: number, metalness: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const glowing = (emissive: number, emissiveIntensity: number, color = 0x14161a): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0, emissive, emissiveIntensity });

/**
 * Every plain finish, made once per ship. Nothing polished is smoother than about 0.4: the Watch
 * Room's directional lights reach every zone, and on anything smoother each made a patch bright
 * enough to bloom into what looked like a lamp (zoneKit.ts, buildShipKit).
 */
export function buildFinishes() {
  return {
    // Metals.
    steel: finish(0x6f777f, 0.5, 0.9),
    steelDark: finish(0x3a4048, 0.56, 0.8),
    bright: finish(0x9aa2ab, 0.42, 0.95),
    copper: finish(0xa8673a, 0.44, 0.95),
    brass: finish(0x9a7f42, 0.46, 0.9),
    /** Steel the heat has coloured, nearest the core first: straw, bronze, purple, blue, soot. */
    heat: [finish(0x7c6b4f, 0.55, 0.75), finish(0x614c3f, 0.58, 0.72), finish(0x4b4049, 0.6, 0.7), finish(0x3b4450, 0.6, 0.7), finish(0x24262b, 0.82, 0.35)],
    // Paint, plastic and rubber.
    black: finish(0x15181c, 0.72, 0.1),
    rubber: finish(0x23272d, 0.95, 0),
    grey: finish(0x5d646d, 0.74, 0.05),
    greyDark: finish(0x353b43, 0.76, 0.08),
    bone: finish(0x9c9585, 0.72, 0),
    enamel: finish(0xc3c9cc, 0.5, 0),
    enamelDim: finish(0x8f979c, 0.56, 0),
    olive: finish(0x4c5647, 0.82, 0),
    red: finish(0xa5372a, 0.52, 0),
    amber: finish(0xc08d2b, 0.72, 0.02),
    teal: finish(0x2c6a6c, 0.6, 0),
    navy: finish(0x26364a, 0.7, 0),
    // Cloth, card and wood-look composite.
    clothBlue: finish(0x2f4a63, 0.96, 0),
    clothGrey: finish(0x5b626a, 0.97, 0),
    clothRust: finish(0x8a4a2e, 0.96, 0),
    clothSand: finish(0x9a8762, 0.96, 0),
    blanket: finish(0x7f8b93, 0.98, 0),
    pillow: finish(0xb9bdbd, 0.95, 0),
    composite: finish(0x63523d, 0.78, 0),
    compositeDark: finish(0x3f342a, 0.8, 0),
    paper: finish(0xd8d2c0, 0.92, 0),
    leaf: finish(0x3f7a45, 0.85, 0),
    leafPale: finish(0x6fa05a, 0.85, 0),
    soil: finish(0x2a2019, 1, 0),
    ceramic: finish(0xd8d4cc, 0.5, 0),
    // The ARK wiring standard, as Relink's plate has it (ship/relink/board.ts): red 48 V, blue 24 V, yellow 12 V, green 5 V, violet comms.
    wire: { R: finish(0x9e3838, 0.66, 0), B: finish(0x2c5796, 0.66, 0), Y: finish(0xa88a2b, 0.66, 0), G: finish(0x2f7452, 0.66, 0), V: finish(0x665799, 0.66, 0) },
    // Lamps and lights, which dim with the ship's power (power.ts sorts them by colour).
    lensWarm: glowing(0xffdfb0, 1.5),
    lensCool: glowing(0xd6ecff, 1.45),
    lensAmber: glowing(0xffa63a, 1.5),
    ledCyan: glowing(0x4fd8f0, 1.5),
    ledGreen: glowing(0x4fe08a, 1.3),
    ledAmber: glowing(0xffb648, 1.45),
    ledRed: glowing(0xf0503a, 1.4),
    ledBlue: glowing(0x4b95ff, 1.05),
  };
}
export type Finishes = ReturnType<typeof buildFinishes>;

// ------------------------------------------------------------------------------------ sheets

/** A piece of a sheet, as texture coordinates, and its size in pixels. */
export interface Region {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  w: number;
  h: number;
}

/**
 * One canvas many small pictures share, filled shelf by shelf as the rooms are built. Each picture is
 * painted once per `key`; asking again returns the same piece.
 */
export class Sheet {
  readonly texture: THREE.CanvasTexture;
  private readonly g: CanvasRenderingContext2D;
  private readonly across: number;
  private readonly down: number;
  private readonly regions = new Map<string, Region>();
  /** Shelves already begun: where each is, how tall, and how far along it is filled. */
  private readonly shelves: { y: number; h: number; x: number }[] = [];
  private bottom = 0;

  constructor(across: number, down: number, name: string, ground: string | null) {
    this.across = across;
    this.down = down;
    const canvas = document.createElement('canvas');
    canvas.width = across;
    canvas.height = down;
    this.g = canvas.getContext('2d', PAINT_CONTEXT)!;
    if (ground) {
      this.g.fillStyle = ground;
      this.g.fillRect(0, 0, across, down);
    }
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.name = name;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    // Large only because it packs many small pictures: the Performance tier leaves it at its size (disposeSceneTextures.ts).
    this.texture.userData.atlas = true;
  }

  region(key: string, w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): Region {
    const had = this.regions.get(key);
    if (had) return had;
    const PAD = 4;
    const W = Math.ceil(w) + PAD * 2;
    const H = Math.ceil(h) + PAD * 2;
    // The shelf that wastes least, or a new one.
    let shelf = this.shelves.filter((s) => s.h >= H && s.h <= H * 1.5 && s.x + W <= this.across).sort((a, b) => a.h - b.h)[0];
    if (!shelf) {
      if (this.bottom + H > this.down) throw new Error(`fittings: the ${this.texture.name} sheet is full (asked for ${key}, ${w} x ${h})`);
      shelf = { y: this.bottom, h: H, x: 0 };
      this.shelves.push(shelf);
      this.bottom += H;
    }
    const x = shelf.x + PAD;
    const y = shelf.y + PAD;
    shelf.x += W;
    const { g } = this;
    g.save();
    g.beginPath();
    g.rect(x - 1, y - 1, w + 2, h + 2);
    g.clip();
    g.translate(x, y);
    paint(g, w, h);
    g.restore();
    const region = { u0: x / this.across, v0: 1 - (y + h) / this.down, u1: (x + w) / this.across, v1: 1 - y / this.down, w, h };
    this.regions.set(key, region);
    return region;
  }

  /** How much of the sheet's height is taken, 0 to 1. */
  get used(): number {
    return this.bottom / this.down;
  }
}

/** Points a flat geometry's 0..1 texture coordinates at a piece of a sheet. */
export function onRegion(geo: THREE.BufferGeometry, r: Region): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, r.u0 + uv.getX(i) * (r.u1 - r.u0), r.v0 + uv.getY(i) * (r.v1 - r.v0));
  return geo;
}

/** Gives every corner of a geometry one colour and opacity, for the sheets' materials, which read them. */
export function tinted(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, opacity: number): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const n = geo.getAttribute('position').count;
  const rgba = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) rgba.set([c.r, c.g, c.b, opacity], i * 4);
  geo.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
  return geo;
}

export interface Sheets {
  /** Lettering, arrows, soot and contact shadows: unlit, on a clear ground. */
  decal: Sheet;
  /** Labels, papers, dials, spines: lit like any surface. */
  print: Sheet;
  /** Screens that never change: they glow by their own picture and follow the ship's power. */
  still: Sheet;
  /** Painted light, added to what it lies on. */
  light: Sheet;
  decalMat: THREE.MeshBasicMaterial;
  printMat: THREE.MeshStandardMaterial;
  stillMat: THREE.MeshStandardMaterial;
  lightMat: THREE.MeshBasicMaterial;
}

/** The ship's own set; or `small`, one for the two places that are not the Wren's, which hold less. */
export function buildSheets(small = false): Sheets {
  const decal = small ? new Sheet(1024, 1024, 'decal-away', null) : new Sheet(2048, 2048, 'decal', null);
  const print = small ? new Sheet(1024, 1024, 'print-away', '#8d8d88') : new Sheet(1024, 2048, 'print', '#8d8d88');
  const still = small ? new Sheet(512, 512, 'still-away', '#02070a') : new Sheet(1024, 1536, 'still', '#02070a');
  const light = new Sheet(512, 512, 'light', null);
  // The same shaders the batching's tinted decals and glows compile, so nothing new to build.
  const decalMat = new THREE.MeshBasicMaterial({ map: decal.texture, transparent: true, depthWrite: false, vertexColors: true });
  decalMat.name = 'sheet-decal';
  const printMat = new THREE.MeshStandardMaterial({ map: print.texture, roughness: 0.8, metalness: 0 });
  printMat.name = 'sheet-print';
  const stillMat = new THREE.MeshStandardMaterial({ map: still.texture, emissiveMap: still.texture, emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.4, metalness: 0 });
  stillMat.name = 'sheet-still';
  const lightMat = new THREE.MeshBasicMaterial({ map: light.texture, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true });
  lightMat.name = 'sheet-light';
  return { decal, print, still, light, decalMat, printMat, stillMat, lightMat };
}

/**
 * Stencilled lettering in the ship's own style (wallsTextures.ts, buildStencilTextTexture: bone
 * white, letter-spaced, worn), on the shared sheet. `h` is the capitals' height in metres; returns
 * the mesh, facing +Z, for the caller to place.
 */
export function lettering(s: Sheets, text: string, h: number, opts: { color?: THREE.ColorRepresentation; opacity?: number; px?: number; plain?: boolean } = {}): THREE.Mesh {
  const px = opts.px ?? 34;
  const font = `bold ${px}px Rajdhani, sans-serif`;
  const spacing = px * (opts.plain ? 0.06 : 0.2);
  const probe = measure(font);
  let width = 0;
  for (const ch of text) width += probe.measureText(ch).width + spacing;
  const w = Math.ceil(width + px * 0.3);
  const tall = Math.ceil(px * 1.1);
  const region = s.decal.region(`text:${text}:${px}:${opts.plain ? 1 : 0}`, w, tall, (g) => {
    g.font = font;
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,255,255,0.92)';
    let x = px * 0.15 + spacing / 2;
    for (const ch of text) {
      g.fillText(ch, x, tall / 2 + px * 0.04);
      x += probe.measureText(ch).width + spacing;
    }
    if (opts.plain) return;
    // Paint worn thin: specks taken out, as the ship's other stencils have.
    const rng = mulberry32(hash(text));
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < w * 0.9; i++) {
      g.fillStyle = `rgba(0,0,0,${0.2 + rng() * 0.6})`;
      g.fillRect(rng() * w, rng() * tall, 1 + rng() * 1.6, 1 + rng() * 1.2);
    }
    g.globalCompositeOperation = 'source-over';
  });
  // The capitals are about 0.66 of the font's size.
  const scale = h / (px * 0.66);
  const mesh = new THREE.Mesh(tinted(onRegion(new THREE.PlaneGeometry(w * scale, tall * scale), region), opts.color ?? 0xd6d0c4, opts.opacity ?? 0.8), s.decalMat);
  mesh.renderOrder = 1;
  return mesh;
}

let measurer: CanvasRenderingContext2D | null = null;
function measure(font: string): CanvasRenderingContext2D {
  measurer ??= document.createElement('canvas').getContext('2d')!;
  measurer.font = font;
  return measurer;
}
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A decal on the shared sheet, facing +Z. */
export function decal(s: Sheets, key: string, w: number, h: number, pw: number, ph: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void, color: THREE.ColorRepresentation = 0xffffff, opacity = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(tinted(onRegion(new THREE.PlaneGeometry(w, h), s.decal.region(key, pw, ph, paint)), color, opacity), s.decalMat);
  mesh.renderOrder = 1;
  return mesh;
}

/** The soft dark where something stands on the deck, over a footprint `w` by `d`: flat, facing up. */
export function contactShadow(s: Sheets, w: number, d: number, opacity = 0.62): THREE.Mesh {
  const mesh = decal(s, 'contact', w + 0.34, d + 0.34, 96, 96, (g, cw, ch) => {
    // Worked out pixel by pixel on a canvas of its own (raw pixels ignore the sheet's clip and shift), then drawn in.
    const own = document.createElement('canvas');
    own.width = cw;
    own.height = ch;
    const o = own.getContext('2d')!;
    const img = o.createImageData(cw, ch);
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const dx = Math.min(x + 0.5, cw - x - 0.5) / cw;
        const dy = Math.min(y + 0.5, ch - y - 0.5) / ch;
        const k = Math.min(1, Math.min(dx, dy) / 0.2);
        img.data.set([0, 0, 0, Math.round(255 * k * k * (3 - 2 * k))], (y * cw + x) * 4);
      }
    }
    o.putImageData(img, 0, 0);
    g.drawImage(own, 0, 0);
  }, 0xffffff, opacity);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/** A printed surface on the shared sheet, facing +Z: a label, a paper, a dial. */
export function print(s: Sheets, key: string, w: number, h: number, pw: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.Mesh {
  return new THREE.Mesh(onRegion(new THREE.PlaneGeometry(w, h), s.print.region(key, pw, Math.round((pw * h) / w), paint)), s.printMat);
}

/** A screen that never changes, on the shared sheet, facing +Z. */
export function stillScreen(s: Sheets, key: string, w: number, h: number, pw: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.Mesh {
  return new THREE.Mesh(onRegion(new THREE.PlaneGeometry(w, h), s.still.region(key, pw, Math.round((pw * h) / w), paint)), s.stillMat);
}

/** Painted light: the Watch Room's own four shapes (lightingTextures.ts), any colour, one draw a room. */
export type LightShape = 'halo' | 'bar' | 'cone' | 'pool';
export function paintedLight(s: Sheets, shape: LightShape, w: number, h: number, color: THREE.ColorRepresentation, strength: number): THREE.Mesh {
  const source = { halo: buildRadialGlowTexture, bar: buildBarGlowTexture, cone: buildWallConeTexture, pool: buildFloorPoolTexture }[shape];
  const image = source().image as HTMLCanvasElement;
  const region = s.light.region(shape, image.width, image.height, (g) => g.drawImage(image, 0, 0));
  const mesh = new THREE.Mesh(tinted(onRegion(new THREE.PlaneGeometry(w, h), region), color, strength), s.lightMat);
  mesh.renderOrder = 2;
  return mesh;
}

// ------------------------------------------------------------------------------------ shapes

export { chamferBox };

const UP = new THREE.Vector3(0, 1, 0);

/** A round bar between two points. A long thin one has no ends to it: nobody sees them, and they are half its triangles. */
export function bar(a: THREE.Vector3, b: THREE.Vector3, radius: number, sides = radius < 0.03 ? 6 : 8): THREE.BufferGeometry {
  const d = b.clone().sub(a);
  const geo = new THREE.CylinderGeometry(radius, radius, d.length(), sides, 1, d.length() > radius * 7);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
  return geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** A cable or pipe through some points. */
export function cable(points: THREE.Vector3[], radius: number, sides = 6, perPoint = 6): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return new THREE.TubeGeometry(curve, Math.max(2, (points.length - 1) * perPoint), radius, sides, false);
}

/** The points of a cable hanging between two others, `drop` metres below the straight line at its lowest. */
export function hanging(a: THREE.Vector3, b: THREE.Vector3, drop: number, pieces = 4): THREE.Vector3[] {
  return Array.from({ length: pieces + 1 }, (_, i) => {
    const k = i / pieces;
    const p = a.clone().lerp(b, k);
    p.y -= drop * 4 * k * (1 - k);
    return p;
  });
}

/** A run of straight pipe with rounded corners, `r` the bend's radius. */
export function piping(points: THREE.Vector3[], radius: number, r = radius * 2, sides = 10): THREE.BufferGeometry {
  const path = new THREE.CurvePath<THREE.Vector3>();
  let from = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const inDir = p.clone().sub(points[i - 1]);
    const outDir = points[i + 1].clone().sub(p);
    const k = Math.min(r, inDir.length() / 2, outDir.length() / 2);
    const a = p.clone().addScaledVector(inDir.normalize(), -k);
    const b = p.clone().addScaledVector(outDir.normalize(), k);
    if (a.distanceTo(from) > 1e-3) path.add(new THREE.LineCurve3(from, a));
    path.add(new THREE.QuadraticBezierCurve3(a, p, b));
    from = b;
  }
  path.add(new THREE.LineCurve3(from, points[points.length - 1]));
  // Rings where the path bends, few where it runs straight.
  const geos: THREE.BufferGeometry[] = path.curves.map((c) => (c instanceof THREE.LineCurve3 ? new THREE.TubeGeometry(c, 1, radius, sides) : new THREE.TubeGeometry(c, 5, radius, sides)));
  const merged = mergeGeometries(geos, false)!;
  for (const g of geos) g.dispose();
  return merged;
}

/** A flat band round something upright and round, open at both ends: `h` tall at radius `r`. */
export const hoop = (r: number, h: number, sides = 14): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, h, sides, 1, true);

/** The same surface seen from inside: a throat, a well, the back of a hood. */
export function insideOut(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const attr of Object.values(g.attributes) as THREE.BufferAttribute[]) {
    for (let i = 0; i < attr.count; i += 3) {
      for (let k = 0; k < attr.itemSize; k++) {
        const v = attr.getComponent(i + 1, k);
        attr.setComponent(i + 1, k, attr.getComponent(i + 2, k));
        attr.setComponent(i + 2, k, v);
      }
    }
  }
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

/** A coil spring standing on y = 0. */
export function spring(radius: number, height: number, turns: number, wire: number): THREE.BufferGeometry {
  const n = Math.round(turns * 6);
  const points = Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * turns * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * radius, (i / n) * height, Math.sin(a) * radius);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), n, wire, 3, false);
}

/** Texture coordinates in metres over the kit's plate (4 by 3), for a shape cut from an outline. */
export function metricUv(geo: THREE.BufferGeometry, tu = 4, tv = 3): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tu, uv.getY(i) / tv);
  return geo;
}

// ------------------------------------------------------------------------------------ what moves

/** A plain finish's moving assemblies all draw with one of these two: with a glow that can be turned up, or without. */
const fusedBase = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, vertexColors: true });

/**
 * An assembly of plain finishes as one mesh, for what moves: a piston and its rod, a fan, a door
 * leaf. Each part's colour and finish goes into its corners (materialMerge.ts), as the batching does
 * for what stands still, so the assembly is one draw call and one shader the ship already has.
 */
export class Fused {
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly matrix = new THREE.Matrix4();

  /** Adds a shape in one finish, at a place and turn in the assembly's own space. */
  add(geo: THREE.BufferGeometry, mat: THREE.MeshStandardMaterial, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    const g = geo.index ? geo.toNonIndexed() : copyBuffers(geo);
    g.applyMatrix4(this.matrix.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    writeSurfaceAttributes(g, mat);
    this.parts.push(g);
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts, false)!;
    for (const g of this.parts) g.dispose();
    this.parts.length = 0;
    return merged;
  }
}

/** The material Fused assemblies draw with, and its glow: 1 as built, 0 dark. */
export function fusedMaterial(): { material: THREE.MeshStandardMaterial; glow: { value: number } } {
  const material = fusedBase();
  const glow = { value: 1 };
  readSurfaceAttributes(material, glow);
  return { material, glow };
}

/**
 * Several small loose things that each move by a little, as one mesh: their corners are moved here
 * rather than by the graphics card, which for a few hundred of them costs less than a draw call each.
 */
export class Loose {
  readonly mesh: THREE.Mesh;
  private readonly rest: Float32Array;
  private readonly restNormal: Float32Array;
  private readonly runs: { start: number; count: number; pivot: THREE.Vector3 }[] = [];
  private readonly turn = new THREE.Matrix4();
  private readonly e = new THREE.Euler();

  /** @param things each one's shape in the zone's space, and the point it turns about */
  constructor(things: { geo: THREE.BufferGeometry; pivot: THREE.Vector3 }[], material: THREE.Material) {
    let start = 0;
    for (const { geo, pivot } of things) {
      const count = geo.getAttribute('position').count;
      this.runs.push({ start, count, pivot });
      start += count;
    }
    const geo = mergeGeometries(things.map((t) => t.geo), false)!;
    this.rest = (geo.getAttribute('position').array as Float32Array).slice();
    this.restNormal = (geo.getAttribute('normal').array as Float32Array).slice();
    (geo.getAttribute('position') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    geo.computeBoundingSphere();
    if (geo.boundingSphere) geo.boundingSphere.radius += 0.3;
    this.mesh = new THREE.Mesh(geo, material);
  }

  /** Puts thing `i` at a small shift and turn from where it rests. Call done() after the last. */
  pose(i: number, dx: number, dy: number, dz: number, rx: number, ry: number, rz: number): void {
    const { rest, restNormal } = this;
    const { start, count, pivot } = this.runs[i];
    const { x: px, y: py, z: pz } = pivot;
    const pos = this.mesh.geometry.getAttribute('position').array as Float32Array;
    const nor = this.mesh.geometry.getAttribute('normal').array as Float32Array;
    const [a, b, c, , d, e, f, , g, h, j] = this.turn.makeRotationFromEuler(this.e.set(rx, ry, rz)).elements;
    for (let k = start * 3, end = (start + count) * 3; k < end; k += 3) {
      const x = rest[k] - px;
      const y = rest[k + 1] - py;
      const z = rest[k + 2] - pz;
      pos[k] = a * x + d * y + g * z + px + dx;
      pos[k + 1] = b * x + e * y + h * z + py + dy;
      pos[k + 2] = c * x + f * y + j * z + pz + dz;
      const nx = restNormal[k];
      const ny = restNormal[k + 1];
      const nz = restNormal[k + 2];
      nor[k] = a * nx + d * ny + g * nz;
      nor[k + 1] = b * nx + e * ny + h * nz;
      nor[k + 2] = c * nx + f * ny + j * nz;
    }
  }

  done(): void {
    this.mesh.geometry.getAttribute('position').needsUpdate = true;
    this.mesh.geometry.getAttribute('normal').needsUpdate = true;
  }
}
