/**
 * vite.partWrite -- types: what the fit write carries. The public API is re-exported from `index.ts`.
 */

/** The board's seat in its mount, in the mount's file frame, mm: across, up, along. */
export interface FitFigures {
  boardSeatXMm: number;
  boardSeatYMm: number;
  boardSeatZMm: number;
}

/** The dimensions file a part's folder holds. */
export const DIMENSIONS_FILE = 'dimensions.json';

/** The figures' keys in the mount block, in the order the file keeps them. */
export const FIT_KEYS = ['boardSeatXMm', 'boardSeatYMm', 'boardSeatZMm'] as const;

/** The mount block's line that says where the figures came from. */
export const SOURCE_KEY = 'boardSeatSource';

/** A figure of the fit is a number inside this bound, mm; the board's own seat is never farther from its mount. */
export const MAX_FIGURE_MM = 1000;
