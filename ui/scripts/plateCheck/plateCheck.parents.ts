/**
 * plateCheck.parents -- the parent socket of each switch standard the plate check builds a board with.
 */

import { socketBandParent } from '@/components/viewport/shell/socketSolid';
import type { SocketVariant, SwitchType } from '@/types/keyboardTypes';

/** The parent sockets the plate check builds with: one per switch standard (MX, Choc V2, Choc V1), the parent its band
 * is read from (`socketBandParent`). */
export const PLATE_CHECK_PARENTS = {
  mx: socketBandParent('MX'),
  choc: socketBandParent('ChocV2'),
  choc_v1: socketBandParent('ChocV1'),
} as const satisfies Record<string, { switchType: SwitchType; socketVariant: SocketVariant }>;

export type PlateCheckParentId = keyof typeof PLATE_CHECK_PARENTS;
