/**
 * fingerColumnKinematics.generator.thumbPush -- the thumb cluster of one hand from its seat to where the pose draws it,
 * before the tents (`placeThumbCluster`): the hand's anchor, the thumb's line, the user's moves and the pose's push.
 *
 * THE ORDER ON A WELL: the cluster seated on the hand's thumb home (the drop and the hand's own move,
 * `seatThumbClusterOnWell`); the thumb's line built from the anchor there (`thumbLineThrough`); the anchor pushed along
 * the line on the cluster with no move (`anchorPushMmOf`), solved apart, so a user's move never moves a neither key or a
 * part seat; the user's moves laid on (`applyThumbUserAdjustments`); then the pose's push along the same line over the
 * cluster as it stands with every move (`pushThumbClusterAlong`), every pose, never written. In plan (a flat board)
 * the cluster comes cleared (`clearThumbClusterInPlan`) and takes the moves alone.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  anchorPushMmOf, applyThumbUserAdjustments, assembleThumbCluster, pushThumbClusterAlong, type ThumbPushSolve,
} from './fingerColumnKinematics.thumbAssembly';
import type { KeyNode } from '@/stores/keyboardStore';
import type { LykillSwitch } from '@/types/lykillBoard';
import type { ThumbBoardAdjustments } from '@/types/keyboardTypes.thumbDeltas';
import type { WellPose } from '../boardWellPose';
import { flipTurnRad } from '../boardWellPose';
import type { PlanDirection } from '../boardWellPose/boardWellPose.thumbClearance';

type Assembly = ReturnType<typeof assembleThumbCluster>;

/**
 * A welled hand's anchor (`boardWellPose.neitherPlace.ts`), untented, before its push: the thumb cluster's default
 * placement, where the cluster's move turns about with no move laid on. The primary as the cluster stands with no
 * per-key move and no lean (`clearancePoses`) carried by the cluster's translation after the shape (its drop and the
 * hand's own move, read off the primary as seated), with that key's turn, its 180 degree turn in; a cluster with no
 * primary (on the half's origin): its keys' mean with no per-key move, with the turn of its first key by id; a hand
 * whose cluster the pose does not place: `pointerHome`, the posed pointer home key, unturned.
 */
function handAnchorPose(
  assembly: Assembly, seated: readonly KeyNode[], switchOf: ReadonlyMap<string, LykillSwitch>,
  fromFile: ReadonlySet<string>, pointerHome: [number, number, number],
): WellPose {
  // The cluster with no per-key move and no lean: a lean turns the keys, not the anchor.
  const base = assembly.clearancePoses;
  const turnOf = (id: string, pose: WellPose): [number, number, number] => {
    const sw = switchOf.get(id);
    if (!sw) throw new Error(`placeThumbCluster: the anchor is read off thumb key ${id}, which is no switch of the hand.`);
    const flip = fromFile.has(id) ? 0 : flipTurnRad(sw.rotationDeg);
    return [pose.rotation[0], pose.rotation[1], pose.rotation[2] + flip];
  };
  const primaryId = assembly.primaryKeyId;
  const primaryBase = primaryId !== undefined && !assembly.onOrigin ? base?.get(primaryId) : undefined;
  const shaped = primaryId !== undefined ? assembly.poses.get(primaryId) : undefined;
  const placed = primaryId !== undefined ? seated.find((n) => n.keyId === primaryId) : undefined;
  if (primaryId !== undefined && primaryBase && shaped && placed) {
    return {
      position: [0, 1, 2].map((i) => primaryBase.position[i] + placed.position[i] - shaped.position[i]) as [number, number, number],
      rotation: turnOf(primaryId, primaryBase),
    };
  }
  if (base && base.size > 0) {
    const ids = [...base.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const poses = ids.map((id) => base.get(id)!);
    return {
      position: [0, 1, 2].map((i) => poses.reduce((sum, p) => sum + p.position[i], 0) / poses.length) as [number, number, number],
      rotation: turnOf(ids[0], poses[0]),
    };
  }
  return { position: pointerHome, rotation: [0, 0, 0] };
}

/** Board -Y, the push where the thumb's line cannot be built. */
const PROXIMAL: PlanDirection = [0, -1];

/**
 * THE THUMB'S LINE in plan: from the posed pointer home key through the hand's anchor before its push, the unit
 * direction away from the pointer home. The anchor's push runs along it, so the anchor stays on it and the line read
 * off the pushed anchor (`thumbLineOf`) is the same. Where the two stand at one place in plan there is no line: board -Y,
 * `unread` (the bar says so).
 */
function thumbLineThrough(pointerHome: readonly number[], anchor: readonly number[]): { direction: PlanDirection; unread: boolean } {
  const dx = anchor[0] - pointerHome[0];
  const dy = anchor[1] - pointerHome[1];
  const length = Math.hypot(dx, dy);
  return length < 1e-6 ? { direction: PROXIMAL, unread: true } : { direction: [dx / length, dy / length], unread: false };
}

/** What `placeThumbCluster` reads of the hand. */
interface ThumbClusterPlacing {
  hand: 'left' | 'right';
  assembly: Assembly;
  /** The half's nodes of the cluster and the fingers, seated (`seatThumbClusterOnWell`, with its `push`) on a well, or
   * cleared in plan (`clearThumbClusterInPlan`, no `push`). */
  seated: { nodes: KeyNode[]; push?: ThumbPushSolve };
  /** On a well: the hand's anchor and line are read. */
  well: boolean;
  switchOf: ReadonlyMap<string, LykillSwitch>;
  /** The keys posed from a cluster file's shape (their full turn in it). */
  fromFile: ReadonlySet<string>;
  /** The posed pointer home key (its tip's key as the pose places it), else the place the pose carries the hand's
   * pointer home to: the line's start. */
  pointerHome: [number, number, number];
  /** The hand's thumb moves as the pose lays them (`thumbSwitchDeltas[board]`). */
  moves: Readonly<ThumbBoardAdjustments> | undefined;
}

/**
 * One hand's thumb cluster from its seat to where the pose draws it, untented (see the file's head): the nodes with
 * the user's moves and the pose's push laid on, and on a well the hand's anchor, pushed apart. The keys the cluster's
 * shape holds take their own moves in the shape; the cluster move turns about the primary less its own move inside the
 * shape (its shaped place less its place with no per-key move).
 */
export function placeThumbCluster(p: ThumbClusterPlacing): { nodes: KeyNode[]; anchor?: WellPose } {
  const { assembly, seated } = p;
  const unpushed = p.well ? handAnchorPose(assembly, seated.nodes, p.switchOf, p.fromFile, p.pointerHome) : undefined;
  const line = unpushed && seated.push ? thumbLineThrough(p.pointerHome, unpushed.position) : undefined;
  // The hand's anchor: the cluster with no move pushed along the line, apart from the cluster with its moves.
  const anchorPushMm = line && seated.push ? anchorPushMmOf(seated.push, line.direction) : 0;
  const anchor = unpushed && line ? {
    ...unpushed,
    position: [
      unpushed.position[0] + line.direction[0] * anchorPushMm, unpushed.position[1] + line.direction[1] * anchorPushMm, unpushed.position[2],
    ] as [number, number, number],
  } : unpushed;
  const primaryId = assembly.primaryKeyId;
  const primaryShaped = primaryId ? assembly.poses.get(primaryId) : undefined;
  const primaryBase = primaryId ? assembly.clearancePoses?.get(primaryId) : undefined;
  const primaryShapeShift = primaryShaped && primaryBase
    ? [0, 1, 2].map((i) => primaryShaped.position[i] - primaryBase.position[i]) as [number, number, number]
    : undefined;
  const moved = applyThumbUserAdjustments(seated.nodes, p.hand, primaryId, p.moves, new Set(assembly.poses.keys()), primaryShapeShift);
  // THE POSE'S PUSH, after the moves, along the same line.
  const nodes = line && seated.push ? pushThumbClusterAlong(moved, seated.push, line.direction, line.unread) : moved;
  return anchor ? { nodes, anchor } : { nodes };
}
