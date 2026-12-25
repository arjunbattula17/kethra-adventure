import * as THREE from 'three';
import { t } from '../../../content/strings';
import { aimTarget, box3, deckStripe, extinguisher, metricBox, pipe, place } from '../../interior/zoneKit';
import type { AftCheck } from '../../interior/zoneKit';
import { SKIN, lampLightY, wallLines, wallPoint } from '../../interior/zoneShell';
import { Fused, Loose, bar, cable, chamferBox, contactShadow, hanging, lettering, paintedLight, print } from '../../interior/fittings';
import { barrel, bench, bottleRack, bundle, cabinet, cart, clipboard, crate, deckLight, drumOf, junctionBox, monitor, mount, mug, onDeck, onWall, rod, screenGround, slab, stand, stool, stripLamp, wallLight } from '../../interior/furniture';
import { cableTray } from '../halls';
import { DRIVE } from './drive';
import type { Bay, Drive } from './drive';
import type { DriveClock } from './clock';

/**
 * The room round the drive (DECISIONS D-58): a railed walkway fore, inboard and outboard of it, a
 * catwalk along the pistons' outboard side and over the nozzle with a ladder at each end, the breaker
 * banks that feed it, the power runs between them, and what the crew left lying about, which rattles.
 *
 * Cables follow the ARK wiring standard Relink's plate gives: red 48 V, blue 24 V, yellow 12 V, green
 * 5 V, violet comms. They are fixed curves, merged with everything else that stands still.
 */

/** The railing round the drive, and the catwalk: how far out its two edges run, where it crosses over, and its deck's height. */
export const RAIL = { in: 5.6, out: 11.2, fore: 2.25 } as const;
export const CATWALK = { in: 10.4, out: 11.8, fore: 2.75, cross: 10.4, aft: 11.75, end: 5.0, y: 4.72 } as const;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface Plant {
  check: AftCheck;
  /** Shakes what is loose, as hard as the drive is knocking. */
  rattle(clock: DriveClock): void;
}

export async function buildPlant(b: Bay, drive: Drive): Promise<Plant> {
  const { z, side } = b;
  const { zone: r, kit, group, colliders } = z;
  const { m, f, s: sheets } = kit;
  const H = r.height;
  const L = wallLines(r);
  const inboard = side < 0 ? L.e : L.w;
  const outboard = side < 0 ? L.w : L.e;
  const jobs: Promise<unknown>[] = [];
  const port = side < 0;
  const inYaw = b.facing('in');
  const outYaw = b.facing('out');
  /** Along a side wall, `s` metres aft of the fore wall; along the fore or aft wall, `u` metres out. */
  const S = (s: number) => r.z0 + s;
  const U = (u: number) => b.x(u);
  const solid = (u0: number, u1: number, y0: number, y1: number, s0: number, s1: number) => colliders.push(box3(U(u0), y0, S(s0), U(u1), y1, S(s1)));

  await b.z.kit.pause();
  // ------------------------------------------------------------------ the deck
  const flat = (w: number, d: number, mat: THREE.Material, u: number, s: number, y: number) => {
    b.add(metricBox(w, 0.012, d, [4, 4]), mat, u, y, s).castShadow = false;
  };
  flat(RAIL.out - RAIL.in - 0.1, 12 - RAIL.fore - 0.2, m.recess, (RAIL.in + RAIL.out) / 2, (12 + RAIL.fore) / 2, 0.004);
  flat(1.7, 11.6, kit.tread, RAIL.in - 1.0, 6, 0.006);
  flat(RAIL.out + 2.2 - RAIL.in + 0.1, 1.5, kit.tread, (RAIL.in + RAIL.out + 2.2) / 2, 1.25, 0.007);
  flat(1.9, 9.6, kit.tread, RAIL.out + 1.25, 7, 0.006);
  for (const [u, s0, s1] of [[RAIL.in - 1.9, 0.3, 11.7], [RAIL.out + 2.25, 2.1, 11.7]]) b.add(new THREE.BoxGeometry(0.06, 0.004, s1 - s0), kit.paint, u, 0.012, (s0 + s1) / 2).castShadow = false;
  // Chevrons along the foot of the railing: this far and no further.
  for (const u of [RAIL.in - 0.16, RAIL.out + 0.16]) for (let s = RAIL.fore + 0.6; s < 11.8; s += 1.2) deckStripe(z, U(u), S(s), 1.2, 0.18, Math.PI / 2, 0.016);
  for (let u = RAIL.in + 0.45; u < RAIL.out; u += 1.2) deckStripe(z, U(u), S(RAIL.fore - 0.16), 1.2, 0.18, 0, 0.017);

  await b.z.kit.pause();
  // Cable ducts let into the deck under grated covers, along the inboard walk; two covers are off,
  // and what they carried spills out beside the railing.
  const ductU = RAIL.in - 0.62;
  for (let i = 0; i < 9; i++) {
    const s = 0.9 + i * 1.25;
    if (i === 2 || i === 7) continue;
    b.add(chamferBox(0.52, 0.022, 1.18, 0.006), f.steelDark, ductU, 0.018, s).castShadow = false;
    for (let k = 0; k < 7; k++) b.add(new THREE.BoxGeometry(0.4, 0.006, 0.05), f.black, ductU, 0.031, s - 0.45 + k * 0.15).castShadow = false;
  }
  for (const [s, tilt] of [[3.4, 0.35], [9.65, -0.3]]) {
    b.add(new THREE.BoxGeometry(0.5, 0.004, 1.16), f.black, ductU, 0.0125, s).castShadow = false;
    [f.wire.R, f.wire.B, f.wire.Y, f.wire.G].forEach((c, i) => {
      const du = -0.15 + i * 0.1;
      b.raw(cable([b.at(ductU + du, 0.03, s - 0.56), b.at(ductU + du * 1.3, 0.06 + (i % 2) * 0.06, s - 0.2), b.at(ductU + du * 0.6 + 0.06, 0.12 - (i % 2) * 0.05, s + 0.18), b.at(ductU + du, 0.03, s + 0.56)], 0.02, 5, 4), c);
    });
    // Its cover, leant on the railing's foot.
    const lid = b.add(chamferBox(0.03, 0.5, 1.1, 0.006), f.steelDark, RAIL.in - 0.2, 0.27, s + tilt);
    lid.rotation.z = side * 0.3;
  }

  await b.z.kit.pause();
  // ------------------------------------------------------------------ the railings
  /** A run of safety railing at height `y`: posts, a mid bar, a kick plate, and an amber top rail. */
  const fence = (into: Fused, u0: number, s0: number, u1: number, s1: number, y: number) => {
    const p0 = b.at(u0, y, s0);
    const p1 = b.at(u1, y, s1);
    const len = p0.distanceTo(p1);
    const n = Math.max(1, Math.round(len / 1.3));
    for (let i = 0; i <= n; i++) {
      const p = p0.clone().lerp(p1, i / n);
      into.add(new THREE.BoxGeometry(0.045, 0.98, 0.045), f.steelDark, p.x, p.y + 0.49, p.z);
      into.add(new THREE.BoxGeometry(0.11, 0.025, 0.11), f.steelDark, p.x, p.y + 0.013, p.z);
    }
    const lift = (h: number) => [p0.clone().add(V(0, h, 0)), p1.clone().add(V(0, h, 0))] as const;
    into.add(bar(...lift(0.98), 0.028, 7), f.amber);
    into.add(bar(...lift(0.7), 0.016, 5), f.steel);
    into.add(bar(...lift(0.42), 0.016, 5), f.steel);
    const mid = p0.clone().lerp(p1, 0.5);
    const across = Math.abs(p1.x - p0.x) > Math.abs(p1.z - p0.z);
    into.add(new THREE.BoxGeometry(across ? len : 0.012, 0.12, across ? 0.012 : len), f.steelDark, mid.x, mid.y + 0.08, mid.z);
  };
  await b.z.kit.pause();
  // Every railing in the room is one piece, because it shivers with the drive.
  const handrail = new Fused();
  fence(handrail, RAIL.in, RAIL.fore, RAIL.in, 11.86, 0);
  fence(handrail, RAIL.out, RAIL.fore, RAIL.out, 11.86, 0);
  fence(handrail, RAIL.in, RAIL.fore, RAIL.out, RAIL.fore, 0);
  // The drive and all inside the railing, up to just under the catwalk.
  solid(RAIL.in - 0.12, RAIL.out + 0.12, 0, 4.4, RAIL.fore - 0.12, 12);
  const notice = new THREE.Group();
  slab(notice, 1.5, 0.3, 0.03, f.black, 0, 0, 0, 0.008);
  slab(notice, 1.42, 0.02, 0.034, f.amber, 0, -0.12, 0, 0.004);
  const words = lettering(sheets, t('sign.engine.walkway'), 0.1, { opacity: 0.95 });
  words.position.set(0, 0.02, 0.018);
  notice.add(words);
  notice.position.copy(b.at(RAIL.in - 0.06, 0.56, 6.35));
  notice.rotation.y = inYaw;
  group.add(notice);

  await b.z.kit.pause();
  // ------------------------------------------------------------------ the catwalk
  const C = CATWALK;
  const deckOf = (u0: number, u1: number, s0: number, s1: number) => {
    const w = u1 - u0;
    const d = s1 - s0;
    b.add(metricBox(w, 0.05, d, [4, 4]), kit.tread, (u0 + u1) / 2, C.y - 0.025, (s0 + s1) / 2);
    for (const u of [u0, u1]) b.add(chamferBox(0.07, 0.2, d, 0.012), f.steelDark, u, C.y - 0.09, (s0 + s1) / 2);
    for (const s of [s0, s1]) b.add(chamferBox(w, 0.2, 0.07, 0.012), f.steelDark, (u0 + u1) / 2, C.y - 0.09, s);
    // What the player's feet find: a plain box, never drawn.
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), new THREE.MeshBasicMaterial({ visible: false }));
    floor.name = `catwalk-${r.id}`;
    floor.position.copy(b.at((u0 + u1) / 2, C.y - 0.025, (s0 + s1) / 2));
    group.add(floor);
    kit.noMerge.add(floor);
    z.floors.push(floor);
  };
  deckOf(C.in, C.out, C.fore, C.aft);
  deckOf(C.end, C.in, C.cross, C.aft);
  await b.z.kit.pause();
  // Cross members, and the brackets and hangers that hold it off the outboard wall and the ceiling.
  for (let s = C.fore + 1.2; s < C.aft; s += 1.5) {
    b.add(chamferBox(C.out - C.in, 0.09, 0.06, 0.01), f.steel, (C.in + C.out) / 2, C.y - 0.13, s);
    b.raw(bar(b.at(C.out, C.y - 0.1, s), b.at(16 - SKIN, C.y - 0.1, s), 0.05), f.steelDark);
    b.raw(bar(b.at(C.out + 0.3, C.y - 0.12, s), b.at(16 - SKIN, C.y - 1.3, s), 0.035), f.steelDark);
  }
  for (const u of [C.end + 0.3, 7.2, 9.6]) for (const s of [C.cross + 0.02, C.aft - 0.02]) b.raw(bar(b.at(u, C.y - 0.1, s), b.at(u, H - 0.1, s), 0.028), f.steelDark);
  // Its railings: both sides, open where the ladders come up.
  const LADDER_A = { s0: 3.1, s1: 3.9 } as const;
  const LADDER_B = { s0: 10.68, s1: 11.48 } as const;
  fence(handrail, C.in + 0.04, C.fore + 0.03, C.in + 0.04, C.cross + 0.03, C.y);
  fence(handrail, C.out - 0.04, LADDER_A.s1 + 0.05, C.out - 0.04, C.aft - 0.03, C.y);
  fence(handrail, C.out - 0.04, C.fore + 0.03, C.out - 0.04, LADDER_A.s0 - 0.05, C.y);
  fence(handrail, C.in + 0.04, C.fore + 0.03, C.out - 0.04, C.fore + 0.03, C.y);
  fence(handrail, C.end + 0.04, C.cross + 0.03, C.in + 0.04, C.cross + 0.03, C.y);
  fence(handrail, C.end + 0.04, C.aft - 0.03, C.out - 0.04, C.aft - 0.03, C.y);
  const handrails = new THREE.Mesh(handrail.geometry(), drive.moving);
  handrails.name = 'railings';
  group.add(handrails);
  kit.noMerge.add(handrails);
  const guard = (u0: number, u1: number, s0: number, s1: number) => solid(u0, u1, C.y, C.y + 1, s0, s1);
  guard(C.in - 0.06, C.in + 0.08, C.fore, C.cross + 0.05);
  guard(C.out - 0.08, C.out + 0.06, C.fore - 0.1, LADDER_A.s0);
  guard(C.out - 0.08, C.out + 0.06, LADDER_A.s1, C.aft);
  guard(C.in, C.out, C.fore - 0.06, C.fore + 0.08);
  guard(C.end, C.in, C.cross - 0.06, C.cross + 0.08);
  guard(C.end, C.out, C.aft - 0.08, C.aft + 0.06);
  guard(C.end - 0.06, C.end + 0.08, C.cross - 0.1, LADDER_B.s0);
  guard(C.end - 0.06, C.end + 0.08, LADDER_B.s1, C.aft + 0.1);

  /** A ladder hung on the catwalk's edge at `u`, climbed from the `out` side of it, with hoops over its top half. */
  const ladder = (u: number, s0: number, s1: number, out: -1 | 1) => {
    const mid = (s0 + s1) / 2;
    const at = u + out * 0.1;
    for (const s of [s0 + 0.12, s1 - 0.12]) {
      b.raw(bar(b.at(at, 0, s), b.at(at, C.y + 1.0, s), 0.026), f.bright);
      b.raw(cable([b.at(at, C.y + 0.98, s), b.at(at - out * 0.12, C.y + 1.1, s), b.at(at - out * 0.3, C.y + 1.0, s), b.at(at - out * 0.32, C.y, s)], 0.026, 6, 4), f.bright);
      b.add(chamferBox(0.12, 0.03, 0.12, 0.006), f.steelDark, at, 0.02, s);
    }
    for (let y = 0.3; y < C.y; y += 0.3) b.raw(bar(b.at(at, y, s0 + 0.12), b.at(at, y, s1 - 0.12), 0.018, 6), f.amber);
    for (let y = 2.5; y < C.y + 0.9; y += 0.72) {
      const hoop = Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * Math.PI;
        return b.at(at + out * Math.sin(a) * 0.72, y, mid + Math.cos(a) * 0.38);
      });
      b.raw(cable(hoop, 0.015, 4, 1), f.amber);
    }
    for (const a of [0.8, Math.PI / 2, 2.34]) b.raw(bar(b.at(at + out * Math.sin(a) * 0.72, 2.5, mid + Math.cos(a) * 0.38), b.at(at + out * Math.sin(a) * 0.72, C.y + 0.8, mid + Math.cos(a) * 0.38), 0.012, 5), f.amber);
    // The shaft climbed in, and solid either side: the ladder itself, and the hoops above head height.
    z.ladders.push({ shaft: box3(U(at + out * 0.02), 0, S(s0), U(at + out * 0.84), C.y, S(s1)), yaw: Math.atan2(side * out, 0) });
    solid(at - 0.06, at + 0.02, 0, C.y - 0.3, s0 + 0.08, s1 - 0.08);
    solid(at + out * 0.8, at + out * 0.9, 2.45, C.y + 1, s0 - 0.05, s1 + 0.05);
    for (const s of [s0 - 0.08, s1 + 0.02]) solid(at + out * 0.1, at + out * 0.85, 2.45, C.y + 1, s, s + 0.06);
    const label = lettering(sheets, t('sign.drive.catwalk'), 0.055, { color: 0xf2b63d, opacity: 0.95 });
    const plate = new THREE.Group();
    slab(plate, 0.56, 0.12, 0.02, f.black, 0, 0, 0, 0.005);
    label.position.z = 0.012;
    plate.add(label);
    plate.position.copy(b.at(at + out * 0.04, 2.3, mid));
    plate.rotation.y = out < 0 ? inYaw : outYaw;
    group.add(plate);
  };
  ladder(C.out, LADDER_A.s0, LADDER_A.s1, 1);
  ladder(C.end, LADDER_B.s0, LADDER_B.s1, -1);

  await b.z.kit.pause();
  // ------------------------------------------------------------------ breaker banks, and the power they send
  // A bank of six against the outboard wall, and two more on the fore wall by the intake.
  const bankAt: THREE.Vector3[] = [];
  const bank = (n: number): THREE.Group => {
    const g = new THREE.Group();
    const pitch = 0.74;
    const w = n * pitch;
    slab(g, w, 2.16, 0.4, f.greyDark, 0, 1.14, 0.2, 0.02);
    slab(g, w + 0.05, 0.07, 0.46, f.steelDark, 0, 2.24, 0.21, 0.014);
    slab(g, w, 0.1, 0.36, f.black, 0, 0.05, 0.18, 0.008);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + pitch * (i + 0.5);
      slab(g, pitch - 0.06, 1.98, 0.03, f.grey, x, 1.16, 0.41, 0.012);
      const panel = print(sheets, `breaker:${i % 3}`, 0.5, 0.78, 128, (c, pw, ph) => breakerPanel(c, pw, ph, i % 3));
      panel.position.set(x, 1.5, 0.4265);
      g.add(panel);
      slab(g, 0.03, 0.2, 0.05, f.red, x + 0.24, 0.9, 0.44, 0.008);
      for (let k = 0; k < 4; k++) slab(g, 0.44, 0.014, 0.01, f.black, x, 0.36 + k * 0.05, 0.427, 0.003);
      slab(g, 0.12, 0.022, 0.008, i % 4 === 2 ? f.ledAmber : f.ledGreen, x, 2.02, 0.428, 0.003);
    }
    return g;
  };
  const outerBank = mount(z, outboard, bank(6), S(7.0), 0);
  for (let i = 0; i < 5; i++) bankAt.push(b.at(16 - SKIN - 0.2, 2.28, 5.2 + i * 0.9));
  void outerBank;
  mount(z, L.n, bank(2), U(4.3), 0);
  const bankSign = lettering(sheets, t('sign.drive.breakers'), 0.13);
  onWall(z, outboard, bankSign, S(7.0), 2.62);
  onWall(z, L.n, lettering(sheets, t('sign.drive.breakers'), 0.1), U(4.3), 2.56);

  /** A power cable as thick as an arm, clamped every metre or so, banded at both ends in its colour. */
  const heavy = (points: THREE.Vector3[], colour: THREE.Material, radius = 0.062) => {
    b.raw(cable(points, radius, 6, 4), f.rubber);
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    const len = curve.getLength();
    const band = (k: number, wide: number, mat: THREE.Material, grow: number) => {
      const p = curve.getPointAt(k);
      const d = curve.getTangentAt(k).multiplyScalar(wide / 2);
      const collar = new THREE.CylinderGeometry(radius * grow, radius * grow, wide, 8, 1, true);
      collar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())).translate(p.x, p.y, p.z);
      b.raw(collar, mat);
    };
    for (const k of [0.05, 0.09, 0.5, 0.91, 0.95]) band(k, 0.09, colour, 1.14);
    for (let at = 0.9; at < len - 0.5; at += 1.05) band(at / len, 0.05, f.steelDark, 1.35);
  };
  const standard = [f.wire.R, f.wire.B, f.wire.Y, f.wire.G, f.wire.V];
  await b.z.kit.pause();
  // From the outboard bank up the wall, out under the catwalk and into the drive's shoulder.
  standard.forEach((c, i) => {
    const from = bankAt[i];
    const s = 5.2 + i * 0.9;
    const to = DRIVE.stage + 0.5 + i * 0.68;
    heavy([from, b.at(15.62, 3.4, s), b.at(15.4, 4.0, s), b.at(14.1, 3.86, s - 0.05), b.at(12.8, 3.98, (s + to) / 2), b.at(11.4, 3.86, to), b.at(10.4, 3.74, to), b.at(9.86, 3.34, to)], c);
    b.add(chamferBox(0.22, 0.26, 0.3, 0.03), f.steelDark, 9.86, 3.3, to);
    for (const u of [14.1, 12.6]) b.raw(bar(b.at(u, 3.9, s), b.at(u, 4.62, s), 0.016, 6), f.steelDark);
  });
  // And from the fore wall's bank up, across over the walkway and down into the inboard shoulder: the
  // run a visitor at the door sees first.
  standard.slice(0, 4).forEach((c, i) => {
    const u = 3.72 + i * 0.36;
    const to = DRIVE.stage + 0.6 + i * 0.78;
    heavy([b.at(u, 2.28, 0.32), b.at(u, 3.1, 0.3), b.at(u + 0.12, 3.62 + i * 0.05, 0.75), b.at(u + 0.5, 3.66 + i * 0.05, 1.9), b.at(5.5 + i * 0.05, 3.62 + i * 0.04, 3.1 + i * 0.4), b.at(6.3, 3.6, to - 0.3), b.at(6.8, 3.44, to), b.at(7.02, 3.2, to)], c, 0.058);
    b.add(chamferBox(0.22, 0.26, 0.3, 0.03), f.steelDark, 6.98, 3.2, to);
  });
  for (const [u, s, y] of [[4.95, 1.75, 3.7], [5.62, 3.5, 3.66]]) {
    b.raw(bar(b.at(u - 0.55, y + 0.12, s), b.at(u + 0.55, y + 0.12, s), 0.025), f.steelDark);
    for (const du of [-0.5, 0.5]) b.raw(bar(b.at(u + du, y + 0.12, s), b.at(u + du, H - 0.1, s), 0.014, 6), f.steelDark);
  }

  await b.z.kit.pause();
  // Trays under the ceiling, fore and aft either side of the drive and across at both ends, with
  // bundles slung between hangers beneath them and drops into the top of the drive.
  const TRAY = 6.9;
  for (const u of [4.5, 12.9]) cableTray(z, U(u), S(0.2), U(u), S(11.8), TRAY, H);
  for (const s of [0.75, 9.55]) cableTray(z, U(4.5), S(s), U(12.9), S(s), TRAY + 0.16, H);
  const hangers = (u: number, y: number) => [0.4, 2.7, 5.0, 7.3, 9.6, 11.7].map((s) => b.at(u, y, s));
  const loom = [f.rubber, f.wire.R, f.greyDark, f.wire.B, f.black, f.wire.Y, f.greyDark, f.wire.G, f.wire.V];
  bundle(group, kit, hangers(4.5, TRAY - 0.24), loom, 0.027, 0.2);
  bundle(group, kit, hangers(12.9, TRAY - 0.24), loom, 0.027, 0.24);
  for (const [du, ds, c1, c2] of [[-0.5, 0, f.wire.R, f.wire.B], [0.35, 0.2, f.wire.Y, f.wire.V]] as const) {
    [f.rubber, c1, f.black, c2, f.greyDark].forEach((c, i) => {
      const off = (i - 2) * 0.062;
      b.raw(cable([b.at(DRIVE.u + du + off, TRAY - 0.05, 9.5 + ds), b.at(DRIVE.u + du + off, 6.2, 9.35 + ds), b.at(DRIVE.u + du * 1.2 + off, 5.3, 9.1 + ds), b.at(DRIVE.u + du * 0.9 + off, 4.7, 9.5 + ds), b.at(DRIVE.u + du * 0.7 + off, 4.42, 9.86)], 0.027, 5, 4), c);
    });
  }

  await b.z.kit.pause();
  // Conduits along the inboard wall either side of the door, dropping to junction boxes; two boxes
  // are open on their wiring.
  const wallRun = (s0: number, s1: number, y: number, rad: number, mat: THREE.Material) => {
    const a = wallPoint(inboard, S(s0), y, 0.08);
    const c = wallPoint(inboard, S(s1), y, 0.08);
    pipe(group, mat, a, c, rad);
  };
  for (const [s0, s1] of [[0.3, 4.1], [7.9, 11.7]]) {
    for (const [y, rad, mat] of [[2.9, 0.045, f.copper], [3.02, 0.03, f.steel], [3.13, 0.045, f.steelDark]] as const) wallRun(s0, s1, y, rad, mat);
    for (let s = s0 + 0.3; s < s1; s += 1.2) {
      const p = wallPoint(inboard, S(s), 3.02, 0.05);
      group.add(new THREE.Mesh(chamferBox(0.1, 0.36, 0.06, 0.008), f.steelDark)).children.at(-1)!.position.copy(p);
    }
  }
  const drops: [number, number, number, number, string, boolean][] = [
    [0.8, 1.6, 0.4, 0.5, 'JB-1 48V', false],
    [1.55, 1.62, 0.34, 0.42, 'JB-2 24V', true],
    [3.5, 1.7, 0.46, 0.56, 'JB-3 12V', false],
    [8.5, 1.7, 0.4, 0.5, 'JB-4 5V', false],
    [11.2, 1.66, 0.38, 0.5, 'JB-5 COMMS', true],
  ];
  for (const [s, y, w, h, label, open] of drops) {
    mount(z, inboard, junctionBox(kit, w, h, label, open), S(s), y, { ghost: true, bare: true });
    for (const ds of [-1, 1]) {
      const top = wallPoint(inboard, S(s) + ds * w * 0.24, 2.9, 0.07);
      const end = wallPoint(inboard, S(s) + ds * w * 0.24, y + h / 2, 0.07);
      group.add(new THREE.Mesh(bar(top, end, 0.018, 7), f.copper));
    }
  }
  for (const [u, y, label, open] of [[7.6, 1.75, 'JB-6 FEED', true], [8.5, 1.75, 'JB-7 24V', false], [9.4, 1.75, 'JB-8 5V', false]] as const) {
    mount(z, L.n, junctionBox(kit, 0.44, 0.54, label, open), U(u), y, { ghost: true, bare: true });
    for (const ds of [-0.1, 0.1]) group.add(new THREE.Mesh(bar(wallPoint(L.n, U(u) + ds, 4.3, 0.07), wallPoint(L.n, U(u) + ds, y + 0.27, 0.07), 0.018, 7), ds < 0 ? f.copper : f.steel));
  }
  for (const [y, rad, mat] of [[4.2, 0.05, f.steelDark], [4.34, 0.05, f.copper], [4.48, 0.035, f.steel]] as const) pipe(group, mat, wallPoint(L.n, U(6.4), y, 0.1), wallPoint(L.n, U(15.6), y, 0.1), rad);

  await b.z.kit.pause();
  // ------------------------------------------------------------------ signs, heat and soot
  const big = lettering(sheets, t(port ? 'sign.engine.port' : 'sign.engine.stbd'), 0.34, { px: 56, opacity: 0.72 });
  onWall(z, outboard, big, S(6.4), 6.35);
  onWall(z, L.n, lettering(sheets, t('sign.drive.intake'), 0.2, { opacity: 0.7 }), U(DRIVE.u), 5.4);
  for (const du of [-3.3, 3.3]) onWall(z, L.s, lettering(sheets, t('sign.drive.hot'), 0.12, { color: 0xf2b63d, opacity: 0.9 }), U(DRIVE.u + du), 3.3);
  // Shield plates on the outer wall round the collar, straw to blue with their distance from it.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13;
    const y = DRIVE.y + Math.sin(a) * 3.12;
    if (y < 0.4) continue;
    const plate = b.add(chamferBox(0.92, 0.62, 0.05, 0.014), f.heat[i % 4], DRIVE.u, y, 11.86);
    plate.position.x += Math.cos(a) * 3.12;
    plate.rotation.z = a + Math.PI / 2;
  }

  await b.z.kit.pause();
  // ------------------------------------------------------------------ what stands about
  // The drive's control desk, at the railing a few steps from the door.
  const desk = new THREE.Group();
  slab(desk, 1.5, 0.86, 0.5, f.greyDark, 0, 0.43, 0, 0.03);
  slab(desk, 1.56, 0.06, 0.6, f.steelDark, 0, 0.88, 0.02, 0.014);
  const slope = new THREE.Group();
  slope.position.set(0, 1.05, 0);
  slope.rotation.x = -0.62;
  desk.add(slope);
  slab(slope, 1.5, 0.52, 0.12, f.greyDark, 0, 0, 0, 0.02);
  slab(slope, 1.44, 0.46, 0.01, f.black, 0, 0, 0.062, 0.003);
  const readout = monitor(kit, 0.56, 0.32, 0, `drive-control-${port ? 1 : 2}`, (c, w, h) => {
    screenGround(c, w, h, '#f2b63d', `${t(port ? 'sign.drive.1' : 'sign.drive.2')}`);
    c.fillStyle = '#f2b63d';
    for (let i = 0; i < 4; i++) {
      const x = w * (0.1 + i * 0.21);
      c.globalAlpha = 0.28;
      c.fillRect(x, h * 0.3, w * 0.13, h * 0.55);
      c.globalAlpha = 1;
      const k = [0.4, 0.95, 0.72, 0.2][i];
      c.fillRect(x, h * (0.85 - 0.55 * k), w * 0.13, h * 0.55 * k);
    }
    c.strokeStyle = '#5cd1b0';
    c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i <= 40; i++) c.lineTo(w * (0.08 + i * 0.021), h * (0.62 - 0.2 * Math.sin(i * 0.62) * Math.exp(-((i % 10) / 7))));
    c.stroke();
  }, { foot: false, px: 224 });
  readout.position.set(-0.4, 0, 0.07);
  slope.add(readout);
  for (let i = 0; i < 6; i++) slab(slope, 0.045, 0.045, 0.03, [f.ledGreen, f.ledGreen, f.ledAmber, f.bone, f.bone, f.red][i], 0.03 + (i % 3) * 0.08, i < 3 ? 0.12 : 0.02, 0.075, 0.006);
  for (let i = 0; i < 3; i++) {
    rod(slope, V(0.38 + i * 0.13, -0.1, 0.06), V(0.38 + i * 0.13, -0.02 + (i % 2) * 0.06, 0.2), 0.012, f.bright);
    drumOf(slope, 0.024, 0.05, i === 1 ? f.red : f.black, 0.38 + i * 0.13, -0.02 + (i % 2) * 0.06, 0.21, 10);
  }
  const deskName = lettering(sheets, t('sign.drive.control'), 0.055, { opacity: 0.9 });
  deskName.position.set(0, 0.62, 0.254);
  desk.add(deskName);
  stand(z, desk, U(RAIL.in - 0.5), S(3.55), inYaw);

  const tools = stand(z, cart(kit, f.red), U(RAIL.in - 0.55), S(8.95), inYaw + 0.12);
  void tools;
  stand(z, cabinet(kit, 1.0, 1.95, 0.5, f.greyDark, { doors: 2, door: f.grey, label: 'SPARES', vents: true }), U(0.4), S(2.35), outYaw);
  stand(z, bottleRack(kit, 4, 'COOLANT', f.teal), U(0.4), S(3.45), outYaw);
  const worktop = stand(z, bench(kit, 1.8, 0.62, 0.92, f.compositeDark, { drawers: true }), U(0.44), S(9.35), outYaw);
  void worktop;
  await b.z.kit.pause();
  // On the bench: a vise, a part half stripped down, a page of figures.
  const vise = new THREE.Group();
  slab(vise, 0.16, 0.08, 0.2, f.steelDark, 0, 0.04, 0, 0.012);
  slab(vise, 0.2, 0.1, 0.05, f.steel, 0, 0.12, -0.03, 0.01);
  slab(vise, 0.2, 0.1, 0.05, f.steel, 0, 0.12, 0.07, 0.01);
  rod(vise, V(0, 0.1, 0.1), V(0, 0.1, 0.24), 0.014, f.bright);
  rod(vise, V(-0.08, 0.1, 0.24), V(0.08, 0.1, 0.24), 0.009, f.bright);
  stand(z, vise, U(0.5), S(8.75), outYaw, { y: 0.92, ghost: true, bare: true });
  const valveBody = new THREE.Group();
  drumOf(valveBody, 0.07, 0.16, f.brass, 0, 0.08, 0, 12);
  drumOf(valveBody, 0.1, 0.03, f.steel, 0, 0.17, 0, 12);
  drumOf(valveBody, 0.035, 0.1, f.copper, 0.16, 0.035, 0.05, 10);
  drumOf(valveBody, 0.05, 0.02, f.steel, -0.17, 0.01, 0.08, 10);
  stand(z, valveBody, U(0.46), S(9.55), 0, { y: 0.92, ghost: true, bare: true });
  stand(z, clipboard(kit, 1), U(0.5), S(10.0), outYaw + 0.3, { y: 0.92, ghost: true, bare: true });
  stand(z, stool(kit, f.rubber, 0.62), U(1.15), S(9.55), 0.4);
  for (const [u, s, mat, bandMat] of [[0.5, 0.52, f.navy, f.amber], [1.12, 0.46, f.greyDark, f.red], [0.62, 1.12, f.greyDark, f.amber]] as const) stand(z, barrel(kit, mat, bandMat), U(u), S(s), u * 3);
  stand(z, crate(kit, 0.82, 0.62, 0.62, f.olive, 'ARK LTD'), U(13.1), S(0.62), 0);
  stand(z, crate(kit, 0.7, 0.5, 0.56, f.bone, 'GASKETS'), U(13.14), S(0.6), 0.12, { y: 0.62, ghost: true, bare: true });
  stand(z, crate(kit, 0.9, 0.7, 0.7, f.greyDark, 'DRIVE PARTS'), U(14.2), S(0.66), 0.05);
  stand(z, cabinet(kit, 0.9, 1.7, 0.45, f.greyDark, { doors: 1, door: f.olive, label: 'TOOLS', vents: true }), U(15.2), S(0.36), 0);
  stand(z, bottleRack(kit, 3, 'NITROGEN', f.wire.B), U(15.62), S(10.9), inYaw);
  stand(z, barrel(kit, f.greyDark, f.red), U(14.7), S(11.5), 1);
  extinguisher(z, wallPoint(inboard, S(7.9), 0, 0).x, S(7.9), side, 0);
  onWall(z, inboard, lettering(sheets, t('sign.fire'), 0.08, { opacity: 0.9 }), S(7.9), 1.22);
  await b.z.kit.pause();
  // A spare piston rod in its cradle along the outboard walk, and a coil of hose.
  const spare = new THREE.Group();
  slab(spare, 2.0, 0.1, 0.5, f.compositeDark, 0, 0.05, 0, 0.02);
  for (const x of [-0.7, 0.7]) slab(spare, 0.14, 0.24, 0.42, f.steelDark, x, 0.2, 0, 0.02);
  drumOf(spare, 0.12, 1.86, f.bright, 0, 0.38, 0, 14).rotation.z = Math.PI / 2;
  drumOf(spare, 0.18, 0.2, f.brass, -0.8, 0.38, 0, 14).rotation.z = Math.PI / 2;
  stand(z, spare, U(15.5), S(3.4), Math.PI / 2);

  // ------------------------------------------------------------------ light
  // Three lamps over the inboard walk, two outboard, and washers up the outboard wall that the
  // pistons stand dark against from the door.
  const lamps: [number, number][] = [[2.9, 2.4], [2.9, 6.0], [2.9, 9.8], [13.4, 3.4], [13.4, 8.8]];
  for (const [u, s] of lamps) {
    jobs.push(place(group, 'Prop_Light_Wide', U(u) + 0.66, H - 0.03, S(s), 0));
    // Its light stands a little toward the drive and over head height, so that it falls on the casing as well as the deck.
    kit.fixtures.push({ zone: r.id, x: U(u < DRIVE.u ? u + 0.8 : u - 0.6), y: lampLightY(H) + 0.7, z: S(s), color: 0xffe2b8, intensity: 2.1, distance: 11 });
    deckLight(z, U(u), S(s), 4.4, 4.2, 0xffd6a4, 0.13);
  }
  for (const s of [2.2, 4.6, 7.0, 9.4]) {
    mount(z, outboard, stripLamp(kit, 0.9), S(s), 7.0, { ghost: true, bare: true });
    wallLight(z, outboard, S(s), 6.95, 3.2, 3.6, 0xffe2bd, 0.26);
  }
  await b.z.kit.pause();
  // A broad soft wash along the top of that wall, behind the pistons.
  for (const s of [3.4, 7.4]) onWall(z, outboard, paintedLight(sheets, 'pool', 7.5, 4.6, 0xffdfb8, 0.26), S(s), 5.9, 0.024);
  for (const s of [4.2, 6.6, 9.0]) {
    const under = stripLamp(kit, 0.8);
    under.position.copy(b.at((C.in + C.out) / 2 + 0.35, C.y - 0.2, s));
    under.rotation.y = Math.PI / 2;
    group.add(under);
    deckLight(z, U(12.3), S(s), 2.4, 2.6, 0xffd6a4, 0.16);
  }
  for (const s of [2.4, 9.4]) {
    mount(z, inboard, stripLamp(kit, 1.1), S(s), 2.6, { ghost: true, bare: true });
    wallLight(z, inboard, S(s), 2.55, 2.4, 2.4, 0xffe2bd, 0.24);
  }
  await b.z.kit.pause();
  // The core's own light on the deck and the far railing (the light itself is the room's: engines.ts).
  const spill = paintedLight(sheets, 'pool', 6.4, 7.5, 0xff9040, 0.2);
  onDeck(z, spill, U(DRIVE.u), S(8.9), 0, 0.02);
  onDeck(z, contactShadow(sheets, 4.2, 8.6, 0.55), U(DRIVE.u), S(7.2), 0, 0.012);

  // ------------------------------------------------------------------ what rattles
  // Loose things near the drive, moved a little with every knock: the tray of tools and the spanners
  // in it, a mug, tags on wires, a chain and hook from the hoist, a lamp cage on its hook.
  const { moving } = drive;
  const things: { geo: THREE.BufferGeometry; pivot: THREE.Vector3; kind: 'sit' | 'hang' | 'chain'; phase: number }[] = [];
  const loose = (build: (g: Fused) => void, at: THREE.Vector3, turn: number, kind: 'sit' | 'hang' | 'chain') => {
    const g = new Fused();
    build(g);
    const geo = g.geometry();
    geo.rotateY(turn).translate(at.x, at.y, at.z);
    things.push({ geo, pivot: at.clone(), kind, phase: things.length * 1.7 });
  };
  const trayAt = b.at(RAIL.in - 0.55, 0.815, 8.95);
  loose((g) => {
    g.add(chamferBox(0.42, 0.02, 0.26, 0.004), f.steel, 0, 0.012, 0);
    for (const sz of [-1, 1]) g.add(new THREE.BoxGeometry(0.42, 0.045, 0.01), f.steel, 0, 0.03, sz * 0.13);
    for (const sx of [-1, 1]) g.add(new THREE.BoxGeometry(0.01, 0.045, 0.26), f.steel, sx * 0.21, 0.03, 0);
  }, trayAt, inYaw, 'sit');
  [[-0.12, 0.05, 0.3], [0.02, -0.03, 0.12], [0.13, 0.04, -0.2]].forEach(([dx, dz, turn], i) => loose((g) => {
    g.add(new THREE.BoxGeometry(0.022, 0.012, 0.19), i === 1 ? f.brass : f.bright, 0, 0.028, 0);
    g.add(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 8), i === 1 ? f.brass : f.bright, 0, 0.028, 0.1);
    if (i === 2) g.add(chamferBox(0.032, 0.026, 0.1, 0.006), f.red, 0, 0.032, -0.06);
  }, trayAt.clone().add(V(dx, 0.004, dz)), inYaw + turn, 'sit'));
  loose((g) => {
    g.add(new THREE.CylinderGeometry(0.043, 0.038, 0.095, 10), f.bone, 0, 0.048, 0);
    g.add(new THREE.TorusGeometry(0.026, 0.007, 5, 10), f.bone, 0.05, 0.05, 0);
    g.add(new THREE.CylinderGeometry(0.036, 0.036, 0.004, 10), f.soil, 0, 0.092, 0);
  }, b.at(RAIL.in - 0.72, 0.912, 2.96), 0.6, 'sit');
  await b.z.kit.pause();
  // Maintenance tags on loops of wire: on the railing, on the valves, on a breaker.
  const tag = (at: THREE.Vector3, turn: number, mat: THREE.MeshStandardMaterial) => loose((g) => {
    g.add(new THREE.TorusGeometry(0.028, 0.0035, 4, 10), f.steelDark, 0, -0.026, 0);
    g.add(chamferBox(0.085, 0.13, 0.004, 0.0015), mat, 0, -0.12, 0);
    g.add(new THREE.BoxGeometry(0.086, 0.022, 0.006), f.black, 0, -0.082, 0);
    g.add(new THREE.BoxGeometry(0.056, 0.006, 0.006), f.black, 0, -0.12, 0);
    g.add(new THREE.BoxGeometry(0.056, 0.006, 0.006), f.black, 0, -0.142, 0);
  }, at, turn, 'hang');
  tag(b.at(RAIL.in - 0.03, 0.84, 3.2), inYaw, f.amber);
  tag(b.at(RAIL.in - 0.03, 0.84, 7.3), inYaw, f.paper);
  tag(b.at(RAIL.in - 0.03, 0.84, 10.1), inYaw, f.red);
  tag(b.at(RAIL.out + 0.03, 0.84, 5.6), outYaw, f.amber);
  drive.valves.forEach((v, i) => tag(v.at.clone().add(V(0, -0.16, -0.12)), i % 2 ? outYaw : inYaw, i % 3 ? f.amber : f.red));
  await b.z.kit.pause();
  // The hoist: a beam under the ceiling, its trolley, and a chain down to a hook over the inboard walk.
  const hoistU = 4.3;
  b.add(metricBox(7.4, 0.26, 0.16, [1, 1]), m.rail, 6.6, H - 0.42, 7.05);
  b.add(chamferBox(0.44, 0.24, 0.36, 0.03), f.amber, hoistU, H - 0.62, 7.05);
  const chainTop = b.at(hoistU, H - 0.74, 7.05);
  loose((g) => {
    const links = 26;
    const drop = 4.4;
    for (let i = 0; i < links; i++) g.add(new THREE.TorusGeometry(0.038, 0.012, 3, 6).scale(1, 1.5, 1), f.steel, 0, -(i + 0.5) * (drop / links), 0, 0, i % 2 ? Math.PI / 2 : 0, 0);
    g.add(chamferBox(0.14, 0.18, 0.09, 0.02), f.amber, 0, -drop - 0.08, 0);
    g.add(new THREE.TorusGeometry(0.075, 0.022, 6, 14, Math.PI * 1.5), f.steelDark, 0, -drop - 0.26, 0, 0, 0, Math.PI * 0.8);
  }, chainTop, 0, 'chain');
  await b.z.kit.pause();
  // Lengths of light chain across the ladders' tops.
  const across = (a: THREE.Vector3, c: THREE.Vector3) => loose((g) => {
    const pts = hanging(a.clone().sub(a), c.clone().sub(a), 0.14, 6);
    for (let i = 0; i < pts.length - 1; i++) g.add(bar(pts[i], pts[i + 1], 0.008, 4), f.amber);
  }, a, 0, 'hang');
  across(b.at(C.out - 0.04, C.y + 0.8, LADDER_A.s0 + 0.04), b.at(C.out - 0.04, C.y + 0.8, LADDER_A.s1 - 0.04));
  across(b.at(C.end + 0.04, C.y + 0.8, LADDER_B.s0 + 0.04), b.at(C.end + 0.04, C.y + 0.8, LADDER_B.s1 - 0.04));
  const jumble = new Loose(things, moving);
  jumble.mesh.name = 'loose-things';
  group.add(jumble.mesh);
  kit.noMerge.add(jumble.mesh);

  await b.z.kit.pause();
  // A stool by the desk.
  stand(z, stool(kit, f.rubber, 0.6), U(RAIL.in - 1.35), S(2.95), 0.4);
  const cup = mug(f.ceramic);
  stand(z, cup, U(0.42), S(10.12), 1, { y: 0.92, ghost: true, bare: true });

  await Promise.all(jobs);
  // The core is looked over from either walkway, or from its desk (the aft check).
  const coreS = (DRIVE.core + DRIVE.nozzle) / 2;
  return {
    check: {
      targets: [
        aimTarget(z, `aft-check-${r.id}`, 0.3, 3.2, 2.8, U(RAIL.in), 1.6, S(coreS)),
        aimTarget(z, `aft-check-${r.id}-outboard`, 0.3, 3.2, 2.8, U(RAIL.out), 1.6, S(coreS)),
      ],
      x: U(RAIL.in - 0.2),
      z: S(coreS),
    },
    rattle(clock) {
      const T = clock.seconds;
      const knock = clock.knock();
      const roar = clock.roar();
      const hum = 0.12 * clock.power;
      const force = Math.min(1.6, hum + 0.75 * knock + 0.9 * roar);
      things.forEach((thing, i) => {
        const p = thing.phase;
        if (thing.kind === 'sit') {
          // Dancing on the spot: up off its base a millimetre or two, and turned a hair.
          const hop = Math.abs(Math.sin(T * 47 + p * 3)) * 0.006 * force;
          jumble.pose(i, Math.sin(T * 31 + p) * 0.0016 * force, hop, Math.cos(T * 37 + p) * 0.0016 * force, Math.sin(T * 53 + p) * 0.02 * force, Math.sin(T * 0.7 + p) * 0.012 * force, Math.cos(T * 43 + p) * 0.02 * force);
        } else if (thing.kind === 'hang') jumble.pose(i, 0, 0, 0, Math.sin(T * 9.2 + p) * 0.16 * force, Math.sin(T * 5.1 + p) * 0.12 * force, Math.cos(T * 8.3 + p) * 0.2 * force);
        else jumble.pose(i, 0, 0, 0, Math.sin(T * 1.45 + p) * (0.012 + 0.02 * force), 0, Math.cos(T * 1.2 + p) * (0.014 + 0.022 * force));
      });
      jumble.done();
      handrails.position.set(Math.sin(T * 71) * 0.0022 * force, Math.sin(T * 83 + 1) * 0.0014 * force, Math.cos(T * 67) * 0.0018 * force);
    },
  };
}

/** A breaker cabinet's panel: three columns of switches under a title strip, one of them tripped. */
function breakerPanel(c: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  c.fillStyle = '#23272c';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#565d65';
  c.lineWidth = 2;
  c.strokeRect(3, 3, w - 6, h - 6);
  c.fillStyle = '#c08d2b';
  c.fillRect(8, 9, w - 16, 9);
  const rows = 7;
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < 3; k++) {
      const x = 12 + k * ((w - 20) / 3);
      const y = 28 + i * ((h - 38) / rows);
      const wide = (w - 44) / 3;
      c.fillStyle = '#0d0f12';
      c.fillRect(x, y, wide, 15);
      const off = (i * 3 + k + seed * 5) % 11 === 4;
      c.fillStyle = off ? '#a5372a' : '#b9b2a0';
      c.fillRect(off ? x + 2 : x + wide / 2, y + 2, wide / 2 - 2, 11);
      c.fillStyle = off ? '#e0552f' : '#4fae72';
      c.fillRect(x + wide - 3, y + 17, 3, 2);
    }
  }
}
