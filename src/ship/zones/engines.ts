import * as THREE from 'three';
import { portal } from '../interior/shipLayout';
import { buildShell, lampLightY } from '../interior/zoneShell';
import { aimTarget, block, box3, metricBox, pipe, place, stencil } from '../interior/zoneKit';
import type { AftCheck, ZoneBuild } from '../interior/zoneKit';
import { t } from '../../content/strings';

/**
 * The two engine rooms (DECISIONS D-50), mirror images of each other: `side` is -1 for port, +1 for
 * starboard. Each is one engine, lying fore and aft and filling the outboard two thirds of the
 * room, and a railed walkway down the inboard side from the door to the Cargo Hold to the door
 * aft. The player keeps to the walkway; the engine's heart, a banked glow behind a cage of bars,
 * is straight across from the Cargo Hold's door.
 *
 * Everything is measured from the inboard wall (`u` metres out from it), so the two rooms are one
 * description. Pieces are mirrored by where they stand, never by a negative scale, which would
 * turn their faces inside out.
 */
export const ENGINE_KIT_PIECES = ['Prop_Rail_4', 'Prop_Vent_Big', 'Prop_Light_Wide'];

/** The engine's axis: how far out from the inboard wall, and how high. */
const AXIS_U = 10.6;
const AXIS_Y = 3.8;
const RADIUS = 3.4;
/** The railing that keeps the walkway from the engine. */
const RAIL_U = 5.2;
const GLOW = 0xff8a2e;

/** A drum lying fore and aft, `fore` and `aft` its radii at each end; texture coordinates in metres over 4 by 3. */
function drum(fore: number, aft: number, len: number, sides = 24): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(aft, fore, len, sides, 1);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const round = (Math.PI * (fore + aft)) / 4;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * round, (uv.getY(i) * len) / 3);
  return geo.rotateX(Math.PI / 2);
}

export async function buildEngine(z: ZoneBuild, side: -1 | 1): Promise<AftCheck> {
  const { zone: r, kit, group, colliders } = z;
  const { m, dark } = kit;
  const H = r.height;
  const inboard = side < 0 ? r.x1 : r.x0;
  const X = (u: number) => inboard + side * u;
  const z0 = r.z0;
  const heartZ = portal(side < 0 ? 'cargoPort' : 'cargoStbd').centre;
  await buildShell(z, { lamps: false });
  const jobs: Promise<unknown>[] = [];
  const ax = X(AXIS_U);

  // ---- the engine, bow to stern: a nose into the fore wall, the fore casing, the heart, the aft
  // casing, a stack of cooling fins, and a collar through the aft wall.
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, zz: number) => block(group, geo, mat, ax, AXIS_Y, zz);
  part(drum(1.1, 1.1, 0.5, 16), m.rail, z0 + 0.35);
  part(drum(1.9, RADIUS, 1.0), m.recess, z0 + 1.1);
  part(drum(RADIUS, RADIUS, 3.2), m.panel, z0 + 3.2);
  part(drum(RADIUS, RADIUS, 2.2), m.panel, heartZ + 2.3);
  part(drum(2.9, 2.9, 2.3), dark, z0 + 10.35);
  for (let i = 0; i < 9; i++) part(drum(RADIUS + 0.22, RADIUS + 0.22, 0.07), dark, z0 + 9.42 + i * 0.235);
  part(drum(RADIUS + 0.3, RADIUS + 0.3, 0.55), m.recess, r.z1 - 0.37);
  for (const zz of [z0 + 1.62, z0 + 3.2, heartZ + 2.3]) part(drum(RADIUS + 0.09, RADIUS + 0.09, 0.2), m.rail, zz);
  for (const s of [-1, 1]) part(drum(RADIUS + 0.28, RADIUS + 0.28, 0.3), m.rail, heartZ + s * 1.2);
  // Stringers down the casings.
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 8;
    for (const [zz, len] of [[z0 + 3.2, 3.0], [heartZ + 2.3, 2.0]]) {
      const bar = block(group, metricBox(0.1, 0.16, len, [1, 1]), m.rail, ax + Math.cos(a) * (RADIUS + 0.03), AXIS_Y + Math.sin(a) * (RADIUS + 0.03), zz);
      bar.rotation.z = a;
    }
  }

  // The heart: one glowing drum, seen between the bars that cage it. Warm, so the power stages dim
  // it with the lamps (power.ts); the pulse rides on its colour, which they leave alone.
  const glow = new THREE.MeshStandardMaterial({ color: 0x1a0d05, emissive: GLOW, emissiveIntensity: 1.4, roughness: 0.5, metalness: 0 });
  kit.animated.add(glow);
  part(drum(RADIUS - 0.85, RADIUS - 0.85, 2.2), glow, heartZ);
  for (let k = 0; k < 14; k++) {
    const a = (k * Math.PI) / 7;
    const bar = block(group, metricBox(0.2, 0.2, 2.2, [1, 1]), dark, ax + Math.cos(a) * (RADIUS - 0.12), AXIS_Y + Math.sin(a) * (RADIUS - 0.12), heartZ);
    bar.rotation.z = a;
  }
  for (const s of [-1, 1]) part(drum(RADIUS - 0.45, RADIUS - 0.45, 0.12), dark, heartZ + s * 0.4);
  const ember = new THREE.Color(GLOW);
  z.ticks.push((_dt, elapsed) => glow.emissive.copy(ember).multiplyScalar(0.84 + 0.16 * Math.sin(elapsed * 1.9)));

  // Cradles under the casings, and a plate under the whole engine.
  for (const zz of [z0 + 2.4, heartZ + 2.6, z0 + 10.4]) {
    block(group, metricBox(5.9, 1.5, 0.5, [2, 2]), m.recess, ax, 0.75, zz);
    block(group, metricBox(6.5, 0.12, 0.9, [2, 2]), m.rail, ax, 0.06, zz);
  }
  block(group, metricBox(16 - RAIL_U - 0.5, 0.02, r.z1 - z0 - 0.3, [4, 4]), m.recess, X((16 + RAIL_U + 0.3) / 2), 0.01, (z0 + r.z1) / 2).castShadow = false;

  // An access hatch and the engine's name on the inboard flank, where the casing stands upright.
  const flank = ax - side * RADIUS;
  const inward = side < 0 ? Math.PI / 2 : -Math.PI / 2;
  block(group, metricBox(0.1, 0.8, 2.9, [1, 1]), dark, flank - side * 0.02, AXIS_Y + 0.2, z0 + 3.2);
  stencil(group, t(side < 0 ? 'sign.engine.port' : 'sign.engine.stbd'), 3.6, flank - side * 0.085, AXIS_Y + 0.2, z0 + 3.2, inward);
  block(group, metricBox(0.08, 1.1, 0.9, [1, 1]), dark, flank - side * 0.02, AXIS_Y - 0.1, heartZ + 2.3);
  block(group, metricBox(0.05, 0.06, 0.5, [1, 1]), m.rail, flank - side * 0.09, AXIS_Y - 0.1, heartZ + 2.3);

  // Pipes: two coolant mains off the top of the casings and over the walkway into the inboard
  // wall, and a fuel line along the engine's foot.
  for (const zz of [z0 + 3.2, heartZ + 2.3]) {
    pipe(group, m.rail, new THREE.Vector3(X(AXIS_U - 1.4), H - 1.05, zz), new THREE.Vector3(X(0.1), H - 1.05, zz), 0.2, 12);
    pipe(group, m.rail, new THREE.Vector3(X(AXIS_U - 1.4), AXIS_Y + 2.6, zz), new THREE.Vector3(X(AXIS_U - 1.4), H - 1.05, zz), 0.2, 12);
    block(group, new THREE.SphereGeometry(0.24, 12, 8), m.rail, X(AXIS_U - 1.4), H - 1.05, zz);
    for (const u of [0.22, 3.2]) block(group, new THREE.CylinderGeometry(0.27, 0.27, 0.14, 12).rotateZ(Math.PI / 2), m.bolt, X(u), H - 1.05, zz);
  }
  pipe(group, kit.paint, new THREE.Vector3(X(RAIL_U + 1.0), 0.5, z0 + 0.1), new THREE.Vector3(X(RAIL_U + 1.0), 0.5, r.z1 - 0.1), 0.09, 10);
  for (let zz = z0 + 1.2; zz < r.z1; zz += 2.4) block(group, metricBox(0.3, 0.5, 0.16, [1, 1]), m.recess, X(RAIL_U + 1.0), 0.25, zz);

  // ---- the walkway: tread plate between the inboard wall and the railing, the railing wall to
  // wall, and a notice on it facing the door.
  block(group, metricBox(RAIL_U - 0.9, 0.012, r.z1 - z0 - 0.9, [4, 4]), kit.tread, X((RAIL_U + 0.3) / 2), 0.006, (z0 + r.z1) / 2).castShadow = false;
  for (const u of [0.6, RAIL_U - 0.3]) block(group, new THREE.BoxGeometry(0.06, 0.004, r.z1 - z0 - 0.9), kit.paint, X(u), 0.008, (z0 + r.z1) / 2).castShadow = false;
  for (let i = 0; i < 3; i++) jobs.push(place(group, 'Prop_Rail_4', X(RAIL_U), 0, r.z1 - 0.1 - i * 3.93, 0));
  colliders.push(box3(X(RAIL_U - 0.14), 0, z0, X(RAIL_U + 0.14), 1.2, r.z1), box3(X(RAIL_U + 0.6), 0, z0, X(16), H, r.z1));
  block(group, metricBox(0.03, 0.36, 1.9, [1, 1]), dark, X(RAIL_U - 0.06), 0.56, heartZ);
  stencil(group, t('sign.engine.walkway'), 1.8, X(RAIL_U - 0.08), 0.56, heartZ, inward);
  jobs.push(place(group, 'Prop_Vent_Big', X(2.6), 0.075, z0 + 3.2, Math.PI / 2));

  // ---- lamps: three over the walkway and two over the engine's inboard shoulder, and the heart's
  // own glow, which is a fixture like any lamp, so the light pool lights the bars and the railing
  // by it when the player is near.
  const lamps: [number, number, number][] = [
    [2.6, z0 + 2, lampLightY(H)],
    [2.6, z0 + 6, lampLightY(H)],
    [2.6, z0 + 10, lampLightY(H)],
    [6.6, z0 + 3.2, H - 1.8],
    [6.6, z0 + 9.6, H - 1.8],
  ];
  for (const [u, zz, y] of lamps) {
    jobs.push(place(group, 'Prop_Light_Wide', X(u) + 0.66, H - 0.03, zz, 0));
    kit.fixtures.push({ zone: r.id, x: X(u), y, z: zz, color: 0xffe2b8, intensity: 1.5, distance: 10 });
  }
  kit.fixtures.push({ zone: r.id, x: X(RAIL_U + 0.9), y: AXIS_Y - 0.4, z: heartZ, color: GLOW, intensity: 2.4, distance: 11 });

  await Promise.all(jobs);
  // The heart is looked over from the walkway (the aft check): the crosshair finds the stretch of
  // railing before it, from the deck to above head height, so the glow behind the bars counts.
  return { targets: [aimTarget(z, `aft-check-${r.id}`, 0.3, 3.2, 2.6, X(RAIL_U), 1.6, heartZ)], x: X(RAIL_U - 0.9), z: heartZ };
}
