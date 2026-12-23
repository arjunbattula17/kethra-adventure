import { buildShell } from '../../interior/zoneShell';
import type { ZoneBuild } from '../../interior/zoneKit';

export async function buildSecurity(z: ZoneBuild): Promise<void> {
  await buildShell(z);
}
