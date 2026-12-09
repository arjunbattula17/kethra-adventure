import { buildShell } from '../interior/zoneShell';
import type { ZoneBuild } from '../interior/zoneKit';

/** The Cargo Hold (DECISIONS D-50): crates, barrels and cages no taller than 1.3 m, so the whole hold reads from its door. */
export const CARGO_KIT_PIECES: string[] = [];

export async function buildCargo(z: ZoneBuild): Promise<void> {
  await buildShell(z);
}
