/**
 * fingerColumnKinematics.clearanceColumn -- one column of the column clearance model (`ColumnClearanceColumn`, built by
 * `buildColumnClearanceModel` in `fingerColumnKinematics.columnClearance.ts`) and the poses made of it: its keys and
 * its curve at an X offset, each turned by the column's splay (`columnKeyPose`, `columnRowPose`), the column as the walk
 * places it; its splay as a rigid move (`columnSplayTurnAt`); and the slide square to a splayed column (`planYawRad`,
 * `slideTurnAt`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ExtendedColumnTurn, KeepOutSpec, WellPose } from '../boardWellPose';
import type { PlanKeepOut } from '../boardWellPose/boardWellPose.footprint';
import { posePoint, slideTurn, splayTurn, turnPose } from '../boardWellPose';

/**
 * One key of a column, in the WELL frame with the column's own X offset
 * factored out (so a trial pitch is a single scalar added to `localXMm`) and
 * with the pointer home datum subtracted (a constant shared by both columns of
 * a pair, so it cancels out of every separation).
 *
 * Every field mirrors one term of `evaluateWellPose`'s own composition
 * (`boardWellPose.evaluate.ts`), named here so the correspondence is checkable:
 *
 *   px = pointerHomeX + localXMm + columnXOffsetMm[group]
 *   py = pointerHomeY + yMm              (rowPose.dy + columnYOffsetMm + restingTipYMm)
 *   pz = baseZMm                         (z + dz_row + dz_anchor)
 *   rotX = rotXRad                       (the row arc's own dPitch_row)
 *   the column's tip move on Y, Z and rotX (its turn about its knuckle and its lift, `columnTipMove`)
 *
 * then the column's splay (`ColumnClearanceColumn.splay`, laid when the key is posed, `columnKeyPose`), then, on an
 * extended column, its key's Edge Meet move (`placeColumn`).
 */
export interface ColumnClearanceKey {
  keyId: string;
  localXMm: number;
  yMm: number;
  baseZMm: number;
  rotXRad: number;
  /** The key's row distance from its column's home, flat, mm (+ far): which row of its parent it meets (Edge Meet). */
  rowDistanceMm: number;
  /** A user-added key of a column with board keys: it rides the column's placement and takes its own move,
   * but the walk does not test it (`placeColumn`). */
  rider?: true;
}

/** A row of a column's curve at any row distance (no key need stand there), in the model's frame: Y, Z and pitch. */
export interface ColumnClearanceRow {
  yMm: number;
  baseZMm: number;
  rotXRad: number;
}

/** One column group, resolved once per board body: every row's placed pose
 * except the X offset (and an extended column's turn), which the walk decides. */
export interface ColumnClearanceColumn {
  /** The column's roll about board Y, the one `evaluateWellPose` writes into `rotY`: the finger's home roll
   * (`homeColumnRollRad`). */
  rollRad: number;
  /** `WellParams.capDatumLiftMm` -- the stack-datum lift every body rides. */
  liftMm: number;
  /** The resolved keep-out spec every key of this column is boxed
   * with -- the SAME spec for every column of one board body, resolved once
   * in `buildColumnClearanceModel` from `ColumnClearanceModelOpts.keepOutSelection`. */
  spec: Readonly<KeepOutSpec>;
  /** The half's plan keep-out, shared by every column. */
  planKeepOut: PlanKeepOut;
  /** The column's home key (its datum, local X 0, the row block's home), its Y in this frame: Edge Meet's step back
   * reads it. */
  home: { yMm: number };
  /** Every row's placed pose. */
  keys: ColumnClearanceKey[];
  /** The column's curve at any row distance from its home (Edge Meet: a row its keys do not carry, continued). */
  rowAt: (rowDistanceMm: number) => ColumnClearanceRow;
  /** An unlinked extended column with a setback or a height of its own (`isUnlinkedExtended`): under Edge Meet it is
   * met from `column` (itself with no tip move), then the whole column is shifted as one piece,
   * `alongMm` along board Y (positive away from the typist, its setback) and `upMm` up (its height), its turns as met
   * (`placeExtendedColumn`). Absent on every other column. */
  ownShift?: { column: ColumnClearanceColumn; alongMm: number; upMm: number };
  /** The column's splay (`columnSplayDeg`), where it has one: every key and row turned by `rad` about +Z through its
   * home row's seat (`pivotYMm`, at the column's X offset), as the pose turns it (`WellParams.columnSplayTurn`). Absent:
   * straight. */
  splay?: { rad: number; pivotYMm: number };
  /** An unlinked extended column with a splay of its own (`columnSplayDeg`): under Edge Meet the met column follows its
   * parent, then turns by its own splay's difference from its finger's, about its home key as met
   * (`placeExtendedColumn`). Absent on every other column. */
  ownSplayRad?: number;
}

/** `pose`, of a key or row of `column` at X offset `xOffsetMm`, turned by the column's splay where it has one. */
function splayed(column: ColumnClearanceColumn, xOffsetMm: number, pose: WellPose): WellPose {
  return column.splay ? turnPose(pose, splayTurn(column.splay.rad, [xOffsetMm, column.splay.pivotYMm, 0])) : pose;
}

/** The column's splay as a rigid move at X offset `xOffsetMm` (`WellParams.columnSplayTurn`); undefined: straight. */
export function columnSplayTurnAt(column: ColumnClearanceColumn, xOffsetMm: number): ExtendedColumnTurn | undefined {
  return column.splay ? splayTurn(column.splay.rad, [xOffsetMm, column.splay.pivotYMm, 0]) : undefined;
}

/** A key of the column as posed at the given X offset, before any move: its finger's column, splayed. */
export function columnKeyPose(column: ColumnClearanceColumn, key: ColumnClearanceKey, xOffsetMm: number): WellPose {
  return splayed(column, xOffsetMm, {
    position: [key.localXMm + xOffsetMm, key.yMm, key.baseZMm], rotation: [key.rotXRad, column.rollRad, 0],
  });
}

/** The column's curve at a row distance (`ColumnClearanceColumn.rowAt`) as posed at the given X offset, splayed. */
export function columnRowPose(column: ColumnClearanceColumn, rowDistanceMm: number, xOffsetMm: number): WellPose {
  const row = column.rowAt(rowDistanceMm);
  return splayed(column, xOffsetMm, { position: [xOffsetMm, row.yMm, row.baseZMm], rotation: [row.rotXRad, column.rollRad, 0] });
}

/** A yaw under this, radians, is no yaw: a straight column's rows read back through their turns. */
const YAW_EPS_RAD = 1e-9;

/** A pose's yaw in plan, radians: the angle of its local X axis from board +X, about +Z (0 for a straight column). */
export function planYawRad(pose: WellPose): number {
  const x = posePoint(pose, [1, 0, 0]);
  const yaw = Math.atan2(x[1] - pose.position[1], x[0] - pose.position[0]);
  return Math.abs(yaw) < YAW_EPS_RAD ? 0 : yaw;
}

/** `turn` carried a further `mm` along the plan direction at `yawRad` from board +X (a slide square to a splayed
 * column; along board X for a straight one, `slideTurn`). */
export function slideTurnAt(turn: ExtendedColumnTurn, mm: number, yawRad: number): ExtendedColumnTurn {
  if (yawRad === 0) return slideTurn(turn, mm);
  return { ...turn, to: [turn.to[0] + mm * Math.cos(yawRad), turn.to[1] + mm * Math.sin(yawRad), turn.to[2]] };
}
