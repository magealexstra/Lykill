/**
 * The direction-less Add (the `+`/`=` shortcut) performs the FIRST plus the viewport overlay would show for the current
 * selection, in the overlay's own order (`performFirstAdd`, the rule every source's shortcut keeps). Keys are added by
 * the viewport's plus markers and this shortcut; a craft's switches the same way (`CraftCanvas/craftPanel.adds.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { resolveLoadedBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { showToast } from '@/components/common/Toast';
import { evaluateSelectionAdds, explainSelectionAdds } from './AdjacencyOverlay.freeDirections';

/** THE SHORTCUT'S RULE: the first plus offered (`first`) performed; with none, nothing added and the toast says why. */
export function performFirstAdd(first: (() => void) | null, why: () => string): void {
  if (first) {
    first();
    return;
  }
  showToast('failed', `Add refused: ${why()}`);
}

/**
 * Performs the overlay's first plus for the current selection. With no board loaded, or when no direction is free (the
 * overlay then shows no plus either), nothing is added and the toast says why: the first direction's reason, as the
 * Edit Key tab's Add gives it.
 */
export function performFirstSelectionAdd(): void {
  const state = useKeyboardStore.getState();
  const context = { activeBoard: resolveLoadedBoard() };
  const adds = evaluateSelectionAdds(state, context);
  const first = adds?.[0];
  performFirstAdd(first ? () => state.addKeyAtSelection(first.dx, first.dy) : null, () => {
    const why = explainSelectionAdds(state, context)?.find((e) => e.reason ?? e.fault ?? e.refusal);
    const text = why ? (why.reason ?? why.fault ?? why.refusal) : null;
    return adds === null ? 'no board is loaded' : text ?? 'no direction beside the selection is free';
  });
}
