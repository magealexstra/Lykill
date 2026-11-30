/**
 * Align in the Edit menu's nudge card: the set the Align buttons act on, why a button is off, and the action itself.
 * The set is the Ctrl-click group when more than one member is selected (keys and parts set in the faceplate; a part on
 * a wall or the PCB greys the buttons), else the Layer scope's lines (a matrix key's: the hand's columns; a thumb key's:
 * its cluster's thumb rows, as the Row scope holds them, every button acting on each row), else
 * the row or column scope's set as the assignment resolves it (`assignmentRowsColumns.ts`). A part is read by its band
 * and spaced by THE GAP RULE (`EditNudgeSection.alignMath.ts`); it is written through the part's seat, as its nudge is. The maths is
 * `EditNudgeSection.alignMath.ts`; a column scope's set with no direction runs vertical, a row scope's horizontal, a
 * free group's along its larger extent. The matrix scope packs every column of the hand (Top / Bottom); the other
 * buttons are off there.
 *
 * Every key is read where the shown layout has it (the viewport's published key nodes) in the Nudge Frame the card's
 * selector names (`EditNudgeSection.alignFrame.ts`: World, Board or Part, the steppers' own frames), so Left and Right
 * are across the frame's x and Top and Bottom along its y; in Part a cluster turned on the board reads straight. The
 * maths runs in that plan and its shifts are carried back into each key's Board frame for the write: the key
 * overrides as the nudge arrows write them (`shiftMembers`, one undo step), the move laid by the level shown: the
 * switch's place, the Hand Pose's `handMove`, or in the welled engine the six move fields laid after the pose. In the
 * welled engine Top and Bottom on a matrix column pack it along its line at the standard spacing; edges there would
 * collapse the posed column. Thumb keys in the welled engine are read the same way and written the same way: each
 * key's own move, as a nudge of it writes, never the cluster's shape or the board's saved move; a thumb row (the Row
 * scope's, or each row of the Layer scope) packs along its line as a finger row does, while the edge buttons of a free
 * group of thumb keys never pack (`AlignContext.edgesPack`), so Bottom on that group moves it along the frame's y alone. Distribute and Step
 * set a thumb key's height along its cluster's normal (`clusterNormalOf`, carried into the frame); the shift written
 * carries the component that lands it there.
 *
 * A press that moves nothing writes no undo step and says so (`ALIGN_MOVED_NOTHING`).
 *
 * THE ALIGN SOURCE (`AlignSource`): a set Align reads from elsewhere than the keyboard's selection, handed in as the
 * picker takes a `PickerSource`: the set read in its frame with the maths' context, the ops it never takes, and the
 * writer of its shifts. The buttons, their reasons, the press and the maths are this file's and `alignMath.ts`'s for
 * every source; the keyboard's own selection (scopes, twins, the welled engine) is read here with no source. A craft's
 * group is the one source (`EditNudgeSection.alignCraft.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import * as THREE from 'three';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { resolveLoadedBoard, resolveShownBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { shownAssignmentOf } from '@/stores/keyboardStore/keyboardStore.assignmentEdits';
import { mirrorKeyPairs } from '@/stores/keyboardStore/selectionActions/selectionActions.mirror';
import { moveLevelShown, type MoveLevel } from '@/stores/keyboardStore/selectionActions/selectionActions.keyPlaces';
import { thumbShapeFrameTurn } from '@/stores/keyboardStore/selectionActions/selectionActions.thumbFrame';
import { readShownKeyPoses } from '@/components/viewport/SelectionGizmo';
import { readStopLines } from '@/components/viewport/SelectionGizmo/SelectionGizmo.stopLines';
import {
  scopeSetIdsNow, scopeSetIdsOf, selectedKeySetOf, selectedPartsOf, selectionTargetIdsOf,
} from '@/stores/keyboardStore/selectionActions';
import { boardPitchMm } from '@/data/keyPitch';
import { type AssignmentLike, type FlatPositions, orderColumnKeys } from '@/data/assignmentRowsColumns';
import type { LykillHand } from '@/types/lykillBoard';
import {
  type AlignContext, type AlignEdge, type AlignKey, type AlignOp, type AlignPositions, alignOutcome, edgesPackOf, freeRunAxis, packLine, type RunAxis,
} from './EditNudgeSection.alignMath';
import { type AlignFrame, alignFrameOf, type FramedKeys, framedKeysOf, framedPartsOf } from './EditNudgeSection.alignFrame';
import { partCategoryOf } from '@/components/viewport/mountToWall/mountToWall.standing';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import { type PitchMm } from '@/data/keyPitch.footprints';

/** The line the card shows when a press moved nothing (and wrote no undo step). */
export const ALIGN_MOVED_NOTHING = 'Align moved nothing: the set is already aligned';

/** The line the card shows when the step holder cut a press to nothing (the collisions bar names the pair in the way). */
export const ALIGN_HELD_BY_CONTACT = 'Align moved nothing: a neighbouring key holds it (the collisions bar names the pair)';

/** The line the card shows when the Nudge Frame is a key's and no key of the set is drawn, so no frame can be read. */
const NO_FRAME = 'Align cannot read the set: none of its keys is drawn, so the Nudge Frame has no axes.';

/** Every Align button, in the card's order. */
const ALIGN_OPS: readonly AlignOp[] = ['left', 'right', 'top', 'bottom', 'centre', 'distribute', 'step'];

/** A move shorter than this (mm) is no move: the writers round to a thousandth, so a finer shift writes nothing. */
const MOVE_EPS_MM = 1e-3;

/** The pitch Align and the pack space keys at: the board's native one, or the picked switch's with Remap to switch pitch on (`boardPitchMm`). */
function alignPitchMm(): PitchMm {
  const k = useKeyboardStore.getState();
  return boardPitchMm(resolveLoadedBoard(), k.switchType, k.remapToSwitchPitch);
}

/** The shown key nodes of both halves by id (the app's layout as drawn, half frame), or null with no canvas. */
function shownNodesById() {
  const shown = readShownKeyPoses();
  return shown ? new Map([...shown.leftNodes, ...shown.rightNodes].map((n) => [n.keyId, n])) : null;
}

/**
 * The assignment rows and columns resolve against (the board's, as shown) and the flat positions they order by (the
 * shown layout's). Null with no assignment in play.
 */
function scopeSource(): { assignment: AssignmentLike; positions: FlatPositions } | null {
  const board = useBoardStore.getState().activeBoard;
  const assignment = board ? shownAssignmentOf(useKeyboardStore.getState().assignmentEditsByBoard, board) : undefined;
  if (!board || !assignment) return null;
  const nodes = shownNodesById();
  const positions: FlatPositions = new Map(board.switches.map((sw) => {
    const n = nodes?.get(sw.id);
    return [sw.id, n ? { x: n.position[0], y: n.position[1] } : { x: sw.x, y: sw.y }];
  }));
  return { assignment, positions };
}

/** The twins under Both Halves of `ids`, as `[id, twin]` pairs. */
function twinPairsOf(ids: readonly string[]): [string, string][] {
  return mirrorKeyPairs(useKeyboardStore.getState(), ids);
}

/** The level that owns the moves shown now (`moveLevelShown`): the welled engine, the flat Hand Pose or the place level. */
function levelNow(): MoveLevel {
  return moveLevelShown(useKeyboardStore.getState(), resolveLoadedBoard());
}

/** One hand's finger columns, each ordered along it. */
interface MatrixLines {
  hand: LykillHand;
  columns: string[][];
}

/**
 * The keys an Align acts on. `run` is the fallback run of a set whose centres give no direction (null: a free
 * group, read from its extent). `matrix` is set for the matrix (Layer) scope: the selected key's hand as columns.
 * `thumbRows` is set for the thumb cluster (Layer) scope: the cluster's keys on the selected key's half as its thumb
 * rows.
 */
interface AlignTarget {
  ids: string[];
  /** The parts of the set: with the keys, its members. */
  parts: SelectedPart[];
  run: RunAxis | null;
  matrix: MatrixLines | null;
  thumbRows: string[][] | null;
}

/** The hand the assignment in play puts `keyId` in (a finger column, a thumb row or a thumb), or null. */
function handOfKey(keyId: string): LykillHand | null {
  const source = scopeSource();
  if (!source) return null;
  for (const hand of ['left', 'right'] as const) {
    const h = source.assignment.hands[hand];
    if (!h) continue;
    if (Object.values(h.columns ?? {}).some((keys) => keys?.includes(keyId))) return hand;
    if (h.thumbs?.includes(keyId) || h.thumbRows?.some((row) => row.includes(keyId))) return hand;
  }
  return null;
}

/**
 * `hand`'s finger columns from the assignment in play (`assignmentRowsColumns.ts`), every one ordered along it. Null
 * with no assignment or no finger key in the hand.
 */
function matrixLinesOf(hand: LykillHand): MatrixLines | null {
  const source = scopeSource();
  const h = source?.assignment.hands[hand];
  if (!source || !h) return null;
  const columns = Object.values(h.columns ?? {})
    .map((keys) => orderColumnKeys(keys ?? [], source.positions))
    .filter((keys) => keys.length > 0);
  return columns.length === 0 ? null : { hand, columns };
}

/**
 * The thumb cluster the Layer scope holds for a selected thumb key (`selectionTargetIdsOf`: the cluster's keys on its
 * half the edit scope lets move) as its thumb rows: each key's row as the Row scope holds it (`scopeSetIdsOf`, the
 * assignment's thumb rows with the keys the user added), kept to the cluster's keys. Null with no key in the cluster.
 */
function thumbRowsOfLayer(): string[][] | null {
  const k = useKeyboardStore.getState();
  const board = resolveLoadedBoard();
  const ids = selectionTargetIdsOf(k);
  if (!board || !k.selectedKeyId || ids.length === 0) return null;
  const inLayer = new Set(ids);
  const rows: string[][] = [];
  const placed = new Set<string>();
  for (const id of ids) {
    if (placed.has(id)) continue;
    const row = (scopeSetIdsOf({ ...k, selectedKeyId: id, selectionScope: 'row' }, board) ?? [id]).filter((m) => inLayer.has(m) && !placed.has(m));
    if (!row.includes(id)) row.push(id);
    row.forEach((m) => placed.add(m));
    rows.push(row);
  }
  return rows;
}

function alignTargetOf(): AlignTarget | null {
  const k = useKeyboardStore.getState();
  const selected = selectedKeySetOf(k);
  const parts = selectedPartsOf(k);
  if (selected.length + parts.length > 1) return { ids: selected, parts, run: null, matrix: null, thumbRows: null };
  if (k.selectionScope === 'layer') {
    if (!k.selectedKeyId) return null;
    // A thumb key's layer is its cluster, aligned row by row; a matrix key's the hand's matrix, column by column.
    if (thumbCountOf([k.selectedKeyId]) > 0) {
      const thumbRows = thumbRowsOfLayer();
      return thumbRows ? { ids: thumbRows.flat(), parts: [], run: 'x', matrix: null, thumbRows } : null;
    }
    const hand = handOfKey(k.selectedKeyId);
    const matrix = hand ? matrixLinesOf(hand) : null;
    return matrix ? { ids: matrix.columns.flat(), parts: [], run: null, matrix, thumbRows: null } : null;
  }
  const scoped = scopeSetIdsNow(k);
  if (scoped && scoped.length > 1) return { ids: scoped, parts: [], run: k.selectionScope === 'column' ? 'y' : 'x', matrix: null, thumbRows: null };
  return null;
}

/** How many of `ids` are thumb keys (the shown board's assigned thumbs, either hand). */
function thumbCountOf(ids: readonly string[]): number {
  const loaded = resolveLoadedBoard();
  const shown = loaded ? resolveShownBoard(useKeyboardStore.getState(), loaded) : null;
  const thumbs = new Set((['left', 'right'] as const).flatMap((hand) => shown?.assignment?.hands[hand]?.thumbs ?? []));
  return ids.filter((id) => thumbs.has(id)).length;
}

/** How many keys `op` needs: Distribute and Step three, the rest two. */
const keysNeededBy = (op: AlignOp): number => (op === 'distribute' || op === 'step' ? 3 : 2);

/** The button's name for a message. */
const NAME_OF: Record<AlignOp, string> = {
  left: 'Align Left', right: 'Align Right', top: 'Align Top', bottom: 'Align Bottom', centre: 'Align Centre',
  distribute: 'Distribute', step: 'Step',
};

/**
 * Why `op` cannot act on the set now, or null when it can. The card greys the button with this text and the action
 * refuses with it. The set must hold enough keys (Distribute and Step three, the rest two); the matrix scope takes Top
 * and Bottom alone; in the welled engine a set is matrix keys or thumb keys, never both; Step steps the height of
 * thumb keys in the welled view and is off everywhere else (a plane holds no height, a posed matrix key is never moved
 * in height).
 */
function alignReasonOf(op: AlignOp): string | null {
  const board = useBoardStore.getState().activeBoard;
  if (!board || shownAssignmentOf(useKeyboardStore.getState().assignmentEditsByBoard, board) === undefined) {
    return 'Align is off: it reads the board\'s assignment of rows and columns, and this board has none (no PCB board has one; assign a layout board with Homing to give it one).';
  }
  const target = alignTargetOf();
  const lines = target?.matrix?.columns ?? target?.thumbRows;
  const count = target ? (lines ? Math.max(0, ...lines.map((c) => c.length)) : target.ids.length + target.parts.length) : 0;
  if (!target || count < 2) return 'Align is off: select two or more keys and parts in the faceplate (or a row, column, matrix or thumb cluster scope with two or more keys in a line).';
  const state = useKeyboardStore.getState();
  if (target.parts.some((p) => partCategoryOf(state, p) !== 'faceplate')) {
    return 'Align is off: it spaces keys and parts set in the faceplate, and the selection holds a part on a wall or on the PCB. A part there moves along its wall or plane with the steppers.';
  }
  if (target.matrix) {
    return op === 'top' || op === 'bottom' ? null
      : `${NAME_OF[op]} is off on the matrix scope: its Top and Bottom pack every column of the hand. Select a row, a column or keys for the others.`;
  }
  if (count < keysNeededBy(op)) {
    return target.thumbRows
      ? `${NAME_OF[op]} is off on the thumb cluster: it needs a thumb row of ${keysNeededBy(op)} or more keys.`
      : `${NAME_OF[op]} is off: it needs ${keysNeededBy(op)} or more keys.`;
  }
  const welled = levelNow() === 'welled';
  const thumbs = thumbCountOf(target.ids);
  if (welled && thumbs > 0 && thumbs < target.ids.length) {
    return 'Align is off: in the welled view the set is matrix keys or thumb keys, not both together.';
  }
  if (op === 'step' && !(welled && thumbs === target.ids.length && target.parts.length === 0)) {
    return 'Step is off: it steps height, which only the thumb keys of the welled view hold (a plane holds none, a posed matrix key is never moved in height, and a part in the faceplate is never stepped).';
  }
  return null;
}

/** THE ALIGN SOURCE (see the header): one set Align reads, besides the keyboard's selection. */
export interface AlignSource {
  /** What the set's members are called in a reason ("parts"). */
  noun: string;
  /** The ops the source never takes: the card hides their buttons. */
  hiddenOps: readonly AlignOp[];
  /** The set read in the frame chosen, with the context the maths runs in; or why it cannot be read. */
  set: { keys: AlignKey[]; ctx: AlignContext } | { refused: string };
  /** The places the maths came to (in the frame) written as the members' moves, one undo step: null when it went
   * through, else the card's line (`ALIGN_MOVED_NOTHING` when no member moves). */
  write: (positions: AlignPositions) => string | null;
}

/** Why `op` cannot act on `source`'s set now, or null when it can: a hidden op, a set that cannot be read, too few members. */
function sourceReasonOf(op: AlignOp, source: AlignSource): string | null {
  if (source.hiddenOps.includes(op)) return `${NAME_OF[op]} is off here.`;
  if ('refused' in source.set) return source.set.refused;
  const needed = keysNeededBy(op);
  return source.set.keys.length < needed ? `${NAME_OF[op]} is off: it needs ${needed} or more ${source.noun}.` : null;
}

/** `op` on `source`'s set: the maths on the set as read, then the source's writer; or the refusal. */
function alignFromSource(op: AlignOp, source: AlignSource): string | null {
  const refused = sourceReasonOf(op, source);
  if (refused !== null || 'refused' in source.set) return refused;
  const outcome = alignOutcome(op, source.set.keys, source.set.ctx);
  return 'refused' in outcome ? outcome.refused : source.write(outcome.positions);
}

/** Why each Align button is off now (null: on); follows the selection, the scope, the assignment, the level and the key
 * overrides, or the `source` handed in. */
export function useAlignReasons(source?: AlignSource): Record<AlignOp, string | null> {
  const selectedKeyId = useKeyboardStore((s) => s.selectedKeyId);
  const selectedKeyIds = useKeyboardStore((s) => s.selectedMembers);
  const selectionScope = useKeyboardStore((s) => s.selectionScope);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const assignmentEdits = useKeyboardStore((s) => s.assignmentEditsByBoard);
  const keyOverrides = useKeyboardStore((s) => s.keyOverrides);
  const ergonomicMode = useKeyboardStore((s) => s.ergonomicMode);
  const useStandardPcb = useKeyboardStore((s) => s.useStandardPcb);
  const flatHandPose = useKeyboardStore((s) => s.flatHandPose);
  const parts = useKeyboardStore((s) => s.parts);
  return useMemo(
    () => Object.fromEntries(ALIGN_OPS.map((op) => [op, source ? sourceReasonOf(op, source) : alignReasonOf(op)])) as Record<AlignOp, string | null>,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- store reads invalidate; callee reads them
    [source, selectedKeyId, selectedKeyIds, selectionScope, activeBoard, assignmentEdits, keyOverrides, ergonomicMode, useStandardPcb, flatHandPose, parts],
  );
}

/** The edge `op` is on the other half under Both Halves: Left is Right there; every other op is the same. */
const MIRRORED_OP: Record<AlignOp, AlignOp> = {
  left: 'right', right: 'left', top: 'top', bottom: 'bottom', centre: 'centre', distribute: 'distribute', step: 'step',
};

/** The mirrored edge of a matrix pack (`MIRRORED_OP` for the edges). */
const MIRRORED_EDGE: Record<AlignEdge, AlignEdge> = { left: 'right', right: 'left', top: 'top', bottom: 'bottom' };

/** The least `z` of a cluster's normal Align will step heights along: a cluster standing steeper has no height to step. */
const MIN_NORMAL_Z = 0.2;

/**
 * The normal of the cluster `keyId` is drawn in, in the frame a shift is written in (the one `thumbShapeFrameTurn`
 * carries into the cluster's flat frame): the third row of that turn, so a shift `s` changes the key's height along
 * the normal by `normal . s`. The board's up where the key is not drawn in a rigid cluster.
 */
function clusterNormalOf(keyId: string): THREE.Vector3 {
  const toFlat = thumbShapeFrameTurn(useKeyboardStore.getState(), keyId);
  if (!toFlat) return new THREE.Vector3(0, 0, 1);
  const m = new THREE.Matrix3().setFromMatrix4(toFlat).elements;
  return new THREE.Vector3(m[2], m[5], m[8]).normalize();
}

/**
 * The keys of a set as Align reads them in the Nudge Frame (`alignFrame.ts`), each key's turn from a vector of the
 * frame into its Board (the frame a shift is written in), and the cluster normal of each thumb key in the frame's axes
 * (empty for any other key).
 */
interface ReadKeys extends FramedKeys {
  normals: Map<string, THREE.Vector3>;
}

/** The keys `ids` and the faceplate parts `parts` read in `frame`; thumb keys of the welled view also carry their height
 * along their cluster's normal (`AlignKey.z`), a part none (it shifts in the plan only). */
function readKeysOf(ids: readonly string[], parts: readonly SelectedPart[], thumbs: boolean, frame: AlignFrame): ReadKeys {
  const read = framedKeysOf(ids, frame);
  const placed = framedPartsOf(parts, frame);
  const normals = new Map(thumbs ? read.keys.map((key): [string, THREE.Vector3] => [
    key.id, clusterNormalOf(key.id).applyQuaternion(read.toBoard.get(key.id)!.clone().invert()),
  ]) : []);
  return {
    keys: [...read.keys.map((key) => (thumbs ? { ...key, z: new THREE.Vector3(key.x, key.y, key.z ?? 0).dot(normals.get(key.id)!) } : key)), ...placed.keys],
    toBoard: new Map([...read.toBoard, ...placed.toBoard]),
    normals,
  };
}

/**
 * The aligned places written as each key's shift (one undo step): the shift the maths came to in the frame, carried
 * into the key's Board frame (`read.toBoard`). A key whose move is under `MOVE_EPS_MM` is left out; with none left
 * nothing is written and the press says so. Where Align sets a thumb key's height (`heights`, along the cluster normal
 * in `normals`, in the frame's axes), the shift's z is the part that lands the key on that height at its new plan
 * place; every other key moves in the frame's plan alone.
 */
function writeMoves(
  positions: AlignPositions, read: Pick<ReadKeys, 'keys' | 'toBoard'>, parts: readonly SelectedPart[],
  heights: Readonly<Record<string, number>> = {}, normals: ReadonlyMap<string, THREE.Vector3> = new Map(),
): string | null {
  const shifts: Record<string, [number, number, number]> = {};
  for (const key of read.keys) {
    const to = positions[key.id];
    if (!to) continue;
    const [dx, dy] = [to.x - key.x, to.y - key.y];
    const height = heights[key.id];
    const normal = normals.get(key.id);
    let dz = 0;
    if (height !== undefined && normal && key.z !== undefined) {
      if (Math.abs(normal.z) < MIN_NORMAL_Z) return `${key.id}'s cluster stands too steep to step heights along its normal.`;
      dz = (height - key.z - dx * normal.x - dy * normal.y) / normal.z;
    }
    if (Math.hypot(dx, dy, dz) < MOVE_EPS_MM) continue;
    const board = new THREE.Vector3(dx, dy, dz).applyQuaternion(read.toBoard.get(key.id)!);
    shifts[key.id] = [board.x, board.y, board.z];
  }
  // A part in the faceplate rides its key's pose, never its key's move, so every member's shift is its own.
  if (Object.keys(shifts).length === 0) return ALIGN_MOVED_NOTHING;
  if (useKeyboardStore.getState().shiftMembers(shifts, parts)) return null;
  // The move was asked for and the step holder cut it to nothing: a neighbour is in the way, and the bar names it.
  return readStopLines().length > 0 ? ALIGN_HELD_BY_CONTACT : ALIGN_MOVED_NOTHING;
}

/**
 * Align the selected set by `op`: one undoable step, or a message (a refusal, or `ALIGN_MOVED_NOTHING`), or null when it
 * went through. Left is -x, Top +y. Under Both Halves the twins are aligned as a set of their own with the mirrored op
 * (Left on one half is Right on the other; Top, Bottom, Centre, Distribute and Step are the same on both), so each half
 * spaces by its own footprints; under Left or Right the one half alone. With a `source`, its set alone.
 */
export function alignSelection(op: AlignOp, source?: AlignSource): string | null {
  if (source) return alignFromSource(op, source);
  const target = alignTargetOf();
  if (!target) return null;
  const refused = alignReasonOf(op);
  if (refused) return refused;
  const level = levelNow();
  if (target.matrix) return alignMatrix(op === 'top' ? 'top' : 'bottom', target.matrix);
  const thumbs = level === 'welled' && thumbCountOf(target.ids) > 0;
  if (target.thumbRows) return alignThumbRows(op, target.thumbRows, thumbs);
  const frame = alignFrameOf(target.ids, target.parts);
  if (!frame) return NO_FRAME;
  const own = readKeysOf(target.ids, target.parts, thumbs, frame);
  const { switchType } = useKeyboardStore.getState();
  const ctx = {
    switchType, pitch: alignPitchMm(), fallback: target.run ?? freeRunAxis(own.keys), heights: thumbs,
    edgesPack: edgesPackOf(target.run, thumbCountOf(target.ids)),
  };
  const outcome = alignOutcome(op, own.keys, ctx);
  if ('refused' in outcome) return outcome.refused;
  const pairs = twinPairsOf(target.ids);
  // A part shared by both halves (`halves` both) is drawn on the other half too: the twin set holds it there, for the
  // maths alone. Its one seat is written from this half's reading; the twin's reading of it moves nothing.
  const twinParts = twinPartsOf(target.parts);
  const twinFrame = alignFrameOf(pairs.map(([, twinId]) => twinId), twinParts, pairs.find(([id]) => id === frame.anchorId)?.[1]);
  const twin = twinFrame ? readKeysOf(pairs.map(([, twinId]) => twinId), twinParts, thumbs, twinFrame) : null;
  const sharedIds = new Set(twinParts.map((p) => p.id));
  const positions = { ...outcome.positions };
  const heights = { ...outcome.heights };
  if (twin && twin.keys.length >= keysNeededBy(op)) {
    const mirrored = alignOutcome(MIRRORED_OP[op], twin.keys, ctx);
    if ('refused' in mirrored) return mirrored.refused;
    Object.assign(positions, Object.fromEntries(Object.entries(mirrored.positions).filter(([id]) => !sharedIds.has(id))));
    Object.assign(heights, mirrored.heights);
  }
  const both = {
    keys: [...own.keys, ...(twin?.keys.filter((k) => !sharedIds.has(k.id)) ?? [])],
    toBoard: new Map([...own.toBoard, ...(twin?.toBoard ?? [])]),
  };
  return writeMoves(positions, both, target.parts, heights, new Map([...own.normals, ...(twin?.normals ?? [])]));
}

/** `parts` on the other half: each part shared by both halves (`PartInstance.halves` both), read on the half it is not
 * selected on. */
function twinPartsOf(parts: readonly SelectedPart[]): SelectedPart[] {
  const { parts: listed } = useKeyboardStore.getState();
  return parts.filter((p) => listed.find((l) => l.id === p.id)?.halves === 'both').map((p): SelectedPart => ({ id: p.id, side: p.side === 'left' ? 'right' : 'left' }));
}

/**
 * The thumb cluster (Layer) scope: `op` on EVERY thumb row of the cluster with enough keys for it, each row a set of its
 * own read in the one frame of the cluster (as a row scope's Align reads one row, and its edges pack as a row's do). Under Both
 * halves the twin cluster's rows take the mirrored op (`MIRRORED_OP`) in the mirrored frame. One history step for all of
 * it. `heights`: the cluster is drawn welled, so Distribute and Step set heights along its normal.
 */
function alignThumbRows(op: AlignOp, rows: readonly string[][], heights: boolean): string | null {
  const ids = rows.flat();
  const frame = alignFrameOf(ids, []);
  if (!frame) return NO_FRAME;
  const { switchType } = useKeyboardStore.getState();
  const ctx = { switchType, pitch: alignPitchMm(), fallback: 'x' as const, heights, edgesPack: true };
  const pairs = twinPairsOf(ids);
  const twinOf = new Map(pairs);
  const twinIds = pairs.map(([, twinId]) => twinId);
  const twinFrame = pairs.length > 0 ? alignFrameOf(twinIds, [], frame.anchorId ? twinOf.get(frame.anchorId) : undefined) : null;
  const sets = [
    { read: readKeysOf(ids, [], heights, frame), rows, op },
    ...(twinFrame
      ? [{ read: readKeysOf(twinIds, [], heights, twinFrame), rows: rows.map((row) => row.flatMap((id) => twinOf.get(id) ?? [])), op: MIRRORED_OP[op] }]
      : []),
  ];
  const positions: AlignPositions = {};
  const stepped: Record<string, number> = {};
  for (const set of sets) {
    const keyOf = new Map(set.read.keys.map((key) => [key.id, key]));
    for (const row of set.rows) {
      const keys = row.flatMap((id) => keyOf.get(id) ?? []);
      if (keys.length < keysNeededBy(set.op)) continue;
      const outcome = alignOutcome(set.op, keys, ctx);
      if ('refused' in outcome) return outcome.refused;
      Object.assign(positions, outcome.positions);
      Object.assign(stepped, outcome.heights);
    }
  }
  if (Object.keys(positions).length === 0) return `No thumb row of this cluster holds ${keysNeededBy(op)} or more keys.`;
  const read = {
    keys: sets.flatMap((set) => set.read.keys),
    toBoard: new Map(sets.flatMap((set) => [...set.read.toBoard])),
  };
  return writeMoves(positions, read, [], stepped, new Map(sets.flatMap((set) => [...set.read.normals])));
}

/**
 * The matrix (Layer) scope: Top / Bottom pack EVERY column of the hand along its own line from its top (bottom) key.
 * Under Both halves the other hand's columns pack to the mirrored edge. One history step for all of it.
 */
function alignMatrix(edge: 'top' | 'bottom', matrix: MatrixLines): string | null {
  const { switchType } = useKeyboardStore.getState();
  const pitch = alignPitchMm();
  const read: FramedKeys = { keys: [], toBoard: new Map() };
  const positions: AlignPositions = {};
  const packHand = (lines: MatrixLines, at: AlignEdge, frame: AlignFrame) => {
    for (const line of lines.columns) {
      if (line.length < 2) continue;
      const column = framedKeysOf(line, frame);
      read.keys.push(...column.keys);
      column.toBoard.forEach((turn, id) => read.toBoard.set(id, turn));
      Object.assign(positions, packLine(column.keys, 'y', at === 'top', switchType, pitch));
    }
  };
  const ids = matrix.columns.flat();
  const frame = alignFrameOf(ids, []);
  if (!frame) return NO_FRAME;
  packHand(matrix, edge, frame);
  const pairs = twinPairsOf(ids);
  if (pairs.length > 0) {
    const other = matrixLinesOf(matrix.hand === 'left' ? 'right' : 'left');
    const twinFrame = other ? alignFrameOf(other.columns.flat(), [], pairs.find(([id]) => id === frame.anchorId)?.[1]) : null;
    if (other && twinFrame) packHand(other, MIRRORED_EDGE[edge], twinFrame);
  }
  if (Object.keys(positions).length === 0) return 'No column of this hand holds two or more keys.';
  return writeMoves(positions, read, []);
}
