/**
 * flatOutline.types.ts -- the flat engine's 2D outline contract: `{ outer, mode, derivationKey }`. There
 * are no holes: the plate section cuts each socket body's own footprint. `outer` is the wall's outer face
 * in plan; the wall builder (`buildSideEnclosure`, its `faceplateContour2D`) insets it by wall thickness
 * for the inner face.
 *
 * Coordinates: right-handed, Z-up, mm, per-body origin, one flat plane (`ui/src/types/lykillBoard.ts`).
 * These are plan (XY) polygons on that plane; the Z datum is the caller's `socketMountZ`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SocketCriticalPoints3D } from '../../shell/socketSolid';

/**
 * The thinnest wall the case is ever built with, whatever the screw: 3 mm (both engines, so the ridge
 * always has a full wall behind it).
 * The floor actually applied follows the screw that sizes the wall bosses (`flat/flatEdits`'
 * `wallThicknessMinFor`: this, or the thinnest wall the solved boss still merges with, whichever is
 * larger -- 3 mm on every catalog screw, M3's 2.7 included). The sidewall loft keeps this base floor
 * as its own guard; it is handed the already-floored thickness by `buildSideEnclosure`.
 */
export const WALL_THICKNESS_MIN_MM = 3;

/** A plan-space point. `Array<{x, y}>` and not a tuple because that is what
 * `buildSideEnclosure`'s `faceplateContour2D` takes. */
export interface FlatOutlinePoint {
  x: number;
  y: number;
}

/**
 * What went into the union -- descriptive only (not engine selection, and not a board category).
 * `socket`: collars alone. `pcb`: a PCB contour alone (no
 * evaluable collar loop). `hybrid`: both.
 */
export type FlatOutlineMode = 'pcb' | 'socket' | 'hybrid';

/** The three numbers the outline is derived from, and nothing else: wall thickness, rim, PCB margin.
 * `boardId`/`side` are identity
 * for `derivationKey`, never geometry. */
export interface FlatOutlineParams {
  /** The wall's own thickness. Two roles: half of the collar-to-wall distance (see `plateRimMm`),
   * and the closing radius k of the `offsetRound(+k).offsetRound(-k)` pair. */
  wallThicknessMm: number;
  /** The plate left between a collar and the wall's inner face: 3.0 mm by decision, deliberately not
   * the sculpted engine's 6 mm flare. */
  plateRimMm: number;
  /**
   * How far the PCB envelope stands off the PCB's own contour before the wall thickness is added.
   * Fed from `useEnclosureGeometries`'s `effectivePcbMargin` (the store's `pcbToleranceMarginMm`,
   * the PCB Margin slider, named Outline Margin on a board with no PCB).
   */
  pcbMarginMm: number;
  /** Board identity for `derivationKey` only. */
  boardId: string;
  /** Which half, for `derivationKey` only. */
  side: 'left' | 'right';
}

/** The outline contract. */
export interface FlatOutline {
  /** CCW, simple, no duplicate vertices: the wall's outer face in plan. */
  outer: FlatOutlinePoint[];
  /** Descriptive only -- what went into the union. */
  mode: FlatOutlineMode;
  /** A hash of board id, side, the socket positions, rim, PCB margin and wall thickness. The edit
   * layer compares it to decide whether stored displacements still apply. */
  derivationKey: string;
}

/** The sockets the outline is derived from: the same `SocketCriticalPoints3D` records the sculpted
 * engine and the socket-solid loader read, so one evaluation feeds both. */
export type FlatOutlineSockets = readonly SocketCriticalPoints3D[];
