/**
 * Board halves: which halves of a board GENERATE, the Matrix tab's Left / Both / Right.
 *
 * Family-prefixed sidecar for `keyboardTypes.ts`; `KeyboardState` picks it up
 * through `extends`, as `RowColumnGapOffsets` (`keyboardTypes.rowColumnGap.ts`) does.
 *
 * A view of the board, not the board: saved with the project (a project field in `projectStore.fields`) and never written
 * into a board file (what a board has is its `topology.bodies`, `data/boardHalves/`). A board change sets it to what the
 * file has (`applyBoardFile`): Both for a two-body file, the half of a one-half file, which then offers nothing else
 * (`matrixHalvesOffered`); it never carries over from the board before. Not in the undo snapshot.
 *
 * Nothing reads the field directly: every reader goes through the derived facts in
 * `keyboardStore/helpers.ts` (`selectHalvesChoice`, `selectHalvesInPlay`), which apply the form factor
 * (a unibody is always Both) and the board (a one-body board has no halves to cut).
 *
 * Distinct from the header's edit scope (`activeBorderSide`), which hides nothing; with one
 * half in play the edit scope is held on that half (`keyboardStore.boardHalves.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export type BoardHalves = 'left' | 'both' | 'right';

export interface BoardHalvesState {
  boardHalves: BoardHalves;
  setBoardHalves: (halves: BoardHalves) => void;
}
