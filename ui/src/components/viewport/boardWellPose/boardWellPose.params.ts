/**
 * boardWellPose.params.ts -- the solves' inputs: the finger well's (`WellParams`, read by `evaluateWellPose`) and the
 * sweep-path suggestion's (`ThumbClusterSolveInput`). No behaviour lives here.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeepOutSpec, KeyCapUnits } from './boardWellPose.bodies';
import type { PlanKeepOut } from './boardWellPose.footprint';
import type { FingerKey, HandKinematicsSolution } from '@/data/handKinematics/handKinematics.types';
import type { ExtendedColumnTurn } from './boardWellPose.extended';
import type { ThumbAnchorInput, ThumbClusterMember } from './boardWellPose.types';
import type { ArcOffsetDeg, TipOffsets } from '@/types/lykillSkra';
import type { RowWalks } from './boardWellPose.rows';

export interface WellParams {
  /**
   * The "Row Gap (mm)" slider. Added to every row step's chord target AFTER
   * the clearance floor (`boardWellPose.rows.ts`,
   * `resolveRowPoseWithRunningCap`) -- opens rows, never closes them below
   * the cap-body clearance chord.
   */
  rowGapMm: number;
  /**
   * The stack datum in the clearance: the switch spec's
   * `glbModelOriginOffsetZMm` when the board uses a standard PCB, else 0 --
   * resolved once per board (`fingerColumnKinematics.generator.ts`) from the
   * live `switchType`, the same source `keyModels.switchAndKeycap.tsx` reads
   * for its own mount offset. Threaded into the row block's cap-body
   * clearance solve (`boardWellPose.rows.ts`, `solveClearanceSeatChordMm`) so
   * the clearance geometry agrees with what renders on a standard-PCB board,
   * where the switch (and cap) mount above the node origin.
   */
  capDatumLiftMm: number;
  /**
   * The keep-out spec the row block's clearance solve boxes every key with,
   * resolved once per board (`fingerColumnKinematics.generator.ts`) from the
   * SAME switch / keycap profile / socket selection the column clearance
   * model receives (`keepOutSelection`), so the box follows the selected
   * socket on the render path.
   */
  keepOutSpec: Readonly<KeepOutSpec>;
  /** The plan keep-out the row block holds each row's placeholder footprint to beside the 3D test, the
   * same one the column model and the cluster push read (`boardWellPose.footprint.ts`). */
  planKeepOut: PlanKeepOut;
  handKinematics?: HandKinematicsSolution;
  /** Reference height for clearance cap (mm). */
  hRef: number;
  /**
   * The pointer home key's own flat (pre-ergonomics), board-frame Y -- the
   * datum a column with no home key measures its row reach against (board
   * frame +Y = far = extension, matching `evaluateFingerRow`'s sign
   * directly). Same datum `ThumbClusterContext.pointerHomeKeyY` carries --
   * one shared home-key position, never a second one invented for the row
   * path.
   */
  pointerHomeKeyY: number;
  /**
   * For each column, keyed by its anatomical column (on a loaded board the
   * assigned one), the flat board-frame Y of EVERY key of the column (any
   * order). The running per-step cap walks the column outward from home
   * through these (`resolveRowPoseWithRunningCap`): distances are
   * `y - columnHomeY[key]` and adjacency is by real Y, never by row index.
   * `evaluateWellPose` keys by `String(col)` only for a key with no
   * anatomical column.
   */
  columnRowYs: Record<string, number[]>;
  /**
   * For each column (same key as `columnRowYs`), the flat board-frame Y of
   * the column's OWN home key (the assigned home key on a loaded board): each
   * column's row arc is measured from its own home key, never from the
   * pointer's, and column-to-column height is carried by the column-arc block
   * alone. A column with no home key takes its pointer-side anatomical
   * neighbour's datum, ultimately `pointerHomeKeyY` (`resolveColumnPlacement`).
   */
  columnHomeY: Record<string, number>;
  /**
   * Per-column zeroing shift so a column's own home-row key lands at the
   * pointer's home datum before any hand term (stagger, height, spread) is
   * added -- `pointerHomeY - columnHomeY[key]` for Y, `pointerHomeX -
   * columnHomeX[key]` for X (`key` = the anatomical column group key, see
   * `columnRowYs`'s doc comment). Native row-to-row Y offsets within a column
   * and per-key rotZ are untouched -- this shifts the whole column by one
   * constant. A column with no home-row key at all takes its primary-side
   * anatomically ADJACENT group's shift (never a matrix-column neighbour).
   */
  nativeHomeYShift: Record<string, number>;
  /** @see nativeHomeYShift -- same mechanism, board X. Requires mirroring for
   * the right hand (raw board data, unlike the hand-kinematics-derived
   * `columnXOffsetMm` below) -- see `evaluateWellPose`'s mirror branch. */
  nativeHomeXShift: Record<string, number>;
  /**
   * The per-column X placement delta applied AFTER `nativeHomeXShift` zeroes
   * the column onto the pointer's X -- a bare finger column's own
   * `restingTipXMm[finger]`, or an extended column's primary-plus-N-pitch
   * placement, both already clearance-corrected. Computed once per board
   * (`resolveColumnXOffsets`), entirely from anatomical/hand-kinematics data
   * (never raw board X), so -- like `restingTipYMm` -- it is added directly in
   * `evaluateWellPose`'s shared body and is mirrored by the side wrapper.
   * Keyed by the anatomical column group key, same as `columnRowYs`.
   */
  columnXOffsetMm: Record<string, number>;
  /**
   * Full-height extended columns (row-0 key present) step back `-4mm x N` in
   * Y from their primary column; 0 for a bare column or a non-full-height
   * extended column; a single-key column takes its reference column's step
   * (`resolveColumnPlacement`). Computed once per board, added directly
   * (side-agnostic, like `columnXOffsetMm`) since Y never mirrors. Keyed by
   * the anatomical column group key, same as `columnRowYs`.
   */
  columnYOffsetMm: Record<string, number>;
  /** 0..1, scales every finger's effective resting-tip HEIGHT (Z) before well placement. */
  heightDisparityScale: number;
  /**
   * 0..1, scales every finger's resting-tip SETBACK (Y, the column stagger)
   * before well placement, the twin of `heightDisparityScale`.
   */
  staggerDisparityScale: number;
  /** Each finger's arc offset, degrees per row, near and far (`KeyboardState.fingerArcOffsetDeg`), read by its columns'
   * row walk, its extended columns' among them. */
  fingerArcOffsetDeg: Readonly<Record<FingerKey, Readonly<ArcOffsetDeg>>>;
  /**
   * The person's tip offsets (`KeyboardState.tipOffsets`, `boardWellPose.tipOffset.ts`): each column's setback turns it
   * about its knuckle and its height lifts it (`evaluateWellPose`); its spread is in `columnXOffsetMm`.
   */
  tipOffsets: Readonly<TipOffsets>;
  /**
   * Edge Meet: each extended key's move (`boardWellPose.extended.ts`), keyed by the key's id, in the left hand's pose
   * frame: the key is posed as its finger's column and moved by it. Resolved once per hand by the column walk
   * (`resolveColumnPlacement`). A key with no entry is not moved (in plan, or not an extended key).
   */
  extendedKeyTurn: Record<string, ExtendedColumnTurn>;
  /**
   * Edge Meet: the unlinked extended columns met from their parents without their own setback, height and splay, then
   * moved by them as one piece after the walk (`ExtendedOwnMove`), by column; empty in plan. For the stage record
   * only: such a column's own tip offset and splay are no stages of their own (the meet places it from its parent
   * whatever pose they made), and its `extendedTurn` stage names the move.
   */
  extendedOwnMove: Record<string, ExtendedOwnMove>;
  /**
   * Each splayed column's yaw about its home key's up axis (`columnSplayDeg`, `splayTurn`), keyed by its anatomical
   * column, in the left hand's pose frame: laid on every key of the column after its tip offset and its plan shift,
   * before an extended key's move. Resolved once per hand by the column walk (`resolveColumnPlacement`), from the column
   * as the walk placed it, so the pose stands where the clearance model and Edge Meet saw it. A column with no entry is
   * straight.
   */
  columnSplayTurn: Record<string, ExtendedColumnTurn>;
  /**
   * The column walk's parts per column (`resolveColumnXOffsets`), for the stage record only:
   * `columnXOffsetMm` is `spreadMm` (the cascade at the measured or native pitch) plus the walk's slide plus `planMm`
   * (the plan keep-out's share). Never read by the pose itself.
   */
  columnWalkTrace: Record<string, ColumnWalkShare>;
  /** The hand's row walks, each step solved once for every key and for the column model (`RowWalks`); absent: each
   * key walks its own. */
  rowWalks?: RowWalks;
}

/** An unlinked extended column's own move under Edge Meet (`WellParams.extendedOwnMove`): its setback along board Y
 * and its height up, mm (`ColumnClearanceColumn.ownShift`), then its splay's difference from its finger's about its
 * home key as met, degrees (`ColumnClearanceColumn.ownSplayRad`). */
export interface ExtendedOwnMove {
  alongMm: number;
  upMm: number;
  splayDeg: number;
}

/** One column's X offset split by the walk's parts (`WellParams.columnWalkTrace`), mm, left-hand convention; and
 * whether the pitch search that placed it ran out with the pair still short (`atLimit`, read at the check's 0.1 mm). */
export interface ColumnWalkShare {
  spreadMm: number;
  planMm: number;
  atLimit?: true;
}

/** One half's thumb cluster as the generator reads it (`assignedThumbSolveInput`): the anchor. */
export interface ThumbClusterLayoutInput extends ThumbAnchorInput {
  /** The members, each with its cap size (`keyCapUnitsOf`, the drawn key's own): the suggestion boxes each key at it. */
  members: ReadonlyArray<ThumbClusterMember & KeyCapUnits>;
}

/**
 * Everything `suggestThumbArrangement` needs for one half: the layout, plus the box the arc-pitch widening and the
 * row-offset widening clear (`keepOutSpec` built with `capDatumLiftMm`), the same resolved spec and lift every other
 * solve and the live check use.
 */
export interface ThumbClusterSolveInput extends ThumbClusterLayoutInput {
  keepOutSpec: Readonly<KeepOutSpec>;
  capDatumLiftMm: number;
}
