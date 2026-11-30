/**
 * The thumb cluster swap as the app applies it. Two pieces, one rule each:
 *
 *  - `resolveShownThumbCluster(state)`: WHICH cluster is shown -- the file the project setting `thumbClusterId`
 *    names, else none ("Board's own"). The only place that rule lives. An id that names no valid file is treated
 *    as none.
 *  - `withShownThumbCluster(board, state, ctx)`: the board with it swapped in. A refused swap, or an id that names
 *    no valid file, leaves the board as it is and hands the refusal back (`ThumbClusterRefusal`), which the
 *    collisions bar names.
 *
 * Applied where the shown layout is built (`buildShownHalfNodes`), where a thumb edit is read into the
 * cluster's frame (`selectionActions.thumbFrame.ts`), and in the effective switch list every add, count and
 * reset reads (`getEffectiveSwitches`). `thumbClusterSwapContextOf` reads the context off the store the same
 * way for all of them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import type { ThumbClusterFile } from '@/types/thumbCluster';
import type { KeyboardState } from '@/types/keyboardTypes';
import { isErgonomicMode } from '@/data/shapePresets';
import { loadThumbCluster, readThumbClusterFilesVersion } from '@/data/thumbClusterLoader';
import { swapThumbCluster, type ThumbClusterSwapContext } from './thumbClusterSwap';
import { withWelledThumbShape } from '@/types/lykillBoard.welled';
import type { LykillThumbShapes } from '@/types/lykillBoard.welledLayout';

/** Why the shown cluster is not on the board, which shows its own: the cluster's id and the reason in plain words. */
export interface ThumbClusterRefusal {
  clusterId: string;
  reason: string;
}

/** The shown board and, when the cluster asked for is not on it, why. */
export interface ShownThumbClusterBoard {
  board: LykillBoard;
  refusal: ThumbClusterRefusal | null;
}

/** A setting's cluster file as it loaded, or why it did not. */
type SettingLoad = { cluster: ThumbClusterFile } | { error: string };

// Read again whenever the cluster files change, so a file written or corrected is seen.
const loaded = new Map<string, SettingLoad>();
let loadedVersion = readThumbClusterFilesVersion();

function loadOfSetting(thumbClusterId: string): SettingLoad {
  if (loadedVersion !== readThumbClusterFilesVersion()) {
    loaded.clear();
    loadedVersion = readThumbClusterFilesVersion();
  }
  let load = loaded.get(thumbClusterId);
  if (!load) {
    try {
      load = { cluster: loadThumbCluster(thumbClusterId) };
    } catch (err) {
      load = { error: err instanceof Error ? err.message : String(err) };
    }
    loaded.set(thumbClusterId, load);
  }
  return load;
}

/** The cluster file `thumbClusterId` names; null for none, or for an id that names no valid file. */
export function thumbClusterOfSetting(thumbClusterId: string | null | undefined): ThumbClusterFile | null {
  if (!thumbClusterId) return null;
  const load = loadOfSetting(thumbClusterId);
  return 'cluster' in load ? load.cluster : null;
}

/** THE rule: the file the setting names; none is the board's own (null). */
export function resolveShownThumbCluster(state: { thumbClusterId?: string | null }): ThumbClusterFile | null {
  return thumbClusterOfSetting(state.thumbClusterId);
}

/** The swap context as the store implies it: Flat vs Ergonomic, a PCB build, and the switches the user deleted
 * on the board `boardId`. */
export function thumbClusterSwapContextOf(
  state: Pick<KeyboardState, 'ergonomicMode' | 'useStandardPcb' | 'isCustomErgoUnlocked' | 'removedNativeSwitchIdsByBoard'>,
  boardId: string | null,
): ThumbClusterSwapContext {
  const pcbRendered = Boolean(state.useStandardPcb) && !state.isCustomErgoUnlocked;
  return {
    isFlat: pcbRendered || !isErgonomicMode(state.ergonomicMode),
    pcbRendered,
    removedKeyIds: state.removedNativeSwitchIdsByBoard[boardId ?? ''] ?? [],
  };
}

/**
 * THE shown board's thumb clusters, the one call every reader makes: the board's own welled thumb shape as the
 * project holds it (`boardThumbShapes[board.id]`; the board file's block when the project
 * holds none), then the shown cluster swapped in (`resolveShownThumbCluster`). A refused swap, or a setting whose
 * id names no valid file, leaves that board as it is, the refusal handed back.
 */
export function withShownThumbCluster(
  board: LykillBoard,
  state: {
    thumbClusterId?: string | null;
    boardThumbShapes?: Readonly<Record<string, LykillThumbShapes>>;
  },
  ctx: ThumbClusterSwapContext,
): ShownThumbClusterBoard {
  const own = state.boardThumbShapes?.[board.id];
  const base = own ? withWelledThumbShape(board, own) : board;
  const shown = resolveShownThumbCluster(state);
  if (!shown) {
    const load = state.thumbClusterId ? loadOfSetting(state.thumbClusterId) : null;
    const refusal = load && 'error' in load ? { clusterId: state.thumbClusterId as string, reason: load.error } : null;
    return { board: base, refusal };
  }
  const result = swapThumbCluster(base, shown, ctx);
  if (result.ok) return { board: result.board, refusal: null };
  return { board: base, refusal: { clusterId: shown.id, reason: result.detail } };
}
