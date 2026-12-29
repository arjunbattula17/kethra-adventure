import * as THREE from 'three';
import { chamferBox, Fused } from '../interior/fittings';
import { Figure, crewMaterial } from '../crew/Figure';
import type { PoseName } from '../crew/Figure';
import type { PersonId } from '../crew/looks';
import { SIGNAL } from '../../content/tuning';
import { Hulk, Yard } from './hulks';

/**
 * The Commons as it is seen from outside, once, at the start (OutsideScene.ts, `cruise`): a long window in
 * the Wren's side with the room behind it built small, to the hull's own scale, and three people at a round
 * table with a chair to spare: the fourth is up for a coffee, and is who we are about to be. The hull is cut away
 * where the room is. It is made for the opening and gone after it.
 *
 * Metres, from the middle of the glass: +X toward the bow, +Z out.
 */
const FLOOR = -1.7;
const CEILING = 2.35;
const GLASS = { w: 8.4, y0: -1.2, y1: 1.62 } as const;
const ROOM = { w: 12.4, d: 8.6 } as const;
const TABLE = { z: -3.9, r: 1.02 } as const;

const made = (color: number, roughness: number, metalness = 0, glow = 0): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  if (glow) {
    m.emissive.set(color);
    m.emissiveIntensity = glow;
  }
  return m;
};

export class Lounge {
  readonly group = new THREE.Group();
  /** The part of the hull it is in the way of, in the group's metres: x, y and z from and to. */
  static readonly CUT = { min: new THREE.Vector3(-ROOM.w / 2 - 0.2, FLOOR - 0.3, -ROOM.d - 0.3), max: new THREE.Vector3(ROOM.w / 2 + 0.2, CEILING + 0.3, 6) };
  readonly frame: Hulk;
  private readonly people: Figure[] = [];
  private readonly glass: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly room: THREE.Mesh;

  constructor() {
    const { group } = this;
    group.name = 'lit-window';
    this.room = new THREE.Mesh(buildRoom(), crewMaterial());
    this.room.name = 'lit-window-room';
    group.add(this.room);

    const seat = (id: PersonId, angle: number, pose: PoseName, look: PersonId | null) => {
      const figure = new Figure(id);
      // Seen from no nearer than the ship's own length: as somebody across a room is drawn.
      figure.far = true;
      const r = TABLE.r + 0.3;
      const x = Math.sin(angle) * r;
      const z = TABLE.z + Math.cos(angle) * r;
      figure.place(x, z, Math.atan2(-x, TABLE.z - z), FLOOR);
      figure.setPose(pose, 0);
      group.add(figure.object);
      this.people.push(figure);
      return { figure, look };
    };
    const table = [seat('carrow', 1.95, 'tableMug', 'mbeki'), seat('quill', 3.35, 'table', 'carrow'), seat('mbeki', 4.75, 'tableMug', 'quill')];
    group.updateMatrixWorld(true);
    for (const { figure, look } of table) {
      const other = table.find((o) => o.figure.id === look)!.figure.object.position;
      figure.lookAt(new THREE.Vector3(other.x, FLOOR + 1.2, other.z));
    }

    this.frame = new Hulk('lit-window-frame', buildFrame());
    this.frame.shade.uPanel.value = 0.62;
    this.frame.shade.uHazeFar.value = 1e6;
    this.frame.shade.uLamps.value = 1.2;
    group.add(this.frame.mesh);

    this.glass = new THREE.Mesh(
      new THREE.PlaneGeometry(GLASS.w, GLASS.y1 - GLASS.y0),
      new THREE.ShaderMaterial({
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // Two soft bars of the sky across it, no more.
        fragmentShader: 'precision highp float; varying vec2 vUv; uniform float uGain; void main() { float s = vUv.x * 2.4 + vUv.y * 0.7; float k = exp(-pow((s - 0.9) * 5.0, 2.0)) + 0.6 * exp(-pow((s - 1.35) * 9.0, 2.0)); gl_FragColor = vec4(vec3(0.5, 0.66, 0.9) * (0.018 + 0.05 * k) * uGain, 1.0); }',
        uniforms: { uGain: { value: 1 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    this.glass.position.set(0, (GLASS.y0 + GLASS.y1) / 2, 0.02);
    this.glass.name = 'lit-window-glass';
    group.add(this.glass);
  }

  /** Where the lamp over the table hangs, and the one along the back: for the scene's two lights. */
  static readonly LAMPS = [new THREE.Vector3(0, FLOOR + 1.95, TABLE.z), new THREE.Vector3(-1.4, CEILING - 0.45, -1.7)] as const;

  update(dt: number, through: number): void {
    this.glass.material.uniforms.uGain.value = 1 - through;
    for (const figure of this.people) figure.update(dt);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.room.geometry.dispose();
    this.frame.dispose();
    this.glass.geometry.dispose();
    this.glass.material.dispose();
    for (const figure of this.people) figure.object.removeFromParent();
  }
}

function buildRoom(): THREE.BufferGeometry {
  const f = new Fused();
  const wall = made(0x9a8f7c, 0.86);
  const low = made(0x54493c, 0.96);
  const dark = made(0x23262a, 0.7, 0.2);
  const wood = made(0x7c5836, 0.55);
  const steel = made(0x8b9299, 0.42, 0.6);
  const warm = made(0xffd9a0, 0.6, 0, 2.6);
  const amber = made(0xd9a441, 0.5, 0, 0.7);
  const green = made(0x7cc6a4, 0.6, 0, 1.4);
  const cloth = made(0x9c5d38, 0.95);
  const box = (w: number, h: number, d: number, m: THREE.MeshStandardMaterial, x: number, y: number, z: number, ry = 0, c = 0.02) => f.add(chamferBox(w, h, d, Math.min(c, w * 0.3, h * 0.3, d * 0.3)), m, x, y, z, 0, ry, 0);
  const mid = (FLOOR + CEILING) / 2;
  const tall = CEILING - FLOOR;
  // The shell.
  box(ROOM.w, 0.14, ROOM.d, made(0x3a3631, 0.7), 0, FLOOR - 0.07, -ROOM.d / 2);
  box(ROOM.w, 0.14, ROOM.d, made(0x5d574c, 0.9), 0, CEILING + 0.07, -ROOM.d / 2);
  for (let i = 0; i < 7; i++) {
    const x = -ROOM.w / 2 + (ROOM.w / 7) * (i + 0.5);
    box(ROOM.w / 7 - 0.05, tall - 1.1, 0.1, wall, x, FLOOR + 1.1 + (tall - 1.1) / 2, -ROOM.d);
    box(ROOM.w / 7 - 0.05, 1.04, 0.14, low, x, FLOOR + 0.54, -ROOM.d);
  }
  for (const s of [-1, 1]) {
    box(0.12, tall, ROOM.d, wall, (s * ROOM.w) / 2, mid, -ROOM.d / 2);
    box(0.18, 1.0, ROOM.d, low, (s * ROOM.w) / 2, FLOOR + 0.5, -ROOM.d / 2);
  }
  // Under the window: a bench with cushions, and the sill.
  box(GLASS.w + 1.6, 0.16, 0.5, steel, 0, GLASS.y0 - 0.12, -0.28);
  // The ceiling's lamps, and the beam they are in.
  for (const x of [-4.2, 4.2]) box(2.6, 0.05, 0.22, warm, x, CEILING - 0.05, -4.2);
  for (const z of [-2.2, -6.2]) box(ROOM.w, 0.16, 0.24, low, 0, CEILING - 0.06, z);
  // The table, its lamp, four mugs and the chairs.
  f.add(new THREE.CylinderGeometry(TABLE.r, TABLE.r, 0.06, 36), wood, 0, FLOOR + 0.74, TABLE.z);
  f.add(new THREE.CylinderGeometry(TABLE.r + 0.02, TABLE.r + 0.02, 0.025, 36), steel, 0, FLOOR + 0.7, TABLE.z);
  f.add(new THREE.CylinderGeometry(0.09, 0.16, 0.7, 16), dark, 0, FLOOR + 0.35, TABLE.z);
  f.add(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 24), dark, 0, FLOOR + 0.02, TABLE.z);
  f.add(new THREE.CylinderGeometry(0.12, 0.42, 0.26, 28, 1, true), made(0x6b3a22, 0.6), 0, FLOOR + 2.16, TABLE.z);
  f.add(new THREE.CylinderGeometry(0.36, 0.36, 0.02, 24), warm, 0, FLOOR + 2.06, TABLE.z);
  f.add(new THREE.CylinderGeometry(0.012, 0.012, CEILING - FLOOR - 2.28, 6), dark, 0, (CEILING + FLOOR + 2.28) / 2, TABLE.z);
  for (const a of [0.5, 1.95, 3.35, 4.75]) {
    const x = Math.sin(a) * (TABLE.r + 0.32);
    const z = TABLE.z + Math.cos(a) * (TABLE.r + 0.32);
    f.add(new THREE.CylinderGeometry(0.21, 0.19, 0.07, 18), cloth, x, FLOOR + 0.445, z);
    f.add(new THREE.CylinderGeometry(0.04, 0.05, 0.4, 10), steel, x, FLOOR + 0.21, z);
    f.add(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 12), a > 3 && a < 4 ? steel : amber, Math.sin(a + 0.3) * 0.6, FLOOR + 0.82, TABLE.z + Math.cos(a + 0.3) * 0.6);
  }
  // The galley along the back: a counter, a machine with somebody's tape on it, cups; and shelves over it.
  box(5.0, 0.92, 0.66, low, 2.9, FLOOR + 0.46, -ROOM.d + 0.45);
  box(5.1, 0.05, 0.72, wood, 2.9, FLOOR + 0.95, -ROOM.d + 0.45);
  box(0.5, 0.56, 0.42, dark, 1.4, FLOOR + 1.26, -ROOM.d + 0.42);
  box(0.52, 0.07, 0.44, amber, 1.4, FLOOR + 1.3, -ROOM.d + 0.42);
  box(0.12, 0.05, 0.02, green, 1.28, FLOOR + 1.46, -ROOM.d + 0.64);
  for (let i = 0; i < 6; i++) f.add(new THREE.CylinderGeometry(0.05, 0.045, 0.12, 12), i % 3 ? steel : cloth, 2.3 + i * 0.22, FLOOR + 1.04, -ROOM.d + 0.36);
  for (const y of [1.75, 2.35]) {
    box(4.4, 0.05, 0.34, wood, 3.0, FLOOR + y, -ROOM.d + 0.26);
    for (let i = 0; i < 9; i++) box(0.16 + (i % 3) * 0.07, 0.2 + ((i * 7) % 5) * 0.035, 0.2, [steel, cloth, low, amber, dark][i % 5], 1.1 + i * 0.45, FLOOR + y + 0.14, -ROOM.d + 0.26);
  }
  // The wall screen, with the thing on it that nobody can sleep for: the phrase, as a wave.
  box(3.1, 1.75, 0.1, dark, -3.1, FLOOR + 1.95, -ROOM.d + 0.12);
  for (let i = 0; i < 80; i++) {
    const step = SIGNAL.STEPS[Math.floor(i / 5) % SIGNAL.STEPS.length] === '1' ? 1 : 0.22;
    const h = 0.06 + 0.92 * step * Math.abs(Math.sin(i * 1.7) * 0.7 + Math.sin(i * 0.63) * 0.3) * Math.sin((((i % 5) + 0.6) / 5.4) * Math.PI);
    box(0.02, h, 0.02, green, -4.44 + i * 0.0342, FLOOR + 1.95, -ROOM.d + 0.185);
  }
  return f.geometry();
}

/** The window's own frame: a heavy surround standing out from the hull, two bars, and plates fairing it in. */
function buildFrame(): THREE.BufferGeometry {
  const y = new Yard();
  const { w, y0, y1 } = GLASS;
  const mid = (y0 + y1) / 2;
  const h = y1 - y0;
  y.paint(0x8f98a1);
  // Four sides, set in steps back to the hull.
  for (const [out, thick, deep, z] of [[0.16, 0.32, 0.7, -0.1], [0.62, 0.62, 0.5, -0.36], [1.35, 0.9, 0.5, -0.66]] as const) {
    y.box(w + 2 * out + thick, thick, deep, 0, y1 + out, z).box(w + 2 * out + thick, thick, deep, 0, y0 - out, z);
    y.box(thick, h + 2 * out, deep, w / 2 + out, mid, z).box(thick, h + 2 * out, deep, -w / 2 - out, mid, z);
    y.paint(z < -0.3 ? 0x474d53 : 0x737c86);
  }
  y.paint(0x2c3238);
  for (const x of [-w / 6, w / 6]) y.box(0.1, h, 0.16, x, mid, -0.02);
  // Bolts, and a lamp at each end.
  y.paint(0x474d53);
  for (let i = 0; i <= 12; i++) for (const side of [y1 + 0.17, y0 - 0.17]) y.box(0.09, 0.09, 0.05, -w / 2 + (w / 12) * i, side, 0.27);
  y.paint(0xbfe0ff, 1);
  for (const s of [-1, 1]) y.box(0.08, 0.9, 0.05, s * (w / 2 + 0.66), mid, -0.08);
  return y.build();
}
