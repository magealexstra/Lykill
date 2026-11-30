/**
 * selectionActions.pcb -- the marks and the items of a PCB's model as members of THE ONE SELECTION
 * (`keyboardTypes.selectionSet.ts` `PcbMemberRef`): the readers of them, and the writers a click, a Ctrl-click and the
 * box drag over the model call (`pcbZones.view.tsx`, `pcbZones.boxDrag.ts`).
 *
 * The switches' pattern: a plain click makes one mark or one item the whole selection; a Ctrl-click adds one or takes it
 * out; the box drag takes items. A PCB selection is never held with a key or a part (a key's or a part's writer drops it,
 * and the key and part readers of `selectionActions.group.ts` never see it), and it holds one half: a member of the other
 * half gives way to itself alone. The selected zone (`selectedZone`) is the last mark of the set, so every reader of one
 * mark keeps working; `selectZone` (`keyboardStore.partSeat.ts`) makes a mark the whole selection.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SelectedZone } from '@/types/keyboardTypes.partSeat';
import type { MarkupPicks } from '@/types/keyboardTypes.markup';
import type { PcbMemberRef, SelectionMemberRef, SelectionSetState } from '@/types/keyboardTypes.selectionSet';
import type { KeyboardState } from '../types';
import type { LykillSide } from '@/types/lykillBoard.side';

/** Whether a stored member is a mark or an item of a PCB's model. */
export const isPcbRef = (ref: SelectionMemberRef): ref is PcbMemberRef => typeof ref !== 'string' && 'pcb' in ref;

/** Two PCB members the same: one mark or one item, by its id, on one half. */
const samePcbRef = (a: PcbMemberRef, b: PcbMemberRef): boolean => a.pcb === b.pcb && a.id === b.id && a.side === b.side;

/** What the PCB selection is read from: the primary key (a key selected holds no PCB member) and the stored set. */
export type PcbSelectionFields = Pick<KeyboardState, 'selectedKeyId' | 'selectedMembers'>;

/** The PCB members of the one selection, in the order selected; none while a key is selected (a writer that sets the
 * key alone leaves the stored set behind it). */
export function selectedPcbOf(state: PcbSelectionFields): PcbMemberRef[] {
  return state.selectedKeyId ? [] : state.selectedMembers.filter(isPcbRef);
}

/** The items of the one selection as Make a Mark takes them: their half and ids in the order selected; null with none. */
export function selectedPcbItemsOf(state: PcbSelectionFields): MarkupPicks | null {
  const items = selectedPcbOf(state).filter((ref) => ref.pcb === 'item');
  return items.length > 0 ? { side: items[0].side, ids: items.map((ref) => ref.id) } : null;
}

/** The selected zone a set of PCB members holds: its last mark, null with none. */
function primaryMarkOf(refs: readonly PcbMemberRef[]): SelectedZone | null {
  for (let i = refs.length - 1; i >= 0; i -= 1) {
    const ref = refs[i];
    if (ref.pcb === 'mark') return { id: ref.id, kind: ref.kind, side: ref.side };
  }
  return null;
}

/** The writes of `refs` as the whole selection: no key, part, foot or hole with it, its last mark the selected zone. */
function pcbSelectionWrites(refs: PcbMemberRef[]): Partial<KeyboardState> {
  return {
    selectedMembers: refs, selectedZone: primaryMarkOf(refs), selectedKeyId: null, selectedFoot: null, selectedHole: null, selectedWristRest: null,
  };
}

/** The PCB members of the selection on `side`'s half; none when it holds another half's, or keys and parts. */
function heldOn(state: PcbSelectionFields, side: LykillSide): PcbMemberRef[] {
  const held = selectedPcbOf(state);
  return held.length === state.selectedMembers.length && held.every((ref) => ref.side === side) ? held : [];
}

/** The PCB selection's store actions (`SelectionSetState`). */
export function createPcbSelectionActions(
  set: (partial: Partial<KeyboardState>) => void,
  get: () => KeyboardState,
): Pick<SelectionSetState, 'selectPcbItem' | 'togglePcbMember' | 'selectPcbItems'> {
  return {
    selectPcbItem: (item) => set(pcbSelectionWrites([{ pcb: 'item', id: item.id, side: item.side }])),
    togglePcbMember: (ref) => {
      const held = heldOn(get(), ref.side);
      const taken = held.some((m) => samePcbRef(m, ref));
      set(pcbSelectionWrites(taken ? held.filter((m) => !samePcbRef(m, ref)) : [...held, ref]));
    },
    selectPcbItems: (side, ids, add) => {
      const held = add ? heldOn(get(), side) : [];
      const fresh = ids
        .filter((id, at) => ids.indexOf(id) === at && !held.some((m) => m.pcb === 'item' && m.id === id))
        .map((id): PcbMemberRef => ({ pcb: 'item', id, side }));
      set(pcbSelectionWrites([...held, ...fresh]));
    },
  };
}
