/**
 * sculptedShell.reach.ts -- THE KEY WELL'S REACH as the builds report it, and the least height a board reads from it.
 *
 * The reach is how far the lowest corner of the keys' keep-out, the tiered keep-out as built (`keyKeepOutPlans`),
 * stands under the plate's own lowest vertex (`plateLowZ`): read by each half's build right after the plate stage
 * (`sculptedShell.build.ts` `keyWellReachOf`), on the poses it builds. The board height moves the plate and the keys
 * together, so the reach is the same at every height. The least height follows from it (`sculptedShell.height.ts`).
 * Each half reports its own; the board's reach is the deeper of the halves reported, as one Board Height serves both.
 *
 * THE LOAD. A board opens before its plate is built, so the least it opens on is the one its file cached
 * (`welled.boardHeight.leastMm`, the raise's stamp), with the raise the file holds over it: the board draws at its
 * saved height. The load stays open (`loaded`) until every half mounted for the board (`expectReach`) has reported a
 * reach: each report while it is open re-solves the raise over the least computed now so the saved height holds, or
 * raises the board to the least where the saved height is under it (`keyboardStore.boardHeight.ts`
 * `welledRaiseOnReport`; the rise's line is kept with the load so the bar says the rise once). A board whose file caches no least opens on the reach a build
 * of it already reported, else on a least of 0 until its first plate reports one (named in the log when the board
 * moves for it). Once the load is closed the raise is kept as it stands and the height follows the least: the move
 * follows the hand.
 *
 * Plain state, no keyboard store: the keyboard store's height reads this, never the other way.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import type { BoardHeightStamp } from '@/stores/keyboardStore/keyboardStore.boardHeight';

type Side = 'left' | 'right';

/** One half's reach: mm under the plate's lowest vertex, and the key whose keep-out corner sets it. */
export interface KeyWellReach {
  reachMm: number;
  keyId: string;
}

/** The board load that is still open: the stamp it opened with (`null`: the file cached none), the halves that have
 * reported since, the raise it last wrote (a raise moved since is the user's, and closes the load), whether its line
 * was logged, and the bar's line of the rise it last wrote (`null`: the board did not rise). */
export interface OpenLoad {
  boardId: string;
  stamp: BoardHeightStamp | null;
  reported: Side[];
  raiseMm: number;
  logged: boolean;
  riseLine: string | null;
}

interface ReachState {
  /** The reaches the builds reported, per board and half. */
  byBoard: Record<string, Partial<Record<Side, KeyWellReach>>>;
  /** The halves mounted per board: the load closes once each has reported. */
  expected: Record<string, Side[]>;
  loaded: OpenLoad | null;
}

export const useKeyWellReachStore = create<ReachState>(() => ({ byBoard: {}, expected: {}, loaded: null }));

/** What the least height of a board is read from: a reach a build reported (`reachMm`), or, before one stands for it,
 * the least its file cached (`cachedLeastMm`; `null`: none, a least of 0). */
export type WelledLeastRead = { reachMm: number } | { cachedLeastMm: number | null };

/** The board's reach in `state`: the deeper of its halves', or `null` with none reported. */
function boardReachIn(state: ReachState, boardId: string): number | null {
  const halves = Object.values(state.byBoard[boardId] ?? {});
  return halves.length ? Math.max(...halves.map((h) => h.reachMm)) : null;
}

/** The read of board `boardId`'s least in `state` (see the header): the stamp's least while the open load waits for its
 * first report, else the reach reported, else the cache or none. */
function leastReadIn(state: ReachState, boardId: string): WelledLeastRead {
  const load = state.loaded?.boardId === boardId ? state.loaded : null;
  const reachMm = boardReachIn(state, boardId);
  if (load?.stamp && load.reported.length === 0) return { cachedLeastMm: load.stamp.leastMm };
  if (reachMm !== null) return { reachMm };
  return { cachedLeastMm: load?.stamp?.leastMm ?? null };
}

/** The reach reported for board `boardId` as a read of its least, whatever load is open; `null` with none reported. */
export function reportedLeastOf(boardId: string): WelledLeastRead | null {
  const reachMm = boardReachIn(useKeyWellReachStore.getState(), boardId);
  return reachMm === null ? null : { reachMm };
}

/** The read of board `boardId`'s least now. */
export const welledLeastOf = (boardId: string): WelledLeastRead => leastReadIn(useKeyWellReachStore.getState(), boardId);

/** The read of board `boardId`'s least, for a component (re-renders when it changes); `null` board: none. */
export function useWelledLeast(boardId: string | null | undefined): WelledLeastRead {
  return useKeyWellReachStore(useShallow((s) => (boardId ? leastReadIn(s, boardId) : { cachedLeastMm: null })));
}

/** The halves' reaches reported for board `boardId`, for the dev API's read. */
export const keyWellReachesOf = (boardId: string): Partial<Record<Side, KeyWellReach>> => useKeyWellReachStore.getState().byBoard[boardId] ?? {};

/** A board load opens: its file's stamp (`null`: none) and the raise it set. */
export function openBoardLoad(boardId: string, stamp: BoardHeightStamp | null, raiseMm: number): void {
  useKeyWellReachStore.setState({ loaded: { boardId, stamp, reported: [], raiseMm, logged: false, riseLine: null } });
}

/** The open load, while it is board `boardId`'s. */
export const openLoadOf = (boardId: string): OpenLoad | null => {
  const load = useKeyWellReachStore.getState().loaded;
  return load?.boardId === boardId ? load : null;
};

/** The open load after a report of `side`: the raise it wrote, whether its line is logged and the rise's line it wrote;
 * closed once every expected half has reported. */
export function advanceBoardLoad(boardId: string, side: Side, raiseMm: number, logged: boolean, riseLine: string | null): void {
  const s = useKeyWellReachStore.getState();
  const load = s.loaded;
  if (load?.boardId !== boardId) return;
  const reported = load.reported.includes(side) ? load.reported : [...load.reported, side];
  const expected = s.expected[boardId] ?? [];
  const done = expected.every((e) => reported.includes(e));
  useKeyWellReachStore.setState({ loaded: done ? null : { ...load, reported, raiseMm, logged, riseLine } });
}

/** The open load closes: a raise moved by the user since the load wrote it is the user's. */
export function closeBoardLoad(): void {
  useKeyWellReachStore.setState({ loaded: null });
}

/** A half's reach reported for board `boardId`; the store is written only where it changed. */
export function reportKeyWellReach(boardId: string, side: Side, reach: KeyWellReach): void {
  const s = useKeyWellReachStore.getState();
  const was = s.byBoard[boardId]?.[side];
  if (was && was.reachMm === reach.reachMm && was.keyId === reach.keyId) return;
  useKeyWellReachStore.setState({ byBoard: { ...s.byBoard, [boardId]: { ...s.byBoard[boardId], [side]: reach } } });
}

/** Half `side` of board `boardId` is mounted and will report a reach; the return takes it out again. */
export function expectReach(boardId: string, side: Side): () => void {
  const add = (s: ReachState): Side[] => [...new Set([...(s.expected[boardId] ?? []), side])];
  useKeyWellReachStore.setState((s) => ({ expected: { ...s.expected, [boardId]: add(s) } }));
  return () => useKeyWellReachStore.setState((s) => ({ expected: { ...s.expected, [boardId]: (s.expected[boardId] ?? []).filter((e) => e !== side) } }));
}

/** Every reach reported for board `boardId` goes: a run that checks one half on its own figure (the plate check). */
export function forgetKeyWellReach(boardId: string): void {
  useKeyWellReachStore.setState((s) => {
    const byBoard = { ...s.byBoard };
    delete byBoard[boardId];
    return { byBoard };
  });
}
