/**
 * The wrist rest's selection actions (`types/keyboardTypes.wristRest.ts`): selecting a half's rest, which lets every
 * other selection go, and writing the board's one stored pose. The pose is one field of the board whichever half's
 * rest acts on it (the right half's is the stored pose mirrored, `wristRestPoseFor`); a write is one undo step, or part
 * of the open transaction.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { WristRestSelectionState } from '@/types/keyboardTypes.wristRest';
import type { KeyboardState } from './types';

export type WristRestActions = Pick<WristRestSelectionState, 'selectWristRest' | 'setWristRestPose'>;

export function createWristRestActions(
  set: (partial: Partial<KeyboardState>) => void,
  writeEdit: (nextPartial: Partial<KeyboardState>) => void,
): WristRestActions {
  return {
    selectWristRest: (side) => set(side
      ? { selectedWristRest: side, selectedFoot: null, selectedHole: null, selectedKeyId: null, selectedMembers: [], selectedZone: null, selectedTipDot: null }
      : { selectedWristRest: null }),

    setWristRestPose: (pose) => writeEdit({ wristRestPose: pose ?? undefined }),
  };
}
