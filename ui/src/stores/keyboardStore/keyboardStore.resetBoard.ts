/**
 * Reset Board: the open board's edits dropped, its settings kept, the undo and redo stacks cleared.
 *
 * `boardEditsCleared` is the one list of what a board's edits are: the fields that belong to the open board alone.
 * A board change writes it (`openBoard`, so nothing of the previous board is left) and Reset Board writes it again
 * (so nothing of the user's edits is left). The edits kept per board id (`boardKeyedEditsCleared`) need no clearing
 * on a board change, as the id already tells them apart; a reset drops the open board's entry of each. What the
 * board's file states (its adjustments, thumb moves and shape, parts and encoder, its heights: its active set under the
 * hand in use, and the board's own) is read back from the file the board store holds; the working copies of every
 * other hand go. The settings (hand size, tent, engine, theme, the sliders) are not on any of these lists.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useBoardStore } from '@/stores/boardStore';
import { partsOnLoad } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import type { KeyboardState } from './types';
import { boardFileCopiesOf } from './keyboardStore.hydration';
import { boardHeightsOnLoad } from './keyboardStore.boardHeight';
import { withFileRemovedMarks } from './keyboardStore.removedMarks';
import { namesBackToFile } from '@/stores/assignStore.renames';

/**
 * The fields that are the open board's edits, each at its empty value: the key overrides and the board's adjustments,
 * thumb moves and shapes, the plate and wall dot edits, both placements of the screw holes, the sculpted thumb and
 * notch maps, the placed feet and mount legs, with the selections and the keymap view that point into them.
 */
export function boardEditsCleared(): Partial<KeyboardState> {
  return {
    keyOverrides: {},
    boardCurvedAdjustments: {},
    boardHandPoseMoves: {},
    // Thumb moves belong to one board's cluster; switching back does not restore them. So do the dot edits,
    // flat and sculpted.
    thumbSwitchDeltas: {},
    boardThumbMoves: {},
    // A thumb cluster is chosen for one board.
    thumbClusterId: null,
    // The welled thumb shapes are the board's; a board's own are set from its file.
    boardThumbShapes: {},
    plateLoopEditsLeft: null, plateLoopEditsRight: null, wallBottomEditsLeft: null, wallBottomEditsRight: null,
    // The screw holes' placements are the board's outline's, faceplate and baseplate.
    fastenerPositions: null, baseplateFastenerPositionsLeft: null, baseplateFastenerPositionsRight: null,
    selectedFastenerIndex: null,
    // The screw count asked is the board's own: its rule's count differs from board to board.
    fastenerMinCount: 0,
    // The sculpted notch maps are drawn on the board's own plate.
    sculptedNotchMapLeft: null, sculptedNotchMapRight: null,
    // The heights are the board's own, each engine's raise over its least: none until the board's file gives its own
    // (`boardHeightsOnLoad`).
    boardHeightRaiseMm: 0, plateZDelta: 0,
    // The working copies of the hands not in use are the board's too, and no hand is edited (`keyboardStore.handSetCopies.ts`).
    heldHandSetCopies: {}, editedHandSets: [],
    // The pick is the board's.
    armedKeymapKey: null,
    armedMatch: null,
    // A zone is a footprint or a hole of the board's own njosn.
    selectedZone: null,
    // The placed feet and the mount legs stand on the board's own baseplate.
    placedFeetLeft: [], placedFeetRight: [], mountLegAtLeft: null, mountLegAtRight: null, selectedFoot: null, selectedWristRest: null,
    // The ghost view shows the board's removed switches, which a reset brings back.
    removedGhostsShown: false, selectedGhostId: null,
    // The holes are cut in the board's own surfaces.
    holes: [], selectedHole: null,
  };
}

/** `map` without `boardId`'s entry; the same map when it has none. */
function withoutEntry<T>(map: Record<string, T>, boardId: string): Record<string, T> {
  if (!(boardId in map)) return map;
  const rest = { ...map };
  delete rest[boardId];
  return rest;
}

/**
 * The edits the store keeps per board id, with board `boardId`'s entry dropped: the switches added off the PCB, the
 * default switches removed, the parts' seats, the mounting holes set not built or added, the marks' names, the marks made and
 * the footprints set aside, the finger assignment edits, the neither places they wrote and the keymap edits.
 */
function boardKeyedEditsCleared(
  state: Pick<KeyboardState, 'offPcbSwitchesByBoard' | 'removedNativeSwitchIdsByBoard' | 'partSeatsByBoard' | 'unbuiltHolesByBoard' | 'addedHolesByBoard' | 'markNamesByBoard' | 'markEditsByBoard' | 'assignmentEditsByBoard' | 'neitherPlacesByBoard' | 'keymapEditsByBoard'>,
  boardId: string,
): Partial<KeyboardState> {
  return {
    offPcbSwitchesByBoard: withoutEntry(state.offPcbSwitchesByBoard, boardId),
    removedNativeSwitchIdsByBoard: withoutEntry(state.removedNativeSwitchIdsByBoard, boardId),
    partSeatsByBoard: withoutEntry(state.partSeatsByBoard, boardId),
    unbuiltHolesByBoard: withoutEntry(state.unbuiltHolesByBoard, boardId),
    addedHolesByBoard: withoutEntry(state.addedHolesByBoard, boardId),
    markNamesByBoard: withoutEntry(state.markNamesByBoard, boardId),
    markEditsByBoard: withoutEntry(state.markEditsByBoard, boardId),
    assignmentEditsByBoard: withoutEntry(state.assignmentEditsByBoard, boardId),
    neitherPlacesByBoard: withoutEntry(state.neitherPlacesByBoard, boardId),
    keymapEditsByBoard: withoutEntry(state.keymapEditsByBoard, boardId),
  };
}

/**
 * The store fields of Reset Board, or null while the open board's file is not loaded (a reset has nothing to go back
 * to): the edits dropped, the board's own data from its file, no key selected. Settings are not written.
 */
function resetBoardState(state: KeyboardState): Partial<KeyboardState> | null {
  const { activeBoardId, activeBoard } = useBoardStore.getState();
  if (activeBoardId === null || activeBoard === null || activeBoard.id !== activeBoardId) return null;
  const cleared = { ...state, ...boardEditsCleared(), ...boardKeyedEditsCleared(state, activeBoardId) };
  return {
    ...boardEditsCleared(),
    ...boardKeyedEditsCleared(state, activeBoardId),
    // The keys the file marks removed stay deleted: the file's own deletes.
    removedNativeSwitchIdsByBoard: withFileRemovedMarks(cleared.removedNativeSwitchIdsByBoard, activeBoard),
    ...boardFileCopiesOf(state, activeBoard),
    ...partsOnLoad(activeBoard, cleared),
    // The heights the file saved, re-solved as a load re-solves them.
    ...boardHeightsOnLoad(cleared, activeBoard),
    selectedKeyId: null,
  };
}

/**
 * Reset Board: the board open goes back to its file, its edits dropped, with the stacks cleared and any open
 * transaction ended by `applyBoardSwitch`, and the keys Assign renamed back under the ids the file holds
 * (`namesBackToFile`). Answers whether a board was reset.
 */
export function createResetBoardAction(
  get: () => KeyboardState,
  applyBoardSwitch: (nextPartial: Partial<KeyboardState>) => void,
): Pick<KeyboardState, 'resetBoard'> {
  return {
    resetBoard: () => {
      const next = resetBoardState(get());
      if (next === null) return false;
      applyBoardSwitch(next);
      // Keys Assign renamed take back the ids the file holds.
      const { activeBoardId } = useBoardStore.getState();
      if (activeBoardId !== null) namesBackToFile(activeBoardId);
      return true;
    },
  };
}
