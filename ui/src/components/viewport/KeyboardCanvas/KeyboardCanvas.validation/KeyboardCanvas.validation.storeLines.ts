/**
 * KeyboardCanvas.validation.storeLines -- the bar's lines for what the app's stores and acts hold: the thumb cluster
 * asked for and not shown, the refused and warned file acts, the placed screws, the refused Group act, and the Assign
 * panel's act waiting for a yes and its refusal. A fault that belongs to no board (a cluster file that fails
 * validation, the hardware gauge's misses) is no line of the bar: it is written to the log (`logReadout.appFaults.ts`).
 *
 * The public API is re-exported from `index.ts`.
 */

import type { AssignAsk, AssignMoved } from '@/stores/assignStore';
import { slideBlockerAt } from '../../flat/flatEdits/flatEdits.fastenerPlacement';
import type { HalfFastenerLayout } from '../../flat/flatEdits/flatEdits.types';
import type { LoopPoint } from '../../shell/shellEdits';
import type { Refusal } from '../../validation/refusalStore';
import type { ThumbClusterRefusal } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.view';
import { type RefusedGroupAct } from '@/stores/keyboardStore/selectionActions';
import { halfName } from '../../validation/halfName';
import { type CaseFailure } from '../../validation/types';

/** The bar's lines for the thumb cluster asked for and not shown (`thumbClusterRefusal`), a line on each half in play. */
export function thumbClusterFailures(
  refusal: ThumbClusterRefusal | null | undefined, inPlay: readonly ('left' | 'right')[],
): Record<'left' | 'right', CaseFailure[]> {
  const out: Record<'left' | 'right', CaseFailure[]> = { left: [], right: [] };
  for (const side of inPlay) {
    if (!refusal) continue;
    out[side].push({
      kind: 'thumb_cluster_refused',
      message: `${halfName(side)}: thumb cluster '${refusal.clusterId}' is not shown, the board's own is drawn in its place: ${refusal.reason}`,
      keyIds: [],
    });
  }
  return out;
}

/**
 * THE BOARD'S LINES, a line that belongs to no half (a file act, the board's height): each on every half in play, so
 * the twin rule makes it one card of both halves (`barCards.ts`), and on a one-body board the one half's card. A line
 * that names keys is no board's line: its keys stand on a half.
 */
export function onEveryHalf(lines: readonly CaseFailure[], inPlay: readonly ('left' | 'right')[]): Record<'left' | 'right', CaseFailure[]> {
  return { left: inPlay.includes('left') ? [...lines] : [], right: inPlay.includes('right') ? [...lines] : [] };
}

/** The bar's lines for a Save or Save As that was refused (`save_refused`), one each, the board's (`onEveryHalf`: a
 * file act belongs to no half), while the board it was for is the one shown. */
export function refusalFailures(
  refusal: Refusal | null, shownBoardId: string | null, inPlay: readonly ('left' | 'right')[],
): Record<'left' | 'right', CaseFailure[]> {
  if (!refusal || refusal.boardId !== shownBoardId) return { left: [], right: [] };
  return onEveryHalf(refusal.lines.map((line) => ({ kind: 'save_refused' as const, message: `Save refused: ${line}`, keyIds: [] })), inPlay);
}

/** The bar's lines for a Save that wrote an assignment the well cannot be posed from (`save_warned`), one each, placed
 * as the refusal's are. */
export function saveWarningFailures(
  warning: Refusal | null, shownBoardId: string | null, inPlay: readonly ('left' | 'right')[],
): Record<'left' | 'right', CaseFailure[]> {
  if (!warning || warning.boardId !== shownBoardId) return { left: [], right: [] };
  return onEveryHalf(warning.lines.map((line) => ({ kind: 'save_warned' as const, message: `Save warning: ${line}`, keyIds: [] })), inPlay);
}

/** The bar's lines for a key add that was refused (`act_refused`: a new key that stands in no cell of the table), placed
 * as the save refusal's are. The add is a fault of the app, not of the board: the plan made a key the table has no cell for. */
export function addRefusalFailures(
  refusal: Refusal | null, shownBoardId: string | null, inPlay: readonly ('left' | 'right')[],
): Record<'left' | 'right', CaseFailure[]> {
  if (!refusal || refusal.boardId !== shownBoardId) return { left: [], right: [] };
  return onEveryHalf(refusal.lines.map((line) => ({
    kind: 'act_refused' as const,
    message: line,
    keyIds: [],
    recommendation: 'Nothing was added. A fault of the app, not of the board: the add planned a key the table has no cell for. Report the board and the key.',
  })), inPlay);
}

/** The bar's lines for a keymap edit that was refused (`keymap_refused`), placed as the save refusal's are. */
export function keymapRefusalFailures(
  refusal: Refusal | null, shownBoardId: string | null, inPlay: readonly ('left' | 'right')[],
): Record<'left' | 'right', CaseFailure[]> {
  if (!refusal || refusal.boardId !== shownBoardId) return { left: [], right: [] };
  return onEveryHalf(refusal.lines.map((line) => ({ kind: 'keymap_refused' as const, message: `Keymap edit refused: ${line}`, keyIds: [] })), inPlay);
}

/** The bar's lines for the Assign panel's act: the one waiting for a yes (`assign_ask`, its fix Go ahead or Cancel with
 * every rename behind its info), why the last act did not happen (`assign_refused`, no fix) and the thumb keys the last
 * act moved when its change of primary did not hold them (`assign_moved`, the keys lit, no fix). An act belongs
 * to no half: the ask and the refusal are the board's (`onEveryHalf`), and the moved keys' line, which names keys of
 * either half, stands on the first half in play; each while the board the panel works on is the one shown. */
export function assignLineFailures(
  ask: AssignAsk | null, refusal: string | null, moved: AssignMoved | null, assignBoardId: string | null, shownBoardId: string | null,
  inPlay: readonly ('left' | 'right')[],
): Record<'left' | 'right', CaseFailure[]> {
  if (assignBoardId === null || assignBoardId !== shownBoardId || inPlay.length === 0) return { left: [], right: [] };
  const out = onEveryHalf([
    ...(ask ? [{ kind: 'assign_ask' as const, message: ask.line, keyIds: [], fix: { kind: 'ask' as const, renames: ask.renames } }] : []),
    ...(refusal ? [{ kind: 'assign_refused' as const, message: refusal, keyIds: [] }] : []),
  ], inPlay);
  if (moved) out[inPlay[0]].push({ kind: 'assign_moved', message: moved.line, keyIds: [...moved.keyIds] });
  return out;
}

/** The bar's lines for a half's placed screw holes (a set the user placed, as the half builds it) whose boss stands on
 * a socket footprint or, for the faceplate's in Grow Outline, the PCB: the test the screw gizmo's slide stops by
 * (`slideBlockerAt`). The screw is drawn where it was put; the line names the collision. */
export function placedScrewFailures(
  side: 'left' | 'right', layout: HalfFastenerLayout | null, footprints: readonly (readonly LoopPoint[])[] | null,
): CaseFailure[] {
  if (!layout) return [];
  const radius = layout.bossDiameterMm / 2;
  const sets = [
    { set: 'faceplate', holes: layout.placement.faceplate ? layout.builtFaceplate : [], pcb: layout.pcb ? { keepOut: layout.pcb, column: layout.bossWall.face } : null },
    { set: 'baseplate', holes: layout.placement.baseplate ? layout.placedBaseplate ?? [] : [], pcb: null },
  ];
  return sets.flatMap(({ set, holes, pcb }) => holes.flatMap((hole, i) => {
    const blocker = slideBlockerAt(hole, radius, footprints ?? [], pcb);
    if (!blocker) return [];
    return [{
      kind: 'screw_blocked' as const,
      message: `${halfName(side)}: ${set} screw ${i + 1} at (${hole.x.toFixed(1)}, ${hole.y.toFixed(1)}) stands `
        + `${blocker === 'pcb' ? 'over the PCB: its boss would cut into it' : 'on a socket: its boss would be set into the socket'}`,
      keyIds: [],
    }];
  }));
}

/** The bar's line for an act the selection was refused, on each half its members stand on: a Group act, one line; a
 * Snap to Surface, one line a part it left where it stands, which a click on the line selects. */
export function refusedActFailures(refused: RefusedGroupAct | null, side: 'left' | 'right'): CaseFailure[] {
  if (!refused || !refused.sides.includes(side)) return [];
  if (refused.act === 'snap') {
    return (refused.parts ?? []).filter((p) => p.side === side).map((p) => ({
      kind: 'act_refused' as const,
      message: `${halfName(side)}: ${p.name}: ${p.reason}`,
      keyIds: [],
      partId: p.id,
      recommendation: 'Nothing was snapped: the part keeps its seat. Turn it to face a wall that holds it, or move it onto a wall, and snap again.',
    }));
  }
  return [{
    kind: 'act_refused',
    message: `${halfName(side)}: the selection's Group ${refused.act} is refused: ${refused.reason}`,
    keyIds: [],
  }];
}
