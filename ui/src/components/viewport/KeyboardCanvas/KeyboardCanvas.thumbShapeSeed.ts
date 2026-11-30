/**
 * The seed of a board's own welled thumb shape: the first time a hand's cluster is
 * shown welled with no shape held for it, its shape is seeded from the cluster's seats (`seedOwnThumbShape`: the
 * welled seats; the flat arrangement on a board with no welled layout) and held in the project (`boardThumbShapes`), so a later flat edit does not change
 * the welled cluster. Until the seed lands the pose builds the same shape from flat, so nothing moves.
 *
 * Not on a flat or PCB view, a board whose file sets the pose (`fileSetsPose`: the well pose shows no cluster of it), a board with no assignment as shown (the file's, with the session's edit of it), a hand with no hand-model thumb, or a
 * hand a cluster is swapped onto (its shape is the cluster's).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect } from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { resolveLoadedBoard, resolveShownBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { shownAssignmentOf } from '@/stores/keyboardStore/keyboardStore.assignmentEdits';
import { thumbClusterSwapContextOf } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.view';
import { thumbClusterSeatOf } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.marker';
import { seedOwnThumbShape } from '../fingerColumnKinematics/fingerColumnKinematics.thumbOwnShape';
import { welledThumbShapeOf } from '@/types/lykillBoard.welled';
import { fileSetsPose } from '@/types/lykillBoard';

export function useSeedBoardThumbShape(): void {
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const activeBoardId = useBoardStore((s) => s.activeBoardId);
  const ergonomicMode = useKeyboardStore((s) => s.ergonomicMode);
  const useStandardPcb = useKeyboardStore((s) => s.useStandardPcb);
  const isCustomErgoUnlocked = useKeyboardStore((s) => s.isCustomErgoUnlocked);
  const handKinematics = useKeyboardStore((s) => s.handKinematics);
  const boardThumbShapes = useKeyboardStore((s) => s.boardThumbShapes);
  const assignmentEditsByBoard = useKeyboardStore((s) => s.assignmentEditsByBoard);
  const thumbClusterId = useKeyboardStore((s) => s.thumbClusterId);

  useEffect(() => {
    const state = useKeyboardStore.getState();
    const loaded = resolveLoadedBoard();
    if (!loaded || fileSetsPose(loaded) || shownAssignmentOf(state.assignmentEditsByBoard, loaded) === undefined || !state.handKinematics?.thumb) return;
    const ctx = thumbClusterSwapContextOf(state, useBoardStore.getState().activeBoardId);
    if (ctx.isFlat || ctx.pcbRendered) return;
    // At the file's own pitch: the held shape is scaled with the board where it is shown.
    const shown = resolveShownBoard(state, loaded, { atFilePitch: true });
    for (const hand of ['left', 'right'] as const) {
      const thumbs = new Set(shown.assignment?.hands[hand]?.thumbs ?? []);
      if (thumbs.size === 0 || welledThumbShapeOf(shown)?.[hand]) continue;
      if (shown.switches.some((s) => thumbs.has(s.id) && thumbClusterSeatOf(s) !== undefined)) continue;
      const seed = seedOwnThumbShape(shown, hand);
      if (seed) state.setBoardThumbShape(loaded.id, hand, seed);
    }
  }, [activeBoard, activeBoardId, ergonomicMode, useStandardPcb, isCustomErgoUnlocked, handKinematics,
    boardThumbShapes, thumbClusterId, assignmentEditsByBoard]);
}
