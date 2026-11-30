/**
 * Which engine builds this half: decided from the board file's own declarations and the user's mode, never from the
 * key nodes.
 *
 * The order:
 *   1. a board whose file sets its pose (`fileSetsPose`, the file's `posedBy: "file"`; "Prebuilt") never enters the flat
 *      engine. One whose `geometrySource` is `generator` is the sculpted engine's; any other source renders keys and
 *      sockets only;
 *   2. a half the well pose placed (`wellPosed`, `isWellPosedBoard`: an assigned board in Ergonomic mode without a
 *      standard PCB) is the sculpted engine's, so a board shown welled is the user's pick of the mode;
 *   3. any other half is the flat engine's. A flat half whose key stands off the plane is not routed anywhere else: its
 *      plate fails to build and the bar names the key (`useEnclosureGeometries.flatTest.ts`).
 * The selectors never overlap.
 *
 * Never from board identity or from the nodes: "Prebuilt" is the board file's own declaration that it sets the pose
 * (`fileSetsPose`, `types/lykillBoard.ts`), and `wellPosed` reads the assignment as shown and the shown mode
 * (`sculpted/sculptedShell/sculptedShell.engine.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect } from 'react';
import { fileSetsPose, type LykillBoard } from '@/types/lykillBoard';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useGeometryStore, type CaseHalfEngine } from '@/stores/geometryStore';
import { isSculptedBoard, isWellPosedBoard } from '../../sculpted/sculptedShell/sculptedShell.engine';

/**
 * Which of the three paths a half takes.
 *
 * `sculpted` -- the sculpted engine: a board whose file sets the pose, from a generator
 *               (`sculpted/sculptedShell` `isSculptedBoard`), or a half the well pose placed, built by `sculptedPlate`
 *               then `sculptedWalls`.
 * `prebuilt` -- any other Prebuilt board: keys and sockets only.
 * `flat`     -- the flat engine: the derived outline (`flat/flatOutline`), the flat wall generator and the flat plate
 *               solid.
 */
export type HalfEngine = CaseHalfEngine;

/** The engine decision, in the order above: Prebuilt first (the sculpted engine's when its source is `generator`),
 * then a welled half, then flat. */
export function selectHalfEngine(
  board: Pick<LykillBoard, 'posedBy' | 'geometrySource'> | null | undefined, wellPosed: boolean,
): HalfEngine {
  if (isSculptedBoard(board)) return 'sculpted';
  if (fileSetsPose(board)) return 'prebuilt';
  return wellPosed ? 'sculpted' : 'flat';
}

/**
 * This half's engine (`selectHalfEngine`, its well-pose input read off the store), published per side
 * (`geometryStore.halfEngine{Side}`) and read by `sculptedShell.halfEngine.ts`: the socket's material and the PCB lift
 * follow the half's engine, not the board's source. Read where the half is mounted.
 */
export function useHalfEngine(
  board: Pick<LykillBoard, 'id' | 'posedBy' | 'geometrySource' | 'assignment'> | null | undefined, side: 'left' | 'right',
): HalfEngine {
  const wellPosed = useKeyboardStore((st) => isWellPosedBoard(st, board));
  const engine = selectHalfEngine(board, wellPosed);
  useEffect(() => {
    const key = side === 'right' ? 'halfEngineRight' : 'halfEngineLeft';
    useGeometryStore.setState({ [key]: engine });
    return () => { useGeometryStore.setState({ [key]: null }); };
  }, [side, engine]);
  return engine;
}
