/**
 * keyboardStore.keyCounts -- THE ONE COUNT OF A BOARD'S KEYS. Every figure the app shows for how many keys or thumb keys
 * a board has (the viewport's header badge, the Export tab's bill of materials, the board dropdown's badges) comes from
 * the one loop in `data/boardKeyCounts.ts`; a board file carries no count of its own. The count of the board shown
 * walks its effective switches once (`getEffectiveSwitches`: the user's added keys in, the deleted ones out, the shown
 * thumb cluster in place), so it never drifts from what the canvas draws; the board list counts a board no one has
 * opened over its file alone (`keyCountsOfFile`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import { keyCountsOfSwitches, totalKeysOf, type KeyCounts } from '@/data/boardKeyCounts';
import { getEffectiveSwitches, type EffectiveSwitchState } from './keyboardStore.offPcbSwitches';
import type { LykillSide } from '@/types/lykillBoard.side';

/**
 * The keys and thumb keys of `board` per body, as shown under `state`. With no `state`, the board as its file has it
 * (no session edits, no swapped thumb cluster), for a board that is not open.
 */
export function keyCountsOf(board: LykillBoard, state: EffectiveSwitchState = INITIAL_KEYBOARD_STATE): KeyCounts {
  return keyCountsOfSwitches(getEffectiveSwitches(state, board));
}

/**
 * The keys on the halves in `sides`. A one-body board has all its keys in its one body, whichever slot it renders in;
 * a two-body board's keys are counted by their own half.
 */
export function keyCountOnSides(counts: KeyCounts, board: LykillBoard, sides: readonly LykillSide[]): number {
  if (isSingleBodyBoard(board)) return totalKeysOf(counts);
  return sides.reduce((sum, side) => sum + (counts.keys[side] ?? 0), 0);
}
