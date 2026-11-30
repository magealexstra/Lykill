/**
 * The Assign panel's UI state: whether the panel is showing, the board its clicks act on, the hand the group buttons act
 * on and the armed group, the act waiting for a yes, the last act refused and the thumb keys the last act moved (each a
 * line of the collisions bar, `assignLineFailures`). The assignment itself is not here: the
 * session's edits of it are the keyboard store's (`assignmentEditsByBoard`), so undo and Reset Board cover them;
 * `assignStore.edits.ts` holds the panel's clicks on them and the viewport's hooks over both stores. The keyboard
 * store's adds and deletes read this store's hand and armed group (`assignStore.adds.ts`); this store imports no other
 * store and never imports viewport code.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';
import type { LykillBoard, LykillHand } from '@/types/lykillBoard';
import type { AssignGroup } from '@/components/studio/edit/EditAssign.work';

/** An act on a complete board that renames keys or opens a gap, held until the person says yes or no. */
export interface AssignAsk {
  /** What the act will do, as the bar says it (`askLineOf`). */
  line: string;
  /** Every key the act renames, old id to new, for the line's detail. */
  renames: ReadonlyArray<readonly [string, string]>;
  /** Makes the act. */
  make: () => void;
}

/** Thumb keys an act moved: the bar's line and the keys it lights. */
export interface AssignMoved {
  line: string;
  keyIds: readonly string[];
}

interface AssignState {
  /** The Assign panel is showing: the viewport draws the keys' roles, and a click with a group armed assigns. */
  open: boolean;
  /** The board the clicks act on, as its file has it; null before one is set. */
  board: LykillBoard | null;
  hand: LykillHand;
  armed: AssignGroup | null;
  /** The act waiting for a yes; null with none. */
  ask: AssignAsk | null;
  /** Why the last act did not happen (the renamer refused its renames); null when the last act went through. */
  refusal: string | null;
  /** The thumb keys the last act moved, made all the same: its change of primary thumb did not hold them where they
   * stood (`assignStore.thumbHold.ts`), with the line that says by how much; null when it moved none. */
  moved: AssignMoved | null;

  /** Show or hide the Assign panel; either way nothing stays armed and no act waits. */
  setOpen: (open: boolean) => void;
  /**
   * The board the clicks act on, with the hand its assignment uses. Another board starts with that hand and nothing
   * armed; the same board again (a newer copy of its file) only takes the newer copy.
   */
  setBoard: (board: LykillBoard | null, hand: LykillHand) => void;
  setHand: (hand: LykillHand) => void;
  arm: (group: AssignGroup | null) => void;
  setRefusal: (refusal: string | null) => void;
}

export const useAssignStore = create<AssignState>((set) => ({
  open: false,
  board: null,
  hand: 'left',
  armed: null,
  ask: null,
  refusal: null,
  moved: null,

  setOpen: (open) => set({ open, armed: null, ask: null }),

  setBoard: (board, hand) => set((s) => {
    if (!board) return { board: null, armed: null, ask: null, refusal: null, moved: null };
    if (s.board?.id === board.id) return { board };
    return { board, armed: null, hand, ask: null, refusal: null, moved: null };
  }),

  setHand: (hand) => set({ hand, armed: null }),

  arm: (group) => set({ armed: group }),

  setRefusal: (refusal) => set({ refusal }),
}));
