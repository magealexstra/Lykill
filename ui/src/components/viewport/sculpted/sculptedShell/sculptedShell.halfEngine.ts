/**
 * sculptedShell.halfEngine.ts -- whether the sculpted engine builds a half: the one place every reader asks it. The enclosure hook publishes each half's engine (`useHalfEngine`,
 * `geometryStore.halfEngine{Side}`): a generator board, or a file board the well pose places (the sofle in the
 * Ergonomics tab), is the sculpted engine's. A socket on such a half wears the case's material, and it has no PCB lift.
 * While no case is mounted for the half nothing is published, and the board's own source
 * answers (`isSculptedBoard`).
 *
 * Not in the barrel: it reads the stores. Strictly zero emojis. 100% strict TypeScript.
 */

import { useBoardStore } from '@/stores/boardStore';
import { useGeometryStore, type CaseHalfEngine } from '@/stores/geometryStore';
import type { LykillBoard } from '@/types/lykillBoard';
import { isSculptedBoard } from './sculptedShell.engine';

const isRightSide = (side: string | undefined): boolean => (side ?? 'left').toLowerCase().trim().startsWith('r');

/** The rule, on the published engines and the active board. */
function sculptedHalfOf(
  engines: { halfEngineLeft: CaseHalfEngine | null; halfEngineRight: CaseHalfEngine | null },
  board: Pick<LykillBoard, 'posedBy' | 'geometrySource'> | null | undefined,
  side: string | undefined,
): boolean {
  const published = isRightSide(side) ? engines.halfEngineRight : engines.halfEngineLeft;
  return published !== null ? published === 'sculpted' : isSculptedBoard(board);
}

/** Whether the sculpted engine builds the `side` half, now (outside React). */
export function isSculptedEngineHalf(side: string | undefined): boolean {
  return sculptedHalfOf(useGeometryStore.getState(), useBoardStore.getState().activeBoard, side);
}

/** Whether the sculpted engine builds the `side` half, as a subscription. */
export function useIsSculptedEngineHalf(side: string | undefined): boolean {
  const right = isRightSide(side);
  const published = useGeometryStore((st) => (right ? st.halfEngineRight : st.halfEngineLeft));
  const generator = useBoardStore((st) => isSculptedBoard(st.activeBoard));
  return published !== null ? published === 'sculpted' : generator;
}
