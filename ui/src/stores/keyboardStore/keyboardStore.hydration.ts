/**
 * keyboardStore.hydration -- what a project load writes into the keyboard store, and the board file's
 * data a load puts back. Which fields are the project's is decided in `projectStore.fields.ts`, never here.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { solveHandKinematicsFromBiometrics } from '@/data/handKinematics';
import { resolveEffectiveBiometrics } from '@/data/handBiometrics.layering';
import { knownUserLayout } from '@/data/layouts/layouts.userChoice';
import type { LykillBoard } from '@/types/lykillBoard';
import type { KeyboardState } from './types';
import { curvedAdjustmentsOfBoard, handPoseMovesOfBoard, thumbMovesOfBoard } from './selectionActions/selectionActions.boardAdjustments';
import { handSetIdOf } from './keyboardStore.handSets';

/** A load ends any open transaction: its base snapshot belongs to the state from before the load. */
const NO_TRANSACTION = { isTransactionActive: false, transactionBaseSnapshot: null } as const;

/**
 * Writes a project file's fields over the initial state: every field the file does not carry is the session's and
 * takes its initial value, as a fresh session has it. The hand solution is solved again from the restored hand, the
 * undo stacks and the selection start empty, and no transaction is open. The board's load error is the running
 * session's fact about the board now open, so a load leaves it.
 */
export function hydrateKeyboardState(
  set: (partial: Partial<KeyboardState>) => void,
  restored: Partial<KeyboardState>,
): void {
  const restoredState = { ...INITIAL_KEYBOARD_STATE, ...restored };
  // A saved layout choice that names no layout the app has, or none, is the board's, and is saved as the board's.
  const merged = { ...restoredState, userKeyboardLayout: knownUserLayout(restoredState.userKeyboardLayout) };
  // The resting tip is layered (preset, then the basic measurements, then the detailed overrides), never solved from
  // `biometrics` alone: a saved `restingTipOverrides` map or a non-default preset changes the effective set.
  const effective = resolveEffectiveBiometrics(merged.handSizePreset, merged.biometrics, merged.restingTipOverrides);
  const handKinematics = solveHandKinematicsFromBiometrics(
    merged.biometrics, effective.restingTip, effective.thumbSource,
  );
  set({
    ...merged,
    handKinematics,
    past: [],
    future: [],
    selectedKeyId: null,
    ...NO_TRANSACTION,
  });
}

/**
 * The store's working copies of `board`'s own data, as its file has them under the hand in use (its active set,
 * `resolvedHandSetOf`): the curved key adjustments, the Hand Pose key moves, the welled thumb moves, and the board's own
 * welled thumb shape. They are not saved with a project; a load writes them from the board file once the file is
 * loaded.
 */
export function boardFileCopiesOf(
  state: Pick<KeyboardState, 'skraId'>, board: LykillBoard,
): Pick<KeyboardState, 'boardCurvedAdjustments' | 'boardHandPoseMoves' | 'boardThumbMoves' | 'boardThumbShapes'> {
  const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  const welled = board.welled;
  const hand = handSetIdOf(state);
  const thumb = thumbMovesOfBoard(board, hand);
  return {
    boardCurvedAdjustments: curvedAdjustmentsOfBoard(board, hand),
    boardHandPoseMoves: handPoseMovesOfBoard(board, hand),
    boardThumbMoves: thumb ? { [board.id]: thumb } : {},
    boardThumbShapes: welled?.thumbShape ? { [board.id]: copy(welled.thumbShape) } : {},
  };
}
