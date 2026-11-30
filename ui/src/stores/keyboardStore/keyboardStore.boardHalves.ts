/**
 * Board halves actions: the Matrix tab's Left / Both / Right setter, and the header's edit
 * scope held on the one half in play.
 *
 * The field (`boardHalves`, `types/keyboardTypes.boardHalves.ts`) is written by the setter and by a board change, which
 * sets it to the halves the file has (`applyBoardFile`); a unibody form factor reads as Both whatever it holds
 * (`selectHalvesChoice`).
 * No undo step: like the form factor, it is a choice about what is built, not an edit to it.
 *
 * The edit scope (`activeBorderSide`) is a session field every edit reader already follows
 * (the mirror rule, the dot and screw gizmos, the Edit menu, the selection highlight). With one half
 * chosen it is held on that half, so no edit can reach the half that is out and Both brings that half
 * back untouched; leaving one half returns it to Both, the split-board default. It is held from a
 * store subscription rather than from each writer, so the setter, the form factor, a
 * project load and a reset all land on the same rule.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { BoardHalves } from '@/types/keyboardTypes.boardHalves';
import { selectHalvesChoice } from './helpers';
import type { KeyboardState } from './types';

export interface BoardHalvesActions {
  setBoardHalves: (halves: BoardHalves) => void;
}

export function createBoardHalvesActions(
  set: (partial: Partial<KeyboardState>) => void,
): BoardHalvesActions {
  return {
    setBoardHalves: (halves: BoardHalves) => set({ boardHalves: halves }),
  };
}

/** The edit-scope write the halves choice calls for after a store change, or `null` for none. */
function editScopeForHalves(
  state: Pick<KeyboardState, 'boardHalves' | 'formFactor' | 'activeBorderSide'>,
  prev: Pick<KeyboardState, 'boardHalves' | 'formFactor'>,
): Pick<KeyboardState, 'activeBorderSide'> | null {
  const choice = selectHalvesChoice(state);
  if (choice !== 'both') return state.activeBorderSide === choice ? null : { activeBorderSide: choice };
  const leftOneHalf = selectHalvesChoice(prev) !== 'both';
  return leftOneHalf && state.activeBorderSide !== 'both' ? { activeBorderSide: 'both' } : null;
}

/** Holds the edit scope on the half in play for the life of the store. Returns the unsubscribe. */
export function holdEditScopeOnHalves(store: {
  subscribe: (listener: (state: KeyboardState, prev: KeyboardState) => void) => () => void;
  setState: (partial: Partial<KeyboardState>) => void;
}): () => void {
  return store.subscribe((state, prev) => {
    const patch = editScopeForHalves(state, prev);
    if (patch) store.setState(patch);
  });
}
