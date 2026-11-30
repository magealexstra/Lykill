/**
 * lykillApi.select -- the selection's own controls on a part and the one Reset: a click on a part, the Edit menu's Snap
 * to Surface on it, and Reset Overrides (whether it is on, or pressed). Each is bound to the action the control calls
 * (`selectPart`, `snapSelectedToSurface`, `selectionResetOf`, the card's Reset read once), nothing more.
 *
 *   pickPart <id> left|right    selectPart (a click on the part: it becomes the whole selection); `pickPart none` lets
 *                               the parts go
 *   snap                        snapSelectedToSurface (the Snap to Surface button on the selection)
 *   reset [read]                Reset Overrides on the selection (`selectionResetOf`): `read` answers whether it is on;
 *                               alone it presses it (when on) and answers whether it is on after
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { selectionResetOf } from '@/components/studio/edit/EditKeyTab.group';
import type { CommandOutcome } from './lykillApi.types';
import { selectionGroupOf } from '@/stores/keyboardStore/selectionActions/selectionActions.groupView';

/** The selection as the store holds it, and whether the Reset is on for it. */
function selectionNow(): CommandOutcome {
  const k = useKeyboardStore.getState();
  return { selectedMembers: k.selectedMembers, selectedKeyId: k.selectedKeyId, canReset: selectionResetOf(k, selectionGroupOf(k)).canReset };
}

export const SELECT_COMMANDS: Record<string, (args: string[]) => CommandOutcome | Promise<CommandOutcome>> = {
  pickPart: (args) => {
    if (args.length === 1 && args[0] === 'none') {
      useKeyboardStore.getState().selectPart(null);
      return selectionNow();
    }
    const [id, side] = args;
    if (args.length !== 2 || id === undefined || (side !== 'left' && side !== 'right')) return { error: 'pickPart takes <id> left|right, or none' };
    if (!useKeyboardStore.getState().parts.some((p) => p.id === id)) return { error: `pickPart: the project holds no part \`${id}\`` };
    useKeyboardStore.getState().selectPart({ id, side });
    return selectionNow();
  },
  snap: (args) => {
    if (args.length !== 0) return { error: 'snap takes nothing' };
    useKeyboardStore.getState().snapSelectedToSurface();
    return selectionNow();
  },
  reset: (args) => {
    if (args.length > 1 || (args.length === 1 && args[0] !== 'read')) return { error: 'reset takes read or nothing' };
    const k = useKeyboardStore.getState();
    const reset = selectionResetOf(k, selectionGroupOf(k));
    if (args.length === 0) {
      if (!reset.canReset) return { error: 'reset: Reset Overrides is off for the selection (nothing selected is off its start)' };
      reset.reset();
    }
    return selectionNow();
  },
};
