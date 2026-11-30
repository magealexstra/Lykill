/**
 * The thumb cluster clearance on the half's placed nodes: the finger rows from home, the bottom finger row, the height
 * drop, and the push that clears the cluster from the finger keys (on a well along the thumb's line, after the moves;
 * in plan in board -Y, before them).
 * Public API through `index.ts`.
 */

import type { KeyNode } from '@/types/keyboardTypes';
import { solveThumbClusterClearance, THUMB_CLEARANCE_MAX_OFFSET_MM, withStage } from '../../boardWellPose';
import type { PlanKeepOut } from '../../boardWellPose/boardWellPose.footprint';
import type { KeepOutSpec, ThumbClearanceKey, ThumbClearancePair } from '../../boardWellPose';
import {
  solveThumbClusterHeightDrop, thumbClearanceFingersOf, type PlanDirection, type ThumbClearanceFingers, type ThumbHeightDropResult,
} from '../../boardWellPose/boardWellPose.thumbClearance';
import type { ThumbAssemblyResult } from './fingerColumnKinematics.thumbAssembly.types';

function clearanceKeyOf(node: KeyNode): ThumbClearanceKey {
  return {
    keyId: node.keyId,
    label: node.label || node.keyId,
    position: node.position,
    rotation: node.rotation,
    unitWidth: node.unitWidth,
    unitHeight: node.unitHeight,
  };
}

const pairLabel = (pair: ThumbClearancePair | undefined): string | undefined =>
  pair ? `${pair.thumbLabel} x ${pair.fingerLabel}` : undefined;

/**
 * Each finger key's row counted from its column's home key, from the assigned
 * columns' flat key positions (no matrix row is read): 0 at the
 * home key's Y, +1 per key nearer the palm, -1 per key beyond it. Rows of
 * different columns line up at their home keys, as a matrix's rows do. A
 * column whose home key stands outside it (`homeGivenAway`) keeps row 0 for
 * the key's place, empty: its keys nearer the palm count from 1.
 */
export function fingerRowsFromHome(
  keys: ReadonlyArray<{ keyId: string; column: string; y: number }>,
  columnHomeY: Readonly<Record<string, number>>,
  homeGivenAway: ReadonlySet<string>,
): Map<string, number> {
  const out = new Map<string, number>();
  const byColumn = new Map<string, Array<{ keyId: string; y: number }>>();
  for (const k of keys) {
    const list = byColumn.get(k.column) ?? [];
    list.push(k);
    byColumn.set(k.column, list);
  }
  for (const [column, list] of byColumn) {
    const homeY = columnHomeY[column];
    const beyondHome = homeY === undefined ? 0 : list.filter((k) => k.y > homeY + 1e-6).length;
    const emptyHomeRow = homeGivenAway.has(column) ? 1 : 0;
    [...list].sort((a, b) => b.y - a.y)
      .forEach((k, i) => out.set(k.keyId, i - beyondHome + (i >= beyondHome ? emptyHomeRow : 0)));
  }
  return out;
}

/**
 * The half's bottom finger row, the height rule's row: the LOWEST row (greatest
 * `rowFromHome`, `fingerRowsFromHome`) that at least two finger columns share.
 * A lone key below it -- lily58-pro's `[`, a column of its own -- is not a row. Falls back to every finger key's
 * lowest row when no row is shared (a one-column board). Keys with no row are
 * not finger keys and are left out.
 */
function bottomFingerRowOf(
  fingers: ReadonlyArray<KeyNode>, rowFromHome: ReadonlyMap<string, number>,
): KeyNode[] {
  const columnsByRow = new Map<number, Set<string>>();
  for (const n of fingers) {
    const row = rowFromHome.get(n.keyId);
    if (row === undefined) continue;
    const columns = columnsByRow.get(row) ?? new Set<string>();
    columns.add(String(n.anatomicalCol));
    columnsByRow.set(row, columns);
  }
  if (columnsByRow.size === 0) return [];
  const shared = [...columnsByRow].filter(([, columns]) => columns.size >= 2).map(([row]) => row);
  const bottom = Math.max(...(shared.length > 0 ? shared : [...columnsByRow.keys()]));
  return fingers.filter((n) => rowFromHome.get(n.keyId) === bottom);
}

/** The four PRIMARY finger columns; extended columns are
 * never the height rule's reference. */
const PRIMARY_FINGER_COLUMNS: ReadonlySet<string> = new Set(['po', 'mi', 'ri', 'pi']);

/**
 * The height rule's reference keys -- the
 * bottom finger row's keys that belong to the four primary columns (pointer,
 * middle, ring, pinky). The rolled extended columns stand 7-10mm higher than
 * the keys the thumb faces (lily58's `Shift`), so they are excluded. Falls
 * back to the whole bottom row when no key of it carries a primary column.
 */
function primaryBottomRowOf(
  fingers: ReadonlyArray<KeyNode>, rowFromHome: ReadonlyMap<string, number>,
): KeyNode[] {
  const bottom = bottomFingerRowOf(fingers, rowFromHome);
  const primary = bottom.filter((n) => PRIMARY_FINGER_COLUMNS.has(String(n.anatomicalCol)));
  return primary.length > 0 ? primary : bottom;
}

/** A node lowered `dropMm` in board Z (a drop of 0 leaves it). */
const lowered = (n: KeyNode, dropMm: number): KeyNode => (dropMm > 0
  ? { ...n, position: [n.position[0], n.position[1], n.position[2] - dropMm] as [number, number, number] }
  : n);

/** One half's cluster as its solves read it, with the drop solved: see `clusterSeatOf`. */
interface ClusterSeat {
  /** The thumb keys the assembly posed: what the drop, the hand's own move and the push carry. */
  posedThumbs: KeyNode[];
  /** The ids the solves read among them: an added thumb key only where the cluster is made of added keys alone. */
  readIds: ReadonlySet<string>;
  /** The keys read, with no per-key move and no lean (`clearancePoses`): what the drop is solved on. */
  unmoved: KeyNode[];
  fingerBoxes: ThumbClearanceFingers;
  height: ThumbHeightDropResult;
}

/**
 * The cluster's seat on one half: its posed thumb keys, the finger keys boxed once, and the unit drop, solved on the
 * cluster with no per-key move and no lean (`clearancePoses`), so neither a user's move nor the shape's lean lowers
 * it. Undefined where the pose places no cluster to clear (no posed key, or a cluster on the half's origin).
 *
 * An add never moves the keys that are there: the drop and the push read only the board's own finger keys, each boxed
 * at 1u as the walks box it (a finger key resized or given its own part moves no thumb key; the bar reads it as it is
 * and names any shortfall), and a thumb key the user added only where the cluster is made of added keys alone. A seat
 * that would hit a thumb key is blocked by the collision test, which reads every key.
 */
function clusterSeatOf(
  nodes: readonly KeyNode[], assembly: ThumbAssemblyResult, capDatumLiftMm: number, rowFromHome: ReadonlyMap<string, number>,
  keepOutSpec: Readonly<KeepOutSpec>, planKeepOut: PlanKeepOut,
): ClusterSeat | undefined {
  if (assembly.poses.size === 0 || assembly.onOrigin) return undefined;
  const fingers = nodes.filter((n) => !n.isThumb && !n.isTrackball && !n.userAdded);
  const posedThumbs = nodes.filter((n) => n.isThumb && assembly.poses.has(n.keyId) && !n.isTrackball);
  if (posedThumbs.length === 0) return undefined;
  const read = posedThumbs.filter((n) => !n.userAdded || posedThumbs.every((o) => o.userAdded));
  const unmoved = read.map((n) => {
    const base = assembly.clearancePoses?.get(n.keyId);
    return base ? { ...n, position: base.position, rotation: base.rotation } : n;
  });
  const fingerBoxes = thumbClearanceFingersOf(
    fingers.map((n) => ({ ...clearanceKeyOf(n), unitWidth: 1, unitHeight: 1 })), capDatumLiftMm, keepOutSpec, planKeepOut,
  );
  const height = solveThumbClusterHeightDrop(
    unmoved.map(clearanceKeyOf), primaryBottomRowOf(fingers, rowFromHome).map((n) => n.keyId), fingerBoxes,
    capDatumLiftMm, keepOutSpec,
  );
  return { posedThumbs, readIds: new Set(read.map((n) => n.keyId)), unmoved, fingerBoxes, height };
}

/** The notes the assembly hands the collisions bar, carried on the clearance note. */
const assemblyNotesOf = (assembly: ThumbAssemblyResult): { shapeNotRead?: string; thumbRestUnknown?: true } => ({
  ...(assembly.shapeNotRead !== undefined ? { shapeNotRead: assembly.shapeNotRead } : {}),
  ...(assembly.thumbRestUnknown ? { thumbRestUnknown: true as const } : {}),
});

/** `node` with the stage `stage` written from `before` to its own pose. */
function stageNodeOf(node: KeyNode, before: KeyNode, stage: 'drop' | 'clearance' | 'planKeepOut', reading: Record<string, number>): KeyNode {
  const poseTrace = withStage(before.poseTrace, stage, before, node, reading);
  return poseTrace === node.poseTrace ? node : { ...node, poseTrace };
}

/**
 * THE CLUSTER IN PLAN (a flat board with the Hand Pose on), on the half's generated nodes, before the user's moves:
 *
 *   1. Unit drop (`clusterSeatOf`), 0 in plan: the cluster stands level with the fingers.
 *   2. -Y clearance: the cluster, as its file lays it, translated by the -Y offset `solveThumbClusterClearance` finds
 *      (the boxes, the plate web and the footprints held against the finger keys), the outcome recorded on each moved
 *      key (`KeyNode.thumbClearance`), the web's shortfall among it where the search limit came first.
 *   3. The hand's own move (`assembly.handShiftMm`, the hand's thumb ladder: its pull-away and its slide toward the
 *      hand's centre), laid on from the cleared spot, and the fit test run again there. A move away from the matrix
 *      takes the move and any push the second test finds. A move toward the matrix is taken only when the second test
 *      finds no push; otherwise the cluster stays at the cleared spot, never behind it (the note's
 *      `handMoveNotTakenMm`).
 *
 * Both are solved on the cluster with no per-key move (`clearancePoses`) and laid on the keys as posed, as
 * translations alone: the user's own moves, laid on after (`applyThumbUserAdjustments`), are the final word in plan,
 * and a collision they make is reported by the live check, never corrected here. A cluster with nothing posed is
 * handed back untouched. Finger keys are never moved. `capDatumLiftMm` and `keepOutSpec` are the stack-datum lift and
 * the keep-out spec the generator hands the row and column solves; `rowFromHome` (`fingerRowsFromHome`) places each
 * finger key in its row for the bottom-row reference. Any -Y offset past the 40mm cap is recorded as `beyondCapMm`.
 */
export function clearThumbClusterInPlan(
  nodes: KeyNode[],
  assembly: ThumbAssemblyResult,
  capDatumLiftMm: number,
  rowFromHome: ReadonlyMap<string, number>,
  keepOutSpec: Readonly<KeepOutSpec>,
  /** The half's plan keep-out the push also clears (`boardWellPose.footprint.ts`). */
  planKeepOut: PlanKeepOut,
): { nodes: KeyNode[] } {
  const seat = clusterSeatOf(nodes, assembly, capDatumLiftMm, rowFromHome, keepOutSpec, planKeepOut);
  if (!seat) return { nodes };
  const { posedThumbs, unmoved, fingerBoxes, height } = seat;
  const clearance = solveThumbClusterClearance(
    unmoved.map((n) => clearanceKeyOf(lowered(n, height.dropMm))), fingerBoxes, capDatumLiftMm, keepOutSpec, planKeepOut,
  );
  // Step 3: the hand's own move from the cleared spot, and the fit test again there.
  const shift = assembly.handShiftMm ?? { xMm: 0, yMm: 0 };
  const again = shift.xMm === 0 && shift.yMm === 0 ? undefined : solveThumbClusterClearance(
    unmoved.map((n) => {
      const k = clearanceKeyOf(lowered(n, height.dropMm));
      return {
        ...k,
        position: [k.position[0] + shift.xMm, k.position[1] - clearance.offsetMm + shift.yMm, k.position[2]] as [number, number, number],
      };
    }),
    fingerBoxes, capDatumLiftMm, keepOutSpec, planKeepOut,
  );
  const handStays = shift.yMm > 0 && (again?.offsetMm ?? 0) > 0;
  const pushMm = clearance.offsetMm + (handStays ? 0 : (again?.offsetMm ?? 0));
  const moveXMm = handStays ? 0 : shift.xMm;
  const moveYMm = (handStays ? 0 : shift.yMm) - pushMm;
  // The web's shortfall where the search limit came first, read off the solve that placed the cluster last.
  const webShortMm = (handStays || !again ? clearance : again).webShortMm;
  const note = {
    offsetMm: pushMm,
    cleared: clearance.cleared && (handStays || again?.cleared !== false),
    ...(webShortMm !== undefined ? { webShortMm } : {}),
    bindingPairLabel: pairLabel(clearance.bindingPair),
    // The 40mm proximal cap may be exceeded; the excess is reported in the banner the way the drop is.
    beyondCapMm: Math.max(0, pushMm - THUMB_CLEARANCE_MAX_OFFSET_MM),
    // The hand's own move toward the matrix, not taken: the collisions bar names it, so the ladder is never dropped
    // without a word.
    ...(handStays ? { handMoveNotTakenMm: { xMm: shift.xMm, yMm: shift.yMm } } : {}),
    ...assemblyNotesOf(assembly),
  };
  const placedById = new Map(posedThumbs.map((n) => [n.keyId, lowered(n, height.dropMm)]));
  // The push's part the keep-out boxes alone asked, read off the same scans: the rest is the plan keep-out's.
  const boxPushMm = clearance.boxOffsetMm + (handStays ? 0 : (again?.boxOffsetMm ?? 0));
  const handMoveYMm = handStays ? 0 : shift.yMm;
  return {
    nodes: nodes.map((n) => {
      const thumb = placedById.get(n.keyId);
      if (!thumb) return n;
      const placed: KeyNode = {
        ...thumb,
        position: [thumb.position[0] + moveXMm, thumb.position[1] + moveYMm, thumb.position[2]] as [number, number, number],
        thumbClearance: note,
      };
      // The stages as the moves are laid: the drop, then the push the boxes alone asked with the hand's own move, then
      // the plan keep-out's share, which ends at the key as placed.
      const boxed = {
        position: [thumb.position[0] + moveXMm, thumb.position[1] + (handMoveYMm - boxPushMm), thumb.position[2]] as [number, number, number],
        rotation: thumb.rotation,
      };
      let poseTrace = withStage(n.poseTrace, 'drop', n, thumb, { dropMm: height.dropMm });
      poseTrace = withStage(poseTrace, 'clearance', thumb, boxed, {
        pushMm: boxPushMm, ...(handMoveYMm !== 0 ? { shiftMm: handMoveYMm } : {}), ...(moveXMm !== 0 ? { slideMm: moveXMm } : {}),
      });
      poseTrace = withStage(poseTrace, 'planKeepOut', boxed, placed, { pushMm: pushMm - boxPushMm });
      return poseTrace === placed.poseTrace ? placed : { ...placed, poseTrace };
    }),
  };
}

/**
 * What the pose's push on a well reads, once per hand (`seatThumbClusterOnWell`): the finger keys boxed, the stack
 * datum and spec they were boxed with, the plan keep-out, the keys the push carries and reads, the drop, and the
 * cluster with no move as the drop and the hand's own move leave it (the half's anchor's push solves on it,
 * `anchorPushMmOf`).
 */
export interface ThumbPushSolve {
  fingerBoxes: ThumbClearanceFingers;
  capDatumLiftMm: number;
  keepOutSpec: Readonly<KeepOutSpec>;
  planKeepOut: PlanKeepOut;
  readIds: ReadonlySet<string>;
  posedIds: ReadonlySet<string>;
  /** The cluster with no per-key move and no lean, dropped, carried by the hand's own move: before any push. */
  unmoved: ThumbClearanceKey[];
  dropMm: number;
  notes: { shapeNotRead?: string; thumbRestUnknown?: true };
}

/**
 * THE CLUSTER ON A WELL, before the user's moves: the unit drop, a FLOOR (`clusterSeatOf`: the cluster arrives at the
 * hand's home height against the pointer home key, `thumbHomeOffsetOf`; only while its highest keep-out top is still
 * above the highest of the primary columns' bottom-row keys, `primaryBottomRowOf`, is every posed thumb key lowered by
 * the difference; never raised), then the hand's own move (`assembly.handShiftMm`: the thumb's tip offset, its spread
 * and setback), both translations laid on every posed thumb key, each key's `drop` stage recording both. NO PUSH here:
 * the pose's push runs after the moves, over the cluster as it stands with them (`pushThumbClusterAlong`), and the
 * half's anchor takes its own, solved apart on the cluster with no move (`anchorPushMmOf`). No `push` comes back where
 * nothing is posed to clear, the nodes as they are.
 */
export function seatThumbClusterOnWell(
  nodes: KeyNode[],
  assembly: ThumbAssemblyResult,
  capDatumLiftMm: number,
  rowFromHome: ReadonlyMap<string, number>,
  keepOutSpec: Readonly<KeepOutSpec>,
  /** The half's plan keep-out the push also clears (`boardWellPose.footprint.ts`). */
  planKeepOut: PlanKeepOut,
): { nodes: KeyNode[]; push?: ThumbPushSolve } {
  const seat = clusterSeatOf(nodes, assembly, capDatumLiftMm, rowFromHome, keepOutSpec, planKeepOut);
  if (!seat) return { nodes };
  const dropMm = seat.height.dropMm;
  const shift = assembly.handShiftMm ?? { xMm: 0, yMm: 0 };
  const seated = (n: KeyNode): KeyNode => {
    const down = lowered(n, dropMm);
    return { ...down, position: [down.position[0] + shift.xMm, down.position[1] + shift.yMm, down.position[2]] as [number, number, number] };
  };
  const posedIds = new Set(seat.posedThumbs.map((n) => n.keyId));
  const push: ThumbPushSolve = {
    fingerBoxes: seat.fingerBoxes, capDatumLiftMm, keepOutSpec, planKeepOut, readIds: seat.readIds, posedIds,
    unmoved: seat.unmoved.map((n) => clearanceKeyOf(seated(n))), dropMm, notes: assemblyNotesOf(assembly),
  };
  return {
    push,
    nodes: nodes.map((n) => (posedIds.has(n.keyId)
      ? stageNodeOf(seated(n), n, 'drop', {
        dropMm, ...(shift.yMm !== 0 ? { shiftMm: shift.yMm } : {}), ...(shift.xMm !== 0 ? { slideMm: shift.xMm } : {}),
      })
      : n)),
  };
}

/** The half's anchor's push (`seatThumbClusterOnWell`): the cluster with no move, as the drop and the hand's own move
 * leave it, pushed along `along` (the thumb's line) until it clears the finger keys, mm along it. */
export function anchorPushMmOf(push: ThumbPushSolve, along: PlanDirection): number {
  return solveThumbClusterClearance(push.unmoved, push.fingerBoxes, push.capDatumLiftMm, push.keepOutSpec, push.planKeepOut, along).offsetMm;
}

/**
 * THE POSE'S PUSH ON A WELL, after the user's moves: the cluster as it stands with every move (the shape's lean, the
 * per-key moves, the cluster move), slid rigidly along `along` (the thumb's line, in plan, flat, away from the pointer
 * home) by the same solve as the bar's Push clear (`solveThumbClusterClearance`: the boxes against the buffer and the
 * plate web, the footprints against the plan keep-out; it jumps by the shortfall and closes to the tolerance on the
 * clear side), until every thumb key clears every finger key. A cluster already clear moves nothing; an inward move is
 * pushed back out. Computed at every pose from the hand, never written: the moves stay as set.
 *
 * Every posed thumb key carries the outcome (`KeyNode.thumbClearance`): the push's distance along the line
 * (`offsetMm`) and the line itself (`along`), so the collisions bar names the push and by how much; where the search
 * limit came first, the web's shortfall or the cluster not cleared. Its `clearance` stage records the push the boxes
 * alone asked, its `planKeepOut` stage the rest. `lineUnread`: the thumb's line could not be built, and `along` is
 * board -Y (the bar says so).
 */
export function pushThumbClusterAlong(
  nodes: KeyNode[], push: ThumbPushSolve, along: PlanDirection, lineUnread: boolean,
): KeyNode[] {
  const thumbs = nodes.filter((n) => push.readIds.has(n.keyId)).map(clearanceKeyOf);
  const result = solveThumbClusterClearance(thumbs, push.fingerBoxes, push.capDatumLiftMm, push.keepOutSpec, push.planKeepOut, along);
  const note = {
    offsetMm: result.offsetMm,
    along: [along[0], along[1]] as [number, number],
    cleared: result.cleared,
    ...(result.webShortMm !== undefined ? { webShortMm: result.webShortMm } : {}),
    bindingPairLabel: pairLabel(result.bindingPair),
    beyondCapMm: Math.max(0, result.offsetMm - THUMB_CLEARANCE_MAX_OFFSET_MM),
    ...(lineUnread ? { lineUnread: true as const } : {}),
    ...push.notes,
  };
  const slid = (n: KeyNode, mm: number): [number, number, number] =>
    [n.position[0] + along[0] * mm, n.position[1] + along[1] * mm, n.position[2]];
  return nodes.map((n) => {
    if (!push.posedIds.has(n.keyId)) return n;
    const boxed = stageNodeOf({ ...n, position: slid(n, result.boxOffsetMm) }, n, 'clearance', { pushMm: result.boxOffsetMm });
    const placed: KeyNode = { ...boxed, position: slid(n, result.offsetMm), thumbClearance: note };
    return stageNodeOf(placed, boxed, 'planKeepOut', { pushMm: result.offsetMm - result.boxOffsetMm });
  });
}

/**
 * A thumb node as it stood before the pose's push on a well (`pushThumbClusterAlong`): its place less the push along
 * the thumb's line its note records. A cluster move is laid on the cluster there, so a reader that solves a cluster
 * move from posed keys reads them so. A node with no push recorded (no posed cluster, or a cluster in plan) is handed
 * back as it is.
 */
export function beforeThumbPush<T extends Pick<KeyNode, 'position' | 'thumbClearance'>>(node: T): T {
  const note = node.thumbClearance;
  if (!note?.along || note.offsetMm === 0) return node;
  const [dx, dy] = note.along;
  return { ...node, position: [node.position[0] - dx * note.offsetMm, node.position[1] - dy * note.offsetMm, node.position[2]] };
}
