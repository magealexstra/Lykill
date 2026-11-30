/**
 * The assignment's writes of the keyboard store's adds: an add assigns itself where its cell puts it
 * (`cellAssignment`, which names the hand and the group), on the board's assignment edit, the file's assignment starting
 * it when the board has none yet. A delete writes nothing here: a deleted key keeps its group. The patch goes into the
 * same `writeEdit` as the add, so one undo step takes both back (null: nothing to write). A key the add puts in a
 * neither group takes its place on its hand's anchor in that same write (`neitherPlacesAfterAdds`), which the add's
 * commit computes and the plus does not (it would pose the board on every evaluation). An armed thumb row is
 * disarmed when the rows renumber (`disarmAfterAdds`, which the add's commit calls: the plus evaluates the patch and
 * changes nothing).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillSwitch } from '@/types/lykillBoard';
import type { KeyboardState } from './keyboardStore/types';
import { type AssignWork, ASSIGN_HANDS, workFromBoard } from '@/components/studio/edit/EditAssign.work';
import { withAssignmentEdit } from './keyboardStore/keyboardStore.assignmentEdits';
import { useAssignStore } from './assignStore';
import { neitherOf, neitherPlacesAfter } from './assignStore.neitherPlace';
import { appendLog } from './logStore';

/** One key an add made: the switch (flat, at the file's pitch) and the write that puts it where its cell says (`cellAssignment`). */
export interface AssignAddEntry {
  added: LykillSwitch;
  assign: (work: AssignWork) => AssignWork;
}

type EditsState = Pick<KeyboardState, 'assignmentEditsByBoard'>;

/**
 * The assignment an add writes into: the board's session edit when it has one, else the file's own
 * assignment as the first edit, so an add assigns itself at once.
 */
const editOf = (s: EditsState, board: LykillBoard): AssignWork | null => s.assignmentEditsByBoard[board.id] ?? workFromBoard(board);

/** An armed thumb row is disarmed when the rows renumber (it would name another row). */
function disarmOnRenumber(before: AssignWork, after: AssignWork): void {
  const armed = useAssignStore.getState().armed;
  if (armed?.kind !== 'thumbRow') return;
  if (!ASSIGN_HANDS.every((hand) => before[hand].thumbRows.length === after[hand].thumbRows.length)) {
    useAssignStore.setState({ armed: null });
  }
}

/** The patch putting each added key where its cell says (a key lands in the hand its cell is in, so a one-body board never gains a second hand); null when nothing changes. Pure. */
export function assignmentAfterAdds(
  s: EditsState, board: LykillBoard, entries: readonly AssignAddEntry[],
): Pick<KeyboardState, 'assignmentEditsByBoard'> | null {
  const work = editOf(s, board);
  if (!work || entries.length === 0) return null;
  let next = work;
  for (const entry of entries) next = entry.assign(next);
  if (next === work) return null;
  return { assignmentEditsByBoard: withAssignmentEdit(s.assignmentEditsByBoard, board.id, next) };
}

/**
 * The neither places an add's `writes` (its switches and its assignment edit, `assignmentAfterAdds`) carry: each key the
 * add puts in a neither group takes its place on its hand's anchor where it stands with the add laid on
 * (`neitherPlacesAfter`, as the Assign act places a key it makes neither), so the caller writes them in the add's own
 * undo step and the key never stands by the facing-edge rule. Null when the add makes no neither key, or the board is
 * not posed welled (no anchor: nothing is written). A new neither key the pose gives no anchor is said in the log.
 */
export function neitherPlacesAfterAdds(
  s: KeyboardState, board: LykillBoard, writes: Partial<KeyboardState>,
): Pick<KeyboardState, 'neitherPlacesByBoard'> | null {
  const before = editOf(s, board);
  const after = writes.assignmentEditsByBoard?.[board.id];
  if (!before || !after) return null;
  const was = neitherOf(before);
  const added = [...neitherOf(after)].filter((id) => !was.has(id));
  if (added.length === 0) return null;
  const { places, unplaced } = neitherPlacesAfter({ ...s, ...writes }, board.id, board, added, []);
  if (unplaced.length > 0) {
    const one = unplaced.length === 1;
    appendLog({
      level: 'error', source: 'engine',
      message: `Add: ${unplaced.join(', ')} added neither, but the welled pose gave ${one ? 'it' : 'them'} no anchor to place ${one ? 'it' : 'them'} on: ${one ? 'it stands' : 'they stand'} by the facing-edge rule, reading the finger keys`,
    });
  }
  return places;
}

/** After an add's edits (`assignmentAfterAdds`) are written: an armed thumb row is disarmed when the rows renumbered. */
export function disarmAfterAdds(
  s: EditsState, board: LykillBoard, edits: EditsState['assignmentEditsByBoard'] | undefined,
): void {
  const before = editOf(s, board);
  const after = edits?.[board.id];
  if (before && after) disarmOnRenumber(before, after);
}
