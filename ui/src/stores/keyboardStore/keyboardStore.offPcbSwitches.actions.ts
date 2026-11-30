/**
 * The off-PCB switch actions of the Keyboard State Store: the scope delete, which marks each key deleted, the file's
 * and the added ones alike, its definition, cell and assignment kept (no part moves: a part rides its half's anchor,
 * never a key), and EVERYTHING ONE ADD WRITES (`selectionAddWrites`): its switches, the cell's
 * assignment entry of each, the moves it carries. The add itself is `addKeyAtSelection` (`selectionActions.actions.ts`),
 * the one add path, and the plus evaluates the same writes (`AdjacencyOverlay.freeDirections.ts`).
 * The anchor, seat and merge helpers are in `keyboardStore.offPcbSwitches.ts`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyboardState } from './types';
import type { LykillSwitch } from '@/types/lykillBoard';
import {
  getEffectiveSwitches, getOffPcbSwitches, getRemovedNativeSwitchIds, resolveLoadedBoard, selectionAddSwitchesWithMirror,
  type PlannedAdd,
} from './keyboardStore.offPcbSwitches';
import { type AssignAddEntry, assignmentAfterAdds } from '@/stores/assignStore.adds';
import { cellAssignment, type AddGrid } from './keyboardStore.offPcbSwitches.cells';
import { thumbShapeWritesForAdd } from './keyboardStore.thumbShape';
import { publishAddRefusal } from '@/components/viewport/validation/addRefusal';

export interface OffPcbSwitchActions {
  removeScopeMembers: KeyboardState['removeScopeMembers'];
}

/**
 * The ids among `switches`, an add's switches, that name a deleted switch (the file's or an added one): the add brings
 * those back. Every other switch of the add is new.
 */
function restoredIdsOf(
  state: Pick<KeyboardState, 'removedNativeSwitchIdsByBoard'>, boardId: string, switches: readonly LykillSwitch[],
): Set<string> {
  const removed = new Set(getRemovedNativeSwitchIds(state, boardId));
  return new Set(switches.filter((sw) => removed.has(sw.id)).map((sw) => sw.id));
}

/**
 * The store fields one add writes, in one update: its new switches appended to the board's additions, and the
 * deleted mark of each switch it restores cleared (the switch is back, the file's or an added one; nothing new is made
 * for it).
 */
function addedSwitchWrites(
  state: Pick<KeyboardState, 'offPcbSwitchesByBoard' | 'removedNativeSwitchIdsByBoard'>, boardId: string,
  switches: readonly LykillSwitch[],
): Pick<KeyboardState, 'offPcbSwitchesByBoard' | 'removedNativeSwitchIdsByBoard'> {
  const restored = restoredIdsOf(state, boardId, switches);
  return {
    offPcbSwitchesByBoard: {
      ...state.offPcbSwitchesByBoard,
      [boardId]: [...getOffPcbSwitches(state, boardId), ...switches.filter((sw) => !restored.has(sw.id))],
    },
    removedNativeSwitchIdsByBoard: restored.size === 0 ? state.removedNativeSwitchIdsByBoard : {
      ...state.removedNativeSwitchIdsByBoard,
      [boardId]: getRemovedNativeSwitchIds(state, boardId).filter((id) => !restored.has(id)),
    },
  };
}

/**
 * The assignment entries of one add: each committed switch where its cell puts it (`cellAssignment`). A deleted file
 * switch brought back with no cell keeps the group it had (no entry). Every other committed switch has a cell (the plan
 * records each new switch on its grid), so one without is a fault: it is never put in a group by a guess, and its line
 * is returned in `refused` for the bar.
 */
function addEntries(
  grid: AddGrid, committed: readonly LykillSwitch[], restored: ReadonlySet<string>,
): { entries: AssignAddEntry[]; refused: string[] } {
  const entries: AssignAddEntry[] = [];
  const refused: string[] = [];
  for (const added of committed) {
    const assign = cellAssignment(grid, added);
    if (assign) entries.push({ added, assign });
    else if (!restored.has(added.id)) refused.push(`${added.id}: it stands in no cell of the table, so no group can take it; the add is refused`);
  }
  return { entries, refused };
}

/**
 * EVERYTHING ONE ADD WRITES, in one update: `addKeyAtSelection` commits it and the plus evaluates it
 * (`AdjacencyOverlay.freeDirections.ts`), so the two never disagree. The planned switches, with the mirror half's under
 * Both when `withMirror` (`mirrorRefusal` says why it got none); each new one appended to the board's additions
 * and each deleted file switch it brings back unmarked (`addedSwitchWrites`); each put in the assignment where its cell
 * says (`addEntries`); the move an add from a key off its slots carries (a deleted switch brought back keeps its own);
 * and a new thumb key's place in its cluster's shape, no move (`thumbShapeWritesForAdd`). `selected` is the switch
 * the add made on its parent's own half. Null when the plan keeps no switch, and when a new key stands in no cell of the
 * table: that add is refused whole and named in the collisions bar (`publishAddRefusal`).
 */
export function selectionAddWrites(
  state: KeyboardState, planned: PlannedAdd, dx: number, dy: number, withMirror: boolean,
): { writes: Partial<KeyboardState>; selected: string; mirrorRefusal: string | null } | null {
  if (!planned.result.ok) return null;
  if (planned.result.switches.length === 0) return null;
  const { switches: added, moves, mirrorRefusal } = selectionAddSwitchesWithMirror(state, planned, dx, dy, withMirror);
  const restored = restoredIdsOf(state, planned.board.id, added);
  const { entries, refused } = addEntries(planned.grid, added, restored);
  if (refused.length > 0) {
    publishAddRefusal({ boardId: planned.board.id, lines: refused });
    return null;
  }
  const assigned = assignmentAfterAdds(state, planned.board, entries);
  const carried = Object.entries(moves).filter(([id]) => !restored.has(id));
  const writes: Partial<KeyboardState> = {
    ...addedSwitchWrites(state, planned.board.id, added),
    ...assigned,
    ...(carried.length > 0 ? { keyOverrides: { ...state.keyOverrides, ...Object.fromEntries(carried) } } : {}),
  };
  // A new thumb key carries no move (the well stands it in its ghost cell) and is held in the cluster's shape as a member of its own.
  const held = thumbShapeWritesForAdd({ ...state, ...writes }, added.flatMap((sw) => (restored.has(sw.id) ? [] : [sw.id])));
  const selected = added.find((sw) => sw.side === planned.anchor.side) ?? added[0];
  return { writes: { ...writes, ...held }, selected: selected.id, mirrorRefusal };
}

export function createOffPcbSwitchActions(
  get: () => KeyboardState,
  writeEdit: (nextPartial: Partial<KeyboardState>) => void,
): OffPcbSwitchActions {
  return {
    // Row/column (and thumb row/column) scope delete on a loaded board, in one
    // state update. `memberIds` is the caller's already-resolved membership
    // (`resolveRowMembers` / `resolveColumnMembers`, the same set
    // `getSelectionHighlight` shows): every member, the file's or one added in
    // the app, is marked deleted in `removedNativeSwitchIdsByBoard`, the one
    // place `getEffectiveSwitches` reads, so every consumer of the merged switch
    // list sees it gone and the viewport and the plate leave its spot empty. Its
    // definition stays: its id, place, cell and assignment, so no key takes
    // another name and the plus into its cell brings it back. A key of a swapped-in thumb cluster is
    // marked the same way: the swap leaves a marked key out and carries it beside the board. Ids
    // already marked are not double-counted. Returns the number of members
    // marked.
    removeScopeMembers: (memberIds) => {
      const state = get();
      const board = resolveLoadedBoard();
      if (!board) return 0;

      const idSet = new Set(memberIds);
      const removed = getRemovedNativeSwitchIds(state, board.id);
      const removedSet = new Set(removed);
      // The file's own switches, the added ones, and the shown board's: a key of a swapped-in thumb cluster is one of
      // the shown board's, and its mark is the one the swap reads (`removedKeyIds`).
      const markable = new Set([...board.switches, ...getOffPcbSwitches(state, board.id), ...getEffectiveSwitches(state, board)].map((sw) => sw.id));
      const deletedIds = memberIds.filter((id) => !removedSet.has(id) && markable.has(id));
      if (deletedIds.length === 0) return 0;

      const keyOverrides = { ...state.keyOverrides };
      for (const id of memberIds) delete keyOverrides[id];
      // A part in the faceplate rides the half's anchor, never a key: a delete moves none.
      writeEdit({
        removedNativeSwitchIdsByBoard: { ...state.removedNativeSwitchIdsByBoard, [board.id]: [...removed, ...deletedIds] },
        keyOverrides,
        selectedKeyId: state.selectedKeyId && idSet.has(state.selectedKeyId) ? null : state.selectedKeyId,
      });
      return deletedIds.length;
    },
  };
}
