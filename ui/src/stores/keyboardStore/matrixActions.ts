/**
 * The key, row and column delete actions of the Keyboard State Store, on a loaded board's switches, beside the off-PCB
 * switch actions (`createOffPcbSwitchActions`): a delete removes the selected key or its row or column set
 * (`removeScopeMembers`: each marked deleted, the file's and the added ones alike, its definition kept). With no board loaded there is
 * no key to act on and each does nothing, as the action it calls does.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyboardState } from './types';
import {
  getEffectiveSwitches,
  resolveLoadedBoard,
} from './keyboardStore.offPcbSwitches';
import { withTwinIds } from './selectionActions/selectionActions.group';
import { resolveScopeSetIds } from './selectionActions/selectionActions.scopeSet';
import { withShownAssignment } from './keyboardStore.assignmentEdits';
import { createOffPcbSwitchActions, type OffPcbSwitchActions } from './keyboardStore.offPcbSwitches.actions';

export interface MatrixActions extends OffPcbSwitchActions {
  removeKey: (keyId?: string) => void;
  removeRow: () => void;
  removeColumn: () => void;
}

export function createMatrixActions(
  get: () => KeyboardState,
  writeEdit: (nextPartial: Partial<KeyboardState>) => void,
): MatrixActions {
  const offPcb = createOffPcbSwitchActions(get, writeEdit);

  /**
   * The row or column scope delete (`removeRow` / `removeColumn`, which the viewport's row/column delete affordance
   * dispatches, `adjacencySolver.actions.ts` `executeDeleteAction`): the selected key's row or column set (the one
   * selected set, `resolveScopeSetIds`, a thumb row included, the keys the highlight shows) removed in one state
   * update, and under the Both halves selector the members' twins on the other half with them (one undo step).
   */
  const removeRowOrColumn = (scope: 'row' | 'column'): void => {
    const s = get();
    const board = resolveLoadedBoard();
    if (!board || !s.selectedKeyId) return;
    const ids = resolveScopeSetIds(withShownAssignment(s.assignmentEditsByBoard, board), getEffectiveSwitches(s, board), s.selectedKeyId, scope) ?? [];
    if (ids.length > 0) offPcb.removeScopeMembers(withTwinIds(s, ids));
  };

  return {
    ...offPcb,

    // The key deleted, matrix or thumb, whichever scope is active; under the Both halves selector its
    // twin on the other half goes with it, in the same update.
    removeKey: (keyId?: string) => {
      const s = get();
      const target = keyId || s.selectedKeyId;
      if (target) offPcb.removeScopeMembers(withTwinIds(s, [target]));
    },

    removeRow: () => removeRowOrColumn('row'),

    removeColumn: () => removeRowOrColumn('column'),
  };
}
