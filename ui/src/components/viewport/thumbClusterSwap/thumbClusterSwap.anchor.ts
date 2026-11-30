/**
 * The anchor a swapped-in thumb cluster is laid on, read off the board itself: the board's PRIMARY THUMB KEY gives
 * the point and its THUMB ROW'S RUN gives the direction. The cluster's own primary goes on the point and its own
 * primary's row along the run, so any cluster lands where the board's thumb stands, turned to it.
 *
 * THE RUN of a row: the principal direction of its keys' centres in plan, pointed along its primary's own X (the
 * primary's heading); a row of one key runs along that key's X. The same rule reads the board's row and the
 * cluster's, so the two compare like for like.
 *
 * The board's primary and rows are its assignment's (`LykillHandAssignment.primaryThumb`, `thumbRows`). Shown flat
 * they stand at their flat seats; shown welled at the well's seats, laid out by the board's own welled thumb shape
 * when it has one (`thumbPoseMembers`), as the well places them. A primary the user deleted still anchors: it is read
 * from the board's deleted switches.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillHand, LykillHandAssignment } from '@/types/lykillBoard';
import type { ThumbClusterHand } from '@/types/thumbCluster';
import { poseRotZRad } from '@/components/viewport/boardWellPose/boardWellPose.evaluate';
import { resolveThumbRows } from '@/components/viewport/boardWellPose/boardWellPose.thumb';
import type { ThumbClusterMember } from '@/components/viewport/boardWellPose/boardWellPose.types';
import { thumbMemberOf, thumbPoseMembers } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.thumbAssembly';
import { deletedSwitchesOf } from '@/types/lykillBoard.deleted';
import { seatedBoardOf } from '@/types/lykillBoard.welled';

/** Where a cluster's primary goes on the board and how the cluster's own frame is turned there (radians). */
export interface ThumbClusterAnchor {
  x: number;
  y: number;
  headingRad: number;
}

/** The board's primary thumb key and its row's run, one hand. */
interface BoardThumbRun {
  x: number;
  y: number;
  runRad: number;
}

/** A row's run (radians in plan): the principal direction of `row`, pointed along `primary`'s X; its X alone for a
 * row of one key or of keys at one point. */
function rowRunRad(row: readonly ThumbClusterMember[], primary: ThumbClusterMember): number {
  const n = row.length;
  const meanX = row.reduce((s, m) => s + m.x, 0) / n;
  const meanY = row.reduce((s, m) => s + m.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const m of row) {
    sxx += (m.x - meanX) ** 2;
    sxy += (m.x - meanX) * (m.y - meanY);
    syy += (m.y - meanY) ** 2;
  }
  if (n < 2 || sxx + syy < 1e-9) return primary.rotZRad;
  const axis = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return Math.cos(axis - primary.rotZRad) >= 0 ? axis : axis + Math.PI;
}

/**
 * `hand`'s primary thumb key on `board` and its row's run, as the board is shown (`isFlat`: its flat seats; else the
 * well's). Undefined when the hand has no primary thumb key assigned, or the key is not on the board.
 */
export function boardThumbRunOf(
  board: LykillBoard, hand: LykillHand, assigned: LykillHandAssignment, isFlat: boolean,
): BoardThumbRun | undefined {
  const primaryId = assigned.primaryThumb;
  if (!primaryId) return undefined;
  const seated = isFlat ? board : seatedBoardOf(board);
  const byId = new Map([...seated.switches, ...deletedSwitchesOf(seated)].map((s) => [s.id, s]));
  const flatMembers = assigned.thumbs.flatMap((id) => { const s = byId.get(id); return s ? [thumbMemberOf(s)] : []; });
  const members = isFlat ? flatMembers : thumbPoseMembers(seated, hand, flatMembers).members;
  const memberOf = new Map(members.map((m) => [m.keyId, m]));
  const primary = memberOf.get(primaryId);
  if (!primary) return undefined;
  const rowIds = assigned.thumbRows.find((row) => row.includes(primaryId)) ?? [primaryId];
  const row = rowIds.flatMap((id) => { const m = memberOf.get(id); return m ? [m] : []; });
  return { x: primary.x, y: primary.y, runRad: rowRunRad(row, primary) };
}

/** The run of the cluster's primary row in the cluster's own frame (its primary at the origin, unturned); the row
 * grouped as the T rule groups a cluster (`resolveThumbRows`, a right hand read mirrored). */
function clusterRunRad(cluster: ThumbClusterHand, hand: LykillHand): number {
  const members: ThumbClusterMember[] = cluster.keys.map((k) => ({
    keyId: k.keyId, x: k.position[0], y: k.position[1], z: k.position[2], rotZRad: poseRotZRad(k.rotationDeg),
  }));
  const leftSpace = hand === 'right' ? members.map((m) => ({ ...m, x: -m.x, rotZRad: -m.rotZRad })) : members;
  const rowIds = resolveThumbRows(leftSpace).rows.find((row) => row.includes(cluster.primaryKeyId)) ?? [cluster.primaryKeyId];
  const memberOf = new Map(members.map((m) => [m.keyId, m]));
  const row = rowIds.flatMap((id) => { const m = memberOf.get(id); return m ? [m] : []; });
  const primary = memberOf.get(cluster.primaryKeyId) ?? { keyId: cluster.primaryKeyId, x: 0, y: 0, z: 0, rotZRad: 0 };
  return rowRunRad(row, primary);
}

/** The anchor of `cluster` on the board: its primary on the board's, turned so its row runs along the board's. */
export function thumbClusterAnchorOf(board: BoardThumbRun, cluster: ThumbClusterHand, hand: LykillHand): ThumbClusterAnchor {
  return { x: board.x, y: board.y, headingRad: board.runRad - clusterRunRad(cluster, hand) };
}
