import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COFFEE, ROUND_TABLE, TABLE_SEATS, WALL_SCREEN, tableSeat } from '../interior/shipLayout';
import type { TableSeat } from '../interior/shipLayout';
import { block, box3 } from '../interior/zoneKit';
import type { ZoneBuild } from '../interior/zoneKit';
import { Fused, chamferBox, fusedMaterial, paintedLight } from '../interior/fittings';
import { drumOf, mug, slab } from '../interior/furniture';
import { SKIN } from '../interior/zoneShell';
import { LivePicture, swivelChair } from './rooms/common';
import { buildCoffeeMachine } from './coffeeMachine';
import type { CoffeeMachine } from './coffeeMachine';
import { SIGNAL } from '../../content/tuning';
import { STRINGS, t } from '../../content/strings';
import { motion } from '../../motion';

/**
 * Where the crew sits in the Commons (DECISIONS D-64): a round table under a lamp of its own with a chair
 * for each of them, and across the room from it the big screen on the starboard wall. The prologue is spent
 * here and the epilogue comes back to it, so what is on the table, and whether the chairs still stand, is
 * the story's to say.
 */
export type WallMode = 'signal' | 'drill' | 'fault' | 'status' | 'names' | 'dark';
/** The table as the crew sat at it, as they left it, and as they come back to it. */
export type TableState = 'evening' | 'left' | 'home';

export interface CrewTable {
  set(state: TableState): void;
  /** What the wall screen shows; and its middle, for somebody to look at. */
  wall(mode: WallMode): void;
  readonly screen: THREE.Vector3;
  /** The player's mug under the coffee machine's spout: there to be taken, and rattling, 0 to 1. */
  mug(there: boolean, rattle?: number): void;
  /** The mug wherever a hand has it, or gravity (its foot, and how it is turned); null puts it back under the spout. */
  held(at: THREE.Vector3 | null, turn?: THREE.Euler): void;
  readonly coffee: CoffeeMachine;
  /** The spill, and the mug that made it. */
  spill(on: boolean): void;
  /** The lamp over the table: 0 off, 1 as it hangs. */
  lamp(k: number): void;
  /** Its breaker has gone: no light from it, whatever it is set to. */
  dark(on: boolean): void;
  /** Whether the player is where any of it can be made out: from the Watch Room it is thirty metres off, through two doorways. */
  near(on: boolean): void;
}

const CHAIRS = Object.keys(TABLE_SEATS) as TableSeat[];
/** The wall screen's canvas. */
const SHEET = { w: 740, h: 344 } as const;

export function buildCrewTable(z: ZoneBuild): CrewTable {
  const { kit, group, colliders } = z;
  const { f, s } = kit;
  const T = ROUND_TABLE;

  // ---- the table: a heavy top on one leg, an amber line round its edge, rings where mugs have stood.
  drumOf(group, T.radius, 0.045, f.composite, T.x, 0.735, T.z, 44);
  drumOf(group, T.radius + 0.012, 0.022, f.steelDark, T.x, 0.742, T.z, 44);
  drumOf(group, T.radius - 0.02, 0.006, f.compositeDark, T.x, 0.7605, T.z, 44);
  drumOf(group, T.radius - 0.05, 0.007, f.composite, T.x, 0.7615, T.z, 44);
  drumOf(group, 0.07, 0.7, f.steelDark, T.x, 0.37, T.z, 16);
  drumOf(group, 0.14, 0.06, f.steel, T.x, 0.7, T.z, 20);
  drumOf(group, 0.42, 0.035, f.steelDark, T.x, 0.018, T.z, 32, 0.36);
  colliders.push(box3(T.x - 0.62, 0, T.z - 0.62, T.x + 0.62, 0.8, T.z + 0.62));

  // ---- the chairs: each is turned a little from square, and two are where they were left. They are one mesh with
  // what is on the table, one for each way the story has them.
  const chairParts: [THREE.BufferGeometry, THREE.MeshStandardMaterial][] = [];
  const chair = swivelChair(kit, f.clothBlue);
  chair.updateMatrixWorld(true);
  chair.traverse((o) => {
    const part = o as THREE.Mesh;
    if (!part.isMesh) return;
    chairParts.push([part.geometry.clone().applyMatrix4(part.matrixWorld), part.material as THREE.MeshStandardMaterial]);
    part.geometry.dispose();
  });
  const chairBoxes = CHAIRS.map(() => new THREE.Box3());
  colliders.push(...chairBoxes);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const spot = new THREE.Vector3();
  // A little lower than the ship's desk chairs: feet flat on the deck.
  const low = new THREE.Vector3(1, 0.86, 1);
  /** Left in a hurry: pushed back, one on its side, one half round. */
  const fell = (who: TableSeat, state: TableState) => state === 'left' && who === 'mbeki';
  /** Puts where a chair is, and how it stands, in `m` and `spot`. */
  const chairAt = (who: TableSeat, state: TableState): THREE.Matrix4 => {
    const at = tableSeat(who);
    const left = state === 'left';
    const away = left ? { player: 0.42, mbeki: 0.5, quill: 0.24, carrow: 0.1 }[who] : 0;
    const a = TABLE_SEATS[who];
    spot.set(at.x + Math.cos(a) * away, fell(who, state) ? 0.3 : 0, at.z + Math.sin(a) * away);
    const turn = left ? { player: 0.7, mbeki: -0.4, quill: -1.1, carrow: 0.3 }[who] : { player: 0.25, mbeki: 0.05, quill: -0.06, carrow: 0.12 }[who];
    q.setFromEuler(new THREE.Euler(0, at.yaw + turn, fell(who, state) ? Math.PI / 2 - 0.06 : 0, 'YXZ'));
    return m.compose(spot, q, low);
  };

  // ---- what is on it: three mugs, a tablet, a pack of cards, tape.
  const things = (state: TableState, spilt: boolean): THREE.BufferGeometry => {
    const home = state === 'home';
    const a = new Fused();
    lampIn(a);
    if (spilt) stainIn(a);
    for (const who of CHAIRS) {
      chairAt(who, state).premultiply(new THREE.Matrix4().makeTranslation(-T.x, 0, -T.z));
      for (const [geo, mat] of chairParts) a.add(geo.clone().applyMatrix4(m), mat);
    }
    const cup = (x: number, zz: number, mat: THREE.MeshStandardMaterial, turn: number) => {
      const g = mug(mat);
      g.updateMatrixWorld(true);
      g.traverse((o) => {
        const part = o as THREE.Mesh;
        if (part.isMesh) a.add(part.geometry.clone().applyMatrix4(part.matrixWorld), mat, x, 0.765, zz, 0, turn);
      });
      a.add(new THREE.CylinderGeometry(0.038, 0.038, 0.002, 12), f.black, x, 0.765 + 0.086, zz);
    };
    cup(0.32, -0.38, f.ceramic, 0.6);
    cup(-0.34, -0.4, f.teal, 2.2);
    cup(0.36, 0.3, f.clothBlue, 4);
    if (home) cup(-0.4, 0.22, f.clothSand, 1);
    a.add(new THREE.TorusGeometry(0.043, 0.0045, 5, 18), f.amber, 0.36, 0.81, 0.3, Math.PI / 2);
    a.add(chamferBox(0.2, 0.012, 0.14, 0.004), f.black, -0.05, 0.771, -0.34, 0, 0.5);
    a.add(new THREE.BoxGeometry(0.17, 0.002, 0.11), f.ledCyan, -0.05, 0.778, -0.34, 0, 0.5);
    for (let i = 0; i < 7; i++) a.add(new THREE.BoxGeometry(0.062, 0.0012, 0.09), i % 3 ? f.clothSand : f.clothRust, 0.02 + i * 0.013, 0.7665 + i * 0.0013, 0.08 + i * 0.006, 0, 0.35 + i * 0.16);
    a.add(new THREE.TorusGeometry(0.036, 0.013, 7, 18), f.amber, 0.2, 0.778, 0.12, Math.PI / 2);
    return a.geometry();
  };
  // ---- the lamp over it, on a long cable from the roof, low enough to make a room of its own of it.
  const drop = 2.35;
  block(group, new THREE.CylinderGeometry(0.008, 0.008, z.zone.height - drop - 0.2, 6), f.black, T.x, (z.zone.height + drop + 0.2) / 2, T.z);
  drumOf(group, 0.05, 0.12, f.steelDark, T.x, drop + 0.2, T.z, 14);
  block(group, new THREE.CylinderGeometry(0.07, 0.34, 0.2, 32, 1, true), f.amber, T.x, drop + 0.07, T.z);
  /** The bulb, and the shade's inside: turned to be seen from under it. */
  const lampIn = (a: Fused) => {
    const inside = new THREE.CylinderGeometry(0.33, 0.066, 0.196, 32, 1, true).rotateX(Math.PI).scale(-1, 1, 1);
    const normal = inside.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
    a.add(inside, f.enamel, 0, drop + 0.07, 0).add(new THREE.SphereGeometry(0.075, 16, 10), f.lensWarm, 0, drop + 0.05, 0);
  };
  // What it throws on the table and the deck, and what the wall screen does: one mesh, put away with the table.
  const thrown = (w: number, h: number, colour: number, strength: number, x: number, zz: number, y: number) => {
    const flat = paintedLight(s, 'pool', w, h, colour, strength);
    return flat.geometry.rotateX(-Math.PI / 2).translate(x, y, zz);
  };
  const fixture = { zone: z.zone.id, x: T.x, y: drop - 0.62, z: T.z, color: 0xffc890, intensity: 6.4, distance: 9, keep: 5 };
  // And one before the coffee machine, for the nights somebody is up and at it.
  const coffee = buildCoffeeMachine(z);
  const counter = { zone: z.zone.id, x: COFFEE.x - 0.15, y: 2.3, z: COFFEE.z - 1.0, color: 0xffbd78, intensity: 0, distance: 6.5, keep: 4 };
  kit.fixtures.push(fixture, counter);

  // ---- the player's mug, under the machine's spout; and where it ends.
  const own = new Fused();
  const cup = mug(f.clothSand);
  cup.updateMatrixWorld(true);
  cup.traverse((o) => {
    const part = o as THREE.Mesh;
    if (part.isMesh) own.add(part.geometry.clone().applyMatrix4(part.matrixWorld), f.clothSand);
  });
  own.add(new THREE.CylinderGeometry(0.038, 0.038, 0.002, 12), f.black, 0, 0.086, 0);
  const { material: lit, glow } = fusedMaterial();
  const ownMug = new THREE.Mesh(own.geometry(), lit);
  ownMug.name = 'own-mug';
  ownMug.position.set(COFFEE.x, COFFEE.y, COFFEE.z);
  const steam = paintedLight(s, 'halo', 0.16, 0.34, 0xffe6c8, 0.24);
  steam.name = 'mug-steam';
  steam.position.set(COFFEE.x, COFFEE.y + 0.24, COFFEE.z);
  steam.rotation.y = Math.PI;
  const wet = new THREE.MeshStandardMaterial({ color: 0x1a0f08, roughness: 0.16, metalness: 0 });
  /** The coffee on the deck, from the table's own middle. */
  const stainIn = (a: Fused) => {
    const [ox, oz] = [COFFEE.spill.x - T.x, COFFEE.spill.z - T.z];
    a.add(new THREE.CircleGeometry(0.27, 26), wet, ox, 0.01, oz, -Math.PI / 2);
    for (const [x, zz, r] of [[0.24, 0.12, 0.13], [-0.2, 0.2, 0.1], [0.34, -0.12, 0.05], [-0.33, 0.02, 0.06], [0.1, 0.36, 0.045]] as const) a.add(new THREE.CircleGeometry(r, 16), wet, ox + x, 0.0102, oz + zz, -Math.PI / 2);
    // Trodden out of it, toward the bow: whose feet they were is SWEEP-3's to tell.
    for (let i = 0; i < 5; i++) a.add(new THREE.CircleGeometry(0.05, 12).scale(0.8, 2.1, 1), wet, ox - 0.3 - i * 0.42 + (i % 2 ? 0.09 : -0.09), 0.0104, oz - 0.35 - i * 0.62, -Math.PI / 2, 0, -0.6);
    const fallen = mug(f.clothSand);
    fallen.updateMatrixWorld(true);
    fallen.traverse((o) => {
      const part = o as THREE.Mesh;
      if (part.isMesh) a.add(part.geometry.clone().applyMatrix4(part.matrixWorld), f.clothSand, ox + 0.42, 0.043, oz + 0.24, Math.PI / 2, 0, 0.8);
    });
  };

  // ---- the table and all of that: whole, with the coffee gone over, left in a hurry, and at the end.
  const setOut = { evening: things('evening', false), struck: things('evening', true), left: things('left', true), home: things('home', false) };
  for (const [geo] of chairParts) geo.dispose();
  const table = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(setOut.left, lit);
  table.name = 'table-things';
  table.position.set(T.x, 0, T.z);
  const face = z.zone.x1 - SKIN;
  const light = new THREE.Mesh(mergeGeometries([thrown(5.2, 5.2, 0xffc98a, 0.5, T.x, T.z, 0.02), thrown(1.9, 1.9, 0xffd9a4, 0.3, T.x, T.z, 0.7665), thrown(4.4, 3, 0x6fd8c4, 0.2, face - 1.5, WALL_SCREEN.z, 0.019)], false)!, s.lightMat);
  light.name = 'table-light';
  light.renderOrder = 2;

  for (const mesh of [table, light, ownMug]) {
    group.add(mesh);
    kit.noMerge.add(mesh);
  }
  group.add(steam);
  kit.noMerge.add(steam);
  kit.animated.add(lit);

  // ---- the wall screen, in a frame that was meant for a bigger one.
  const W = WALL_SCREEN;
  const frame = new THREE.Group();
  frame.position.set(face, W.y, W.z);
  frame.rotation.y = -Math.PI / 2;
  group.add(frame);
  slab(frame, W.w + 0.26, W.h + 0.26, 0.1, f.steelDark, 0, 0, 0.05, 0.03);
  slab(frame, W.w + 0.1, W.h + 0.1, 0.03, f.black, 0, 0, 0.105, 0.012);
  for (const side of [-1, 1]) slab(frame, 0.05, W.h + 0.3, 0.13, f.amber, side * (W.w / 2 + 0.16), 0, 0.055, 0.01);
  slab(frame, W.w + 0.36, 0.06, 0.16, f.steel, 0, -W.h / 2 - 0.17, 0.07, 0.014);
  const wall = wallPainter();
  const live = new LivePicture(z, SHEET.w, SHEET.h, 12, wall.paint);
  live.material.name = 'wall-screen';
  live.quad(frame, W.w, W.h, 0, 0, SHEET.w, SHEET.h).position.set(0, 0, 0.123);
  const picture = live.finish();

  // ---- as the story has them.
  let now: TableState = 'left';
  let gone = true;
  const lay = (state: TableState) => {
    now = state;
    const next = setOut[state === 'evening' && gone ? 'struck' : state];
    // The one put away comes off the graphics card, and goes back on it if it is wanted again.
    if (next !== table.geometry) table.geometry.dispose();
    table.geometry = next;
    CHAIRS.forEach((who, i) => {
      chairAt(who, state);
      const { x, z: zz } = spot;
      const down = fell(who, state);
      const r = down ? 0.42 : 0.26;
      chairBoxes[i].copy(box3(x - r, 0, zz - r, x + r, down ? 0.55 : 0.95, zz + r));
    });
  };

  let there = false;
  let rattle = 0;
  let inHand = false;
  /** Its breaker: whether it has gone, and how bright the lamp would be otherwise. */
  let out = false;
  let hung = 1;
  z.ticks.push((_dt, elapsed) => {
    if (!there || inHand) return;
    const shake = motion.reduced ? 0 : rattle;
    ownMug.rotation.set(Math.sin(elapsed * 61) * 0.035 * shake, Math.sin(elapsed * 43) * 0.09 * shake, Math.sin(elapsed * 53 + 1) * 0.035 * shake);
    ownMug.position.set(COFFEE.x + Math.sin(elapsed * 37) * 0.004 * shake, COFFEE.y + Math.abs(Math.sin(elapsed * 47)) * 0.004 * shake, COFFEE.z - 0.05 * shake);
    steam.scale.set(1 + 0.12 * Math.sin(elapsed * 1.7), 1 + 0.1 * Math.sin(elapsed * 1.1 + 1), 1);
  });

  const crewTable: CrewTable = {
    set(state) {
      lay(state);
    },
    wall: (mode) => wall.set(mode),
    screen: new THREE.Vector3(face - 0.1, W.y, W.z),
    mug(on, r = 0) {
      there = on;
      rattle = r;
      ownMug.visible = on;
      steam.visible = on;
      if (!on) inHand = false;
    },
    held(at, turn) {
      inHand = at !== null;
      steam.visible = there && !inHand;
      if (!at) return;
      ownMug.position.copy(at);
      if (turn) ownMug.rotation.copy(turn);
    },
    coffee,
    spill(on) {
      gone = on;
      lay(now);
    },
    dark(on) {
      out = on;
      this.lamp(hung);
    },
    lamp(level) {
      hung = level;
      const k = out ? 0 : level;
      glow.value = Math.min(1, k) * 0.55;
      fixture.intensity = 6.4 * k;
      const evening = k > 1;
      counter.intensity = evening ? 7.5 * k : 0;
      coffee.warm(evening);
    },
    near(on) {
      table.visible = light.visible = picture.visible = on;
    },
  };
  crewTable.set('left');
  crewTable.mug(false);
  crewTable.spill(true);
  return crewTable;
}

const INK = '#5cd1b0';
/** The signal's groups, long and short (SIGNAL), as a wave at `x` steps along it: what every screen aboard shows as it surges. */
export function signalAt(x: number): number {
  const n = SIGNAL.STEPS.length;
  const i = Math.floor(x);
  const on = SIGNAL.STEPS[((i % n) + n) % n] === '1';
  const k = x - i;
  return (on ? Math.sin(x * 9.4) * Math.sin(k * Math.PI) ** 0.5 : Math.sin(x * 3.1) * 0.1) * (0.82 + 0.18 * Math.sin(x * 0.37));
}

/** Three hundred names, given and family, no two the same: the same three hundred every time. */
export function threeHundred(): string[] {
  const given = STRINGS['names.given'].split(' ');
  const family = STRINGS['names.family'].split(' ');
  const out: string[] = ['TEO'];
  for (let i = 0; out.length < 299; i++) {
    const g = given[(i * 7 + Math.floor(i / given.length)) % given.length];
    const l = family[(i * 13 + Math.floor(i / family.length) * 5) % family.length];
    const name = `${g} ${l}`.toUpperCase();
    if (!out.includes(name)) out.push(name);
  }
  out.push('ODILE BRASK');
  return out;
}

function wallPainter(): { paint: (g: CanvasRenderingContext2D, seconds: number) => void; set: (mode: WallMode) => void } {
  let mode: WallMode = 'status';
  let since = 0;
  let from = 0;
  let last = 0;
  let names: string[] | null = null;
  const { w, h } = SHEET;
  const font = (px: number) => `700 ${px}px Rajdhani, sans-serif`;
  const wave = (g: CanvasRenderingContext2D, y: number, tall: number, t0: number, speed: number, colour: string, wide = 3) => {
    g.strokeStyle = colour;
    g.lineWidth = wide;
    g.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const v = y - signalAt((x / w) * 13 + t0 * speed) * tall;
      if (x === 0) g.moveTo(x, v);
      else g.lineTo(x, v);
    }
    g.stroke();
  };
  return {
    set(next) {
      if (next === mode) return;
      mode = next;
      from = last;
    },
    paint(g, seconds) {
      last = seconds;
      since = seconds - from;
      const red = mode === 'drill' || mode === 'fault';
      g.fillStyle = mode === 'dark' ? '#020405' : red ? '#170506' : '#03110f';
      g.fillRect(0, 0, w, h);
      if (mode === 'dark') return;
      const ink = red ? '#ff5a4f' : INK;
      g.fillStyle = ink;
      g.globalAlpha = 0.07;
      for (let y = 0; y < h; y += 14) g.fillRect(0, y, w, 1);
      g.globalAlpha = 1;
      g.textBaseline = 'middle';
      if (mode === 'signal') {
        // The signal, and its strength creeping up.
        g.font = font(30);
        g.textAlign = 'left';
        g.fillText(t('commons.wall.signal'), 24, 34);
        g.globalAlpha = 0.25;
        g.fillRect(24, 60, w - 48, 2);
        g.globalAlpha = 1;
        const k = Math.min(1, since / 90);
        wave(g, 166, 52 + 22 * k, seconds, 1.15, ink);
        g.globalAlpha = 0.3;
        wave(g, 166, 40, seconds - 0.4, 1.15, ink, 7);
        g.globalAlpha = 1;
        g.font = font(24);
        g.textAlign = 'left';
        g.fillText(t('commons.wall.strength'), 24, 304);
        const bars = 22;
        const full = Math.round(9 + 9 * k + Math.sin(seconds * 2.2) * 0.8);
        for (let i = 0; i < bars; i++) {
          g.globalAlpha = i < full ? 1 : 0.18;
          g.fillStyle = i < full && i > 15 ? '#d9a441' : ink;
          g.fillRect(150 + i * 19, 288, 13, 30);
        }
        g.globalAlpha = 1;
        g.fillStyle = '#d9a441';
        g.textAlign = 'right';
        g.fillText(t('commons.wall.rising'), w - 24, 304);
      } else if (mode === 'drill') {
        wave(g, 172, 118, seconds, 3.4, ink, 5);
        g.globalAlpha = 0.35;
        wave(g, 172, 128, seconds - 0.12, 3.4, ink, 12);
        g.globalAlpha = 1;
        g.fillStyle = '#170506';
        g.fillRect(w / 2 - 210, 20, 420, 54);
        g.fillStyle = ink;
        g.textAlign = 'center';
        g.font = font(46);
        g.fillText(t('commons.status.drill'), w / 2, 48);
        g.font = font(40);
        g.textAlign = 'right';
        g.fillText('02:09', w - 24, h - 34);
      } else if (mode === 'fault') {
        g.textAlign = 'center';
        g.font = font(58);
        g.fillText(t('commons.status.fault'), w / 2, h / 2);
        g.strokeStyle = ink;
        g.lineWidth = 4;
        g.strokeRect(14, 14, w - 28, h - 28);
      } else if (mode === 'status') {
        g.font = font(30);
        g.textAlign = 'left';
        g.fillText(t('commons.wall.status'), 24, 34);
        g.globalAlpha = 0.25;
        g.fillRect(24, 60, w - 48, 2);
        g.globalAlpha = 0.85;
        wave(g, 176, 20, seconds, 0.4, ink, 2);
        g.globalAlpha = 1;
        g.font = font(24);
        g.fillText(t('commons.wall.signal'), 24, 304);
        g.textAlign = 'right';
        g.fillText(t('commons.status.ok'), w - 24, 304);
      } else {
        // Every name the Anchorage gave them, going home.
        names ??= threeHundred();
        const row = 30;
        const cols = 3;
        const run = Math.max(0, since - 1) * 74;
        const rows = Math.ceil(names.length / cols);
        g.font = font(23);
        g.textAlign = 'left';
        for (let r = 0; r < rows; r++) {
          const y = h + 10 + r * row - run;
          if (y < 58 || y > h + row) continue;
          g.globalAlpha = Math.min(1, (y - 58) / 40, (h + row - y) / 40);
          for (let c = 0; c < cols; c++) {
            const name = names[r * cols + c];
            if (!name) continue;
            g.fillStyle = name === 'TEO' ? '#ffd98a' : '#dff8f0';
            g.fillText(name, 26 + c * 242, y);
          }
        }
        g.globalAlpha = 1;
        g.fillStyle = '#03110f';
        g.fillRect(0, 0, w, 56);
        g.fillStyle = ink;
        g.font = font(28);
        g.fillText(t('commons.wall.names'), 24, 32);
        g.textAlign = 'right';
        g.fillText(`${Math.min(300, Math.max(0, Math.round((run / (rows * row)) * 300)))} / 300`, w - 24, 32);
      }
    },
  };
}
