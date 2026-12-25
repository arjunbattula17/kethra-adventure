import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ENGINE } from '../../../content/tuning';
import { t } from '../../../content/strings';
import { block, metricBox } from '../../interior/zoneKit';
import type { ZoneBuild } from '../../interior/zoneKit';
import { Fused, bar, chamferBox, fusedMaterial, insideOut, lettering, metricUv, piping, print, spring, tinted } from '../../interior/fittings';
import { copyBuffers, writeSurfaceAttributes } from '../../interior/materialMerge';
import { PISTONS } from './clock';
import type { DriveClock } from './clock';

/**
 * An engine room's own directions (DECISIONS D-58): `u` metres outboard of the inboard wall, `y` up
 * and `s` metres aft of the fore wall. The two rooms are mirror images across the ship's centreline,
 * and in these they are one description. Pieces are mirrored by where they stand, never by a negative
 * scale, which would turn their faces inside out.
 */
export class Bay {
  readonly z: ZoneBuild;
  /** -1 for the port engine, +1 for the starboard one: the world X that outboard is. */
  readonly side: -1 | 1;
  private readonly x0: number;
  private readonly z0: number;

  constructor(z: ZoneBuild, side: -1 | 1) {
    this.z = z;
    this.side = side;
    this.x0 = side < 0 ? z.zone.x1 : z.zone.x0;
    this.z0 = z.zone.z0;
  }

  x(u: number): number {
    return this.x0 + this.side * u;
  }
  s(s: number): number {
    return this.z0 + s;
  }
  at(u: number, y: number, s: number): THREE.Vector3 {
    return new THREE.Vector3(this.x(u), y, this.z0 + s);
  }
  /** Sets a shape down at a place; its turns are in the world's axes. */
  add(geo: THREE.BufferGeometry, mat: THREE.Material, u: number, y: number, s: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
    const mesh = block(this.z.group, geo, mat, this.x(u), y, this.z0 + s);
    if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
    return mesh;
  }
  /** Adds a shape whose corners are already where they belong in the ship. */
  raw(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
    return block(this.z.group, geo, mat, 0, 0, 0);
  }
  /** The yaw of a flat thing that faces the inboard wall, or the outboard one. */
  facing(way: 'in' | 'out'): number {
    return (way === 'in' ? -this.side : this.side) > 0 ? Math.PI / 2 : -Math.PI / 2;
  }
}

/** Where the drive lies: its axis, its casing's radius, and where each part of it begins, fore to aft. */
export const DRIVE = { u: 8.4, y: 2.45, r: 1.7, mouth: 2.95, stage: 4.45, core: 7.8, nozzle: 10.0, end: 11.88 } as const;
const PISTON_AT = Array.from({ length: PISTONS }, (_, k) => DRIVE.stage + 0.46 + k * 0.82);
/** Heights over the deck: the sleeve a piston's rod runs in, its block at its lowest, the yoke over it. */
const HEAD = { sleeve: 4.66, block: 5.0, yoke: 5.98 } as const;
const RING_AT = Array.from({ length: 6 }, (_, k) => DRIVE.core + 0.3 + k * 0.32);
const RING_R = 2.08;

/** A drum lying fore and aft, `fore` and `aft` its radii at each end; texture coordinates in metres over 4 by 3. */
export function drum(fore: number, aft: number, len: number, sides = 32, open = false): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(aft, fore, len, sides, 1, open);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const round = (Math.PI * (fore + aft)) / 4;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * round, (uv.getY(i) * len) / 3);
  return geo.rotateX(Math.PI / 2);
}

/** `n` copies of a shape round the drive's axis at radius `r`, each turned to stand out from it, as one. */
function round(geo: THREE.BufferGeometry, n: number, r: number, from = 0): THREE.BufferGeometry {
  const copies = Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * Math.PI * 2;
    return copyBuffers(geo).rotateZ(a).translate(Math.cos(a) * r, Math.sin(a) * r, 0);
  });
  const merged = mergeGeometries(copies, false)!;
  for (const c of copies) c.dispose();
  geo.dispose();
  return merged;
}

/** A length of thick curved plate about the axis, between two angles and two radii: the core's armour. */
function stave(a0: number, a1: number, r0: number, r1: number, len: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r1, a0, a1, false);
  shape.absarc(0, 0, r0, a1, a0, true);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 1, curveSegments: 5 });
  return metricUv(geo.translate(0, 0, -len / 2), 4, 3);
}

/** A bolt's head: five flats and a face, with no back, which is against what it holds. `way` is the way it faces, fore or aft. */
const boltHead = (way: number, r = 0.05, h = 0.07): THREE.BufferGeometry => {
  const head = new THREE.ConeGeometry(r, h * 0.18, 5, 1, true).translate(0, h * 0.59, 0);
  const sides = new THREE.CylinderGeometry(r, r, h, 5, 1, true);
  const both = mergeGeometries([head, sides], false)!;
  return both.rotateX((way * Math.PI) / 2);
};

export interface Drive {
  /** Poses everything that moves for the clock as it stands. */
  pose(clock: DriveClock, dt: number): void;
  /** Where each relief valve's mouth is, and which way it points. The first four are the pistons' own. */
  valves: { at: THREE.Vector3; way: THREE.Vector3 }[];
  /** The mouth of the pressure stack. */
  stack: THREE.Vector3;
  /** A joint on each flank that leaks a little. */
  leaks: THREE.Vector3[];
  /** The moving parts' material, for what else in the room moves. */
  moving: THREE.MeshStandardMaterial;
}

export async function buildDrive(b: Bay): Promise<Drive> {
  const { z, side } = b;
  const { kit } = z;
  const { m, f, s: sheets } = kit;
  const D = DRIVE;
  const ax = b.x(D.u);
  /** A part centred on the drive's axis. */
  const on = (geo: THREE.BufferGeometry, mat: THREE.Material, s: number) => b.add(geo, mat, D.u, D.y, s);
  const spin = fusedMaterial();
  const moving = spin.material;
  kit.animated.add(moving);
  kit.ownLight.add(moving);
  const animate = <T extends THREE.Object3D>(o: T): T => {
    z.group.add(o);
    kit.noMerge.add(o);
    return o;
  };

  await kit.pause();
  // ------------------------------------------------------------------ the intake
  const mouthR = 1.24;
  on(drum(mouthR, 1.6, D.stage - D.mouth - 0.1, 28), m.panel, (D.mouth + D.stage) / 2);
  on(new THREE.TorusGeometry(mouthR + 0.02, 0.13, 7, 30), f.steel, D.mouth + 0.02);
  on(new THREE.TorusGeometry(mouthR - 0.1, 0.016, 3, 32), f.lensAmber, D.mouth - 0.05);
  // Ribs down the cone, standing out more as it widens.
  on(round(new THREE.BoxGeometry(0.2, 0.07, 1.34).rotateY(0.25), 16, 1.5), f.steelDark, (D.mouth + D.stage) / 2 + 0.02);
  for (const [r, at] of [[1.42, 0.42], [1.55, 0.95]]) on(new THREE.TorusGeometry(r, 0.05, 5, 26), m.rail, D.mouth + at);
  // Down the throat: dark, with an ember at the end of it for the fan to cut across.
  on(insideOut(drum(mouthR - 0.06, 0.95, 0.9, 28, true)), f.black, D.mouth + 0.45);
  const ember = new THREE.MeshStandardMaterial({ color: 0x120a05, emissive: 0xff7a24, emissiveIntensity: 0.8, roughness: 0.6, metalness: 0 });
  kit.animated.add(ember);
  kit.ownLight.add(ember);
  const throat = b.add(new THREE.CircleGeometry(1.1, 28), ember, D.u, D.y, D.mouth + 0.62, 0, Math.PI, 0);
  kit.noMerge.add(throat);
  const fan = new Fused();
  fan.add(new THREE.SphereGeometry(0.26, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), f.steel, 0, 0, 0, -Math.PI / 2);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    fan.add(new THREE.BoxGeometry(0.82, 0.24, 0.025).rotateX(0.62).translate(0.62, 0, 0).rotateZ(a), f.steelDark);
  }
  const fanMesh = animate(new THREE.Mesh(fan.geometry(), moving));
  fanMesh.position.copy(b.at(D.u, D.y, D.mouth + 0.3));
  await kit.pause();
  // The grille over the mouth.
  for (const r of [0.34, 0.66, 0.96]) on(new THREE.TorusGeometry(r, 0.022, 3, 22), f.bright, D.mouth - 0.02);
  on(round(new THREE.BoxGeometry(1.0, 0.045, 0.045), 8, 0.62, Math.PI / 8), f.bright, D.mouth - 0.01);
  on(drum(0.12, 0.16, 0.1, 12), f.amber, D.mouth - 0.06);

  // Feed pipes, down from the ceiling and into the cone's shoulders.
  const H = z.zone.height;
  for (const [du, r, mat, high] of [[-1.05, 0.2, f.steel, 4.6], [-0.42, 0.15, f.copper, 5.0], [0.42, 0.15, f.copper, 5.2], [1.05, 0.2, f.steel, 4.8]] as const) {
    const s = D.mouth + 0.62;
    const into = D.y + Math.sqrt(Math.max(0, 1.42 ** 2 - (du * 0.8) ** 2));
    b.raw(piping([b.at(D.u + du * 1.35, H, s - 0.55), b.at(D.u + du * 1.35, high, s - 0.55), b.at(D.u + du * 0.8, high - 0.3, s), b.at(D.u + du * 0.8, into - 0.1, s)], r, 0.3), mat);
    for (const y of [H - 0.25, 6.4, high + 0.35]) b.add(new THREE.CylinderGeometry(r + 0.06, r + 0.06, 0.09, 14), m.bolt, D.u + du * 1.35, y, s - 0.55);
    b.add(new THREE.CylinderGeometry(r + 0.07, r + 0.07, 0.1, 14), m.bolt, D.u + du * 0.8, into + 0.1, s);
  }

  await kit.pause();
  // ------------------------------------------------------------------ the compression stage
  const stageLen = D.core - D.stage;
  const stageMid = (D.core + D.stage) / 2;
  on(drum(D.r, D.r, stageLen), m.panel, stageMid);
  for (const s of [D.stage + 0.04, D.core - 0.12]) {
    on(drum(2.0, 2.0, 0.22), m.recess, s);
    on(drum(2.06, 2.06, 0.07), m.rail, s);
    for (const face of [-1, 1]) on(round(boltHead(face), 18, 1.86), m.bolt, s + face * 0.13);
  }
  for (let k = 0; k < 3; k++) {
    const s = (PISTON_AT[k] + PISTON_AT[k + 1]) / 2;
    on(drum(D.r + 0.1, D.r + 0.1, 0.12), m.rail, s);
  }
  await kit.pause();
  // Stringers along the flanks, and an armoured hatch on each with its warning.
  on(round(metricBox(0.09, 0.13, stageLen - 0.3, [1, 1]), 10, D.r + 0.03, Math.PI / 10), m.rail, stageMid);
  for (const way of ['in', 'out'] as const) {
    const out = way === 'in' ? -1 : 1;
    const flank = D.u + out * (D.r + 0.09);
    for (const [s, w] of [[PISTON_AT[0] + 0.41, 0.66], [PISTON_AT[2] + 0.41, 0.66]]) {
      b.add(chamferBox(0.32, 0.86, w, 0.03), f.steelDark, flank - out * 0.1, D.y - 0.02, s);
      b.add(chamferBox(0.04, 0.68, w - 0.18, 0.015), f.grey, flank + out * 0.07, D.y - 0.02, s);
      for (const [dy, ds] of [[-0.34, -0.24], [-0.34, 0.24], [0.34, -0.24], [0.34, 0.24]]) b.add(new THREE.CylinderGeometry(0.028, 0.028, 0.05, 6).rotateZ(Math.PI / 2), m.bolt, flank + out * 0.07, D.y - 0.02 + dy, s + ds);
      b.raw(bar(b.at(flank + out * 0.14, D.y - 0.2, s - 0.13), b.at(flank + out * 0.14, D.y - 0.2, s + 0.13), 0.02), f.amber);
    }
    // Each line of lettering: its words, how tall, where along the flank, how high, how far off it, its colour.
    const words: [string, number, number, number, number, THREE.ColorRepresentation][] = [
      [t(side < 0 ? 'sign.drive.1' : 'sign.drive.2'), 0.13, PISTON_AT[1] + 0.41, D.y + 0.1, 0.035, 0xe6dfd0],
      [t('sign.drive.pressure'), 0.055, PISTON_AT[1] + 0.41, D.y - 0.18, 0.035, 0xf2b63d],
      [t('sign.drive.load.1'), 0.036, PISTON_AT[0] + 0.41, D.y + 0.2, 0.095, 0xf2b63d],
      [t('sign.drive.load.2'), 0.036, PISTON_AT[0] + 0.41, D.y + 0.13, 0.095, 0xf2b63d],
      [t('sign.drive.load.1'), 0.036, PISTON_AT[2] + 0.41, D.y + 0.2, 0.095, 0xf2b63d],
      [t('sign.drive.load.2'), 0.036, PISTON_AT[2] + 0.41, D.y + 0.13, 0.095, 0xf2b63d],
    ];
    // A flat plate between the hatches carries the drive's name.
    b.add(chamferBox(0.26, 0.72, 0.98, 0.02), f.black, flank - out * 0.1, D.y - 0.02, PISTON_AT[1] + 0.41);
    b.add(chamferBox(0.03, 0.05, 0.86, 0.01), f.amber, flank + out * 0.035, D.y - 0.32, PISTON_AT[1] + 0.41);
    for (const [text, h, s, y, off, color] of words) {
      const sign = lettering(sheets, text, h, { color, opacity: 0.95 });
      sign.position.copy(b.at(flank + out * off, y, s));
      sign.rotation.y = b.facing(way);
      z.group.add(sign);
    }
  }

  await kit.pause();
  // ------------------------------------------------------------------ the pistons
  for (const s of PISTON_AT) {
    b.add(metricBox(1.5, 0.5, 0.68, [2, 2]), m.recess, D.u, 4.2, s);
    b.add(chamferBox(1.36, 0.1, 0.62, 0.025), f.steel, D.u, 4.49, s);
    b.add(new THREE.CylinderGeometry(0.21, 0.27, 0.2, 16), f.steelDark, D.u, 4.62, s);
    b.add(new THREE.TorusGeometry(0.17, 0.035, 5, 14).rotateX(Math.PI / 2), f.brass, D.u, 4.73, s);
    for (const du of [-0.55, 0.55]) {
      b.raw(bar(b.at(D.u + du, 4.5, s), b.at(D.u + du, HEAD.yoke, s), 0.055, 10), f.bright);
      b.add(new THREE.CylinderGeometry(0.09, 0.1, 0.12, 10), m.bolt, D.u + du, 4.58, s);
      b.add(new THREE.CylinderGeometry(0.085, 0.085, 0.1, 6), m.bolt, D.u + du, HEAD.yoke + 0.14, s);
    }
    b.add(chamferBox(1.46, 0.2, 0.5, 0.04), f.steelDark, D.u, HEAD.yoke, s);
    b.add(chamferBox(1.2, 0.05, 0.52, 0.012), f.amber, D.u, HEAD.yoke - 0.02, s);
    // Accumulators on the yoke, which take the pressure the rod drives up into them.
    for (const du of [-0.33, 0.33]) {
      b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.28, 12), f.red, D.u + du, HEAD.yoke + 0.24, s);
      b.add(new THREE.SphereGeometry(0.1, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2), f.red, D.u + du, HEAD.yoke + 0.38, s);
    }
  }
  await kit.pause();
  // The four hammers: a block on the guide columns, its polished rod down into the sleeve and a
  // striker pin up through the yoke. One shape at four heights.
  const hammer = new Fused();
  hammer.add(chamferBox(0.92, 0.42, 0.58, 0.06), f.bone, 0, 0, 0);
  hammer.add(chamferBox(0.96, 0.1, 0.62, 0.02), f.amber, 0, -0.1, 0);
  hammer.add(chamferBox(0.66, 0.09, 0.61, 0.02), f.steelDark, 0, 0.17, 0);
  for (const du of [-0.55, 0.55]) hammer.add(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 10), f.brass, du, 0, 0);
  hammer.add(new THREE.CylinderGeometry(0.12, 0.12, 0.9, 14), f.bright, 0, -0.6, 0);
  hammer.add(new THREE.CylinderGeometry(0.075, 0.075, 1.02, 10), f.bright, 0, 0.62, 0);
  hammer.add(new THREE.CylinderGeometry(0.1, 0.075, 0.07, 10), f.amber, 0, 1.13, 0);
  for (const du of [-0.49, 0.49]) hammer.add(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), f.copper, du, 0.02, 0.2, 0, 0, Math.PI / 2);
  const hammers = animate(new THREE.InstancedMesh(hammer.geometry(), moving, PISTONS));
  hammers.name = 'pistons';
  hammers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  hammers.frustumCulled = false;

  await kit.pause();
  // Hydraulics: a manifold along each shoulder, and from it a hose to each hammer that bows and
  // straightens as the hammer moves. Each hose lies in one plane, so its shape is worked out here.
  const manifoldY = D.y + 1.58;
  const manifoldU = 1.06;
  for (const du of [-manifoldU, manifoldU]) {
    b.raw(bar(b.at(D.u + du, manifoldY, D.stage + 0.2), b.at(D.u + du, manifoldY, D.core - 0.26), 0.075, 10), f.copper);
    for (const s of PISTON_AT) b.add(chamferBox(0.2, 0.2, 0.2, 0.03), f.brass, D.u + du, manifoldY, s + 0.2);
  }
  const HOSE = { rings: 11, sides: 6, r: 0.036 };
  const hosePos = new Float32Array(PISTONS * 2 * HOSE.rings * HOSE.sides * 3);
  const hoseGeo = new THREE.BufferGeometry();
  hoseGeo.setAttribute('position', new THREE.BufferAttribute(hosePos, 3).setUsage(THREE.DynamicDrawUsage));
  const hoseNormal = new Float32Array(hosePos.length);
  hoseGeo.setAttribute('normal', new THREE.BufferAttribute(hoseNormal, 3).setUsage(THREE.DynamicDrawUsage));
  writeSurfaceAttributes(hoseGeo, f.rubber);
  const hoseIndex: number[] = [];
  for (let h = 0; h < PISTONS * 2; h++) {
    for (let i = 0; i < HOSE.rings - 1; i++) {
      for (let j = 0; j < HOSE.sides; j++) {
        const p = (i2: number, j2: number) => (h * HOSE.rings + i2) * HOSE.sides + (j2 % HOSE.sides);
        hoseIndex.push(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i, j), p(i + 1, j + 1), p(i + 1, j));
      }
    }
  }
  hoseGeo.setIndex(hoseIndex);
  await kit.pause();
  // The shared material reads its surface from every mesh it draws, and hoses may show either face.
  const hoses = animate(new THREE.Mesh(hoseGeo, moving));
  hoses.name = 'hoses';
  hoses.frustumCulled = false;
  const bendHoses = (heights: number[]): void => {
    let v = 0;
    for (let k = 0; k < PISTONS; k++) {
      for (const way of [-1, 1]) {
        const zz = b.s(PISTON_AT[k] + 0.2);
        const x0 = ax + way * manifoldU;
        const y0 = manifoldY + 0.1;
        const x1 = ax + way * 0.52;
        const y1 = HEAD.block + heights[k] + 0.02;
        // A quadratic curve bowed outward: more the nearer its two ends are.
        const bow = 0.62 - 0.32 * heights[k];
        const cx = ax + way * (manifoldU + bow);
        const cy = (y0 + y1) / 2 + 0.28;
        for (let i = 0; i < HOSE.rings; i++) {
          const q = i / (HOSE.rings - 1);
          const a = (1 - q) * (1 - q);
          const m1 = 2 * q * (1 - q);
          const e = q * q;
          const px = a * x0 + m1 * cx + e * x1;
          const py = a * y0 + m1 * cy + e * y1;
          let tx = 2 * (1 - q) * (cx - x0) + 2 * q * (x1 - cx);
          let ty = 2 * (1 - q) * (cy - y0) + 2 * q * (y1 - cy);
          const len = Math.hypot(tx, ty) || 1;
          tx /= len;
          ty /= len;
          for (let j = 0; j < HOSE.sides; j++) {
            // Wound the same way on both sides of the drive, so the faces look outward on both.
            const w = (j / HOSE.sides) * Math.PI * 2;
            const n = Math.cos(w);
            const nz = Math.sin(w);
            hoseNormal[v] = -ty * n;
            hoseNormal[v + 1] = tx * n;
            hoseNormal[v + 2] = nz;
            hosePos[v] = px - ty * n * HOSE.r;
            hosePos[v + 1] = py + tx * n * HOSE.r;
            hosePos[v + 2] = zz + nz * HOSE.r;
            v += 3;
          }
        }
      }
    }
    hoseGeo.getAttribute('position').needsUpdate = true;
    hoseGeo.getAttribute('normal').needsUpdate = true;
  };

  await kit.pause();
  // ------------------------------------------------------------------ gauges
  /** A dial's face; its needle is drawn over it. */
  const face = () =>
    print(sheets, 'dial', 1, 1, 160, (g, w, h) => {
      g.fillStyle = '#15181c';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d8d2c2';
      g.beginPath();
      g.arc(w / 2, h / 2, w * 0.47, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = w * 0.07;
      for (const [from, to, colour] of [[0.75, 1.75, '#5b8f66'], [1.75, 2.02, '#c08d2b'], [2.02, 2.25, '#a5372a']] as const) {
        g.strokeStyle = colour;
        g.beginPath();
        g.arc(w / 2, h / 2, w * 0.38, Math.PI * from, Math.PI * to);
        g.stroke();
      }
      g.strokeStyle = '#1d1f22';
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * (0.75 + (i / 10) * 1.5);
        g.lineWidth = i % 5 === 0 ? 5 : 2.5;
        g.beginPath();
        g.moveTo(w / 2 + Math.cos(a) * w * 0.41, h / 2 + Math.sin(a) * w * 0.41);
        g.lineTo(w / 2 + Math.cos(a) * w * 0.31, h / 2 + Math.sin(a) * w * 0.31);
        g.stroke();
      }
      g.fillStyle = '#1d1f22';
      g.textAlign = 'center';
      g.font = `700 ${Math.round(w * 0.12)}px Rajdhani, sans-serif`;
      g.fillText('MPa', w / 2, h * 0.76);
    });
  interface Dial { at: THREE.Vector3; turn: THREE.Quaternion; r: number; piston: number }
  const dials: Dial[] = [];
  const dial = (at: THREE.Vector3, yaw: number, pitch: number, r: number, piston: number) => {
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    const out = new THREE.Vector3(0, 0, 1).applyQuaternion(turn);
    const place = (o: THREE.Object3D, n: number) => {
      o.position.copy(at).addScaledVector(out, n);
      o.quaternion.copy(turn);
      z.group.add(o);
    };
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.13, r * 1.13, 0.09, 20, 1, true).rotateX(Math.PI / 2), f.steelDark);
    place(body, 0);
    const rim = new THREE.Mesh(new THREE.RingGeometry(r * 0.96, r * 1.13, 20), f.brass);
    place(rim, 0.0475);
    const picture = face();
    picture.geometry.scale(r * 2, r * 2, 1);
    place(picture, 0.047);
    dials.push({ at: at.clone().addScaledVector(out, 0.056), turn, r, piston });
  };
  for (let k = 0; k < PISTONS; k++) for (const way of ['in', 'out'] as const) dial(b.at(D.u + (way === 'in' ? -0.79 : 0.79), 4.22, PISTON_AT[k] - 0.02), b.facing(way), 0, 0.17, k);

  await kit.pause();
  // ------------------------------------------------------------------ the core
  const coreMid = (D.core + D.nozzle) / 2;
  const coreLen = D.nozzle - D.core;
  const glow = new THREE.MeshStandardMaterial({ color: 0x1a0d05, emissive: 0xff8f38, emissiveIntensity: 1.5, roughness: 0.6, metalness: 0 });
  kit.animated.add(glow);
  kit.ownLight.add(glow);
  const heart = on(drum(1.5, 1.5, coreLen - 0.1, 28), glow, coreMid);
  heart.name = 'engine-core';
  kit.noMerge.add(heart);
  const STAVES = 11;
  const GAP = 0.13;
  for (let i = 0; i < STAVES; i++) {
    const a = (i / STAVES) * Math.PI * 2 + 0.12;
    const wide = (Math.PI * 2) / STAVES;
    on(stave(a + GAP / 2, a + wide - GAP / 2, 1.56, 1.8, coreLen - 0.16), i % 3 === 1 ? f.heat[1] : i % 3 === 2 ? f.steelDark : f.heat[4], coreMid);
  }
  on(drum(2.12, 2.12, 0.24), m.recess, D.nozzle - 0.06);
  on(drum(2.18, 2.18, 0.07), m.rail, D.nozzle - 0.06);
  on(round(boltHead(-1), 18, 1.98), m.bolt, D.nozzle - 0.2);
  await kit.pause();
  // Light leaking out through the slits, as a fan of soft sheets standing out from them.
  const leakMat = sheets.lightMat.clone();
  leakMat.name = 'core-leak';
  kit.animated.add(leakMat);
  kit.ownLight.add(leakMat);
  const pool = sheets.light.region('leak', 64, 64, (g, w, h) => {
    const fade = g.createLinearGradient(0, 0, w, 0);
    fade.addColorStop(0, 'rgba(255,255,255,0.9)');
    fade.addColorStop(0.35, 'rgba(255,255,255,0.3)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in';
    const ends = g.createLinearGradient(0, 0, 0, h);
    ends.addColorStop(0, 'rgba(0,0,0,0)');
    ends.addColorStop(0.18, 'rgba(0,0,0,1)');
    ends.addColorStop(0.82, 'rgba(0,0,0,1)');
    ends.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = ends;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  });
  const sheetsOut: THREE.BufferGeometry[] = [];
  for (let i = 0; i < STAVES; i++) {
    const a = (i / STAVES) * Math.PI * 2 + 0.12;
    const quad = new THREE.PlaneGeometry(1.5, coreLen - 0.2);
    const uv = quad.getAttribute('uv') as THREE.BufferAttribute;
    for (let v = 0; v < 4; v++) uv.setXY(v, pool.u0 + uv.getX(v) * (pool.u1 - pool.u0), pool.v0 + uv.getY(v) * (pool.v1 - pool.v0));
    // Lying along the axis and standing out from it: the quad's own X is outward, its Y fore and aft.
    quad.rotateX(Math.PI / 2).translate(1.8 + 0.75, 0, 0).rotateZ(a);
    sheetsOut.push(tinted(quad, 0xff9a48, 0.5));
  }
  const leak = animate(new THREE.Mesh(mergeGeometries(sheetsOut, false)!, leakMat));
  leak.position.copy(b.at(D.u, D.y, coreMid));
  leak.renderOrder = 3;

  await kit.pause();
  // Containment rings: steel ones that stand, with a line of cold blue round each, and copper ones
  // between them that turn, their coils standing out.
  const lugs = new Fused();
  lugs.add(new THREE.TorusGeometry(RING_R - 0.02, 0.1, 6, 34), f.copper);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    lugs.add(chamferBox(0.17, 0.34, 0.19, 0.03).clone().rotateZ(a).translate(Math.cos(a) * (RING_R + 0.04), Math.sin(a) * (RING_R + 0.04), 0), f.steelDark);
    lugs.add(new THREE.BoxGeometry(0.05, 0.2, 0.12).rotateZ(a).translate(Math.cos(a) * (RING_R + 0.13), Math.sin(a) * (RING_R + 0.13), 0), f.brass);
  }
  const turning = animate(new THREE.InstancedMesh(lugs.geometry(), moving, 3));
  turning.name = 'containment-rings';
  turning.frustumCulled = false;
  RING_AT.forEach((s, i) => {
    if (i % 2) return;
    on(new THREE.TorusGeometry(RING_R, 0.115, 6, 34), f.steel, s);
    on(drum(RING_R + 0.137, RING_R + 0.137, 0.035, 38, true), f.ledBlue, s);
    on(round(chamferBox(0.16, 0.5, 0.2, 0.03).clone(), 6, RING_R + 0.02, Math.PI / 6), f.greyDark, s);
  });
  await kit.pause();
  // Struts tying the rings to the two flanges either side of the core.
  for (const a of [0.4, 1.17, 1.97, 2.74, 3.7, 5.7]) {
    const at = (r: number, s: number) => new THREE.Vector3(ax + Math.cos(a) * r, D.y + Math.sin(a) * r, b.s(s));
    b.raw(bar(at(2.3, D.core - 0.1), at(2.3, D.nozzle - 0.06), 0.045, 8), f.bright);
    for (const s of [D.core - 0.1, D.nozzle - 0.06]) b.raw(bar(at(1.95, s), at(2.36, s), 0.07, 8), f.steelDark);
  }

  // ------------------------------------------------------------------ the nozzle
  on(drum(1.62, 1.42, 0.34), f.heat[0], D.nozzle + 0.2);
  // The fire inside, seen between the petals.
  const inner = on(drum(1.3, 2.0, D.end - D.nozzle - 0.5, 24, true), glow, (D.nozzle + D.end) / 2 + 0.2);
  kit.noMerge.add(inner);
  const PETALS = 15;
  for (let i = 0; i < PETALS; i++) {
    const a = (i / PETALS) * Math.PI * 2;
    const reach = D.end - D.nozzle - 0.42;
    const lean = Math.atan2(0.68, reach);
    const row = (wide: number, thick: number, len: number, s: number, r: number, mat: THREE.Material) => {
      const plate = chamferBox(thick, wide, len, 0.012).clone().rotateY(lean).translate(r, 0, 0).rotateZ(a);
      b.raw(plate.translate(ax, D.y, b.s(s)), mat);
    };
    row(0.6, 0.06, reach * 0.5, D.nozzle + 0.36 + reach * 0.22, 1.52, f.heat[(i * 2) % 3]);
    row(0.76, 0.07, reach * 0.56, D.nozzle + 0.36 + reach * 0.72, 1.89, f.heat[2 + (i % 2)]);
  }
  for (const [s, r] of [[D.nozzle + 0.5, 1.6], [D.nozzle + 1.08, 1.86], [D.nozzle + 1.56, 2.13]]) on(new THREE.TorusGeometry(r, 0.06, 5, 28), f.heat[4], s);
  await kit.pause();
  // Hydraulic rams that trim it, four round.
  for (const a of [0.8, 2.34, 3.94, 5.48]) {
    const p = (r: number, s: number) => new THREE.Vector3(ax + Math.cos(a) * r, D.y + Math.sin(a) * r, b.s(s));
    b.raw(bar(p(2.0, D.nozzle + 0.06), p(2.22, D.nozzle + 0.95), 0.09, 10), f.steelDark);
    b.raw(bar(p(2.22, D.nozzle + 0.95), p(2.36, D.nozzle + 1.6), 0.045, 8), f.bright);
  }
  // The collar in the outer wall it goes through.
  on(drum(2.62, 2.62, 0.2, 40), m.recess, D.end - 0.08);
  on(drum(2.42, 2.42, 0.34, 40), f.heat[4], D.end - 0.12);
  on(new THREE.TorusGeometry(2.62, 0.09, 6, 36), m.rail, D.end - 0.16);
  on(round(boltHead(-1, 0.065, 0.09), 18, 2.52), m.bolt, D.end - 0.2);

  await kit.pause();
  // ------------------------------------------------------------------ cradles
  for (const s of [D.stage + 0.62, D.core - 0.3, D.nozzle + 0.12]) {
    b.add(metricBox(4.9, 0.12, 0.86, [2, 2]), m.rail, D.u, 0.06, s);
    const saddle = new THREE.Shape();
    saddle.moveTo(-1.95, 0);
    saddle.lineTo(1.95, 0);
    saddle.lineTo(1.72, 1.28);
    saddle.lineTo(1.5, 1.28);
    saddle.absarc(0, D.y - 0.12, 1.78, -0.74, -Math.PI + 0.74, true);
    saddle.lineTo(-1.5, 1.28);
    saddle.lineTo(-1.72, 1.28);
    saddle.closePath();
    const cut = new THREE.ExtrudeGeometry(saddle, { depth: 0.44, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 14 });
    b.add(metricUv(cut.translate(0, 0, -0.22), 2, 2), m.recess, D.u, 0.12, s);
    for (const du of [-1, 1]) {
      for (const ds of [-0.3, 0.3]) {
        b.add(new THREE.CylinderGeometry(0.09, 0.09, 0.1, 6), m.bolt, D.u + du * 2.24, 0.17, s + ds);
        b.add(new THREE.CylinderGeometry(0.14, 0.14, 0.025, 12), f.steelDark, D.u + du * 2.24, 0.13, s + ds);
      }
      // A shock absorber out from the foot of the cradle to a lug on the casing, its spring round it.
      const foot = b.at(D.u + du * 2.12, 0.26, s);
      const lug = b.at(D.u + du * 1.56, 1.66, s);
      const mid = foot.clone().lerp(lug, 0.52);
      b.raw(bar(foot, mid, 0.085, 10), f.steelDark);
      b.raw(bar(mid, lug, 0.045, 8), f.bright);
      const coil = b.raw(spring(0.125, 0.74, 6, 0.02), f.amber);
      coil.position.copy(foot.clone().lerp(lug, 0.36));
      coil.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lug.clone().sub(foot).normalize());
      b.raw(new THREE.SphereGeometry(0.13, 9, 6).translate(lug.x, lug.y, lug.z), f.steel);
    }
  }

  await kit.pause();
  // ------------------------------------------------------------------ valves, the stack, and what moves with them
  const valves: Drive['valves'] = [];
  const valve = (out: -1 | 1, s: number, a: number) => {
    // `a` is how far up the flank it sits: 0 at the drive's waist, a quarter turn at its top.
    const dir = new THREE.Vector3(side * out * Math.cos(a), Math.sin(a), 0);
    const base = b.at(D.u, D.y, s).addScaledVector(dir, D.r + 0.02);
    const end = base.clone().addScaledVector(dir, 0.3);
    b.raw(bar(base, end, 0.075, 10), f.copper);
    b.raw(bar(base, base.clone().addScaledVector(dir, 0.07), 0.13, 10), f.brass);
    const way = dir.clone().add(new THREE.Vector3(0, 0.75, 0)).normalize();
    const lip = end.clone().addScaledVector(way, 0.2);
    b.raw(new THREE.SphereGeometry(0.1, 8, 6).translate(end.x, end.y, end.z), f.brass);
    b.raw(bar(end, lip, 0.05, 10), f.brass);
    b.raw(bar(lip.clone().addScaledVector(way, -0.05), lip.clone().addScaledVector(way, 0.03), 0.075, 10), f.red);
    // Its hand wheel, on the side toward the bow.
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.016, 4, 12), f.red);
    wheel.position.copy(end).add(new THREE.Vector3(0, 0, -0.17));
    z.group.add(wheel);
    b.raw(bar(end, end.clone().add(new THREE.Vector3(0, 0, -0.17)), 0.018, 6), f.steelDark);
    valves.push({ at: lip.addScaledVector(way, 0.06), way });
  };
  valve(-1, PISTON_AT[0] + 0.38, 0.72);
  valve(1, PISTON_AT[1] + 0.38, 0.72);
  valve(-1, PISTON_AT[2] + 0.38, 0.72);
  valve(1, PISTON_AT[3] + 0.3, 0.72);
  valve(-1, PISTON_AT[3] + 0.3, 0.36);
  valve(1, PISTON_AT[0] + 0.38, 0.36);

  await kit.pause();
  // The pressure stack, up from the flange between the pistons and the core to just under the ceiling.
  const stackU = D.u + 0.55;
  const stackS = D.core + 0.02;
  const cap = z.zone.height - 1.25;
  b.raw(piping([b.at(D.u, D.y + 1.9, stackS), b.at(D.u, 4.75, stackS), b.at(stackU, 5.1, stackS), b.at(stackU, cap, stackS)], 0.17, 0.3, 12), f.steel);
  b.raw(piping([b.at(D.u - 0.42, D.y + 1.85, stackS), b.at(D.u - 0.42, 5.4, stackS), b.at(stackU - 0.3, 5.75, stackS), b.at(stackU - 0.3, cap - 0.2, stackS)], 0.07, 0.2, 8), f.copper);
  for (const y of [5.5, 6.1, cap - 0.1]) b.add(chamferBox(0.62, 0.08, 0.42, 0.02), f.steelDark, stackU - 0.12, y, stackS);
  b.add(new THREE.CylinderGeometry(0.3, 0.2, 0.26, 14, 1, true), f.red, stackU, cap + 0.12, stackS);
  b.add(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 14), f.black, stackU, cap + 0.04, stackS);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    b.raw(bar(b.at(stackU, cap + 0.2, stackS).add(new THREE.Vector3(Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26)), b.at(stackU, cap + 0.42, stackS).add(new THREE.Vector3(Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26)), 0.014, 5), f.steelDark);
  }
  b.add(new THREE.ConeGeometry(0.36, 0.14, 14), f.steelDark, stackU, cap + 0.48, stackS);

  await kit.pause();
  // Needles on every dial: one shape, turned.
  const needle = new Fused();
  needle.add(new THREE.BoxGeometry(0.055, 0.8, 0.02).translate(0, 0.27, 0), f.red);
  needle.add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10).rotateX(Math.PI / 2), f.black);
  const needles = animate(new THREE.InstancedMesh(needle.geometry(), moving, dials.length));
  needles.name = 'needles';
  needles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  needles.frustumCulled = false;

  // Warning lamps along the yokes and at the mouth: one glow, blinking with the wave.
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x1c1206, emissive: 0xffa21f, emissiveIntensity: 1, roughness: 0.45, metalness: 0 });
  kit.animated.add(lampMat);
  kit.ownLight.add(lampMat);
  const lamps: THREE.BufferGeometry[] = [];
  const beacon = (u: number, y: number, s: number) => {
    b.add(new THREE.CylinderGeometry(0.085, 0.1, 0.06, 10), f.black, u, y, s);
    const p = b.at(u, y + 0.1, s);
    lamps.push(new THREE.CylinderGeometry(0.055, 0.07, 0.14, 10).translate(p.x, p.y, p.z));
  };
  for (const s of [PISTON_AT[0], PISTON_AT[3]]) for (const du of [-0.66, 0.66]) beacon(D.u + du, HEAD.yoke + 0.13, s);
  for (const du of [-1, 1]) beacon(D.u + du * 1.72, D.y + 1.2, D.core - 0.12);
  const lampMesh = animate(new THREE.Mesh(mergeGeometries(lamps, false)!, lampMat));
  lampMesh.name = 'warning-lamps';

  await kit.pause();
  // ------------------------------------------------------------------ posing it all
  const matrix = new THREE.Matrix4();
  const turnZ = new THREE.Quaternion();
  const axisZ = new THREE.Vector3(0, 0, 1);
  const scale = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const place = new THREE.Vector3();
  const heights = [0, 0, 0, 0];
  const pointed = dials.map(() => 0.2);
  let fanTurn = 0;
  const hot = new THREE.Color(0xfff0d8);
  const warm = new THREE.Color(0xff8f38);

  return {
    valves,
    stack: b.at(stackU, cap + 0.3, stackS),
    leaks: [b.at(D.u - 1.6, 3.6, D.stage + 0.1), b.at(D.u + 1.35, 4.0, D.core - 0.05), b.at(D.u - 0.42, 5.42, stackS)],
    moving,
    pose(clock, dt) {
      const flare = clock.flare();
      for (let k = 0; k < PISTONS; k++) {
        heights[k] = clock.height(k);
        hammers.setMatrixAt(k, matrix.makeTranslation(ax, HEAD.block + heights[k], b.s(PISTON_AT[k])));
      }
      hammers.instanceMatrix.needsUpdate = true;
      bendHoses(heights);
      fanTurn += dt * (0.7 + 5.2 * clock.power);
      fanMesh.rotation.z = fanTurn;
      for (let i = 0; i < 3; i++) {
        turnZ.setFromAxisAngle(axisZ, (i % 2 ? -1 : 1) * (clock.time * (0.34 + i * 0.09)) + i);
        turning.setMatrixAt(i, matrix.compose(place.set(ax, D.y, b.s(RING_AT[i * 2 + 1])), turnZ, one));
      }
      turning.instanceMatrix.needsUpdate = true;
      dials.forEach((d, i) => {
        // Up with its piston, and a shiver as any of them lands. A dial with no piston reads the whole wave.
        const want = d.piston < 0 ? 0.25 + 0.6 * clock.pressure * (0.3 + 0.7 * clock.power) : 0.14 + 0.72 * (heights[d.piston] / ENGINE.STROKE);
        pointed[i] += (want + Math.sin(clock.seconds * 61 + i * 2.1) * 0.03 * clock.knock() - pointed[i]) * Math.min(1, dt * 16);
        turnZ.setFromAxisAngle(axisZ, Math.PI * (0.75 - 1.5 * pointed[i])).premultiply(d.turn);
        needles.setMatrixAt(i, matrix.compose(d.at, turnZ, scale.setScalar(d.r * 1.08)));
      });
      needles.instanceMatrix.needsUpdate = true;
      const level = 0.34 + 0.66 * clock.power;
      glow.emissive.copy(warm).lerp(hot, Math.min(0.75, flare * 0.55));
      glow.emissiveIntensity = level * (1.05 + 1.5 * flare);
      ember.emissiveIntensity = level * (0.55 + 0.65 * flare);
      leakMat.color.setScalar(level * (0.42 + 1.0 * flare));
      // Lit for the first half of each cycle, eased at both ends: under one blink a second.
      const blink = Math.max(0, Math.min(1, 0.5 + 3 * Math.sin(clock.time * Math.PI * 2 - 1.2)));
      lampMat.emissiveIntensity = 0.12 + (0.5 + 2.1 * clock.power) * blink;
    },
  };
}
