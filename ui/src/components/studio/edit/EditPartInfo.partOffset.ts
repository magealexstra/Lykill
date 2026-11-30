/**
 * EditPartInfo.partOffset -- a part's two rows of the part-info chart: the seat it is measured against (`referenceSeatOf`,
 * the chart's Board row) and its offset from it (`partSeatOffset`, the Offset row), in the six fields a key's offset
 * from its slot uses (`KeyMove`): x, y, z in mm and pitch, roll, yaw in radians, in the half's own frame (a part set in
 * the faceplate: in the half's anchor's frame, the file's seat read there). The reference
 * is the seat the board file gives the part (a PCB part: the record it stands on); a part the project has not moved
 * stands on its reference (its landing where the file names none), so its offset is zero.
 *
 * Read outside React from the stores' current state; the card subscribes to what changes it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { partHandOf, shownSeatEngine } from '@/stores/keyboardStore/keyboardStore.partSeat';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import type { LykillPartPlanSeat } from '@/types/lykillBoard';
import {
  currentPartSeat, partSeatOffFile,
} from '@/components/viewport/mountToWall';
import {
  partBuiltNow, partCategoryOf, partLandingSeat, partOptionNow, partSeatsNow, partStopNow, partWallsNow, standingPose,
} from '@/components/viewport/mountToWall/mountToWall.standing';
import { pcbPartSeatsOf } from '@/components/viewport/mountToWall/mountToWall.pcbSeat';
import { pushedOut } from '@/components/viewport/mountToWall/mountToWall.snap';
import { hasOneBody, seatForHalf } from '@/components/viewport/mountToWall/mountToWall.seat';
import { seatBoxOf } from '@/components/viewport/mountToWall/mountToWall.box';
import type { KeyMove } from '@/stores/keyboardStore/selectionActions/selectionActions.groupView';
import { wrappedDeg } from '@/data/wrappedDeg';

const DEG_TO_RAD = Math.PI / 180;

/**
 * The seat `part` is measured against, in the half's frame: the board file's seat, else the part's landing point
 * (`partLandingSeat`); `null` where neither is known (a faceplate part's landing before its engine reports it).
 */
export function referenceSeatOf(part: SelectedPart): LykillPartPlanSeat | null {
  const { activeBoard: board, activeBoardId } = useBoardStore.getState();
  const k = useKeyboardStore.getState();
  const category = partCategoryOf(k, part);
  if (category === 'pcb') {
    return board ? pcbPartSeatsOf(board, part.side, k.parts, undefined, k.switchType).find((p) => p.part.id === part.id)?.seat ?? null : null;
  }
  const hand = partHandOf(board?.topology.bodies, part.side);
  const filed = seatForHalf(partSeatsNow(part.id, board?.id === activeBoardId ? board : null, {}, shownSeatEngine(k)), hand, hasOneBody(board?.topology.bodies));
  // In the faceplate: the file's seat (else the landing) as it reads now, on the half's anchor.
  if (category === 'faceplate') {
    const reference = filed ?? partLandingSeat(k, part);
    return reference && !('wall' in reference) ? reference : null;
  }
  if (!filed) return partLandingSeat(k, part);
  // A wall: the file's seat as the build would stand it, drawn in to its sleeve's stop as `currentPartSeat` draws it.
  const built = partBuiltNow(part);
  const option = partOptionNow(k, part.id);
  if (!built || !option) return null;
  const box = seatBoxOf(option);
  if ('missing' in box) return null;
  const pose = standingPose(filed, built, partWallsNow(part.side), box, hand, option.mount?.wallFace ?? null);
  return pose ? pushedOut(pose, box, built.datumZ, -partStopNow(k, part)) : null;
}

const ZERO: KeyMove = { offsetX: 0, offsetY: 0, offsetZ: 0, rotX: 0, rotY: 0, rotZ: 0 };

/**
 * `part`'s offset from its reference seat; `null` where it cannot be read: the part has no seat yet, or its reference
 * is not known (`referenceSeatOf`).
 */
export function partSeatOffset(part: SelectedPart): KeyMove | null {
  const k = useKeyboardStore.getState();
  const now = currentPartSeat(k, part);
  if (!now) return null;
  if (!partSeatOffFile(k, part)) return ZERO;
  const reference = referenceSeatOf(part);
  if (!reference) return null;
  return {
    offsetX: now.x - reference.x,
    offsetY: now.y - reference.y,
    offsetZ: now.z - reference.z,
    rotX: ((now.pitchDeg ?? 0) - (reference.pitchDeg ?? 0)) * DEG_TO_RAD,
    rotY: ((now.rollDeg ?? 0) - (reference.rollDeg ?? 0)) * DEG_TO_RAD,
    rotZ: wrappedDeg(now.yawDeg - reference.yawDeg) * DEG_TO_RAD,
  };
}
