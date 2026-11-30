/**
 * The file's switches the user deleted, carried beside a shown board's `switches`.
 *
 * A delete in the app never changes the board file: it is a mark in the project. The board the app shows has the
 * deleted switches out of `switches`, so every reader of that list sees them gone, and carries them here, at the
 * pitch and seats of the rest, so the pose can place a hand from every switch its file gives it. Transient: on the
 * derived board object only, never in a board file.
 *
 * A leaf module (type imports only), so the board merge, the seats and the pose can all read it.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillSwitch } from './lykillBoard';

const DELETED_SWITCHES_MARKER = 'deletedSwitches' as const;

type CarryingBoard = LykillBoard & { [DELETED_SWITCHES_MARKER]?: readonly LykillSwitch[] };

const NONE: readonly LykillSwitch[] = [];

/** The file's switches the user deleted, as `board` carries them; none on a board with no delete. */
export function deletedSwitchesOf(board: LykillBoard): readonly LykillSwitch[] {
  return (board as CarryingBoard)[DELETED_SWITCHES_MARKER] ?? NONE;
}

/** `board` carrying `deleted` as its deleted switches (the same object when it carries none and `deleted` is empty). */
export function withDeletedSwitches(board: LykillBoard, deleted: readonly LykillSwitch[]): LykillBoard {
  if (deleted.length === 0 && deletedSwitchesOf(board).length === 0) return board;
  return { ...board, [DELETED_SWITCHES_MARKER]: deleted } as CarryingBoard;
}
