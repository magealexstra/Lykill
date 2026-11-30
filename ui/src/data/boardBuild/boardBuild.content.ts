/**
 * boardBuild.content -- a board file's whole content as a save into its own file builds it, and the loader's own
 * check every built file passes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { without, type Json } from './boardBuild.types';
import { assertBoardLoads } from './boardBuild.addedKeys';
import { partKindsOf } from './boardBuild.checks';
import { poolKeySpecs } from '../boardLoader.keySpecs';
import type { PeripheralCatalogEntry } from '../peripheralCatalog';
import { switchesWithPlacements, withHandSetsLast, withSwitchCompatibility } from './boardBuild.derive';

/**
 * The loader's own check on a built board file (`assertBoardLoads`, the part kinds read from `catalog`): a file the
 * loader would refuse is refused here, with its reason, and nothing is built. Every path of the build runs it last, so
 * no file the build hands back skips the loader's rule.
 */
export function assertWritable(catalog: readonly PeripheralCatalogEntry[], content: Json): void {
  assertBoardLoads(content, `${typeof content.id === 'string' ? content.id : 'the board'} as saved`, partKindsOf(catalog));
}

/**
 * A board's own file built whole: `board` (the file as the save has it: its working set laid on and its parted
 * switches' `part`, `socket` and cap size written in) with its placed switches' `x`, `y` and `rotationDeg`, the
 * `assignment` block replaced (undefined: taken out), the `welled` block replaced (undefined, a flat-only board: taken
 * out), the hand sets after it, and the keys' spec fields pooled into the file's table (`poolKeySpecs`).
 */
export function boardWholeContent(
  board: Json, assignment: Json | undefined, placements: Json, welled: Json | undefined, switchCompatibility: string[] | undefined,
): Json {
  const rest = without(board, ['welled']);
  return poolKeySpecs(withSwitchCompatibility(withHandSetsLast({
    ...without(rest, ['assignment']), switches: switchesWithPlacements(board, placements), ...(assignment ? { assignment } : {}),
    ...(welled ? { welled } : {}),
  }), switchCompatibility));
}
