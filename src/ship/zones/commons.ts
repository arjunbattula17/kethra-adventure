import * as THREE from 'three';
import { STATUS_COLUMN, ZONES } from '../interior/shipLayout';
import { buildShell } from '../interior/zoneShell';
import { block, box3 } from '../interior/zoneKit';
import type { ZoneBuild } from '../interior/zoneKit';

/**
 * The Commons (DECISIONS D-50): the hub every way through the ship crosses, 24 m square under a
 * 9 m ceiling with a ring of high windows, and in its middle the ship status column.
 */
export interface StatusColumn {
  /**
   * What the column shows: 'fault' flickers red (the blackout), and 'lit' draws the ship's outline
   * with `k` of its sections powered, 0 to 1, bow to stern.
   */
  set(state: 'fault' | 'lit', k?: number): void;
}

export const COMMONS_KIT_PIECES: string[] = [];

export async function buildCommons(z: ZoneBuild): Promise<StatusColumn> {
  const r = ZONES.commons;
  const { kit, group, colliders } = z;
  await buildShell(z);
  const C = STATUS_COLUMN;
  block(group, new THREE.CylinderGeometry(C.radius, C.radius, r.height, 28), kit.m.panel, C.x, r.height / 2, C.z);
  colliders.push(box3(C.x - C.radius, 0, C.z - C.radius, C.x + C.radius, r.height, C.z + C.radius));
  return { set() {} };
}
