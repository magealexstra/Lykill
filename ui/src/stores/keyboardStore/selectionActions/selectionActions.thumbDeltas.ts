/**
 * selectionActions.thumbDeltas -- the user's thumb adjustments on a loaded board (`thumbSwitchDeltas`): what a
 * selection edits (`resolveThumbAdjustTarget`), and the pure read and write of one delta.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyboardState } from '../types';
import { useBoardStore } from '@/stores/boardStore';
import type { ThumbMovesByBoard } from '@/types/keyboardTypes.thumbPlacement';
import { resolveLoadedBoard, getEffectiveSwitches, type EffectiveSwitchState } from '../keyboardStore.offPcbSwitches';
import { withThumbMovesChanged, withoutThumbSwitches, type ThumbMovesState } from '../keyboardStore.thumbMoves';
import type { ThumbBoardAdjustments, ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';

/** The all-zero thumb delta. */
const ZERO_THUMB_DELTA: Readonly<ThumbSwitchDelta> = {
  offsetX: 0, offsetY: 0, offsetZ: 0, rotX: 0, rotY: 0, rotZ: 0,
};

/**
 * What a thumb-cluster edit on the current selection writes to, or null
 * when the selection is not on a loaded board's thumb cluster: key scope on a thumb switch -> that switch's delta; layer scope
 * on a thumb switch -> its side's cluster move (a matrix key's layer is the matrix, never a thumb target). Resolved from the switch's own
 * `isThumb` (`getEffectiveSwitches`: native plus off-PCB, minus removed),
 * never from its id.
 */
export type ThumbAdjustTarget =
  | { boardId: string; kind: 'switch'; switchId: string; side: 'left' | 'right' }
  | { boardId: string; kind: 'cluster'; side: 'left' | 'right' };

export function resolveThumbAdjustTarget(
  state: Pick<KeyboardState, 'selectedKeyId' | 'selectionScope' | 'offPcbSwitchesByBoard' | 'removedNativeSwitchIdsByBoard'> & EffectiveSwitchState,
): ThumbAdjustTarget | null {
  const { selectedKeyId, selectionScope } = state;
  if (!selectedKeyId || (selectionScope !== 'key' && selectionScope !== 'layer')) return null;
  const board = resolveLoadedBoard();
  if (!board) return null;
  const sw = getEffectiveSwitches(state, board).find((m) => m.id === selectedKeyId);
  if (!sw) return null;
  // The half the generator solves a switch in: a `center` switch is drawn in
  // the left half (`buildShownHalfNodes`).
  const side: 'left' | 'right' = sw.side === 'right' ? 'right' : 'left';
  if (!sw.isThumb) return null;
  if (selectionScope === 'layer') return { boardId: board.id, kind: 'cluster', side };
  return { boardId: board.id, kind: 'switch', switchId: sw.id, side };
}

/** The current delta at `target` in `deltas` (zero when none). */
export function readThumbDelta(
  deltas: ThumbMovesByBoard | undefined, target: ThumbAdjustTarget,
): ThumbSwitchDelta {
  const board = deltas?.[target.boardId];
  const d = target.kind === 'switch' ? board?.switches[target.switchId] : board?.clusterBySide[target.side];
  return { ...ZERO_THUMB_DELTA, ...d };
}

/** True when two deltas differ beyond the panel's tolerances (0.001 mm, 0.0001 rad). */
function deltasDiffer(a: ThumbSwitchDelta, b: ThumbSwitchDelta): boolean {
  return Math.abs(a.offsetX - b.offsetX) > 0.001 || Math.abs(a.offsetY - b.offsetY) > 0.001
    || Math.abs(a.offsetZ - b.offsetZ) > 0.001 || Math.abs(a.rotX - b.rotX) > 0.0001
    || Math.abs(a.rotY - b.rotY) > 0.0001 || Math.abs(a.rotZ - b.rotZ) > 0.0001;
}

/**
 * Is `target` off the board's own value (what a reset returns to: no user delta)? A switch: its delta. A cluster: the
 * side's cluster move, or any thumb switch's delta on that side. Reset Overrides' enable rule.
 */
export function thumbTargetOffBoard(
  state: Pick<KeyboardState, 'offPcbSwitchesByBoard' | 'removedNativeSwitchIdsByBoard'> & ThumbMovesState & EffectiveSwitchState,
  target: ThumbAdjustTarget,
): boolean {
  const shown = state.thumbSwitchDeltas;
  if (deltasDiffer(readThumbDelta(shown, target), ZERO_THUMB_DELTA)) return true;
  if (target.kind === 'switch') return false;
  const board = resolveLoadedBoard();
  if (!board) return false;
  return getEffectiveSwitches(state, board)
    .filter((sw) => sw.isThumb && (sw.side === 'right' ? 'right' : 'left') === target.side)
    .some((sw) => {
      const t: ThumbAdjustTarget = { boardId: target.boardId, kind: 'switch', switchId: sw.id, side: target.side };
      return deltasDiffer(readThumbDelta(shown, t), ZERO_THUMB_DELTA);
    });
}

/** A copy of `deltas` with `next` as the delta at `target`. */
export function writeThumbDelta(
  deltas: ThumbMovesByBoard | undefined, target: ThumbAdjustTarget, next: ThumbSwitchDelta,
): ThumbMovesByBoard {
  const board: ThumbBoardAdjustments = deltas?.[target.boardId] ?? { switches: {}, clusterBySide: {} };
  const updated: ThumbBoardAdjustments = target.kind === 'switch'
    ? { ...board, switches: { ...board.switches, [target.switchId]: next } }
    : { ...board, clusterBySide: { ...board.clusterBySide, [target.side]: next } };
  return { ...deltas, [target.boardId]: updated };
}

/**
 * The user's thumb deltas with the given switches' entries removed from the active board's (the switch is back at the
 * board's own move). The store's map, the same object when none of them has an entry.
 */
export function withoutThumbSwitchDeltas(
  state: ThumbMovesState, switchIds: readonly string[],
): KeyboardState['thumbSwitchDeltas'] {
  const boardId = useBoardStore.getState().activeBoardId;
  if (!boardId) return state.thumbSwitchDeltas;
  return withThumbMovesChanged(state, boardId, withoutThumbSwitches(switchIds)).thumbSwitchDeltas;
}

/**
 * The user's thumb deltas with one move field of the given switches' deltas set to zero on the active board, the
 * others kept. The store's map when none of them has that field off zero.
 */
export function withThumbSwitchAxisZeroed(
  state: ThumbMovesState, switchIds: readonly string[], field: keyof ThumbSwitchDelta,
): KeyboardState['thumbSwitchDeltas'] {
  const boardId = useBoardStore.getState().activeBoardId;
  const deltas = state.thumbSwitchDeltas;
  const board = boardId ? deltas[boardId] : undefined;
  if (!boardId || !board) return deltas;
  const switches = { ...board.switches };
  const zeroed = switchIds.filter((id) => (switches[id]?.[field] ?? 0) !== 0);
  if (zeroed.length === 0) return deltas;
  for (const id of zeroed) switches[id] = { ...switches[id], [field]: 0 };
  return { ...deltas, [boardId]: { ...board, switches } };
}
