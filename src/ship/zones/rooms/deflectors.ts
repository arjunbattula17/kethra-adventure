import { buildShell } from '../../interior/zoneShell';
import type { ZoneBuild } from '../../interior/zoneKit';

export async function buildDeflectors(z: ZoneBuild): Promise<void> {
  await buildShell(z);
}
