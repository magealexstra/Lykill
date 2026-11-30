/**
 * The pose a board opens in and the settings it opens with (`LykillBoard.poseDefaults`): the pure pieces a board load,
 * a Save and Reset to Board Defaults share, and the one action.
 *
 * The BOARD's profile is its default flag (`handSet`, `profileOfBoard`): the hand it opens under in a fresh app, a size
 * or a profile; a flag naming a profile this machine does not have opens on its set's size, or leaves the selected
 * profile where it has no set. The BOARD's knobs are `ergonomicsTentingDeg` and
 * `ergonomicsTiltDeg`, read from the board's block and, where it has none (or no block at all), the declared tent and
 * no tilt, and `rowGapMm` and `columnGapMm`: each is the board's block value, else the selected
 * profile's preference (`SkraPreferences`), else the store's own default. The PERSON's settings are
 * `heightDisparityScale`, `staggerDisparityScale`, `fingerArcOffsetDeg`,
 * `fingerSplayDeg` and `extendedSplayDeg`: each is the selected
 * profile's preference, else the store's own default. A board with a profile selects it before those are read. The
 * Ergonomics card's Reset reads the same rule for its own knobs (`handKnobsFor`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillPoseDefaults } from '@/types/lykillBoard';
import type { LykillHandSetId } from '@/types/lykillBoard.handSets';
import type { SkraPreferences } from '@/types/lykillSkra';
import type { PoseDefaultsActions } from '@/types/keyboardTypes.poseDefaults';
import { ERGONOMICS_TENT_RANGE } from '@/components/viewport/boardWellPose/boardWellPose.tent';
import { hasSkra, loadSkra } from '@/data/skraLoader';
import { INITIAL_KEYBOARD_STATE } from '../initialKeyboardState';
import type { KeyboardState } from './types';
import { resolveLoadedBoard } from './keyboardStore.offPcbSwitches';
import { handSetIdOf, openingHandOf } from './keyboardStore.handSets';
import { THUMB_CLUSTER_TILT_RANGE } from '@/components/viewport/boardWellPose/boardWellPose.thumb';
import {
  handPoseMovesToSave, movesToSave, overrideWithoutMoves, seedFromBoardAdjustments, thumbMovesOfBoard,
} from './selectionActions/selectionActions.boardAdjustments';

/** The board's gaps between its rows and its columns. */
type GapFields = Pick<KeyboardState, 'rowGapMm' | 'columnGapMm'>;

/** The board's own knobs: what a board file says about the pose it opens in. */
type BoardKnobFields = Pick<KeyboardState, 'ergonomicsTentingDeg' | 'ergonomicsTiltDeg'> & GapFields;

/** The person's settings: what the selected profile's preferences set. */
type PersonKnobFields = Pick<
  KeyboardState,
  'heightDisparityScale' | 'staggerDisparityScale' | 'fingerArcOffsetDeg'
  | 'fingerSplayDeg' | 'extendedSplayDeg'
>;

/** Every knob a board open writes directly. */
export type PoseKnobFields = BoardKnobFields & PersonKnobFields;

/** The state a pose default is read from. */
export type PoseKnobSource = Pick<KeyboardState, 'skraId'> & PoseKnobFields;

/**
 * The profile `board` opens with: its default flag (`poseDefaults.handSet`), or, where the flag names a profile this
 * machine does not have, the size that profile's set was saved at (`openingHandOf`); undefined where neither stands
 * (the selected profile stays). The bar's line says so (`missingDefaultProfileLine`).
 */
export const profileOfBoard = (board: LykillBoard): string | undefined => openingHandOf(board).hand;

/** The bar's line for a project whose hand profile `skraId` the app does not have: the project keeps its own copy of the
 * profile's measurements, and the person's knobs (disparities, arcs, splay) read the store's defaults; null where the
 * profile exists. */
export const missingProjectProfileLine = (skraId: string): string | null => (hasSkra(skraId) ? null
  : `This project's hand profile '${skraId}' does not exist: the project keeps its own copy of the measurements, and the person's knobs (disparities, arcs, splay) are the store's defaults.`);

/** The board's gaps: its block's, else those of the profile holding `preferences` (null: no such profile), else the store's default. */
const gapsOf = (board: LykillBoard, preferences: SkraPreferences | null): GapFields => {
  const initial = INITIAL_KEYBOARD_STATE;
  const block = board.poseDefaults;
  return {
    rowGapMm: block?.rowGapMm ?? preferences?.rowGapMm ?? initial.rowGapMm,
    columnGapMm: block?.columnGapMm ?? preferences?.columnGapMm ?? initial.columnGapMm,
  };
};

/** The board's knobs: its block's tent and tilt, the declared tent and no tilt where it has none, and its gaps (`gapsOf`). */
const boardKnobsOf = (board: LykillBoard, preferences: SkraPreferences | null): BoardKnobFields => {
  const block = board.poseDefaults;
  return {
    ergonomicsTentingDeg: block?.tentDeg ?? ERGONOMICS_TENT_RANGE.defaultDeg,
    ergonomicsTiltDeg: block?.tiltDeg ?? 0,
    ...gapsOf(board, preferences),
  };
};

/** The person's settings for a profile holding `preferences` (null: no such profile): the profile's where it sets one, else the store's default. */
const personKnobsOf = (preferences: SkraPreferences | null): PersonKnobFields => {
  const initial = INITIAL_KEYBOARD_STATE;
  return {
    heightDisparityScale: preferences?.heightDisparityScale ?? initial.heightDisparityScale,
    staggerDisparityScale: preferences?.staggerDisparityScale ?? initial.staggerDisparityScale,
    fingerArcOffsetDeg: { ...(preferences?.fingerArcOffsetDeg ?? initial.fingerArcOffsetDeg) },
    fingerSplayDeg: { ...(preferences?.fingerSplayDeg ?? initial.fingerSplayDeg) },
    extendedSplayDeg: { ...(preferences?.extendedSplayDeg ?? initial.extendedSplayDeg) },
  };
};

/** The preferences of profile `id`, null when there is no such profile. */
const preferencesOf = (id: string): SkraPreferences | null => (hasSkra(id) ? loadSkra(id).preferences : null);

/**
 * The store's fields for a board opened over `current`, whose selected profile is already the one the board names (if
 * any): the board's knobs and the person's settings.
 */
export const poseFieldsFor = (board: LykillBoard, current: Pick<KeyboardState, 'skraId'>): PoseKnobFields => {
  const preferences = preferencesOf(current.skraId);
  return { ...personKnobsOf(preferences), ...boardKnobsOf(board, preferences) };
};

/**
 * The hand's knobs as `board` opens with them under the profile in hand (`current.skraId`): the gaps and the person's
 * settings `poseFieldsFor` writes, the tent and the tilt left out, and the cluster tilt of the board's thumb set under
 * that hand (`thumbMovesOfBoard`, what the board load seeds), the declared tilt where the set holds none. What the
 * Ergonomics card's Reset writes and its sliders mark.
 */
export type HandKnobFields = GapFields & PersonKnobFields & { clusterTiltDeg: number };

export const handKnobsFor = (board: LykillBoard, current: Pick<KeyboardState, 'skraId'>): HandKnobFields => {
  const preferences = preferencesOf(current.skraId);
  return {
    ...personKnobsOf(preferences),
    ...gapsOf(board, preferences),
    clusterTiltDeg: thumbMovesOfBoard(board, handSetIdOf(current))?.clusterTiltDeg ?? THUMB_CLUSTER_TILT_RANGE.defaultDeg,
  };
};

/**
 * The default flag a Save writes (`LykillPoseDefaults.handSet`). A plain Save keeps the file's flag (`base`): a Save
 * under another hand writes that hand's set and leaves the hand the board opens under as it was, a flag naming a
 * profile this machine does not have included. Save As (`saveAs`, under any name) writes the board as it stands: the
 * hand in use (`handSetIdOf`). A file with no pose defaults block takes the hand in use.
 */
export const handSetFlagToSave = (
  state: Pick<KeyboardState, 'skraId'>, base: LykillPoseDefaults | undefined, saveAs: boolean,
): LykillHandSetId => (!saveAs && base !== undefined ? base.handSet : handSetIdOf(state));

/**
 * The pose defaults a save writes: the board's own knobs as they stand (the tent, the tilt and the gaps) and the
 * default flag (`handSetFlagToSave`; `saveAs`: a Save As).
 */
export const poseDefaultsOfState = (
  state: Pick<KeyboardState, 'skraId' | 'ergonomicsTentingDeg' | 'ergonomicsTiltDeg' | 'rowGapMm' | 'columnGapMm'>,
  base: LykillPoseDefaults | undefined,
  saveAs: boolean,
): LykillPoseDefaults => ({
  tentDeg: state.ergonomicsTentingDeg,
  ...(state.ergonomicsTiltDeg !== 0 ? { tiltDeg: state.ergonomicsTiltDeg } : {}),
  rowGapMm: state.rowGapMm,
  columnGapMm: state.columnGapMm,
  handSet: handSetFlagToSave(state, base, saveAs),
});

/** True when the knobs stand for exactly what opening `board` sets, over the profile in hand or the one the board opens with. */
const knobsMatchBoard = (state: PoseKnobSource, board: LykillBoard): boolean => {
  const profile = profileOfBoard(board);
  if (profile !== undefined && profile !== state.skraId) return false;
  const preferences = preferencesOf(profile ?? state.skraId);
  const expected: PoseKnobFields = { ...boardKnobsOf(board, preferences), ...personKnobsOf(preferences) };
  return (Object.keys(expected) as (keyof PoseKnobFields)[]).every((key) => JSON.stringify(state[key]) === JSON.stringify(expected[key]));
};

type MoveFields = Pick<KeyboardState, 'skraId' | 'keyOverrides' | 'boardCurvedAdjustments' | 'boardHandPoseMoves' | 'thumbSwitchDeltas' | 'boardThumbMoves'>;

/**
 * The project's welled moves for `board` as its file has them under the hand in use: the user's own moves off its
 * switches' key overrides (their other fields stay) and off its thumb deltas, and the board's moves its active set's
 * as the load held them (`seedFromBoardAdjustments`, what the board load puts in the store).
 */
function fileMovesOf(state: MoveFields, board: LykillBoard): Omit<MoveFields, 'skraId'> {
  const keyOverrides = { ...state.keyOverrides };
  for (const sw of board.switches) {
    const next = overrideWithoutMoves(keyOverrides[sw.id], true);
    if (next && Object.keys(next).length > 0) keyOverrides[sw.id] = next;
    else delete keyOverrides[sw.id];
  }
  const seeded = seedFromBoardAdjustments(state, board);
  return {
    keyOverrides,
    boardCurvedAdjustments: seeded.boardCurvedAdjustments,
    boardHandPoseMoves: seeded.boardHandPoseMoves,
    boardThumbMoves: seeded.boardThumbMoves,
    thumbSwitchDeltas: seeded.thumbSwitchDeltas,
  };
}

/** True when the store's welled moves for `board` are not the file's (compared as a save would write them). */
const movesDifferFromFile = (state: MoveFields, board: LykillBoard): boolean => {
  const file = { ...state, ...fileMovesOf(state, board) };
  return JSON.stringify(movesToSave(state, board)) !== JSON.stringify(movesToSave(file, board))
    || JSON.stringify(handPoseMovesToSave(state, board) ?? null) !== JSON.stringify(handPoseMovesToSave(file, board) ?? null);
};

/** True when the knobs or the welled moves differ from `board`'s file: what enables Reset to Board Defaults. */
export const differsFromBoardDefaults = (state: PoseKnobSource & MoveFields, board: LykillBoard | null): boolean =>
  board !== null && (!knobsMatchBoard(state, board) || movesDifferFromFile(state, board));

export function createPoseDefaultsActions(get: () => KeyboardState): PoseDefaultsActions {
  return {
    resetToBoardDefaults: () => {
      const state = get();
      const board = resolveLoadedBoard();
      if (!board || !differsFromBoardDefaults(state, board)) return;
      // The profile the board opens with first: a change of hand, which swaps the board's working copies and clears
      // the undo stacks (`pickSkra`); the knobs and the moves after it are one undo step.
      const profile = profileOfBoard(board);
      if (profile !== undefined && get().skraId !== profile) get().pickSkra(profile);
      get().startTransaction();
      get().updateParams({ ...poseFieldsFor(board, get()), ...fileMovesOf(get(), board) });
      get().commitTransaction();
    },
  };
}
