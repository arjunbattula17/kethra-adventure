import { buildShell } from '../../interior/zoneShell';
import type { ZoneBuild } from '../../interior/zoneKit';

export async function buildLifeSupport(z: ZoneBuild): Promise<void> {
  await buildShell(z);
}
