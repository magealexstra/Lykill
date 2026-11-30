/**
 * boardSave.wellWarning -- the warning a save gives when the assignment it writes has a gap the welled engine names:
 * what the well names of an assignment and it lacks (`wellGapsOf`: a pointer column, a home key in every finger
 * column). The board is welled all the same, the pose deriving what is missing. Nothing here judges an assignment
 * a second time; it words the engine's findings for the collisions bar (`saveRefusal.ts`, `publishSaveWarning`). A board
 * whose file sets its own pose, or that is marked flat only, is never welled and has nothing to warn of.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import { fileSetsPose, type LykillAssignment, type LykillBoard } from '@/types/lykillBoard';
import { wellGapsOf } from '@/data/boardLoader.assignmentNeeds';

const WARNING = 'this save writes an assignment with a gap';

/**
 * The bar's lines for the assignment `assignment` a save writes into `board`, one per gap the well names in it; none
 * when it has none, or when the board is never welled (`flatOnly`: the mark the file is written with).
 */
export function wellWarningLines(
  board: Pick<LykillBoard, 'posedBy'>, assignment: LykillAssignment, flatOnly: boolean,
): string[] {
  if (fileSetsPose(board) || flatOnly) return [];
  // The save writes every key into the file, so once written none is a key added in the app.
  return wellGapsOf(assignment, []).map((gap) => `${WARNING}: ${gap.line}`);
}
