/**
 * lykillApi.height -- the board's height, read per half and set as the Plate tab's Height slider sets it
 * (`PlateGeometryCard.tsx`): the welled Board Height (store `boardHeightRaiseMm`) or the flat Plate Z Offset (store
 * `plateZDelta`), each the raise over a least height the app computes (`keyboardStore.boardHeight.ts`).
 *
 *   height              per half: the engine its height is taken by (welled or flat) and the engine its case was built
 *                       by, the least height computed now, the raise over it and the absolute height (least plus
 *                       raise), mm; a welled half adds the slider's floor and top, whether its least is computed
 *                       from a reach a build reported (`leastComputed`; false: the file's cache, the floor unknown) and
 *                       the half's own reach (`reachMm`, under the plate's lowest vertex, and `reachKeyId`), null
 *                       before its build reports one
 *   height <mm>         the shown engine's slider moved to `mm`, through `updateParams` as the slider writes it: welled,
 *                       the Board Height shown (the absolute height; the raise written is `mm` less the least), from the
 *                       floor to the top; flat, the Plate Z Offset (the raise itself), in its range. A value outside the
 *                       slider's range answers an error, as the slider cannot be dragged there
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { isSculptedEngineBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import { useGeometryStore } from '@/stores/geometryStore';
import { flatLeastMm, PLATE_Z_OFFSET_RANGE_MM, welledHeightRangeOf } from '@/stores/keyboardStore/keyboardStore.boardHeight';
import { keyWellReachesOf } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.reach';
import type { CommandOutcome } from './lykillApi.types';

/** Each half the open board has, by its body: left and right on a split board, its one body else. */
function halvesOf(bodies: readonly string[]): ('left' | 'right' | 'center')[] {
  return (['left', 'right', 'center'] as const).filter((body) => bodies.includes(body));
}

/** The heights of every half of the open board, as the store holds them now. A half's `engine` is the one its height
 * is taken by (`isSculptedEngineBoard`, the rule the key nodes and the card read); `caseEngine` is the engine its mounted
 * case published (`geometryStore.halfEngine{Side}`), null while none is mounted, so a half built by another engine
 * than its height's shows. */
function heightsNow(): CommandOutcome {
  const board = useBoardStore.getState().activeBoard;
  if (!board) return { error: 'height: no board is loaded' };
  const k = useKeyboardStore.getState();
  const g = useGeometryStore.getState();
  const welled = isSculptedEngineBoard(k, board);
  const range = welledHeightRangeOf(k, board.id);
  const flatLeast = flatLeastMm(k, board.id);
  const reaches = keyWellReachesOf(board.id);
  const halves = halvesOf(board.topology.bodies).map((half) => {
    const caseEngine = half === 'right' ? g.halfEngineRight : g.halfEngineLeft;
    return welled
      ? {
          half, engine: 'welled', caseEngine, leastMm: range.defaultMm, raiseMm: k.boardHeightRaiseMm, heightMm: range.defaultMm + k.boardHeightRaiseMm,
          floorMm: range.floorMm, topMm: range.maxMm, leastComputed: range.computed,
          reachMm: half === 'center' ? null : reaches[half]?.reachMm ?? null, reachKeyId: half === 'center' ? null : reaches[half]?.keyId ?? null,
        }
      : { half, engine: 'flat', caseEngine, leastMm: flatLeast, raiseMm: k.plateZDelta, heightMm: flatLeast + k.plateZDelta };
  });
  return { board: board.id, halves };
}

/** `height <mm>`: the shown engine's slider moved to `mm`. */
function setHeight(text: string): CommandOutcome {
  const board = useBoardStore.getState().activeBoard;
  if (!board) return { error: 'height: no board is loaded' };
  const mm = text.trim() === '' ? Number.NaN : Number(text);
  if (!Number.isFinite(mm)) return { error: 'height takes nothing, or a height in mm' };
  const k = useKeyboardStore.getState();
  if (isSculptedEngineBoard(k, board)) {
    const range = welledHeightRangeOf(k, board.id);
    if (mm < range.floorMm || mm > range.maxMm) return { error: `height: the Board Height slider runs ${range.floorMm} to ${range.maxMm} mm on this board` };
    k.updateParams({ boardHeightRaiseMm: mm - range.defaultMm });
    return heightsNow();
  }
  const { min, max } = PLATE_Z_OFFSET_RANGE_MM;
  if (mm < min || mm > max) return { error: `height: the Plate Z Offset slider runs ${min} to ${max} mm` };
  k.updateParams({ plateZDelta: mm });
  return heightsNow();
}

export const HEIGHT_COMMANDS: Record<string, (args: string[]) => CommandOutcome> = {
  height: (args) => {
    if (args.length === 0) return heightsNow();
    if (args.length > 1) return { error: 'height takes nothing, or a height in mm' };
    return setHeight(args[0]);
  },
};
