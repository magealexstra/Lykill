/**
 * The collisions bar's validation: `validateKeyboardClearance` builds the report, `GeometryHealthBanner` shows it.
 */

import type { KeyNode } from '@/types/keyboardTypes';
import type { HalfTransform } from '../assemblyViewerTransforms';
import type {
  ClearanceValidationReport,
  ValidationEngineOptions,
  KeycapCollisionResult,
  ThinWebbingWarning,
} from './types';
import { evaluatePairwiseBodyCollisions } from './pairwiseBodySolver';
import { poseLimitsOf, type PoseLimit } from '../boardWellPose/boardWellPose.trace';
import { evaluateSocketCollarsThroat } from './throatVerification';
import { readClearanceMm, webReadsShort } from './clearanceReading';
import { SOCKET_WEB_MIN_MM } from '../shell/socketSolid/socketSolid.webMin';

export * from './GeometryHealthBanner';

/**
 * Splits a flat collisions list into the two key-id sets the renderer consumes. `rest_intersection` (a real body
 * penetration) paints the colliding (red) channel; `clearance_deficit` (under the buffer, not overlapping) paints the
 * deficit (amber) channel.
 */
function classifyCollisionKeyIds(
  collisions: KeycapCollisionResult[]
): { collidingKeyIds: Set<string>; deficitKeyIds: Set<string> } {
  const collidingKeyIds = new Set<string>();
  const deficitKeyIds = new Set<string>();
  for (const collision of collisions) {
    const target = collision.collisionType === 'clearance_deficit' ? deficitKeyIds : collidingKeyIds;
    target.add(collision.keyIdA);
    target.add(collision.keyIdB);
  }
  // Collision wins wherever a key is in both sets (it interpenetrates one neighbour and is merely tight against
  // another): the two sets are disjoint, so every consumer reads the same precedence.
  for (const keyId of collidingKeyIds) deficitKeyIds.delete(keyId);
  return { collidingKeyIds, deficitKeyIds };
}

/**
 * Evaluates keycap-pair clearance and webbing throat thickness across the left and right keyboard halves.
 */
export function validateKeyboardClearance(
  leftNodes: KeyNode[],
  rightNodes: KeyNode[],
  leftTransform: HalfTransform,
  rightTransform: HalfTransform,
  options: ValidationEngineOptions
): ClearanceValidationReport {
  const startTime = performance.now();
  const collisions: KeycapCollisionResult[] = [];
  const thinWebKeyIds = new Set<string>();

  // The keycap-pair pass is the pairwise body test (`pairwiseBodySolver.ts`), at the stack datum the renderer mounts
  // the switch and cap groups at (`capDatumLiftMm`, resolved by the caller from `switchType` and `useStandardPcb`).
  const capDatumLiftMm = options.capDatumLiftMm ?? 0;
  let evaluatedPairsCount = 0;

  const halves: Array<{ nodes: KeyNode[]; side: 'left' | 'right' }> = [
    { nodes: leftNodes, side: 'left' },
    { nodes: rightNodes, side: 'right' },
  ];

  for (const half of halves) {
    // A half with no keys still has its parts checked against each other.
    if (half.nodes.length === 0 && (options.partBodies?.[half.side]?.length ?? 0) === 0) continue;
    // Separations are measured in the half's own frame: the half transform is a rigid placement of that whole frame
    // (plus, on the right half, the YZ reflection), so it cannot change a distance between two keys of the same half.
    // A collision between the two halves is not a geometry defect, it is the user sliding them together.
    const report = evaluatePairwiseBodyCollisions(
      half.nodes, half.side, capDatumLiftMm, options,
    );
    evaluatedPairsCount += report.evaluatedPairsCount;
    for (const collision of report.collisions) {
      collisions.push(collision);
    }
  }

  const { collidingKeyIds, deficitKeyIds } = classifyCollisionKeyIds(collisions);
  const poseNotes = halves.flatMap((half) => [
    ...thumbClearanceNoteFor(half.nodes, half.side), ...poseLimitNotesFor(half.nodes, half.side),
  ]);

  // Webbing throat thickness across both halves; a flat board has no plate webbing to verify.
  const thinWebs: ThinWebbingWarning[] = [
    ...evaluateSocketCollarsThroat(leftNodes, leftTransform, options),
    ...evaluateSocketCollarsThroat(rightNodes, rightTransform, options),
  ];

  for (let i = 0; i < thinWebs.length; i++) {
    thinWebKeyIds.add(thinWebs[i].keyIdA);
    thinWebKeyIds.add(thinWebs[i].keyIdB);
  }

  // The collision count and the red keys are one set: `totalErrors` counts the pairs that paint `collidingKeyIds` red
  // (real penetrations); the close pairs that paint `deficitKeyIds` amber are counted apart, in `totalDeficits`.
  const totalDeficits = collisions.filter((c) => c.collisionType === 'clearance_deficit').length;
  const totalErrors = collisions.length - totalDeficits;
  const totalWarnings = thinWebs.length;
  const hasCollisions = totalErrors > 0;
  const hasDeficits = totalDeficits > 0;
  const hasWarnings = totalWarnings > 0;
  const isValid = !hasCollisions && !hasDeficits && !hasWarnings;

  let summary = 'Geometry fully verified with zero clearance collisions and safe plate webbing.';
  if (hasCollisions && hasWarnings) {
    summary = `${totalErrors} keycap collision(s) and ${totalWarnings} fragile webbing throat warning(s) detected.`;
  } else if (hasCollisions) {
    summary = `${totalErrors} keycap clearance collision(s) detected at rest.`;
  } else if (hasDeficits) {
    summary = `${totalDeficits} keycap pair(s) clear each other by less than the safety buffer.`;
  } else if (hasWarnings) {
    summary = `${totalWarnings} fragile webbing throat warning(s) detected below minimum threshold.`;
  }

  const executionTimeMs = performance.now() - startTime;

  return {
    isValid,
    hasCollisions,
    totalErrors,
    totalDeficits,
    totalWarnings,
    collisions,
    thinWebs,
    collidingKeyIds,
    deficitKeyIds,
    thinWebKeyIds,
    summary,
    evaluatedPairsCount,
    executionTimeMs,
    poseNotes,
  };
}

/** What a walk that ran out leaves short, by the walk (`PoseLimit`). */
const POSE_LIMIT_WORDS: Readonly<Record<PoseLimit, string>> = {
  rowChord: "its row walk reached its search limit and a row still stands short of the row before it",
  columnWalk: "its column walk reached its search limit and it still stands short of the column before it",
  turn: "Edge Meet's turn ran out and it still meets its row's parent key",
  slide: "Edge Meet's slide in plan ran out and it still meets its row's parent key",
  edgeSlide: "Edge Meet's slide along the meeting edge ran out and a row still stands short of the row before it",
  walk: "its column walk's slide reached its search limit and it still stands short of the column before it",
};

/** A line per column a walk placed a key of at its search limit (`poseLimitsOf`): which walk ran out, and what it left
 * short (read at the check's 0.1 mm). */
function poseLimitNotesFor(nodes: KeyNode[] | undefined, side: 'left' | 'right'): string[] {
  const byColumn = new Map<string, Set<PoseLimit>>();
  for (const n of nodes ?? []) {
    if (!n.anatomicalCol) continue;
    for (const limit of poseLimitsOf(n.poseTrace)) {
      const limits = byColumn.get(n.anatomicalCol) ?? new Set<PoseLimit>();
      limits.add(limit);
      byColumn.set(n.anatomicalCol, limits);
    }
  }
  return [...byColumn].flatMap(([c, limits]) => [...limits].map((l) => `${side}: ${c}: ${POSE_LIMIT_WORDS[l]}`));
}

/**
 * The banner lines for one half's thumb clearance step, read off the thumb nodes (`KeyNode.thumbClearance`, written by
 * the push, `pushThumbClusterAlong` on a well and `clearThumbClusterInPlan` in plan). On a well, THE POSE'S PUSH: it
 * runs after the user's moves along the thumb's line, computed from the hand and never written, so whenever it moves
 * the cluster (as the check reads it, to 0.1 mm) the line names it and by how much, and the pair it cleared. Then only
 * a fault: a cluster pushed past the 40 mm cap or still not clear at the search limit, a web short of its minimum, a
 * line that could not be read, the hand's ladder not taken in plan, a stored shape not read, a thumb rest the hand
 * model has only from its chain. In plan a push that cleared, and the unit drop, are said nowhere: they shape the
 * starting place before the user's own cluster move.
 */
function thumbClearanceNoteFor(nodes: KeyNode[] | undefined, side: 'left' | 'right'): string[] {
  const note = nodes?.find((n) => n.isThumb && n.thumbClearance)?.thumbClearance;
  if (!note) return [];
  const lines: string[] = [];
  const how = note.along ? "along the thumb's line" : 'proximal';
  if (note.along && note.cleared && readClearanceMm(note.offsetMm) > 0) {
    lines.push(
      `${side}: thumb cluster pushed ${note.offsetMm.toFixed(1)} mm along the thumb's line to clear `
      + `${note.bindingPairLabel ?? 'the finger keys'} (the pose's push, after the moves; nothing written)`,
    );
  }
  if (note.lineUnread) {
    lines.push(`${side}: the thumb's line could not be read (the pointer home key and the cluster's anchor stand at one place in plan): the cluster was pushed in board -Y`);
  }
  if (note.beyondCapMm > 0) {
    lines.push(`${side}: thumb cluster pushed ${note.beyondCapMm.toFixed(1)} mm past the 40 mm cap`);
  }
  if (!note.cleared) {
    lines.push(
      `${side}: thumb cluster moved ${note.offsetMm.toFixed(1)} mm ${how} (the search limit) `
      + `and still does not clear ${note.bindingPairLabel ?? 'the finger well'}`,
    );
  }
  // A shortfall the web's reading (0.1 mm) does not show is none: the line is for a web that reads under its minimum.
  if (note.webShortMm !== undefined && webReadsShort(SOCKET_WEB_MIN_MM - note.webShortMm)) {
    lines.push(
      `${side}: thumb cluster's plate web to the finger well ${note.webShortMm.toFixed(2)} mm under its minimum: the push `
      + `reached its search limit first (accept it or move the cluster)`,
    );
  }
  if (note.handMoveNotTakenMm) {
    const { xMm, yMm } = note.handMoveNotTakenMm;
    lines.push(
      `${side}: the hand's thumb ladder toward the finger well (pull-away ${yMm.toFixed(1)} mm, slide ${xMm.toFixed(1)} mm) `
      + `is not taken: the cluster would need a push there, so it stays where it clears`,
    );
  }
  if (note.shapeNotRead !== undefined) {
    lines.push(
      `${side}: the stored thumb cluster shape names ${note.shapeNotRead} as its primary, which is no thumb key of the `
      + `hand: the shape is not read and the cluster is laid from the flat layout`,
    );
  }
  if (note.thumbRestUnknown) {
    lines.push(
      `${side}: the hand has no measured thumb rest: the thumb cluster is placed from the thumb chain's own (on a flat `
      + `board, with no thumb ladder)`,
    );
  }
  return lines;
}
