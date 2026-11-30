/**
 * boardSave.seam -- the seam between a board that differs from its file and the places that would leave it behind. A
 * leaf (zustand and the settling scope only), so the keyboard store's board open, the save and the reader can each
 * use it without importing one another.
 *
 * A place that leaves the board (another board picked, a project opened) asks `holdLeave`: it answers
 * whether the leave is held for the confirm. When the board differs from its file under any hand (the reader,
 * `boardSave.unsaved`, for the hand in use, and the other hands' session copies beside it, both registered here) and
 * the app is not settling itself, the leave is held and the confirm shows (`useLeaveStore`);
 * the confirm's choice runs the leave (`runLeave`), which is asked nothing again. The save tells the reader the file now
 * holds the board through `announceBoardSaved`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';
import { isSettling } from '@/stores/projectStore.settling';

/** What the leave is, in words that finish "... leaves the board's changes behind". */
export type LeaveWhat = 'Opening another board' | 'Opening a project';

/** A leave held for the confirm: what it is, and the leave itself. */
interface HeldLeave {
  what: LeaveWhat;
  /** The blocks of the save request that differ from the file, read when the leave was held (never empty). */
  blocks: readonly string[];
  go: () => void;
}

interface LeaveState {
  held: HeldLeave | null;
}

/** The leave the confirm is shown for; null while none is held. */
export const useLeaveStore = create<LeaveState>(() => ({ held: null }));

/** The reader's fresh answer: the blocks of the save request that differ from the baseline now (empty: even). */
let readBlocks: () => readonly string[] = () => [];

/** The reader (`boardSave.unsaved`) registers how to read the board against its file now. */
export function registerBlocksReader(read: () => readonly string[]): void {
  readBlocks = read;
}

/** The hands, other than the one in use, whose session copy of the board differs from its file, each named; empty: none. */
let readOtherHands: () => readonly string[] = () => [];

/** The reader registers how to read the other hands' session copies (`unsavedHeldHandSetsOf`). */
export function registerHandCopiesReader(read: () => readonly string[]): void {
  readOtherHands = read;
}

/** What a leave would leave behind now: the blocks of the hand in use that differ, and every other hand's unsaved copy. */
export const unsavedNow = (): readonly string[] => [...readBlocks(), ...readOtherHands()];

let passing = 0;

/** Runs `go`, a leave already decided: nothing it does is held. */
export function runLeave(go: () => void): void {
  passing += 1;
  try {
    go();
  } finally {
    passing -= 1;
  }
}

/**
 * Holds the leave `go` for the confirm when the board differs from its file, and answers whether it is held; the
 * caller then stops, and the confirm's choice runs `go`. Answers false, and holds nothing, when there is nothing to
 * lose, for a leave the app makes of itself (settling), and for one already decided (`runLeave`).
 */
export function holdLeave(what: LeaveWhat, go: () => void): boolean {
  if (passing > 0 || isSettling()) return false;
  const blocks = unsavedNow();
  if (blocks.length === 0) return false;
  useLeaveStore.setState({ held: { what, blocks, go } });
  return true;
}

/** `go`, once the confirm allows it: at once when nothing would be lost (`holdLeave`). */
export function askBeforeLeaving(what: LeaveWhat, go: () => void): void {
  if (!holdLeave(what, go)) runLeave(go);
}

/** The confirm is answered or dismissed: no leave is held. */
export function releaseLeave(): void {
  useLeaveStore.setState({ held: null });
}

const savedListeners = new Set<(boardId: string) => void>();

/** `listener` hears every save that wrote board `boardId` and read it again; returns the unsubscribe. */
export function onBoardSaved(listener: (boardId: string) => void): () => void {
  savedListeners.add(listener);
  return () => savedListeners.delete(listener);
}

/** The save wrote board `boardId` and the store holds what the file holds now. */
export function announceBoardSaved(boardId: string): void {
  savedListeners.forEach((listener) => listener(boardId));
}
