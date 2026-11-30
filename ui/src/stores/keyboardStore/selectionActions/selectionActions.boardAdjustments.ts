/**
 * selectionActions.boardAdjustments -- a board's saved adjustments (its active set under the hand in use,
 * `resolvedHandSetOf`: the hand's own set, else its size's, else none) as the store's starting point and as what a
 * Reset returns to: the pure pieces the reset actions, the board switch and the hand change share. The board comes from
 * `resolveLoadedBoard` (the board store); nothing here touches viewport code.
 *
 * A board's curved key adjustments and its welled thumb moves are the pose's input only. They live in the store's own
 * slices (`boardCurvedAdjustments`, `boardThumbMoves`), never in `keyOverrides` or the user's `thumbSwitchDeltas`, so
 * the flat layout (which reads the user's moves and the placements) never draws them. The pose lays each slice under
 * the user's own moves (`withCurvedAdjustments`, `posedThumbDeltasOf`), and a save writes the two together
 * (`movesToSave`). The flat engine's Hand Pose moves are kept the same way, apart
 * (`boardHandPoseMoves`, `handPoseMovesToSave`).
 *
 * The file's moves carry stamps (the default each was measured from, `lykillBoard.stamp.ts`); the slices never do. A
 * board's open, and each hand it is first posed under after, holds the active set's moves once
 * (`holdFileMovesAtOpen`: each solved again where the computation under it changed), and every read of them here under
 * that hand gives the held moves from then on.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillKeyAdjustment, LykillStampedKeyMove, LykillStampedThumbMove } from '@/types/lykillBoard';
import type { LykillWelledMoves } from '@/types/lykillBoard.welled';
import type { HandSetDeltas, LykillHandSetId } from '@/types/lykillBoard.handSets';
import type { KeyboardState } from '../types';
import { handSetIdOf, resolvedHandSetOf } from '../keyboardStore.handSets';
import { storeThumbMovesForFile, type ThumbMoveChange } from '../keyboardStore.thumbMoves';
import { composeMove, sparseMove } from '../keyboardStore.moveCompose';
import type { ThumbMovesByBoard } from '@/types/keyboardTypes.thumbPlacement';
import type { ThumbBoardAdjustments, ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';
import type { LykillKeyPart, LykillKeySocket } from '@/types/lykillBoard.keyPart';
import type { KeyOverride } from '@/types/keyboardTypes.keyOverride';
import type { KeycapProfile } from '@/types/keyboardTypes.catalogEnums';
import { KEY_PLACE_FIELDS, moveLevelShown, type MoveLevel } from './selectionActions.keyPlaces';

/** The six transform fields of a `KeyOverride`: what a board's key adjustment holds. */
export const KEY_ADJUSTMENT_FIELDS = ['offsetX', 'offsetY', 'offsetZ', 'rotX', 'rotY', 'rotZ'] as const;

/** Every override field that moves its key: the six, the key's place (the switch's own `x`, `y`, `rotationDeg`) and the Hand Pose's `handMove`. */
export const KEY_MOVE_FIELDS = [...KEY_ADJUSTMENT_FIELDS, ...KEY_PLACE_FIELDS, 'handMove'] as const;

/**
 * A key's override after a reset: the move fields (the six and the place) gone. With `keepOther` the key's non-move fields (label,
 * keycode, ...) stay; without it they go too. Undefined when nothing is left (the entry goes). The board's
 * own curved adjustment is not in a key override (`boardCurvedAdjustments`), so a reset leaves it.
 */
export function overrideWithoutMoves(current: KeyOverride | undefined, keepOther: boolean): KeyOverride | undefined {
  const rest: KeyOverride = keepOther && current ? { ...current } : {};
  for (const field of KEY_MOVE_FIELDS) delete rest[field];
  return keepOther || Object.keys(rest).length > 0 ? rest : undefined;
}

/**
 * The move of a key that starts at the board's curved adjustment `base` and takes the user's own move `edit` on
 * top, as one adjustment (what the pose shows and a save writes): the one rule every move is laid by
 * (`composeMove`: offsets add, the user's turn pre-multiplied over the board's, rounded once), its zero figures left out.
 */
function combinedKeyMove(base: LykillKeyAdjustment | undefined, edit: KeyOverride | undefined): LykillKeyAdjustment {
  return sparseMove(composeMove(base, edit));
}

/**
 * The key overrides the pose reads: `keyOverrides` with each key's board curved adjustment (`adjustments`) laid
 * under its own move (`combinedKeyMove`). The flat layout never calls this. The same object when there are none.
 */
export function withCurvedAdjustments(
  keyOverrides: Record<string, KeyOverride>, adjustments: Record<string, LykillKeyAdjustment> | undefined,
): Record<string, KeyOverride> {
  const ids = Object.keys(adjustments ?? {});
  if (!adjustments || ids.length === 0) return keyOverrides;
  const merged = { ...keyOverrides };
  for (const id of ids) {
    const rest: KeyOverride = { ...merged[id] };
    for (const field of KEY_MOVE_FIELDS) delete rest[field];
    merged[id] = { ...rest, ...combinedKeyMove(adjustments[id], merged[id]) };
  }
  return merged;
}

/**
 * The board file's move a key stands on where the pose lays it, by the level shown: the curved adjustment on the
 * welled level (the curved engine, Ergonomic with no PCB rendered, on a board whose pose the app computes) and the Hand
 * Pose move on the hand pose level (the flat engine with the Hand Pose on). Undefined on the place level (the flat
 * layout lays neither) and where the file has none.
 */
export function moveBaseOf(
  state: Pick<KeyboardState, 'boardCurvedAdjustments' | 'boardHandPoseMoves' | 'ergonomicMode' | 'useStandardPcb' | 'isCustomErgoUnlocked' | 'flatHandPose'>,
  board: Pick<LykillBoard, 'id' | 'posedBy'> | null, keyId: string,
): LykillKeyAdjustment | undefined {
  const level = moveLevelShown(state, board);
  if (level === 'welled') return state.boardCurvedAdjustments[keyId];
  return level === 'handPose' ? state.boardHandPoseMoves[keyId] : undefined;
}

/**
 * The key overrides a level draws, as the generator reads them (the six move fields are THE move it lays after the
 * pose): `keyOverrides` with the other levels' records taken off every key. The welled level keeps the six and drops the
 * place and the Hand Pose's; the place level keeps the place and drops the six and the Hand Pose's; the hand pose level
 * drops the six and the place and reads each key's `handMove` as its six, over the file's Hand Pose move
 * (`handPoseMoves`, laid under it). The same object when there is nothing to take off or put in.
 */
export function overridesOfLevel(
  keyOverrides: Record<string, KeyOverride>, level: MoveLevel,
  handPoseMoves: Readonly<Record<string, LykillKeyAdjustment>> = {},
): Record<string, KeyOverride> {
  const other: readonly (keyof KeyOverride)[] = level === 'welled'
    ? [...KEY_PLACE_FIELDS, 'handMove']
    : level === 'place' ? [...KEY_ADJUSTMENT_FIELDS, 'handMove'] : [...KEY_ADJUSTMENT_FIELDS, ...KEY_PLACE_FIELDS, 'handMove'];
  const strip = Object.values(keyOverrides).some((o) => other.some((f) => o[f] !== undefined));
  const stripped = !strip ? keyOverrides : Object.fromEntries(Object.entries(keyOverrides).map(([id, o]) => {
    const rest: KeyOverride = { ...o };
    for (const f of other) delete rest[f];
    return [id, level === 'handPose' ? { ...rest, ...o.handMove } : rest];
  }));
  return level === 'handPose' ? withCurvedAdjustments(stripped, handPoseMoves) : stripped;
}

/** The six move fields of a key as one figure: its base (the file's adjustment) with the user's move `edit` (the figures of the level shown, `keyMoveViewOf`) on top. */
export function moveOnBase(base: LykillKeyAdjustment | undefined, edit: KeyOverride | undefined): Record<(typeof KEY_ADJUSTMENT_FIELDS)[number], number> {
  const move = combinedKeyMove(base, edit);
  return {
    offsetX: move.offsetX ?? 0, offsetY: move.offsetY ?? 0, offsetZ: move.offsetZ ?? 0,
    rotX: move.rotX ?? 0, rotY: move.rotY ?? 0, rotZ: move.rotZ ?? 0,
  };
}

/** A thumb cluster's reset on `side`: the side's cluster move and the deltas of its switches `sideIds` gone. */
export const thumbClusterReset = (sideIds: readonly string[], side: 'left' | 'right'): ThumbMoveChange => (move) => {
  if (!(side in move.clusterBySide) && !sideIds.some((id) => id in move.switches)) return move;
  const switches = { ...move.switches };
  for (const id of sideIds) delete switches[id];
  const clusterBySide = { ...move.clusterBySide };
  delete clusterBySide[side];
  return { switches, clusterBySide };
};

/**
 * A board file's saved moves under one hand as the load held them (`boardSave.stampHold.ts`): each move solved again over
 * its default as computed now where the default is not its stamp, the stamps left off. The store's slices read these.
 */
export interface HeldFileMoves {
  keyOverrides: Record<string, LykillKeyAdjustment>;
  handPoseMoves: Record<string, LykillKeyAdjustment>;
  thumb: ThumbBoardAdjustments | undefined;
}

/** The held moves of each board file read, per hand (by the board file's own object: a file read again is held again). */
const heldByBoard = new WeakMap<object, Map<LykillHandSetId, HeldFileMoves>>();

/** The load's held moves of `board` under hand `hand`, or undefined where none is held. */
const heldOf = (board: object, hand: LykillHandSetId): HeldFileMoves | undefined => heldByBoard.get(board)?.get(hand);

/** Records `held` as `board`'s moves under hand `hand` for every read of them below (the load's hold, once per board file and hand). */
export function holdFileMoves(board: LykillBoard, hand: LykillHandSetId, held: HeldFileMoves): void {
  const byHand = heldByBoard.get(board) ?? new Map<LykillHandSetId, HeldFileMoves>();
  byHand.set(hand, held);
  heldByBoard.set(board, byHand);
}

/**
 * The load's holds of a board file's active set (`boardSave.stampHold.ts`, which poses the board and so registers
 * itself here): `moves`, the moves and the neither places; `seats`, the part seats. Each answers the bar's lines of
 * what it could not hold.
 */
interface FileHolder {
  moves: (state: KeyboardState, board: LykillBoard) => string[];
  seats: (state: KeyboardState, board: LykillBoard) => string[];
}
let fileHolder: FileHolder | null = null;

/** Registers the load's holds of the saved moves and the part seats. */
export function registerFileMoveHolder(holder: FileHolder): void {
  fileHolder = holder;
}

/** The line of a build with no hold registered: the file is read as it is. */
const NO_HOLDER_LINE = 'The saved moves and part seats were read as the file has them, with no check of their stamps (the load\'s hold is not in this build).';

/**
 * THE LOAD'S HOLD of `board`'s active set under the hand in use, at `state` (the board's own settings, as its open or
 * the hand change leaves them): the set's moves once per board file and hand, each solved again where its default
 * changed (`holdFileMoves`, the reads below then giving the held moves), and its part seats every time a hand is posed
 * (a board open, every hand change: the seats' readers read the hand in use's). The bar's line when no hold is
 * registered (the file is then read as it is), or of what could not be held; else null.
 */
export function holdFileMovesAtOpen(state: KeyboardState, board: LykillBoard): string | null {
  if (!fileHolder) return NO_HOLDER_LINE;
  const lines = [...(heldOf(board, handSetIdOf(state)) ? [] : fileHolder.moves(state, board)), ...fileHolder.seats(state, board)];
  return lines.length > 0 ? lines.join(' ') : null;
}

/**
 * THE PART SEATS HELD AGAIN under the hand in use, at `state`: for a set that caches no least, whose seats wait on the
 * least the first reach report gives (`welledRaiseOnReport`). The bar's line of what could not be held, else null.
 */
export function holdFileSeatsAgain(state: KeyboardState, board: LykillBoard): string | null {
  if (!fileHolder) return NO_HOLDER_LINE;
  const lines = fileHolder.seats(state, board);
  return lines.length > 0 ? lines.join(' ') : null;
}

/** `moves` with each move's six figures alone (the stamp left off), a copy. */
function withoutStamps(moves: Readonly<Record<string, LykillStampedKeyMove>> | undefined): Record<string, LykillKeyAdjustment> {
  const fields = ['offsetX', 'offsetY', 'offsetZ', 'rotX', 'rotY', 'rotZ'] as const;
  return Object.fromEntries(Object.entries(moves ?? {}).map(([id, move]) => [
    id, Object.fromEntries(fields.filter((f) => move[f] !== undefined).map((f) => [f, move[f]])) as LykillKeyAdjustment,
  ]));
}

/** A thumb move with its six figures alone (the stamp left off), a copy. */
function thumbWithoutStamp(move: LykillStampedThumbMove): ThumbSwitchDelta {
  const { offsetX, offsetY, offsetZ, rotX, rotY, rotZ } = move;
  return { offsetX, offsetY, offsetZ, rotX, rotY, rotZ };
}

/** The board file's part an active set's moves are read from: its sets and its default flag. */
type HandSetFile = Pick<LykillBoard, 'handSets' | 'poseDefaults'>;

/** The delta blocks of `board`'s active set under hand `hand` (its own set's, else its size's), as the file has them. */
const fileDeltasOf = (board: HandSetFile, hand: LykillHandSetId): HandSetDeltas => resolvedHandSetOf(board, hand).deltas?.value ?? {};

/**
 * A board's saved curved key adjustments under hand `hand` as the store's slice holds them: the load's held moves, else
 * a copy of its active set's `adjustments.keyOverrides` (the stamps left off), empty where the set has none. THE ONE
 * READ of the block: the board load (`seedFromBoardAdjustments`), the project open and Reset Board
 * (`boardFileCopiesOf`) all take it from here.
 */
export function curvedAdjustmentsOfBoard(board: HandSetFile, hand: LykillHandSetId): Record<string, LykillKeyAdjustment> {
  const held = heldOf(board, hand);
  return held ? JSON.parse(JSON.stringify(held.keyOverrides)) as Record<string, LykillKeyAdjustment> : withoutStamps(fileDeltasOf(board, hand).adjustments?.keyOverrides);
}

/**
 * A board's saved Hand Pose key moves under hand `hand` as the store's slice holds them: the load's held moves, else a
 * copy of its active set's `handPoseMoves` (the stamps left off), empty where the set has none. THE ONE READ of the
 * block.
 */
export function handPoseMovesOfBoard(board: HandSetFile, hand: LykillHandSetId): Record<string, LykillKeyAdjustment> {
  const held = heldOf(board, hand);
  return held ? JSON.parse(JSON.stringify(held.handPoseMoves)) as Record<string, LykillKeyAdjustment> : withoutStamps(fileDeltasOf(board, hand).handPoseMoves);
}

/**
 * A board's saved welled thumb set under hand `hand` as the store holds it (`boardThumbMoves[board.id]`): the load's
 * held set, else a copy of its active set's `thumb` (the stamps left off); undefined where the set has none. THE ONE
 * READ of the block.
 */
export function thumbMovesOfBoard(board: HandSetFile, hand: LykillHandSetId): ThumbBoardAdjustments | undefined {
  const held = heldOf(board, hand);
  if (held) return held.thumb ? JSON.parse(JSON.stringify(held.thumb)) as ThumbBoardAdjustments : undefined;
  const thumb = fileDeltasOf(board, hand).thumb;
  if (!thumb) return undefined;
  const clusterBySide: ThumbBoardAdjustments['clusterBySide'] = {};
  for (const side of ['left', 'right'] as const) {
    const move = thumb.clusterBySide[side];
    if (move) clusterBySide[side] = thumbWithoutStamp(move);
  }
  return {
    switches: Object.fromEntries(Object.entries(thumb.switches).map(([id, move]) => [id, thumbWithoutStamp(move)])),
    clusterBySide,
    ...(thumb.clusterTiltDeg !== undefined ? { clusterTiltDeg: thumb.clusterTiltDeg } : {}),
  };
}

/**
 * The Hand Pose moves of `board`'s switches as they stand in the store, in the board file's shape (`handPoseMoves`):
 * each switch's file move with the user's own `handMove` laid on top (`combinedKeyMove`, the fields that are not zero).
 * A SAVE writes it; it is also what "changed since" is read from. Undefined when there are none.
 */
export function handPoseMovesToSave(
  state: Pick<KeyboardState, 'keyOverrides' | 'boardHandPoseMoves'>, board: Pick<LykillBoard, 'switches'>,
): Record<string, LykillKeyAdjustment> | undefined {
  const moves: Record<string, LykillKeyAdjustment> = {};
  for (const sw of board.switches) {
    const move = combinedKeyMove(state.boardHandPoseMoves[sw.id], state.keyOverrides[sw.id]?.handMove);
    if (Object.keys(move).length > 0) moves[sw.id] = move;
  }
  return Object.keys(moves).length > 0 ? moves : undefined;
}

/**
 * The store's starting adjustments for a board just made active, from its active set under the hand in use
 * (`handSetIdOf`): its finger moves as the board's curved adjustments (`boardCurvedAdjustments`, never `keyOverrides`;
 * empty where the set has none, so the slice never keeps the previous board's), its Hand Pose moves
 * (`boardHandPoseMoves`) and its thumb moves as the board's (`boardThumbMoves[board.id]`, never the user's
 * `thumbSwitchDeltas`, whose entry for the board goes).
 */
export function seedFromBoardAdjustments(
  state: Pick<KeyboardState, 'skraId' | 'thumbSwitchDeltas' | 'boardThumbMoves'>, board: LykillBoard,
): Pick<KeyboardState, 'boardCurvedAdjustments' | 'boardHandPoseMoves' | 'boardThumbMoves' | 'thumbSwitchDeltas'> {
  const hand = handSetIdOf(state);
  return {
    boardCurvedAdjustments: curvedAdjustmentsOfBoard(board, hand),
    boardHandPoseMoves: handPoseMovesOfBoard(board, hand),
    boardThumbMoves: withBoardThumbMoves(state.boardThumbMoves, board.id, thumbMovesOfBoard(board, hand)),
    thumbSwitchDeltas: withBoardThumbMoves(state.thumbSwitchDeltas, board.id, undefined),
  };
}

/** `deltas` with `boardId`'s moves made exactly `moves` (none: the entry goes). */
export function withBoardThumbMoves(
  deltas: ThumbMovesByBoard, boardId: string, moves: ThumbBoardAdjustments | undefined,
): ThumbMovesByBoard {
  const next = { ...deltas };
  if (moves) next[boardId] = moves;
  else delete next[boardId];
  return next;
}

/**
 * What a save writes into a board's switches: switch id -> its `part` and `socket` (both, or
 * neither; both `null`: the file's two removed, the key takes the board's), its cap size (`unitWidth` / `unitHeight`),
 * and its cap style (`keycapProfile`), each only when the key's override holds one.
 */
export type KeyPartsOfBoard = Record<string, {
  part?: LykillKeyPart | null; socket?: LykillKeySocket | null; unitWidth?: number; unitHeight?: number;
  keycapProfile?: KeycapProfile;
}>;

/**
 * The parts chosen in the app for `board`'s switches (`KeyOverride.part`; a part cleared back to the board's as
 * `null`), in the board file's shape, for a save to write as each switch's own `part` and `socket` (the board file is
 * the source), with the cap size the override holds (`unitWidth` / `unitHeight`), its cap style (`profile`, written as
 * the switch's `keycapProfile`). Undefined when no switch has any of them.
 */
export function partsOfStore(state: Pick<KeyboardState, 'keyOverrides'>, board: Pick<LykillBoard, 'switches'>): KeyPartsOfBoard | undefined {
  const parts: KeyPartsOfBoard = {};
  for (const sw of board.switches) {
    const override = state.keyOverrides[sw.id];
    const own = override?.part;
    const entry: KeyPartsOfBoard[string] = {
      ...(own === null ? { part: null, socket: null } : own ? { part: own.id, socket: own.socket } : {}),
      ...(override?.profile !== undefined ? { keycapProfile: override.profile } : {}),
      ...(override?.unitWidth !== undefined ? { unitWidth: override.unitWidth } : {}),
      ...(override?.unitHeight !== undefined ? { unitHeight: override.unitHeight } : {}),
    };
    if (Object.keys(entry).length > 0) parts[sw.id] = entry;
  }
  return Object.keys(parts).length > 0 ? parts : undefined;
}

/** The finger moves of `board`'s switches as they stand in the store (each board curved adjustment with the user's own move on top). */
function keyMovesOfStore(
  state: Pick<KeyboardState, 'keyOverrides' | 'boardCurvedAdjustments'>, board: Pick<LykillBoard, 'switches'>,
): Record<string, LykillKeyAdjustment> {
  const keyOverrides: Record<string, LykillKeyAdjustment> = {};
  for (const sw of board.switches) {
    const move = combinedKeyMove(state.boardCurvedAdjustments[sw.id], state.keyOverrides[sw.id]);
    if (Object.keys(move).length > 0) keyOverrides[sw.id] = move;
  }
  return keyOverrides;
}

/**
 * WHAT A SAVE WRITES, and what "changed since" is read from: the welled moves of `board`'s switches as they stand in
 * the store, in the board file's shape. `adjustments`, each switch's board curved adjustment with the user's own move
 * on its `keyOverrides` entry laid on top (`combinedKeyMove`, the fields that are not zero), and `thumb`, the board's
 * thumb set (`storeThumbMovesForFile`): the board's moves with the user's on top and the board's cluster tilt (left out
 * where the active set under the hand in use has no thumb set, the set holds no move and the tilt is the declared one).
 * The moves of the hand in use: the active set a Save under it writes.
 */
export function movesToSave(
  state: Pick<KeyboardState, 'skraId' | 'keyOverrides' | 'boardCurvedAdjustments' | 'thumbSwitchDeltas' | 'boardThumbMoves'>,
  board: Pick<LykillBoard, 'id' | 'switches' | 'handSets' | 'poseDefaults'>,
): LykillWelledMoves & { thumb: ThumbBoardAdjustments } {
  const ids = new Set(board.switches.map((sw) => sw.id));
  const keyOverrides = keyMovesOfStore(state, board);
  const thumb = storeThumbMovesForFile(state, board.id, (id) => ids.has(id), fileDeltasOf(board, handSetIdOf(state)).thumb !== undefined);
  return { adjustments: Object.keys(keyOverrides).length > 0 ? { keyOverrides } : {}, thumb };
}
