/**
 * EditPartInfo.reset -- a chart column's Reset: that axis's offset back to zero on every member of the selection, the
 * other five kept, one undo step. The keys the card's master Reset reads (the set's keys, or the row, column or thumb
 * scope's, else the one key) take it on their override or thumb delta, under Both their twins too
 * (`resetKeyOverrideAxis`); a part's seat takes that axis from its reference seat (`referenceSeatOf`) through its
 * category's constraint (`partStepSeat`): a turn sets the one angle, a shift the one coordinate, as far as the
 * constraint lets it (a part on a wall slides along its wall). A part set in the faceplate holds its seat in the frame of
 * the key it rides, the reference read there too, so its one field is set to the reference's, the key kept.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { scopeEditIdsOf } from '@/stores/keyboardStore/selectionActions/selectionActions.scope';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import type { LykillPartPlanSeat, LykillPartSeat } from '@/types/lykillBoard';
import { currentPartSeat } from '@/components/viewport/mountToWall';
import { partStepSeat } from '@/components/viewport/mountToWall/mountToWall.move';
import { partCategoryOf } from '@/components/viewport/mountToWall/mountToWall.standing';
import { seatTurnOf } from '@/components/viewport/mountToWall/mountToWall.seat';
import { CHART_AXES } from './EditPartInfo.read';
import { partSeatOffset, referenceSeatOf } from './EditPartInfo.partOffset';

/** The seat coordinate each shifting column reads. */
const SEAT_PLACE: Record<number, 'x' | 'y' | 'z'> = { 0: 'x', 1: 'y', 2: 'z' };

/** The seat angle each turning column reads. */
const SEAT_ANGLE: Record<number, 'pitchDeg' | 'rollDeg' | 'yawDeg'> = { 3: 'pitchDeg', 4: 'rollDeg', 5: 'yawDeg' };

/** `part`'s seat with column `axis`'s offset taken off; null where it has none to take off or no seat to read. */
function partAxisSeat(part: SelectedPart, axis: number): LykillPartSeat | null {
  const k = useKeyboardStore.getState();
  const seats = k.partSeatsByBoard;
  if (partCategoryOf(k, part) === 'faceplate') {
    const now = currentPartSeat(k, part);
    const ref = referenceSeatOf(part);
    if (!now || !ref) return null;
    const field = axis < 3 ? SEAT_PLACE[axis] : SEAT_ANGLE[axis];
    return { ...now, [field]: ref[field] ?? 0 };
  }
  if (axis < 3) {
    const off = partSeatOffset(part);
    if (!off) return null;
    const shift = new THREE.Vector3().setComponent(axis, -off[CHART_AXES[axis].field]);
    return partStepSeat(k, part, shift, new THREE.Quaternion(), undefined, seats);
  }
  const now = currentPartSeat(k, part);
  const ref = referenceSeatOf(part);
  if (!now || !ref) return null;
  const angle = SEAT_ANGLE[axis];
  const target: LykillPartPlanSeat = { ...now, [angle]: ref[angle] ?? 0 };
  const turn = seatTurnOf(target).multiply(seatTurnOf(now).invert());
  return partStepSeat(k, part, new THREE.Vector3(), turn, undefined, seats);
}

/** Column `axis`'s Reset over the selection's keys (`keyIds` for a set, else the scope's or the one key) and `parts`. */
export function resetChartAxis(axis: number, keyIds: readonly string[] | null, parts: readonly SelectedPart[]): void {
  const store = useKeyboardStore.getState();
  const ids = keyIds ?? scopeEditIdsOf(store) ?? (store.selectedKeyId ? [store.selectedKeyId] : []);
  const seats = parts.flatMap((part) => {
    const seat = partAxisSeat(part, axis);
    return seat ? [{ part, seat }] : [];
  });
  store.startTransaction();
  store.resetKeyOverrideAxis(ids, CHART_AXES[axis].field);
  for (const { part, seat } of seats) store.setPartSeat(part, seat, store.activeBorderSide);
  store.commitTransaction();
}
