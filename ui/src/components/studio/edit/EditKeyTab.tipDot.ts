/**
 * EditKeyTab.tipDot -- THE FINGERTIP SEAM of the DOF card: what it acts on while a fingertip dot is selected
 * (`activeTipDotOf`), handed to the card through the plane seam (`usePlaneEditSource`, `EditKeyTab.group.tsx`) with the
 * three axes open: its name (the finger, and an extended column's link), its offset in mm (spread toward the board's
 * centre, setback away from the typist, height up), a step along the hand's own axes before its tent as the gizmo's
 * handles run (`tipOffsetMovedBy`, X mirrored on a right half), each one undo step, a Reset per axis, and an extended
 * column's link to its finger (`withTipLink`). A dot takes no turn.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { activeTipDotOf } from '@/types/keyboardTypes.tipDots';
import type { TipOffsetMm, TipTarget } from '@/types/lykillSkra';
import { extendedColumnN, extendedFingerOf, isExtendedColumn } from '@/types/keyboardTypes.anatomicalColumn';
import { tipOffsetOf, withTipLink } from '@/components/viewport/boardWellPose';
import { tipOffsetMovedBy, writeTipOffset } from '@/components/viewport/SelectionGizmo';
import type { PlaneEditSource } from './EditKeyTab.types';

/** Why a fingertip dot takes no turn. */
const TIP_REASON = 'A fingertip dot moves along X, Y and Z in its hand\'s own axes (sideways, along the columns, up): it takes no turn.';

/** A dot's name: its finger, or its extended column's finger and number. */
function tipNameOf(target: TipTarget): string {
  if (isExtendedColumn(target)) return `Extended ${extendedFingerOf(target)} ${extendedColumnN(target)} fingertip`;
  return `${target.charAt(0).toUpperCase()}${target.slice(1)} fingertip`;
}

/** The fingertip seam (see the header): null while no dot is the selection. */
export function useTipDotEditSource(): PlaneEditSource | null {
  const active = useKeyboardStore(activeTipDotOf);
  const tipOffsets = useKeyboardStore((s) => s.tipOffsets);
  return useMemo((): PlaneEditSource | null => {
    if (!active) return null;
    const { side, target } = active;
    const offset = tipOffsetOf(tipOffsets, target);
    const extended = isExtendedColumn(target) ? target : undefined;
    const finger = extendedFingerOf(extended);
    const linked = extended ? tipOffsets.extended[extended]?.linked ?? true : null;
    const write = (next: TipOffsetMm): void => writeTipOffset(target, next);
    return {
      side,
      at: { x: offset.spreadMm, y: offset.setbackMm },
      name: extended ? `${tipNameOf(target)} (${linked ? `linked to ${finger}` : 'unlinked'})` : tipNameOf(target),
      reason: TIP_REASON,
      takesZ: true,
      step: (dx: number, dy: number, dz: number) => {
        if (dx !== 0 || dy !== 0 || dz !== 0) write(tipOffsetMovedBy(tipOffsetOf(useKeyboardStore.getState().tipOffsets, target), [dx, dy, dz], side));
      },
      tip: {
        offset,
        resetAxis: (axis: 0 | 1 | 2) => write({
          spreadMm: axis === 0 ? 0 : offset.spreadMm, setbackMm: axis === 1 ? 0 : offset.setbackMm, heightMm: axis === 2 ? 0 : offset.heightMm,
        }),
        ...(extended && finger && linked !== null ? {
          link: {
            finger,
            linked,
            set: (on: boolean) => {
              const store = useKeyboardStore.getState();
              store.updateParams({ tipOffsets: withTipLink(store.tipOffsets, extended, on) });
            },
          },
        } : {}),
      },
    };
  }, [active, tipOffsets]);
}
