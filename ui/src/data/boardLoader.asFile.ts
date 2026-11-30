/**
 * The board as a file: the inverse of what the loader lays onto a board it parsed. `loadBoard` expands the spec table
 * into the keys (`expandKeySpecs`) and carries the assignment onto the per-key `isThumb` and `anatomicalCol` and onto
 * `hardware.primaryThumb` (`applyBoardAssignment`); a board file holds none of those three (`validateBoardFileDeclarations`)
 * and holds its keys' spec fields pooled in a table (`poolKeySpecs`). `boardAsFile` takes a board in either shape, the
 * loader's or a file's, and gives the file's. A board's outline and footprint plans are left as the board has them: a
 * project board is registered as it was loaded, its outline with it.
 *
 * Pure rules over plain records, so the app and the board-write server (node side) can both import them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillSwitch } from '../types/lykillBoard';
import { poolKeySpecs } from './boardLoader.keySpecs';

/** The switch without the fields the loader sets from the assignment. */
function switchAsFile(sw: LykillSwitch): LykillSwitch {
  const file: LykillSwitch = { ...sw };
  delete file.isThumb;
  delete file.anatomicalCol;
  return file;
}

/**
 * The board file of `board`: no key's `isThumb` or `anatomicalCol`, no `hardware.primaryThumb`, and the keys' spec
 * fields pooled into the file's `keySpecs` table. Pure: a new board, the argument untouched.
 */
export function boardAsFile(board: LykillBoard): LykillBoard {
  const hardware = { ...board.hardware };
  delete hardware.primaryThumb;
  return poolKeySpecs({ ...board, switches: board.switches.map(switchAsFile), hardware });
}
