// =============================================================================
// The flange
// =============================================================================

export interface SculptedFlangeStoreFields {
  /** The mounting flange on a sculpted board. Off by default. */
  flangeEnabled: boolean;
  /** Outward offset of the flange's outer edge from the wall's outer face, mm. Default 8. */
  flangeWidthMm: number;
  /** Flange thickness, mm. Default 3. */
  flangeThicknessMm: number;
  /** Screw holes spread along the flange, count. Default 4. */
  flangeScrewCount: number;
  /** Where the flange's underside sits up the wall from the walls' foot, mm. Default 0: at the foot. */
  flangeDropMm: number;
}

/** The store keys, in one list for the history gate and the snapshot (the serializer keeps its own list). */
export const SCULPTED_FLANGE_STORE_KEYS = ['flangeEnabled', 'flangeWidthMm', 'flangeThicknessMm', 'flangeScrewCount', 'flangeDropMm'] as const;

// =============================================================================
// The maps and the wall sliders
// =============================================================================

/**
 * A per-key or per-notch map of toggles as the store keeps it: the modes by key id (`L_T0`) or notch name
 * (`L_T1/L_M2C0`), and the board they were toggled on. A map written on another board is not read (its
 * ids would name other keys); the next toggle writes over it.
 */
export interface SculptedModeMap<M extends string> {
  boardId: string;
  modes: Record<string, M>;
}

type SculptedNotchMap = SculptedModeMap<NotchMode>;

export interface SculptedEditsStoreFields {
  /** The notches' toggles, per half (no control yet). `null` until the first toggle. */
  sculptedNotchMapLeft: SculptedNotchMap | null;
  sculptedNotchMapRight: SculptedNotchMap | null;
  /** The wall's inner face to its outer face at the floor, mm. Default 3. */
  sculptedWallThicknessMm: number;
  /** Shoulder Radius, mm: the round the wall turns through from the plate's edge (`DEFAULT_SCULPTED_WALLS_PARAMS.shoulderRadiusMm`, 12). */
  sculptedShoulderRadiusMm: number;
  /** Glide, degrees: how far off plumb the straight run from the round to the floor leans (default 10). */
  sculptedGlideDeg: number;
  /** Departure Disparity, percent 0 to 100: how much of the plate top's rise above the desk's horizontal the wall's
   * round leaves without, and how far toward plumb a top over a face that leans out is pushed
   * (`DEFAULT_SCULPTED_WALLS_PARAMS.departureDisparity`, 50). */
  sculptedDepartureDisparity: number;
  /** Wall Smoothing, passes: how many passes the wall surface is relaxed toward one skin (default 6). */
  sculptedWallSmoothingPasses: number;
  /** Floor Smoothing, mm: the radius the floor's perimeter is closed with (`footerSmoothingMm`, default 26). */
  sculptedFloorSmoothingMm: number;
  /** Cavity Depth: the clear space under the lowest key well down to the baseplate's top face: the walls' floor sits this far under the plate's lowest vertex at Board Height 0. Default 8. */
  sculptedCavityDepthMm: number;
  /** Square the Top (Plate tab): each finger group's top face skinned to its own bar section beyond
   * it, on a board the well pose curves (never a generator board). Default on. Saved, not in the history. */
  sculptedSquareTop: boolean;
  /** The Square the Top Easing (Plate tab), percent 0 to 100: 0 each section at its own group's centre height on its own
   * closest sound line, 100 the one bar at the midrange on one line. Default 50. Saved, not in the history. */
  sculptedSquareEase: number;
  /** The Bar Pitch (Plate tab), degrees -30 to +30, shared by every section, 0 level before the tent. Default 0. Saved,
   * not in the history. */
  sculptedSquareBarPitchDeg: number;
  /** The Pocket Slope (Plate tab), degrees: the steepest the skin may rise from a top to the bar; 90 is no cap. Default
   * 90. Saved, not in the history. */
  sculptedSquarePocketSlopeDeg: number;
  /** The Square the Top Fine Tune offsets (Plate tab popover), per bar (pinky, middle, pointer): easing -50 to +50 percent,
   * pitch -15 to +15 deg, pocket slope -30 to +30 deg, around the card's values. Default all 0. Saved, not in the
   * history. */
  sculptedSquareFine: SquareFine;
}

/** The store actions of the sculpted edit layer (`sculptedEdits.store.ts`, spread into the keyboard
 * store's border actions). None pushes history: the caller pushes one snapshot per gesture. */
export interface SculptedEditsStoreActions {
  /** Turns Square the Top on or off (the Plate tab's toggle). */
  setSculptedSquareTop: (on: boolean) => void;
}

/** The maps' and the wall sliders' store keys, in one list for the history snapshot (the serializer keeps its own list). */
export const SCULPTED_EDITS_STORE_KEYS = [
  'sculptedNotchMapLeft',
  'sculptedNotchMapRight',
  'sculptedWallThicknessMm',
  'sculptedShoulderRadiusMm',
  'sculptedGlideDeg',
  'sculptedDepartureDisparity',
  'sculptedWallSmoothingPasses',
  'sculptedFloorSmoothingMm',
  'sculptedCavityDepthMm',
] as const;

// =============================================================================
// The maps (decided by their rules every build; the user's toggles over them)
// =============================================================================

export type ThumbKeyMode = 'loft' | 'web';

/** A notch kept, or filled with an arm policy: `fill` is `full-face`, `fill-equal` and `fill-to-next-corner` the
 * other two. */
export type NotchMode = 'fill' | 'fill-equal' | 'fill-to-next-corner' | 'keep';

/** The three bars Square the Top places, one per finger group (`sculptedPlate.square.ts`). */
export type SquareBarName = 'pinky' | 'middle' | 'pointer';

/** Each bar's name: its Fine Tune tab's label, and the name the bar goes by wherever words name it (its key id among
 * the plate's sockets, so the collisions bar, the build's log and plate:check say it). */
export const SQUARE_BAR_LABELS: Record<SquareBarName, string> = { pinky: 'Pinky bar', middle: 'Middle bar', pointer: 'Pointer bar' };

/** One bar's Fine Tune offsets, around the card's values: the easing in percent of travel, the pitch
 * and the pocket slope in degrees; all 0 by default. */
export interface SquareFineOffset {
  easePct: number;
  pitchDeg: number;
  slopeDeg: number;
}

/** The Fine Tune offsets of the three bars. */
export type SquareFine = Record<SquareBarName, SquareFineOffset>;
