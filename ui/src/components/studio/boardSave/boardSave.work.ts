/**
 * boardSave.work -- the finger assignment a save writes. It is the session's edit of the board's assignment when it has one
 * (`assignmentEditsByBoard`, the assignment as shown), else what the board's file says; the keys the user added join the groups the
 * studio showed them in, and the keys the user deleted keep theirs (the file keeps them, marked removed).
 *
 * Pure but for the reads of the keyboard store. Strictly zero emojis. 100% strict TypeScript.
 */

import {
  type AssignWork, applyAdd, handOfWork, indexSwitches, isOneBody, workFromBoard,
} from '../edit/EditAssign.work';
import type { LykillBoard } from '@/types/lykillBoard';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { withAssignmentEdit } from '@/stores/keyboardStore/keyboardStore.assignmentEdits';
import type { BoardWorkingSet } from './boardSave.workingSet';

/**
 * The work with the adds in it, each added key the work does not name goes where the
 * studio showed it, so the saved board opens as it was saved: a thumb key at the end of its hand's last thumb row, a
 * key the add seated in a finger column (`anatomicalCol`, the column of the slot it was added into, a new extended
 * column included) in that column, and a key with neither in its hand's Neither. The hand is its body's on a
 * two-body board, else the hand the work uses. Every key the work names stays in its group.
 */
function workWithAdds(work: AssignWork, shown: LykillBoard, ws: BoardWorkingSet): AssignWork {
  let next = work;
  const index = indexSwitches(shown);
  for (const sw of ws.added) {
    const hand = isOneBody(shown) ? handOfWork(next) : sw.side === 'right' ? 'right' : 'left';
    const rows = next[hand].thumbRows;
    next = applyAdd(next, hand, sw.id, sw.isThumb
      ? (rows.length === 0 ? { kind: 'thumbRow', row: 0, newRow: true, at: 0 } : { kind: 'thumbRow', row: rows.length - 1, newRow: false, at: rows[rows.length - 1].length })
      : sw.anatomicalCol !== undefined ? { kind: 'column', column: sw.anatomicalCol } : { kind: 'neither' }, index);
  }
  return next;
}

/**
 * The assignment a save of `board` writes: the session's edit of it, else its file's, the keys of `ws.added` in their
 * groups. A deleted key keeps its group: the file keeps its definition, marked removed. `shown` is the board as shown,
 * the adds in and the deletes out.
 */
export function workToSave(board: LykillBoard, shown: LykillBoard, ws: BoardWorkingSet): AssignWork {
  const held = useKeyboardStore.getState().assignmentEditsByBoard[board.id];
  return workWithAdds(held ?? workFromBoard(board), shown, ws);
}

/** The file holds the board's assignment now, and its neither keys' places: the session's edit of it goes, with the
 * places it wrote. */
export function clearSavedAssignmentEdit(boardId: string): void {
  const { assignmentEditsByBoard: edits, neitherPlacesByBoard: places } = useKeyboardStore.getState();
  if (edits[boardId]) useKeyboardStore.setState({ assignmentEditsByBoard: withAssignmentEdit(edits, boardId, null) });
  if (places[boardId]) {
    const rest = { ...places };
    delete rest[boardId];
    useKeyboardStore.setState({ neitherPlacesByBoard: rest });
  }
}
