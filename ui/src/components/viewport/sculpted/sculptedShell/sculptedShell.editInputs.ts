/**
 * sculptedShell.editInputs.ts -- what a sculpted half reads from the edit layer's store slots: the wall sliders,
 * the user's notch toggles for this board (the plate's rules decide the rest every build), and the key the stamp
 * names them by.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { isSculptedBoard } from './sculptedShell.engine';
import { modesForBoard, sculptedModeMapSignature, type SculptedEditInputs } from '../sculptedEdits';

export interface SculptedHalfEditInputs {
  /** Every edit input but the board height, which the hook resolves on its own. */
  inputs: Omit<SculptedEditInputs, 'boardHeightMm'>;
  /** Every input above as one string, for the stamp. */
  key: string;
}

export function useSculptedEditInputs(side: 'left' | 'right', boardId: string): SculptedHalfEditInputs {
  const thicknessMm = useKeyboardStore((st) => st.sculptedWallThicknessMm);
  const shoulderRadiusMm = useKeyboardStore((st) => st.sculptedShoulderRadiusMm);
  const glideDeg = useKeyboardStore((st) => st.sculptedGlideDeg);
  const departureDisparity = useKeyboardStore((st) => st.sculptedDepartureDisparity);
  const relaxPasses = useKeyboardStore((st) => st.sculptedWallSmoothingPasses);
  const footerSmoothingMm = useKeyboardStore((st) => st.sculptedFloorSmoothingMm);
  const cavityDepthMm = useKeyboardStore((st) => st.sculptedCavityDepthMm);
  // Square the Top: a flat board curved by the well pose only, never a generator board
  const squareOn = useKeyboardStore((st) => st.sculptedSquareTop);
  const squareEasePct = useKeyboardStore((st) => st.sculptedSquareEase);
  const squareBarPitchDeg = useKeyboardStore((st) => st.sculptedSquareBarPitchDeg);
  const squarePocketSlopeDeg = useKeyboardStore((st) => st.sculptedSquarePocketSlopeDeg);
  const squareFine = useKeyboardStore((st) => st.sculptedSquareFine);
  const generator = useBoardStore((st) => isSculptedBoard(st.activeBoard));
  const notchStored = useKeyboardStore((st) => (side === 'right' ? st.sculptedNotchMapRight : st.sculptedNotchMapLeft));

  return useMemo(() => {
    const squareTop = squareOn && !generator;
    const inputs: SculptedHalfEditInputs['inputs'] = {
      thicknessMm,
      shoulderRadiusMm,
      glideDeg,
      departureDisparity,
      relaxPasses,
      footerSmoothingMm,
      cavityDepthMm,
      squareTop,
      squareEase: squareEasePct / 100,
      squareBarPitchDeg,
      // 90 (the slider's top) is no cap
      squarePocketSlopeDeg: squarePocketSlopeDeg >= 90 ? null : squarePocketSlopeDeg,
      squareFine,
      notchMap: modesForBoard(notchStored, boardId),
    };
    const key = [
      `thickness ${thicknessMm}`, `shoulder ${shoulderRadiusMm}`, `glide ${glideDeg}`, `departure ${departureDisparity}`, `smoothing ${relaxPasses}`, `floor ${footerSmoothingMm}`, `cavity ${cavityDepthMm}`, `square ${squareOn && !generator} ${squareEasePct} ${squareBarPitchDeg} ${squarePocketSlopeDeg} ${JSON.stringify(squareFine)}`,
      `notch ${sculptedModeMapSignature(notchStored, boardId)}`,
    ].join(' ');
    return { inputs, key };
  }, [boardId, thicknessMm, shoulderRadiusMm, glideDeg, departureDisparity, relaxPasses, footerSmoothingMm, cavityDepthMm, generator, squareOn, squareEasePct, squareBarPitchDeg, squarePocketSlopeDeg, squareFine, notchStored]);
}
