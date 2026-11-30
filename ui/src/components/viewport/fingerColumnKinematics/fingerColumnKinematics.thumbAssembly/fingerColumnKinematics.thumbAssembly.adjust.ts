/**
 * The user's per-key thumb adjustments, laid on the placed nodes as a rigid delta about the cluster pivot.
 * Public API through `index.ts`.
 */

import * as THREE from 'three';
import type { KeyNode } from '@/types/keyboardTypes';
import type { ThumbSide } from './fingerColumnKinematics.thumbAssembly.types';
import type { ThumbBoardAdjustments, ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';

/** True when a delta moves nothing (all six components zero). */
function isZeroDelta(d: Readonly<ThumbSwitchDelta> | undefined): boolean {
  return !d || (d.offsetX === 0 && d.offsetY === 0 && d.offsetZ === 0
    && d.rotX === 0 && d.rotY === 0 && d.rotZ === 0);
}

/** A node's pose after a rigid adjustment in the half frame: rotation
 * `R(d) = Euler(rotX, rotY, rotZ, 'XYZ')` pre-multiplied onto the node's
 * orientation about `pivot`, then the translation added. */
export function adjustPose(
  node: Pick<KeyNode, 'position' | 'rotation'>, d: Readonly<ThumbSwitchDelta>, pivot: readonly [number, number, number],
): Pick<KeyNode, 'position' | 'rotation'> {
  const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(d.rotX, d.rotY, d.rotZ, 'XYZ'));
  const p = new THREE.Vector3(...node.position).sub(new THREE.Vector3(...pivot)).applyMatrix4(turn)
    .add(new THREE.Vector3(pivot[0] + d.offsetX, pivot[1] + d.offsetY, pivot[2] + d.offsetZ));
  const home = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...node.rotation, 'XYZ'));
  const e = new THREE.Euler().setFromRotationMatrix(turn.multiply(home), 'XYZ');
  return { position: [p.x, p.y, p.z], rotation: [e.x, e.y, e.z] };
}

/**
 * The user's thumb adjustments, laid over one half's placed thumb homes: on a well after the cluster's seat (its
 * height drop and the hand's own move, `seatThumbClusterOnWell`) and before the pose's push along the thumb's line
 * (`pushThumbClusterAlong`), which reads the cluster with them; in plan after its push and the hand's ladder
 * (`clearThumbClusterInPlan`), the last step. In order:
 *
 *   1. the side's cluster move (`clusterBySide[side]`): every thumb node of
 *      the half turns about the PRIMARY key's placed centre, then translates,
 *      in the HALF (board) frame;
 *   2. each switch's own delta (`switches[id]`) on a key the cluster's shape does not hold (a file that sets the
 *      pose, a board with no assignment): translation in the half frame, rotation about the key's own centre.
 *
 * A key of `shapedKeyIds` takes no delta here: on a posed cluster (an assigned hand, welled or in plan) each
 * switch's delta is laid into the cluster's shape BEFORE the anchor places it (`assembleThumbCluster`,
 * `buildThumbClusterShape`), in the half's flat frame the shape is built in, so the anchor, the row step, the drop and
 * the push carry it; the editors write it there (`thumbMoveIntoShapeFrame`). So a switch's default, the place its
 * delta is measured from, is the key at the shape stage, and the cluster move's is its pivot after the drop and the
 * hand's own move, before the pose's push (`fingerColumnKinematics.thumbAssembly.stamp.ts`).
 * Applied in every mode: in Flat and PCB the home is the flat seat. A zero delta leaves the pose untouched, so a board
 * with no adjustments is unchanged.
 *
 * Every thumb node carries `thumbClusterPivot`, the cluster move's pivot plus its offset, before the pose's push: the
 * default a cluster move is measured from, and the pivot a cluster move is solved about from keys read before the push
 * (`beforeThumbPush`).
 */
export function applyThumbUserAdjustments(
  nodes: KeyNode[],
  side: ThumbSide,
  primaryKeyId: string | undefined,
  adjustments: Readonly<ThumbBoardAdjustments> | undefined,
  shapedKeyIds?: ReadonlySet<string>,
  /** The primary's own move inside the rigid shape (its shaped place less its place with no move of its own): the
   * cluster move turns about the primary without it, so a primary's own move moves the primary alone. */
  primaryShapeShift?: readonly [number, number, number],
): KeyNode[] {
  const thumbs = nodes.filter((n) => n.isThumb && !n.isTrackball);
  if (thumbs.length === 0) return nodes;
  const cluster = adjustments?.clusterBySide[side];
  const own = (keyId: string): ThumbSwitchDelta | undefined =>
    (shapedKeyIds?.has(keyId) ? undefined : adjustments?.switches[keyId]);
  const primary = thumbs.find((n) => n.keyId === primaryKeyId);
  const pivot: [number, number, number] = primary
    ? [0, 1, 2].map((i) => primary.position[i] - (primaryShapeShift?.[i] ?? 0)) as [number, number, number]
    : [0, 1, 2].map((i) => thumbs.reduce((sum, n) => sum + n.position[i], 0) / thumbs.length) as [number, number, number];
  const thumbClusterPivot: [number, number, number] = [
    pivot[0] + (cluster?.offsetX ?? 0), pivot[1] + (cluster?.offsetY ?? 0), pivot[2] + (cluster?.offsetZ ?? 0),
  ];
  return nodes.map((n) => {
    if (!n.isThumb || n.isTrackball) return n;
    let placed: KeyNode = { ...n, thumbClusterPivot };
    if (cluster && !isZeroDelta(cluster)) placed = { ...placed, ...adjustPose(placed, cluster, pivot) };
    const delta = own(n.keyId);
    if (delta && !isZeroDelta(delta)) placed = { ...placed, ...adjustPose(placed, delta, placed.position) };
    return placed;
  });
}
