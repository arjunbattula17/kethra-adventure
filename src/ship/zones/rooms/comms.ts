import * as THREE from 'three';
import { RADIO_RACK } from '../../interior/shipLayout';
import { buildShell, wallLines } from '../../interior/zoneShell';
import { block } from '../../interior/zoneKit';
import type { ZoneBuild } from '../../interior/zoneKit';
import { bar, cable, lettering, onRegion, paintedLight, print, stillScreen } from '../../interior/fittings';
import { bench, bundle, cabinet, clipboard, crate, drumOf, mount, mug, onDeck, rod, screenGround, slab, stand } from '../../interior/furniture';
import { ShipSounds } from '../../../audio/shipSounds';
import { SIGNAL } from '../../../content/tuning';
import { motion } from '../../../motion';
import { mulberry32 } from '../../../core/rng';
import { t } from '../../../content/strings';
import { LivePicture, V, ceilingLight, deckPaint, plate, seat, solid, swivelChair, tiles, use, wallPanels, wallRun, wash } from './common';

/** What the story does with the oscilloscope. */
export interface Comms {
  /** Home, out of the signal's reach: the trace lies flat. */
  still(on: boolean): void;
  /** And the signal's shape is on it, once, for about a second. */
  flicker(): void;
}

/**
 * Comms (DECISIONS D-58), at the port end of the fore corridor: a small dark room with one tall lit thing
 * in it. The long range radio is still tuned to what it picked up on the twenty-second day, and has
 * not been told to stop: the oscilloscope draws it, the printer has printed it down onto the floor, and
 * anyone who puts on the headset can hear it.
 */
export async function buildComms(z: ZoneBuild): Promise<Comms> {
  const { zone: r, kit, group } = z;
  const { f, s } = kit;
  await buildShell(z, { lamps: false, seams: false });
  const L = wallLines(r);
  const night = plate(kit, 0.62, 0.66, 0.82, true);
  const slate = plate(kit, 0.85, 0.88, 1.08);

  tiles(z, r.x0 + 0.5, r.z0 + 0.5, r.x1 - 0.5, r.z1 - 0.5, 1.75, [deckPaint(kit, 0x7b7f9c, 0.76), deckPaint(kit, 0x7b7f9c, 0.68)]);
  await z.kit.pause();
  for (const [w, a0, a1] of [[L.n, r.x0 + 0.3, r.x1 - 0.3], [L.s, r.x0 + 0.3, r.x1 - 0.3], [L.e, r.z0 + 0.3, 0.6]] as const) {
    wallPanels(z, w, a0, a1, 1.0, 2.86, slate, 1.5);
    wallPanels(z, w, a0, a1, 0.1, 0.9, night, 1.5);
    wallRun(z, w, a0, a1, 0.95, 0.07, 0.06, f.steelDark);
    wallRun(z, w, a0, a1, 2.9, 0.018, 0.045, f.wire.V, 0.004);
  }
  wallPanels(z, L.w, r.z0 + 0.3, r.z1 - 0.3, 0.1, 4.8, night, 1.8, 0.04);
  ceilingLight(z, -35.4, 0.6, 0.9, 0.24, { lens: f.lensCool, color: 0xb8c4f0, intensity: 1.9, distance: 6.5, pool: [3.2, 0.1] });

  await z.kit.pause();
  // ---- the radio: three bays wide and most of the way to the ceiling.
  const R = RADIO_RACK;
  const g = new THREE.Group();
  const W = R.length;
  const H = 3.5;
  slab(g, W + 0.1, 0.14, 0.86, f.black, 0, 0.07, 0, 0.02);
  slab(g, W, H - 0.14, 0.66, f.greyDark, 0, H / 2 + 0.07, -0.08, 0.03);
  slab(g, W + 0.12, 0.1, 0.8, f.steelDark, 0, H, -0.04, 0.02);
  await z.kit.pause();
  for (const x of [-W / 2 + 0.03, -0.92, 0.92, W / 2 - 0.03]) slab(g, 0.08, H - 0.12, 0.76, f.steelDark, x, H / 2 + 0.05, -0.02, 0.014);
  const face = 0.255;
  const rng = mulberry32(0xc0335);
  // The middle bay: the oscilloscope, its knobs, and a shelf to write on.
  slab(g, 1.72, 1.3, 0.12, f.black, 0, SCOPE, face + 0.04, 0.04);
  slab(g, 1.54, 1.12, 0.02, f.steelDark, 0, SCOPE, face + 0.105, 0.012);
  // How much of the signal is on the trace: all of it, until the ship is home.
  let heard = 1;
  let flick = -1;
  const scope = new LivePicture(z, 320, 224, 4, (c, seconds) => paintScope(c, seconds, flick >= 0 ? Math.sin(Math.min(1, flick / 1.15) * Math.PI) ** 0.5 : heard));
  z.ticks.push((dt, elapsed) => {
    if (flick < 0) return;
    flick += dt;
    if (flick > 1.15) flick = -1;
    scope.repaint(elapsed);
  });
  scope.quad(g, 1.4, 0.98, 0, 0, 320, 224).position.set(0, SCOPE, face + 0.118);
  await z.kit.pause();
  for (let i = 0; i < 7; i++) {
    const x = -0.66 + i * 0.22;
    drumOf(g, i % 3 ? 0.035 : 0.052, 0.05, i % 3 ? f.steel : f.bright, x, 1.16, face + 0.09, 16).rotation.x = Math.PI / 2;
    slab(g, 0.006, 0.03, 0.004, f.amber, x, 1.175, face + 0.117, 0.001);
  }
  slab(g, 1.7, 0.22, 0.06, f.steelDark, 0, 1.16, face + 0.03, 0.012);
  const title = new THREE.Group();
  slab(title, 1.72, 0.2, 0.04, f.black, 0, 0, 0, 0.008);
  const words = lettering(s, t('comms.rack'), 0.085, { opacity: 0.95 });
  words.position.z = 0.0215;
  title.add(words);
  title.position.set(0, SCOPE + 0.8, face + 0.05);
  g.add(title);
  await z.kit.pause();
  // Over the name, the loudspeaker: slots in a plate.
  slab(g, 1.7, 0.42, 0.05, f.steelDark, 0, 3.16, face + 0.02, 0.012);
  for (let i = 0; i < 9; i++) slab(g, 1.3, 0.016, 0.012, f.black, 0, 3.02 + i * 0.035, face + 0.046, 0.002);
  // The writing shelf runs the whole width at sitting height.
  slab(g, W - 0.1, 0.045, 0.56, f.grey, 0, 0.78, face + 0.24, 0.012);
  slab(g, W - 0.1, 0.02, 0.02, f.amber, 0, 0.775, face + 0.525, 0.004);
  for (const x of [-1.6, -0.85, 0.85, 1.6]) slab(g, 0.04, 0.3, 0.4, f.steelDark, x, 0.62, face + 0.18, 0.01);
  // The side bays: receivers one over another, each its own mix of dials, meters, switches and lamps.
  for (const side of [-1, 1]) {
    for (let u = 0; u < 6; u++) {
      const y = 1.12 + u * 0.36;
      const cx = side * 1.36;
      slab(g, 0.8, 0.33, 0.06, u % 2 ? f.grey : f.steelDark, cx, y, face + 0.03, 0.01);
      for (const dx of [-0.37, 0.37]) for (const dy of [-0.12, 0.12]) block(g, new THREE.CylinderGeometry(0.011, 0.011, 0.012, 6).rotateX(Math.PI / 2), f.bright, cx + dx, y + dy, face + 0.063);
      const kind = (u + (side > 0 ? 2 : 0)) % 4;
      if (kind === 0) {
        for (let k = 0; k < 2; k++) {
          const dial = print(s, 'comms:meter', 0.26, 0.17, 72, paintMeter);
          dial.position.set(cx - 0.2 + k * 0.3, y + 0.02, face + 0.0625);
          g.add(dial);
          const needle = slab(g, 0.005, 0.1, 0.003, f.red, cx - 0.2 + k * 0.3, y + 0.01, face + 0.066, 0.001);
          needle.rotation.z = 0.5 - rng() * 1.1;
        }
        drumOf(g, 0.03, 0.04, f.bright, cx + 0.31, y, face + 0.08, 14).rotation.x = Math.PI / 2;
      } else if (kind === 1) {
        for (let k = 0; k < 5; k++) drumOf(g, 0.034, 0.045, k % 2 ? f.black : f.steel, cx - 0.28 + k * 0.14, y + 0.03, face + 0.08, 14).rotation.x = Math.PI / 2;
        for (let k = 0; k < 9; k++) slab(g, 0.02, 0.012, 0.006, rng() > 0.4 ? f.ledGreen : f.ledAmber, cx - 0.28 + k * 0.07, y - 0.1, face + 0.063, 0.002);
      } else if (kind === 2) {
        for (let row = 0; row < 3; row++) for (let k = 0; k < 11; k++) drumOf(g, 0.011, 0.014, f.brass, cx - 0.32 + k * 0.064, y + 0.08 - row * 0.08, face + 0.066, 8).rotation.x = Math.PI / 2;
      } else {
        for (let k = 0; k < 8; k++) {
          slab(g, 0.012, 0.045, 0.02, f.bright, cx - 0.28 + k * 0.08, y + 0.04, face + 0.07, 0.003).rotation.x = rng() > 0.5 ? 0.5 : -0.5;
          slab(g, 0.03, 0.01, 0.005, k === 3 ? f.ledRed : f.ledCyan, cx - 0.28 + k * 0.08, y - 0.06, face + 0.063, 0.002);
        }
      }
    }
  }
  await z.kit.pause();
  // Patch leads, looped from socket to socket.
  for (const [ax, ay, bx, by, c] of [[-1.55, 2.0, -1.12, 2.4, f.wire.V], [-1.3, 1.9, -1.05, 2.6, f.wire.V], [1.1, 1.15, 1.62, 1.92, f.wire.B], [1.2, 1.2, 1.3, 2.62, f.wire.V], [-1.6, 2.72, -1.2, 1.3, f.wire.Y]] as const) block(g, cable([V(ax, ay, face + 0.07), V(ax, ay - 0.05, face + 0.17), V((ax + bx) / 2, Math.min(ay, by) - 0.24, face + 0.22), V(bx, by - 0.05, face + 0.17), V(bx, by, face + 0.07)], 0.009, 5, 4), c, 0, 0, 0);
  // On the shelf: a key to send with, a pad, a cold mug, and the hook with the headset on it.
  slab(g, 0.14, 0.02, 0.2, f.composite, 0.46, 0.812, face + 0.24, 0.005);
  slab(g, 0.02, 0.014, 0.16, f.brass, 0.46, 0.834, face + 0.24, 0.003);
  drumOf(g, 0.024, 0.02, f.black, 0.46, 0.85, face + 0.31, 12);
  const pad = clipboard(kit, 5);
  pad.position.set(-0.34, 0.803, face + 0.28);
  pad.rotation.y = 0.16;
  g.add(pad);
  const cup = mug(f.clothSand);
  cup.position.set(-0.9, 0.803, face + 0.3);
  g.add(cup);
  headset(z, g, 0.98, 1.42, face + 0.16);
  mount(z, L.w, g, R.z, 0, { out: 0.41 });
  scope.finish();
  kit.fixtures.push({ zone: r.id, x: r.x0 + 1.9, y: 2.2, z: R.z, color: 0x74f0c8, intensity: 5, distance: 7, keep: 5 });
  onDeck(z, paintedLight(s, 'pool', 5, 5, 0x58e0b4, 0.26), r.x0 + 2.6, R.z, 0, 0.014);
  wash(z, L.w, R.z, 2.4, 6.4, 4.4, 0x46c8a4, 0.24, 0.05);
  await z.kit.pause();
  // Its cables, up to the ceiling and away to the mast.
  bundle(group, kit, [V(r.x0 + 0.5, 3.55, R.z), V(r.x0 + 0.5, 4.5, R.z), V(r.x0 + 0.5, 4.5, -2.9), V(-35.2, 4.5, -3.0)], [f.wire.V, f.wire.V, f.wire.B, f.rubber], 0.034, 0.02);

  const chair = swivelChair(kit, f.clothBlue);
  stand(z, chair, r.x0 + 2.2, R.z + 0.35, -Math.PI / 2 + 0.55);

  // ---- the printer, and how far it has got.
  printer(z, -39.15, -2.75);

  // ---- the forward wall: the patch bay; the mast's foot in the corner.
  const patch = new THREE.Group();
  slab(patch, 2.3, 1.42, 0.09, f.steelDark, 0, 0, 0.045, 0.016);
  await z.kit.pause();
  for (let row = 0; row < 6; row++) {
    slab(patch, 2.16, 0.19, 0.02, row % 2 ? f.black : f.greyDark, 0, 0.52 - row * 0.21, 0.098, 0.005);
    for (let c = 0; c < 20; c++) block(patch, new THREE.CylinderGeometry(0.016, 0.016, 0.012, 8).rotateX(Math.PI / 2), f.brass, -1.0 + c * 0.105, 0.52 - row * 0.21, 0.112);
  }
  const leads = mulberry32(0x9a7c);
  for (let i = 0; i < 13; i++) {
    const [c0, r0, c1, r1] = [Math.floor(leads() * 20), Math.floor(leads() * 6), Math.floor(leads() * 20), Math.floor(leads() * 6)];
    const a = V(-1.0 + c0 * 0.105, 0.52 - r0 * 0.21, 0.12);
    const b = V(-1.0 + c1 * 0.105, 0.52 - r1 * 0.21, 0.12);
    const drop = 0.14 + leads() * 0.4;
    block(patch, cable([a, a.clone().add(V(0, -0.03, 0.08)), V((a.x + b.x) / 2, Math.min(a.y, b.y) - drop, 0.17 + leads() * 0.06), b.clone().add(V(0, -0.03, 0.08)), b], 0.009, 5, 4), [f.wire.V, f.wire.B, f.wire.Y, f.wire.V, f.wire.G][i % 5], 0, 0, 0);
    for (const p of [a, b]) block(patch, new THREE.CylinderGeometry(0.014, 0.018, 0.06, 8).rotateX(Math.PI / 2), f.black, p.x, p.y, 0.145);
  }
  const bay = lettering(s, t('comms.patch'), 0.07, { opacity: 0.85 });
  bay.position.set(0, 0.8, 0.02);
  patch.add(bay);
  mount(z, L.n, patch, -36.9, 1.92, { ghost: true, bare: true });
  mount(z, L.n, bench(kit, 2.2, 0.5, 0.82, f.grey, { drawers: true }), -36.9, 0, { out: 0.26 });
  await z.kit.pause();
  const spool = new THREE.Group();
  drumOf(spool, 0.16, 0.025, f.composite, 0, 0.012, 0, 20);
  drumOf(spool, 0.11, 0.15, f.wire.V, 0, 0.1, 0, 20);
  drumOf(spool, 0.16, 0.025, f.composite, 0, 0.187, 0, 20);
  spool.position.set(-37.55, 0.82, r.z0 + 0.38);
  group.add(spool);
  z.props.push({ x0: -37.7, x1: -37.4, y0: 0.82, y1: 1.02, z0: r.z0 + 0.2, z1: r.z0 + 0.5 }, { x0: r.x0 + 0.4, x1: -35.2, y0: 4.4, y1: 4.6, z0: -3, z1: R.z });
  mast(z, -34.0, -3.2);

  await z.kit.pause();
  // ---- the after wall: the dish, and what turns it.
  mount(z, L.s, dishConsole(z), -36.4, 0, { out: 0.42 });
  mount(z, L.s, cabinet(kit, 1.2, 2.1, 0.5, f.greyDark, { doors: 2, vents: true, door: f.grey, ajar: 0.5 }), -38.6, 0, { out: 0.26 });
  stand(z, crate(kit, 0.7, 0.44, 0.5, f.navy, t('sign.ark')), -40.55, 3.35, Math.PI + 0.1);

  use(z, 'comms-seat', V(r.x0 + 1.7, 1.05, R.z + 0.3), [1.2, 1.5, 1.3], {
    prompt: 'prompt.comms.seat',
    range: 2.4,
    lines: ['orion.comms.signal'],
    press: () => ShipSounds.signal(3),
    settle: seat(r.x0 + 2.3, R.z + 0.1, 1.32, Math.PI / 2, [r.x0 + 3.1, R.z + 0.6], { pitch: 0.24, reach: 1.7 }),
  });
  return {
    still(on) {
      heard = on ? 0 : 1;
      scope.repaint(0);
    },
    flicker: () => void (flick = 0),
  };
}

/** The height of the oscilloscope's middle: a little over a sitter's eye. */
const SCOPE = 1.96;

/** The signal, sixteen steps to a phrase: how high the trace stands at step `k` (which need not be whole). */
function level(k: number): number {
  const n = SIGNAL.STEPS.length;
  const i = ((Math.floor(k) % n) + n) % n;
  const on = SIGNAL.STEPS[i] === '1';
  const at = k - Math.floor(k);
  // Rounded off, as a thing is that has come a long way.
  const rise = THREE.MathUtils.smoothstep(at, 0, 0.18) * (1 - THREE.MathUtils.smoothstep(at, 0.72, 0.96));
  return on ? rise : 0.24 * rise * Math.sin(at * Math.PI);
}

function paintScope(g: CanvasRenderingContext2D, seconds: number, heard: number): void {
  const w = 320;
  const h = 224;
  g.fillStyle = '#021410';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(90,224,176,0.2)';
  g.lineWidth = 1;
  for (let i = 1; i < 10; i++) g.strokeRect((w / 10) * i, 26, 0.01, h - 34);
  for (let i = 0; i < 7; i++) g.strokeRect(0, 30 + i * 27, w, 0.01);
  g.fillStyle = '#7df0c8';
  g.font = '700 17px Rajdhani, sans-serif';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillText(t('comms.scope'), 10, 15);
  const now = motion.reduced ? 0 : seconds;
  // The whole phrase, twice over, sliding slowly by; under it the two parts it is made of.
  const trace = (y0: number, height: number, across: number, rate: number, colour: string, width: number, wave: (k: number) => number) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    for (let x = 0; x <= w; x += 2) {
      const y = y0 - height * heard * wave((x / w) * across + now * rate);
      if (x) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
  };
  trace(112, 62, SIGNAL.STEPS.length * 1.5, 1.4, 'rgba(90,224,176,0.28)', 7, (k) => level(k) * (0.86 + 0.14 * Math.sin(k * 0.7)));
  trace(112, 62, SIGNAL.STEPS.length * 1.5, 1.4, '#a8ffe0', 2.2, (k) => level(k) * (0.86 + 0.14 * Math.sin(k * 0.7)));
  trace(160, 13, 34, 3.1, 'rgba(120,236,196,0.85)', 1.4, (k) => Math.sin(k * 1.9) * (0.35 + 0.65 * level(k * 0.47)));
  trace(196, 10, 24, 1.4, 'rgba(230,190,110,0.85)', 1.4, (k) => (SIGNAL.STEPS[((Math.floor(k) % 16) + 16) % 16] === '1' ? 1 : -0.4));
}

function paintMeter(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#d8ceb0';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#2a2d30';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(w / 2, h * 1.12, h * 0.86, Math.PI * 1.22, Math.PI * 1.78);
  g.stroke();
  g.strokeStyle = '#a83628';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(w / 2, h * 1.12, h * 0.82, Math.PI * 1.64, Math.PI * 1.78);
  g.stroke();
  g.fillStyle = '#2a2d30';
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI * (1.22 + i * 0.0933);
    g.fillRect(w / 2 + Math.cos(a) * h * 0.72 - 1, h * 1.12 + Math.sin(a) * h * 0.72 - 1, 2, 3);
  }
}

/** A headset on its hook: two cups, a band, a boom, and a coiled lead that nobody has unplugged. */
function headset(z: ZoneBuild, g: THREE.Object3D, x: number, y: number, zz: number): void {
  const { f } = z.kit;
  rod(g, V(x, y + 0.02, zz - 0.1), V(x, y + 0.02, zz + 0.02), 0.014, f.bright, 8);
  drumOf(g, 0.026, 0.02, f.bright, x, y + 0.02, zz + 0.03, 12).rotation.x = Math.PI / 2;
  const h = new THREE.Group();
  h.position.set(x, y - 0.085, zz + 0.0);
  g.add(h);
  block(h, new THREE.TorusGeometry(0.098, 0.012, 6, 18, Math.PI), f.black, 0, 0, 0);
  for (const s of [-1, 1]) {
    drumOf(h, 0.048, 0.04, f.greyDark, s * 0.098, -0.03, 0, 16).rotation.z = Math.PI / 2;
    drumOf(h, 0.04, 0.024, f.clothRust, s * 0.072, -0.03, 0, 16).rotation.z = Math.PI / 2;
  }
  block(h, cable([V(-0.12, -0.04, 0), V(-0.12, -0.1, 0.04), V(-0.06, -0.12, 0.08)], 0.005, 5, 4), f.black, 0, 0, 0);
  slab(h, 0.026, 0.014, 0.014, f.black, -0.05, -0.12, 0.085, 0.004);
  // The lead: a coil, hanging, back into the rack.
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 60; i++) {
    const k = i / 60;
    const c = V(x + 0.098 - k * 0.22, y - 0.14 - 0.36 * 4 * k * (1 - k), zz + 0.02 + k * 0.02);
    pts.push(c.add(V(Math.cos(i * 1.5) * 0.013, 0, Math.sin(i * 1.5) * 0.013)));
  }
  block(g, cable(pts, 0.004, 3, 1), f.black, 0, 0, 0);
}

/** A strip printer on a stand, its paper run out over the front, down to the deck and along it. */
function printer(z: ZoneBuild, x: number, zz: number): void {
  const { f, s } = z.kit;
  const g = new THREE.Group();
  slab(g, 0.7, 0.05, 0.5, f.steelDark, 0, 0.8, 0, 0.012);
  for (const sx of [-0.31, 0.31]) for (const sz of [-0.2, 0.2]) slab(g, 0.04, 0.8, 0.04, f.steelDark, sx, 0.4, sz, 0.008);
  slab(g, 0.62, 0.03, 0.42, f.greyDark, 0, 0.26, 0, 0.008);
  slab(g, 0.4, 0.2, 0.3, f.paper, -0.06, 0.38, 0, 0.01);
  slab(g, 0.6, 0.26, 0.42, f.grey, 0, 0.955, 0, 0.04);
  slab(g, 0.5, 0.05, 0.3, f.black, 0, 1.1, -0.02, 0.014);
  drumOf(g, 0.085, 0.3, f.paper, 0, 1.19, -0.09, 18).rotation.z = Math.PI / 2;
  for (const sx of [-0.18, 0.18]) slab(g, 0.02, 0.17, 0.1, f.steelDark, sx, 1.17, -0.09, 0.006);
  slab(g, 0.4, 0.02, 0.05, f.black, 0, 1.0, 0.205, 0.005);
  for (let i = 0; i < 4; i++) slab(g, 0.03, 0.02, 0.01, [f.ledGreen, f.ledAmber, f.grey, f.red][i], -0.22 + i * 0.06, 0.89, 0.214, 0.003);
  const words = lettering(s, t('comms.print'), 0.03, { opacity: 0.9, plain: true });
  words.position.set(0.1, 0.89, 0.2125);
  g.add(words);
  // The strip: out of the slot, over the edge, to the floor, a loop, and along the deck, the same sixteen steps the whole way.
  const wide = 0.2;
  const run: [number, number][] = [[0.2, 1.0], [0.27, 1.012], [0.33, 0.97], [0.355, 0.86], [0.36, 0.6], [0.365, 0.32], [0.39, 0.1], [0.46, 0.025], [0.58, 0.02], [0.72, 0.05], [0.84, 0.13], [0.86, 0.24], [0.78, 0.3], [0.69, 0.24], [0.69, 0.12], [0.8, 0.03], [0.98, 0.018], [1.2, 0.018], [1.42, 0.03], [1.54, 0.08], [1.53, 0.14], [1.47, 0.13]];
  const curve = new THREE.CatmullRomCurve3(run.map(([d, y]) => V(0, y, d)), false, 'centripetal');
  const n = 84;
  const pts = curve.getSpacedPoints(n);
  const pos: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    // It wanders a little to one side as it goes.
    const off = (k: number) => Math.sin(k * 0.05) * 0.05 * (k / n);
    const quad = [[-wide / 2 + off(i), a], [wide / 2 + off(i), a], [wide / 2 + off(i + 1), b], [-wide / 2 + off(i + 1), b]] as const;
    // The picture lies on its side on the sheet: along the strip is across the picture.
    const tex = [[i / n, 0], [i / n, 1], [(i + 1) / n, 1], [(i + 1) / n, 0]];
    // Both faces: the back of it shows where it curls.
    for (const k of [0, 3, 2, 0, 2, 1, 0, 2, 3, 0, 1, 2]) {
      pos.push(quad[k][0], quad[k][1].y, quad[k][1].z);
      uv.push(...tex[k]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.computeVertexNormals();
  const picture = s.print.region('comms:strip', 900, 64, (c, w, h) => {
    c.translate(0, h);
    c.rotate(-Math.PI / 2);
    paintStrip(c, h, w);
  });
  const strip = new THREE.Mesh(onRegion(geo, picture), s.printMat);
  g.add(strip);
  stand(z, g, x, zz, 0.35, { ghost: true });
  solid(z, x - 0.42, zz - 0.4, x + 0.42, zz + 0.38, 1.3);
}

/** The printed strip, end to end: a bar for every step, a rule at each phrase, and one word at the last. */
function paintStrip(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#e9e3d0';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(120,150,130,0.3)';
  for (let y = 0; y < h; y += 9) g.fillRect(3, y, 2, 4);
  g.fillStyle = '#20262a';
  const step = 6;
  const stop = h - 118;
  for (let i = 0; i * step < stop; i++) {
    const on = SIGNAL.STEPS[i % SIGNAL.STEPS.length] === '1';
    g.fillRect(12, i * step + 1, on ? 34 : 9, 3.4);
    if (i % SIGNAL.STEPS.length === 0) g.fillRect(50, i * step, 9, 1.2);
  }
  g.save();
  g.translate(w / 2 + 2, h - 58);
  g.rotate(Math.PI / 2);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 24px Rajdhani, sans-serif';
  g.fillText(t('comms.repeating'), 0, 0);
  g.restore();
}

/** Where the aerial comes in through the hull: a ribbed insulator from deck to ceiling, stayed and clamped. */
function mast(z: ZoneBuild, x: number, zz: number): void {
  const { group: g, kit } = z;
  const { f } = kit;
  const H = z.zone.height;
  drumOf(g, 0.36, 0.14, f.steelDark, x, 0.07, zz, 22);
  drumOf(g, 0.13, H, f.enamelDim, x, H / 2, zz, 16);
  for (let i = 0; i < 9; i++) drumOf(g, 0.24, 0.05, i % 2 ? f.composite : f.heat[1], x, 0.5 + i * 0.17, zz, 20, 0.16);
  for (const y of [2.3, 3.4, 4.5]) drumOf(g, 0.17, 0.1, f.steel, x, y, zz, 16);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    rod(g, V(x + Math.cos(a) * 0.3, 0.14, zz + Math.sin(a) * 0.3), V(x + Math.cos(a) * 0.13, 2.3, zz + Math.sin(a) * 0.13), 0.012, f.bright, 6);
  }
  block(g, cable([V(x - 0.1, 3.4, zz), V(x - 0.4, 3.7, zz), V(x - 0.6, 4.3, zz + 0.1), V(x - 1.2, 4.5, zz + 0.2)], 0.05, 8, 5), f.wire.V, 0, 0, 0);
  slab(g, 0.1, 0.05, 0.02, f.ledRed, x, 2.3, zz + 0.175, 0.006);
  solid(z, x - 0.4, zz - 0.4, x + 0.8, zz + 0.4, 3);
  z.props.push({ x0: x - 0.36, x1: x + 0.36, y0: 0, y1: H, z0: zz - 0.36, z1: zz + 0.36 });
}

/** The console that points the dish: two handwheels, a cross-wire screen, and a model of the dish that turns with it. */
function dishConsole(z: ZoneBuild): THREE.Group {
  const g = new THREE.Group();
  const { f, s } = z.kit;
  slab(g, 1.9, 0.76, 0.66, f.greyDark, 0, 0.42, 0, 0.03);
  slab(g, 1.84, 0.08, 0.6, f.black, 0, 0.04, 0.0, 0.006);
  slab(g, 1.96, 0.05, 0.74, f.steelDark, 0, 0.83, 0, 0.014);
  const top = new THREE.Group();
  top.position.set(0, 0.9, 0.12);
  top.rotation.x = 0.36;
  g.add(top);
  slab(top, 1.8, 0.05, 0.44, f.black, 0, 0, 0, 0.012);
  for (let i = 0; i < 10; i++) for (let k = 0; k < 3; k++) slab(top, 0.05, 0.018, 0.05, (i * 3 + k * 7) % 11 === 0 ? f.ledAmber : f.grey, -0.3 + i * 0.067, 0.033, -0.12 + k * 0.08, 0.004);
  slab(g, 1.0, 0.7, 0.08, f.black, -0.28, 1.42, -0.22, 0.02);
  const cross = stillScreen(s, 'comms:dish', 0.9, 0.6, 210, paintDish);
  cross.position.set(-0.28, 1.42, -0.1785);
  g.add(cross);
  // The model: a little dish on a yoke, under a lamp.
  const m = new THREE.Group();
  m.position.set(0.62, 0.86, -0.12);
  g.add(m);
  drumOf(m, 0.13, 0.04, f.steelDark, 0, 0.02, 0, 18);
  drumOf(m, 0.03, 0.26, f.steel, 0, 0.16, 0, 10);
  const bowl = new THREE.Group();
  bowl.position.y = 0.34;
  bowl.rotation.set(-0.75, 0.5, 0);
  m.add(bowl);
  const shell = new THREE.SphereGeometry(0.21, 20, 6, 0, Math.PI * 2, 0, Math.PI * 0.32).rotateX(-Math.PI / 2).translate(0, 0, 0.21);
  block(bowl, shell, f.enamelDim, 0, 0, 0);
  block(bowl, shell.clone().scale(0.98, 0.98, -0.6).translate(0, 0, 0.09), f.enamelDim, 0, 0, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    rod(bowl, V(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.07), V(0, 0, 0.24), 0.004, f.bright, 5);
  }
  drumOf(bowl, 0.018, 0.03, f.ledRed, 0, 0, 0.24, 10).rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    const x = side * 0.7;
    block(g, new THREE.TorusGeometry(0.17, 0.018, 8, 26), f.bright, x, 0.52, 0.42);
    for (let k = 0; k < 3; k++) block(g, bar(V(x + Math.cos(k * 1.05) * 0.16, 0.52 + Math.sin(k * 1.05) * 0.16, 0.42), V(x - Math.cos(k * 1.05) * 0.16, 0.52 - Math.sin(k * 1.05) * 0.16, 0.42), 0.009, 5), f.steel, 0, 0, 0);
    drumOf(g, 0.035, 0.12, f.steelDark, x, 0.52, 0.38, 14).rotation.x = Math.PI / 2;
    drumOf(g, 0.018, 0.07, f.black, x + 0.12, 0.64, 0.45, 10).rotation.x = Math.PI / 2;
  }
  const words = lettering(s, t('comms.align'), 0.06, { opacity: 0.9 });
  words.position.set(0, 0.7, 0.3325);
  g.add(words);
  return g;
}

function paintDish(g: CanvasRenderingContext2D, w: number, h: number): void {
  screenGround(g, w, h, '#9a86f0');
  g.strokeStyle = '#b7a8ff';
  g.lineWidth = 1.5;
  const x = w * 0.5;
  const y = h * 0.52;
  for (const k of [0.16, 0.28, 0.4]) {
    g.beginPath();
    g.arc(x, y, h * k, 0, Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(x, h * 0.06);
  g.lineTo(x, h * 0.95);
  g.moveTo(w * 0.1, y);
  g.lineTo(w * 0.9, y);
  g.stroke();
  g.fillStyle = '#ffd27a';
  g.beginPath();
  g.arc(x + h * 0.21, y - h * 0.17, 4, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#ffd27a';
  g.strokeRect(x + h * 0.21 - 9, y - h * 0.17 - 9, 18, 18);
  g.fillStyle = '#d6ccff';
  for (let i = 0; i < 5; i++) {
    g.fillRect(w * 0.05, h * (0.16 + i * 0.09), w * (0.08 + ((i * 41) % 13) / 110), 3);
    g.fillRect(w * 0.82, h * (0.5 + i * 0.09), w * (0.06 + ((i * 23) % 11) / 110), 3);
  }
}
