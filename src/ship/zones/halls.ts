import { buildShell } from '../interior/zoneShell';
import type { ZoneBuild } from '../interior/zoneKit';

/** The hallways (DECISIONS D-50): each is its shell, its wayfinding signs and whatever breaks up its length. */
export const HALL_KIT_PIECES: string[] = [];

export async function buildHall(z: ZoneBuild): Promise<void> {
  await buildShell(z);
}
