/**
 * plateCheck.ergonomic.ts -- `plate:check --ergonomic`: a half as the app's viewport poses it under the
 * ergonomics, for any board, and the collisions bar's key pairs for it; with both halves, the bar's cards over the two
 * (`barCardsLines`).
 *
 * The pose is the app's own store, driven headless through its own actions, in the order the app's controls take
 * them: the board (`useBoardStore.loadBoardFile`, `setActiveBoardId` and its board facts), the switches `--without`
 * names deleted (`removeScopeMembers`, the app's own delete), Ergonomic mode (`setErgonomicMode`), the hand
 * (`setHandSizePreset`), then the Ergonomics tab's tent and thumb disparity (`updateParams`). Nothing is derived here: the shown board is `resolveRenderBoard`'s, the half's nodes
 * and the case's inputs `derivePlateCheckHalfInputs`' (the viewport's `buildShownHalfNodes` and `useSculptedShell`'s
 * inputs), the collisions `validateKeyboardClearance`'s and `evaluatePairwiseBodyCollisions`' with the options
 * `useViewportValidation` passes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillSwitch } from '@/types/lykillBoard';
import type { KeyNode } from '@/types/keyboardTypes';
import type { InitialStateFields } from '@/stores/initialKeyboardState';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { resolveRenderBoard, resolveShownBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { isSwappedKeyOfCluster } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.marker';
import { openBoardInStore } from './plateCheck.open';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import { isSculptedBoard } from '@/components/viewport/sculpted/sculptedShell';
import { PLATE_CHECK_PARENTS, type PlateCheckParentId } from './plateCheck.parents';
import { isLoadedBoardShownFlat, isSculptedEngineBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import { validateKeyboardClearance } from '@/components/viewport/validation';
import { evaluatePairwiseBodyCollisions } from '@/components/viewport/validation/pairwiseBodySolver';
import { clearanceReadsShort } from '@/components/viewport/validation/clearanceReading';
import { withCaseFailures } from '@/components/viewport/KeyboardCanvas/KeyboardCanvas.validation';
import { withAcceptedCautions } from '@/components/viewport/validation/acceptedCautions';
import {
  CLEARANCE_SAFETY_BUFFER_MM, type BarLineCard, type CaseFailure, type ClearanceValidationReport, type KeycapCollisionResult, type ThinWebbingWarning, type ValidationEngineOptions,
} from '@/components/viewport/validation/types';
import { barCardCounts, barCardsOf, cardAccepted, cardFiguresApart, cardNamesOf, cardSidesOf, lineFigureMm } from '@/components/viewport/validation/barCards';
import { mirrorPartnerOf } from '@/stores/keyboardStore/selectionActions/selectionActions.mirrorPair';
import type { KeyBodyObb } from '@/components/viewport/boardWellPose/boardWellPose.bodies';
import type { HalfTransform } from '@/components/viewport/assemblyViewerTransforms';
import { SOCKET_WEB_MIN_MM } from '@/components/viewport/shell/socketSolid/socketSolid.webMin';
import { MIN_ID_WIDTH, poseTraceColumns, poseTraceLines } from '@/components/viewport/validation/poseReadout/poseReadout.trace';

export type HandSize = 'small' | 'medium' | 'large';

export interface ErgonomicOptions {
  /** `--hand <size>`, over the board's default flag; null: the hand the board opens under (its file's
   * `poseDefaults.handSet`, as the store's open reads it, `profileOfBoard`). */
  hand: HandSize | null;
  /** null: the board file's `poseDefaults.tentDeg`. */
  tentDeg: number | null;
  /** `--ergoTilt <deg>`: the welled tilt (`ergonomicsTiltDeg`); null: the board file's. */
  tiltDeg: number | null;
  /** `--trace`: print every key's stage record; not a pose input. */
  trace: boolean;
  /** `--cavity <mm>`: the Walls tab's Cavity Depth slider (`sculptedCavityDepthMm`); null: the store's. */
  cavityMm: number | null;
  /** `--baseplate <mm>`: the Baseplate Thickness slider (`baseplateThicknessMm`); null: the store's (the board
   * file's `case` block, or the case's default). */
  baseplateMm: number | null;
  /** `--screws <n>`: the Attachment card's Fasteners (`fastenerMinCount`), the least screws asked; null: the store's. */
  screws: number | null;
  /** `--thumb-cluster <id>`: the cluster file swapped in for the board's own thumb keys (`setThumbClusterId`, as the
   * Thumb Cluster card sets it); null: the board's own. */
  thumbCluster: string | null;
  /** `--key-nudge` and `--key-turn`, in the order given: each key moved by the nudge card's call once the pose has
   * settled (`keyMovedLines`). Empty: none. */
  keyMoves: KeyMove[];
}

/** `--key-nudge <id>:<x>,<y>,<z>[:board|world]` (mm) or `--key-turn <id>:<pitch>,<roll>,<yaw>[:board|world]` (degrees):
 * the key `id` (any key, matrix or thumb) selected and moved as the nudge card moves it. */
export interface KeyMove {
  id: string;
  act: 'nudge' | 'turn';
  by: [number, number, number];
  /** The nudge card's frame; a key's own frame (`part`) reads the viewport's shown frames, which the check has none of. */
  frame: 'board' | 'world';
}

/** `--key-nudge`'s or `--key-turn`'s argument as a `KeyMove` (the frame `board` where none is named). */
export function keyMoveOf(act: KeyMove['act'], arg: string): KeyMove {
  const [id, xyz, frame = 'board'] = arg.split(':');
  const by = (xyz ?? '').split(',').map(Number);
  if (!id || by.length !== 3 || !by.every(Number.isFinite) || !['board', 'world'].includes(frame)) {
    throw new Error(`--key-${act} takes <id>:<x>,<y>,<z>[:board|world]; got ${arg}`);
  }
  return { id, act, by: [by[0], by[1], by[2]], frame: frame as KeyMove['frame'] };
}

/**
 * Each of `moves` as the app makes it with both halves in the edit scope (the halves selector on Both, so the key's twin
 * moves too) and the pivot on Group (a lone key: the same write as Each, with no shown frame to read): the key selected (`setSelectedKey`) and moved by the store's DOF call (`translateSelection` or
 * `rotateSelection`, the nudge card's). One line each, naming what the store then holds for the key: its thumb deltas
 * or its override. Throws on an id the shown board does not have.
 */
export function keyMovedLines(boardId: string, board: LykillBoard, moves: readonly KeyMove[]): string[] {
  useKeyboardStore.getState().setActiveBorderSide('both');
  // The pivot Group: a lone key's move in Board or World reads no shown frame there (Each reads every member's).
  useKeyboardStore.getState().setSelectionPivot('group');
  return moves.map((move) => {
    const shown = resolveShownBoard(useKeyboardStore.getState(), board);
    if (!shown.switches.some((sw) => sw.id === move.id)) throw new Error(`--key-${move.act} names ${move.id}: not a key of ${boardId} as shown`);
    const k = useKeyboardStore.getState();
    k.setSelectedKey(move.id);
    const aim = { frame: move.frame, frames: () => [] };
    if (move.act === 'nudge') k.translateSelection(move.by, aim);
    else k.rotateSelection([move.by[0] * Math.PI / 180, move.by[1] * Math.PI / 180, move.by[2] * Math.PI / 180], undefined, aim);
    return keyMoveLine(boardId, move, '');
  });
}

/** The line for `move` once made: the move asked, what the store then holds for the key (its thumb deltas or its
 * override), and `held` (what held it, `--hold`; `''` with none). */
export function keyMoveLine(boardId: string, move: KeyMove, held: string): string {
  const now = useKeyboardStore.getState();
  const thumb = now.thumbSwitchDeltas[boardId]?.switches[move.id];
  const stored = thumb ? `its thumb deltas ${JSON.stringify(thumb)}` : `its override ${JSON.stringify(now.keyOverrides[move.id] ?? null)}`;
  return `key ${move.act}: ${move.id} ${move.act === 'nudge' ? 'shifted' : 'turned'} (${move.by.join(', ')}) ${move.act === 'nudge' ? 'mm' : 'deg'} in ${move.frame}: ${stored}${held}`;
}

/** The store as the viewport reads it once the board and the pose have settled. */
interface ErgonomicPose {
  state: InitialStateFields;
  board: LykillBoard;
  renderBoard: LykillBoard;
  /** The parent whose switch the store holds: `derivePlateCheckHalfInputs` overlays it, so it must be the store's own. */
  parent: PlateCheckParentId;
  /** Is the half on the sculpted engine in this pose (else the flat engine builds its case)? */
  sculptedEngine: boolean;
  /** The pose's inputs as the store holds them, for the label. */
  label: string;
  /** One line per `--key-nudge` and `--key-turn` (`keyMovedLines`). */
  keyLines: string[];
}

/** Let the store's asynchronous board load land: macrotask turns until nothing has changed for ten of them. */
export async function settle(): Promise<void> {
  let last = useKeyboardStore.getState();
  for (let turn = 0, quiet = 0; turn < 2000 && quiet < 10; turn++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const now = useKeyboardStore.getState();
    quiet = now === last ? quiet + 1 : 0;
    last = now;
  }
}

/**
 * `--without <id>[,<id>]`: the named switches of the loaded board deleted as the app deletes a key (the store's
 * `removeScopeMembers`: a mark in the project, `removedNativeSwitchIdsByBoard`; the board file is not touched). Throws
 * on an id the board does not have.
 */
export function deleteSwitches(boardId: string, ids: readonly string[]): void {
  if (ids.length === 0) return;
  const board = useBoardStore.getState().activeBoard;
  const unknown = ids.filter((id) => !board?.switches.some((sw) => sw.id === id));
  if (unknown.length > 0) throw new Error(`--without names ${unknown.join(', ')}: not a switch of ${boardId}`);
  useKeyboardStore.getState().removeScopeMembers(ids);
}

/** The label's `--without` tail: empty when `--without` names no switch. */
export const withoutLabel = (ids: readonly string[]): string => (ids.length > 0 ? ` without ${ids.join(',')}` : '');

/** The label's `--thumb-cluster` tail: the cluster's id, and `refused` when the store shows the board's own in its place
 * (the collisions bar names the reason). Empty with none asked for. */
function clusterLabel(board: LykillBoard, clusterId: string | null): string {
  if (!clusterId) return '';
  const shown = resolveShownBoard(useKeyboardStore.getState(), board);
  return shown.switches.some((sw) => isSwappedKeyOfCluster(sw.id, clusterId)) ? ` cluster ${clusterId}` : ` cluster ${clusterId} refused`;
}

/** Put the store in the pose for `boardId` (see the file's head). */
export async function poseErgonomic(boardId: string, options: ErgonomicOptions, without: readonly string[] = []): Promise<ErgonomicPose> {
  await openBoardInStore(boardId);
  await settle();
  deleteSwitches(boardId, without);
  const k = useKeyboardStore.getState();
  k.setErgonomicMode('ergonomic');
  // `--hand` over the board's default flag: a hand change, which takes the hand's own set (`handChangeFields`).
  if (options.hand && useKeyboardStore.getState().skraId !== options.hand) useKeyboardStore.getState().setHandSizePreset(options.hand);
  if (options.tentDeg !== null) useKeyboardStore.getState().updateParams({ ergonomicsTentingDeg: options.tentDeg });
  if (options.tiltDeg !== null) useKeyboardStore.getState().updateParams({ ergonomicsTiltDeg: options.tiltDeg });
  // The Walls tab's Cavity Depth slider, through the setter it calls.
  if (options.cavityMm !== null) useKeyboardStore.getState().updateParams({ sculptedCavityDepthMm: options.cavityMm });
  if (options.baseplateMm !== null) useKeyboardStore.getState().updateParams({ baseplateThicknessMm: options.baseplateMm });
  if (options.screws !== null) useKeyboardStore.getState().updateParams({ fastenerMinCount: options.screws });
  if (options.thumbCluster) useKeyboardStore.getState().setThumbClusterId(options.thumbCluster);
  await settle();
  const loaded = useBoardStore.getState().activeBoard;
  const keyLines = loaded && options.keyMoves.length > 0 ? keyMovedLines(boardId, loaded, options.keyMoves) : [];
  await settle();

  const state = useKeyboardStore.getState() as unknown as InitialStateFields;
  const board = useBoardStore.getState().activeBoard;
  if (!board || board.id !== boardId) throw new Error(`the store did not load ${boardId}`);
  const renderBoard = resolveRenderBoard(useKeyboardStore.getState(), board);
  const { switchType } = state;
  const parent = (Object.keys(PLATE_CHECK_PARENTS) as PlateCheckParentId[])
    .find((id) => PLATE_CHECK_PARENTS[id].switchType === switchType);
  if (!parent) throw new Error(`the store's switch ${switchType} has no sculpted band (${Object.keys(PLATE_CHECK_PARENTS).join(', ')})`);
  const label = `ergonomic hand ${state.skraId} tent ${state.ergonomicsTentingDeg} tilt ${state.ergonomicsTiltDeg} `
    + `switch ${switchType} socket ${state.socketVariant}`
    + withoutLabel(without)
    + clusterLabel(board, options.thumbCluster);
  return { state, board, renderBoard, parent, sculptedEngine: isSculptedEngineBoard(useKeyboardStore.getState(), board), label, keyLines };
}

/**
 * The pose's stage record (`KeyNode.poseTrace`), as the `[ POSE ]` entry prints it
 * (`poseTraceLines`, the one text): with `--trace` the trace's column line, then each key's line per stage that moved
 * it (its pose after the stage, the half's frame, and the stage's reading). Without it, the `extendedTurn` lines of the
 * keys Edge Meet placed: the meeting edge against the row's parent key (`parent -` where the parent
 * column has no key in the row and its curve is continued), the rise and the rolls, the two edges' height difference
 * and plan gap before the walk, the row walk's slide along the edge, the column walk's slide and the plan gap after it.
 */
export function traceLines(nodes: KeyNode[], all: boolean): string[] {
  const idWidth = Math.max(MIN_ID_WIDTH, ...nodes.map((n) => n.keyId.length));
  if (!all) {
    return nodes.flatMap((n) => (n.poseTrace?.extendedTurn?.reading?.parentKeyId !== undefined
      ? poseTraceLines(n.keyId, n.poseTrace, idWidth, ['extendedTurn'])
      : []));
  }
  const lines = nodes.flatMap((n) => poseTraceLines(n.keyId, n.poseTrace, idWidth));
  return lines.length > 0 ? [poseTraceColumns(idWidth), ...lines] : [];
}

const IDENTITY: HalfTransform = { position: [0, 0, 0], rotation: [0, 0, 0], deskRotation: [0, 0, 0], scale: [1, 1, 1] };

/** A key against a part on a wall: the bar's lines for the parts (`partBodies`), one per key whose box strikes a part
 * (red); the bodies the half was read with first. */
export function partClearanceLines(collisions: readonly KeycapCollisionResult[], partBodies: readonly KeyBodyObb[]): string[] {
  return [
    `part bodies: ${partBodies.map((b) => b.name).join(', ') || 'none'}`,
    ...collisions.filter((c) => partBodies.some((b) => b.name === c.keyIdB))
      .map((c) => `part ${c.keyIdA} / ${c.keyIdB}: ${c.clearanceMm.toFixed(3)} mm collision`),
  ];
}

/**
 * The collisions bar's key pairs for one half's posed nodes, as `useViewportValidation` reads them: one line with the
 * bar's summary, then each pair the detector evaluates (its separation, and `ok` / `deficit` under the buffer /
 * `collision` when the keep-out boxes meet; its placeholders' gap in plan and what it is held to), then
 * each thin web (a socket throat under the minimum). The half is
 * checked in its own frame (the half transform is rigid, so no distance changes; the solver says so too). The half's
 * lines (`failures`: the build's, as the bar holds them, `plateCheck.barLines.ts`) are merged by the bar's own merge
 * (`withCaseFailures`): any line FAILS it, the errors and cautions counted as the bar counts them, the
 * summary the bar's, and each line after the pairs. A caution the board file accepts (`acceptedCautions`, taken in by
 * the bar's own `withAcceptedCautions`) fails nothing: it is counted as accepted and its line tagged `(accepted)`.
 */
export function collisionLines(
  pose: ErgonomicPose, side: 'left' | 'right', nodes: KeyNode[], failures: CaseFailure[] = [], partBodies: KeyBodyObb[] = [],
): { pass: boolean; lines: string[]; bar: ClearanceValidationReport } {
  const { state, board } = pose;
  const { switchType } = state;
  const hasPcbLift = state.useStandardPcb && !isSculptedBoard(board);
  const options: ValidationEngineOptions = {
    switchType,
    keycapProfile: state.defaultKeycapProfile,
    socketVariant: state.socketVariant,
    columnSpacing: state.columnSpacing,
    rowSpacing: state.rowSpacing,
    capDatumLiftMm: hasPcbLift ? switchGeometrySpecOf(switchType).glbModelOriginOffsetZMm : 0,
    // The viewport's one answer (`isLoadedBoardShownFlat`): only a board shown flat skips the throat check.
    isFlatBoard: isLoadedBoardShownFlat(state),
    // The shown board's switches, as `useKeyboardKeyNodes` hands them to the bar.
    fileSwitches: pose.renderBoard.switches,
    // The parts on the walls, each a body the keys keep clear of, as the bar passes them.
    partBodies: { [side]: partBodies },
  };
  const report = side === 'left'
    ? validateKeyboardClearance(nodes, [], IDENTITY, IDENTITY, options)
    : validateKeyboardClearance([], nodes, IDENTITY, IDENTITY, options);
  const { pairs } = evaluatePairwiseBodyCollisions(nodes, side, options.capDatumLiftMm ?? 0, { ...options, collectPairs: true });
  // The bar's own merge counts the half's lines: an error red, a caution amber; then the board file's accepted cautions
  // taken in as the bar takes them (`withAcceptedCautions`): an accepted caution counted apart and named accepted.
  const bar = withAcceptedCautions(
    withCaseFailures(report, side === 'left' ? failures : [], side === 'right' ? failures : []),
    board.acceptedCautions ?? [],
  );
  const pass = bar.isValid;
  const lines = [`collisions: ${pass ? 'PASS' : 'FAIL'}  ${bar.summary} (${report.evaluatedPairsCount} pairs evaluated, `
    + `${report.totalErrors} colliding, ${report.totalDeficits} under ${CLEARANCE_SAFETY_BUFFER_MM.toFixed(2)} mm, ${report.totalWarnings} thin webs; `
    + `the bar: errors ${bar.totalErrors}, cautions ${bar.totalDeficits + bar.totalWarnings}, accepted ${bar.totalAccepted ?? 0})`];
  const tagOf = (line: { accepted?: true }): string => (line.accepted ? ' (accepted)' : '');
  for (const p of [...pairs].sort((a, b) => a.clearanceMm - b.clearanceMm)) {
    // A stock pair under the buffer in its file is held to that gap; the clearance read to 0.1 mm, as the solver reads it.
    const short = clearanceReadsShort(p.clearanceMm, p.heldToMm ?? CLEARANCE_SAFETY_BUFFER_MM);
    const verdict = !short ? 'ok' : clearanceReadsShort(p.clearanceMm, 0) ? 'collision' : 'deficit';
    const held = p.heldToMm !== undefined ? ` (stock, held to ${p.heldToMm.toFixed(3)} mm)` : '';
    // The placeholders in plan, against what the pair is held to (the rigid cluster: as posed).
    const planVerdict = p.planRequiredMm === null ? 'held as posed (the rigid cluster, or a stored pose)'
      : clearanceReadsShort(p.planMm, p.planRequiredMm) ? `deficit under ${p.planRequiredMm.toFixed(3)} mm`
        : p.planRequiredMm < SOCKET_WEB_MIN_MM ? `ok, held to ${p.planRequiredMm.toFixed(3)} mm` : 'ok';
    lines.push(`pair ${p.keyIdA} / ${p.keyIdB}: ${p.clearanceMm.toFixed(3)} mm ${verdict}${held}; plan ${p.planMm.toFixed(3)} mm ${planVerdict}`);
  }
  lines.push(...partClearanceLines(report.collisions, partBodies));
  for (const w of bar.thinWebs) {
    lines.push(`web ${w.keyIdA} / ${w.keyIdB} (${w.bridgeType})${tagOf(w)}: throat ${w.throatThicknessMm.toFixed(3)} mm under ${w.minRequiredMm.toFixed(2)} mm`);
  }
  // The pair clearances are the pair lines above; a pair under the buffer that is accepted is named here.
  for (const c of bar.collisions) {
    if (c.bodyNames !== undefined) lines.push(`${c.collisionType}${tagOf(c)}: ${c.message}`);
    else if (c.accepted) lines.push(`${c.collisionType} ${c.keyIdA} / ${c.keyIdB} (accepted): ${c.message}`);
  }
  return { pass, lines, bar };
}

/**
 * The bar's cards over both halves, as the bar shows them (`barCards.ts`): each half's bar (`collisionLines`) read
 * together, a line and its twin on the other half one card (the twin rule over the shown board's keys, `switches`).
 * One line with the bar's figures, cards counted, then a line a card: its kind, its halves, its bodies named once,
 * its figure (both where the halves read apart), accepted.
 */
export function barCardsLines(bars: readonly ClearanceValidationReport[], switches: readonly LykillSwitch[]): string[] {
  const cards = barCardsOf({ collisions: bars.flatMap((b) => b.collisions), thinWebs: bars.flatMap((b) => b.thinWebs) }, (body) => mirrorPartnerOf(body, switches)?.id ?? body);
  const counts = barCardCounts(cards);
  const lineOf = (card: BarLineCard<KeycapCollisionResult | ThinWebbingWarning>, kind: string): string => {
    const figures = cardFiguresApart(card) ?? [lineFigureMm(card.lines[0])];
    const figure = figures.every((f) => f === null) ? '' : ` ${figures.map((f) => (f === null ? '-' : `${f.toFixed(2)} mm`)).join(' / ')}`;
    return `card ${kind} ${cardSidesOf(card).join('+')} [${cardNamesOf(card).join(', ')}]${figure}${cardAccepted(card) ? ' (accepted)' : ''}${card.twin ? ' (its twin a card of its own)' : ''}`;
  };
  return [
    `bar cards (both halves, as the bar shows them): ${cards.collisions.length + cards.thinWebs.length} cards; errors ${counts.errors}, cautions ${counts.cautions + counts.webs}, accepted ${counts.accepted}`,
    ...cards.collisions.map((card) => lineOf(card, card.lines[0].collisionType)),
    ...cards.thinWebs.map((card) => lineOf(card, 'thin_web')),
  ];
}
