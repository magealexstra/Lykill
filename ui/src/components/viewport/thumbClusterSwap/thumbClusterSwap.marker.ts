/**
 * The mark a swapped-in thumb key carries: its FULL pose from the cluster file, in the frame of
 * the cluster's primary key. `swapThumbCluster` stamps it on every key it puts in; the generator reads it back
 * (`thumbClusterSeatShapeOf`) so a welled board places the cluster's own shape, tilt and height included,
 * rather than one rebuilt from the flat seats. Transient, like `USER_ADDED_SWITCH_MARKER`: it lives only on
 * the derived board's switch objects, never in a board file.
 *
 * A leaf module (type imports only), so the swap and the thumb assembly can both read it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSwitch } from '@/types/lykillBoard';
import type { ThumbClusterShape, ThumbClusterShapeKey } from '@/types/thumbCluster.shape';

const THUMB_CLUSTER_SEAT_MARKER = 'thumbClusterSeat' as const;

/** What the mark holds: the key's pose in the frame of `primaryKeyId` (the swapped-in primary's switch id), and the
 * cluster hand's lean (`ThumbClusterShape.leanXDeg`, `leanYDeg`, `leanZDeg`), the same on every key of the hand. */
export interface ThumbClusterSeat extends Pick<ThumbClusterShape, 'leanXDeg' | 'leanYDeg' | 'leanZDeg'> {
  primaryKeyId: string;
  key: ThumbClusterShapeKey;
}

/** The start of every swapped-in key id of cluster `clusterId` on `hand` (`swappedThumbKeyId` adds the key id). */
export const swappedThumbKeyPrefix = (hand: 'left' | 'right', clusterId: string): string =>
  `${hand === 'left' ? 'L' : 'R'}_tc_${clusterId}_`;

/** Is `keyId` a swapped-in key of the cluster `clusterId` (either hand)? */
export const isSwappedKeyOfCluster = (keyId: string, clusterId: string): boolean =>
  keyId.startsWith(swappedThumbKeyPrefix('left', clusterId)) || keyId.startsWith(swappedThumbKeyPrefix('right', clusterId));

type MarkedSwitch = LykillSwitch & { [THUMB_CLUSTER_SEAT_MARKER]?: ThumbClusterSeat };

/** `sw` with the mark on it. */
export function withThumbClusterSeat(sw: LykillSwitch, seat: ThumbClusterSeat): LykillSwitch {
  return { ...sw, [THUMB_CLUSTER_SEAT_MARKER]: seat } as MarkedSwitch;
}

/** The mark on `sw`, if it is a swapped-in thumb key. */
export function thumbClusterSeatOf(sw: LykillSwitch): ThumbClusterSeat | undefined {
  return (sw as MarkedSwitch)[THUMB_CLUSTER_SEAT_MARKER];
}

/**
 * The swapped-in cluster's shape among `switches` (one hand's): every marked key's file pose, in the frame of
 * the primary they name, and the hand's lean. Undefined when no switch is marked (the board's own cluster).
 */
export function thumbClusterSeatShapeOf(switches: readonly LykillSwitch[]): ThumbClusterShape | undefined {
  const seats = switches.flatMap((sw) => { const s = thumbClusterSeatOf(sw); return s ? [s] : []; });
  if (seats.length === 0) return undefined;
  const { primaryKeyId, leanXDeg, leanYDeg, leanZDeg } = seats[0];
  return {
    primaryKeyId, keys: seats.map((s) => s.key),
    ...(leanXDeg !== undefined ? { leanXDeg } : {}), ...(leanYDeg !== undefined ? { leanYDeg } : {}),
    ...(leanZDeg !== undefined ? { leanZDeg } : {}),
  };
}
