import * as THREE from 'three';
import { ENGINE } from '../../content/tuning';
import { buildShell } from '../interior/zoneShell';
import type { AftCheck, Fixture, ZoneBuild } from '../interior/zoneKit';
import { Bay, DRIVE, buildDrive } from './engine/drive';
import { DriveClock, PISTONS } from './engine/clock';
import type { ClockEvents } from './engine/clock';
import { buildPlant } from './engine/plant';
import { Vapour } from './engine/vapour';

/**
 * The two engine rooms (DECISIONS D-50, D-58), mirror images of each other: `side` is -1 for port, +1
 * for starboard. Each is a plasma-compression drive lying fore and aft, its intake toward the bow and
 * its nozzle through the outer wall astern, with a walkway round it and a catwalk over it, so that from
 * the Cargo Hold's door its four pistons, its core and its pipework are seen along their whole length.
 *
 * engine/clock.ts says where the wave of strokes has got to; this file has the room follow it. The
 * clock runs whether or not the room is in sight, because the engine is heard from the rooms round it
 * (audio/engineSound.ts); everything that is only seen moves in the room's own tick, which stops with
 * the room out of sight.
 */
export const ENGINE_KIT_PIECES = ['Prop_Light_Wide'];

export interface EngineRoom {
  side: -1 | 1;
  clock: DriveClock;
  check: AftCheck;
  /** The drive's middle, where its sound comes from. */
  centre: THREE.Vector3;
  /** What is to be heard as each thing happens (audio/engineSound.ts), in sight or not. */
  heard: ClockEvents;
  /** Runs the clock: every frame, seen or not. */
  advance(dt: number): void;
  /**
   * How hard the drive shakes the view of someone at (x, z), 0 to about 3 of ENGINE.RUMBLE: the steady
   * turbine, a knock with each stroke, and a surge as the pressure stack opens.
   */
  rumble(x: number, z: number): number;
  /** For the tools: runs the room on by some seconds at once, so a picture can be taken of a chosen moment. */
  skip(seconds: number, camera: THREE.Camera): void;
}

const _tint = new THREE.Color();
/** Seconds the pressure stack pours for when it opens. */
const POUR = 0.55;

export async function buildEngine(z: ZoneBuild, side: -1 | 1): Promise<EngineRoom> {
  const { zone: r, kit } = z;
  // Its parts under a metre are drawn for whoever is in it or in the hold, and not from the other engine
  // room: from there it is twenty metres off through two doorways, and the Performance tier's budget
  // will not stretch to two whole drives at once.
  z.lod = { size: 1, within: 15.5 };
  await buildShell(z, { lamps: false, seams: false });
  const b = new Bay(z, side);
  const drive = await buildDrive(b);
  const plant = await buildPlant(b, drive);

  const clock = new DriveClock(ENGINE, side < 0 ? 0 : -ENGINE.OFFSET);
  const vapour = new Vapour(ENGINE.MAX_VAPOUR, r.height - 0.35);
  z.group.add(vapour.mesh);
  kit.noMerge.add(vapour.mesh);
  kit.animated.add(vapour.mesh.material as THREE.Material);
  kit.ownLight.add(vapour.mesh.material as THREE.Material);

  await z.kit.pause();
  // The core's light on what is round it: one fixture on each side of the drive, kept by the light pool
  // while the player is here, swelling with the wave.
  const coreS = (DRIVE.core + DRIVE.nozzle) / 2;
  const cores: Fixture[] = [-1, 1].map((way) => {
    const p = b.at(DRIVE.u + way * 3.0, DRIVE.y - 0.1, coreS - 0.4);
    return { zone: r.id, x: p.x, y: p.y, z: p.z, color: 0xff9a4a, intensity: 2, distance: 10.5, keep: way < 0 ? 7 : 4, own: true };
  });
  kit.fixtures.push(...cores);
  // And a lamp on the pistons from over the inboard walk, so that the wave is seen from the door.
  const p = b.at(DRIVE.u - 2.7, 6.3, 6.1);
  kit.fixtures.push({ zone: r.id, x: p.x, y: p.y, z: p.z, color: 0xffeccf, intensity: 2.3, distance: 8, keep: 5 });

  const rnd = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
  /** A relief valve lets go: a short sharp jet that opens out as it rises. */
  const vent = (i: number, strength: number) => {
    const { at, way } = drive.valves[i];
    for (let n = 0; n < 9; n++) {
      const speed = rnd(2.2, 5.2) * strength;
      vapour.add({
        x: at.x, y: at.y, z: at.z,
        vx: way.x * speed + rnd(-0.35, 0.35), vy: way.y * speed + rnd(-0.1, 0.4), vz: way.z * speed + rnd(-0.35, 0.35),
        life: rnd(0.6, 1.2), from: 0.12, to: rnd(0.8, 1.35), alpha: 0.6 * strength, drag: 3.2, lift: 0.9,
      });
    }
  };
  /**
   * One puff of the big release. The stack's mouth is a metre and a half under the ceiling, so it goes
   * straight up, strikes, and runs out along it as far as the pistons before it cools and sinks.
   */
  const plume = () => {
    const s = drive.stack;
    const a = rnd(0, Math.PI * 2);
    vapour.add({ x: s.x + rnd(-0.12, 0.12), y: s.y, z: s.z + rnd(-0.12, 0.12), vx: Math.cos(a) * rnd(0.4, 2.2), vy: rnd(2.6, 6.2), vz: Math.sin(a) * rnd(0.4, 2.2), life: rnd(1.5, 3), from: 0.34, to: rnd(1.8, 3.2), alpha: 0.6, drag: 1.35, lift: -0.22 });
  };
  /** Seconds the stack has left to pour, and what is owed of the next puff. */
  let pouring = 0;
  let owed = 0;
  const events: ClockEvents = {
    top: (k) => room.heard.top?.(k),
    land(k) {
      room.heard.land?.(k);
      if (!z.group.visible) return;
      vent(k, 0.35 + 0.65 * clock.power);
      if (k === PISTONS - 1) vent(4 + (Math.floor(clock.time) % 2), 0.5 + 0.4 * clock.power);
    },
    release() {
      room.heard.release?.();
      if (!z.group.visible) return;
      const s = drive.stack;
      // The stack pours for half a second (follow), then what is left hangs under the ceiling.
      pouring = POUR;
      for (let n = 0; n < 14; n++) plume();
      for (let n = 0; n < 12; n++) {
        const a = rnd(0, Math.PI * 2);
        vapour.add({ x: s.x + Math.cos(a) * rnd(0.3, 1.6), y: s.y + rnd(0.2, 0.7), z: s.z + Math.sin(a) * rnd(0.3, 1.6), vx: Math.cos(a) * rnd(0.15, 0.6), vy: 0.12, vz: Math.sin(a) * rnd(0.15, 0.6), life: rnd(4, 6.2), from: 1.4, to: rnd(3, 4.4), alpha: 0.2, drag: 0.5, lift: 0 });
      }
      // Dust shaken off the ceiling's beams.
      for (let n = 0; n < 22; n++) vapour.add({ x: rnd(r.x0 + 1, r.x1 - 1), y: rnd(6.2, 7.5), z: rnd(r.z0 + 1, r.z1 - 1), vx: rnd(-0.06, 0.06), vy: -rnd(0.15, 0.4), vz: rnd(-0.06, 0.06), life: rnd(3, 5.5), from: 0.025, to: 0.035, alpha: 0.75, drag: 0.1, lift: -0.02, dust: true });
    },
  };

  const cx = b.x(DRIVE.u);
  const s0 = b.s(DRIVE.mouth);
  const s1 = b.s(DRIVE.end);
  const coreAt = b.at(DRIVE.u, DRIVE.y, coreS);
  /** Metres from the drive's axis, in plan. */
  const away = (x: number, zz: number) => Math.hypot(x - cx, zz - Math.max(s0, Math.min(s1, zz)));
  let flare = 0;
  const lightOf = (x: number, y: number, zz: number, out: THREE.Color) => {
    // Steam is lit by the lamps, and near the core by the core.
    const near = Math.max(0, 1 - Math.hypot(x - coreAt.x, y - coreAt.y, zz - coreAt.z) / 5.5);
    const lamps = 0.12 + 0.56 * clock.power;
    const hot = near * near * (0.35 + 0.9 * flare) * (0.35 + 0.65 * clock.power);
    out.setRGB(lamps * 0.94 + hot * 1.0, lamps * 0.98 + hot * 0.56, lamps * 1.04 + hot * 0.26);
  };
  let leaking = 0;
  let camera: THREE.Camera | null = null;
  const follow = (dt: number) => {
    flare = clock.flare();
    drive.pose(clock, dt);
    plant.rattle(clock);
    const level = (0.34 + 0.66 * clock.power) * (0.8 + 0.75 * flare);
    for (const f of cores) f.intensity = 2.5 * level;
    // Two or three joints that never quite seal.
    leaking += dt;
    if (leaking > 0.17) {
      leaking = 0;
      const p = drive.leaks[Math.floor(Math.random() * drive.leaks.length)];
      vapour.add({ x: p.x, y: p.y, z: p.z, vx: rnd(-0.12, 0.12) - side * 0.12, vy: rnd(0.25, 0.6), vz: rnd(-0.12, 0.12), life: rnd(1.1, 2.0), from: 0.06, to: rnd(0.35, 0.7), alpha: 0.24, drag: 0.6, lift: 0.12 });
    }
    if (pouring > 0) {
      owed += Math.min(dt, pouring) * (36 / POUR);
      pouring -= dt;
      for (; owed >= 1; owed--) plume();
    }
    if (camera) vapour.update(dt, camera, lightOf, _tint);
  };
  z.ticks.push(follow);
  vapour.mesh.onBeforeRender = (_r, _s, cam) => {
    camera = cam;
  };
  follow(0);

  const room: EngineRoom = {
    side,
    clock,
    check: plant.check,
    centre: new THREE.Vector3(cx, DRIVE.y, b.s(7)),
    heard: {},
    advance: (dt) => clock.update(dt, events),
    rumble(x, zz) {
      const R = ENGINE.RUMBLE;
      const near = 1 - Math.min(1, Math.max(0, (away(x, zz) - R.NEAR) / (R.FAR - R.NEAR)));
      return near * near * (R.STEADY * (0.25 + 0.75 * clock.power) + R.STROKE * clock.knock() + R.RELEASE * clock.roar());
    },
    skip(seconds, cam) {
      camera = cam;
      // An unseen room vents nothing.
      z.group.visible = true;
      for (let left = seconds; left > 0; left -= 1 / 60) {
        clock.update(1 / 60, events);
        follow(1 / 60);
      }
    },
  };
  return room;
}
