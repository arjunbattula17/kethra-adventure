import * as THREE from 'three';
import { LOCKED_IDS, PORTALS, ZONES, ZONE_IDS, portal } from './shipLayout';
import type { LockedId, ZoneId } from './shipLayout';
import { buildShipKit, batchGroup, countThings, finishZone, forgetStencils, startZone } from './zoneKit';
import type { AftCheck, ShipKit, Use, ZoneBuild } from './zoneKit';
import type { AftCheckId } from '../wake/beats';
import { SHELL_KIT_PIECES } from './zoneShell';
import { buildAutoFrame, buildFrame, buildLockedDoor } from './doorway';
import type { HotwireBox, ShipDoor } from './doorway';
import { AutoDoors } from './autoDoor';
import { buildTurretBay, TURRET_KIT_PIECES } from '../zones/turret';
import type { TurretBay } from '../zones/turret';
import { buildBridge, BRIDGE_KIT_PIECES } from '../zones/bridge';
import type { Bridge } from '../zones/bridge';
import { buildElectrical, ELECTRICAL_KIT_PIECES } from '../zones/electrical';
import type { RelinkTerminal } from '../zones/electrical';
import { buildCommons, COMMONS_KIT_PIECES } from '../zones/commons';
import type { StatusColumn } from '../zones/commons';
import type { ArcadeCabinet } from '../zones/arcadeCabinet';
import { buildCargo, CARGO_KIT_PIECES } from '../zones/cargo';
import { buildEngine, ENGINE_KIT_PIECES } from '../zones/engines';
import type { EngineRoom } from '../zones/engines';
import { buildDriveCore, CORE_KIT_PIECES } from '../zones/driveCore';
import type { DriveCore } from '../zones/driveCore';
import { buildHall, HALL_KIT_PIECES } from '../zones/halls';
import { buildMedBay, MED_KIT_PIECES } from '../zones/rooms/medBay';
import type { MedBay } from '../zones/rooms/medBay';
import { buildSecurity } from '../zones/rooms/security';
import { buildStaffRoom } from '../zones/rooms/staffRoom';
import { buildCrewQuarters } from '../zones/rooms/crewQuarters';
import { buildSurvey } from '../zones/rooms/survey';
import { buildLifeSupport } from '../zones/rooms/lifeSupport';
import { buildComms } from '../zones/rooms/comms';
import { buildDeflectors } from '../zones/rooms/deflectors';
import { t } from '../../content/strings';
import type { Pacer } from '../../core/prepare';

/**
 * The ship beyond the Watch Room, built from the layout table (shipLayout.ts): every zone's shell
 * and dressing (ship/zones), a frame in every doorway, the three locked doors with their hotwire
 * boxes and the eight that open by themselves. Each zone is its own group, batched on its own, so the scene can
 * leave out whatever is out of sight (zoneSight.ts).
 */
export type BuiltZone = Exclude<ZoneId, 'watch'>;

export interface Ship {
  kit: ShipKit;
  zones: Record<BuiltZone, ZoneBuild>;
  doors: Record<LockedId, ShipDoor>;
  /** Each locked door's own group: drawn when the zone on either side of it is. */
  doorGroups: Record<LockedId, THREE.Group>;
  boxes: Record<LockedId, HotwireBox>;
  autos: AutoDoors;
  turret: TurretBay;
  bridge: Bridge;
  terminal: RelinkTerminal;
  column: StatusColumn;
  /** OFF-WATCH, the crew's arcade cabinet in the Commons (DECISIONS D-55). */
  arcade: ArcadeCabinet;
  core: DriveCore;
  medBay: MedBay;
  engines: { port: EngineRoom; stbd: EngineRoom };
  /** The four things aft that can be looked over once the power is back (wake/beats.ts, AFT_CHECKS). */
  aft: Record<AftCheckId, AftCheck>;
  /** What E does something with in the rooms nobody has to visit (ship/rooms/RoomActions.ts). */
  uses: Use[];
  /** Everything a player cannot walk through, the doors' own colliders among them. */
  colliders: THREE.Box3[];
  floors: THREE.Object3D[];
  /** The engine rooms' ladders. */
  ladders: ZoneBuild['ladders'];
  /** How many things furnish each zone, when asked for (?density: tools/room-density.mjs). */
  things?: Partial<Record<BuiltZone, number>>;
}

/** Every kit piece the ship is built from (fetched early, from the title screen). */
export const SHIP_KIT_PIECES = [
  ...new Set([...SHELL_KIT_PIECES, ...TURRET_KIT_PIECES, ...BRIDGE_KIT_PIECES, ...ELECTRICAL_KIT_PIECES, ...COMMONS_KIT_PIECES, ...CARGO_KIT_PIECES, ...ENGINE_KIT_PIECES, ...CORE_KIT_PIECES, ...HALL_KIT_PIECES, ...MED_KIT_PIECES]),
];

export async function buildShip(sets: Pick<ShipKit, 'noMerge' | 'animated' | 'ownLight'>, floorLedMats: THREE.MeshStandardMaterial[], pacer?: Pacer): Promise<Ship> {
  const kit = await buildShipKit(sets, floorLedMats);
  const zones = {} as Record<BuiltZone, ZoneBuild>;
  for (const id of ZONE_IDS) if (id !== 'watch') zones[id] = startZone(ZONES[id], kit);

  // The rooms and halls themselves. Each waits only on its own kit pieces, so they build together.
  let turret!: TurretBay;
  let bridge!: Bridge;
  let terminal!: RelinkTerminal;
  let column!: StatusColumn;
  let arcade!: ArcadeCabinet;
  let core!: DriveCore;
  let hoist!: AftCheck;
  let medBay!: MedBay;
  const engines = {} as Ship['engines'];
  const builders: Record<BuiltZone, (z: ZoneBuild) => Promise<unknown>> = {
    watchPass: buildHall,
    foreSpine: buildHall,
    foreCorridor: buildHall,
    portPassage: buildHall,
    aftSpine: buildHall,
    portLink: buildHall,
    stbdLink: buildHall,
    commons: async (z) => ({ column, arcade } = await buildCommons(z)),
    bridge: async (z) => (bridge = await buildBridge(z)),
    turret: async (z) => (turret = await buildTurretBay(z)),
    electrical: async (z) => (terminal = await buildElectrical(z)),
    cargo: async (z) => (hoist = await buildCargo(z)),
    portEngine: async (z) => (engines.port = await buildEngine(z, -1)),
    stbdEngine: async (z) => (engines.stbd = await buildEngine(z, 1)),
    driveCore: async (z) => (core = await buildDriveCore(z)),
    medBay: async (z) => (medBay = await buildMedBay(z)),
    security: buildSecurity,
    staffRoom: buildStaffRoom,
    crewQuarters: buildCrewQuarters,
    survey: buildSurvey,
    lifeSupport: buildLifeSupport,
    comms: buildComms,
    deflectors: buildDeflectors,
  };
  const ids = Object.keys(zones) as BuiltZone[];
  const things: Ship['things'] = new URLSearchParams(location.search).has('density') ? {} : undefined;
  for (const id of ids) {
    await builders[id](zones[id]);
    if (things) things[id] = countThings(zones[id]);
    await pacer?.tick();
  }

  // What stands in each opening. A plain frame goes into the zone on its high side (the Watch
  // Room's own doorway is its aft wall's: aftWall.ts); half of an automatic door's into each.
  const colliders: THREE.Box3[] = [];
  const doors = {} as Record<LockedId, ShipDoor>;
  const doorGroups = {} as Record<LockedId, THREE.Group>;
  const boxes = {} as Record<LockedId, HotwireBox>;
  for (const p of PORTALS) {
    if (p.kind === 'auto') {
      buildAutoFrame(zones[p.low as BuiltZone], p, -1);
      buildAutoFrame(zones[p.high as BuiltZone], p, 1);
    } else if (p.kind === 'open' && p.low !== 'watch') buildFrame(zones[p.high as BuiltZone], p);
  }
  for (const id of LOCKED_IDS) {
    const p = portal(id);
    const boxZone = zones[(p.box!.side === 'high' ? p.high : p.low) as BuiltZone];
    const bridgeDoor = id === 'bridge';
    const built = buildLockedDoor(kit, p, boxZone, colliders, bridgeDoor ? 'room.bridge' : 'room.turret', bridgeDoor, bridgeDoor ? t('sign.tape') : null);
    doors[id] = built.door;
    doorGroups[id] = built.group;
    boxes[id] = built.box;
  }
  const autos = new AutoDoors(kit, colliders);
  await pacer?.tick();

  // Batched without regard to shadows: the ship's one shadow-casting light covers the Watch Room
  // alone (lighting.ts), so out here a mesh's shadow flags only split what would merge, and on the
  // tiers that draw shadows that doubled every zone's draw calls (docs/PERF_LOG.md, 2026-12-08).
  for (const id of ids) {
    await finishZone(zones[id], false);
    await pacer?.tick();
  }
  for (const id of LOCKED_IDS) await batchGroup(doorGroups[id], kit, false);
  forgetStencils();

  const floors: THREE.Object3D[] = [];
  for (const id of ids) {
    colliders.push(...zones[id].colliders);
    floors.push(...zones[id].floors);
  }
  const ladders = ids.flatMap((id) => zones[id].ladders);
  const uses = ids.flatMap((id) => zones[id].uses);
  const aft = { cargo: hoist, portEngine: engines.port.check, stbdEngine: engines.stbd.check, driveCore: core.check };
  return { kit, zones, doors, doorGroups, boxes, autos, turret, bridge, terminal, column, arcade, core, engines, medBay, aft, uses, colliders, floors, ladders, things };
}
