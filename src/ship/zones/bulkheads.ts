import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { portal, ZONES } from '../interior/shipLayout';
import type { ZoneId } from '../interior/shipLayout';
import { Through } from '../interior/doorway';
import { Fused, chamferBox, fusedMaterial, paintedLight } from '../interior/fittings';
import { slab } from '../interior/furniture';
import { block } from '../interior/zoneKit';
import type { Fixture, ShipKit, ZoneBuild } from '../interior/zoneKit';
import { SKIN } from '../interior/zoneShell';
import { motion } from '../../motion';

/**
 * The emergency bulkheads (the prologue's lockdown, ship/story/lockdown.ts): a shutter of steel slats in the head of
 * every doorway off the Commons, and of the one before the bridge corridor, that rolls down out of its header one slat
 * after another; a beacon over each that spins while it moves and burns steady once it is shut; and the wall panels by
 * the two that ORION tries. For all but two minutes of the game they are up, dark and not drawn.
 *
 * Nothing here has a clock of its own but the beacons: whoever closes them says how far down each is.
 */
export type BulkheadId = 'spine' | 'staffRoom' | 'survey' | 'crewQuarters' | 'watch' | 'electrical' | 'port' | 'aft';
/** The two with a panel ORION tries. */
export type TriedId = 'spine' | 'port';

export interface BulkheadPanel {
  /** The panel, on its wall. */
  at: THREE.Vector3;
  /** Tried, and nothing: it blinks red, and goes on saying no. */
  refuse(): void;
}

export interface Bulkheads {
  /** How far down one is: 0 up and out of sight, 1 on the deck. Low enough, and nobody gets under it. */
  set(id: BulkheadId, down: number): void;
  down(id: BulkheadId): number;
  /** Metres between its foot and the deck. */
  gap(id: BulkheadId): number;
  /** Where it stands, on the deck. */
  at(id: BulkheadId): THREE.Vector3;
  warn(id: BulkheadId, light: 'off' | 'spin' | 'shut'): void;
  panels: Record<TriedId, BulkheadPanel>;
  /** The openings they come down in: each one's collider is empty while there is still a way under it. */
  readonly openings: { portal: string; collider: THREE.Box3 }[];
  /** All of them up, dark and forgotten. */
  clear(): void;
  update(dt: number, eye: { x: number; z: number }): void;
}

/** The doorway each closes, and the side of it people see it from. */
const PLACES: Record<BulkheadId, { portal: string; from: ZoneId }> = {
  spine: { portal: 'spineCorridor', from: 'foreSpine' },
  staffRoom: { portal: 'staffRoom', from: 'commons' },
  survey: { portal: 'survey', from: 'commons' },
  crewQuarters: { portal: 'crewQuarters', from: 'commons' },
  watch: { portal: 'passCommons', from: 'commons' },
  electrical: { portal: 'commonsElec', from: 'commons' },
  port: { portal: 'commonsPort', from: 'commons' },
  aft: { portal: 'commonsAft', from: 'commons' },
};
export const BULKHEAD_IDS = Object.keys(PLACES) as BulkheadId[];

const SLATS = 8;
/** The size the slats are drawn for: a doorway's. */
const WIDE = 3.2;
const TALL = 2.8;
/** With less than this under it, nobody goes under it. */
export const HEADROOM = 1.92;
/** How often a beacon goes round, a second. */
const TURNS = 1.15;
const RED = 0xff4a22;

export function buildBulkheads(zones: Record<Exclude<ZoneId, 'watch'>, ZoneBuild>, kit: ShipKit, colliders: THREE.Box3[]): { bulkheads: Bulkheads; loose: THREE.Object3D[] } {
  const { f, s } = kit;
  const loose: THREE.Object3D[] = [];
  const instanced = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    kit.noMerge.add(mesh);
    loose.push(mesh);
    return mesh;
  };

  // ---- the shutter: a slat with a rib, over and over, and a foot in hazard stripes with a lit edge.
  const { material: steel } = fusedMaterial();
  kit.animated.add(steel);
  const h = TALL / SLATS;
  const slat = new Fused()
    .add(chamferBox(WIDE, h - 0.012, 0.075, 0.01), f.greyDark, 0, h / 2, 0)
    .add(chamferBox(WIDE - 0.08, 0.1, 0.11, 0.02), f.steelDark, 0, h * 0.62, 0)
    .add(new THREE.BoxGeometry(WIDE, 0.012, 0.05), f.black, 0, 0.006, 0)
    .geometry();
  const foot = new Fused().add(chamferBox(WIDE, 0.19, 0.13, 0.02), f.steelDark, 0, 0.095, 0).add(new THREE.BoxGeometry(WIDE, 0.02, 0.1), f.rubber, 0, 0.005, 0);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) foot.add(new THREE.BoxGeometry(0.19, 0.13, 0.004).applyMatrix4(new THREE.Matrix4().makeShear(0.9, 0, 0, 0, 0, 0)), i % 2 ? f.amber : f.black, -1.44 + i * 0.36, 0.09, side * 0.067);
    foot.add(new THREE.BoxGeometry(WIDE - 0.1, 0.016, 0.01), f.ledRed, 0, 0.178, side * 0.067);
  }
  const slats = instanced('bulkheads', slat, steel, BULKHEAD_IDS.length * SLATS);
  const feet = instanced('bulkhead-feet', foot.geometry(), steel, BULKHEAD_IDS.length);

  // ---- the beacon over it: a lamp in a cage, and the two beams it throws round the room.
  const { material: lampMat, glow } = fusedMaterial();
  kit.animated.add(lampMat);
  kit.ownLight.add(lampMat);
  const dome = new Fused()
    .add(new THREE.CylinderGeometry(0.085, 0.1, 0.045, 18), f.steelDark, 0, 0, 0.022, Math.PI / 2)
    .add(new THREE.SphereGeometry(0.068, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.25, 1), f.ledRed, 0, 0, 0.045, Math.PI / 2)
    .add(new THREE.TorusGeometry(0.076, 0.006, 5, 18), f.steelDark, 0, 0, 0.075);
  const domes = instanced('bulkhead-beacons', dome.geometry(), lampMat, BULKHEAD_IDS.length);
  const beamMat = new THREE.MeshBasicMaterial({ map: s.lightMat.map, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true });
  beamMat.name = 'bulkhead-beams';
  kit.ownLight.add(beamMat);
  const LONG = 2.6;
  const ray = (roll: number, back: boolean) =>
    paintedLight(s, 'cone', 0.95, LONG, RED, 0.85).geometry.translate(0, -LONG / 2, 0).rotateZ(Math.PI / 2).rotateX(roll).rotateY(back ? Math.PI : 0);
  const beams = instanced('bulkhead-beams', mergeGeometries([ray(0, false), ray(Math.PI / 2, false), ray(0, true), ray(Math.PI / 2, true)], false)!, beamMat, BULKHEAD_IDS.length);
  beams.renderOrder = 3;

  const turn = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const all = BULKHEAD_IDS.map((id) => {
    const { portal: name, from } = PLACES[id];
    const p = portal(name);
    const th = new Through(p);
    const side = p.low === from ? -1 : 1;
    // A door that slides has its leaves in the middle of the wall: the shutter comes down before them.
    const out = p.kind === 'auto' ? side * 0.19 : 0;
    const collider = new THREE.Box3().makeEmpty();
    colliders.push(collider);
    // Two hallways meeting have no wall over the opening: its beacon is on the wall beside it.
    const lampAt = p.kind === 'wide' ? new THREE.Vector3(ZONES[from].x0 + SKIN + 0.01, 2.75, p.at + side * 0.7) : th.at(0, p.height + 0.36, side * (SKIN + 0.02));
    return {
      p,
      foot: th.at(0, 0, out),
      way: new THREE.Quaternion().setFromAxisAngle(UP, p.axis === 'z' ? 0 : Math.PI / 2),
      shut: p.kind === 'auto' ? th.aabb(-p.width / 2, p.width / 2, 0, p.height, out - 0.12, out + 0.12) : th.aabb(-p.width / 2, p.width / 2, 0, p.height, -0.15, 0.15),
      collider,
      down: 0,
      light: 'off' as 'off' | 'spin' | 'shut',
      lampAt,
      facing: p.kind === 'wide' ? Math.PI / 2 : th.facing(side as 1 | -1),
      out: p.kind === 'wide' ? new THREE.Vector3(1, 0, 0) : th.at(0, 0, side).sub(th.at(0, 0, 0)),
    };
  });
  const of = (id: BulkheadId) => all[BULKHEAD_IDS.indexOf(id)];

  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
  const place = (i: number): void => {
    const b = all[i];
    const { width, height } = b.p;
    const tall = height / SLATS;
    const gap = height * (1 - b.down);
    for (let k = 0; k < SLATS; k++) {
      const y = gap + k * tall;
      // What has not come out of the header yet is not there: the one half out of it is that much shorter.
      const seen = b.down <= 0 ? 0 : Math.min(tall, height - y);
      if (seen <= 0.004) slats.setMatrixAt(i * SLATS + k, nothing);
      else slats.setMatrixAt(i * SLATS + k, m.compose(at.set(b.foot.x, y, b.foot.z), b.way, size.set(width / WIDE, seen / h, 1)));
    }
    if (b.down <= 0) feet.setMatrixAt(i, nothing);
    else feet.setMatrixAt(i, m.compose(at.set(b.foot.x, Math.min(gap, height - 0.02), b.foot.z), b.way, size.set(width / WIDE, 1, 1)));
    slats.instanceMatrix.needsUpdate = feet.instanceMatrix.needsUpdate = true;
    slats.visible = feet.visible = all.some((o) => o.down > 0);
    if (gap < HEADROOM) b.collider.copy(b.shut);
    else b.collider.makeEmpty();
  };
  const light = (i: number): void => {
    const b = all[i];
    turn.setFromAxisAngle(UP, b.facing);
    domes.setMatrixAt(i, b.light === 'off' ? nothing : m.compose(b.lampAt, turn, size.set(1, 1, 1)));
    domes.instanceMatrix.needsUpdate = true;
    domes.visible = all.some((o) => o.light !== 'off');
    beams.visible = all.some((o) => o.light === 'spin');
  };

  // ---- the panels: a keypad and a dark window in the wall by it; tried, a red cross in the window.
  const { material: noMat, glow: no } = fusedMaterial();
  kit.animated.add(noMat);
  kit.ownLight.add(noMat);
  const cross = new Fused();
  for (const a of [-1, 1]) cross.add(chamferBox(0.15, 0.026, 0.006, 0.002), f.ledRed, 0, 0, 0, 0, 0, a * 0.72);
  cross.add(new THREE.BoxGeometry(0.2, 0.012, 0.006), f.ledRed, 0, -0.075, 0);
  const crosses = instanced('panel-crosses', cross.geometry(), noMat, 2);
  crosses.visible = false;
  const saidNo = [false, false];
  let since = 99;
  const flare: Fixture = { zone: 'foreSpine', x: 0, y: 1.5, z: 0, color: 0xff3020, intensity: 0, distance: 5, own: true, cue: true, keep: 4 };
  const panel = (i: number, zone: Exclude<ZoneId, 'watch'>, x: number, z: number, yaw: number): BulkheadPanel => {
    const g = new THREE.Group();
    g.position.set(x, 1.38, z);
    g.rotation.y = yaw;
    zones[zone].group.add(g);
    slab(g, 0.36, 0.52, 0.05, f.steelDark, 0, 0, 0.025, 0.016);
    slab(g, 0.27, 0.23, 0.014, f.black, 0, 0.105, 0.052, 0.006);
    for (let k = 0; k < 9; k++) block(g, new THREE.BoxGeometry(0.058, 0.04, 0.014), f.grey, -0.074 + (k % 3) * 0.074, -0.075 - Math.floor(k / 3) * 0.055, 0.054).castShadow = false;
    slab(g, 0.4, 0.03, 0.06, f.amber, 0, 0.275, 0.03, 0.006);
    const face = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const spot = new THREE.Vector3(x, 1.38, z);
    crosses.setMatrixAt(i, nothing);
    return {
      at: spot.clone().addScaledVector(face, 0.06),
      refuse() {
        turn.setFromAxisAngle(UP, yaw);
        crosses.setMatrixAt(i, m.compose(at.copy(spot).addScaledVector(face, 0.064).setY(1.48), turn, size.set(1, 1, 1)));
        crosses.instanceMatrix.needsUpdate = true;
        crosses.visible = true;
        saidNo[i] = true;
        since = 0;
        Object.assign(flare, { zone, x: x + face.x * 0.7, z: z + face.z * 0.7 });
        if (!kit.fixtures.includes(flare)) kit.fixtures.push(flare);
      },
    };
  };
  const wide = portal('spineCorridor');
  const port = portal('commonsPort');
  const panels: Record<TriedId, BulkheadPanel> = {
    spine: panel(0, 'foreSpine', ZONES.foreSpine.x0 + SKIN, wide.at + 0.95, Math.PI / 2),
    port: panel(1, 'commons', port.at + SKIN, port.centre + port.width / 2 + 0.62, Math.PI / 2),
  };

  // ---- the light the nearest beacon throws as it comes round.
  const sweep: Fixture = { zone: 'commons', x: 0, y: 2.6, z: 0, color: RED, intensity: 0, distance: 9, own: true, cue: true, keep: 3 };
  const lit = (fixture: Fixture, on: boolean): void => {
    const i = kit.fixtures.indexOf(fixture);
    if (on && i < 0) kit.fixtures.push(fixture);
    else if (!on && i >= 0) kit.fixtures.splice(i, 1);
  };

  let angle = 0;
  const bulkheads: Bulkheads = {
    set(id, down) {
      const b = of(id);
      const next = THREE.MathUtils.clamp(down, 0, 1);
      if (next === b.down) return;
      b.down = next;
      place(BULKHEAD_IDS.indexOf(id));
    },
    down: (id) => of(id).down,
    gap: (id) => of(id).p.height * (1 - of(id).down),
    at: (id) => of(id).foot,
    warn(id, next) {
      of(id).light = next;
      light(BULKHEAD_IDS.indexOf(id));
    },
    panels,
    openings: all.map((b) => ({ portal: b.p.id, collider: b.collider })),
    clear() {
      all.forEach((b, i) => {
        b.down = 0;
        b.light = 'off';
        place(i);
        light(i);
      });
      lit(sweep, false);
      lit(flare, false);
      saidNo.fill(false);
      crosses.setMatrixAt(0, nothing);
      crosses.setMatrixAt(1, nothing);
      crosses.instanceMatrix.needsUpdate = true;
      crosses.visible = false;
    },
    update(dt, eye) {
      if (crosses.visible) {
        since += dt;
        // Two hard blinks as it is tried, and then it only stands there.
        const blink = since < 1.2 && !motion.reduced ? (since % 0.4 < 0.22 ? 1.9 : 0.15) : 1;
        no.value = blink;
        flare.intensity = since < 1.2 ? 7 * blink : 2.2;
      }
      if (!domes.visible) return;
      angle += dt * TURNS * Math.PI * 2 * (motion.reduced ? 0.35 : 1);
      glow.value = 1.25;
      let near: (typeof all)[number] | null = null;
      let nearest = Infinity;
      let which = 0;
      all.forEach((b, i) => {
        if (b.light !== 'spin') {
          beams.setMatrixAt(i, nothing);
          return;
        }
        turn.setFromAxisAngle(UP, angle + i * 1.7);
        beams.setMatrixAt(i, m.compose(at.copy(b.lampAt).addScaledVector(b.out, 0.1), turn, size.set(1, 1, 1)));
        const far = Math.hypot(b.lampAt.x - eye.x, b.lampAt.z - eye.z);
        if (far < nearest) [near, nearest, which] = [b, far, i];
      });
      beams.instanceMatrix.needsUpdate = true;
      lit(sweep, near !== null);
      if (!near) return;
      const { lampAt, out } = near as (typeof all)[number];
      // Brightest as a beam comes round into the room: twice a turn.
      const toward = Math.abs(Math.cos(angle + which * 1.7) * out.x - Math.sin(angle + which * 1.7) * out.z);
      Object.assign(sweep, { x: lampAt.x + out.x * 0.9, y: lampAt.y - 0.35, z: lampAt.z + out.z * 0.9, zone: PLACES[BULKHEAD_IDS[which]].from });
      sweep.intensity = 3 + 15 * toward ** 3;
    },
  };
  bulkheads.clear();
  return { bulkheads, loose };
}
