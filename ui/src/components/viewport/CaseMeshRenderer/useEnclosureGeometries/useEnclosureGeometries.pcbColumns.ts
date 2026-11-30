/**
 * PCB standoff column input for `useEnclosureGeometries`.
 *
 * `resolvePcbColumnDatum` is `null` when no PCB is rendered (`selectIsPcbRendered` false), else the
 * rendered PCB datum (`resolveRenderedPcbDatum`, the same call `RealisticPCBSubstrate` mounts the
 * PCB mesh with) for this switch type and this side's board thickness. A pure function so the datum
 * can be measured without rendering the hook.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { resolveRenderedPcbDatum, type RenderedPcbDatum } from '../../enclosure';
import { pcbThicknessMmFor, type LykillBoard } from '@/types/lykillBoard';
import type { SwitchType } from '@/types/keyboardTypes';

export function resolvePcbColumnDatum(
  isPcbRendered: boolean,
  boardMetadata: LykillBoard | null | undefined,
  side: 'left' | 'right',
  switchType: SwitchType,
): RenderedPcbDatum | null {
  if (!isPcbRendered) return null;
  return resolveRenderedPcbDatum(switchType, pcbThicknessMmFor(boardMetadata, side));
}
