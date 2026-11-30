/**
 * The bar's Auto-Fix Spacing: the column and row spacing that cures the pair collisions and the thin webs the bar lists,
 * each by the figure its own line asks for (`pairSpacingNeedMm`, `webSpacingNeedMm`), and the lines it cannot cure by
 * spacing, said.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeycapCollisionResult, ThinWebbingWarning } from './types';
import { isCaseCollision } from './types';
import { pairSpacingNeedMm } from './segmentDistanceAndRecommendation';
import { webSpacingNeedMm } from './throatVerification';

/** The most a spacing the button sets can reach, mm. */
export const AUTO_SPACING_MAX_MM = 24.0;

/** What the button does: the spacing it sets, and what it left alone or could not give. */
export interface SpacingFix {
  columnSpacing: number;
  rowSpacing: number;
  /** Every line it did not cure, in words (a thumb pair, a corner web, a spacing held at its ceiling). */
  notes: string[];
}

/** The rounding the spacing is written at, mm. */
const roundTenth = (mm: number): number => Math.round(mm * 10) / 10;

/**
 * The spacing the bar's lines ask for, on top of `columnSpacing` and `rowSpacing`: a pair in one column adds to the row
 * spacing, a pair in one row to the column spacing, a diagonal pair 0.7 of its figure to both (the line's own words).
 * A pair with no column (a thumb key) or a corner or thumb web is cured by the cluster's offset or the curvature, not by
 * spacing: it is left and named. A spacing the ceiling holds short of what was asked is named with the figure asked.
 */
export function spacingFixOf(
  collisions: readonly KeycapCollisionResult[],
  thinWebs: readonly ThinWebbingWarning[],
  columnSpacing: number,
  rowSpacing: number,
): SpacingFix {
  let colDelta = 0;
  let rowDelta = 0;
  let thumbPairs = 0;
  let uncuredWebs = 0;

  for (const c of collisions) {
    if (isCaseCollision(c.collisionType)) continue;
    if (c.colA === undefined || c.colB === undefined) {
      thumbPairs += 1;
      continue;
    }
    // The line's own shortfall: the clearance it fell short by, else how far the bodies overlap.
    const need = pairSpacingNeedMm(Math.max(c.clearanceDeficitMm, c.penetrationDepthMm));
    if (c.colA === c.colB) rowDelta = Math.max(rowDelta, need);
    else if (c.rowA === c.rowB) colDelta = Math.max(colDelta, need);
    else {
      colDelta = Math.max(colDelta, need * 0.7);
      rowDelta = Math.max(rowDelta, need * 0.7);
    }
  }
  for (const w of thinWebs) {
    if (w.bridgeType === 'column') rowDelta = Math.max(rowDelta, webSpacingNeedMm(w.deficitMm));
    else if (w.bridgeType === 'row') colDelta = Math.max(colDelta, webSpacingNeedMm(w.deficitMm));
    else uncuredWebs += 1;
  }

  const wantedCol = roundTenth(columnSpacing + colDelta);
  const wantedRow = roundTenth(rowSpacing + rowDelta);
  const notes: string[] = [];
  if (thumbPairs > 0) notes.push(`${thumbPairs} thumb pair line${thumbPairs === 1 ? '' : 's'} left: the thumb cluster's offset cures those, not the spacing`);
  if (uncuredWebs > 0) notes.push(`${uncuredWebs} corner or thumb web line${uncuredWebs === 1 ? '' : 's'} left: spacing does not cure those`);
  if (wantedCol > AUTO_SPACING_MAX_MM) notes.push(`Column spacing held at ${AUTO_SPACING_MAX_MM.toFixed(1)} mm; the lines ask for ${wantedCol.toFixed(1)} mm`);
  if (wantedRow > AUTO_SPACING_MAX_MM) notes.push(`Row spacing held at ${AUTO_SPACING_MAX_MM.toFixed(1)} mm; the lines ask for ${wantedRow.toFixed(1)} mm`);
  return {
    columnSpacing: Math.min(AUTO_SPACING_MAX_MM, wantedCol),
    rowSpacing: Math.min(AUTO_SPACING_MAX_MM, wantedRow),
    notes,
  };
}
