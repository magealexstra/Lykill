/**
 * Which plus buttons the viewport offers for the current selection, and where
 * each one sits.
 *
 * The plus buttons act on the SELECTION SET, whatever scope produced it. For each direction, in the fixed order above,
 * below, left, right:
 *
 * 1. THE CELL ALONE DECIDES. The add is planned as the store will commit it (`resolveSelectionAddForState` ->
 *    `buildSelectionAdd`): every switch is the grid cell one step from its parent (`keyboardStore.offPcbSwitches.cells.ts`),
 *    its id, column and row the cell's. A plus is offered when the plan holds a switch, so its cell is empty, and
 *    refused with the plan's reason otherwise: a switch stands in the cell ("<id> stands there"), a thumb add goes
 *    diagonally or toward its hand's finger table, the parent is in no cell. A selection on a half that is out is
 *    refused too. Nothing posed is measured: what a new key strikes once added is the collisions bar's to name.
 * 2. The pose places the plus. EXACTLY WHAT THE COMMIT WRITES (`selectionAddWrites`: the switches, each one's assignment
 *    entry, the moves it carries, a thumb key's place in its cluster's shape; a deleted file switch's cell brings it
 *    back) is laid on and the layout currently shown (Flat: the board's own switches; Ergonomic: the well, where a new
 *    thumb key stands in its ghost cell, `boardWellPose.thumbShape.ts`) regenerated
 *    through the same `buildShownHalfNodes` the canvas draws with; the plus stands over the new keys, lifted along the
 *    board's up. A new key that layout does not place is a FAULT, not a verdict: that direction's plus is NOT offered
 *    (there is no seat to draw it on) and the collisions bar names the plus and the key (`publishPlusLines`).
 *    THE LEAN LIMIT: on that same pose, a new key whose switch axis leans `LEAN_LIMIT_DEG` or more from the desk's up
 *    (the half as it stands on the desk, `validation/keyLean.ts`, the angle and limit the bar reads for a key already
 *    on the board) cannot be built; that plus is not offered and the bar says why.
 * 3. A `NEITHER` ADD IS MEASURED (`keyboardStore.offPcbSwitches.neither.ts` plans it, never toward its hand's table):
 *    nothing poses a `neither` key, so the plus stands where the key lands (`landsHere`), and a direction where a key's
 *    or a part's body stands where the new key would be is refused, the bar naming the body (`bodiesStruckBy`). A
 *    `neither` key inside its table offers no plus, and the bar says so: neither refusal shows on screen.
 *
 * Under the Both half selector the commit makes the same add on the mirror half from the mirror key, planned by that
 * half's own cells the same way (`selectionAddSwitchesWithMirror`): a mirror cell a switch stands in takes none there,
 * the add stands on the anchor's half alone, and the collisions bar names the mirror key and the refusal on the mirror
 * half for as long as that plus is offered (`publishPlusLines`).
 *
 * Results are cached for the current selection and layout inputs, so the
 * overlay (one per half), the `+`/`=` shortcut (`AdjacencyOverlay.firstAdd.ts`) and the dev API's addKey
 * (`performSelectionAdd`) share one evaluation. The overlay asks only on a selection that stands still, never while an
 * edit is in progress (`AdjacencyOverlay.tsx`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore, type KeyboardState } from '@/stores/keyboardStore';
import {
  isHalfInPlay, selectFlatTentDeg, selectFlatTiltDeg, selectHalvesInPlay,
} from '@/stores/keyboardStore/helpers';
import { selectionAddWrites } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches.actions';
import {
  bothHalvesInScope, getEffectiveSwitches, resolveLoadedBoard, resolveRenderBoard, resolveSelectionAddForState, type PlannedAdd,
} from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { isLoadedBoardShownFlat } from './sculpted/sculptedShell/sculptedShell.engine';
import { sculptedBoardHeightOf } from './sculpted/sculptedShell/sculptedShell.height';
import { welledLeastOf } from './sculpted/sculptedShell/sculptedShell.reach';
import type { LykillBoard, LykillSwitch } from '@/types/lykillBoard';
import type { KeyNode } from '@/types/keyboardTypes';
import { buildShownHalfNodes } from './KeyboardCanvas/KeyboardCanvas.keyNodes';
import { setBuildFailures } from './validation/caseFailures';
import type { CaseFailure } from './validation/types';
import { computeCentroid } from './adjacencySolver';
import type { LykillSide } from '@/types/lykillBoard.side';
import { pickStateKeys, SHOWN_LAYOUT_STATE_KEYS } from './KeyboardCanvas/KeyboardCanvas.stateKeys';
import { useGeometryStore } from '@/stores/geometryStore';
import { shownSeatEngine } from '@/stores/keyboardStore/keyboardStore.partSeat';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import { partBodiesOf } from './mountToWall/mountToWall.box';
import { faceplateBodiesOf } from './KeyboardCanvas/KeyboardCanvas.faceplateBodies';
import { isSculptedEngineHalf } from './sculpted/sculptedShell/sculptedShell.halfEngine';
import { evaluatePairwiseBodyCollisions } from './validation/pairwiseBodySolver';
import { LEAN_LIMIT_DEG, leanFromDeskDeg } from './validation/keyLean';
import { halfName } from './validation/halfName';
import { MARKER_LIFT_MM } from './AdjacencyOverlay.placement';
import { ADD_DIRECTION_ORDER, type AddDirection } from './AdjacencyOverlay.source';

/**
 * The store fields an evaluation reads: every shown-layout input (`SHOWN_LAYOUT_STATE_KEYS`), the halves, the selection,
 * the off-PCB switch edits, the sculpted board's height inputs and the half's tilt on the desk (the lean, with the tent
 * the shown layout already reads). The cache keys on this list, so a new input of the
 * evaluation is added here only.
 */
const SELECTION_ADD_STATE_KEYS = [
  ...SHOWN_LAYOUT_STATE_KEYS,
  'boardHalves', 'activeBorderSide', 'formFactor', 'selectedKeyId', 'selectionScope',
  'offPcbSwitchesByBoard', 'removedNativeSwitchIdsByBoard', 'ergonomicMode',
  'boardHeightRaiseMm', 'baseplateThicknessMm', 'flangeEnabled', 'sculptedCavityDepthMm', 'tiltAngle',
] as const satisfies ReadonlyArray<keyof KeyboardState>;

type SelectionAddState = Pick<KeyboardState, (typeof SELECTION_ADD_STATE_KEYS)[number]>;

/** What an evaluation reads beyond the keyboard store's fields: the loaded board (`loadedBoardOf`). The caller reads it
 * (a subscription, or the store at the moment of an action) and the cache keys on it. */
interface SelectionAddContext {
  activeBoard: LykillBoard | null;
}

interface SelectionAddCandidate {
  direction: AddDirection;
  /** The store's direction for `addKeyAtSelection`: `dx > 0` inboard, `dy > 0` above. */
  dx: number;
  dy: number;
  /** The half whose overlay draws this plus. */
  side: 'left' | 'right';
  /** The switches the add commits on the anchor's half. */
  switches: LykillSwitch[];
  /** The key each of `switches` is seated from, in the same order: where the plus stands. */
  anchorIds: string[];
  /** Where the plus sits: over the new key (the centroid, for several), lifted along the board's up. */
  position: [number, number, number];
  /** The plus stands at `position`, over the key where it lands (a `neither` add, which nothing poses), not one pitch
   * from its anchor's drawn frame. */
  landsHere: boolean;
}

/** A plus's line in the collisions bar: the half whose bar carries it, the keys the plus adds from, and what it says. */
interface PlusLine {
  half: 'left' | 'right';
  anchorIds: string[];
  text: string;
}

/**
 * A direction's answer on a loaded board: its plus, or null when the direction is refused, with why. `fault` is the
 * line for a plus the layout shown cannot place a new key of (the plus is then not offered); `mirror` the line for an
 * offered plus whose mirror half gets no add under Both; `refusal` the line for a refusal the screen does not show (a
 * `neither` add onto a body, a `neither` key inside its table); `lean` the line for a plus whose new key would lean past
 * the lean limit.
 */
type SelectionAddVerdict = {
  candidate: SelectionAddCandidate | null; reason?: string; fault?: PlusLine; mirror?: PlusLine; refusal?: PlusLine; lean?: PlusLine;
};

const refused = (reason: string): SelectionAddVerdict => ({ candidate: null, reason });

/**
 * Screen direction in the key's own frame -> the store's (dx, dy). Right is
 * +X of the body's frame on both bodies, which is inboard on the left body
 * and outboard on the right one.
 */
function directionToStep(direction: AddDirection, body: LykillSide): { dx: number; dy: number } {
  if (direction === 'above') return { dx: 0, dy: 1 };
  if (direction === 'below') return { dx: 0, dy: -1 };
  const towardPlusX = body === 'right' ? -1 : 1;
  return { dx: direction === 'right' ? towardPlusX : -towardPlusX, dy: 0 };
}

/** The half (and board body) a switch on `sideOfAnchor` renders in, as `KeyboardCanvas` decides it. */
function halfFor(board: LykillBoard, sideOfAnchor: LykillSide): { half: 'left' | 'right'; body: LykillSide } {
  const bodies = board.topology.bodies;
  if (bodies.length === 1) return { half: 'left', body: bodies[0] };
  return sideOfAnchor === 'right' ? { half: 'right', body: 'right' } : { half: 'left', body: 'left' };
}

/**
 * The half of the shown layout with the add laid on as the commit writes it (`selectionAddWrites`, the anchor's half
 * alone: the plus is that half's), generated by the canvas's own builder.
 */
function shownHalfWith(
  state: SelectionAddState, planned: PlannedAdd, dx: number, dy: number,
): { half: 'left' | 'right'; body: LykillSide; nodes: KeyNode[] } {
  const { board } = planned;
  const { half, body } = halfFor(board, planned.anchor.side);
  const add = selectionAddWrites({ ...useKeyboardStore.getState(), ...state }, planned, dx, dy, false);
  const shownState = { ...state, ...add?.writes };
  const renderBoard = resolveRenderBoard(shownState, board);
  const isFlatBoard = isLoadedBoardShownFlat(shownState);
  const boardHeightMm = sculptedBoardHeightOf(shownState, board, welledLeastOf(board.id));
  // The plus reads where the new keys stand.
  return { half, body, nodes: buildShownHalfNodes(half, body, { ...shownState, isFlatBoard, boardHeightMm }, board, renderBoard) };
}

/**
 * THE `neither` MEASURE: the bodies that stand where the new keys `newIds` would be in the layout shown (`nodes`, the
 * add laid on): every other key whose keep-out box overlaps a new key's, and every part of the half (on a wall or in
 * the faceplate, as the collisions bar reads them) whose body does, by the bar's own pair check
 * (`evaluatePairwiseBodyCollisions`). Overlap is a separation under zero; the bar's buffer is its own.
 */
function bodiesStruckBy(
  state: SelectionAddState, half: 'left' | 'right', body: LykillSide, nodes: readonly KeyNode[], newIds: readonly string[],
): string[] {
  const k = { ...useKeyboardStore.getState(), ...state };
  const g = useGeometryStore.getState();
  const right = half === 'right';
  const parts = [
    ...partBodiesOf(right ? g.wallMountsRight : g.wallMountsLeft, k.parts, body, shownSeatEngine(k)),
    ...faceplateBodiesOf(right ? g.faceplatePartsRight : g.faceplatePartsLeft, k.parts, body),
  ];
  const capDatumLiftMm = k.useStandardPcb && !isSculptedEngineHalf(half) ? switchGeometrySpecOf(k.switchType).glbModelOriginOffsetZMm : 0;
  const report = evaluatePairwiseBodyCollisions(nodes, half, capDatumLiftMm, {
    switchType: k.switchType, keycapProfile: k.defaultKeycapProfile, socketVariant: k.socketVariant,
    columnSpacing: k.columnSpacing, rowSpacing: k.rowSpacing, collectPairs: true, partBodies: { [half]: parts },
  });
  const isNew = new Set(newIds);
  const keys = report.pairs.flatMap((p) => (p.clearanceMm >= 0 ? []
    : isNew.has(p.keyIdA) && !isNew.has(p.keyIdB) ? [p.keyIdB] : isNew.has(p.keyIdB) && !isNew.has(p.keyIdA) ? [p.keyIdA] : []));
  const partNames = new Set(parts.map((p) => p.name));
  const struckParts = report.collisions.flatMap((c) => (c.clearanceMm < 0 && isNew.has(c.keyIdA) && partNames.has(c.keyIdB) ? [c.keyIdB] : []));
  return [...new Set([...keys, ...struckParts])];
}

function evaluateUncached(
  state: SelectionAddState, context: SelectionAddContext, direction: AddDirection,
): SelectionAddVerdict | null {
  const probe = resolveSelectionAddForState(state, context.activeBoard, 0, 1);
  if (!probe) return null;
  // A selection left on a half that is out (the choice changed after it was made) gets no add there.
  const anchorHalf = halfFor(probe.board, probe.anchor.side).half;
  if (!isHalfInPlay(selectHalvesInPlay(state, probe.board), anchorHalf)) return refused(`the ${anchorHalf} half is out`);
  const { dx, dy } = directionToStep(direction, probe.anchor.side);
  const planned = resolveSelectionAddForState(state, context.activeBoard, dx, dy);
  if (!planned) return null;
  // THE CELL DECIDED: a plan with a switch is a cell that is empty. A refusal the screen does not show (a `neither` key
  // inside its table) stands in the bar too.
  if (!planned.result.ok) {
    const { reason, inBar } = planned.result;
    return inBar ? { candidate: null, reason, refusal: { half: anchorHalf, anchorIds: [probe.anchor.id], text: reason } } : refused(reason);
  }

  const { switches, anchorIds } = planned.result;
  const { half, body, nodes } = shownHalfWith(state, planned, dx, dy);
  const nodeOf = new Map(nodes.map((n) => [n.keyId, n]));
  const stands: KeyNode[] = [];
  const unplaced: string[] = [];
  for (const sw of switches) {
    const node = nodeOf.get(sw.id);
    if (node) stands.push(node);
    else unplaced.push(sw.id);
  }
  const anchors = [...new Set(anchorIds)];
  // A FAULT, not a verdict: the cell is empty but the layout shown does not place the key, so there is no seat to draw
  // the plus on and it is not offered. The bar says which plus and which keys.
  if (unplaced.length > 0) {
    const text = `the plus ${direction} ${anchors.join(', ')} is not offered: the layout shown does not place ${unplaced.join(', ')}`;
    return { candidate: null, reason: text, fault: { half, anchorIds, text } };
  }
  // THE LEAN LIMIT, read on the pose that places the plus: a new key leaning past it cannot be built, so the plus is not
  // offered, and the bar says why (the screen shows no refused plus).
  const lean = Math.max(...stands.map((n) => leanFromDeskDeg(n, half, selectFlatTentDeg(state), selectFlatTiltDeg(state))));
  if (lean >= LEAN_LIMIT_DEG) {
    const reason = `the new key would lean ${Math.round(lean)} degrees from the desk; past ${LEAN_LIMIT_DEG} it cannot be built`;
    return { candidate: null, reason, lean: { half, anchorIds, text: `the plus ${direction} ${anchors.join(', ')} is refused: ${reason}` } };
  }
  // A `neither` add is MEASURED: nothing poses it, so the plus stands where it lands, and a key's or a part's body
  // standing there refuses it, named in the bar.
  const neitherIds = switches.filter((sw) => planned.grid.isNeitherAdd(sw.id)).map((sw) => sw.id);
  const struck = neitherIds.length > 0 ? bodiesStruckBy(state, half, body, nodes, neitherIds) : [];
  if (struck.length > 0) {
    const reason = `${struck.join(', ')} ${struck.length === 1 ? 'stands' : 'stand'} where ${neitherIds.join(', ')} would be`;
    return { candidate: null, reason, refusal: { half, anchorIds, text: `the plus ${direction} ${anchors.join(', ')} is refused: ${reason}` } };
  }
  const middle = computeCentroid(stands.map((n) => n.position));
  const position: [number, number, number] = [middle[0], middle[1], middle[2] + MARKER_LIFT_MM];
  const candidate = { direction, dx, dy, side: half, switches, anchorIds, position, landsHere: neitherIds.length > 0 };
  const mirrorRefusal = bothHalvesInScope(state, planned.board)
    ? selectionAddWrites({ ...useKeyboardStore.getState(), ...state }, planned, dx, dy, true)?.mirrorRefusal ?? null
    : null;
  if (mirrorRefusal === null) return { candidate };
  const mirrorHalf = half === 'left' ? 'right' : 'left';
  return {
    candidate,
    mirror: { half: mirrorHalf, anchorIds, text: `the plus ${direction} ${anchors.join(', ')} adds on the ${half} half only: ${mirrorRefusal}` },
  };
}

let cachedKey: readonly unknown[] | null = null;
const cachedVerdicts = new Map<AddDirection, SelectionAddVerdict | null>();

/** The bar's build slot the plus's lines stand in, on each half. */
const PLUS_LINE_SLOT = 'selectionAddPose';

const RECOMMENDATIONS = {
  fault: 'A fault of the app, not of the board: the cell is empty, but the layout shown cannot place the key it adds, so the plus is not offered. Report the board and the key.',
  mirror: 'The board is fine: the mirror half gets no key from this plus, so it is added on the selected half only. Free the mirror half\'s cell, or select the half and add there.',
  refusal: 'Nothing was added. Move the body that stands there, or the neither key out of its hand\'s table, and the plus is offered.',
  lean: 'Nothing was added: the faceplate holds a switch from above, so a key leaning that far from the desk cannot be built. Lower the tent or the tilt, or add from another key.',
} as const;

/**
 * Every line of the cached verdicts into the collisions bar, on the half it belongs to: a plus the layout shown cannot
 * place a key of (`fault`, not offered), a plus whose mirror half gets no add (`mirror`, offered), a refusal the screen
 * does not show (`refusal`) and a new key past the lean limit (`lean`, not offered). Published after
 * the evaluation that found them (a verdict is read while the overlay renders), and cleared by the next evaluation of
 * another selection or layout that finds none, or by the overlay when it draws no plus (`dropSelectionAdds`).
 */
function publishPlusLines(): void {
  const lines: Record<'left' | 'right', CaseFailure[]> = { left: [], right: [] };
  for (const verdict of cachedVerdicts.values()) {
    const kinds = [
      [verdict?.fault, RECOMMENDATIONS.fault], [verdict?.mirror, RECOMMENDATIONS.mirror], [verdict?.refusal, RECOMMENDATIONS.refusal],
      [verdict?.lean, RECOMMENDATIONS.lean],
    ] as const;
    for (const [line, recommendation] of kinds) {
      if (!line) continue;
      const message = `${halfName(line.half)}: ${line.text}`;
      if (lines[line.half].some((l) => l.message === message)) continue;
      lines[line.half].push({
        kind: 'act_refused',
        message,
        keyIds: [...new Set(line.anchorIds)],
        recommendation,
      });
    }
  }
  queueMicrotask(() => {
    setBuildFailures('left', PLUS_LINE_SLOT, lines.left);
    setBuildFailures('right', PLUS_LINE_SLOT, lines.right);
  });
}

/** Whether a verdict carries a line for the bar. */
const hasLine = (v: SelectionAddVerdict | null | undefined): boolean => Boolean(v?.fault || v?.mirror || v?.refusal || v?.lean);

/** The cache's key: the loaded board, the store's fields an evaluation reads, and the parts it measures a `neither` add
 * against (the board's parts and the bodies their halves' engines built). */
function contextKey(state: SelectionAddState, context: SelectionAddContext): unknown[] {
  const g = useGeometryStore.getState();
  return [
    context.activeBoard, ...SELECTION_ADD_STATE_KEYS.map((key) => state[key]), useKeyboardStore.getState().parts,
    g.wallMountsLeft, g.wallMountsRight, g.faceplatePartsLeft, g.faceplatePartsRight,
  ];
}

/**
 * One direction's verdict for the current selection in the layout shown, or
 * null when no board is loaded. Cached per selection and layout inputs.
 */
function evaluateSelectionAddDirection(
  state: SelectionAddState, context: SelectionAddContext, direction: AddDirection,
): SelectionAddVerdict | null {
  const key = contextKey(state, context);
  if (!cachedKey || cachedKey.length !== key.length || key.some((v, i) => !Object.is(v, cachedKey![i]))) {
    cachedKey = key;
    const hadLines = [...cachedVerdicts.values()].some(hasLine);
    cachedVerdicts.clear();
    if (hadLines) publishPlusLines();
  }
  if (!cachedVerdicts.has(direction)) {
    const verdict = evaluateUncached(state, context, direction);
    cachedVerdicts.set(direction, verdict);
    if (hasLine(verdict)) publishPlusLines();
  }
  return cachedVerdicts.get(direction) ?? null;
}

/** The cached verdicts and their bar lines dropped. The overlay calls it while it draws no plus (nothing selected, or a
 * tool other than Select), so a line stands exactly as long as the plus it explains, never lighting its key amber
 * after the plus has gone. The next evaluation starts fresh. */
export function dropSelectionAdds(): void {
  if (cachedKey === null) return;
  cachedKey = null;
  const hadLines = [...cachedVerdicts.values()].some(hasLine);
  cachedVerdicts.clear();
  if (hadLines) publishPlusLines();
}

/** Every free direction's plus, in `ADD_DIRECTION_ORDER`; null when no board is loaded. */
export function evaluateSelectionAdds(state: SelectionAddState, context: SelectionAddContext): SelectionAddCandidate[] | null {
  const candidates: SelectionAddCandidate[] = [];
  for (const direction of ADD_DIRECTION_ORDER) {
    const verdict = evaluateSelectionAddDirection(state, context, direction);
    if (!verdict) return null;
    if (verdict.candidate) candidates.push(verdict.candidate);
  }
  return candidates;
}

/** What `explainSelectionAdds` says of one direction. */
interface SelectionAddExplanation {
  direction: AddDirection;
  offered: boolean;
  reason?: string;
  fault?: string;
  mirror?: string;
  refusal?: string;
  lean?: string;
}

/** Every direction's verdict, in `ADD_DIRECTION_ORDER`: its reason where refused, its fault where the layout shown does
 * not place a new key (the plus is then not offered), its mirror line where an offered plus adds on one half only under
 * Both, its refusal line where the bar names a refusal, its lean line where the new key would lean past the lean limit;
 * null when no board is loaded. */
export function explainSelectionAdds(state: SelectionAddState, context: SelectionAddContext): SelectionAddExplanation[] | null {
  const out: SelectionAddExplanation[] = [];
  for (const direction of ADD_DIRECTION_ORDER) {
    const verdict = evaluateSelectionAddDirection(state, context, direction);
    if (!verdict) return null;
    out.push({
      direction, offered: verdict.candidate !== null,
      ...(verdict.reason ? { reason: verdict.reason } : {}), ...(verdict.fault ? { fault: verdict.fault.text } : {}),
      ...(verdict.mirror ? { mirror: verdict.mirror.text } : {}), ...(verdict.refusal ? { refusal: verdict.refusal.text } : {}),
      ...(verdict.lean ? { lean: verdict.lean.text } : {}),
    });
  }
  return out;
}

/** The store's fields an evaluation reads, for a subscription that selects exactly them. */
export function pickSelectionAddState(state: KeyboardState): SelectionAddState {
  return pickStateKeys(SELECTION_ADD_STATE_KEYS, state);
}

/**
 * The plus for the step (`dx`, `dy`) on `anchorId` (the selected key when null), performed as the viewport's plus does:
 * the key becomes the selection, the step's direction is evaluated in the layout shown, and the store commits the keys
 * it offers (`addKeyAtSelection`, the one add path). The new key's id, or why the plus is not offered.
 */
export function performSelectionAdd(dx: number, dy: number, anchorId: string | null): { added: string } | { error: string } {
  const board = resolveLoadedBoard();
  if (!board) return { error: 'no board is loaded' };
  if (anchorId !== null) {
    if (!getEffectiveSwitches(useKeyboardStore.getState(), board).some((sw) => sw.id === anchorId)) return { error: `no key named ${anchorId}` };
    useKeyboardStore.getState().setSelectedKey(anchorId);
  }
  const state = useKeyboardStore.getState();
  const adds = evaluateSelectionAdds(pickSelectionAddState(state), { activeBoard: board });
  const plus = adds?.find((c) => c.dx === Math.sign(dx) && c.dy === Math.sign(dy));
  if (!plus) return { error: `the viewport offers no plus in that direction on ${state.selectedKeyId ?? 'the default key'}` };
  state.addKeyAtSelection(plus.dx, plus.dy);
  return { added: plus.switches[0].id };
}
