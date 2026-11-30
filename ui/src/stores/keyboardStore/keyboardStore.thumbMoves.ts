/**
 * keyboardStore.thumbMoves -- a board's thumb moves under the hand in use (`ThumbBoardAdjustments`: the per-switch
 * moves and the cluster move per side): the active set's (`lykillBoard.handSets.ts`), the other hands' held beside the
 * store while the board is open (`keyboardStore.handSetCopies.ts`). The hand's place is the pose's (its thumb rest and
 * the disparity); the moves are that hand's corrections over it. Two maps hold them by board id: the board's welled
 * moves (`boardThumbMoves`, the active set's `thumb` as the store holds it) and the user's own laid over them
 * (`thumbSwitchDeltas`). The pose reads the two as one (`posedThumbDeltasOf`), and a save writes that same set
 * (`storeThumbMovesForFile`). The set also holds the board's cluster tilt (`clusterTiltDeg`), a pose input the board's
 * map alone carries (`thumbClusterTiltOf`, `withThumbClusterTilt`).
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { ThumbMovesByBoard } from '@/types/keyboardTypes.thumbPlacement';
import { composeMove } from './keyboardStore.moveCompose';
import { THUMB_CLUSTER_TILT_RANGE } from '@/components/viewport/boardWellPose/boardWellPose.thumb';
import type { ThumbBoardAdjustments, ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';

/** The store fields the thumb moves are read from: the user's moves and the board's welled moves under them. */
export interface ThumbMovesState {
  thumbSwitchDeltas: ThumbMovesByBoard;
  boardThumbMoves: ThumbMovesByBoard;
}

/**
 * `edit` laid on `base` as one delta, by the one rule every move is laid by (`composeMove`: the offsets add and the
 * edit's turn pre-multiplies the base's, the order a delta applies, `turn * home`; a cluster move turns about its
 * primary as moved, so the two compose the same way), rounded once. Neither: none.
 */
function composeThumbDelta(base: ThumbSwitchDelta | undefined, edit: ThumbSwitchDelta | undefined): ThumbSwitchDelta | undefined {
  return base || edit ? composeMove(base, edit) : undefined;
}

/**
 * The user's move `edit` laid on the board's `base`, switch by switch and side by side, each by the one rule (so a
 * board's move with none of the user's on it is rounded as a composed one is). The board's cluster tilt is kept.
 */
function composeThumbMoves(base: ThumbBoardAdjustments | undefined, edit: ThumbBoardAdjustments | undefined): ThumbBoardAdjustments {
  const switches: ThumbBoardAdjustments['switches'] = {};
  for (const id of new Set([...Object.keys(base?.switches ?? {}), ...Object.keys(edit?.switches ?? {})])) {
    const delta = composeThumbDelta(base?.switches[id], edit?.switches[id]);
    if (delta) switches[id] = delta;
  }
  const clusterBySide: ThumbBoardAdjustments['clusterBySide'] = {};
  for (const side of ['left', 'right'] as const) {
    const delta = composeThumbDelta(base?.clusterBySide[side], edit?.clusterBySide[side]);
    if (delta) clusterBySide[side] = delta;
  }
  return { switches, clusterBySide, ...(base?.clusterTiltDeg !== undefined ? { clusterTiltDeg: base.clusterTiltDeg } : {}) };
}

/** One posed map per (board map, user map): a selector hands out the same object until a map changes. */
const posedCache = new WeakMap<object, WeakMap<object, ThumbMovesByBoard>>();

/** WHAT THE POSE READS: each board's thumb moves, the board's with the user's laid on top. */
export function posedThumbDeltasOf(state: ThumbMovesState): ThumbMovesByBoard {
  const board = state.boardThumbMoves;
  const user = state.thumbSwitchDeltas;
  let byUser = posedCache.get(board);
  if (!byUser) {
    byUser = new WeakMap();
    posedCache.set(board, byUser);
  }
  let out = byUser.get(user);
  if (!out) {
    out = {};
    for (const boardId of new Set([...Object.keys(board), ...Object.keys(user)])) {
      out[boardId] = composeThumbMoves(board[boardId], user[boardId]);
    }
    byUser.set(user, out);
  }
  return out;
}

/** `boardId`'s cluster tilt, degrees off vertical: the board's own, or the declared value when its set holds none. */
export const thumbClusterTiltOf = (state: Pick<ThumbMovesState, 'boardThumbMoves'>, boardId: string): number =>
  state.boardThumbMoves[boardId]?.clusterTiltDeg ?? THUMB_CLUSTER_TILT_RANGE.defaultDeg;

/** The board's map with `boardId`'s cluster tilt set to `deg` (its moves kept); the same map when it is already that. */
export function withThumbClusterTilt(
  state: Pick<ThumbMovesState, 'boardThumbMoves'>, boardId: string, deg: number,
): Pick<ThumbMovesState, 'boardThumbMoves'> {
  const move = state.boardThumbMoves[boardId];
  if (move?.clusterTiltDeg === deg) return state;
  return { boardThumbMoves: { ...state.boardThumbMoves, [boardId]: { ...(move ?? { switches: {}, clusterBySide: {} }), clusterTiltDeg: deg } } };
}

/** One board's move, changed; the same object when there is nothing to change. */
export type ThumbMoveChange = (move: ThumbBoardAdjustments) => ThumbBoardAdjustments;

/**
 * Both maps with `boardId`'s move changed: the user's by `user`, and the board's by `board` (absent: the board's is
 * left as it is). A map that holds no move for the board, or whose move the change leaves as it is, is the same object.
 */
export function withThumbMovesChanged(
  state: ThumbMovesState, boardId: string, user: ThumbMoveChange, board?: ThumbMoveChange,
): ThumbMovesState {
  const changed = (map: ThumbMovesByBoard, change: ThumbMoveChange | undefined): ThumbMovesByBoard => {
    const move = map[boardId];
    const next = move && change ? change(move) : move;
    return next === move ? map : { ...map, [boardId]: next };
  };
  return { thumbSwitchDeltas: changed(state.thumbSwitchDeltas, user), boardThumbMoves: changed(state.boardThumbMoves, board) };
}

/** A change that drops the per-switch deltas of `ids` (the same move when it holds none of them). */
export const withoutThumbSwitches = (ids: readonly string[]): ThumbMoveChange => (move) => {
  if (!ids.some((id) => id in move.switches)) return move;
  const switches = { ...move.switches };
  for (const id of ids) delete switches[id];
  return { ...move, switches };
};

/**
 * WHAT A SAVE WRITES: `boardId`'s thumb set as a file carries it, the two maps' moves read as one, each switch kept by
 * `keeps` (a switch of the board) and the cluster moves, and the board's cluster tilt. A file that leaves the set out
 * (`fileCarries` false) keeps it out while the set holds no move and the tilt is the declared value, the value an open
 * fills it with: the set is then written with no tilt, and an empty set is none. Otherwise the tilt is always written.
 */
export function storeThumbMovesForFile(
  state: ThumbMovesState, boardId: string, keeps: (switchId: string) => boolean, fileCarries: boolean,
): ThumbBoardAdjustments {
  const moves = posedThumbDeltasOf(state)[boardId];
  const switches = Object.fromEntries(Object.entries(moves?.switches ?? {}).filter(([id]) => keeps(id)));
  const clusterBySide = { ...moves?.clusterBySide };
  const tilt = thumbClusterTiltOf(state, boardId);
  const silent = !fileCarries && Object.keys(switches).length === 0 && Object.keys(clusterBySide).length === 0
    && tilt === THUMB_CLUSTER_TILT_RANGE.defaultDeg;
  return silent ? { switches, clusterBySide } : { switches, clusterBySide, clusterTiltDeg: tilt };
}
