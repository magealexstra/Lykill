/**
 * keyboardStore.handSetCopies -- THE OPEN BOARD'S WORKING COPIES PER HAND (`keyboardTypes.handSetCopies.ts`).
 *
 * The board's posed data is one copy per hand in the session, as the file holds one set per hand. The hand in use's
 * copy is the store's own fields (`HandSetCopy`), which the pose and the UI read exactly as before; every other hand
 * the board was posed under is held beside them, whole (`heldHandSetCopies`).
 *
 * A HAND CHANGE (`handChangeFields`: a pick of another profile, a size preset) swaps the copy: the leaving hand's is
 * held with its edits; the arriving hand's is the one the session holds for it, as it was left, else the file's under
 * it (its active set, `resolvedHandSetOf`: its own set, else its size's, else none), held at its stamp
 * (`holdFileMovesAtOpen`), its own caches or none (the welled raise opens a load on its own cache, `welledRaiseOnLoad`).
 * Medium, then Large, then Medium again: the Medium edits are where they were left. What is not posed under a hand (the
 * keys' places on the flat level, their labels and parts, the case, the matrix) is the board's and is not swapped.
 *
 * THE EDITED MARK (`editedHandSets`): a hand is marked once a write made by the user (not the app settling itself,
 * `isSettling`) changes its copy while it is the hand in use; the app's own writes of a copy (an open, a hand change, a
 * reset) set the marks in the same write. A Save under the hand clears its mark (`onBoardSaved`). The leave guard reads
 * the hands not in use (`unsavedHeldHandSetsOf`); the hand in use is the save request's to read.
 *
 * A SAVE takes the hand in use's copy as the store holds it (`activeHandSetOf`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { StoreApi, UseBoundStore } from 'zustand';
import type { LykillBoard, NeitherPlace } from '@/types/lykillBoard';
import type { HandSizeSetId, LykillHandSetId, ResolvedHandSet } from '@/types/lykillBoard.handSets';
import type { LykillWelledMoves } from '@/types/lykillBoard.welled';
import type { LykillWelledHeight } from '@/types/lykillBoard.welledLayout';
import type { HandSetCopy } from '@/types/keyboardTypes.handSetCopies';
import type { KeyOverride } from '@/types/keyboardTypes.keyOverride';
import type { ThumbBoardAdjustments } from '@/types/keyboardTypes.thumbDeltas';
import type { LykillKeyAdjustment } from '@/types/lykillBoard';
import { useBoardStore } from '@/stores/boardStore';
import { isSettling } from '@/stores/projectStore.settling';
import { onBoardSaved } from '@/components/studio/boardSave/boardSave.seam';
import { closeBoardLoad, openLoadOf } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.reach';
import { neitherPlacesOf } from '@/components/viewport/boardWellPose/boardWellPose.neitherPlace';
import type { KeyboardState } from './types';
import { fileWelledHeightOf, handSetIdOf, resolvedHandSetOf } from './keyboardStore.handSets';
import { boardHeightsToSave, welledRaiseOnLoad, type BoardHeightStamp } from './keyboardStore.boardHeight';
import {
  KEY_ADJUSTMENT_FIELDS, handPoseMovesToSave, holdFileMovesAtOpen, movesToSave, seedFromBoardAdjustments, withBoardThumbMoves,
} from './selectionActions/selectionActions.boardAdjustments';

/** The key override fields that are a hand's move: the welled level's six and the Hand Pose level's `handMove`. */
const HAND_MOVE_FIELDS = [...KEY_ADJUSTMENT_FIELDS, 'handMove'] as const satisfies readonly (keyof KeyOverride)[];

/** The store fields a hand's copy is (`HandSetCopy`), for the edited mark's read. */
type CopyFields = Pick<KeyboardState, 'keyOverrides' | 'boardCurvedAdjustments' | 'boardHandPoseMoves' | 'boardThumbMoves'
  | 'thumbSwitchDeltas' | 'neitherPlacesByBoard' | 'boardHeightRaiseMm' | 'welledHeightsByBoard' | 'partSeatsByBoard'>;

/** A value's copy, through JSON (an undefined value stays undefined). */
const copied = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)) as T);

/** Each key's hand move alone (`HAND_MOVE_FIELDS`), a key with none left out. */
function handMovesOf(keyOverrides: Readonly<Record<string, KeyOverride>>): Record<string, KeyOverride> {
  const out: Record<string, KeyOverride> = {};
  for (const [id, o] of Object.entries(keyOverrides)) {
    const move = Object.fromEntries(HAND_MOVE_FIELDS.filter((f) => o[f] !== undefined).map((f) => [f, copied(o[f])])) as KeyOverride;
    if (Object.keys(move).length > 0) out[id] = move;
  }
  return out;
}

/** `keyOverrides` with every key's hand move taken off and `moves` laid on; a key left with nothing goes. */
function withHandMoves(keyOverrides: Readonly<Record<string, KeyOverride>>, moves: Readonly<Record<string, KeyOverride>>): Record<string, KeyOverride> {
  const out: Record<string, KeyOverride> = {};
  for (const id of new Set([...Object.keys(keyOverrides), ...Object.keys(moves)])) {
    const rest: KeyOverride = { ...keyOverrides[id] };
    for (const f of HAND_MOVE_FIELDS) delete rest[f];
    const next = { ...rest, ...copied(moves[id]) };
    if (Object.keys(next).length > 0) out[id] = next;
  }
  return out;
}

/** The hand in use's copy of board `boardId` as the store holds it (see the file's head), a copy. */
export function handSetCopyOf(state: CopyFields, boardId: string): HandSetCopy {
  return {
    curvedAdjustments: copied(state.boardCurvedAdjustments),
    handPoseMoves: copied(state.boardHandPoseMoves),
    thumb: copied(state.boardThumbMoves[boardId]),
    userThumb: copied(state.thumbSwitchDeltas[boardId]),
    userMoves: handMovesOf(state.keyOverrides),
    neitherPlaces: copied(state.neitherPlacesByBoard[boardId]),
    raiseMm: state.boardHeightRaiseMm,
    height: copied(state.welledHeightsByBoard[boardId]),
    welledPartSeats: copied(state.partSeatsByBoard[boardId]?.welled),
  };
}

/** `byBoard` with board `boardId`'s entry made exactly `value` (undefined: the entry goes). */
function withEntry<V>(byBoard: Readonly<Record<string, V>>, boardId: string, value: V | undefined): Record<string, V> {
  const next = { ...byBoard };
  if (value === undefined) delete next[boardId];
  else next[boardId] = value;
  return next;
}

/** The store fields that make `copy` the hand in use's copy of board `boardId`, over `state`. */
function fieldsOfCopy(state: CopyFields, boardId: string, copy: HandSetCopy): CopyFields {
  const seats = state.partSeatsByBoard[boardId];
  const restSeats = { ...seats };
  delete restSeats.welled;
  const boardSeats = copy.welledPartSeats ? { ...restSeats, welled: copied(copy.welledPartSeats) } : restSeats;
  return {
    keyOverrides: withHandMoves(state.keyOverrides, copy.userMoves),
    boardCurvedAdjustments: copied(copy.curvedAdjustments),
    boardHandPoseMoves: copied(copy.handPoseMoves),
    boardThumbMoves: withBoardThumbMoves(state.boardThumbMoves, boardId, copied(copy.thumb)),
    thumbSwitchDeltas: withBoardThumbMoves(state.thumbSwitchDeltas, boardId, copied(copy.userThumb)),
    neitherPlacesByBoard: withEntry(state.neitherPlacesByBoard, boardId, copied(copy.neitherPlaces)),
    boardHeightRaiseMm: copy.raiseMm,
    welledHeightsByBoard: withEntry(state.welledHeightsByBoard, boardId, copied(copy.height)),
    partSeatsByBoard: withEntry(state.partSeatsByBoard, boardId, Object.keys(boardSeats).length > 0 ? boardSeats : undefined),
  };
}

/** A hand's copy with nothing of the session's in it: the file's moves under the hand are seeded over it. */
const BLANK_COPY: HandSetCopy = {
  curvedAdjustments: {}, handPoseMoves: {}, thumb: undefined, userThumb: undefined, userMoves: {}, neitherPlaces: undefined,
  raiseMm: 0, height: undefined, welledPartSeats: undefined,
};

/**
 * The store fields of `board`'s copy under the hand `next` holds, from the file (see the file's head): nothing of the
 * session's, the active set's moves held at its stamp and seeded, the welled raise on the hand's own cache (its load
 * opened). `line`: the bar's line of a move that could not be held, or null.
 */
function fileCopyFields(next: KeyboardState, board: LykillBoard): { fields: Partial<KeyboardState>; line: string | null } {
  const blank = { ...next, ...fieldsOfCopy(next, board.id, BLANK_COPY) };
  // The thumb set seeded first, so the hold reads the cluster's tilt the set holds; the held moves seeded after it.
  const seeded = { ...blank, ...seedFromBoardAdjustments(blank, board) };
  const line = holdFileMovesAtOpen(seeded, board);
  const held = { ...seeded, ...seedFromBoardAdjustments(seeded, board) };
  return {
    fields: { ...fieldsOfCopy(next, board.id, handSetCopyOf(held, board.id)), boardHeightRaiseMm: welledRaiseOnLoad(held, board) },
    line,
  };
}

/**
 * THE HAND CHANGE'S WRITE (see the file's head): `handFields` (the pick's fields over `state`) with the open board's
 * copies swapped, where the pick changes the hand set and `board` (the open board's file) is loaded. The leaving hand's
 * copy is held; the arriving hand's is the session's, else the file's. The edited marks stand. A bar line of a move that
 * could not be held joins the bar. Where the hand set stays, or no board is open, `handFields` alone.
 */
export function handChangeFields(state: KeyboardState, handFields: Partial<KeyboardState>, board: LykillBoard | null): Partial<KeyboardState> {
  const next: KeyboardState = { ...state, ...handFields };
  const leaving = handSetIdOf(state);
  const arriving = handSetIdOf(next);
  if (leaving === arriving || !board) return handFields;
  const held = { ...state.heldHandSetCopies, [leaving]: handSetCopyOf(state, board.id) };
  const kept = held[arriving];
  delete held[arriving];
  const barOf = (line: string | null) => (line ? { boardMetadataError: state.boardMetadataError ? `${state.boardMetadataError} ${line}` : line } : {});
  if (kept) {
    // The kept copy's raise stands as it was left: no load is open on it. Its moves were held when it was first posed;
    // the part seats are held again for it (`holdFileMovesAtOpen`), as their readers read the hand in use's.
    closeBoardLoad();
    const fields = fieldsOfCopy(next, board.id, kept);
    return { ...handFields, ...fields, heldHandSetCopies: held, ...barOf(holdFileMovesAtOpen({ ...next, ...fields }, board)) };
  }
  const file = fileCopyFields(next, board);
  return { ...handFields, ...file.fields, heldHandSetCopies: held, ...barOf(file.line) };
}

/** True when the hand in use's copy of board `boardId` differs between two states (the stored height, the builds' own
 * record, is not the user's). */
function copyChanged(prev: KeyboardState, next: KeyboardState, boardId: string): boolean {
  if (prev.boardCurvedAdjustments !== next.boardCurvedAdjustments || prev.boardHandPoseMoves !== next.boardHandPoseMoves) return true;
  if (prev.boardHeightRaiseMm !== next.boardHeightRaiseMm) return true;
  if (prev.boardThumbMoves[boardId] !== next.boardThumbMoves[boardId] || prev.thumbSwitchDeltas[boardId] !== next.thumbSwitchDeltas[boardId]) return true;
  if (prev.neitherPlacesByBoard[boardId] !== next.neitherPlacesByBoard[boardId]) return true;
  if (prev.partSeatsByBoard[boardId]?.welled !== next.partSeatsByBoard[boardId]?.welled) return true;
  if (prev.keyOverrides === next.keyOverrides) return false;
  return JSON.stringify(handMovesOf(prev.keyOverrides)) !== JSON.stringify(handMovesOf(next.keyOverrides));
}

/**
 * Holds the edited marks (see the file's head) on `store`: a user's write that changes the hand in use's copy marks the
 * hand; a write that sets the marks itself, a hand change, the app settling itself and the build's own writes while the
 * board's load is open (the raise re-solved at a reach report, the seats held at the first report) are not read. A Save
 * of the open board clears the hand in use's mark.
 */
export function holdHandSetMarks(store: UseBoundStore<StoreApi<KeyboardState>>): void {
  store.subscribe((next, prev) => {
    if (isSettling() || next.editedHandSets !== prev.editedHandSets || next.skraId !== prev.skraId) return;
    const boardId = useBoardStore.getState().activeBoardId;
    if (boardId === null || openLoadOf(boardId) !== null) return;
    const hand = handSetIdOf(next);
    if (next.editedHandSets.includes(hand) || !copyChanged(prev, next, boardId)) return;
    store.setState({ editedHandSets: [...next.editedHandSets, hand] });
  });
  onBoardSaved((boardId) => {
    const state = store.getState();
    if (useBoardStore.getState().activeBoardId !== boardId) return;
    const hand = handSetIdOf(state);
    if (state.editedHandSets.includes(hand)) store.setState({ editedHandSets: state.editedHandSets.filter((h) => h !== hand) });
  });
}

/**
 * THE LEAVE GUARD'S READ of the hands not in use: the hands whose working copy of the open board was edited since its
 * open or the last Save under that hand, held beside the hand in use's (a Save writes the hand in use's alone). Empty:
 * nothing of another hand would be lost.
 */
export function unsavedHeldHandSetsOf(state: Pick<KeyboardState, 'skraId' | 'editedHandSets' | 'heldHandSetCopies'>): LykillHandSetId[] {
  const inUse = handSetIdOf(state);
  return state.editedHandSets.filter((hand) => hand !== inUse && hand in state.heldHandSetCopies);
}

/** The active set as the store holds it now, for a Save under the hand in use (`activeHandSetOf`). */
export interface ActiveHandSet {
  /** The set a Save writes: the hand in use's id. */
  setId: LykillHandSetId;
  /** The hand's size (the hand itself, or a profile's nearest preset). */
  size: HandSizeSetId | undefined;
  /** The file's chain under the hand: what the set stood on at the open (its own set, if any, under `resolved.own`). */
  resolved: ResolvedHandSet;
  /** The finger and thumb moves as they stand (`movesToSave`): the board's held moves with the user's on top. */
  moves: LykillWelledMoves & { thumb: ThumbBoardAdjustments };
  /** The flat Hand Pose moves as they stand (`handPoseMovesToSave`), or undefined with none. */
  handPoseMoves: Record<string, LykillKeyAdjustment> | undefined;
  /** The neither places as the pose lays them: the file's chain as held, the session's over them. */
  neitherPlaces: Readonly<Record<string, NeitherPlace>>;
  /** The welled height cache a Save writes (`boardHeightsToSave`), or undefined where none is written. */
  boardHeight: BoardHeightStamp | undefined;
  /** The stored height record: the session's solve under the hand, else the hand's own set's. */
  height: LykillWelledHeight | undefined;
}

/**
 * THE ACTIVE SET AS THE STORE HOLDS IT NOW, for a Save of `board` under the hand in use: the set id, the moves, the
 * flat Hand Pose moves, the neither places, the caches. The hand stamp is the Save's to take from `state` (everything
 * the pose reads from the hand). A Save writes this set under `setId` and no other.
 */
export function activeHandSetOf(state: KeyboardState, board: LykillBoard): ActiveHandSet {
  const setId = handSetIdOf(state);
  const resolved = resolvedHandSetOf(board, setId);
  return {
    setId,
    size: resolved.size,
    resolved,
    moves: movesToSave(state, board),
    handPoseMoves: handPoseMovesToSave(state, board),
    neitherPlaces: { ...neitherPlacesOf(board, setId), ...state.neitherPlacesByBoard[board.id] },
    boardHeight: boardHeightsToSave(state, board.id).welled,
    height: state.welledHeightsByBoard[board.id] ?? fileWelledHeightOf(board, setId),
  };
}
