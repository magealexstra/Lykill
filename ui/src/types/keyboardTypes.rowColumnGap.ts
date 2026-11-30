/**
 * Row Gap / Column Gap: the extra distance between the welled board's rows and between its columns, so keys that
 * clip into each other can be opened apart.
 *
 * Family-prefixed sidecar for `keyboardTypes.ts`: `KeyboardState` picks this up via `extends`.
 *
 * `rowGapMm`: added to every row step's chord target AFTER the clearance
 * floor (floor + gap, `boardWellPose.rows.ts`'s `resolveRowPoseWithRunningCap`)
 * -- can only open rows, never close them below the cap-body clearance chord.
 * `columnGapMm`: added to every adjacent-pair pitch in
 * `resolveColumnXOffsets` (`fingerColumnKinematics.columnXOffsets.ts`) after
 * `max(measured, clearance)` -- same "floor, then open" shape. Both default 0,
 * range 0..6, 0.5mm steps; saved with the project (a project field in `projectStore.fields`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
export interface RowColumnGapOffsets {
  rowGapMm: number;
  columnGapMm: number;
}
