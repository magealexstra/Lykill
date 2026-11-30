/**
 * The thumb members of a board half: the thumb home offset, the member list, the T numbering and the primary resolution.
 * Public API through `index.ts`.
 */

import type { LykillBoard, LykillSwitch } from '@/types/lykillBoard';
import { deletedSwitchesOf } from '@/types/lykillBoard.deleted';
import { resolveBoardAssignment } from '@/data/boardLoader.assignment';
import { LARGE_THUMB_HOME_SETBACK_MM, type ThumbHomeMm } from '@/data/handKinematics';
import { poseRotZRad } from '../../boardWellPose/boardWellPose.evaluate';
import { resolveThumbRows, thumbHomeRiseMm } from '../../boardWellPose/boardWellPose.thumb';
import type { AssignedHandIdentity } from '../../boardWellPose/boardWellPose.assignment';
import type { ThumbClusterMember } from '../../boardWellPose/boardWellPose.types';
import { isUserAddedSwitch } from '../fingerColumnKinematics.columnIdentity';
import type { PrimaryThumbResolution, ThumbSide } from './fingerColumnKinematics.thumbAssembly.types';

/**
 * The primary's home against the pointer home key as the pose places it, for one hand, in LEFT-hand space: across
 * (`xMm`, toward the thumb) and back (`yMm`, negative toward the typist) by the hand's home (`ThumbHomeMm`), up
 * (`zMm`) by the matrix's depth (`thumbHomeRiseMm`, `matrixDepthMm` from `matrixDepthOf`) at this hand's scale
 * against Large's (its home setback over Large's).
 */
export function thumbHomeOffsetOf(home: ThumbHomeMm, matrixDepthMm: number): { xMm: number; yMm: number; zMm: number } {
  const handScale = home.setbackMm / LARGE_THUMB_HOME_SETBACK_MM;
  return { xMm: home.spreadMm, yMm: -home.setbackMm, zMm: thumbHomeRiseMm(matrixDepthMm, handScale) };
}

/**
 * How deep one hand's matrix is, mm: its finger keys (not thumbs, not "neither" keys) from the nearest row to the
 * farthest, by flat Y between key centres. A key the user deleted counts, as the file lays the matrix; a key the user
 * added does not, so neither moves the thumb. Zero for a hand with fewer than two finger keys.
 */
export function matrixDepthOf(identity: AssignedHandIdentity, handSwitches: readonly LykillSwitch[]): number {
  const ys = handSwitches
    .filter((s) => !isUserAddedSwitch(s) && identity.roleOf.get(s.id)?.role === 'finger')
    .map((s) => s.y);
  return ys.length > 1 ? Math.max(...ys) - Math.min(...ys) : 0;
}

/** This side's thumb switches as the cluster solve sees them, in the side's
 * own flat coordinates. Key overrides are deliberately NOT applied: the T
 * numbering is a property of the board's declared cluster, so nudging one key
 * in the editor must not renumber the rest. */
export function collectThumbMembers(board: LykillBoard, side: ThumbSide): ThumbClusterMember[] {
  return board.switches
    .filter((s) => (s.side === side || s.side === 'center') && Boolean(s.isThumb))
    .map(thumbMemberOf);
}

export function thumbMemberOf(s: LykillSwitch): ThumbClusterMember {
  return {
    keyId: s.id,
    x: s.x,
    y: s.y,
    z: s.z,
    // The solve reads the rotation modulo 180, so a key turned 180 degrees is placed as one unturned.
    rotZRad: poseRotZRad(s.rotationDeg),
    ...(isUserAddedSwitch(s) ? { userAdded: true as const } : {}),
  };
}

/**
 * T numbering for one side (intake standard 12, "Thumb order").
 *
 * Right-hand coordinates are mirrored in first, so the numbering rule is
 * stated once: innermost switch of the lowest row is T1, count outward across
 * that row, then step up. Each side is still numbered from its OWN innermost
 * switch -- mirroring here is a coordinate convention, not "the right copies
 * the left" -- so an asymmetric cluster numbers correctly on both halves.
 */
export function resolveThumbIndices(
  members: ReadonlyArray<ThumbClusterMember>, side: ThumbSide,
): Map<string, number> {
  const inLeftSpace = side === 'right'
    ? members.map((m) => ({ ...m, x: -m.x }))
    : members;
  const { byKeyId } = resolveThumbRows(inLeftSpace);
  const out = new Map<string, number>();
  for (const [keyId, entry] of byKeyId) out.set(keyId, entry.thumbIndex);
  return out;
}

/**
 * Each side's primary thumb key, by the primary rule (`index.ts`): never guessed from a legend or the cluster's
 * geometry.
 *
 * A board that carries an assignment: the hand's primary the assignment names (a member of its thumbs, on the board or
 * deleted), and none for a hand that names none, as the pose reads it (`assignedThumbCluster`): its cluster stands on
 * the half's origin and the collisions bar names the hand.
 *
 * A board with none: the central key of the side's cluster's bottom row (`resolveThumbRows`, the T numbering's rows;
 * the row's keys counted from its innermost, the inner of the two middle keys on a row of an even count). The keys the
 * user deleted are read with the rest, so a delete never hands the primary to another thumb.
 */
export function resolvePrimaryThumbKeys(board: LykillBoard): PrimaryThumbResolution {
  const assignment = resolveBoardAssignment(board);
  if (assignment) {
    const primaryOf = (side: ThumbSide): string | undefined => {
      const hand = assignment.hands[side];
      return hand?.primaryThumb !== undefined && hand.thumbs.includes(hand.primaryThumb) ? hand.primaryThumb : undefined;
    };
    return { keyId: { left: primaryOf('left'), right: primaryOf('right') } };
  }
  const centralOf = (side: ThumbSide): string | undefined => {
    const members = [...board.switches, ...deletedSwitchesOf(board)]
      .filter((s) => (s.side === side || s.side === 'center') && Boolean(s.isThumb))
      .map(thumbMemberOf);
    const inLeftSpace = side === 'right' ? members.map((m) => ({ ...m, x: -m.x })) : members;
    const bottom = resolveThumbRows(inLeftSpace).rows[0];
    return bottom?.[Math.floor((bottom.length - 1) / 2)];
  };
  return { keyId: { left: centralOf('left'), right: centralOf('right') } };
}
