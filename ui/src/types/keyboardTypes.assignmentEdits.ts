/**
 * The session's finger assignment edits of a board, held in the keyboard store so the undo snapshot carries them and
 * Reset Board drops them.
 *
 * - `assignmentEditsByBoard`: by board id, the whole assignment of the board as the session has edited it (both hands,
 *   the shape the Assign card works in). A board with no entry shows its file's assignment; one with an entry shows
 *   the entry, however much of the file's it keeps. The Assign card and the adds and deletes of keys
 *   write it; the loaded board is never written. Saved with the project (the open board's entry) and in the undo
 *   snapshot, written whole on every change, until the header's Save writes the assignment into the file.
 *
 * Family-prefixed sidecar for `keyboardTypes.ts`; `KeyboardState` picks it up through `extends`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillHand, LykillHandAssignment } from './lykillBoard';

/** A board's assignment as edited: both hands always, a hand nobody has put a key in is empty. */
export type AssignmentEdit = Record<LykillHand, LykillHandAssignment>;

export interface AssignmentEditState {
  assignmentEditsByBoard: Record<string, AssignmentEdit>;
  /** Sets board `boardId`'s assignment as edited, or takes its entry off (`null`: the file's assignment shows). One undo step. */
  setAssignmentEdit: (boardId: string, edit: AssignmentEdit | null) => void;
}
