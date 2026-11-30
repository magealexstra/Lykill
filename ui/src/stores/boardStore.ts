/**
 * The board store: the board in use (`activeBoardId`), its loaded file (`activeBoard`) and every file loaded this
 * session (`boards`). A board is named when it is picked (`setActiveBoardId`) and its file is loaded
 * (`loadBoardFile`); the file takes its place as `activeBoard` (`landActiveBoard`) in the write that carries the
 * board's own facts, which the keyboard store makes, so no render reads the new file with the previous board's
 * facts. The viewport reads the file and loads nothing. The store imports no other store: the keyboard store calls
 * it and reports a failed load itself.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';
import type { LykillBoard } from '../types/lykillBoard';
import { loadBoard } from '../data/boardLoader';

interface BoardState {
  /** Every board file loaded this session, by id. An entry written while a load of that board was under way stands. */
  boards: Record<string, LykillBoard>;
  /**
   * The loaded file of `activeBoardId`: null until it lands and after a load that failed. While a newly chosen
   * board loads it still holds the previous file, so a reader compares `activeBoard.id` with `activeBoardId`.
   */
  activeBoard: LykillBoard | null;
  /**
   * The board in use, from the moment it is chosen; its file follows in `activeBoard`. The one owner of the id.
   * Null until the user picks a board (a page load holds none).
   */
  activeBoardId: string | null;

  /** Closes the board: neither an id nor a file is held. */
  clearActiveBoard: () => void;
  /** Names board `id` as the one in use, at once; its file is loaded by `loadBoardFile` and takes its place in `landActiveBoard`. */
  setActiveBoardId: (id: string) => void;
  /**
   * Loads board `id`'s file into `boards` (once a session) and answers the file as `boards` holds it. A failed load
   * leaves `activeBoard` null while the board is still the one in use, and rejects, so the caller reports it.
   */
  loadBoardFile: (id: string) => Promise<LykillBoard>;
  /**
   * Puts the loaded file of board `id` into `activeBoard`, when `id` is still the board in use. The keyboard store
   * calls it right after the write of the board's own facts, in the same synchronous block, so no render sees the
   * file apart from them.
   */
  landActiveBoard: (id: string) => void;
  /**
   * Drops the file held as `activeBoard` when board `id` is the one in use and its file could not be taken into the
   * app's state (the keyboard store reports why): the board shown is never a different one from the board named.
   */
  failActiveBoard: (id: string) => void;
  /** Marks the loaded board `id` flat only, or takes the mark off (the open board's file too when it is that board). The file on disk is not written: the Save writes it. The save dialogs hold their own checkbox and send it with the save; this is the dev API's mark, which a dialog starts at. */
  setBoardFlatOnly: (id: string, on: boolean) => void;
}

export const useBoardStore = create<BoardState>((set, get) => ({
  boards: {},
  activeBoard: null,
  activeBoardId: null,

  clearActiveBoard: () => set({ activeBoardId: null, activeBoard: null }),

  setActiveBoardId: (id: string) => {
    if (get().activeBoardId !== id) set({ activeBoardId: id });
  },

  loadBoardFile: async (id: string) => {
    if (!get().boards[id]) {
      try {
        // The loader validates every board it returns (Renderer contract Section 9): none is set into state unchecked.
        const board = await loadBoard(id);
        // An entry written while the file loaded is the newer one and stays.
        set((state) => (state.boards[id] ? {} : { boards: { ...state.boards, [id]: board } }));
      } catch (err) {
        // No file stays attached to the selection; the id stays, so the failure is seen against the board asked for.
        if (get().activeBoardId === id) set({ activeBoard: null });
        throw err;
      }
    }
    return get().boards[id];
  },

  failActiveBoard: (id: string) => {
    if (get().activeBoardId === id && get().activeBoard !== null) set({ activeBoard: null });
  },

  landActiveBoard: (id: string) => {
    const file = get().boards[id];
    // Only the board chosen last takes the file; a load that finishes for an earlier choice is discarded.
    if (file && get().activeBoardId === id && get().activeBoard !== file) set({ activeBoard: file });
  },

  setBoardFlatOnly: (id: string, on: boolean) => set((state) => {
    const loaded = state.boards[id];
    if (!loaded || (loaded.flatOnly === true) === on) return state;
    const edited: LykillBoard = { ...loaded };
    if (on) edited.flatOnly = true;
    else delete edited.flatOnly;
    return {
      boards: { ...state.boards, [id]: edited },
      activeBoard: state.activeBoard?.id === id ? edited : state.activeBoard,
    };
  }),
}));
