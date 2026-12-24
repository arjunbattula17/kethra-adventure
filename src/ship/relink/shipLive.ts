import { getActiveEngine } from '../../core/EngineRegistry';
import { bus } from '../../core/EventBus';
import { ShipSounds } from '../../audio/shipSounds';
import { LAMP_RED } from '../interior/roomKit';
import { LOCKED_IDS } from '../interior/shipLayout';
import type { Ship } from '../interior/shipBuild';
import type { SystemKind } from './board';

/**
 * What a joined circuit does in the ship itself, while the board is still being wired: the board
 * shows each system coming up on its plan (art.ts paintShipLive), and the ship behind the panel
 * answers too.
 *
 *   door locks      every locked door's lamp, and every hotwire box's, shows red: locked, and powered;
 *                   the strips light on the doors that will open by themselves
 *   air plant       the ventilation starts (and stops again if the wire is taken out)
 *   radio           a burst of static
 *   consoles        a relay closes
 *   commons lights  a lamp's tick; the lights themselves wait for the whole bus (the director's
 *                   lightsReturn, once the board is solved)
 *
 * Each change is also sent on the bus as 'relink:live' { system, on } for anything else that wants
 * it. When the board is solved the ventilation started here stops, so the lights' return begins from
 * silence, and the director takes the ship from there.
 */
export class ShipLive {
  private readonly on = new Set<SystemKind>();
  private stopVent: (() => void) | null = null;

  set(system: SystemKind, on: boolean): void {
    if (this.on.has(system) === on) return;
    if (on) this.on.add(system);
    else this.on.delete(system);
    bus.emit('relink:live', { system, on });
    if (system === 'doors') this.doorLamps(on);
    else if (system === 'air') {
      if (on) this.stopVent ??= ShipSounds.startVent();
      else this.quiet();
    } else if (!on) return;
    else if (system === 'radio') ShipSounds.crackle(0.6);
    else if (system === 'consoles') ShipSounds.relay();
    else ShipSounds.lampTick();
  }

  /** The board is solved: every door shows red whichever way it was solved, and the ventilation hands over. */
  finish(): void {
    this.doorLamps(true);
    this.quiet();
  }

  /** The panel is gone for good. */
  dispose(): void {
    this.quiet();
  }

  private quiet(): void {
    this.stopVent?.();
    this.stopVent = null;
  }

  private doorLamps(on: boolean): void {
    const scene = getActiveEngine()?.getCurrentScene() as { ship?: Ship } | null | undefined;
    const ship = scene?.ship;
    if (!ship) return;
    const colour = on ? LAMP_RED : null;
    for (const id of LOCKED_IDS) {
      ship.doors[id].setLamp(colour);
      ship.boxes[id].lamp.set(colour, 1.4);
    }
    ship.autos.setCircuit(on);
  }
}
