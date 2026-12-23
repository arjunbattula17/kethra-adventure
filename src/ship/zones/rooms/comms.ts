import { buildShell } from '../../interior/zoneShell';
import type { ZoneBuild } from '../../interior/zoneKit';

export async function buildComms(z: ZoneBuild): Promise<void> {
  await buildShell(z);
}
