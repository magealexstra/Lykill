/**
 * EditKeyTab.wristRest -- the wrist rest's source for the plane seam (`usePlaneEditSource`, `EditKeyTab.group.tsx`): the
 * selected rest handed to the DOF card as a member on the desk's plane. Its place is its offsets in its own half's
 * frame (X along the case's front, Y toward the user's opposite, as the half is read); a step along X or Y writes the
 * board's one pose, mirrored for the right half, one undo step. The turn is the Wrist Rest pose card's
 * (`EditWristRestPose.tsx`) and the Rotate tool's.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { WRIST_REST_NO_POSE, wristRestPoseFor } from '@/components/viewport/CaseMeshRenderer/WristRestPlan';
import { wristRestLabel } from '@/components/viewport/CaseMeshRenderer/WristRestMesh.label';
import type { PlaneEditSource } from './EditKeyTab.types';

/** Why a rest takes no step along Z and no turn from the steppers. */
const REST_PLANE_REASON = 'A wrist rest stands on the desk: the steppers move it along X and Y; it turns from the Rotate tool or the Wrist Rest Pose card.';

/** The wrist rest seam: null while no rest is the selection. */
export function useWristRestEditSource(): PlaneEditSource | null {
  const side = useKeyboardStore((s) => s.selectedWristRest);
  const stored = useKeyboardStore((s) => s.wristRestPose);
  return useMemo((): PlaneEditSource | null => {
    if (!side) return null;
    const pose = wristRestPoseFor(side, stored ?? WRIST_REST_NO_POSE);
    return {
      side,
      at: { x: pose.offsetXMm, y: pose.offsetYMm },
      name: wristRestLabel(side),
      reason: REST_PLANE_REASON,
      step: (dx: number, dy: number) => {
        if (dx === 0 && dy === 0) return;
        const store = useKeyboardStore.getState();
        const own = wristRestPoseFor(side, store.wristRestPose ?? WRIST_REST_NO_POSE);
        store.setWristRestPose(wristRestPoseFor(side, {
          angleDeg: own.angleDeg,
          offsetXMm: Number((own.offsetXMm + dx).toFixed(3)),
          offsetYMm: Number((own.offsetYMm - dy).toFixed(3)),
        }));
      },
    };
  }, [side, stored]);
}
