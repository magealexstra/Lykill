/**
 * A thumb cluster's shape as plain data: which key is primary and every key's pose in the primary's frame (the
 * block a cluster file and a welled board save). The pose builds and places it (`boardWellPose.thumbShape.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/**
 * One key of a thumb cluster's shape: its FULL pose in
 * the PRIMARY key's frame -- the frame of the primary's flat seat (origin at
 * its centre, x and y along its own turned axes, z up), never a THREE object.
 * `position` is mm. The rotation follows the board file's pose contract
 * (`lykillBoard.pose.ts`): `R = Rz(rotationDeg) * Ry(tiltYDeg) * Rx(tiltXDeg)`,
 * degrees, relative to the primary's axes. The primary's own entry is the
 * identity unless it carries its own adjustment.
 */
export interface ThumbClusterShapeKey {
  keyId: string;
  position: [number, number, number];
  rotationDeg: number;
  tiltXDeg: number;
  tiltYDeg: number;
  /** On a key added to a swapped-in cluster, the key it rides (`buildThumbClusterShape`); never saved. */
  ridesKeyId?: string;
}

/**
 * A thumb cluster as one rigid piece (the block a cluster file saves): which
 * key is primary, and every key's pose in the primary's frame. Plain data.
 * Built from the flat board with the per-key adjustments on top
 * (`buildThumbClusterShape`), or suggested from the thumb's sweep path
 * (`suggestThumbArrangement`); placed by putting the primary's frame on the
 * cluster anchor (`placeThumbClusterShape`).
 *
 * THE LEAN (`leanXDeg`, `leanYDeg`, `leanZDeg`, degrees, each 0 where absent): the whole cluster's turn about the
 * primary, a turn in the world frame (the half's untented frame) applied after the anchor's tilt, exactly where a thumb
 * cluster move turns (`applyThumbUserAdjustments`, `adjustPose`): `R = Euler(leanXDeg, leanYDeg, leanZDeg, 'XYZ')`
 * (`Rx * Ry * Rz`), about the primary's posed centre (the anchor with the row step and the push laid on), the keys at
 * `R * pose`. Like a cluster move, the lean sits after the clearance: the drop and the push are solved on the cluster
 * with no lean. The primary's in-plane heading (`LykillThumbShape.primaryRotationDeg`) is apart: the seeded heading the
 * anchor reads, before the tilt. A cluster move's whole turn folds into the lean unchanged. `leanXDeg` and `leanYDeg`
 * within `THUMB_SHAPE_LEAN_RANGE_DEG`; `leanZDeg` within `THUMB_SHAPE_LEAN_Z_RANGE_DEG`, the full circle. A right hand's
 * is its own, as its keys are: a mirrored half keeps `leanXDeg` and negates `leanYDeg` and `leanZDeg`.
 */
export interface ThumbClusterShape {
  primaryKeyId: string;
  keys: ThumbClusterShapeKey[];
  leanXDeg?: number;
  leanYDeg?: number;
  leanZDeg?: number;
}

/** The range `leanXDeg` and `leanYDeg` each hold, degrees (`ThumbClusterShape`). */
export const THUMB_SHAPE_LEAN_RANGE_DEG = { min: -60, max: 60 } as const;

/** The range `leanZDeg` holds, degrees: the full circle, a half turn either way (`ThumbClusterShape`). */
export const THUMB_SHAPE_LEAN_Z_RANGE_DEG = { min: -180, max: 180 } as const;
