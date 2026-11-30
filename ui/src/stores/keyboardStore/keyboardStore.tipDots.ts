/**
 * The fingertip dots' actions (`types/keyboardTypes.tipDots.ts`): the Offsets toggle (one undo step, through
 * `updateParams`), the overlay toggle and the dot's selection (the session's, never a step). A dot's move is written by
 * its gizmo and the DOF card as the tip offsets themselves (`withTipOffset`, `boardWellPose.tipOffset.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { TipDotsState } from '@/types/keyboardTypes.tipDots';
import type { KeyboardState } from './types';

type TipDotsActions = Pick<TipDotsState, 'setOffsetsEnabled' | 'setTipOverlayShown' | 'selectTipDot'>;

export function createTipDotsActions(
  set: (partial: Partial<KeyboardState>) => void,
  get: () => KeyboardState,
): TipDotsActions {
  return {
    setOffsetsEnabled: (on) => get().updateParams({ offsetsEnabled: on }),
    setTipOverlayShown: (shown) => set(shown ? { tipOverlayShown: true } : { tipOverlayShown: false, selectedTipDot: null }),
    selectTipDot: (dot) => set(dot
      ? { selectedTipDot: dot, selectedKeyId: null, selectedMembers: [], selectedZone: null, selectedFoot: null, selectedHole: null, selectedWristRest: null }
      : { selectedTipDot: null }),
  };
}
