import * as THREE from 'three';
import type { WakeDirector } from '../wake/WakeDirector';
import { portal, tableSeat, zoneAt } from '../interior/shipLayout';
import type { ZoneId } from '../interior/shipLayout';
import { Through } from '../interior/doorway';
import { BULKHEAD_IDS } from '../zones/bulkheads';
import type { BulkheadId } from '../zones/bulkheads';
import { ShipSounds } from '../../audio/shipSounds';
import type { LockdownSound } from '../../audio/shipSounds';
import { CREW, LOCKDOWN, PROLOGUE } from '../../content/tuning';
import { saysFor } from '../../ui/say';
import type { PersonId } from '../crew/looks';
import { Glance } from './glance';
import { atPod } from './pods';
import { bulkheadDown, strikeScript } from './strikeScript';

const CREW_IDS = ['quill', 'mbeki', 'carrow'] as const;
type Runner = (typeof CREW_IDS)[number];
/** The way to the pods: the Med Bay's door, off the hall aft of the Commons. */
const POD_DOOR = portal('medBay');

/** What lies beyond each bulkhead with no other way back: nobody is shut in there. The two that share a list have the Turret Bay between them, whose doors stand open that night. */
const ROUND_THE_TURRET: readonly ZoneId[] = ['portPassage', 'lifeSupport', 'turret', 'foreCorridor', 'bridge', 'comms', 'deflectors'];
const BEYOND: Record<BulkheadId, readonly ZoneId[]> = {
  spine: ROUND_THE_TURRET,
  port: ROUND_THE_TURRET,
  staffRoom: ['staffRoom'],
  survey: ['survey'],
  crewQuarters: ['crewQuarters'],
  watch: ['watchPass', 'watch'],
  electrical: ['electrical'],
  aft: ['aftSpine', 'medBay', 'security', 'cargo', 'portEngine', 'stbdEngine', 'portLink', 'stbdLink', 'driveCore'],
};
const DOORWAY: Record<BulkheadId, string> = { spine: 'spineCorridor', port: 'commonsPort', staffRoom: 'staffRoom', survey: 'survey', crewQuarters: 'crewQuarters', watch: 'passCommons', electrical: 'commonsElec', aft: 'commonsAft' };

/**
 * The strike, from the moment the mug is taken until ORION has said "Follow me" (the prologue, prologue.ts): the lines
 * one at a time, the crew running for the pods through them, and every bulkhead round the Commons coming down slowly
 * and in an order that leaves the way forward open, the last of them on the deck as the crew's last word is
 * (strikeScript.ts). The player has their feet all this while, and nothing to do yet. Whoever speaks draws their eye.
 *
 * No bulkhead shuts anybody in. One with the player behind it, or under it, waits where they can still get out, for as
 * long as it takes, and finishes once they have.
 */
export class Lockdown {
  readonly script = strikeScript();
  /** Seconds since the mug was taken, or -1. */
  t = -1;
  private readonly d: WakeDirector;
  private readonly glance: Glance;
  private readonly crew: [at: number, run: () => void][];
  private said = 0;
  private cue = 0;
  private sound: LockdownSound | null = null;
  private readonly doorways: Record<BulkheadId, THREE.Box3>;

  constructor(d: WakeDirector) {
    this.d = d;
    this.glance = new Glance(d.scene.player, d.scene.camera);
    this.crew = this.choreography().sort((a, b) => a[0] - b[0]);
    this.doorways = Object.fromEntries(
      BULKHEAD_IDS.map((id) => {
        const p = portal(DOORWAY[id]);
        return [id, new Through(p).aabb(-p.width / 2 - 0.4, p.width / 2 + 0.4, 0, p.height, -0.75, 0.75)];
      }),
    ) as Record<BulkheadId, THREE.Box3>;
  }

  /** Whether the view is being turned toward somebody, for the tools. */
  get glancing(): boolean {
    return this.glance.turning;
  }

  start(): void {
    this.t = 0;
    this.said = this.cue = 0;
  }

  // ------------------------------------------------------------------ the crew

  /** Everybody for the pods. Quill from the screen, Mbeki from his chair to hold the door for them, and Carrow last, who stops beyond it to shout back. */
  private choreography(): [number, () => void][] {
    const { d } = this;
    const { cast } = d;
    const { at } = this.script;
    const { table } = d.scene.ship;
    const aft = portal('commonsAft');
    const door = { x: aft.centre, z: aft.at };
    // Down the hall, in at the Med Bay's door, and to their own pod: podDoor() sees to the door, and to them behind it.
    const away = (who: Runner, points: { x: number; z: number }[], speed = CREW.RUN) =>
      void cast.go(who, [...points, { x: door.x, z: 41.8 }, { x: POD_DOOR.at + 1.2, z: POD_DOOR.centre - 0.2 }, { x: POD_DOOR.at - 1.8, z: POD_DOOR.centre }, { x: -25.2, z: POD_DOOR.centre }, atPod(who)], speed);
    /** Runs somewhere and turns round to call the player on, unless they have been sent farther meanwhile. */
    const calls = (who: Runner, points: { x: number; z: number }[], speed: number, toward: () => { x: number; z: number }) => {
      const last = points[points.length - 1];
      void cast.go(who, points, speed).then(() => {
        if (d.disposed || !cast.isHere(who)) return;
        const { x, z } = cast.get(who).object.position;
        if (Math.hypot(x - last.x, z - last.z) > 0.05) return;
        const at = toward();
        cast.place(who, { x, z, yaw: Math.atan2(at.x - x, at.z - z) }, 'point', { solid: false });
        cast.get(who).worry = 1;
      });
    };
    return [
      [PROLOGUE.RATTLE, () => {
        for (const who of CREW_IDS) {
          cast.watch(who, d.scene.ship.table.screen);
          cast.get(who).worry = 1;
        }
        cast.get('carrow').setPose('stand', 0.3);
      }],
      [at['pro.orion.course'] + 0.35, () => {
        cast.get('carrow').setPose('brace', 0.45);
        cast.get('quill').setPose('brace', 0.45);
      }],
      [at['pro.orion.pods'] + 0.15, () => {
        // On his feet, the chair over behind him, and an arm out to the pods.
        const seat = tableSeat('mbeki');
        cast.place('mbeki', { x: seat.x + 0.62, z: seat.z - 0.35, yaw: Math.atan2(door.x - seat.x, door.z - seat.z) }, 'point');
        cast.get('mbeki').worry = 1;
        table.set('left');
        ShipSounds.chair();
        cast.get('carrow').setPose('stand', 0.4);
        cast.watch('carrow', null);
      }],
      // ORION's frame comes over to the player, once the crew are out from between them and the door: it has something to ask them.
      [at['pro.carrow.hero'] - 0.3, () => d.orion.mind.stay(false)],
      [at['pro.quill.spike'] + 0.95, () => away('quill', [{ x: -8.2, z: 25.4 }, { x: -11.6, z: 27.6 }, { x: -13.6, z: 32.6 }, { ...door, x: door.x + 0.5 }])],
      [at['pro.mbeki.go'] - 2.5, () => calls('mbeki', [{ x: -9.9, z: 30.6 }, { x: -12.0, z: 33.2 }, { x: -13.35, z: 34.75 }], CREW.RUN, () => ({ x: -9, z: 29 }))],
      [at['pro.mbeki.go'] + 1.15, () => away('mbeki', [{ x: door.x + 0.6, z: door.z - 0.3 }, { x: door.x + 0.3, z: door.z + 1.2 }])],
      // She is the last out, and turns round for them.
      [at['pro.mbeki.go'] + 0.2, () => calls('carrow', [{ x: -10.6, z: 31.9 }, { x: -13.3, z: 33.6 }, { x: door.x, z: door.z - 0.8 }, { x: door.x, z: door.z + 1.75 }], CREW.RUN * 1.06, () => d.scene.player.rig.position)],
      [this.script.shut - 0.2, () => away('carrow', [])],
    ];
  }

  // ------------------------------------------------------------------ every frame

  /** Once a frame from the mug on, and for as long after "Follow me" as a bulkhead is still up. */
  update(dt: number): void {
    if (this.t < 0) return;
    this.t += dt;
    const { t, script } = this;
    while (this.cue < this.crew.length && t >= this.crew[this.cue][0]) this.crew[this.cue++][1]();
    while (this.said < script.lines.length && t >= script.lines[this.said].at) {
      const { who, key, seconds } = script.lines[this.said++];
      saysFor(who, key, seconds);
      this.glance.toward((out) => this.where(who as PersonId | 'orion', out), seconds);
    }
    this.glance.update(dt);
    this.podDoor();
    this.shutters(dt);
  }

  /** Everything has been said. */
  get over(): boolean {
    return this.t >= this.script.over;
  }

  private where(who: PersonId | 'orion', out: THREE.Vector3): THREE.Vector3 | null {
    const { cast, orion } = this.d;
    if (who === 'orion') return orion.here ? out.set(orion.gait.x, 1.2, orion.gait.z) : null;
    return cast.isHere(who) ? cast.get(who).eye(out) : null;
  }

  /** Whether the player is behind a bulkhead, or in its way; or ORION's frame is. */
  private holds(id: BulkheadId): boolean {
    const { orion, scene } = this.d;
    const { x, z } = scene.player.rig.position;
    return this.within(id, x, z) || (orion.here && this.within(id, orion.gait.x, orion.gait.z));
  }

  private within(id: BulkheadId, x: number, z: number): boolean {
    const box = this.doorways[id];
    if (x > box.min.x && x < box.max.x && z > box.min.z && z < box.max.z) return true;
    const zone = zoneAt(x, z);
    return zone !== null && BEYOND[id].includes(zone);
  }

  /**
   * The Med Bay's door parts for each of the crew as they come to it, and shuts behind them. The player who runs in after
   * them is not shut in there. Those behind it, once it is shut, are in their pods.
   */
  private podDoor(): void {
    const { cast, orion, scene } = this.d;
    const { autos } = scene.ship;
    const p = scene.player.rig.position;
    const inside = (x: number, z: number) => zoneAt(x, z) === 'medBay';
    let open = inside(p.x, p.z) || (orion.here && inside(orion.gait.x, orion.gait.z));
    const [near, past] = LOCKDOWN.POD_DOOR;
    for (const who of CREW_IDS) {
      if (!cast.isHere(who)) continue;
      const { x, z } = cast.get(who).object.position;
      if (Math.hypot(x - POD_DOOR.at, z - POD_DOOR.centre) < (x > POD_DOOR.at ? near : past)) open = true;
    }
    if (open) autos.held.add('medBay');
    else autos.held.delete('medBay');
    if (open || autos.openness('medBay') > 0) return;
    for (const who of CREW_IDS) {
      if (!cast.isHere(who)) continue;
      const { x, z } = cast.get(who).object.position;
      if (inside(x, z)) cast.hide(who);
    }
  }

  private shutters(dt: number): void {
    const { d, t, script } = this;
    if (t < script.closing) return;
    const { bulkheads } = d.scene.ship.story;
    const p = d.scene.player.rig.position;
    const share = (t - script.closing) / (script.shut - script.closing);
    let moving = 0;
    let shut = 0;
    for (const id of BULKHEAD_IDS) {
      const down = bulkheads.down(id);
      if (down >= 1) {
        shut++;
        continue;
      }
      let to = bulkheadDown(id, share);
      if (to <= 0) continue;
      if (down <= 0) bulkheads.warn(id, 'spin');
      const height = bulkheads.gap(id) / (1 - down);
      if (this.holds(id)) to = Math.min(to, Math.max(down, 1 - LOCKDOWN.HELD_AT / height));
      const next = Math.max(down, Math.min(to, down + dt / LOCKDOWN.LET_GO));
      if (next > down) moving++;
      bulkheads.set(id, next);
      if (next < 1) continue;
      bulkheads.warn(id, 'shut');
      const at = bulkheads.at(id);
      ShipSounds.bulkhead(1 - THREE.MathUtils.smoothstep(Math.hypot(at.x - p.x, at.z - p.z), 4, 26));
      if (!d.scene.player.held) d.stage.rig.hit(0.12);
    }
    if (shut === BULKHEAD_IDS.length || t > script.shut + 0.05) {
      // The klaxon stops with the last of them; one that is still held open comes down without it.
      this.sound?.stop(0.25);
      this.sound = null;
      return;
    }
    this.sound ??= ShipSounds.startLockdown();
    // Loud as it starts, and then under what is being said.
    this.sound.set(1 - 0.45 * THREE.MathUtils.smoothstep(t, script.closing + 1.5, script.closing + 4), Math.min(1, moving / 3));
  }

  /** Whether every bulkhead is on the deck. */
  get shut(): boolean {
    const { bulkheads } = this.d.scene.ship.story;
    return BULKHEAD_IDS.every((id) => bulkheads.down(id) >= 1);
  }

  /** The way on is open for another go at it: put away, and quiet. */
  reset(): void {
    this.t = -1;
    this.sound?.stop(0.05);
    this.sound = null;
    this.glance.stop();
    this.d.scene.ship.autos.held.delete('medBay');
  }
}
