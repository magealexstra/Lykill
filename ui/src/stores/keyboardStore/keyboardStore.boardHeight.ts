/**
 * keyboardStore.boardHeight -- the board's height as its file holds it, one field per engine: the sculpted engine's
 * Board Height (store `boardHeightRaiseMm`, file: the hand's own set's `boardHeight`, a cache never lent to another
 * hand) and the flat engine's Plate Z Offset (store `plateZDelta`, file `flat.boardHeight`, the board's own).
 *
 * THE LEAST IS COMPUTED, THE RAISE IS STORED. The least height a board needs is computed live: on the sculpted engine the
 * range's `defaultMm` (`sculptedShell.height.ts`), on the flat engine the canonical socket collar Z at the board's own
 * datum (`resolveSwitchSocketSharedDatumZ`, with the PCB stack on a PCB-tier board, so the session's mode never reads
 * as a change of the computation). The slider's raise is an offset over it. A Save writes each engine's raise with the
 * least it stands on (`boardHeightsToSave`): the welled least whenever one is computed, a raise of 0 with it, so the
 * next open stands on it at once; a flat raise of 0 is not written, and such a board takes the computed least.
 *
 * THE CACHED LEAST IS THE RAISE'S STAMP. The welled least is read from the key well's reach, which a half's build
 * reports after its plate stage (`sculptedShell.reach.ts`), so a board opens before it is known: it opens on the least
 * its file cached, with the file's raise over it, and draws at its saved height (`boardHeightsOnLoad` opens the load).
 * Each report while the load is open computes the least again (`welledRaiseOnReport`). Where the height the board was
 * saved at (least plus raise) reads under the least it needs now, to 0.1 mm, THE BOARD RISES TO THE LEAST: a board is
 * never held at a height that breaks it, and the bar names the rise and its cause (`barWithRiseLine`); a Save then
 * writes the least with no raise. Else, where the least differs from the cache (the computation changed), the raise is
 * re-solved so the saved height holds, a log line where the least moved by a reading and stands under the saved height.
 * The flat least is computed at the load itself, and its raise re-solved there. A height a user's move leaves under the
 * least or past the slider's range is kept as it is and named in the bar for as long as it stands
 * (`shownBoardHeightProblem`), never held.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import type { CaseFailure } from '@/components/viewport/validation/types';
import { isPcbTierBoard } from '@/data/boardLoader';
import { resolveSwitchSocketSharedDatumZ } from '@/components/viewport/shell/socketSolid/socketSolid.criticalPoints';
import { clearanceReadsOff, clearanceReadsShort } from '@/components/viewport/validation/clearanceReading';
import {
  sculptedBoardHeightOutOfRange, sculptedBoardHeightRange, type SculptedBoardHeightRange,
} from '@/components/viewport/sculpted/sculptedShell/sculptedShell.height';
import { isSculptedEngineBoard, type SculptedEngineState } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import {
  advanceBoardLoad, closeBoardLoad, openBoardLoad, reportedLeastOf, openLoadOf, welledLeastOf, type WelledLeastRead,
} from '@/components/viewport/sculpted/sculptedShell/sculptedShell.reach';
import { appendLog } from '@/stores/logStore';
import { cannotHoldLine, logMovesResolved } from './keyboardStore.savedMoveStamp';
import { handSetCachesOf, handSetIdOf } from './keyboardStore.handSets';
import type { KeyboardState } from './types';

/** One engine's height in the board file: the least it was saved on (the stamp) and the raise over it, mm. */
export interface BoardHeightStamp {
  leastMm: number;
  raiseMm: number;
}

/** The flat Plate Z Offset slider's range, mm. */
export const PLATE_Z_OFFSET_RANGE_MM = { min: -2, max: 2 } as const;

/** The moves' names, as the log and the bar name them. */
const BOARD_HEIGHT_MOVE = 'Board Height';
const PLATE_Z_OFFSET_MOVE = 'Plate Z Offset';

/** A cached least this close to the one computed is the same least, mm: float noise, not a change of computation. */
const SAME_LEAST_MM = 1e-6;

/** The store fields the heights read. */
type HeightState = Pick<KeyboardState, 'switchType' | 'baseplateThicknessMm' | 'flangeEnabled' | 'sculptedCavityDepthMm' | 'boardHeightRaiseMm' | 'plateZDelta'>;

/** The sculpted engine's height range of board `boardId` at the store's settings (`sculptedBoardHeightRange`), on the
 * read of its least now (`least`; absent: `welledLeastOf`). */
export function welledHeightRangeOf(state: HeightState, boardId: string, least: WelledLeastRead = welledLeastOf(boardId)): SculptedBoardHeightRange {
  return sculptedBoardHeightRange({
    least, baseplateThicknessMm: state.baseplateThicknessMm, flangeEnabled: state.flangeEnabled, cavityDepthMm: state.sculptedCavityDepthMm,
  });
}

/** The flat engine's least: the canonical socket collar Z at the board's own datum (the PCB stack on a PCB-tier board). */
export function flatLeastMm(state: HeightState, boardId: string): number {
  return resolveSwitchSocketSharedDatumZ(isPcbTierBoard(boardId), state.switchType);
}

/** A saved raise over the least computed now: as saved where the cached least is the one computed, else re-solved so the
 * saved height (cached least plus raise) holds. No saved height: no raise. */
function raiseOnLoad(saved: BoardHeightStamp | undefined, leastNowMm: number): { raiseMm: number; resolved: boolean } {
  if (saved === undefined) return { raiseMm: 0, resolved: false };
  if (Math.abs(saved.leastMm - leastNowMm) < SAME_LEAST_MM) return { raiseMm: saved.raiseMm, resolved: false };
  return { raiseMm: Math.round((saved.leastMm + saved.raiseMm - leastNowMm) * 1e6) / 1e6, resolved: true };
}

/**
 * The welled raise board `board` opens with under the hand in use: its active set's cached height (the hand's own set's,
 * never lent: `handSetCachesOf`) as saved, on the least it cached, and the load opened on that stamp (`openBoardLoad`):
 * the halves' reports re-solve it (`welledRaiseOnReport`). A hand with no cache of its own opens on no raise, the load
 * open with no stamp: the board stands on the least its build computes. A board change and a hand change with no
 * working copy of the hand's (`keyboardStore.handSetCopies.ts`) both open it here.
 */
export function welledRaiseOnLoad(state: Pick<KeyboardState, 'skraId'>, board: LykillBoard): number {
  const welledStamp = handSetCachesOf(board, handSetIdOf(state)).boardHeight ?? null;
  const welledRaiseMm = welledStamp?.raiseMm ?? 0;
  openBoardLoad(board.id, welledStamp, welledRaiseMm);
  return welledRaiseMm;
}

/**
 * The raises board `board` opens with, from its file, for `state` as the board opens (its switch, its case and its hand
 * already written). Welled: `welledRaiseOnLoad`. Flat: the saved raise (the board's own, hand-free), re-solved where
 * its cached least differs from the one computed now, with the re-solve in the log (`logMovesResolved`). A height the
 * re-solve cannot stand at is kept; the bar names it.
 */
export function boardHeightsOnLoad(state: HeightState & Pick<KeyboardState, 'skraId'>, board: LykillBoard): Pick<KeyboardState, 'boardHeightRaiseMm' | 'plateZDelta'> {
  const welledRaiseMm = welledRaiseOnLoad(state, board);
  const flat = raiseOnLoad(board.flat?.boardHeight, flatLeastMm(state, board.id));
  if (flat.resolved) logMovesResolved(board.id, [PLATE_Z_OFFSET_MOVE]);
  return { boardHeightRaiseMm: welledRaiseMm, plateZDelta: flat.raiseMm };
}

/** What a report of a reach did to the open load's welled raise (`welledRaiseOnReport`). */
export interface WelledRaiseReport {
  /** The raise the board stands on now, mm. */
  raiseMm: number;
  /** The bar's line of the rise to the least, or null where the board did not rise. */
  riseLine: string | null;
  /** The rise's line an earlier report of the same load wrote, which the bar gives up for `riseLine` (null: none). */
  previousRiseLine: string | null;
}

/** The raise, mm, rounded as a re-solve rounds it, so a height read back gives the same figure. */
const raiseRounded = (mm: number): number => Math.round(mm * 1e6) / 1e6;

/**
 * The welled raise after half `side` of board `boardId` reported a reach (`sculptedShell.reach.ts`), or `null` where the
 * raise stands as it is: no load of the board open, or a raise the user moved since the load wrote it (that closes the
 * load). The height the board opened to stand at (with the file's stamp, the saved height; with none, the least
 * computed now plus the raise) is read against the least the board needs now (the range's floor), to 0.1 mm:
 *   - under it, the board rises to it, the raise over the least written so the height is the floor (0 at the walls'
 *     default cavity), and the rise is the bar's line, naming the cause;
 *   - else, with the stamp, the saved raise is re-solved over the least computed now so the saved height holds, a log
 *     line once a load where the least moved by a reading and stands under the saved height (a least equal to it, to
 *     0.1 mm, says nothing); with none, the raise as it is, and a log line once a load where the board moved for the
 *     least computed (`leastBeforeMm`: the least it stood on before the report).
 */
export function welledRaiseOnReport(state: HeightState, boardId: string, side: 'left' | 'right', leastBeforeMm: number): WelledRaiseReport | null {
  const load = openLoadOf(boardId);
  const reported = reportedLeastOf(boardId);
  if (!load || !reported) return null;
  if (state.boardHeightRaiseMm !== load.raiseMm) {
    closeBoardLoad();
    return null;
  }
  const range = welledHeightRangeOf(state, boardId, reported);
  const leastMm = range.defaultMm;
  const openedAtMm = load.stamp ? load.stamp.leastMm + load.stamp.raiseMm : leastMm + state.boardHeightRaiseMm;
  let raiseMm = state.boardHeightRaiseMm;
  let logged = load.logged;
  let riseLine: string | null = null;
  if (clearanceReadsShort(openedAtMm, range.floorMm)) {
    raiseMm = raiseRounded(range.floorMm - leastMm);
    const cause = !load.stamp ? 'it opened under it'
      : clearanceReadsShort(load.stamp.leastMm, leastMm) ? 'the keys\' keep-out reaches deeper under the plate than when it was saved'
        : 'it was saved under it';
    riseLine = `${BOARD_HEIGHT_MOVE} rose from ${openedAtMm.toFixed(1)} mm to ${range.floorMm.toFixed(1)} mm, the least this board needs: ${cause}.`;
  } else if (load.stamp) {
    raiseMm = raiseOnLoad(load.stamp, leastMm).raiseMm;
    if (!logged && clearanceReadsOff(load.stamp.leastMm, leastMm) && clearanceReadsShort(range.floorMm, openedAtMm)) {
      logMovesResolved(boardId, [BOARD_HEIGHT_MOVE]);
      logged = true;
    }
  } else if (!logged && Math.abs(leastMm - leastBeforeMm) >= SAME_LEAST_MM) {
    appendLog({
      level: 'note', source: 'engine', boardId,
      message: `Its file caches no least ${BOARD_HEIGHT_MOVE}; it stood on ${leastBeforeMm.toFixed(2)} mm until its plate gave the least, ${leastMm.toFixed(2)} mm (${__LYKILL_SITE__ ? 'an export caches it' : 'a Save caches it'}).`,
    });
    logged = true;
  }
  advanceBoardLoad(boardId, side, raiseMm, logged, riseLine);
  return { raiseMm, riseLine, previousRiseLine: load.riseLine };
}

/**
 * The bar's load line (`boardMetadataError`, `bar`: as it stands) with a report's rise said once: the line an earlier
 * report of the load wrote taken out, and the report's own (if any) put in its place, else after the rest.
 */
export function barWithRiseLine(bar: string | null, report: Pick<WelledRaiseReport, 'riseLine' | 'previousRiseLine'>): string | null {
  const { riseLine, previousRiseLine } = report;
  if (riseLine === previousRiseLine) return bar;
  const rest = bar ?? '';
  if (previousRiseLine && rest.includes(previousRiseLine)) {
    const next = rest.replace(previousRiseLine, riseLine ?? '').replace(/\s{2,}/g, ' ').trim();
    return next === '' ? null : next;
  }
  if (riseLine === null) return bar;
  return rest === '' ? riseLine : `${rest} ${riseLine}`;
}

/**
 * THE SEATS' HOLD AT THE FIRST REPORT: true when a report of board `boardId` lands on a load opened with no cached
 * least (a hand with no cache of its own) and no half has reported yet, so the part seats, whose anchor waits on a
 * least, are held now (`holdFileSeatsAgain`). Read before the report advances the load.
 */
export function seatsWaitOnFirstReport(boardId: string): boolean {
  const load = openLoadOf(boardId);
  return load !== null && load.stamp === null && load.reported.length === 0;
}

/** The heights a Save of board `boardId` writes. Welled: the least it stands on now with the raise over it, whenever that
 * least is computed (a raise of 0 too: the file's cache of the least), else where it raises or the file stamped it.
 * Flat: the raise with the least computed now, where it raises. */
export function boardHeightsToSave(state: HeightState, boardId: string): { welled?: BoardHeightStamp; flat?: BoardHeightStamp } {
  const range = welledHeightRangeOf(state, boardId);
  const welled = range.computed || state.boardHeightRaiseMm !== 0 || openLoadOf(boardId)?.stamp;
  return {
    ...(welled ? { welled: { leastMm: range.defaultMm, raiseMm: state.boardHeightRaiseMm } } : {}),
    ...(state.plateZDelta !== 0 ? { flat: { leastMm: flatLeastMm(state, boardId), raiseMm: state.plateZDelta } } : {}),
  };
}

/** The shown engine's height that cannot stand: the move's name and why (the figure against what it passes). */
export interface BoardHeightProblem {
  move: string;
  why: string;
}

/** Why the Plate Z Offset `offsetMm` is outside the slider's range, read to 0.1 mm, or null. */
function plateZOffsetOutOfRange(offsetMm: number): string | null {
  const { min, max } = PLATE_Z_OFFSET_RANGE_MM;
  if (!Number.isFinite(offsetMm)) return `is not a number (${String(offsetMm)})`;
  if (clearanceReadsShort(offsetMm, min)) return `${offsetMm.toFixed(2)} mm is under the slider's least, ${min.toFixed(2)} mm`;
  if (clearanceReadsShort(max, offsetMm)) return `${offsetMm.toFixed(2)} mm is over the slider's top, ${max.toFixed(2)} mm`;
  return null;
}

/**
 * The shown board's height that cannot stand, or null: on the sculpted engine the Board Height under the least the board
 * needs or over the slider's top (`sculptedBoardHeightOutOfRange`), on the flat engine the Plate Z Offset past its
 * slider's range. The height is built as it stands all the same.
 */
export function shownBoardHeightProblem(
  state: HeightState & SculptedEngineState,
  board: (Pick<LykillBoard, 'id' | 'posedBy' | 'geometrySource' | 'assignment'>) | null | undefined,
  least: WelledLeastRead,
): BoardHeightProblem | null {
  if (!board) return null;
  if (isSculptedEngineBoard(state, board)) {
    const range = welledHeightRangeOf(state, board.id, least);
    const why = sculptedBoardHeightOutOfRange(range.defaultMm + state.boardHeightRaiseMm, range);
    return why === null ? null : { move: BOARD_HEIGHT_MOVE, why };
  }
  const why = plateZOffsetOutOfRange(state.plateZDelta);
  return why === null ? null : { move: PLATE_Z_OFFSET_MOVE, why };
}

/** The bar's line of a height that cannot stand (`cannotHoldLine`: the board's, no half), none where it can. */
export function boardHeightFailures(problem: BoardHeightProblem | null): CaseFailure[] {
  return problem === null ? [] : [cannotHoldLine(problem.move, problem.why)];
}
