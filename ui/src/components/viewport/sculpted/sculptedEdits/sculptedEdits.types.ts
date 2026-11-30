/**
 * sculptedEdits.types.ts -- the sculpted engine's persisted parameters and edits (their store fields are
 * `types/keyboardTypes.sculptedEdits.ts`; the sliders' ranges and a build's inputs are here).
 *
 * The flange's four fields: on/off, width, thickness and screw count, set in the Walls tab
 * (`studio/HullWallsTab.tsx`). The flange's other parameters are defaults, not store fields: on the floor, M2,
 * 1.2 mm hole margin (`sculptedWalls.types.ts` `DEFAULT_SCULPTED_FLANGE_PARAMS`).
 *
 * The maps and the wall sliders:
 *   - the per-notch map (`fill` | `keep`), one per half, tied to the board it was written on. It holds only the
 *     user's hand toggles: the plate's rule decides every build from the current sockets and the toggles are laid
 *     over the verdicts (`sculptedEdits.maps.ts`); a build never writes it;
 *   - the wall thickness, the transition and the cavity depth, one value each for both halves (the halves are
 *     mirrors).
 * Saved with the project (`stores/projectStore.ts`), carried by the undo snapshot (`stores/keyboardHistory.ts`),
 * and named in the shell's stamp (`sculptedShell.stamp.ts`).
 *
 * Wall thickness is its own field, not the flat board's `wallThicknessMm`: the flat field is floored per
 * screw by `wallThicknessMinFor` (a flat wall boss must reach through the wall), which says nothing about
 * a sculpted wall, whose bosses stand on the lip and are tied back by ribs; its slider is also the flat
 * plate outline's input (0.5 steps, 3 mm default, up to 10), and a value set for one engine would reshape
 * the other on the next board switch.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { NotchMode, SquareFine } from '@/types/keyboardTypes.sculptedEdits';

// =============================================================================
// The maps and the wall sliders
// =============================================================================

/** The sliders' ranges (Walls tab). Thickness runs 3 to 6 mm; a write outside it is refused
 * (`refuseWallThicknessOutOfRange`). Its top was last read on the welled build's thin-wall check at 4, 5 and 6 mm
 * (rot left, baseplate mode, thumb cluster): the opposed-face reading held 1.0 mm at each, over the 0.8 mm limit. */
export const SCULPTED_THICKNESS_RANGE_MM = { min: 3, max: 6, step: 1 } as const;
/** The Shoulder Radius slider's range (Walls tab), mm. Raw: nothing in the walls chain caps it. */
export const SCULPTED_SHOULDER_RADIUS_RANGE_MM = { min: 0, max: 30, step: 1 } as const;
/** The Glide slider's range (Walls tab), degrees off plumb. */
export const SCULPTED_GLIDE_RANGE_DEG = { min: 0, max: 30, step: 1 } as const;
/** The Departure Disparity slider's range (Walls tab), percent of the plate top's outward rise at the wall that the
 * round's departure is lowered by, one percent a step. */
export const SCULPTED_DEPARTURE_DISPARITY_RANGE = { min: 0, max: 100, step: 1 } as const;
/** The Wall Smoothing slider's range (Walls tab), relax passes. */
export const SCULPTED_WALL_SMOOTHING_RANGE_PASSES = { min: 0, max: 20, step: 1 } as const;
/** The Floor Smoothing slider's range (Walls tab), mm. */
export const SCULPTED_FLOOR_SMOOTHING_RANGE_MM = { min: 0, max: 40, step: 1 } as const;
/** The Cavity Depth slider's range (Walls tab), 0-40 mm; its floor is the free-space rule at the current
 * Board Height (`sculptedShell.height.ts` `sculptedCavityDepthFloorMm`), nothing else caps it. */
export const SCULPTED_CAVITY_DEPTH_RANGE_MM = { min: 0, max: 40, step: 1 } as const;

/** What a sculpted half's edit layer hands the coarse build (`sculptedShell.build.ts`). */
export interface SculptedEditInputs {
  /** The Walls tab's sliders. */
  thicknessMm: number;
  /** Shoulder Radius, mm. */
  shoulderRadiusMm: number;
  /** Glide, degrees off plumb. */
  glideDeg: number;
  /** Departure Disparity, percent 0 to 100. */
  departureDisparity: number;
  /** Wall Smoothing, the relax passes. */
  relaxPasses: number;
  /** Floor Smoothing, mm. */
  footerSmoothingMm: number;
  /** Cavity Depth, mm: the walls' floor raise under the plate's lowest vertex at Board Height 0. */
  cavityDepthMm: number;
  /** The board height (`sculptedShell.height.ts`), resolved, mm: the sockets carry it,
   * and the walls' floor stays where it is at 0. */
  boardHeightMm: number;
  /** Square the Top: on only for a board the well pose curves. */
  squareTop: boolean;
  /** The Square the Top Easing, 0 to 1 (the store's percent over 100). */
  squareEase: number;
  /** The Square the Top Bar Pitch, degrees. */
  squareBarPitchDeg: number;
  /** The Square the Top Pocket Slope cap, degrees; null: no cap. */
  squarePocketSlopeDeg: number | null;
  /** The Square the Top Fine Tune offsets per bar. */
  squareFine: SquareFine;
  /** The user's toggles, their entries taking the place of the rule's verdicts (the store's, for this board). */
  notchMap: Record<string, NotchMode>;
}
