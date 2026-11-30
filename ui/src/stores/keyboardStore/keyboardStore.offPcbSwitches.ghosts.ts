/**
 * The ghost view of the board's removed default switches: the view's session state (shown, one picked) and the restore
 * that puts one switch back. The ghosts are drawn by the viewport (`KeyboardCanvas.ghosts.tsx`) at the places
 * `getDeletedSwitches` gives, the ones an add that lands on a removed switch brings back.
 *
 * A restore drops the id from `removedNativeSwitchIdsByBoard` through a plain write: it is no undo step and leaves
 * the history as it is. The view ends with the last switch back.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyboardState } from './types';
import { getRemovedNativeSwitchIds, resolveLoadedBoard } from './keyboardStore.offPcbSwitches';

export type OffPcbGhostActions = Pick<KeyboardState, 'showRemovedGhosts' | 'hideRemovedGhosts' | 'selectGhost' | 'restoreRemovedSwitch'>;

export function createOffPcbGhostActions(
  set: (partial: Partial<KeyboardState>) => void,
  get: () => KeyboardState,
): OffPcbGhostActions {
  return {
    showRemovedGhosts: () => set({ removedGhostsShown: true, selectedGhostId: null }),

    hideRemovedGhosts: () => {
      if (get().removedGhostsShown) set({ removedGhostsShown: false, selectedGhostId: null });
    },

    selectGhost: (id) => set(id === null
      ? { selectedGhostId: null }
      : { selectedGhostId: id, selectedKeyId: null, selectedMembers: [], selectedZone: null, selectedFoot: null, selectedWristRest: null }),

    restoreRemovedSwitch: (id) => {
      const state = get();
      const board = resolveLoadedBoard();
      if (!board) return false;
      const removed = getRemovedNativeSwitchIds(state, board.id);
      if (!removed.includes(id)) return false;
      const remaining = removed.filter((removedId) => removedId !== id);
      set({
        removedNativeSwitchIdsByBoard: { ...state.removedNativeSwitchIdsByBoard, [board.id]: remaining },
        selectedGhostId: null,
        ...(remaining.length === 0 ? { removedGhostsShown: false } : {}),
      });
      return true;
    },
  };
}
