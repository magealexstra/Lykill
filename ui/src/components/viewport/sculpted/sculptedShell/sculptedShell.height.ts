/**
 * sculptedShell.height.ts -- a sculpted board's height, and the floor the keys' keep-out sets under it.
 *
 * The height raises or lowers the whole key well -- sockets, plate, the switches and keycaps drawn on them --
 * by one Z offset, mm, measured from the board file's own heights. The key nodes carry it
 * (`KeyboardCanvas.keyNodes.ts`, `boardHeightMm`), so everything placed from them moves together and the
 * keys keep their positions relative to each other. The walls still stand on the desk: the walls' floor is
 * the plate's lowest vertex less `floorRaiseMm` (`sculptedWalls.build.ts` `floorZOf`), and the build
 * adds the height to that raise (`sculptedShell.build.ts`), so the floor stays where it is at height 0 and
 * the walls grow or shrink by the height. The raise at height 0 is the Cavity Depth slider (store field
 * `sculptedCavityDepthMm`, default 8 = `DEFAULT_SCULPTED_WALLS_PARAMS.floorRaiseMm`). The
 * height's floor below reads the slider's value; the board's least height reads the default 8 always, so
 * Board Height keeps its value when Cavity Depth moves and the walls grow or shrink by the cavity.
 *
 * The control is the Board Height slider (`studio/plate/PlateGeometryCard.tsx`), which shows the height itself and
 * writes the store's `boardHeightRaiseMm`: the raise over the board's least height, the range's `defaultMm` below.
 * The board file caches the least it was saved at beside the raise (`welled.boardHeight`): the cache is the raise's
 * stamp, and the raise is re-solved where the least computed differs, so the board opens at the height it was saved
 * at (`keyboardStore.boardHeight.ts`). An untouched board (raise 0) builds at its least. The flat engine's Plate Z
 * Offset is a field of its own (`plateZDelta`).
 *
 * THE REACH. Every figure here is read from how far the lowest corner of the keys' keep-out (the tiered keep-out as
 * built, `keyKeepOutPlans`) stands under the plate's own lowest vertex: the half's build reads it after the plate stage
 * (`sculptedShell.build.ts` `keyWellReachOf`) on the poses it builds, so every board, every hand and every pose has
 * its own, and the board reads the deeper half's (`sculptedShell.reach.ts`). Until a build of the board has reported
 * one, the least is the one the board file cached (`WelledLeastRead.cachedLeastMm`; none: 0), and the floor is not
 * known: the range is not `computed`.
 *
 * The range:
 *   - Raising stops at `SCULPTED_BOARD_HEIGHT_TOP_MM` (200 mm) on every board. That top is the slider's reach, not a
 *     height the board is known to build cleanly at: above a board's clean height the build's own checks (one
 *     component, genus, self-intersections, thin walls) name what fails, in the bar.
 *   - Lowering stops where the lowest corner of the keys' keep-out stands on the baseplate's top, and nothing else: the
 *     box is the whole keep-out, with no free space under it and no boss term. With the flange on there is no
 *     baseplate: the keep-out stands on the floor. A boss, its web or its 45, a part's room, or a standing part's room
 *     on the baseplate (the battery holder's), that comes near a keep-out box or under the plate deepens the floor by
 *     what it needs when the half is built (`sculptedShell.storedHeight.ts`).
 *   - The least height (the default) is that floor at the walls' default cavity, never under 0: every board opens at
 *     its true least height. The baseplate's thickness enters directly, so a thicker baseplate raises the floor and the
 *     least by the same amount.
 *
 * NO HOLD: the height is the least plus the raise as they stand, never held to the range. A height under the floor or
 * over the top is built as it is and named in the bar (`sculptedBoardHeightOutOfRange`); the slider's own drag stays in
 * the range.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import { isSculptedEngineBoard, type SculptedEngineState } from './sculptedShell.engine';
import { DEFAULT_SCULPTED_LIP_PARAMS, DEFAULT_SCULPTED_WALLS_PARAMS } from '../sculptedWalls/sculptedWalls.types';
import { ridgeHeights } from '../sculptedWalls/sculptedWalls.ridge';
import { SCULPTED_CAVITY_DEPTH_RANGE_MM } from '../sculptedEdits/sculptedEdits.types';
import { clearanceReadsShort } from '../../validation/clearanceReading';
import type { WelledLeastRead } from './sculptedShell.reach';

/** The Board Height slider's top, mm, on every board: the slider's reach; the build's checks name a height that does
 * not build cleanly. */
const SCULPTED_BOARD_HEIGHT_TOP_MM = 200;
/** The slider's step, mm. */
export const SCULPTED_BOARD_HEIGHT_STEP_MM = 1;

/** The walls' default floor raise at height 0, mm (the Cavity Depth slider's default). */
const DEFAULT_CAVITY_DEPTH_MM = DEFAULT_SCULPTED_WALLS_PARAMS.floorRaiseMm;

export interface SculptedBoardHeightInput {
  /** Where the least is read from: the key well's reach a build reported, or the least the file cached. */
  least: WelledLeastRead;
  /** The store's `boardHeightRaiseMm`: the raise over the board's least height (`defaultMm`), mm. */
  raiseMm: number;
  baseplateThicknessMm: number;
  flangeEnabled: boolean | undefined;
  /** The store's `sculptedCavityDepthMm`: the walls' floor raise at height 0, mm; absent = the walls' default. */
  cavityDepthMm?: number | undefined;
}

export interface SculptedBoardHeightRange {
  /** The lowest height, mm; the least itself while the range is not `computed`. */
  floorMm: number;
  /** The least height the board needs: the height an untouched board (raise 0) builds at, mm. The board file caches it
   * as the raise's stamp. */
  defaultMm: number;
  /** The slider's top, mm: `SCULPTED_BOARD_HEIGHT_TOP_MM` on every board. */
  maxMm: number;
  /** Read from a reach a build reported. False before one: the least is the file's cache (or 0) and the floor unknown. */
  computed: boolean;
}

const ceil2 = (mm: number): number => Math.ceil(mm * 100 - 1e-6) / 100;

/** The height at which a point `reachMm` below the plate's lowest vertex stands on the base it is read from (the
 * baseplate's top, or the floor), with the floor `cavityMm` under the plate's lowest vertex, mm. */
function heightStandingOnMm(reachMm: number, baseTopOverFloorMm: number, cavityMm: number): number {
  return ceil2(baseTopOverFloorMm + reachMm - cavityMm);
}

/** The base the keep-out stands on over the floor, mm: the baseplate's top by the walls' own rule, or the floor with the
 * flange on. */
function baseTopOverFloorMm(input: Pick<SculptedBoardHeightInput, 'baseplateThicknessMm' | 'flangeEnabled'>): number {
  if (input.flangeEnabled) return 0;
  return ridgeHeights(0, { ...DEFAULT_SCULPTED_LIP_PARAMS, enabled: true, baseplateThicknessMm: input.baseplateThicknessMm }).baseplateTopZ;
}

/** The board's floor, least and top height, mm. */
export function sculptedBoardHeightRange(input: Omit<SculptedBoardHeightInput, 'raiseMm'>): SculptedBoardHeightRange {
  const { least } = input;
  if (!('reachMm' in least)) {
    const cached = least.cachedLeastMm ?? 0;
    return { floorMm: cached, defaultMm: cached, maxMm: SCULPTED_BOARD_HEIGHT_TOP_MM, computed: false };
  }
  const baseTop = baseTopOverFloorMm(input);
  const floorMm = heightStandingOnMm(least.reachMm, baseTop, input.cavityDepthMm ?? DEFAULT_CAVITY_DEPTH_MM);
  // The least reads the walls' default cavity, not the slider's: an untouched board keeps its height when Cavity Depth
  // moves, and the walls grow by the cavity.
  const defaultMm = Math.max(heightStandingOnMm(least.reachMm, baseTop, DEFAULT_CAVITY_DEPTH_MM), 0);
  return { floorMm, defaultMm, maxMm: SCULPTED_BOARD_HEIGHT_TOP_MM, computed: true };
}

/**
 * The Cavity Depth slider's floor, mm: the least cavity at which the keys' keep-out stands on the baseplate's top (on
 * the floor with the flange on) at the given Board Height (`boardHeightMm`, resolved), never under the slider's own
 * 0; the slider's own 0 before a reach is reported. It is `sculptedBoardHeightRange`'s floor solved for the cavity.
 */
export function sculptedCavityDepthFloorMm(input: Omit<SculptedBoardHeightInput, 'raiseMm' | 'cavityDepthMm'> & { boardHeightMm: number }): number {
  if (!('reachMm' in input.least)) return SCULPTED_CAVITY_DEPTH_RANGE_MM.min;
  return Math.max(SCULPTED_CAVITY_DEPTH_RANGE_MM.min, ceil2(baseTopOverFloorMm(input) + input.least.reachMm - input.boardHeightMm));
}

/** The height a sculpted half builds at, mm: the least plus the raise, as they stand (no hold: a height outside the range
 * is named in the bar, `sculptedBoardHeightOutOfRange`), to 1e-6 mm, so a raise re-solved over a new least gives the
 * same figure. */
export function resolveSculptedBoardHeightMm(input: SculptedBoardHeightInput): number {
  return Math.round((sculptedBoardHeightRange(input).defaultMm + input.raiseMm) * 1e6) / 1e6;
}

/**
 * Why the height `heightMm` cannot stand in `range`, as the clause that follows the move's name in the bar's line
 * (`Board Height 0.9 mm is under ...`), or null when it can: a
 * height that is no number, one under the floor (the least the board needs at the Cavity Depth set; only once the
 * range is `computed`) or one over the slider's top, each read to 0.1 mm (`clearanceReadsShort`).
 */
export function sculptedBoardHeightOutOfRange(heightMm: number, range: SculptedBoardHeightRange): string | null {
  if (!Number.isFinite(heightMm)) return `is not a number (${String(heightMm)})`;
  if (range.computed && clearanceReadsShort(heightMm, range.floorMm)) return `${heightMm.toFixed(1)} mm is under the least this board needs, ${range.floorMm.toFixed(1)} mm`;
  if (clearanceReadsShort(range.maxMm, heightMm)) return `${heightMm.toFixed(1)} mm is over the slider's top, ${range.maxMm.toFixed(1)} mm`;
  return null;
}

/** The store fields the height reads. */
export interface SculptedBoardHeightFields {
  boardHeightRaiseMm: number;
  baseplateThicknessMm: number;
  flangeEnabled: boolean;
  sculptedCavityDepthMm: number;
}

/** The height the key nodes and the shell take on the shown board, mm, from the read of its least (`least`,
 * `sculptedShell.reach.ts`): 0 unless the board is on the sculpted engine (a generator board, or one the well pose
 * places in the shown mode, `sculptedShell.engine.ts`). */
export function sculptedBoardHeightOf(
  state: Partial<Pick<SculptedBoardHeightFields, 'flangeEnabled' | 'sculptedCavityDepthMm'>> & Pick<SculptedBoardHeightFields, 'baseplateThicknessMm' | 'boardHeightRaiseMm'> & SculptedEngineState,
  board: (Pick<LykillBoard, 'posedBy' | 'geometrySource' | 'assignment'> & { id: string }) | null | undefined,
  least: WelledLeastRead,
): number {
  if (!board || !isSculptedEngineBoard(state, board)) return 0;
  return resolveSculptedBoardHeightMm({
    least, raiseMm: state.boardHeightRaiseMm, baseplateThicknessMm: state.baseplateThicknessMm, flangeEnabled: state.flangeEnabled,
    cavityDepthMm: state.sculptedCavityDepthMm,
  });
}
