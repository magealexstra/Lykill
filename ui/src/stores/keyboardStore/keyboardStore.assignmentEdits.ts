/**
 * The finger assignment as shown, and the one action that writes the session's edits of it
 * (`keyboardTypes.assignmentEdits.ts`). THE SEAM: the assignment a board shows is its file's with the session's edit
 * of it on top (`assignmentEditsByBoard`), and the loaded board is never written. Every reader of the shown assignment
 * (the pose through `resolveRenderBoard`, the engine's gaps and shared columns, the save) reads it through
 * `shownAssignmentOf` and `withShownAssignment`, which hand back the same object for the same inputs so a memo keyed
 * on the board or the assignment holds. `assignmentStepName` names an undo step that changed it.
 * `assignmentEditRefusal` says why an edit may not be written: one naming both hands on a one-body board while Welled
 * stands.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillAssignment, LykillBoard } from '@/types/lykillBoard';
import type { AssignmentEdit, AssignmentEditState } from '@/types/keyboardTypes.assignmentEdits';
import { applyBoardAssignment } from '@/data/boardLoader.assignment';
import { wellRefusalOf } from '@/data/boardCurvability';
import { isErgonomicMode } from '@/data/shapePresets';
import { workFromBoard, workToAssignment } from '@/components/studio/edit/EditAssign.work';
import type { KeyboardState } from './types';

/** The edits a reader holds: by board id. */
type AssignmentEdits = AssignmentEditState['assignmentEditsByBoard'];

const assignmentOfEdit = new WeakMap<AssignmentEdit, LykillAssignment>();
const boardOfEdit = new WeakMap<LykillBoard, WeakMap<AssignmentEdit, LykillBoard>>();

/** The assignment an edit describes, whole or in part; the same object for the same edit. */
function editAsAssignment(edit: AssignmentEdit): LykillAssignment {
  const held = assignmentOfEdit.get(edit);
  if (held) return held;
  const made = workToAssignment(edit);
  assignmentOfEdit.set(edit, made);
  return made;
}

/** The assignment `board` shows: the session's edit of it when there is one, else the file's; undefined with neither. */
export function shownAssignmentOf(
  edits: AssignmentEdits, board: Pick<LykillBoard, 'id' | 'assignment'>,
): LykillAssignment | undefined {
  const edit = edits[board.id];
  return edit ? editAsAssignment(edit) : board.assignment;
}

/**
 * `board` with the assignment it shows carried onto its keys (`applyBoardAssignment`: each key's finger column, thumb
 * flag and each hand's primary thumb), the board itself when it has no edit. Pure; the same board for the same
 * board and edit.
 */
export function withShownAssignment(edits: AssignmentEdits, board: LykillBoard): LykillBoard {
  const edit = edits[board.id];
  if (!edit) return board;
  const byEdit = boardOfEdit.get(board) ?? new WeakMap<AssignmentEdit, LykillBoard>();
  boardOfEdit.set(board, byEdit);
  const held = byEdit.get(edit);
  if (held) return held;
  const made = applyBoardAssignment({ ...board, assignment: editAsAssignment(edit) });
  byEdit.set(edit, made);
  return made;
}

const workOfFile = new WeakMap<LykillBoard, AssignmentEdit>();

/** The assignment as the Assign card and the writers work on it: the edit, else the file's (the same object for the same board). */
export function assignmentWorkOf(edits: AssignmentEdits, board: LykillBoard): AssignmentEdit {
  const edit = edits[board.id];
  if (edit) return edit;
  const held = workOfFile.get(board);
  if (held) return held;
  const made = workFromBoard(board);
  workOfFile.set(board, made);
  return made;
}

/**
 * Why writing `edit` over `board`'s file (null: the file's own assignment) is refused while `mode` stands, or null
 * where it may be written: while Welled stands, an edit that leaves the board not able to be welled (`wellRefusalOf`):
 * one naming both hands on a one-body board, or taking a session's assignment off a board whose file has none.
 */
export function assignmentEditRefusal(
  mode: KeyboardState['ergonomicMode'], board: LykillBoard, edit: AssignmentEdit | null,
): string | null {
  if (!isErgonomicMode(mode)) return null;
  const line = wellRefusalOf({ ...board, assignment: edit ? editAsAssignment(edit) : board.assignment });
  return line === null ? null : `${line}; the edit is refused while Welled stands`;
}

/** `edits` with board `boardId`'s entry set to `edit`, or taken off (`null`). */
export function withAssignmentEdit(edits: AssignmentEdits, boardId: string, edit: AssignmentEdit | null): AssignmentEdits {
  if (edit === null) {
    if (!(boardId in edits)) return edits;
    const rest = { ...edits };
    delete rest[boardId];
    return rest;
  }
  return { ...edits, [boardId]: edit };
}

export function createAssignmentEditActions(
  get: () => KeyboardState,
  writeEdit: (nextPartial: Partial<KeyboardState>) => void,
): Pick<AssignmentEditState, 'setAssignmentEdit'> {
  return {
    // An Assign click is an edit of its own: a gesture left open (a slider's field that kept the focus through the
    // click) is committed first, so the assignment is one undo step and never folded into the gesture's.
    setAssignmentEdit: (boardId, edit) => {
      const edits = get().assignmentEditsByBoard;
      const next = withAssignmentEdit(edits, boardId, edit);
      if (next === edits) return;
      if (get().isTransactionActive) get().commitTransaction();
      writeEdit({ assignmentEditsByBoard: next });
    },
  };
}

/** The name of the step from assignment edits `before` to `after` on `board`, as the undo offers it: the primary thumb
 * reassignment where a hand's primary thumb changed, else the finger assignment edit; null where the board's
 * assignment did not change. */
export function assignmentStepName(before: AssignmentEdits, after: AssignmentEdits, board: LykillBoard): string | null {
  if (JSON.stringify(before[board.id] ?? null) === JSON.stringify(after[board.id] ?? null)) return null;
  const was = shownAssignmentOf(before, board), is = shownAssignmentOf(after, board);
  const primaryMoved = (['left', 'right'] as const).some((h) => was?.hands[h]?.primaryThumb !== is?.hands[h]?.primaryThumb);
  return primaryMoved ? 'the primary thumb reassignment' : 'the finger assignment edit';
}
