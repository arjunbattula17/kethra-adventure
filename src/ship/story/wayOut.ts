import type { WakeDirector } from '../wake/WakeDirector';
import type { Fixture } from '../interior/zoneKit';
import type { TriedId } from '../zones/bulkheads';
import { ShipSounds } from '../../audio/shipSounds';
import { LOCKDOWN } from '../../content/tuning';
import type { StringKey } from '../../content/strings';
import { saysFor } from '../../ui/say';
import { UIManager } from '../../ui/UIManager';
import { motion } from '../../motion';
import { strikeSeconds } from './strikeScript';

/** The two bulkheads ORION tries: where the player stands for each, and where it stands to have a slab at the panel. */
const TRIES: Record<TriedId, { stand: { x: number; z: number }; by: { x: number; z: number } }> = {
  spine: { stand: { x: -15.0, z: 6.0 }, by: { x: -16.25, z: 5.2 } },
  port: { stand: { x: -23.3, z: 14.4 }, by: { x: -24.2, z: 16.15 } },
};

/** The parts of the ship whose lamps go together, from the stern forward: which of the Commons' by how far aft they are, then the hall to the bridge corridor. */
const PARTS = [
  { zone: 'commons', from: 27.5, to: 99 },
  { zone: 'commons', from: 19.5, to: 27.5 },
  { zone: 'commons', from: -99, to: 19.5 },
  { zone: 'foreSpine', from: -99, to: 99 },
] as const;
/** How bright what is left is, once so many parts are out: at the end only the strips are lit, in amber. */
const LEFT = [0.3, 0.2, 0.12, 0.06, 0] as const;

type Stage = 'to-spine' | 'spine' | 'to-port' | 'port' | 'done';

/**
 * "Follow ORION" (the prologue, after lockdown.ts): forward to the bulkhead before the bridge corridor, whose panel says
 * no; back across the Commons to the one into the port passage, which says it too; and the ship going dark a part at a
 * time behind the player all the way. Nothing opens. It ends as ORION runs out of ways to go.
 */
export class WayOut {
  stage: Stage = 'to-spine';
  /** How bright the ship is to be, 0 on its emergency strips alone. */
  light: number = LEFT[0];
  private readonly d: WakeDirector;
  private readonly parts: { lamps: { fixture: Fixture; whole: number }[]; k: number; out: boolean }[];
  /** Runs once each, when their time comes. */
  private after: { left: number; run: () => void }[] = [];
  private waited = 0;
  private failing = false;

  constructor(d: WakeDirector) {
    this.d = d;
    const { fixtures } = d.scene.ship.kit;
    this.parts = PARTS.map(({ zone, from, to }) => ({
      lamps: fixtures.filter((f) => f.zone === zone && !f.own && f.z > from && f.z <= to).map((fixture) => ({ fixture, whole: fixture.intensity })),
      k: 1,
      out: false,
    }));
    this.lead('spine');
  }

  private lead(id: TriedId): void {
    const { stand, by } = TRIES[id];
    this.d.pointAt(this.d.scene.ship.story.bulkheads.panels[id].at, stand, by);
    this.waited = 0;
  }

  private in(seconds: number, run: () => void): void {
    this.after.push({ left: seconds, run });
  }

  private says(key: StringKey): number {
    const seconds = strikeSeconds(key);
    saysFor('orion', key, seconds);
    return seconds;
  }

  update(dt: number): void {
    const { d } = this;
    for (const a of [...this.after]) {
      a.left -= dt;
      if (a.left > 0) continue;
      this.after.splice(this.after.indexOf(a), 1);
      a.run();
    }
    this.lamps(dt);
    const p = d.scene.player.rig.position;
    if (this.stage === 'to-spine') this.reach('spine', dt);
    else if (this.stage === 'to-port') {
      // Half way back across the dark, and nothing being said.
      if (!this.failing && p.z > 13.4 && !UIManager.captionUp) {
        this.failing = true;
        this.says('pro.orion.power');
      }
      this.reach('port', dt);
    }
  }

  /** At a bulkhead: ORION with a slab to the panel, the player near enough to see what it says. */
  private reach(id: TriedId, dt: number): void {
    const { d } = this;
    const { orion } = d;
    const p = d.scene.player.rig.position;
    const { stand, by } = TRIES[id];
    const near = Math.hypot(p.x - stand.x, p.z - stand.z) < LOCKDOWN.TRY_WITHIN;
    // With the player still beyond it, it is not down yet: it comes down behind them, and then it is tried.
    if (!near || d.scene.ship.story.bulkheads.down(id) < 1) return;
    this.waited += dt;
    const there = orion.here && Math.hypot(orion.gait.x - by.x, orion.gait.z - by.z) < 1.1 && orion.mind.parked;
    // It will be there: it goes ahead. Should something have kept it, the panel says no all the same.
    if (!there && this.waited < 3.5) return;
    // Not over the line about the power.
    if (UIManager.captionUp && this.waited < 6) return;
    this.stage = id;
    this.in(0.35, () => {
      ShipSounds.panelNo();
      this.in(0.42, () => d.scene.ship.story.bulkheads.panels[id].refuse());
    });
    this.in(0.35 + 0.42 + LOCKDOWN.THEN, () => (id === 'spine' ? this.sealed() : this.sealedToo()));
  }

  private sealed(): void {
    this.in(this.says('pro.orion.sealed.1') + 0.15, () => {
      this.says('pro.orion.other');
      this.stage = 'to-port';
      this.lead('port');
    });
  }

  private sealedToo(): void {
    this.in(this.says('pro.orion.sealed.2') - 0.35, () => (this.stage = 'done'));
  }

  // ------------------------------------------------------------------ the lights

  /** Each part goes as the player leaves it behind: a breaker somewhere, a stutter, and dark. */
  private lamps(dt: number): void {
    const p = this.d.scene.player.rig.position;
    const B = LOCKDOWN.BEHIND;
    const left = [p.z < PARTS[0].from - B, p.z < PARTS[1].from - B, p.z < 12 - B, this.stage !== 'to-spine' && this.stage !== 'spine' && p.z > 12 + 1.2];
    this.parts.forEach((part, i) => {
      if (!part.out && left[i] && (i === 0 || this.parts[i - 1].out)) {
        part.out = true;
        this.light = LEFT[i + 1];
        ShipSounds.breaker();
        if (i === 0) this.d.scene.ship.table.dark(true);
        this.douse(i);
      }
      if (!part.out || part.k <= 0) return;
      part.k = Math.max(0, part.k - dt / 0.55);
      const time = motion.gameTime;
      const stutter = motion.reduced || part.k <= 0 ? 1 : Math.sin(time * 47) * Math.sin(time * 19.3) > -0.2 ? 1 : 0.15;
      for (const { fixture, whole } of part.lamps) fixture.intensity = whole * part.k * stutter;
    });
  }

  /** The beacons in a part go with it. */
  private douse(i: number): void {
    const { bulkheads } = this.d.scene.ship.story;
    const going = [['aft', 'crewQuarters'], ['survey', 'electrical'], ['staffRoom', 'watch', 'port'], ['spine']] as const;
    for (const id of going[i]) if (bulkheads.down(id) >= 1) bulkheads.warn(id, 'off');
  }

  /** How many parts of the ship are dark, for the tools. */
  get dark(): number {
    return this.parts.filter((part) => part.out).length;
  }

  /** Every lamp as the ship has it: what comes next goes by its own light. */
  restore(): void {
    for (const part of this.parts) for (const { fixture, whole } of part.lamps) fixture.intensity = whole;
    this.d.scene.ship.table.dark(false);
    this.after = [];
  }
}
