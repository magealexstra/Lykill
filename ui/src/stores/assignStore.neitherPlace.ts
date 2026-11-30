/**
 * A KEY MADE NEITHER IN THE APP TAKES ITS PLACE AT THE ACT. A neither key with no place stands by the facing-edge rule,
 * which reads the hand's finger keys; so the Assign act that puts a key in a hand's neither group writes, in the same
 * undo step, where it now stands on its hand's anchor (`neitherPlacesByBoard`, untented, its own move left out so the
 * move stays laid on it). From then on it rides the anchor and reads no key: a key's move moves nothing of it. A key
 * the act takes out of neither leaves its place. A key added into a neither group (the neither plus, the picker's Add)
 * takes its place the same way, in the add's own write (`neitherPlacesAfter`, which `assignStore.adds.ts` calls). A Save writes the places into the file (`boardSave.neither.ts`) and
 * the board's entry leaves the session.
 *
 * Only a board the well poses has an anchor: on any other no place is written, and the key stands as the flat layout
 * puts it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, NeitherPlace } from '@/types/lykillBoard';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { overrideWithoutMoves } from '@/stores/keyboardStore/selectionActions/selectionActions.boardAdjustments';
import { posedWelled } from '@/components/studio/boardSave/boardSave.stamp';
import { placeOnHandAnchor, untentedNodes } from '@/components/studio/boardSave/boardSave.neither';
import { ASSIGN_HANDS, type AssignWork } from '@/components/studio/edit/EditAssign.work';
import type { KeyRenameMap } from '@/stores/keyboardStore/keyboardStore.renameKeys';

/** The keys of `work`'s neither groups. */
export const neitherOf = (work: AssignWork): Set<string> => new Set(ASSIGN_HANDS.flatMap((hand) => work[hand].neither));

/** The session's neither places a write makes (`null`: they stay as they are), and the new neither keys the pose gave no place. */
export interface NeitherPlaceWrite {
  places: Pick<KeyboardState, 'neitherPlacesByBoard'> | null;
  unplaced: string[];
}

/**
 * The session's neither places of board `boardId` (its file `board`) once each key of `added`, new in a neither group,
 * takes its place on its hand's anchor where it stands under `state` (the state with the write that made it neither
 * laid on), and each key of `taken` leaves its place (see the file's head). Pure: the caller writes the places in the
 * same undo step as the write that made the keys neither. Both the Assign act and an add of a neither key place this way.
 */
export function neitherPlacesAfter(
  state: KeyboardState, boardId: string, board: LykillBoard | undefined, added: readonly string[], taken: readonly string[],
): NeitherPlaceWrite {
  const own = state.neitherPlacesByBoard[boardId] ?? {};
  const next: Record<string, NeitherPlace> = Object.fromEntries(Object.entries(own).filter(([id]) => !taken.includes(id)));
  const unplaced: string[] = [];
  if (added.length > 0 && board && posedWelled(state, board)) {
    // The keys as they stand now, each new neither key's moves left out (the file's and the user's: they stay laid on the
    // place, as on any key).
    const keyOverrides = { ...state.keyOverrides };
    const boardCurvedAdjustments = { ...state.boardCurvedAdjustments };
    for (const id of added) {
      if (keyOverrides[id]) keyOverrides[id] = overrideWithoutMoves(keyOverrides[id], true) ?? {};
      delete boardCurvedAdjustments[id];
    }
    const byId = new Map(untentedNodes({ ...state, keyOverrides, boardCurvedAdjustments }, board).map((n) => [n.keyId, n]));
    for (const id of added) {
      const node = byId.get(id);
      const place = node ? placeOnHandAnchor(node) : null;
      if (place) next[id] = place;
      else unplaced.push(id);
    }
  }
  const changed = Object.keys(next).length !== Object.keys(own).length || Object.entries(next).some(([id, p]) => own[id] !== p);
  if (!changed) return { places: null, unplaced };
  const rest = { ...state.neitherPlacesByBoard };
  if (Object.keys(next).length > 0) rest[boardId] = next;
  else delete rest[boardId];
  return { places: { neitherPlacesByBoard: rest }, unplaced };
}

/**
 * After the act from `before` to `after` is written on board `boardId` (its renames `renames` made): each key it put in
 * a neither group takes its place on its hand's anchor where it now stands, and each key it took out leaves its place,
 * in the same undo step (see the file's head). The keys the pose gave no place (`null` with none).
 */
export function placeNewNeitherKeys(boardId: string, before: AssignWork, after: AssignWork, renames: KeyRenameMap): string[] | null {
  const rename = (id: string): string => renames.get(id) ?? id;
  const was = new Set([...neitherOf(before)].map(rename));
  const is = new Set([...neitherOf(after)].map(rename));
  const added = [...is].filter((id) => !was.has(id));
  const taken = [...was].filter((id) => !is.has(id));
  const { places, unplaced } = neitherPlacesAfter(useKeyboardStore.getState(), boardId, useBoardStore.getState().boards[boardId], added, taken);
  if (places) useKeyboardStore.setState(places);
  return unplaced.length > 0 ? unplaced : null;
}
