/**
 * EditNudgeSection.flatLevel -- THE PLACE LEVEL'S LIFT AND TILT: the reason lift (Z) and tilt (Pitch, Roll) are off while
 * a finger key is selected on the place level (the flat layout with no Hand Pose). The flat plane holds no height and no
 * tilt, so a move of a finger key there writes its shift and spin in the plane alone (`keyPlaceWrites`); a lift or a
 * tilt would write nothing. The hand pose level and the welled level lay a full move after their pose, so they have
 * none of this. The level is read the way the move's write reads it (`moveLevelShown`). The steppers, the part-info chart's Reset of
 * those axes and the viewport's Z step keys all take it from here: `useFlatLevelReason` in a component,
 * `flatLevelReasonNow` in an event handler.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { loadedBoardOf, resolveLoadedBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { moveLevelShown } from '@/stores/keyboardStore/selectionActions/selectionActions.keyPlaces';
import type { SelectionMember } from '@/types/keyboardTypes.selectionSet';

/** Shown as the title of the Z, Pitch and Roll controls, and as the console note of a refused Z step key. */
const FLAT_LEVEL_REASON = 'The Flat level holds no height and no tilt: a key moves in the plane (X, Y) and turns about its up (Yaw). Lift and tilt are the Welled level\'s.';

/** The one test: the reason when the level is flat and `members` hold a finger key, else null. */
const reasonFor = (flat: boolean, members: readonly SelectionMember[]): string | null =>
  flat && members.some((m) => m.kind === 'key') ? FLAT_LEVEL_REASON : null;

/** The reason the lift and tilt controls are off for `members` now, or null when they act. */
export function useFlatLevelReason(members: readonly SelectionMember[]): string | null {
  const board = useBoardStore(loadedBoardOf);
  const flat = useKeyboardStore((s) => moveLevelShown(s, board) === 'place');
  return reasonFor(flat, members);
}

/** `useFlatLevelReason` read once, for an event handler. */
export function flatLevelReasonNow(members: readonly SelectionMember[]): string | null {
  return reasonFor(moveLevelShown(useKeyboardStore.getState(), resolveLoadedBoard()) === 'place', members);
}
