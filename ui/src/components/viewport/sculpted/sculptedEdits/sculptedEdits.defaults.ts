/**
 * sculptedEdits.defaults.ts -- the sculpted edit layer's store defaults: the flange's fields, the notch map and sliders, and
 * Square the Top's.
 */

import { DEFAULT_SCULPTED_FLANGE_PARAMS, DEFAULT_SCULPTED_WALLS_PARAMS } from '../sculptedWalls/sculptedWalls.types';
import type { SculptedEditsStoreFields, SculptedFlangeStoreFields, SquareFine } from '@/types/keyboardTypes.sculptedEdits';

/** Square the Top's Fine Tune offsets, all 0 (a bar's own tab Reset writes its entry; the card's Reset writes all). */
export const DEFAULT_SQUARE_FINE: Readonly<SquareFine> = Object.freeze({
  pinky: Object.freeze({ easePct: 0, pitchDeg: 0, slopeDeg: 0 }),
  middle: Object.freeze({ easePct: 0, pitchDeg: 0, slopeDeg: 0 }),
  pointer: Object.freeze({ easePct: 0, pitchDeg: 0, slopeDeg: 0 }),
});

export const DEFAULT_SCULPTED_FLANGE_STORE_FIELDS: Readonly<SculptedFlangeStoreFields> = Object.freeze({
  flangeEnabled: DEFAULT_SCULPTED_FLANGE_PARAMS.enabled,
  flangeWidthMm: DEFAULT_SCULPTED_FLANGE_PARAMS.widthMm,
  flangeThicknessMm: DEFAULT_SCULPTED_FLANGE_PARAMS.thicknessMm,
  flangeScrewCount: DEFAULT_SCULPTED_FLANGE_PARAMS.holeCount,
  flangeDropMm: DEFAULT_SCULPTED_FLANGE_PARAMS.heightMm,
});

export const DEFAULT_SCULPTED_EDITS_STORE_FIELDS: Readonly<SculptedEditsStoreFields> = Object.freeze({
  sculptedNotchMapLeft: null,
  sculptedNotchMapRight: null,
  sculptedWallThicknessMm: DEFAULT_SCULPTED_WALLS_PARAMS.thicknessMm,
  sculptedShoulderRadiusMm: DEFAULT_SCULPTED_WALLS_PARAMS.shoulderRadiusMm,
  sculptedGlideDeg: DEFAULT_SCULPTED_WALLS_PARAMS.glideDeg,
  sculptedDepartureDisparity: DEFAULT_SCULPTED_WALLS_PARAMS.departureDisparity,
  sculptedWallSmoothingPasses: DEFAULT_SCULPTED_WALLS_PARAMS.relaxPasses,
  sculptedFloorSmoothingMm: DEFAULT_SCULPTED_WALLS_PARAMS.footerSmoothingMm,
  sculptedCavityDepthMm: DEFAULT_SCULPTED_WALLS_PARAMS.floorRaiseMm,
  sculptedSquareTop: true,
  sculptedSquareEase: 50,
  sculptedSquareBarPitchDeg: 0,
  sculptedSquarePocketSlopeDeg: 90,
  sculptedSquareFine: DEFAULT_SQUARE_FINE,
});
