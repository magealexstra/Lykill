/**
 * A hand-wired board's own welled thumb cluster shape: the pure pieces.
 *
 * The board file holds the flat positions (`switches`) apart from its welled layout (`welled`: the
 * well's own seats, the welled adjustments and the welled thumb shape per hand, `LykillThumbShape`). The welled
 * cluster is placed from the shape (`thumbPoseMembers`, `fingerColumnKinematics.thumbAssembly/`); this module
 * makes one from the cluster's seats (the seed) and reads the cluster as it is shown. Every read of a key's place here is its welled seat (`seatedBoardOf`; the flat seat on a board with no
 * welled layout). Nothing here writes; the store does (`keyboardStore.thumbShape.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillHand } from '@/types/lykillBoard';
import {
  assignedThumbCluster, buildThumbClusterShape, splitBodyByAssignedHand,
  type ThumbShapeAdjustments,
} from '../boardWellPose';
import { thumbGhostSeats } from '../boardWellPose/boardWellPose.thumbShape';
import { switchPitchMm } from '@/data/keyPitch';
import { nativeSwitchOf } from '@/data/boardSwitchStandard';
import { thumbClusterSeatShapeOf } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.marker';
import { seatedBoardOf } from '@/types/lykillBoard.welled';
import { deletedSwitchesOf } from '@/types/lykillBoard.deleted';
import { thumbMemberOf, thumbPoseMembers } from './fingerColumnKinematics.thumbAssembly';
import type { ThumbClusterShape } from '@/types/thumbCluster.shape';
import type { LykillThumbShape } from '@/types/lykillBoard.welledLayout';

const RAD2DEG = 180 / Math.PI;

/** One hand's assigned thumb cluster on `board`, at its welled seats: its switches, order, primary and seated members. */
function handCluster(shown: LykillBoard, hand: LykillHand) {
  const board = seatedBoardOf(shown);
  const bodySide = board.topology.bodies.length === 1 ? 'left' : hand;
  const bodySwitches = board.switches.filter((s) => s.side === bodySide || s.side === 'center');
  const found = splitBodyByAssignedHand(board, bodySwitches, bodySide)?.find((h) => h.identity.hand === hand);
  if (!found) return undefined;
  const cluster = assignedThumbCluster(found.identity, found.switches);
  const byId = new Map(found.switches.map((s) => [s.id, s]));
  const flatMembers = cluster.order.flatMap((id) => { const s = byId.get(id); return s ? [thumbMemberOf(s)] : []; });
  return { switches: found.switches, cluster, flatMembers };
}

/**
 * THE seed: `hand`'s welled thumb shape from the board's current seats (its welled seats; the FLAT arrangement on a
 * board with none) -- each assigned thumb key's seat in the assigned primary's frame, no adjustment, the primary's heading. What the welled
 * cluster is when the board holds no shape. Undefined when the hand has no assigned thumb or primary. To
 * re-seed: store the result for the hand and clear that hand's per-key welled thumb adjustments.
 */
export function seedOwnThumbShape(board: LykillBoard, hand: LykillHand): LykillThumbShape | undefined {
  const assigned = new Set(board.assignment?.hands[hand]?.thumbs ?? []);
  const found = handCluster(board, hand);
  if (!found) return undefined;
  const members = found.flatMembers.filter((m) => assigned.has(m.keyId));
  const primary = members.find((m) => m.keyId === found.cluster.primaryKeyId);
  if (!primary) return undefined;
  const shape = buildThumbClusterShape(members, primary.keyId);
  return shape && { ...shape, primaryRotationDeg: primary.rotZRad * RAD2DEG };
}

/**
 * `hand`'s thumb cluster as SHOWN on `board` (a shown board: `resolveShownBoard`), in the frame of `primaryKeyId`
 * (the hand's primary when absent): its base shape -- a swapped-in cluster's, the board's own welled shape, or
 * the flat arrangement -- with the per-key adjustments baked in. The whole-cluster move turns the cluster
 * about its primary and changes no key's place in this frame. Key ids are the board's switch ids. The cluster is
 * read as the pose reads it, every key the user deleted a member; the shape holds the keys on the board and the
 * primary.
 */
export function shownThumbShapeOf(
  board: LykillBoard, hand: LykillHand, adjustments: ThumbShapeAdjustments,
  primaryKeyId?: string,
): ThumbClusterShape | undefined {
  const found = handCluster(board, hand);
  if (!found) return undefined;
  const { members, seatShape } = thumbPoseMembers(board, hand, found.flatMembers, thumbClusterSeatShapeOf(found.switches));
  const primary = primaryKeyId ?? found.cluster.primaryKeyId;
  // A key the user added stands in its ghost cell, as the welled pose stands it.
  const handPrimary = found.cluster.primaryKeyId;
  const ghosts = handPrimary === undefined ? undefined
    : thumbGhostSeats(found.flatMembers, found.cluster.rows, handPrimary, switchPitchMm(nativeSwitchOf(board)).x / 2);
  const shape = primary ? buildThumbClusterShape(members, primary, adjustments, seatShape, ghosts) : undefined;
  const deleted = new Set(deletedSwitchesOf(board).map((s) => s.id));
  return shape && { ...shape, keys: shape.keys.filter((k) => !deleted.has(k.keyId) || k.keyId === shape.primaryKeyId) };
}

/**
 * The board's own welled shape for a hand with `keyIds` held as members in their own right: each key's place is
 * its pose in `shown` (the cluster as shown in the same primary's frame, `shownThumbShapeOf`), the place it stands at
 * now, with no key it rides. A key the shape already holds takes the new place; the rest of the shape is as it was.
 */
export function ownThumbShapeWithKeys(
  base: LykillThumbShape, shown: ThumbClusterShape, keyIds: readonly string[],
): LykillThumbShape {
  const held = new Set(keyIds);
  const placed = shown.keys.filter((k) => held.has(k.keyId)).map((k) => ({
    keyId: k.keyId, position: k.position, rotationDeg: k.rotationDeg, tiltXDeg: k.tiltXDeg, tiltYDeg: k.tiltYDeg,
  }));
  return { ...base, keys: [...base.keys.filter((k) => !held.has(k.keyId)), ...placed] };
}
