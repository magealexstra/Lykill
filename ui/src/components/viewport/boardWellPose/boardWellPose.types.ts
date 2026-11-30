/**
 * The thumb cluster's shared types for the `boardWellPose` module: its members, rows, anchor input, tip path
 * frame and clearance (the shape's are `types/thumbCluster.shape.ts`). No behaviour lives here.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ThumbTipPath } from '@/data/handKinematics/handKinematics.types';
import type { WellPose } from '../../../types/keyboardTypes.poseStages';
import type { KeyCapUnits } from './boardWellPose.bodies';

/**
 * One thumb switch as the cluster solve sees it: the board's own authored
 * in-plane pose for that key, in the ACTUAL side's own flat coordinates, key
 * overrides already applied. `z` is carried for completeness and is not read:
 * every loaded cluster is placed from its flat origin.
 */
export interface ThumbClusterMember {
  keyId: string;
  x: number;
  y: number;
  z: number;
  /** The key's own board-declared splay about Z, radians. */
  rotZRad: number;
  /** Set on a key the user added (the off-PCB marker, `isUserAddedSwitch`), absent on
   * every key the board declares. The cluster is placed from the board's own keys only (`resolvePosedThumbAnchor`);
   * an added key is seated beside its anchor on the cluster as it stands. */
  userAdded?: true;
}

/**
 * Rows and T numbering over one half's thumb cluster (the intake standard's
 * "Thumb order").
 *
 * `rows[0]` is the LOWEST row and each row lists its members innermost-first;
 * `byKeyId` carries the same information per key as `T<thumbIndex>` (1-based)
 * plus the row it sits in. `rowDirection` is the unit in-plane row axis and
 * `rowNormal` its perpendicular, oriented from the lowest row toward the ones
 * above it -- the axis the per-row rise is measured along.
 */
export interface ThumbRowAssignment {
  byKeyId: Map<string, { thumbIndex: number; rowIndex: number }>;
  rows: string[][];
  rowDirection: [number, number];
  rowNormal: [number, number];
}

/**
 * Where one half's thumb cluster goes (the primary key's pose on the resting
 * thumb tip, `resolveThumbClusterAnchor`), and the frame the sweep-path
 * suggestion is laid on.
 *
 * `pointerHomeKey*` is the datum `evaluateWellPose` already pivots the
 * finger well on (the assigned pointer home key), in this side's own flat
 * coordinates. `pointerHomeMove` is how far the pose carries that key from
 * its place in the file, as the pose places it (its tip offset included).
 * `homeOffsetX/Y/Z` is the primary's home against the key so placed, the
 * hand's (`thumbHomeOffsetOf`). `clusterTiltDeg` is the board's cluster tilt (`thumbClusterTiltOf`): the
 * primary's normal (and with it the rigid cluster's) leans that far off
 * vertical, across the row toward the palm. `tipPath` is
 * `ThumbClusterPlacement.tipPath` (LEFT hand, board frame, offsets from the
 * resting tip): the thumb tip's forward-kinematic path, whose leaving
 * direction sets the axis of that lean.
 */
export interface ThumbAnchorInput {
  members: ReadonlyArray<ThumbClusterMember>;
  /**
   * The cluster's rows as marked in Assign (`LykillHandAssignment.thumbRows`, keys present on the
   * hand). When given, the rows are read from it (`thumbRowsFromAssignment`) and none is grouped from geometry
   * (a geometric tie can break differently per half).
   */
  rows?: ReadonlyArray<ReadonlyArray<string>>;
  /** Resolved by `fingerColumnKinematics.thumbAssembly`. */
  primaryKeyId: string;
  /**
   * The key whose row wins a tie for the row axis (`thumbRowsFromAssignment`), so the cluster's tilt axis is the
   * cluster's own and no change of primary turns it: the board's stored shape's primary. Absent: the primary.
   */
  rowKeyId?: string;
  pointerHomeKeyX: number;
  pointerHomeKeyY: number;
  pointerHomeKeyZ: number;
  /** How far the pose moves the pointer home key from `pointerHomeKey*`, mm, in this side's own coordinates. */
  pointerHomeMove: readonly [number, number, number];
  /** The primary's home across from the pointer home key toward the thumb, mm, in LEFT-hand space (a right half's is
   * mirrored with it). */
  homeOffsetX: number;
  /** The primary's home behind (negative) the pointer home key, mm. */
  homeOffsetY: number;
  /** The primary's home above (positive) the pointer home key, mm. */
  homeOffsetZ: number;
  /** The board's cluster tilt (`thumbClusterTiltOf`), degrees off vertical. */
  clusterTiltDeg: number;
  /** `ThumbClusterPlacement.tipPath`: the tip path, left hand, board frame. */
  tipPath: ThumbTipPath;
  side: 'left' | 'right' | 'center';
}

/**
 * The tip path frame of one half's thumb, in LEFT-hand board space (a right
 * half is solved mirrored, so its frame reads the same as the left's). The
 * rigid cluster's tilt leans across `radial`; the sweep-path
 * suggestion walks the row along it. Never persisted.
 *
 * The row's signed in-row distance s (outboard along the row positive) is arc
 * length along the path from the resting tip.
 * `forward` names the half of the path that s > 0 walks; s < 0 walks the
 * other: the palmward half where it leaves the tip outboard along the row
 * (both shipped boards: the row runs from the primary under the palm), else
 * the away-from-palm half. Where the chosen half still leaves the tip more
 * than 45 deg off the row's outboard direction, the whole path is turned
 * about the tip by `rotationRad` to run along the row.
 */
export interface ThumbArcFrame {
  /** The path as the hand model solved it (unturned). */
  path: ThumbTipPath;
  /** The half of `path` that s > 0 walks. */
  forward: 'palmward' | 'awayFromPalm';
  /** Turn applied to the whole path about the tip, radians (0 unless the
   * chosen half leaves more than 45 deg off the row). */
  rotationRad: number;
  /** Unit tangent at the tip on the s > 0 side, after any turn: the
   * primary's heading reference (phi = 0). */
  tangent: [number, number];
  /** `tangent` turned 90 deg clockwise: across the row away from the palm
   * side (the cluster's tilt leans the other way, toward the palm). */
  radial: [number, number];
  /** The row's outboard direction (`resolveThumbRows.rowDirection`, sign
   * chosen so that it points to lower x in left-hand space). */
  outboard: [number, number];
}

/**
 * One placed key as the thumb clearance solve
 * (`boardWellPose.thumbClearance.ts`) sees it: its pose exactly as the renderer
 * mounts it (`KeyNode.position` / `KeyNode.rotation`, Euler 'XYZ'), its label
 * for the report, and its cap size in units (`KeyNode.unitWidth` / `unitHeight`, the drawn key's own).
 */
export interface ThumbClearanceKey extends KeyCapUnits {
  keyId: string;
  label: string;
  position: [number, number, number];
  rotation: [number, number, number];
}

/** A thumb-vs-finger key pair and how far its tightest body pair is from
 * its required buffer (negative = short of it; below minus the buffer = the
 * bodies interpenetrate). */
export interface ThumbClearancePair {
  thumbLabel: string;
  fingerLabel: string;
  /** Signed SAT separation of the tightest body pair (or the plan gap of the two placeholders), mm. */
  separationMm: number;
  /** The buffer that body pair must clear, mm. */
  requiredMm: number;
}

/** Result of the -Y clearance solve for one half's thumb cluster. */
export interface ThumbClearanceResult {
  /** The proximal (-Y) translation applied to every thumb key, mm, >= 0. */
  offsetMm: number;
  /** True when the cluster clears every finger key at `offsetMm`. False
   * means the search hit its limit (twice `THUMB_CLEARANCE_MAX_OFFSET_MM`)
   * and the cluster is left there, still colliding. */
  cleared: boolean;
  /** The worst pair at the model's own placement (offset 0), or undefined
   * when no thumb-finger pair is anywhere near its buffer. */
  worstBefore?: ThumbClearancePair;
  /** The last pair to clear -- the pair the push moved the cluster
   * off, read just short of where it stops. Undefined when the cluster needed no move. */
  bindingPair?: ThumbClearancePair;
  /** Where the keep-out boxes alone first clear on the same push, to the push's tolerance, the plan keep-out left out
   * (at most `offsetMm`): the stage record's split of a push the plan keep-out bound. */
  boxOffsetMm: number;
  /** The search limit came before the plate web between the cluster and the matrix: the cluster stops where the boxes
   * and the footprints hold, and the web is this much short of its minimum there, mm. Absent: the web holds. */
  webShortMm?: number;
}

/** A placed pose, with the key it rides when the key is one the user added. */
export type RiderPose = WellPose & { ridesKeyId?: string };
