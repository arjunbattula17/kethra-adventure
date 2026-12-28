import * as THREE from 'three';
import { AUTO_DOOR } from '../../content/tuning';
import { ease } from '../../motion';
import { Fused, chamferBox, fusedMaterial } from './fittings';
import { AUTO_IDS, DOOR, portal } from './shipLayout';
import type { AutoId, Portal, ZoneId } from './shipLayout';
import { Through } from './doorway';
import type { ShipKit } from './zoneKit';

/**
 * The doors of the rooms nobody has to visit (DECISIONS D-58): two leaves that part into the wall as a
 * player walks up, and close behind them. They run on the ship's power, so in the blackout they stay
 * shut and dark, and no prompt or lamp says otherwise. Until its door moves a room is not drawn at
 * all (zoneSight.ts asks `openness`), which is what lets the ship have eight more of them.
 *
 * Every leaf in the ship is one shape drawn by one instanced mesh, holding only the leaves that can be
 * seen: a door costs a hallway nothing it did not already pay. The frame, the threshold and the name
 * over each side belong to the zone on that side (doorway.ts, buildAutoFrame).
 */
export interface AutoDoor {
  id: AutoId;
  portal: Portal;
  /** 0 shut, 1 open. */
  slide: number;
  /** Which way it is going, or would go. */
  opening: boolean;
  /** Blocks the doorway until the leaves are most of the way into the wall. */
  collider: THREE.Box3;
  closedBox: THREE.Box3;
}

/** What a door needs of the player: where they stand, and whether they are in the way of a shut door. */
interface Walker {
  rig: THREE.Object3D;
  overlaps(box: THREE.Box3): boolean;
}

/**
 * Someone else a door parts for: ORION's walking frame (ship/orion). It is no obstacle to the player and
 * stands about near them, so a door minds it only when it means to come through (`through`) or is in the
 * doorway: one that opened for it merely being near would show, and draw, the room behind for nothing.
 */
export interface DoorGuest {
  x: number;
  z: number;
  through(id: AutoId): boolean;
}
/** Metres from the wall within which the guest is in the doorway, and the door waits for it to be clear: less than it ever stands about from one. */
const IN_DOORWAY = 0.85;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _one = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

export class AutoDoors {
  readonly mesh: THREE.InstancedMesh;
  readonly doors: AutoDoor[];
  /** Heard as a door starts to open or shut (audio/shipSounds.ts): the ship's own scene sets it. */
  onMove: ((door: AutoDoor, opening: boolean) => void) | null = null;
  /** ORION's walking frame, while it is aboard. */
  guest: DoorGuest | null = null;
  /** Doors that a scene holds open, power or none. */
  readonly held = new Set<AutoId>();
  private readonly byId = new Map<string, AutoDoor>();
  private readonly places = new Map<AutoId, { th: Through; turn: [THREE.Quaternion, THREE.Quaternion] }>();
  private readonly glow: { value: number };
  private lamps = 1;
  private live = false;
  private circuit = false;
  private drawn = '';

  constructor(kit: ShipKit, colliders: THREE.Box3[]) {
    const { material, glow } = fusedMaterial();
    material.name = 'auto-door';
    this.glow = glow;
    this.mesh = new THREE.InstancedMesh(leafShape(kit), material, AUTO_IDS.length * 2);
    this.mesh.name = 'auto-doors';
    // It holds only what is in view, wherever in the ship that is.
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    kit.noMerge.add(this.mesh);
    // Its strips are lit from here, by the ship's lamps and the door circuit both.
    kit.animated.add(material);
    kit.ownLight.add(material);
    kit.withLamps.push((level) => {
      this.lamps = level;
      this.light();
    });
    this.doors = AUTO_IDS.map((id) => {
      const p = portal(id);
      const th = new Through(p);
      const closedBox = th.aabb(-p.width / 2, p.width / 2, 0, p.height, -0.2, 0.2);
      const door: AutoDoor = { id, portal: p, slide: 0, opening: false, collider: closedBox.clone(), closedBox };
      colliders.push(door.collider);
      this.byId.set(id, door);
      // The leaf is built running out along +X from the doorway's middle: one as it is, one turned about.
      const yaw = p.axis === 'z' ? 0 : -Math.PI / 2;
      this.places.set(id, { th, turn: [new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Quaternion().setFromAxisAngle(UP, yaw + Math.PI)] });
      return door;
    });
  }

  /** Whether the ship has power to open them. Without it they shut, unless someone is in the way. */
  setPower(on: boolean): void {
    this.live = on;
    this.light();
  }

  /** The door locks' circuit alone, joined on the power board before the lights are back (relink/shipLive.ts): their strips light. */
  setCircuit(on: boolean): void {
    this.circuit = on;
    this.light();
  }

  private light(): void {
    this.glow.value = this.live ? this.lamps : this.circuit ? 0.6 : 0;
  }

  /** How far open a door is, 0 to 1; 0 for anything that is not one of these. */
  openness(id: string): number {
    return this.byId.get(id)?.slide ?? 0;
  }

  /** How far someone is from a door: from the wall, and more than that to one side of the opening. */
  private away({ axis, at, centre, width }: Portal, x: number, z: number): number {
    const out = Math.abs(axis === 'z' ? z - at : x - at);
    const aside = Math.max(0, Math.abs(axis === 'z' ? x - centre : z - centre) - width / 2);
    return Math.hypot(out, aside * AUTO_DOOR.ASIDE);
  }

  update(dt: number, player: Walker): void {
    const { x, z } = player.rig.position;
    const { guest } = this;
    for (const d of this.doors) {
      const reach = d.opening ? AUTO_DOOR.SHUT_BEYOND : AUTO_DOOR.OPEN_WITHIN;
      let open = this.away(d.portal, x, z) < reach;
      if (!open && guest) {
        const from = this.away(d.portal, guest.x, guest.z);
        open = from < IN_DOORWAY || (from < reach && guest.through(d.id));
      }
      const go = this.held.has(d.id) || (this.live && open) || (d.slide > 0 && player.overlaps(d.closedBox));
      if (go !== d.opening) {
        d.opening = go;
        this.onMove?.(d, go);
      }
      const to = go ? 1 : 0;
      if (d.slide === to) continue;
      d.slide = THREE.MathUtils.clamp(d.slide + (go ? dt : -dt) / AUTO_DOOR.SECONDS, 0, 1);
      if (d.slide > 0.55) d.collider.makeEmpty();
      else if (!player.overlaps(d.closedBox)) d.collider.copy(d.closedBox);
    }
  }

  /** Places the leaves of the doors that have a zone in view on either side (null: all of them). */
  show(seen: ReadonlySet<ZoneId> | null): void {
    let key = '';
    let n = 0;
    for (const d of this.doors) if (!seen || seen.has(d.portal.low!) || seen.has(d.portal.high!)) key += `${d.id}${d.slide.toFixed(3)}`;
    if (key === this.drawn) return;
    this.drawn = key;
    for (const d of this.doors) {
      if (seen && !seen.has(d.portal.low!) && !seen.has(d.portal.high!)) continue;
      const { th, turn } = this.places.get(d.id)!;
      const go = ease.standard(d.slide) * (d.portal.width / 2);
      for (const side of [0, 1]) {
        _q.copy(turn[side]);
        this.mesh.setMatrixAt(n++, _m.compose(th.at(side ? -go : go, 0, 0), _q, _one));
      }
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/**
 * One leaf, from the doorway's middle outward along +X, the same on both faces: a coated steel slab with
 * a pressed lower panel, a bright rail across it, a slot of dark glass, a grip, and a strip of light
 * down its meeting edge. All of it within the wall's own thickness, which it slides into.
 */
function leafShape(kit: ShipKit): THREE.BufferGeometry {
  const { f } = kit;
  const W = DOOR.width / 2;
  const H = DOOR.height;
  const a = new Fused();
  a.add(chamferBox(W - 0.012, H - 0.012, 0.07, 0.012), kit.leaf, W / 2 + 0.006, H / 2, 0);
  // The seal where the two leaves meet, and the one along the top, let into the header: while the door is shut
  // the room behind is not drawn, and what is outside the ship showed over the leaf.
  a.add(new THREE.BoxGeometry(0.012, H - 0.03, 0.05), f.rubber, 0.006, H / 2, 0);
  a.add(new THREE.BoxGeometry(W, 0.024, 0.05), f.rubber, W / 2, H - 0.002, 0);
  for (const s of [-1, 1]) {
    const face = s * 0.035;
    a.add(chamferBox(W - 0.26, 0.92, 0.014, 0.006), f.greyDark, W / 2 + 0.02, 0.62, face + s * 0.004);
    a.add(chamferBox(W - 0.38, 0.78, 0.012, 0.005), kit.leaf, W / 2 + 0.02, 0.62, face + s * 0.009);
    a.add(chamferBox(W - 0.1, 0.055, 0.022, 0.006), f.bright, W / 2 + 0.02, 1.2, face + s * 0.006);
    a.add(new THREE.BoxGeometry(W - 0.1, 0.02, 0.01), f.amber, W / 2 + 0.02, 1.155, face + s * 0.004);
    // The slot, in a frame.
    a.add(chamferBox(0.2, 0.82, 0.016, 0.006), f.steelDark, 0.52, 1.85, face + s * 0.004);
    a.add(new THREE.BoxGeometry(0.13, 0.74, 0.006), f.black, 0.52, 1.85, face + s * 0.012);
    // The grip, to haul it by hand.
    a.add(chamferBox(0.03, 0.3, 0.02, 0.006), f.bright, 0.16, 1.5, face + s * 0.012);
    a.add(new THREE.BoxGeometry(0.02, H - 0.5, 0.008), f.ledCyan, 0.055, H / 2 + 0.02, face + s * 0.002);
  }
  return a.geometry();
}
