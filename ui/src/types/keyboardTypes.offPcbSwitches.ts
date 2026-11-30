/**
 * Off-PCB switch state: user-added switches on a loaded board, and
 * user-removed native switches on one.
 *
 * A loaded board's own `switches[]` are the PCB's and are never modified in
 * memory (canonical spec Section 8: base boards are read-only templates).
 * Switches the user adds beside the PCB -- hand-wired additions -- live here,
 * in application state, keyed by the board they were added to, and are merged
 * into the switch list only at the KeyNode evaluation boundary. Membership in
 * `offPcbSwitchesByBoard` is what marks a switch as off-PCB; a switch absent
 * from it is the PCB's own.
 *
 * Deleting one of the board's own native switches cannot remove it
 * from the read-only template either, so its id is recorded here instead --
 * a tombstone, per board, applied at the same merge boundary
 * (`withOffPcbSwitches`) that appends off-PCB additions. Every consumer of
 * the merged switch list (key nodes, the thumb-count label, the live
 * collision test, T-numbering, faceplate inputs) sees the switch gone by
 * construction; none of them filter on their own. A removed native switch comes
 * back through undo, which restores both maps (`keyboardHistory.ts`), or one by
 * one through the ghost view (`restoreRemovedSwitch`, outside the history), and a
 * full store reset empties them (`INITIAL_KEYBOARD_STATE`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSwitch } from './lykillBoard';

export interface OffPcbSwitchState {
  /** User-added (off-PCB) switches, keyed by the id of the board they extend. */
  offPcbSwitchesByBoard: Record<string, LykillSwitch[]>;

  /**
   * Ids of the board's own native switches the user has deleted,
   * keyed by board id. Applied at `withOffPcbSwitches`, the same merge
   * boundary as `offPcbSwitchesByBoard`; never mutates the board's own
   * `switches[]`. Saved with the project, the open board's entry (`projectStore.fields`).
   */
  removedNativeSwitchIdsByBoard: Record<string, string[]>;

  /**
   * Row/column (and thumb row/column) scope delete on a loaded board:
   * removes every switch named in `memberIds` -- a user-added
   * member outright, a board-native member tombstoned -- in one
   * state update. `memberIds` is the caller's already-resolved membership
   * (`resolveRowMembers` / `resolveColumnMembers`). Returns the number of
   * members actually removed (0 when no board is loaded or every id was
   * already gone).
   */
  removeScopeMembers: (memberIds: readonly string[]) => number;

  /** The board's removed default switches stand in the viewport as ghosts (session). */
  removedGhostsShown: boolean;

  /** The ghost picked, whose add the viewport shows over it (session). */
  selectedGhostId: string | null;

  /** Shows the removed default switches as ghosts, none picked. */
  showRemovedGhosts: () => void;

  /** Ends the ghost view. */
  hideRemovedGhosts: () => void;

  /** Picks a ghost (letting the key, part, zone and foot selection go), or none. */
  selectGhost: (id: string | null) => void;

  /**
   * Puts the removed default switch `id` back on the loaded board: its id leaves `removedNativeSwitchIdsByBoard`, in
   * one write that is no undo step. The ghost view ends with the last one back. False when no board is loaded or
   * `id` is not removed.
   */
  restoreRemovedSwitch: (id: string) => boolean;
}
