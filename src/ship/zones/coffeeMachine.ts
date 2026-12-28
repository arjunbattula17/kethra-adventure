import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COFFEE } from '../interior/shipLayout';
import { block } from '../interior/zoneKit';
import type { ZoneBuild } from '../interior/zoneKit';
import { bar, paintedLight, print, stillScreen } from '../interior/fittings';
import { drumOf, mug, slab } from '../interior/furniture';
import { handwritten } from './rooms/common';
import { COFFEE_MACHINE as M } from '../../content/tuning';
import { t } from '../../content/strings';
import { mulberry32 } from '../../core/rng';
import { motion } from '../../motion';

/**
 * The galley's coffee machine, which Carrow keeps taping back together: on the mess end of the serving counter,
 * where the whole of the Commons can see it. On the prologue's quiet night it is warm: its panel and the lamp over
 * the mug are lit, light lies on the counter and the deck round it, and steam comes off it, so that it can be found
 * from across the room. The arrow over it is the one thing in the game that says "here" in so many words: a new
 * player has nothing else to go by yet. It is drawn over everything while the machine itself is in view, and goes
 * for good once the mug is picked up.
 */
export interface CoffeeMachine {
  /** On, warm and steaming; or cold. */
  warm(on: boolean): void;
  /** Every frame the arrow may be up: turns it and the steam to the eye. `seen`: nothing stands between the eye and the machine. */
  face(camera: THREE.Camera, dt: number, seen: boolean): void;
  /** No arrow. */
  point(on: boolean): void;
  /** What a look at the machine is a look at: its middle. */
  readonly middle: THREE.Vector3;
  readonly arrow: THREE.Object3D;
}

/** How high the counter's top is; and how far back from the mug the middle of the machine stands. */
const TOP = 1.0;
const BACK = 0.165;

/** A soft rising wisp or two, the same at the top as at the bottom, so that it can climb for ever. */
function wisps(): THREE.CanvasTexture {
  const w = 64;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  const rand = mulberry32(0xc0ff);
  for (let i = 0; i < 5; i++) {
    const x = 20 + rand() * 24;
    const sway = 5 + rand() * 6;
    const turn = rand() * Math.PI * 2;
    const twice = rand() < 0.5 ? 1 : 2;
    for (let y = 0; y < h; y += 3) {
      const a = (y / h) * Math.PI * 2;
      const r = 7 + 4 * Math.sin(a * twice + turn * 2);
      const cx = x + Math.sin(a * twice + turn) * sway;
      for (const dy of [0, -h, h]) {
        const soft = g.createRadialGradient(cx, y + dy, 0, cx, y + dy, r);
        const k = 0.05 + 0.05 * (0.5 + 0.5 * Math.sin(a + turn * 3));
        soft.addColorStop(0, `rgba(255, 244, 228, ${k.toFixed(3)})`);
        soft.addColorStop(1, 'rgba(255, 244, 228, 0)');
        g.fillStyle = soft;
        g.fillRect(cx - r, y + dy - r, r * 2, r * 2);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** An arrow pointing down, its tip at y = 0: amber, inside a dark edge that keeps it readable on anything. */
function arrowShape(): THREE.BufferGeometry {
  const H = M.ARROW.TALL;
  const draw = (grow: number): THREE.Shape => {
    const s = new THREE.Shape();
    const wide = H * 0.36 + grow;
    const stem = H * 0.13 + grow;
    s.moveTo(0, -grow * 1.4);
    s.lineTo(wide, H * 0.52);
    s.lineTo(stem, H * 0.52);
    s.lineTo(stem, H + grow);
    s.lineTo(-stem, H + grow);
    s.lineTo(-stem, H * 0.52);
    s.lineTo(-wide, H * 0.52);
    s.closePath();
    return s;
  };
  const paint = (geo: THREE.BufferGeometry, color: number, gain: number, z: number) => {
    const c = new THREE.Color(color).multiplyScalar(gain);
    const n = geo.getAttribute('position').count;
    geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
    return geo.translate(0, 0, z);
  };
  return mergeGeometries([paint(new THREE.ShapeGeometry(draw(H * 0.055)), 0x120b02, 1, 0), paint(new THREE.ShapeGeometry(draw(0)), 0xffb23c, 1.25, 0.001)], false)!;
}

export function buildCoffeeMachine(z: ZoneBuild): CoffeeMachine {
  const { kit, group } = z;
  const { f, s } = kit;
  const g = new THREE.Group();
  g.position.set(COFFEE.x, TOP, COFFEE.z + BACK);
  group.add(g);

  // A foot, a tray with a grille under the spout, a column, and a head that stands out over it.
  slab(g, 0.62, 0.06, 0.54, f.steelDark, 0, 0.03, 0, 0.012);
  slab(g, 0.42, 0.022, 0.19, f.steel, 0, 0.066, -BACK, 0.004);
  for (let i = 0; i < 5; i++) block(g, new THREE.BoxGeometry(0.38, 0.004, 0.012), f.black, 0, 0.078, -BACK - 0.07 + i * 0.035).castShadow = false;
  slab(g, 0.6, 0.56, 0.26, f.enamel, 0, 0.34, 0.13, 0.03);
  slab(g, 0.5, 0.46, 0.02, f.greyDark, 0, 0.35, -0.004, 0.01);
  slab(g, 0.64, 0.19, 0.5, f.enamel, 0, 0.715, 0, 0.035);
  slab(g, 0.655, 0.022, 0.512, f.clothRust, 0, 0.63, 0, 0.006);
  slab(g, 0.13, 0.06, 0.1, f.steelDark, 0, 0.592, -BACK + 0.02, 0.01);
  for (const x of [-0.022, 0.022]) drumOf(g, 0.009, 0.05, f.bright, x, 0.545, -BACK, 8);
  // The lamp over the mug.
  drumOf(g, 0.045, 0.012, f.lensWarm, 0.12, 0.614, -BACK, 16);
  drumOf(g, 0.045, 0.012, f.lensWarm, -0.12, 0.614, -BACK, 16);
  // Knobs, a lever with a red ball, a boiler's cap, a hopper of beans, and the mugs it keeps warm.
  for (const x of [-0.255, 0.255]) {
    const knob = drumOf(g, 0.028, 0.03, f.black, x, 0.71, -0.262, 14);
    knob.rotation.x = Math.PI / 2;
    block(g, new THREE.BoxGeometry(0.005, 0.03, 0.004), f.amber, x, 0.718, -0.279);
  }
  block(g, bar(new THREE.Vector3(0.31, 0.6, -0.02), new THREE.Vector3(0.4, 0.8, -0.1), 0.011), f.bright, 0, 0, 0);
  block(g, new THREE.SphereGeometry(0.03, 14, 10), f.red, 0.4, 0.81, -0.104);
  drumOf(g, 0.1, 0.2, f.compositeDark, -0.18, 0.91, 0.06, 18, 0.115);
  drumOf(g, 0.12, 0.022, f.steel, -0.18, 1.02, 0.06, 18);
  slab(g, 0.34, 0.012, 0.36, f.steel, 0.13, 0.816, 0.02, 0.004);
  ([[0.05, -0.06, f.ceramic], [0.17, -0.05, f.teal], [0.1, 0.07, f.ceramic]] as const).forEach(([x, zz, mat], i) => {
    const cup = mug(mat);
    cup.position.set(x, 0.822, zz);
    cup.rotation.y = i * 1.7;
    g.add(cup);
  });
  drumOf(g, 0.024, 0.09, f.steelDark, 0.245, 0.865, 0.1, 10);

  // Tape: twice round the column, over a corner of the head, and across where the front does not quite shut.
  const tape = (w: number, h: number, d: number, x: number, y: number, zz: number, tilt: number) => (slab(g, w, h, d, f.amber, x, y, zz, 0.002).rotation.z = tilt);
  tape(0.612, 0.046, 0.272, 0, 0.2, 0.13, 0.06);
  tape(0.614, 0.046, 0.274, 0, 0.47, 0.13, -0.09);
  tape(0.2, 0.046, 0.006, -0.2, 0.775, -0.2505, 0.62);
  tape(0.17, 0.044, 0.006, 0.235, 0.655, -0.2512, -0.5);
  const note = print(s, 'coffee-note', 0.2, 0.085, 200, (c, w, h) => {
    c.fillStyle = '#d9d2bf';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#c08d2b';
    c.fillRect(0, 0, 14, h);
    c.fillRect(w - 14, 0, 14, h);
    handwritten(c, t('commons.coffee.note'), 24, h * 0.62, 26, '#2b2a27', 77);
  });
  note.position.set(-0.1, 0.36, -0.0155);
  note.rotation.set(0, Math.PI, 0.04);
  g.add(note);
  const panel = stillScreen(s, 'coffee-panel', 0.3, 0.1, 240, (c, w, h) => {
    c.fillStyle = '#1b0f02';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffb648';
    c.textBaseline = 'middle';
    c.font = '700 34px Rajdhani, sans-serif';
    c.textAlign = 'left';
    c.fillText(t('commons.coffee.panel'), 14, h / 2 + 2);
    // Three little curls of steam: it is hot.
    c.strokeStyle = '#ffb648';
    c.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      const x = w - 58 + i * 16;
      c.beginPath();
      c.moveTo(x, h - 18);
      c.bezierCurveTo(x - 9, h - 34, x + 9, h - 46, x, 18);
      c.stroke();
    }
  });
  panel.position.set(0, 0.725, -0.2525);
  panel.rotation.y = Math.PI;
  g.add(panel);

  // What it gives off: round it, on the counter, and on the deck before it. Put away while it is cold.
  const [x, y, zz] = [COFFEE.x, TOP, COFFEE.z + BACK];
  const halo = paintedLight(s, 'halo', 2.5, 2.1, 0xffb060, 0.34).geometry.rotateY(Math.PI).translate(x, y + 0.45, zz + 0.31);
  const under = paintedLight(s, 'halo', 0.6, 0.42, 0xffd9a0, 0.42).geometry.rotateY(Math.PI).translate(x, y + 0.5, zz - 0.02);
  const top = paintedLight(s, 'pool', 1.7, 0.86, 0xffc080, 0.5).geometry.rotateX(-Math.PI / 2).translate(x, y + 0.004, zz - 0.02);
  const deck = paintedLight(s, 'pool', 3.2, 2.4, 0xffb468, 0.42).geometry.rotateX(-Math.PI / 2).translate(x, 0.02, COFFEE.stand.z - 0.1);
  const glow = new THREE.Mesh(mergeGeometries([halo, under, top, deck], false)!, s.lightMat);
  glow.name = 'coffee-glow';
  glow.renderOrder = 2;

  // Steam: off the boiler's cap, and up.
  const map = wisps();
  const cloud = new THREE.PlaneGeometry(M.STEAM.WIDE, M.STEAM.TALL, 1, 8).translate(0, M.STEAM.TALL / 2, 0);
  const at = cloud.getAttribute('position') as THREE.BufferAttribute;
  const shade: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const k = at.getY(i) / M.STEAM.TALL;
    // Thin where it leaves the pipe, wide and gone at the top.
    at.setX(i, at.getX(i) * (0.35 + 0.75 * k));
    const b = Math.min(1, k * 5) * (1 - k) ** 1.2 * M.STEAM.STRENGTH;
    shade.push(b, b * 0.96, b * 0.9);
  }
  cloud.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  const steam = new THREE.Mesh(cloud, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true }));
  steam.name = 'coffee-steam';
  steam.position.set(x + 0.1, y + 0.8, zz + 0.05);
  steam.renderOrder = 3;

  const arrow = new THREE.Mesh(arrowShape(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  arrow.name = 'coffee-arrow';
  arrow.renderOrder = 40;
  const tip = y + M.ARROW.ABOVE;
  arrow.position.set(x, tip, zz - 0.05);

  for (const mesh of [glow, steam, arrow]) {
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.visible = false;
    group.add(mesh);
    kit.noMerge.add(mesh);
  }

  const eye = new THREE.Vector3();
  let pointing = false;
  let shown = 0;
  let clock = 0;
  return {
    middle: new THREE.Vector3(x, y + 0.6, zz - 0.3),
    arrow,
    warm(on) {
      glow.visible = steam.visible = on;
      if (!on) this.point(false);
    },
    point(on) {
      pointing = on;
      if (!on) {
        shown = 0;
        arrow.visible = false;
      }
    },
    face(camera, dt, seen) {
      clock += dt;
      camera.getWorldPosition(eye);
      steam.rotation.y = Math.atan2(eye.x - steam.position.x, eye.z - steam.position.z);
      map.offset.y -= dt * (motion.reduced ? M.STEAM.CLIMB * 0.3 : M.STEAM.CLIMB);
      if (!pointing) return;
      shown = THREE.MathUtils.clamp(shown + (seen ? dt : -dt) / M.ARROW.FADE, 0, 1);
      arrow.visible = shown > 0;
      if (!arrow.visible) return;
      arrow.material.opacity = shown;
      camera.getWorldQuaternion(arrow.quaternion);
      // It drops, and is thrown up again: a bounce, not a sway.
      const k = motion.reduced ? 0 : Math.abs(Math.sin(clock * M.ARROW.HZ * Math.PI));
      arrow.position.y = tip + M.ARROW.BOUNCE * k;
    },
  };
}
