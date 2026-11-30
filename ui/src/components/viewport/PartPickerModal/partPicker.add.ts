/**
 * partPicker.add -- the one write that adds a wall or faceplate part to the board, or swaps one for it: the picker's Add
 * and Apply, and the dev channel's `addPart`, both come here.
 *
 * THE FIRST ADD STANDS GHOSTED: the part added is selected and stands ghosted at its landing point (the store's
 * `ghostPart`, drawn by its node) until it is placed. An Alt drag places it (the ghost move's drop,
 * `SelectionGizmo.ghostDrop.ts`, lets it go); a click away (the part leaves the selection) sets it at its landing point, a
 * part off a footprint stepped beside the parts already on its wall (`spaceAddedPart`), a part on a footprint standing
 * there. A part taken off the list (an undo) is let go with nothing written.
 *
 * A PART ON A MADE MARK OF A BOARD THAT LINKS ITS HALVES (`linkedHalfOf`) goes to both bodies: the mark's half on the
 * mark, the other half on its twin (the made mark of the same members there), each its own instance, in one undo step.
 * An Apply on such a part swaps its twin's part too.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { linkedHalfOf, sameMembers } from '@/stores/keyboardStore/keyboardStore.markNames.uses';
import { selectedPartsOf } from '@/stores/keyboardStore/selectionActions';
import { newPartId } from '@/data/wallPartKinds';
import { optionInSocket } from '@/data/wallParts';
import { spaceAddedPart } from './partPicker.addSpacing';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import type { PlacementView, WallPickerPart } from './partPicker.wallParts.types';

/** The halves a part on the made mark `footprint` stands on, where the open board links its halves: the mark's, and the
 * other body's with its twin (the made mark of the same members there). Null for any other footprint (an import's has
 * one id on both halves) and on a board that does not link its halves. Throws where a linked mark has no twin. */
function linkedMarkHalvesOf(footprint: string | undefined): { side: 'left' | 'right'; twin: { id: string; side: 'left' | 'right' } } | null {
  const board = useBoardStore.getState().activeBoard;
  const mark = footprint === undefined ? undefined : board?.userMarks?.find((m) => m.id === footprint);
  if (!board || !mark || mark.side === 'center') return null;
  const other = linkedHalfOf(board, mark.side);
  if (!other) return null;
  const twin = board.userMarks?.find((m) => m.side === other && sameMembers(m.members, mark.members));
  if (!twin) throw new Error(`the mark ${mark.name} on the ${mark.side} half has no twin on the ${other} half`);
  return { side: mark.side, twin: { id: twin.id, side: other } };
}

/** Adds `part` at `placement` (replacing `target` when given), with the socket and footprint picked. */
export function addWallPart(
  part: WallPickerPart, placement: PlacementView, target: PartInstance | null, socket: string | undefined, footprint: string | undefined,
): void {
  const store = useKeyboardStore.getState();
  const { body, ...where } = placement;
  const inSocket = optionInSocket(part.option, socket).socket;
  const linked = linkedMarkHalvesOf(footprint);
  const next = {
    kind: part.kind, type: part.option.value, ...where, ...(linked ? { halves: linked.side } : {}),
    ...(inSocket !== undefined && inSocket !== part.option.socket ? { socket: inSocket } : {}),
    ...(body === 'faceplate' ? { faceplate: true as const } : {}),
    ...(footprint ? { footprint } : {}),
  };
  const twinNext = linked ? { ...next, halves: linked.twin.side, footprint: linked.twin.id } : null;
  store.startTransaction();
  try {
    if (target) {
      store.replacePart(target.id, next);
      const twinPart = twinNext ? store.parts.find((p) => p.footprint === twinNext.footprint) : undefined;
      if (twinNext && twinPart) store.replacePart(twinPart.id, twinNext);
      else if (twinNext) store.addPart({ id: newPartId(useKeyboardStore.getState().parts, part.kind), ...twinNext, cut: true });
      return;
    }
    const id = newPartId(store.parts, part.kind);
    const side = next.halves === 'right' ? 'right' : 'left';
    store.addPart({ id, ...next, cut: true });
    if (twinNext) store.addPart({ id: newPartId(useKeyboardStore.getState().parts, part.kind), ...twinNext, cut: true });
    store.selectPart({ id, side });
    // A part on a footprint stands there: it is never stepped aside.
    useKeyboardStore.setState({ ghostPart: { id, side, halves: next.halves, spaced: !footprint } });
    watchGhostPart(id);
  } finally {
    useKeyboardStore.getState().commitTransaction();
  }
}

/** Lets the ghosted part `id` go when it leaves the selection or the list, or another takes its place (see the header). */
function watchGhostPart(id: string): void {
  const unsubscribe = useKeyboardStore.subscribe((state) => {
    const ghost = state.ghostPart;
    if (ghost?.id !== id) {
      unsubscribe();
      return;
    }
    const listed = state.parts.some((p) => p.id === id);
    if (listed && selectedPartsOf(state).some((p) => p.id === id && p.side === ghost.side)) return;
    unsubscribe();
    useKeyboardStore.setState({ ghostPart: null });
    if (listed && ghost.spaced) spaceAddedPart({ id, side: ghost.side }, ghost.halves);
  });
}
