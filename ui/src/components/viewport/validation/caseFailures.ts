/**
 * caseFailures.ts -- a half's export solid's failures as the collisions bar's own kinds.
 * The bar is the one place the app tells the user a board is wrong, so what an export solid's tripwire finds (a flat
 * plate's, a sculpted case's) and the sculpted baseplate's fit is read here, once. `publishCaseFailures` hands the
 * lines to the store, `useViewportValidation` merges them into the report.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useGeometryStore } from '@/stores/geometryStore';
import { appendLog } from '@/stores/logStore';
import { wristRestLabel } from '../CaseMeshRenderer/WristRestMesh.label';
import type { CapStrike, ExportShellChecks, ThicknessTier, TopologyCheckResult } from '../shell/shellChecks';
import type { SculptedBaseplateVerdict } from '../sculpted/sculptedBaseplate';
import { halfName } from './halfName';
import type { CaseFailure, CautionFigure, LineFix } from './types';

/** A defect the walls were built with, as the bar's own line (the walls stage's report); `partId` the part instance an
 * issue about a part's box names, so a click on the line selects it; `keyIds` the keys the issue names, which the line
 * links and lights; `figure` the figure the issue measures, which an acceptance of the line holds it at. */
export function wallsIssueFailure(side: 'left' | 'right', issue: string, partId?: string, keyIds: string[] = [], figure?: CautionFigure, fix?: LineFix): CaseFailure {
  return { kind: 'walls_issue', message: `${halfName(side)}: walls: ${issue}`, keyIds, ...(partId ? { partId } : {}), ...(figure ? { figure } : {}), ...(fix ? { fix } : {}) };
}

/** The walls stage's report of a half (`SculptedCoarseShell.walls`) as it reaches the bar: `issues` line for line with
 * `issuePartIds`, `issueKeyIds` and `issueFigures`, the part instance and the keys each names and the figure it measures,
 * and `issueErrors`, true for an issue that is an error (the walls drawn but no solid there). */
export interface WallsReport {
  built: boolean;
  issues: readonly string[];
  issuePartIds?: readonly (string | null)[];
  issueKeyIds?: readonly (readonly string[])[];
  issueFigures?: readonly (CautionFigure | null)[];
  issueFixes?: readonly (LineFix | null)[];
  issueErrors?: readonly boolean[];
}

/** The bar's lines of a walls report, none for a half with none: a defect the walls were built with is a `walls_issue`
 * each, with the part and the keys it names, and one that leaves the walls no solid (`issueErrors`) a `broken_solid`,
 * which stops an export; walls that could not be built are one `walls_failed` line whose prose is every issue (the
 * plate's included), so it carries every key those issues name. */
export function wallsReportFailures(side: 'left' | 'right', walls: WallsReport | null): CaseFailure[] {
  if (!walls || walls.issues.length === 0) return [];
  if (walls.built) {
    return walls.issues.map((issue, i) => {
      const line = wallsIssueFailure(
        side, issue, walls.issuePartIds?.[i] ?? undefined, [...(walls.issueKeyIds?.[i] ?? [])], walls.issueFigures?.[i] ?? undefined, walls.issueFixes?.[i] ?? undefined,
      );
      return walls.issueErrors?.[i] ? { ...line, kind: 'broken_solid' as const } : line;
    });
  }
  return [wallsFailedLine(side, walls.issues.join('; '), { keyIds: [...new Set((walls.issueKeyIds ?? []).flat())] })];
}

/** The bodies an engine's words name, which the line carries in its fields so the bar links and lights them: the keys by
 * id and the one part instance. A line whose words name none passes none. */
export interface NamedBodies {
  keyIds?: readonly string[];
  partId?: string;
}

/** The fields of a line for the bodies its prose names. */
function bodyFields(bodies: NamedBodies | undefined): Pick<CaseFailure, 'keyIds' | 'partId'> {
  return { keyIds: [...(bodies?.keyIds ?? [])], ...(bodies?.partId ? { partId: bodies.partId } : {}) };
}

/** The topology check's failure (its components, its genus against the expected count) as the bar's own kind, one line
 * per issue; none when it passes. */
function topologyFailuresOf(side: 'left' | 'right', topology: TopologyCheckResult): CaseFailure[] {
  if (topology.pass) return [];
  const messages = topology.issues.length > 0 ? topology.issues.map((i) => i.message) : ['the solid is not a valid closed body'];
  return messages.map((message) => ({ kind: 'broken_solid' as const, message: `${halfName(side)}: ${message}`, keyIds: [] }));
}

/** The baseplate's failed fit as the bar's own kind, one line per issue; none when it passes or is not checked. */
function baseplateFailuresOf(side: 'left' | 'right', baseplate: SculptedBaseplateVerdict | null): CaseFailure[] {
  if (!baseplate || baseplate.pass) return [];
  return baseplate.issues.map((issue) => ({ kind: 'baseplate_fit' as const, message: `${halfName(side)}: baseplate: ${issue}`, keyIds: [] }));
}

/** The thin wall and the cap strikes the welled export read of its solid (`stage`: "the full case"), one line each: a thin
 * wall under the print's minimum as a `thin_wall` naming its place and the nearest socket, each cap strike as a
 * `cap_against_case` naming the key and the depth; none when it passes. The sampler reads the wall against the minimum
 * as the bar reads a clearance (`clearanceReadsShort`, to 0.1 mm), and fails a solid it took no sample on. */
function shellCheckFailuresOf(side: 'left' | 'right', stage: string, checks: ExportShellChecks): CaseFailure[] {
  const { thin, thinNearest, capStrike } = checks;
  return [
    ...(thin.pass ? [] : [thinWallFailureLine(side, stage, thin.fail, thin.minWallMm, thinNearest)]),
    ...capStrike.strikes.map((strike) => capStrikeFailureLine(side, stage, strike)),
  ];
}

/** The failures of a half's export solid, one line each, the half named: the tripwire, the baseplate's fit and, for the
 * welled case, the thin wall and the cap strikes (a flat plate has none of the last two). */
export function solidFailuresOf(
  side: 'left' | 'right', tripwire: TopologyCheckResult, baseplate: SculptedBaseplateVerdict | null, checks: ExportShellChecks | null = null,
): CaseFailure[] {
  return [...topologyFailuresOf(side, tripwire), ...baseplateFailuresOf(side, baseplate), ...(checks ? shellCheckFailuresOf(side, 'the full case', checks) : [])];
}

/** Who publishes a half's failures: the export solid's tripwire (`case`), a case part that failed its checks and is
 * withheld (`withheld`), a stage that failed to build (`build`, `setBuildFailures`), the flat walls as they print
 * (`finalWalls`). Each writes over only its own lines. */
export type CaseFailureSource = 'case' | 'withheld' | 'build' | 'finalWalls';

const channels = new Map<string, CaseFailure[]>();

/** The half's case failures into the store for the collisions bar, only when they changed; `[]` clears them. */
export function publishCaseFailures(side: 'left' | 'right', failures: CaseFailure[], source: CaseFailureSource = 'case'): void {
  channels.set(`${side}|${source}`, failures);
  const lines = (from: CaseFailureSource): CaseFailure[] => channels.get(`${side}|${from}`) ?? [];
  const caseLines = lines('case');
  // A build line the export solid's tripwire already carries is listed once.
  const build = lines('build').filter((b) => !caseLines.some((c) => c.kind === b.kind && c.message === b.message));
  const merged = [...caseLines, ...lines('finalWalls'), ...lines('withheld'), ...build];
  const key = side === 'right' ? 'caseFailuresRight' : 'caseFailuresLeft';
  if (JSON.stringify(useGeometryStore.getState()[key]) === JSON.stringify(merged)) return;
  useGeometryStore.setState({ [key]: merged });
}

const buildSlots = new Map<string, CaseFailure[]>();

/** The text of a thrown value, for a line the bar shows. */
export const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** What in a thrown text is code, not words: a URL, a source file, a call. */
const CODE_IN_TEXT = /:\/\/|\.(?:ts|tsx|js|jsx|mjs)\b|\w\(\)/;

/**
 * The words of a thrown error for the bar: its message alone. The class prefix (`Error:`) and every stack frame after
 * the message are cut, whitespace is closed up, and a message that still carries code (a URL, a file, a call) is
 * dropped to `null`: the line then says only that the part failed to build, and the message goes whole to the log
 * (once for each message), so the cause is never lost.
 */
export function plainReason(text: string): string | null {
  const lines = text.split('\n');
  const frame = lines.findIndex((line) => /^\s*at\s/.test(line));
  const words = (frame < 0 ? lines : lines.slice(0, frame)).join(' ').replace(/^\s*(?:\w*Error:\s*)+/, '').replace(/\s+/g, ' ').trim().replace(/[.;:,\s]+$/, '');
  if (words !== '' && CODE_IN_TEXT.test(words)) {
    logCauseOnce(words);
    return null;
  }
  return words === '' ? null : words;
}

/** The causes already written to the log, so a line rebuilt on every change writes its cause once. */
const loggedCauses = new Set<string>();

/** Writes a cause the bar's line leaves out (it names code) to the log, an error entry, once. */
function logCauseOnce(words: string): void {
  if (loggedCauses.has(words)) return;
  loggedCauses.add(words);
  appendLog({ level: 'error', source: 'app', message: `A build failure's cause, left out of the bar's line because it names code: ${words}` });
}

/** The words after a failure's subject: the engine's plain reason behind a colon, nothing when it gave none. */
export function reasonSuffix(reason: string | null): string {
  return reason === null ? '' : `: ${reason}`;
}

/** The line every stage that failed to build is worded by: the half, the stage, and the reason when it is plain. */
function failedToBuildMessage(side: 'left' | 'right', stage: string, reason: string | null): string {
  return `${halfName(side)}: ${stage} failed to build${reasonSuffix(reason)}`;
}

/** A stage of the half that threw on the board's own geometry (the case frame, the plate, the baseplate), as the bar's
 * `build_failed` line: an error, counted as one and blocking the export; the half and the stage named, with the engine's
 * own words when they are plain. What to do is the half's, not a component's. Walls that failed to build are
 * `wallsFailedLine`; a stage that could not run for want of a model or a worker is `withheldStageLine`. `bodies` are the
 * bodies the stage's words name where the stage knows them (the plate's refusal of a key off the plane); an error
 * thrown from inside an engine hands none. */
export function buildFailureLine(side: 'left' | 'right', stage: string, message: string, bodies?: NamedBodies): CaseFailure {
  const reason = plainReason(message);
  return {
    kind: 'build_failed',
    message: failedToBuildMessage(side, stage, reason),
    ...bodyFields(reason === null ? undefined : bodies),
  };
}

/** A stage of the half that could not run for want of what the board's geometry does not give: a model file that does not
 * load or cannot be read, a worker that died. The bar's `component_withheld` line (an error, counted, blocking the
 * export), the half and the stage named, with the cause's own words when they are plain. Its words name a model file or a
 * worker, never a key or a part, so it carries no body. */
export function withheldStageLine(side: 'left' | 'right', stage: string, message: string): CaseFailure {
  const reason = plainReason(message);
  return {
    kind: 'component_withheld',
    message: failedToBuildMessage(side, stage, reason),
    keyIds: [],
    recommendation: 'This half\'s case is not built: move the key or part named above.',
  };
}

/** The half's walls that failed to build, as the bar's `walls_failed` line: an error, counted as one (the half's plate is
 * drawn alone and nothing of the case can be exported), the half named, with the walls' own words when they are plain.
 * `bodies` are the ones those words name (`wallsReportFailures`). */
export function wallsFailedLine(side: 'left' | 'right', message: string, bodies?: NamedBodies): CaseFailure {
  const reason = plainReason(message);
  return {
    kind: 'walls_failed',
    message: failedToBuildMessage(side, 'the walls', reason),
    ...bodyFields(reason === null ? undefined : bodies),
  };
}

/** A thin wall the sampler read (`checkThickness`, its FAIL tier), as the bar's `thin_wall` line: an error, counted and
 * blocking the export. `stage` names the solid it was read on ("the plate", "the full case"), the place is the sampler's
 * (the build frame, mm), and the nearest socket, with its distance, is named and lit. A solid the sampler took no
 * sample on (`minAt` null) is said so: its walls were not read. */
export function thinWallFailureLine(
  side: 'left' | 'right', stage: string, tier: ThicknessTier, minWallMm: number, nearest: { keyId: string; distanceMm: number } | null,
): CaseFailure {
  if (!tier.minAt) {
    return { kind: 'thin_wall', message: `${halfName(side)}: ${stage}: the thin-wall check took no sample: its walls were not read`, keyIds: [] };
  }
  const place = `at (${tier.minAt.map((v) => v.toFixed(1)).join(', ')})`;
  const near = nearest ? `, nearest socket ${nearest.keyId} (${nearest.distanceMm.toFixed(1)} mm)` : '';
  return {
    kind: 'thin_wall',
    message: `${halfName(side)}: ${stage}: a wall ${tier.minMm.toFixed(3)} mm thick ${place}, under the ${minWallMm.toFixed(2)} mm that prints${near}`,
    keyIds: nearest ? [nearest.keyId] : [],
  };
}

/** A key whose cap strikes the case at full press (`checkCapStrikes`), as the bar's `cap_against_case` line: an error,
 * counted and blocking the export, the key named and lit, the depth in the line and on the card. */
export function capStrikeFailureLine(side: 'left' | 'right', stage: string, strike: Pick<CapStrike, 'keyId' | 'depthMm'>): CaseFailure {
  return {
    kind: 'cap_against_case',
    message: `${halfName(side)}: ${stage}: ${strike.keyId} strikes the case ${strike.depthMm.toFixed(2)} mm`,
    keyIds: [strike.keyId],
    depthMm: strike.depthMm,
  };
}

/** The end walls of a wrist rest too low to hold a weight bar, which is not cut there, as the bar's
 * `weight_pocket_omitted` line, the half named. */
export function weightPocketOmittedLine(side: 'left' | 'right', corners: readonly string[]): CaseFailure {
  return { kind: 'weight_pocket_omitted', message: `${wristRestLabel(side)}: no room for the ${corners.join(' and ')} weight bar${corners.length > 1 ? 's' : ''}; not cut`, keyIds: [] };
}

/** A half's faceplate test fit that could not be finished (`makeSculptedFaceplate`'s reason), as the bar's
 * `faceplate_unfinished` line, the half named. */
export function faceplateUnfinishedLine(side: 'left' | 'right', reason: string): CaseFailure {
  return { kind: 'faceplate_unfinished', message: `${halfName(side)}: faceplate test fit not written: ${reason}`, keyIds: [] };
}

/** A foot standing where it cannot (`feetIssuesOf`), as the bar's `foot_blocked` line, the half named. Its words name
 * bumpons, a mount leg and the baseplate's holes, none of them a key or a part, so it carries no body. */
export function footFailureLine(side: 'left' | 'right', issue: string): CaseFailure {
  return { kind: 'foot_blocked', message: `${halfName(side)}: baseplate: ${issue}`, keyIds: [] };
}

/** A Cutter's hole that cuts nothing (`holes/holes.issues.ts`), as the bar's `hole_uncut` line, the half named. A hole is
 * no key or part, and a plate or base hole's words name only it. A wall hole that stands in a keep-out (a part's box or
 * band or sleeve) carries that part instance in `partId`, so the line lights it and a click on the line selects it; a
 * keep-out that is no part's (another hole) passes none. A Cutter hole's line carries the hole's id in `holeId`. */
export function holeFailureLine(side: 'left' | 'right', issue: string, partId?: string, holeId?: string): CaseFailure {
  return { kind: 'hole_uncut', message: `${halfName(side)}: ${issue}`, keyIds: [], ...(partId ? { partId } : {}), ...(holeId ? { holeId } : {}) };
}

/** One build slot of a half (the walls, the finish, a socket's asset) into the bar: `[]` clears it. Slots are the
 * caller's own names; each writes over only itself. */
export function setBuildFailures(side: 'left' | 'right', slot: string, failures: CaseFailure[]): void {
  const key = `${side}|${slot}`;
  if (failures.length === 0 && !buildSlots.has(key)) return;
  if (failures.length === 0) buildSlots.delete(key); else buildSlots.set(key, failures);
  const all = [...buildSlots.entries()].filter(([k]) => k.startsWith(`${side}|`)).flatMap(([, v]) => v);
  publishCaseFailures(side, all, 'build');
}

/** Every build slot of the half cleared (the half left the viewport). */
export function clearBuildFailures(side: 'left' | 'right'): void {
  for (const key of [...buildSlots.keys()]) if (key.startsWith(`${side}|`)) buildSlots.delete(key);
  publishCaseFailures(side, [], 'build');
}
