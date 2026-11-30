/**
 * sculptedShell.publish.ts -- what a sculpted half hands the stores and the console from a build's result, on the
 * main thread (the build runs in the worker, its side effects stay here): the left half's screw count for the
 * Attachment card, each half's own feet for the parts count and the feet's gizmo (and a foot standing where it cannot
 * for the collisions bar), a run of the shell checks (a thin wall, a cap strike) for the collisions bar, each half's solved height into the board's record, the
 * key well's reach for the least board height (and the raise a board's open load re-solves on it), which
 * build the half draws, the thumb map its last build used, and the mounting's boss failures for the collisions bar.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useGeometryStore, type CaseShown, type SculptedFootprintLoop, type SculptedWallsOutline } from '@/stores/geometryStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { settling } from '@/stores/projectStore.settling';
import { SCULPTED_ENGINE_VERSION } from './sculptedShell.engine';
import { buildFailureLine, capStrikeFailureLine, errorText, footFailureLine, setBuildFailures, thinWallFailureLine, wallsIssueFailure, withheldStageLine } from '../../validation/caseFailures';
import type { CapStrikeCheckResult, ThicknessCheckResult } from '../../shell/shellChecks';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { nearestSocketOf } from './sculptedShell.checks';
import type { CaseFailure } from '../../validation/types';
import { SculptedWorkerLostError } from './sculptedShell.workerClient';
import { keyIdsOf } from '../../validation/keyNamedError';
import type { SculptedShellOnScreen } from './sculptedShell.workerProtocol';
import { sameFootprint } from './sculptedShell.footprint';
import type { SculptedBaseplate } from '../sculptedBaseplate';
import type { ScrewCountRead } from '../../shell/shellScrews';
import type { PerimeterPoint } from '../sculptedPlate/sculptedPlate.types';
import { barWithRiseLine, seatsWaitOnFirstReport, welledHeightRangeOf, welledRaiseOnReport } from '@/stores/keyboardStore/keyboardStore.boardHeight';
import { holdFileSeatsAgain } from '@/stores/keyboardStore/selectionActions/selectionActions.boardAdjustments';
import { fileWelledHeightOf, handSetIdOf } from '@/stores/keyboardStore/keyboardStore.handSets';
import { reportKeyWellReach, type KeyWellReach } from './sculptedShell.reach';
import type { LykillWelledHalfHeight } from '@/types/lykillBoard.welledLayout';

/** A stage of a sculpted half that failed, as the bar's line: an error when the stage's job threw on the board's geometry
 * (`buildFailureLine`, carrying the keys the error names, `KeyNamedError`), withheld when its worker was lost
 * (`SculptedWorkerLostError`: it died or aborted, which says nothing of the geometry). */
export function stageFailureLine(side: 'left' | 'right', stage: string, err: unknown): CaseFailure {
  if (err instanceof SculptedWorkerLostError) return withheldStageLine(side, stage, errorText(err));
  return buildFailureLine(side, stage, errorText(err), { keyIds: keyIdsOf(err) });
}

/** A run of the shell checks on a solid of the half (`stage`: "the plate", "the full case") into the collisions bar, one
 * slot per stage: a thin wall under the print's minimum as a `thin_wall` error naming its place and the nearest socket,
 * each cap strike as a `cap_against_case` error naming the key and the depth. A result `null` is a check not run. The app
 * runs both on the export's solid only, and its lines come with the solid's failures (`solidFailuresOf`, which clears
 * them with the solid); this is the plate check's run of them, in the bar's slot channel. */
export function publishShellChecks(
  side: 'left' | 'right', stage: string, sockets: readonly SocketCriticalPoints3D[],
  checks: { thin: ThicknessCheckResult | null; capStrike: CapStrikeCheckResult | null },
): void {
  const lines: CaseFailure[] = [];
  const { thin, capStrike } = checks;
  if (thin && !thin.pass) {
    lines.push(thinWallFailureLine(side, stage, thin.fail, thin.minWallMm, thin.fail.minAt ? nearestSocketOf(sockets, thin.fail.minAt) : null));
  }
  for (const strike of capStrike?.strikes ?? []) lines.push(capStrikeFailureLine(side, stage, strike));
  setBuildFailures(side, `shellChecks|${stage}`, lines);
}

/** What the left half's screw rule placed by itself into the store for the Attachment card's count, only when it
 * changed; `null` clears it. */
export function publishLeftScrewCount(screwCount: ScrewCountRead | null): void {
  const st = useGeometryStore.getState();
  if (JSON.stringify(st.sculptedScrewCountLeft) === JSON.stringify(screwCount)) return;
  st.setGeometryData({ sculptedScrewCountLeft: screwCount });
}

/** A half's own feet into the store, and where they stand, only when they changed (the parts count and the feet's
 * gizmo read each half's); a foot standing where it cannot into the collisions bar. `null`: no baseplate. */
export function publishFeet(side: 'left' | 'right', baseplate: Pick<SculptedBaseplate, 'feet' | 'centre' | 'floorZ' | 'issues'> | null): void {
  const next = side === 'right'
    ? { feetRight: baseplate?.feet ?? null, feetFrameRight: baseplate ? { floorZ: baseplate.floorZ, centre: baseplate.centre } : null }
    : { feetLeft: baseplate?.feet ?? null, feetFrameLeft: baseplate ? { floorZ: baseplate.floorZ, centre: baseplate.centre } : null };
  setBuildFailures(side, 'feet', (baseplate?.issues ?? []).map((issue) => footFailureLine(side, issue)));
  const st = useGeometryStore.getState();
  const prev = side === 'right' ? { feetRight: st.feetRight, feetFrameRight: st.feetFrameRight } : { feetLeft: st.feetLeft, feetFrameLeft: st.feetFrameLeft };
  if (JSON.stringify(prev) === JSON.stringify(next)) return;
  st.setGeometryData(next);
}

/** A half's solved height (`SculptedShellOnScreen.height.record`) into the project's record for the board
 * (`welledHeightsByBoard`), only when it changed, merged into the record the halves read: the project's, else the one
 * the board loaded with (its file's own set's under the hand in use, `fileWelledHeightOf`: never lent), so a half's
 * write never drops the other half's stored entry. A
 * record of another engine version is written over whole. Both halves' builds read the record, so the half's next build
 * reads its own solve and the other half meets it. */
export function publishHeightRecord(boardId: string, side: 'left' | 'right', half: LykillWelledHalfHeight): void {
  const k = useKeyboardStore.getState();
  const all = k.welledHeightsByBoard;
  const { activeBoard } = useBoardStore.getState();
  const prev = all[boardId] ?? (activeBoard?.id === boardId ? fileWelledHeightOf(activeBoard, handSetIdOf(k)) : undefined);
  const halves = prev && prev.engine === SCULPTED_ENGINE_VERSION ? prev.halves : {};
  if (JSON.stringify(halves[side]) === JSON.stringify(half)) return;
  // A build's write is the app settling itself: neither the project nor the board is unsaved by it.
  settling(() => useKeyboardStore.setState({ welledHeightsByBoard: { ...all, [boardId]: { engine: SCULPTED_ENGINE_VERSION, halves: { ...halves, [side]: half } } } }));
}

/** A half's key well reach (`SculptedShellOnScreen.keyWell`) into the reach store for the least board height, and the
 * raise the board's open load re-solves or rises on it (`welledRaiseOnReport`, the rise said in the bar), written as
 * the app settling itself. `null`: a
 * half with no key, which reports nothing. */
export function publishKeyWellReach(boardId: string, side: 'left' | 'right', keyWell: KeyWellReach | null): void {
  if (!keyWell) return;
  const leastBeforeMm = welledHeightRangeOf(useKeyboardStore.getState(), boardId).defaultMm;
  const seatsWait = seatsWaitOnFirstReport(boardId);
  reportKeyWellReach(boardId, side, keyWell);
  const k = useKeyboardStore.getState();
  const raised = welledRaiseOnReport(k, boardId, side, leastBeforeMm);
  if (raised !== null && raised.raiseMm !== k.boardHeightRaiseMm) settling(() => useKeyboardStore.setState({ boardHeightRaiseMm: raised.raiseMm }));
  // A board risen to its least says so in the bar, once a load: the bar holds the last report's rise line alone.
  if (raised !== null && useBoardStore.getState().activeBoard?.id === boardId) {
    const bar = useKeyboardStore.getState().boardMetadataError;
    const next = barWithRiseLine(bar, raised);
    if (next !== bar) settling(() => useKeyboardStore.getState().setBoardMetadataError(next));
  }
  // A hand with no cached least: its part seats are held once the first report gives a least; a seat that cannot be
  // held is the bar's line.
  const { activeBoard } = useBoardStore.getState();
  if (seatsWait && activeBoard?.id === boardId) {
    // The app's own hold, not the user's edit: nothing here marks the hand's copy as edited.
    settling(() => {
      const line = holdFileSeatsAgain(useKeyboardStore.getState(), activeBoard);
      const bar = useKeyboardStore.getState().boardMetadataError;
      if (line) useKeyboardStore.getState().setBoardMetadataError(bar ? `${bar} ${line}` : line);
    });
  }
}

/** What the half shows into the store for the stage pills and the export; `null` clears it. */
export function publishShown(side: 'left' | 'right', shown: CaseShown | null): void {
  useGeometryStore.getState().setCaseShown(side, shown);
}

/** The half's plan footprint into the store, only when it changed: the drawn case's, as the worker walked it
 * (`sculptedShell.footprint.ts`); `null` with none drawn and when the half leaves. */
export function publishFootprint(side: 'left' | 'right', footprint: SculptedFootprintLoop[] | null): void {
  const key = side === 'right' ? 'sculptedFootprintRight' : 'sculptedFootprintLeft';
  if (sameFootprint(useGeometryStore.getState()[key], footprint)) return;
  useGeometryStore.setState({ [key]: footprint });
}

/** The half's walls' bottom outer loop into the store, only when it changed (the wrist rest is built from it); `null`
 * with no walls and when the half leaves. */
export function publishWallsOutline(side: 'left' | 'right', outline: SculptedWallsOutline | null): void {
  const key = side === 'right' ? 'sculptedWallsOutlineRight' : 'sculptedWallsOutlineLeft';
  if (JSON.stringify(useGeometryStore.getState()[key]) === JSON.stringify(outline)) return;
  useGeometryStore.setState({ [key]: outline, [side === 'right' ? 'caseFrontHeightRight' : 'caseFrontHeightLeft']: outline?.frontHeightMm ?? null });
}

/** The half's plate perimeter into the store (the dev API's perimeter read); `null` when the half leaves. */
export function publishPerimeter(side: 'left' | 'right', perimeter: PerimeterPoint[] | null): void {
  const key = side === 'right' ? 'sculptedPerimeterRight' : 'sculptedPerimeterLeft';
  if (useGeometryStore.getState()[key] === perimeter) return;
  useGeometryStore.setState({ [key]: perimeter });
}

/** The half's build log into the store (the dev API's `buildLog` read); `null` when the half leaves. */
export function publishBuildLog(side: 'left' | 'right', log: string[] | null): void {
  const key = side === 'right' ? 'sculptedBuildLogRight' : 'sculptedBuildLogLeft';
  if (useGeometryStore.getState()[key] === log) return;
  useGeometryStore.setState({ [key]: log });
}

/** What a complete build hands on: its skipped bosses, a wall with no free place for a screw and a count under the
 * half's minimum to the console and the collisions bar, its feet to the store for the parts count, and
 * on the left half its screw count for the Attachment card. */
export function reportMounting(side: 'left' | 'right', built: SculptedShellOnScreen): void {
  const lines: { message: string; partId?: string }[] = [];
  built.bosses?.skipped.forEach((b) => {
    console.warn(`sculpted shell (${side}): the boss at (${b.x.toFixed(1)}, ${b.y.toFixed(1)}) was skipped: ${b.why}`);
    lines.push({ message: `baseplate screw at (${b.x.toFixed(1)}, ${b.y.toFixed(1)}) skipped -- ${b.why}`, ...(b.partId ? { partId: b.partId } : {}) });
  });
  if (built.bosses?.noFreeWall) {
    const line = 'the parts\' boxes and cuts take the whole wall: no baseplate screw has free wall';
    console.warn(`sculpted shell (${side}): ${line}`);
    lines.push({ message: line });
  }
  if (built.bosses && built.bosses.bosses.length < built.bosses.minCount) {
    const line = `${built.bosses.bosses.length} baseplate screws, under the ${built.bosses.minCount} the screw rule gave`;
    console.warn(`sculpted shell (${side}): ${line}`);
    lines.push({ message: line });
  }
  setBuildFailures(side, 'bosses', lines.map((line) => wallsIssueFailure(side, line.message, line.partId)));
  if (side === 'left') publishLeftScrewCount(built.bosses?.screwCount ?? null);
  publishFeet(side, built.baseplate);
}
