/**
 * plateCheck.barLines.ts -- a welled half's build lines into the collisions bar's store channels, through the slots and
 * the line makers the app's engine writes them with, and read back as the bar reads them: so plate:check's collisions
 * line counts what the bar counts.
 *
 * The slots, as the app fills them: the case frame that threw (`sculptedShell.hook.ts`, `stageFailureLine`), the walls'
 * report of the frame (the same hook: `walls_failed` when they were not built, a `walls_issue` each when they were), the
 * parts set in the faceplate (`mountToWall.hook.ts`: `part_failed` for a part left out, else `faceplate_misfit`), and on
 * a complete build the mounting (`reportMounting`: the bosses and the feet) and the parts on the walls
 * (`publishPartMounts`); the export solid's tripwire and baseplate fit go to the case channel (`solidFailuresOf`). The
 * bar hides a part on a wall's lines below Hardware (`useViewportValidation`), and so does the read here.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useGeometryStore } from '@/stores/geometryStore';
import { clearBuildFailures, publishCaseFailures, setBuildFailures, solidFailuresOf, wallsReportFailures } from '@/components/viewport/validation/caseFailures';
import { isHardwareStageKind, type CaseFailure } from '@/components/viewport/validation/types';
import { stageFailureLine, reportMounting } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.publish';
import { publishPartMounts } from '@/components/viewport/mountToWall/mountToWall.hook';
import type { FaceplatePart } from '@/components/viewport/mountToWall/mountToWall.faceplate';
import type { TopologyCheckResult } from '@/components/viewport/shell/shellChecks';
import type { SculptedBaseplateVerdict } from '@/components/viewport/sculpted/sculptedBaseplate';
import type { SculptedCoarseShell } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.buildTypes';

/** The half's lines cleared from every channel, before it is built. */
export function clearHalfBarLines(side: 'left' | 'right'): void {
  clearBuildFailures(side);
  publishCaseFailures(side, [], 'case');
}

/** The parts set in the faceplate, as the engine's faceplate hook writes them. */
export function publishFaceplateBarLines(side: 'left' | 'right', faceplate: readonly FaceplatePart[]): void {
  setBuildFailures(side, 'faceplateParts', faceplate.flatMap((fp) => (fp.failure
    ? [{ kind: fp.leftOut ? 'part_failed' as const : 'faceplate_misfit' as const, message: fp.failure, keyIds: fp.failureBodies }]
    : [])));
}

/** A built half's lines: the walls' report, and on a complete build the mounting and the parts on the walls. */
export function publishBuiltBarLines(side: 'left' | 'right', coarse: SculptedCoarseShell): void {
  const walls = coarse.walls;
  setBuildFailures(side, 'walls', wallsReportFailures(side, walls));
  if (!coarse.complete) return;
  reportMounting(side, { ...coarse, footprint: [] });
  publishPartMounts(side, coarse.mounts, coarse.partsWalls);
}

/** The case frame that threw, as the engine's frame job names it. */
export function publishFrameBarLine(side: 'left' | 'right', err: unknown): void {
  setBuildFailures(side, 'frame', [stageFailureLine(side, 'the case frame', err)]);
}

/** The export solid's own readings, into the case channel. */
export function publishExportBarLines(side: 'left' | 'right', tripwire: TopologyCheckResult, baseplate: SculptedBaseplateVerdict | null): void {
  publishCaseFailures(side, solidFailuresOf(side, tripwire, baseplate));
}

/** The half's lines as the bar takes them from the store: a part on a wall's lines only at Hardware. */
export function halfBarLines(side: 'left' | 'right', atHardware: boolean): CaseFailure[] {
  const lines = useGeometryStore.getState()[side === 'right' ? 'caseFailuresRight' : 'caseFailuresLeft'];
  return atHardware ? lines : lines.filter((f) => !isHardwareStageKind(f.kind));
}
