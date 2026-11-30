/**
 * DynamicCavityEngine.ts -- the case floor datum of a half with no PCB and no flat wall top (a welled half's
 * wrist rest, the flat gizmos' floor on a non-flat half): the lowest socket point less the cavity height.
 *
 * Each socket's lowest point is its bottom collar (`botCollar`) as the socket solid's critical points give it
 * (`computeSocketCriticalPoints`, the reading the sculpted shell builds its sockets from), at the canonical
 * plate datum the sculpted shell's sockets sit on (`CANONICAL_PLATE_TOP_Z`, equal to `SCULPTED_SOCKET_DATUM_Z`),
 * in the frame the key nodes are given in. Each collar is its key's own switch's, against the board's switch and socket.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { computeSocketCriticalPoints } from '../shell/socketSolid/socketSolid.criticalPoints';
import { CANONICAL_PLATE_TOP_Z } from '../shell/socketSolid/socketSolid.types';
import type { KeyNode, SwitchType } from '@/types/keyboardTypes';

export interface CavityDatumOptions {
  /** The space kept under the lowest socket point, mm. */
  minCavityHeightMm: number;
  /** The board-wide switch and socket a key naming no part takes. */
  switchType: SwitchType;
  socketVariant: string;
}

/** The lowest bottom-collar corner over the nodes' sockets; the plate datum when there is no socket. */
function lowestSocketZ(nodes: readonly KeyNode[], board: Pick<CavityDatumOptions, 'switchType' | 'socketVariant'>): number {
  if (nodes.length === 0) return CANONICAL_PLATE_TOP_Z;
  let minZ = Infinity;
  for (const node of nodes) {
    for (const corner of computeSocketCriticalPoints(node, board).botCollar) {
      if (corner.z < minZ) minZ = corner.z;
    }
  }
  return minZ;
}

/** The floor datum: the lowest socket point less `minCavityHeightMm`. */
export function computeDynamicFloorDatum(nodes: readonly KeyNode[], options: CavityDatumOptions): number {
  return lowestSocketZ(nodes, { switchType: options.switchType, socketVariant: options.socketVariant }) - options.minCavityHeightMm;
}
