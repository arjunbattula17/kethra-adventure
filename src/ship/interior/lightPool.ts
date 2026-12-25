import * as THREE from 'three';
import { isCool } from './power';
import type { Fixture } from './zoneKit';
import type { ZoneId } from './shipLayout';

/**
 * The ship's lamps beyond the Watch Room, lit by a fixed handful of point lights (DECISIONS D-50).
 *
 * three.js writes every light into every lit shader, and compiles the number of lights in: a light
 * added, removed or switched off at runtime recompiles the whole ship mid-game. So the count never
 * changes. Every lamp in the ship is a fixture (a place, a colour, a strength) whose lens glows on
 * its own material; the pool's lights stand in the fixtures nearest the player that are in view,
 * and are moved as the player walks. A light that changes fixture fades out where it was and in
 * where it goes, so the move is never seen, and none is ever switched off: an idle one is at zero.
 */
const REASSIGN_SECONDS = 0.25;
const FADE_PER_SECOND = 3.5;
/** The colour the lamps' light goes to on emergency power: DESIGN.md's "Wren lamp", deeper, since the blackout's grade cools it again. */
const BACKUP_AMBER = new THREE.Color(0xff9a3c);

interface Slot {
  light: THREE.PointLight;
  fixture: Fixture | null;
  /** The fixture it is fading toward, once it has faded out of the one it holds. */
  next: Fixture | null;
  /** 0 dark, 1 at its fixture's strength. */
  level: number;
}

export class LightPool {
  readonly lights: THREE.PointLight[] = [];
  private readonly slots: Slot[] = [];
  private readonly fixtures: Fixture[];
  private since = REASSIGN_SECONDS;
  /** How many fixtures there were at the last look: one added or taken away is looked at straight away. */
  private known = -1;
  /** The last of them, so that one put out and another lit in the same frame is noticed in it. */
  private latest: Fixture | undefined;
  /** The ship's power, as a multiple of each fixture's strength (ShipPower's practical level). */
  gain = 1;
  /** How far the ship is into the blackout (ShipPower.blackout): how far the light has gone to amber. */
  backup = 0;

  constructor(scene: THREE.Scene, fixtures: Fixture[], count: number, ownLight: Set<object>) {
    this.fixtures = fixtures;
    for (let i = 0; i < count; i++) {
      const light = new THREE.PointLight(0xffe2b8, 0, 9, 2);
      light.name = `pool-light-${i}`;
      // The pool sets its own strength from the ship's power: the stages leave it alone.
      ownLight.add(light);
      scene.add(light);
      this.lights.push(light);
      this.slots.push({ light, fixture: null, next: null, level: 0 });
    }
  }

  /** Moves the lights to the fixtures nearest (x, y, z) among the zones in view, and steps the fades. */
  update(dt: number, x: number, y: number, z: number, visible: Set<ZoneId>): void {
    this.since += dt;
    if (this.since >= REASSIGN_SECONDS || this.fixtures.length !== this.known || this.fixtures[this.known - 1] !== this.latest) {
      this.since = 0;
      this.known = this.fixtures.length;
      this.latest = this.fixtures[this.known - 1];
      this.assign(x, y, z, visible);
    }
    for (const s of this.slots) {
      if (s.next !== s.fixture) {
        s.level = s.next?.cue ? 0 : Math.max(0, s.level - dt * FADE_PER_SECOND);
        if (s.level <= 0) {
          s.fixture = s.next;
          if (s.fixture?.cue) s.level = 1;
          if (s.fixture) {
            s.light.position.set(s.fixture.x, s.fixture.y, s.fixture.z);
            s.light.distance = s.fixture.distance;
          }
        }
      } else if (s.fixture) s.level = Math.min(1, s.level + dt * FADE_PER_SECOND);
      // A cutscene's lamp may swing.
      if (s.fixture?.cue) s.light.position.set(s.fixture.x, s.fixture.y, s.fixture.z);
      this.shine(s);
    }
  }

  /** A light's strength and colour for the fixture it stands in, as the ship's power has them. */
  private shine({ light, fixture, level }: Slot): void {
    light.intensity = fixture ? fixture.intensity * level * (fixture.own ? 1 : this.gain) : 0;
    if (!fixture) return;
    light.color.setHex(fixture.color);
    // A lamp's light only: a screen's or the drive core's keeps its colour.
    if (this.backup > 0 && !fixture.own && !isCool(light.color)) light.color.lerp(BACKUP_AMBER, this.backup);
  }

  /** Keeps only the first `count` lights: the Performance tier's budget, found after the ship was built. */
  shrink(count: number): Slot[] {
    const gone = this.slots.splice(count);
    for (const s of gone) s.light.removeFromParent();
    this.lights.length = Math.min(this.lights.length, count);
    return gone;
  }

  grow(scene: THREE.Scene, slots: Slot[]): void {
    for (const s of slots) {
      Object.assign(s, { fixture: null, next: null, level: 0 });
      s.light.intensity = 0;
      scene.add(s.light);
      this.lights.push(s.light);
      this.slots.push(s);
    }
    this.since = REASSIGN_SECONDS;
  }

  /** Puts every light on its fixture at once, with no fade: for a save that resumes somewhere. */
  settle(x: number, y: number, z: number, visible: Set<ZoneId>): void {
    this.assign(x, y, z, visible);
    for (const s of this.slots) {
      s.fixture = s.next;
      s.level = s.fixture ? 1 : 0;
      if (s.fixture) {
        s.light.position.set(s.fixture.x, s.fixture.y, s.fixture.z);
        s.light.distance = s.fixture.distance;
      }
      this.shine(s);
    }
  }

  private assign(x: number, y: number, z: number, visible: Set<ZoneId>): void {
    // The nearest fixtures, as many as there are lights.
    const wanted: { f: Fixture; d: number }[] = [];
    for (const f of this.fixtures) {
      if (!visible.has(f.zone)) continue;
      const far = (f.x - x) ** 2 + (f.y - y) ** 2 * 0.25 + (f.z - z) ** 2;
      const d = f.keep ? Math.max(0, Math.sqrt(far) - f.keep) ** 2 : far;
      if (wanted.length < this.slots.length) wanted.push({ f, d });
      else {
        let worst = 0;
        for (let i = 1; i < wanted.length; i++) if (wanted[i].d > wanted[worst].d) worst = i;
        if (d < wanted[worst].d) wanted[worst] = { f, d };
      }
    }
    // A light already on a wanted fixture stays; the rest take what is left.
    const free = new Set(wanted.map((w) => w.f));
    const idle: Slot[] = [];
    for (const s of this.slots) {
      if (s.next && free.has(s.next)) free.delete(s.next);
      else idle.push(s);
    }
    // A cutscene's lamp takes the dimmest of the lights that are free, so what it leaves is least missed.
    const left = [...free].sort((a, b) => (a.cue ? 1 : 0) - (b.cue ? 1 : 0));
    idle.sort((a, b) => a.light.intensity - b.light.intensity);
    for (const s of idle) s.next = left.pop() ?? null;
  }
}
