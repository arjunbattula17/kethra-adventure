import * as THREE from 'three';
import { AWAY_IDS, LOCKED_IDS, PORTALS, ZONES, ZONE_IDS, portal } from './shipLayout';
import { buildSheets } from './fittings';
import type { LockedId, ZoneId } from './shipLayout';
import { buildShipKit, batchGroup, countThings, finishZone, forgetStencils, startZone } from './zoneKit';
import type { ShipKit, Use, ZoneBuild } from './zoneKit';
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
import type { CrewTable } from '../zones/roundTable';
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
import type { Comms } from '../zones/rooms/comms';
import { buildDeflectors } from '../zones/rooms/deflectors';
import { buildMeridian, deadKit } from '../zones/away/meridian';
import type { Meridian } from '../zones/away/meridian';
import { buildAnchorage } from '../zones/away/anchorage';
import type { Anchorage } from '../zones/away/anchorage';
import { buildStoryPieces } from '../zones/storyPieces';
import type { StoryPieces } from '../zones/storyPieces';
import { buildBrew, buildHaul, buildMend, buildSweep } from '../robots/robots';
import { t } from '../../content/strings';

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
  /** The crew's round table and the big screen across from it (zones/roundTable.ts). */
  table: CrewTable;
  /** OFF-WATCH, the crew's arcade cabinet in the Commons (DECISIONS D-55). */
  arcade: ArcadeCabinet;
  core: DriveCore;
  medBay: MedBay;
  comms: Comms;
  engines: { port: EngineRoom; stbd: EngineRoom };
  /** The four robots aboard (robots/robots.ts); the fifth is out on the hull. */
  robots: { sweep: ReturnType<typeof buildSweep>; brew: ReturnType<typeof buildBrew>; haul: ReturnType<typeof buildHaul>; mend: ReturnType<typeof buildMend> };
  /** What the story needs that is nobody's furniture: what breaks, the bulkheads, the datapads (zones/storyPieces.ts). */
  story: StoryPieces;
  /** The two places that are not the Wren's. */
  meridian: Meridian;
  anchorage: Anchorage;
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

export async function buildShip(sets: Pick<ShipKit, 'noMerge' | 'animated' | 'ownLight' | 'pause'>, floorLedMats: THREE.MeshStandardMaterial[]): Promise<Ship> {
  const { pause } = sets;
  const kit = await buildShipKit(sets, floorLedMats);
  const zones = {} as Record<BuiltZone, ZoneBuild>;
  // The Meridian and the Anchorage paint on sheets of their own: the Wren's are full of the Wren.
  const theirs = buildSheets(true);
  kit.animated.add(theirs.lightMat);
  kit.withLamps.push((level) => theirs.lightMat.color.setScalar(level));
  const away: ShipKit = { ...kit, s: theirs };
  const dead = deadKit(away);
  for (const id of ZONE_IDS) if (id !== 'watch') zones[id] = startZone(ZONES[id], id.startsWith('meridian') ? dead : AWAY_IDS.includes(id) ? away : kit);

  // The rooms and halls themselves. Each waits only on its own kit pieces, so they build together.
  let turret!: TurretBay;
  let bridge!: Bridge;
  let terminal!: RelinkTerminal;
  let column!: StatusColumn;
  let arcade!: ArcadeCabinet;
  let table!: CrewTable;
  let core!: DriveCore;
  let meridian!: Meridian;
  let anchorage!: Anchorage;
  let medBay!: MedBay;
  let comms!: Comms;
  const engines = {} as Ship['engines'];
  const builders: Record<BuiltZone, (z: ZoneBuild) => Promise<unknown>> = {
    watchPass: buildHall,
    foreSpine: buildHall,
    foreCorridor: buildHall,
    portPassage: buildHall,
    aftSpine: buildHall,
    portLink: buildHall,
    stbdLink: buildHall,
    commons: async (z) => ({ column, arcade, table } = await buildCommons(z)),
    bridge: async (z) => (bridge = await buildBridge(z)),
    turret: async (z) => (turret = await buildTurretBay(z)),
    electrical: async (z) => (terminal = await buildElectrical(z)),
    cargo: buildCargo,
    portEngine: async (z) => (engines.port = await buildEngine(z, -1)),
    stbdEngine: async (z) => (engines.stbd = await buildEngine(z, 1)),
    driveCore: async (z) => (core = await buildDriveCore(z)),
    medBay: async (z) => (medBay = await buildMedBay(z)),
    security: buildSecurity,
    staffRoom: buildStaffRoom,
    crewQuarters: buildCrewQuarters,
    survey: buildSurvey,
    lifeSupport: buildLifeSupport,
    comms: async (z) => (comms = await buildComms(z)),
    deflectors: buildDeflectors,
    // Each of these two builds all of its rooms at once.
    meridianSpine: async (z) => (meridian = await buildMeridian(z, zones.meridianBerths, zones.meridianBridge)),
    meridianBerths: async () => {},
    meridianBridge: async () => {},
    anchorageLock: async (z) => (anchorage = await buildAnchorage(z, zones.anchorage)),
    anchorage: async () => {},
  };
  const ids = Object.keys(zones) as BuiltZone[];
  const things: Ship['things'] = new URLSearchParams(location.search).has('density') ? {} : undefined;
  for (const id of ids) {
    await builders[id](zones[id]);
    if (things) things[id] = countThings(zones[id]);
    await pause();
  }

  // What stands in each opening. A plain frame goes into the zone on its high side (the Watch
  // Room's own doorway is its aft wall's: aftWall.ts); half of an automatic door's into each.
  const colliders: THREE.Box3[] = [];
  const doors = {} as Record<LockedId, ShipDoor>;
  const doorGroups = {} as Record<LockedId, THREE.Group>;
  const boxes = {} as Record<LockedId, HotwireBox>;
  for (const p of PORTALS) {
    await pause();
    if (p.kind === 'auto') {
      buildAutoFrame(zones[p.low as BuiltZone], p, -1);
      buildAutoFrame(zones[p.high as BuiltZone], p, 1);
    } else if (p.kind === 'open' && p.low !== 'watch') buildFrame(zones[p.high as BuiltZone], p);
  }
  for (const id of LOCKED_IDS) {
    await pause();
    const p = portal(id);
    const boxZone = zones[(p.box!.side === 'high' ? p.high : p.low) as BuiltZone];
    const bridgeDoor = id === 'bridge';
    const built = buildLockedDoor(kit, p, boxZone, colliders, bridgeDoor ? 'room.bridge' : 'room.turret', bridgeDoor, bridgeDoor ? t('sign.tape') : null);
    doors[id] = built.door;
    doorGroups[id] = built.group;
    boxes[id] = built.box;
  }
  const autos = new AutoDoors(kit, colliders);
  await pause();
  const robots = { sweep: buildSweep(zones.commons), brew: buildBrew(zones.commons), haul: buildHaul(zones.cargo), mend: buildMend(zones.medBay) };
  await pause();
  const story = buildStoryPieces(zones, kit, colliders);
  await pause();

  // Batched without regard to shadows: the ship's one shadow-casting light covers the Watch Room
  // alone (lighting.ts), so out here a mesh's shadow flags only split what would merge, and on the
  // tiers that draw shadows that doubled every zone's draw calls (docs/PERF_LOG.md, 2026-12-08).
  for (const id of ids) {
    await finishZone(zones[id], false);
    await pause();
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
  return { kit, zones, doors, doorGroups, boxes, autos, turret, bridge, terminal, column, arcade, table, core, engines, medBay, comms, robots, story, meridian, anchorage, uses, colliders, floors, ladders, things };
}
