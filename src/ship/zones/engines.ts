import { buildShell } from '../interior/zoneShell';
import type { ZoneBuild } from '../interior/zoneKit';

/** The two engine rooms (DECISIONS D-50), mirror images of each other: `side` is -1 for port, +1 for starboard. */
export const ENGINE_KIT_PIECES: string[] = [];

export async function buildEngine(z: ZoneBuild, _side: -1 | 1): Promise<void> {
  await buildShell(z);
}
