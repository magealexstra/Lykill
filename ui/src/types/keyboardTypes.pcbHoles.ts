/**
 * Which of a PCB board's mounting holes are built, in the store.
 *
 * The board file lists the holes it takes as mounts (`geometry.mountingHoles`); every other hole of the PCB stays in
 * its njosn. Two lists hold what the user decided over the file, by board id, then by half, then by the hole's njosn id
 * (the id `LykillPicked.njosn` carries on the board file's record and `PcbZoneHole.id` on a mounting hole's mark; the two halves of a
 * split board name the same njosn id for twin holes, so each half keeps its own list):
 *
 * - `unbuiltHolesByBoard`: the holes the file lists that the user set not built. A listed hole is built unless it is here.
 * - `addedHolesByBoard`: the holes the file does not list that the user set built, each with its place in the half's
 *   frame, which is all the engines read of a mount.
 *
 * The engines read the board file's mounting holes through the one filter that applies both (`withBuiltHoles`,
 * `pcbBoundaryExtractor.ts`). Both maps are saved with the project (the open board's entry, `projectStore.fields`) and
 * are in the undo snapshot, replaced whole on every write. They are the project's choice over the board file until
 * the header's Save writes them: a hole set not built leaves the file's list, a hole added joins it as the user's.
 *
 * Family-prefixed sidecar for `keyboardTypes.ts`; `KeyboardState` picks it up through `extends`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSide } from './lykillBoard.side';

/** One board's holes set not built: each half's njosn ids. A half with none has no entry. */
export type BoardUnbuiltHoles = Readonly<Partial<Record<LykillSide, readonly string[]>>>;

/** A hole the board file does not list that the user set built: its njosn id and its middle in the half's frame. */
export interface AddedHole {
  njosn: string;
  x: number;
  y: number;
}

/** One board's holes added: each half's. A half with none has no entry. */
export type BoardAddedHoles = Readonly<Partial<Record<LykillSide, readonly AddedHole[]>>>;

export interface PcbHoleState {
  unbuiltHolesByBoard: Record<string, BoardUnbuiltHoles>;
  addedHolesByBoard: Record<string, BoardAddedHoles>;
}
