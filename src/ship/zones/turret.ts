import * as THREE from 'three';
import { DOME, SEATS, ZONES } from '../interior/shipLayout';
import { buildShell } from '../interior/zoneShell';
import { aimTarget, block, box3, chair, extinguisher, fuse, glazed, metricBox, place, screen, stencil } from '../interior/zoneKit';
import type { ZoneBuild } from '../interior/zoneKit';
import { buildChevronTexture } from '../interior/wallsTextures';
import { t } from '../../content/strings';
import type { TurretMount } from '../clearance/ClearanceGame';
import { dressTurret } from './dressing';

/**
 * The Turret Bay (DECISIONS D-50, D-64): the debris laser's turret, its seat and its glass bay, looking out
 * to port through a tall dome, in a room with a door at each end. Clearance is played from the seat. Every
 * size comes from shipLayout.ts.
 */
export interface TurretBay {
  mount: TurretMount;
  /** Whether the player is in the bay or a room beside it: from any other the seat and its gun are out of sight. */
  near(on: boolean): void;
  seat: { target: THREE.Object3D; anchor: THREE.Vector3 };
  /** The red DEBRIS PROXIMITY screen beside the seat, pulsing while the debris waits to be cleared. */
  setWarning(on: boolean): void;
}

export const TURRET_KIT_PIECES = ['Prop_Computer', 'Prop_Chest', 'Prop_Crate4', 'Prop_Cable_1', 'Prop_Rail_3'];

export async function buildTurretBay(z: ZoneBuild): Promise<TurretBay> {
  const r = ZONES.turret;
  const seat = SEATS.turret;
  const { kit, group, colliders } = z;
  const { m, dark } = kit;
  const H = r.height;
  await buildShell(z, { cuts: [{ side: 'w', lo: seat.z - DOME.halfMouth, hi: seat.z + DOME.halfMouth }] });

  // The dome: two angled panes and a flat one between them, standing out of the port wall, so the
  // gunner sits in glass. The wall either side of it is the shell's.
  const xc = r.x0 - DOME.depth;
  glazed(z, r.x0, seat.z - DOME.halfMouth, xc, seat.z - DOME.halfCentre, DOME.sill, DOME.top, H);
  glazed(z, xc, seat.z - DOME.halfCentre, xc, seat.z + DOME.halfCentre, DOME.sill, DOME.top, H);
  glazed(z, xc, seat.z + DOME.halfCentre, r.x0, seat.z + DOME.halfMouth, DOME.sill, DOME.top, H);
  await z.kit.pause();
  // The dome's own deck and roof, outside the room's rectangle.
  block(group, metricBox(DOME.depth + 0.3, 0.2, DOME.halfMouth * 2, [2, 2]), m.recess, r.x0 - (DOME.depth + 0.3) / 2, -0.1, seat.z).castShadow = false;
  block(group, metricBox(DOME.depth + 0.3, 0.15, DOME.halfMouth * 2, [2, 2]), m.recess, r.x0 - (DOME.depth + 0.3) / 2, H + 0.075, seat.z);
  // Nobody walks into the dome: the turret's ring fills its mouth.
  colliders.push(box3(xc - 0.3, 0, seat.z - DOME.halfMouth, seat.x - 0.55, H, seat.z + DOME.halfMouth), box3(seat.x - 0.55, 0, seat.z - 0.75, seat.x + 0.6, 1.4, seat.z + 0.75));

  // The turret: a ring let into the deck, and on it the base that turns with the aim, carrying the
  // seat, the two grips and their column. The barrels are outside the glass, on the same pivot.
  block(group, new THREE.CylinderGeometry(1.15, 1.15, 0.03, 40), m.rail, seat.x, 0.015, seat.z).castShadow = false;
  const hazard = new THREE.MeshStandardMaterial({ map: buildChevronTexture(), roughness: 0.7, metalness: 0.1, transparent: true });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.13, 40), hazard);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(seat.x, 0.032, seat.z);
  ring.renderOrder = 1;
  group.add(ring);

  await z.kit.pause();
  // The base's own +Z is straight ahead out of the glass: a quarter turn puts that on -X.
  const AHEAD = -Math.PI / 2;
  const base = new THREE.Group();
  base.name = 'turret-base';
  base.position.set(seat.x, 0, seat.z);
  base.rotation.y = AHEAD;
  group.add(base);
  block(base, new THREE.CylinderGeometry(0.85, 0.9, 0.09, 32), dark, 0, 0.075, 0);
  const seatGroup = chair(kit);
  seatGroup.position.set(0, 0.1, -0.12);
  base.add(seatGroup);
  block(base, metricBox(0.1, 0.72, 0.1, [1, 1]), m.rail, 0, 0.46, 0.5).rotation.x = -0.3;
  block(base, metricBox(0.62, 0.05, 0.06, [1, 1]), m.rail, 0, 0.86, 0.6);
  for (const side of [-1, 1]) block(base, new THREE.CylinderGeometry(0.024, 0.024, 0.2, 10), dark, side * 0.28, 0.95, 0.6);

  // The debris laser: twin barrels on a yoke outside the glass, further out than any pane, so they
  // swing clear of the dome through the whole sweep, and low, so from the seat they sit along the
  // bottom of the view and never under the crosshair. They pitch on their own pivot.
  const gun = new THREE.Group();
  gun.position.set(0, 0.02, 3.0);
  base.add(gun);
  block(gun, metricBox(0.7, 0.3, 0.5, [1, 1]), dark, 0, 0, 0);
  const tip = new THREE.MeshStandardMaterial({ color: 0x2a2118, emissive: 0xd9a441, emissiveIntensity: 1.6, roughness: 0.4 });
  for (const side of [-1, 1]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.9, 12), m.rail);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(side * 0.2, 0, 1.15);
    gun.add(barrel);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.07, 12), tip);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(side * 0.2, 0, 2.1);
    gun.add(cap);
  }
  block(base, metricBox(0.3, 0.16, 2.6, [1, 1]), dark, 0, -0.12, 1.7);
  fuse(gun);
  fuse(base);
  base.traverse((o) => kit.noMerge.add(o));
  kit.ownLight.add(tip);
  kit.animated.add(tip);

  await z.kit.pause();
  // The proximity screen, on a post inboard of the seat, facing the room: red, and pulsing while
  // the debris is still out there.
  const post = new THREE.Group();
  post.position.set(seat.x + 1.2, 0, seat.z + 1.55);
  post.rotation.y = Math.PI / 2 + 0.5;
  group.add(post);
  block(post, metricBox(0.08, 1.25, 0.08, [1, 1]), m.rail, 0, 0.625, 0);
  block(post, metricBox(0.66, 0.44, 0.06, [1, 1]), dark, 0, 1.45, 0);
  const warn = screen(
    z,
    post,
    0.58,
    0.36,
    (g, w, h) => {
      g.fillStyle = '#1a0406';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ff3b30';
      g.lineWidth = 6;
      g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = '#ff3b30';
      g.font = '700 54px Rajdhani, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t('clearance.proximity').toUpperCase(), w / 2, h * 0.36);
      g.beginPath();
      g.arc(w / 2, h * 0.98, h * 0.42, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
      for (const [a, d] of [[1.3, 0.3], [1.52, 0.36], [1.7, 0.26]]) g.fillRect(w / 2 + Math.cos(Math.PI * a) * h * d - 5, h * 0.98 + Math.sin(Math.PI * a) * h * d - 5, 10, 10);
    },
    { live: true },
  );
  warn.mesh.position.set(0, 1.45, 0.034);
  warn.mesh.name = 'proximity-screen';
  colliders.push(box3(seat.x + 1.0, 0, seat.z + 1.35, seat.x + 1.4, 1.7, seat.z + 1.75));
  let warning = false;
  z.ticks.push((_dt, elapsed) => {
    if (warning) warn.material.emissiveIntensity = 0.75 + 0.35 * Math.sin(elapsed * 4.2);
  });

  await z.kit.pause();
  // Dressing: a wall computer, a chest and a crate, cables on the deck, rails either side of the
  // ring, signs.
  await Promise.all([
    place(group, 'Prop_Computer', r.x1 - 0.42, 0, r.z0 + 2.2, -Math.PI / 2),
    place(group, 'Prop_Chest', r.x1 - 1.6, 0, r.z1 - 0.5, Math.PI),
    place(group, 'Prop_Crate4', r.x1 - 0.72, 0.56, r.z1 - 0.72, 0.3, 0.9),
    place(group, 'Prop_Cable_1', seat.x + 2.2, 0.004, seat.z - 1.9, 0.6, 0.8),
    place(group, 'Prop_Rail_3', seat.x - 0.5, 0, seat.z - 1.25, -Math.PI / 2),
    place(group, 'Prop_Rail_3', seat.x - 0.5, 0, seat.z + 1.25, -Math.PI / 2),
  ]);
  colliders.push(box3(r.x1 - 0.8, 0, r.z0 + 1.8, r.x1, 1.6, r.z0 + 2.6), box3(r.x1 - 2.4, 0, r.z1 - 0.9, r.x1 - 0.1, 1.1, r.z1));
  extinguisher(z, r.x1, r.z0 + 0.6, -1, 0);
  stencil(group, t('sign.gunner.laser'), 1.8, xc + 0.13, DOME.top + 0.45, seat.z, Math.PI / 2);
  await z.kit.pause();
  // Over the bank the turret's drive runs on (dressing.ts).
  stencil(group, t('sign.gunner.traverse'), 1.4, r.x1 - 0.112, 3.7, 8.21, -Math.PI / 2);

  dressTurret(z);

  const mount: TurretMount = {
    space: group,
    camera: null as unknown as THREE.PerspectiveCamera,
    eye: new THREE.Vector3(seat.x, seat.eyeY, seat.z),
    ahead: seat.yaw,
    // Yaw is positive to the gunner's right: a negative turn about +Y. The camera is the player's own.
    aim(yaw, pitch) {
      base.rotation.y = AHEAD - yaw;
      gun.rotation.x = -pitch;
    },
  };

  return {
    mount,
    seat: { target: aimTarget(z, 'turret-seat-target', 1.1, 1.6, 1.1, seat.x, 0.8, seat.z), anchor: new THREE.Vector3(seat.x, 1.5, seat.z) },
    setWarning(on) {
      warning = on;
      // Off, it is a dark pane: its picture is its colour as well as its glow, and the room's lamps would show it.
      warn.material.color.setScalar(on ? 1 : 0);
      warn.material.emissiveIntensity = on ? 1 : 0;
      warn.mesh.visible = on;
    },
    near(on) {
      base.visible = on;
    },
  };
}
