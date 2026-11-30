/**
 * selectionActions.actions -- the selection, key override and kinematic transform actions of the Keyboard State
 * Store (`createSelectionActions`). Every move, turn and Zero of a key, a thumb key or a part takes the one path
 * (`selectionMoveWrites`, `zeroWrites`: the selection's members, the frame, the act, the one writer); Snap to Surface
 * and Delete act on the whole selection, keys and parts, in one undo step (the Del key's Delete by the scope, the
 * right-click menu's on the members alone, `removeSelectionMembers`). Under the Both half selector a key write -- a move, a turn, a width, a part, a
 * reset, a snap, a removal -- is made on each key's twin too, in the same update, one undo step; a legend and a
 * keycode stay on the one key.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type {
  SelectionScope,
  TransformTool
} from '@/types/keyboardTypes';
import type { KeyboardState } from '../types';
import { bothHalvesInScope, resolveLoadedBoard, getEffectiveSwitches, resolveSelectionAddForState, resolveThumbClusterOutermost } from '../keyboardStore.offPcbSwitches';
import { selectionAddWrites } from '../keyboardStore.offPcbSwitches.actions';
import { publishAddRefusal } from '@/components/viewport/validation/addRefusal';
import { mirrorThumbTarget } from './selectionActions.mirror';
import { resolveThumbAdjustTarget, withThumbSwitchAxisZeroed, withoutThumbSwitchDeltas } from './selectionActions.thumbDeltas';
import { thumbClusterReset } from './selectionActions.boardAdjustments';
import { handMoveWithout, moveFieldsOfAxis, moveLevelShown } from './selectionActions.keyPlaces';
import { withThumbMovesChanged, type ThumbMoveChange } from '../keyboardStore.thumbMoves';
import { thumbClusterSeatOf } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.marker';
import type {
  NudgeAim, SelectionGroupPoses, SelectionSetState,
} from '@/types/keyboardTypes.selectionSet';
import {
  createSelectionGroupActions, isGroupSelection, isKeyInEditScope, partSnapSeats, selectedKeySetOf, selectionGroupOf,
  selectionMembersOf, snapWrites, storeWritesBase, turnOfEuler, withTwinIds,
} from './selectionActions.group';
import { scopeEditIdsOf, scopeSetIdsNow } from './selectionActions.scope';
import { shiftWrites, zeroWrites } from './selectionActions.frames';
import { selectionMoveMembersOf, selectionMoveWrites } from './selectionActions.move';
import { disarmAfterAdds, neitherPlacesAfterAdds } from '@/stores/assignStore.adds';
import type { LykillSide } from '@/types/lykillBoard.side';

const IDENTITY_TURN: [number, number, number, number] = [0, 0, 0, 1];

/**
 * Snap to Surface's write for the selection's keys (see `snapSelectedToSurface`); null when the selection holds no key
 * or none of its keys has anything to snap.
 */
function keySnapWrites(state: KeyboardState): Partial<KeyboardState> | null {
  // A part selected with no key: the keys take nothing.
  if (!state.selectedKeyId && !isGroupSelection(state) && selectionMembersOf(state).length > 0) return null;
  // On a loaded board's thumb cluster the user's transform lives in `thumbSwitchDeltas`: cluster scope is the cluster
  // reset, the side's cluster move and every per-switch delta on that side, and the other side's under Both.
  const thumbTarget = isGroupSelection(state) ? null : resolveThumbAdjustTarget(state);
  if (thumbTarget?.kind === 'cluster') {
    const loaded = resolveLoadedBoard();
    const switches = loaded ? getEffectiveSwitches(state, loaded) : [];
    const sides = [thumbTarget.side, mirrorThumbTarget(state, thumbTarget)?.side]
      .filter((side): side is 'left' | 'right' => side !== undefined);
    const resets = sides.map((side) => {
      const sideThumbs = switches.filter((sw) => sw.isThumb && (sw.side === 'right' ? 'right' : 'left') === side);
      // Back at the board's saved moves; a swapped-in cluster goes back to its file's shape (zero), so the board's
      // own cluster's saved move goes from its side too.
      const swapped = sideThumbs.some((sw) => thumbClusterSeatOf(sw) !== undefined);
      return { reset: thumbClusterReset(sideThumbs.map((sw) => sw.id), side), swapped };
    });
    const all: ThumbMoveChange = (move) => resets.reduce((m, r) => r.reset(m), move);
    const board: ThumbMoveChange = (move) => resets.reduce((m, r) => (r.swapped ? r.reset(m) : m), move);
    const next = withThumbMovesChanged(state, thumbTarget.boardId, all, board);
    return next.thumbSwitchDeltas === state.thumbSwitchDeltas && next.boardThumbMoves === state.boardThumbMoves ? null : next;
  }
  // A group snaps its keys; a row / column scope its members (`scopeEditIdsOf`).
  const ids = isGroupSelection(state)
    ? selectionGroupOf(state).map((m) => m.id)
    : scopeEditIdsOf(state)
      ?? [thumbTarget?.switchId ?? state.selectedKeyId].filter((id): id is string => Boolean(id));
  return ids.length > 0 ? snapWrites(state, ids) : null;
}

/**
 * Removes the selected set's keys in one update through `removeScopeMembers` (a user-added key outright, a
 * board-native one tombstoned; nothing with no board loaded); under Both the twins on the other half go with them.
 */
function removeGroupKeys(state: KeyboardState): void {
  const ids = withTwinIds(state, selectionGroupOf(state).map((m) => m.id));
  if (ids.length > 0) state.removeScopeMembers(ids);
}

interface SelectionActions extends Pick<SelectionSetState, 'toggleSelectedKey' | 'toggleSelectedPart' | 'setSelectionKeyPart' | 'resetSelectedKeyOverrides'> {
  setSelectedKey: (keyId: string | null) => void;
  setSelectionScope: (scope: SelectionScope) => void;
  setTransformTool: (tool: TransformTool) => void;
  setStepTickTranslation: (tick: number) => void;
  setStepTickRotation: (tick: number) => void;
  resetKeyOverride: (keyId: string) => void;
  resetKeyOverrides: (keyIds: readonly string[]) => void;
  resetKeyOverrideAxis: KeyboardState['resetKeyOverrideAxis'];
  snapSelectedToSurface: () => void;
  addKeyAtSelection: (dx?: number, dy?: number) => void;
  removeSelectedKey: () => void;
  removeSelectionMembers: () => void;
  /** A step `delta` (mm) read in `aim`'s frame (Board when absent), by the selection's act (`selectionMoveWrites`). */
  translateSelection: (delta: [number, number, number], aim?: NudgeAim) => void;
  /** A turn (XYZ radians) read in `aim`'s frame (Board when absent), by the selection's act; `poses` (the viewport's
   * `shownSelectionGroupPoses`) place the keys, so a Group turns about its centre. The thumb cluster's Group turn is
   * the writer's own (`groupMoveWrites`). */
  rotateSelection: (deltaRad: [number, number, number], poses?: SelectionGroupPoses, aim?: NudgeAim) => void;
  setNudgeFrame: SelectionSetState['setNudgeFrame'];
  setSelectionPivot: SelectionSetState['setSelectionPivot'];
  setHoveredEditTool: SelectionSetState['setHoveredEditTool'];
  zeroSelection: SelectionSetState['zeroSelection'];
  shiftMembers: SelectionSetState['shiftMembers'];
}

export function createSelectionActions(
  set: (partial: Partial<KeyboardState> | ((state: KeyboardState) => Partial<KeyboardState>)) => void,
  get: () => KeyboardState,
  writeEdit: (nextPartial: Partial<KeyboardState>) => void,
): SelectionActions {
  return {
    ...createSelectionGroupActions(set, get, writeEdit),
    // A plain click selects one key (the set collapses to it); a key on a half the edit scope leaves out is refused
    // plainly, no highlight and no selection change.
    setSelectedKey: (keyId: string | null) => {
      if (keyId && !isKeyInEditScope(get(), keyId)) return;
      // The selection becomes that one key (or none), and the selected zone is cleared.
      set({ selectedKeyId: keyId, selectedMembers: keyId ? [keyId] : [], selectedZone: null, selectedFoot: null, selectedHole: null, selectedTipDot: null, selectedWristRest: null });
    },
    // A scope only changes how the selected key is read (Layer: its layer, `sameLayer`); it selects no key of its own,
    // so Layer with nothing selected holds nothing.
    setSelectionScope: (scope: SelectionScope) => set({ selectionScope: scope }),
    setTransformTool: (tool: TransformTool) => set({ transformTool: tool }),
    setStepTickTranslation: (tick: number) => set({ stepTickTranslation: tick }),
    setStepTickRotation: (tick: number) => set({ stepTickRotation: tick }),
    // The frame and the act are UI preferences, so plain `set`s (no history step). The frame picks only the axes a
    // step is read in (and the up a yaw turns about); the act (Group or Solo) is the pill's own and a pick of the frame
    // leaves it as it is.
    setNudgeFrame: (frame) => set({ nudgeFrame: frame }),
    setSelectionPivot: (pivot) => set({ selectionPivot: pivot }),
    // The hovered edit tool, a plain `set` (no history step).
    setHoveredEditTool: (tool) => set({ hoveredEditTool: tool }),

    // Each member of the selection levelled on its own (`selectionActions.frames.ts`; a part by its constraint), one
    // undo step.
    zeroSelection: (target, frames) => {
      const state = get();
      const writes = zeroWrites(state, selectionMoveMembersOf(state), frames, target);
      if (writes) writeEdit(writes);
    },
    // True when it wrote. A shift the holder cut to nothing, or the writers round away, changes no record, and writes
    // no undo step.
    shiftMembers: (shifts, parts) => {
      const state = get();
      const writes = shiftWrites(state, shifts, parts);
      if (!writes || JSON.stringify(writes) === JSON.stringify(storeWritesBase(state))) return false;
      writeEdit(writes);
      return true;
    },

    resetKeyOverride: (keyId: string) => get().resetKeyOverrides([keyId]),

    // Every key of the list, and under the Both half selector each one's twin (`withTwinIds`), reset in ONE
    // `writeEdit`, so one history step.
    resetKeyOverrides: (keyIds: readonly string[]) => {
      if (keyIds.length === 0) return;
      const state = get();
      const ids = withTwinIds(state, keyIds);
      const newOverrides = { ...state.keyOverrides };
      for (const keyId of ids) delete newOverrides[keyId];
      // A reset returns to the board's saved adjustment, not to zero (that adjustment is the pose's own input,
      // `boardCurvedAdjustments`).
      writeEdit({
        keyOverrides: newOverrides, thumbSwitchDeltas: withoutThumbSwitchDeltas(state, ids),
      });
    },

    // One move field of every key of the list and, under the Both half selector, each one's twin (`withTwinIds`) back
    // to zero in ONE `writeEdit`, one history step: an override's field, a thumb switch's delta's field.
    resetKeyOverrideAxis: (keyIds, field) => {
      if (keyIds.length === 0) return;
      const state = get();
      const ids = withTwinIds(state, keyIds);
      const keyOverrides = { ...state.keyOverrides };
      const level = moveLevelShown(state, resolveLoadedBoard());
      const axisFields = moveFieldsOfAxis(field, level);
      for (const keyId of ids) {
        const own = keyOverrides[keyId];
        if (own && level === 'handPose' && own.handMove?.[field] !== undefined) {
          const rest = handMoveWithout(own, field);
          if (rest) keyOverrides[keyId] = rest;
          else delete keyOverrides[keyId];
          continue;
        }
        const taken = axisFields.filter((f) => own?.[f] !== undefined);
        if (!own || taken.length === 0) continue;
        const next = { ...own };
        for (const f of taken) delete next[f];
        if (Object.keys(next).length > 0) keyOverrides[keyId] = next;
        else delete keyOverrides[keyId];
      }
      writeEdit({ keyOverrides, thumbSwitchDeltas: withThumbSwitchAxisZeroed(state, ids, field) });
    },

    // ONE Snap to Surface over the selection, one undo step; nothing pushed when nothing changes. The keys' moves
    // back at the board's value, under the Both half selector their twins' too (`keySnapWrites`); each part by its
    // category (`partSnapSeats`: a wall part snapped to its wall, a faceplate part back at its file's seat, a PCB part
    // as it is).
    snapSelectedToSurface: () => {
      const state = get();
      const keys = keySnapWrites(state);
      const parts = partSnapSeats(state, selectionMembersOf(state).filter((m) => m.kind === 'part'));
      if (keys || parts) writeEdit({ ...keys, ...(parts ? { partSeatsByBoard: parts } : {}) });
    },

    addKeyAtSelection: (dx = 1, dy = 0) => {
      const state = get();
      // On a loaded board the gesture adds off-PCB switches, acting on the SELECTION SET in direction (dx, dy)
      // (`dx > 0` inboard, `dy > 0` above), each switch the grid cell one step from its parent
      // (`keyboardStore.offPcbSwitches.cells.ts`): one key selected -> one key; a row -> above/below a new row,
      // left/right one key extending it; a column -> beside a new column, above/below one key extending it. The
      // toolbar, the `+`/`=` shortcut and EditKeyTab pass the direction of the first plus the viewport overlay shows
      // (`AdjacencyOverlay.freeDirections.ts`), never a fixed one. A refusal (a cell a switch stands in, no anchor)
      // adds nothing and says why on the console; the callers only offer free directions.
      const planned = resolveSelectionAddForState(state, resolveLoadedBoard(), dx, dy);
      if (planned) {
        if (!planned.result.ok) {
          console.warn(`[offPcbSwitches] add refused: ${planned.result.reason}`);
          return;
        }
        // Under the Both half selector the add is made on the mirror half too; a mirror half that gets none (its cell
        // is taken, no mirror key) is named in the collisions bar by the plus that offered this add
        // (`AdjacencyOverlay.freeDirections.ts`). The selection becomes the switch made on the parent's own half, in
        // the key and the members both (as `setSelectedKey` writes it), so nothing reads the parent as still selected.
        const add = selectionAddWrites(state, planned, dx, dy, true);
        if (!add) return;
        publishAddRefusal(null);
        // A key the add puts in a neither group takes its place on its hand's anchor in the same undo step.
        const placed = neitherPlacesAfterAdds(state, planned.board, add.writes);
        writeEdit({ ...add.writes, ...placed, selectedKeyId: add.selected, selectedMembers: [add.selected] });
        disarmAfterAdds(state, planned.board, add.writes.assignmentEditsByBoard);
      }
      // No board loaded: no key is drawn, so there is nothing to add beside.
    },

    // THE MEMBERS' DELETE (the right-click menu's): exactly the selected keys and parts, whatever the scope (a row or
    // column scope's key is that key alone, a thumb key that key, not the cluster's outermost): the keys
    // (`removeGroupKeys`, the twins under Both with them) and each selected part off its selected half (`removePart`),
    // in one transaction, one undo step.
    removeSelectionMembers: () => {
      const state = get();
      const partMembers = selectionMembersOf(state).filter((m) => m.kind === 'part');
      const hasKeys = selectedKeySetOf(state).length > 0;
      if (partMembers.length === 0 && (!hasKeys || !resolveLoadedBoard())) return;
      state.startTransaction();
      if (hasKeys) removeGroupKeys(state);
      for (const { id, side } of partMembers) get().removePart(id, side);
      get().commitTransaction();
    },

    removeSelectedKey: () => {
      const state = get();
      const { selectionScope, selectedKeyId } = state;
      // A selection holding parts, or a group: the members' Delete (`removeSelectionMembers`), one undo step.
      if (isGroupSelection(state) || selectionMembersOf(state).some((m) => m.kind === 'part')) {
        state.removeSelectionMembers();
        return;
      }
      const board = resolveLoadedBoard();
      // No board loaded: no key is drawn, so there is nothing to remove.
      if (!board) return;
      // Row/column scope (a thumb anchor's own thumb row/column included) removes every member of the selected
      // key's row/column -- the one set the highlight shows (`scopeSetIdsOf`) -- each marked deleted, its definition
      // kept (`removeScopeMembers`, one update); under the Both halves selector
      // the members' twins go too. Falls through to the single-switch removal below when no member went.
      if (selectedKeyId && (selectionScope === 'row' || selectionScope === 'column')) {
        const ids = scopeSetIdsNow(state) ?? [];
        if (ids.length > 0 && state.removeScopeMembers(withTwinIds(state, ids)) > 0) return;
      } else if (selectionScope === 'layer' && resolveThumbAdjustTarget(state)) {
        // Layer scope on a thumb key removes the side's outermost (highest-T) thumb member -- the mirror of the
        // T1-anchored add, so a layer-scope delete undoes the most recent add -- through `removeScopeMembers`, which
        // removes a user addition and tombstones (the render's one merge boundary excludes it) the board's own. T numbers
        // are computed fresh from whichever switches remain, never stored on one. On a matrix key the layer is the
        // matrix and the delete falls through to that key alone.
        const all = getEffectiveSwitches(state, board);
        const side: LykillSide = all.find((sw) => sw.id === selectedKeyId)?.side ?? board.topology.bodies[0];
        // Under the Both halves selector the other half's outermost thumb key goes with it, in the same update
        // (`removeScopeMembers` removes user-added and board-native alike, one undo step).
        const outermost = resolveThumbClusterOutermost(all, side);
        const otherOutermost = bothHalvesInScope(state, board)
          ? resolveThumbClusterOutermost(all, side === 'left' ? 'right' : 'left')
          : null;
        const ids = [outermost?.id, otherOutermost?.id].filter((id): id is string => id !== undefined);
        if (ids.length > 0) state.removeScopeMembers(ids);
        return;
      }
      // A selected switch, matrix or thumb, in any other scope (key, layer): marked deleted, its definition kept, so
      // it is gone from the render. Under the Both halves selector its twin on the
      // other half goes with it, in the same update (one undo step).
      if (selectedKeyId) state.removeScopeMembers(withTwinIds(state, [selectedKeyId]));
    },

    translateSelection: (delta: [number, number, number], aim?: NudgeAim) => {
      const state = get();
      const writes = selectionMoveWrites(state, selectionMoveMembersOf(state), { shift: delta, turn: IDENTITY_TURN }, aim);
      if (writes) writeEdit(writes);
    },

    rotateSelection: (deltaRad: [number, number, number], poses?: SelectionGroupPoses, aim?: NudgeAim) => {
      const state = get();
      const turn = turnOfEuler(deltaRad);
      const writes = selectionMoveWrites(state, selectionMoveMembersOf(state), { shift: [0, 0, 0], turn }, aim, poses);
      if (writes) writeEdit(writes);
    },
  };
}
