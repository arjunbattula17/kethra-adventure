import { buildShell } from '../interior/zoneShell';
import type { ZoneBuild } from '../interior/zoneKit';

/** The Drive Core (DECISIONS D-50): the tall core behind its railings, faint in the blackout and brighter once the power is routed. */
export interface DriveCore {
  /** How much power the core has, 0 (the blackout) to 1. */
  setPower(k: number): void;
}

export const CORE_KIT_PIECES: string[] = [];

export async function buildDriveCore(z: ZoneBuild): Promise<DriveCore> {
  await buildShell(z);
  return { setPower() {} };
}
