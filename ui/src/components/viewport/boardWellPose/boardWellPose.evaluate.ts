/**
 * `evaluateWellPose` and `isWellActive` -- the finger-well evaluator itself; `evaluatePlanPose`, its column move in
 * plan alone, for a flat board the hand poses; `columnArcDegPerRow`, a column's arc read back from its placed rows.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { FingerKey } from '@/data/handKinematics/handKinematics.types';
import { resolveRowPoseWithRunningCap, type RowPoseResult, type RowWalkTrace } from './boardWellPose.rows';
import { reflectStages, withReading, writeStage } from './boardWellPose.trace';
import { homeColumnRollRad } from './boardWellPose.columns';
import { offsetTurn, turnPose, type ExtendedColumnTurn } from './boardWellPose.extended';
import {
  columnTipMove, columnTipOffset, NO_ARC_OFFSET, tipMovedYZ, tipPlanShiftMm, type ColumnTipMove,
} from './boardWellPose.tipOffset';
import type { PoseStageRecord, WellPose } from '../../../types/keyboardTypes.poseStages';
import type { ColumnWalkShare, ExtendedOwnMove, WellParams } from './boardWellPose.params';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';

const DEG2RAD = Math.PI / 180;

/**
 * The well is active when a hand kinematics solution exists at all,
 * always true once the app has initialized (`INITIAL_KEYBOARD_STATE` seeds `handKinematics`).
 */
export const isWellActive = (p: WellParams): boolean => p.handKinematics != null;

/**
 * A key's in-plane rotation as the pose reads it, folded into -90..90 degrees and
 * returned in radians. A key turned 180 degrees to correct its switch's orientation is placed, tilted
 * and cleared exactly as the unturned key; the generator adds the remainder (`flipTurnRad`) back last, so the
 * switch, socket and cap are drawn at the full rotation, turned about the key's own normal in place.
 */
export function poseRotZRad(rotationDeg: number | undefined): number {
  const r = (((rotationDeg ?? 0) % 180) + 180) % 180;
  return ((r > 90 ? r - 180 : r) * Math.PI) / 180;
}

/** The part of a key's rotation the pose does not read: a whole number of half turns, radians. */
export function flipTurnRad(rotationDeg: number | undefined): number {
  return ((rotationDeg ?? 0) * Math.PI) / 180 - poseRotZRad(rotationDeg);
}

/**
 * `params` as the left hand reads them: a right hand's `nativeHomeXShift` mirrored. It is read off the right half's
 * own board X (per side in `resolveColumnPlacement`, as `columnHomeY` is); every other field (`columnXOffsetMm`,
 * `restingTipYMm`: hand-kinematics values) is side-agnostic.
 */
function leftHandParams(params: WellParams): WellParams {
  let left = leftParams.get(params);
  if (left === undefined) {
    left = { ...params, nativeHomeXShift: Object.fromEntries(Object.entries(params.nativeHomeXShift).map(([c, v]) => [c, -v])) };
    leftParams.set(params, left);
  }
  return left;
}

/** A right hand's params as the left hand reads them, made once per params object (every key of the hand reads it). */
const leftParams = new WeakMap<WellParams, WellParams>();

/**
 * A finger key's move in plan, in the left hand's frame, the column's whole placement:
 * - X: `nativeHomeXShift` zeros the column's native X onto the pointer's own X; `columnXOffsetMm` then places it at
 *   its finger's resting-tip spread, clearance-corrected.
 * - Y: `nativeHomeYShift` zeros the column's native Y onto the pointer's own Y, `columnYOffsetMm` steps an extended
 *   column back, and `restingTipYMm[finger]` is the one stagger term -- an in-plane ergonomic offset, the one thing
 *   here the board does not own -- scaled by Stagger Disparity, so the pose need not place
 *   a column at the finger's full measured setback.
 * The well adds it to its row and column arcs; a flat board's hand pose is this move alone (`evaluatePlanPose`).
 */
function columnPlanShiftMm(params: WellParams, groupKey: string, effectiveFinger: FingerKey | undefined): [number, number] {
  const xMm = (params.nativeHomeXShift[groupKey] ?? 0) + (params.columnXOffsetMm[groupKey] ?? 0);
  const yMm = (params.nativeHomeYShift[groupKey] ?? 0) + (params.columnYOffsetMm[groupKey] ?? 0);
  if (!params.handKinematics || !effectiveFinger) return [xMm, yMm];
  return [xMm, yMm + params.staggerDisparityScale
    * params.handKinematics.restingTipYMm[effectiveFinger]];
}

/** The move the column's tip offset makes (`columnTipMove`): its finger's setback and height, or its extended column's. */
function tipMoveOf(params: WellParams, effectiveFinger: FingerKey, anatomicalCol: AnatomicalColumnType | undefined): ColumnTipMove | undefined {
  if (!params.handKinematics) return undefined;
  return columnTipMove(
    params.handKinematics.fingers[effectiveFinger], params.hRef, columnTipOffset(params.tipOffsets, effectiveFinger, anatomicalCol),
  );
}

/**
 * A finger key of a flat board, posed by the hand in plan: the well's column move (`columnPlanShiftMm`) and its tip
 * offset's share in plan (`tipPlanShiftMm`), nothing else of the well (no row arc, no column arc, no extended column's
 * move), so the key keeps its height and its turn.
 */
export function evaluatePlanPose(
  x: number, y: number, z: number, rotZ: number, params: WellParams, side: 'left' | 'right',
  effectiveFinger: FingerKey, anatomicalCol: AnatomicalColumnType,
): WellPose {
  const right = side === 'right';
  const [xMm, yMm] = columnPlanShiftMm(right ? leftHandParams(params) : params, anatomicalCol, effectiveFinger);
  const tipYMm = tipPlanShiftMm(tipMoveOf(params, effectiveFinger, anatomicalCol));
  return { position: [x + (right ? -xMm : xMm), y + yMm + tipYMm, z], rotation: [0, 0, rotZ] };
}

/**
 * Place one board key into the well.
 *
 * `x` and `y` come from the board and are preserved, except for the per-column
 * stagger, which is an ergonomic offset the user sets and so belongs to the
 * engine. Everything else added here is out-of-plane.
 */
export function evaluateWellPose(
  x: number,
  y: number,
  z: number,
  rotZ: number,
  col: number,
  row: number,
  params: WellParams,
  side: 'left' | 'right' | 'center' = 'left',
  effectiveFinger?: FingerKey,
  anatomicalCol?: AnatomicalColumnType,
  /** The key's id, for its Edge Meet move (`WellParams.extendedKeyTurn`); absent: no move. */
  keyId?: string,
  /** The key's stage record, written here when given (`writeFingerStages`). */
  trace?: PoseStageRecord,
): WellPose {
  // The two hands are mirror images, so the same column index must bend them in
  // opposite directions: outboard is -X on a left body and +X on a right one.
  // Evaluating one transform for both rotates one hand's columns away from its
  // centre instead of toward it -- and renumbering columns only moves which hand
  // is wrong, because the reversal is in the transform, not the indices.
  //
  // Done as the canonical YZ reflection the rest of the app uses,
  // T_right = Mx . T_left . Mx: flip into left-hand space, evaluate, flip back.
  // Deriving the mirrored signs by hand is what produced two wrong guesses.
  if (side === 'right') {
    const leftTrace: PoseStageRecord | undefined = trace ? {} : undefined;
    const mirrored = evaluateWellPose(-x, y, z, -rotZ, col, row, leftHandParams(params), 'left', effectiveFinger, anatomicalCol, keyId, leftTrace);
    if (trace && leftTrace) Object.assign(trace, reflectStages(leftTrace));
    return {
      position: [-mirrored.position[0], mirrored.position[1], mirrored.position[2]],
      rotation: [mirrored.rotation[0], -mirrored.rotation[1], -mirrored.rotation[2]],
    };
  }

  // Column identity for every per-column lookup below is the ANATOMICAL
  // column, never the matrix's raw `col`: one matrix col can hold two real
  // anatomical columns (an `xpo1` key beside the
  // `xpo` keys), and keying by `col` alone would lump them,
  // corrupting the single-key-column snap, the row arc's own home-row datum
  // and the X/Y placement at once. `groupKey` is the matrix's col only when no
  // anatomical column resolves at all (a genuinely 'unassigned' key), the
  // same key `resolveColumnPlacement` builds these maps with.
  const groupKey = anatomicalCol ?? String(col);

  // Row arc: the column bends along its length -- evaluated at THIS key's own
  // real distance from its column's home key in the board's Y (board frame:
  // +Y is far/extension), never at `(homeRow - row) * rowSpacing`. A key's
  // ROW INDEX is not a reliable proxy for its physical reach: a key two
  // index-steps past home can sit between the first and second rows in Y.
  // Column stagger therefore changes a column's own row-to-row reach slightly
  // too, because a staggered key really does sit further from -- or closer
  // to -- the hand than its unstaggered neighbour.
  //
  // The datum itself is per column, THIS column's own home-row key
  // (`columnHomeY[groupKey]`), not the pointer's: on a proximally staggered
  // column a row can sit closer to the pointer's own y than the column's
  // home key does, and would read as the column's lowest point.
  // Column-to-column height is carried entirely by the column-arc block
  // below; this datum only decides a column's OWN row-to-row reach.
  //
  // This column's roll about board Y, computed HERE (ahead of the row block) because the row block's clearance solve
  // needs it too (`RowReachOpts.columnRollRad`): its finger's home roll (`homeColumnRollRad`: the pinky's 7 deg, the
  // ring's 2.5, none on the others); the column-arc block below adds it to `rotY`. An extended key is posed at its
  // finger's column and moved last by Edge Meet (`params.extendedKeyTurn`).
  const homeRollRad = homeColumnRollRad(effectiveFinger);

  // The column's tip offset move (`columnTipMove`), applied after the column arc below; the row walk tests its pairs turned.
  const tipMove = effectiveFinger ? tipMoveOf(params, effectiveFinger, anatomicalCol) : undefined;
  const reachOpts = {
    hRef: params.hRef,
    capDatumLiftMm: params.capDatumLiftMm,
    rowGapMm: params.rowGapMm,
    columnRollRad: homeRollRad,
    keepOutSpec: params.keepOutSpec,
    planKeepOut: params.planKeepOut,
    // An extended column takes its finger's arc.
    arcOffsetDeg: effectiveFinger ? params.fingerArcOffsetDeg[effectiveFinger] : NO_ARC_OFFSET,
    tipTurnRad: tipMove?.turnRad ?? 0,
  };
  // The row walk's stages and the row distance they replace, for the stage record.
  const rowTrace: RowWalkTrace | undefined = trace ? {} : undefined;
  let rowFinal: RowPoseResult = { dz: 0, dy: 0, dPitchDeg: 0 };
  let rowNativeMm = 0;
  const onCurve = params.handKinematics !== undefined && effectiveFinger !== undefined;
  if (params.handKinematics && effectiveFinger) {
    const curve = params.handKinematics.fingers[effectiveFinger];
    // rowDistanceMm: positive = far (extension), negative = near (flexion) --
    // matches evaluateFingerRow's sign directly, no index arithmetic needed.
    const homeY = params.columnHomeY[groupKey] ?? params.pointerHomeKeyY;
    const rowDistanceMm = y - homeY;
    const columnDistancesMm = (params.columnRowYs[groupKey] ?? [y]).map((ry) => ry - homeY);
    // The row block walks the column
    // outward from home one seat-chord step at a time, each step the larger of
    // the board's own native row distance and the cap-body clearance chord.
    // See `resolveRowPoseWithRunningCap`'s own doc comment.
    rowFinal = resolveRowPoseWithRunningCap(
      curve, rowDistanceMm, columnDistancesMm, reachOpts, rowTrace, params.rowWalks,
    );
    rowNativeMm = rowDistanceMm;
  }

  // Column arc: the tray bends across the hand, pivoting at the pointer column.
  // dz_anchor: height comes from the finger's effective resting-tip HEIGHT
  // alone (`restingTipZMm[finger]`, pointer-relative), scaled by the user's
  // `heightDisparityScale`, rotated by the shared pointer-datum pitch
  // (`* cos(ptrPitch)`). The anatomical Y offset is not projected into it:
  // Y has its own direct term (`restingTipYMm[finger]`, `columnPlanShiftMm`), and
  // folding it in here too would count the same measurement on two axes.
  // No per-finger home pitch: the ROM table's rest angles are placeholders,
  // not a measurement, so every column's home key sits at the pointer datum
  // tilt; each finger's arc still curls away from it at its own rate (the
  // row block above).
  const dzAnchorMm = params.handKinematics && effectiveFinger
    ? params.heightDisparityScale * params.handKinematics.restingTipZMm[effectiveFinger]
      * Math.cos(params.handKinematics.fingers.pointer.restPitchRad)
    : 0;

  const [shiftXMm, shiftYMm] = columnPlanShiftMm(params, groupKey, effectiveFinger);
  const parts: FingerParts = {
    x, y, z, rotZ, onCurve, rowNativeMm, dzAnchorMm, homeRollRad, tipMove,
    nativeHomeXMm: params.nativeHomeXShift[groupKey] ?? 0,
    columnXMm: params.columnXOffsetMm[groupKey] ?? 0,
    shiftYMm,
    splay: params.columnSplayTurn[groupKey] as ExtendedColumnTurn | undefined,
    turn: keyId !== undefined ? params.extendedKeyTurn[keyId] as ExtendedColumnTurn | undefined : undefined,
  };
  // Whole-body orientation (tenting and tilt) is applied by the baseplate, not here.
  const posed = composeFingerPose(parts, {
    row: rowFinal, tipped: true, columnXMm: parts.columnXMm, splayed: true, turned: true,
  }, shiftXMm);
  if (trace) {
    writeFingerStages(trace, parts, {
      seat: rowTrace?.seat ?? rowFinal,
      chord: rowTrace?.chord ?? rowFinal,
      row: rowFinal,
      rowAtLimit: rowTrace?.atLimit === true,
      walk: params.columnWalkTrace[groupKey] as ColumnWalkShare | undefined,
      ownMove: parts.turn ? params.extendedOwnMove[groupKey] as ExtendedOwnMove | undefined : undefined,
      posed,
    });
  }
  return posed;
}

/** What a finger key's pose is composed of (`composeFingerPose`), in the left hand's frame. */
interface FingerParts {
  /** The key's flat seat and turn. */
  x: number;
  y: number;
  z: number;
  rotZ: number;
  /** The key stands on its finger's curve (a hand model and a finger): the row walk, the column's height and roll. */
  onCurve: boolean;
  /** The key's native row distance from its column's home, the row walk's input. */
  rowNativeMm: number;
  dzAnchorMm: number;
  homeRollRad: number;
  tipMove: ColumnTipMove | undefined;
  /** The column zeroed onto the pointer's X (`nativeHomeXShift`), and its walked X (`columnXOffsetMm`). */
  nativeHomeXMm: number;
  columnXMm: number;
  /** The column's whole plan move in Y (`columnPlanShiftMm`). */
  shiftYMm: number;
  /** The column's splay at its walked X (`WellParams.columnSplayTurn`); absent: straight. */
  splay: ExtendedColumnTurn | undefined;
  /** The key's Edge Meet move; absent: none. */
  turn: ExtendedColumnTurn | undefined;
}

/** Which of a finger key's parts a composition lays on: the row placed, the tip offset, the column at an X (its walked X,
 * or a stage's), the splay there, the Edge Meet move. */
interface FingerStage {
  row: RowPoseResult;
  tipped: boolean;
  columnXMm: number;
  splayed: boolean;
  turned: boolean;
}

/**
 * THE COMPOSITION of a finger key's pose, the one the pose and its stage record both read (`writeFingerStages`), so a
 * stage is the pose with a part left out or set to its value at that stage, never a second computation of it. In this
 * order:
 * - The row arc: the row's pitch to rotX, its height to Z, its along-column seat `dy` in place of the native row
 *   distance (the model owns Y along the column: every finger key lands at its column's home Y, plus the model's row
 *   placement).
 * - The column arc: the finger's resting-tip height (`dzAnchorMm`) and the column's home roll to rotY.
 * - The tip offset: the column's setback turns it about its knuckle and its height lifts it, one rigid move from its
 *   home seat (`columnTipMove`); an extended key Edge Meet places goes from here onto its met pose (an unlinked column's
 *   own setback and height are laid by the walk after the meet).
 * - The column zeroing and placement in plan (`columnPlanShiftMm`), at `stage.columnXMm`.
 * - The splay: the whole column yawed about its home key's up axis, taken about the column at that X.
 * - Edge Meet's move of an extended key (`boardWellPose.extended.ts`).
 * `shiftXMm`, where given, is the column's whole X move as the pose sums it (at its walked X).
 */
function composeFingerPose(p: FingerParts, stage: FingerStage, shiftXMm?: number): WellPose {
  let px = p.x;
  let py = p.y;
  let pz = p.z;
  let rotX = 0;
  let rotY = 0;
  if (p.onCurve) {
    pz += stage.row.dz;
    rotX += stage.row.dPitchDeg * DEG2RAD;
    py += stage.row.dy - p.rowNativeMm;
    pz += p.dzAnchorMm;
    rotY += p.homeRollRad;
  }
  if (stage.tipped && p.tipMove) {
    const along = stage.row.dy;
    const up = stage.row.dz;
    const [movedAlong, movedUp] = tipMovedYZ(p.tipMove, [along, up]);
    py += movedAlong - along;
    pz += movedUp - up;
    rotX += p.tipMove.turnRad;
  }
  px += shiftXMm ?? p.nativeHomeXMm + stage.columnXMm;
  py += p.shiftYMm;
  const laid: WellPose = { position: [px, py, pz], rotation: [rotX, rotY, p.rotZ] };
  const dxMm = stage.columnXMm - p.columnXMm;
  const splay = stage.splayed && p.splay ? (dxMm === 0 ? p.splay : offsetTurn(p.splay, [dxMm, 0, 0])) : undefined;
  const pose = splay ? turnPose(laid, splay) : laid;
  return stage.turned && p.turn ? turnPose(pose, p.turn) : pose;
}

/**
 * A finger key's stages, in the left hand's frame, each the pose's own composition (`composeFingerPose`) with the
 * parts that stage has not reached left out or held at their value there: the column home (its rows at their flat
 * distances, the column at its spread), the row's seat at the native distances, the tip offset's turn and lift, the
 * splay (the column's final form), then the walks on the column as it will stand: the chord solve's 3D test and the
 * column walk's slide; the extended placement; then the pose as placed, the last stage, which is the pose itself, so
 * what it moves from the stage before is only the plan keep-out's share (in the rows and the walk). The last stage always
 * carries the row walk's result, the row's native distance from its column's home (`rowMm`) and its pitch from the home
 * key (`rowPitchDeg`), the arc's readout (`columnArcDegPerRow`). A walk that ran out of its search with the key still
 * short says so on its stage (`atLimit`, `poseLimitsOf`).
 */
function writeFingerStages(record: PoseStageRecord, parts: FingerParts, p: {
  seat: RowPoseResult;
  chord: RowPoseResult;
  /** The row walk's result as placed. */
  row: RowPoseResult;
  /** A step of the row walk to the key ran out of growth with its pair still short (`RowWalkTrace.atLimit`). */
  rowAtLimit: boolean;
  /** The column walk's parts (`WellParams.columnWalkTrace`); absent: the column at its X, no share. */
  walk: ColumnWalkShare | undefined;
  /** Edge Meet: the unlinked column's own move after the meet (`WellParams.extendedOwnMove`); absent: none. */
  ownMove: ExtendedOwnMove | undefined;
  posed: WellPose;
}): void {
  const { tipMove, splay, turn } = parts;
  const planMm = p.walk?.planMm ?? 0;
  const spreadXMm = p.walk?.spreadMm ?? parts.columnXMm;
  const walkedXMm = parts.columnXMm - planMm;
  const slideMm = walkedXMm - spreadXMm;
  const flat: WellPose = { position: [parts.x, parts.y, parts.z], rotation: [0, 0, parts.rotZ] };
  const stageAt = (stage: FingerStage): WellPose => composeFingerPose(parts, stage);
  const atSpread = { columnXMm: spreadXMm, turned: false };
  // The column home: its rows at their flat distances (the row walk not yet laid), no tip, no splay.
  const home: RowPoseResult = { dy: parts.rowNativeMm, dz: 0, dPitchDeg: 0 };
  let at = writeStage(record, 'anchor', flat, stageAt({ ...atSpread, row: home, tipped: false, splayed: false }));
  at = writeStage(record, 'shape', at, stageAt({ ...atSpread, row: p.seat, tipped: false, splayed: false }));
  // An unlinked extended column Edge Meet met without its own figures (`ownMove`): the meet places it from its parent,
  // whatever pose its own tip offset and splay made (the walk lays them on the met column), so neither is a stage of its
  // own, the walks read the column without them and its `extendedTurn` stage names its own move.
  const metOwn = turn !== undefined && p.ownMove !== undefined;
  const formed = !metOwn;
  if (!metOwn) {
    at = writeStage(record, 'tipOffset', at, stageAt({ ...atSpread, row: p.seat, tipped: true, splayed: false }), tipMove
      ? { turnDeg: tipMove.turnRad / DEG2RAD, liftMm: tipMove.liftMm }
      : undefined);
    const splayDeg = splay ? (2 * Math.atan2(splay.quat[2], splay.quat[3])) / DEG2RAD : 0;
    at = writeStage(record, 'splay', at, stageAt({ ...atSpread, row: p.seat, tipped: true, splayed: true }), splay ? { splayDeg } : undefined);
  }
  // The row walk and the column walk on the column as it will stand.
  at = writeStage(record, 'rowChord', at, stageAt({ ...atSpread, row: p.chord, tipped: formed, splayed: formed }));
  if (p.rowAtLimit) Object.assign(record, withReading(record, 'rowChord', { atLimit: true }, at));
  const walked = { columnXMm: walkedXMm, row: p.chord };
  at = writeStage(record, 'columnWalk', at, stageAt({ ...walked, tipped: formed, splayed: formed, turned: false }),
    slideMm !== 0 ? { slideMm } : undefined);
  if (p.walk?.atLimit) Object.assign(record, withReading(record, 'columnWalk', { atLimit: true }, at));
  const reading: Readonly<Record<string, number>> | undefined = metOwn && p.ownMove
    ? { ownAlongMm: p.ownMove.alongMm, ownUpMm: p.ownMove.upMm, ownSplayDeg: p.ownMove.splayDeg }
    : undefined;
  at = writeStage(record, 'extendedTurn', at, stageAt({ ...walked, tipped: true, splayed: true, turned: true }), reading);
  writeStage(record, 'planKeepOut', at, p.posed, planMm !== 0 ? { columnPlanMm: planMm } : undefined);
  Object.assign(record, withReading(record, 'planKeepOut', { rowMm: parts.rowNativeMm, rowPitchDeg: p.row.dPitchDeg }, p.posed));
}

/**
 * A column's arc in degrees per row, read back from its keys as the well placed them (the row reading of each key's
 * stage record, `writeFingerStages`): the pitch change from its nearest row to its farthest over the steps between,
 * positive where the rows turn toward the hand. Keys in one row count once. Null for a column with fewer than two rows
 * placed by the well (a flat board, a single-row column).
 */
export function columnArcDegPerRow(keys: ReadonlyArray<{ poseTrace?: PoseStageRecord }>): number | null {
  const rows = new Map<string, number>();
  for (const key of keys) {
    const reading = key.poseTrace?.planKeepOut?.reading;
    const rowMm = reading?.rowMm;
    const rowPitchDeg = reading?.rowPitchDeg;
    if (typeof rowMm === 'number' && typeof rowPitchDeg === 'number') rows.set(rowMm.toFixed(3), rowPitchDeg);
  }
  const ordered = [...rows.entries()].map(([mm, deg]) => ({ mm: Number(mm), deg })).sort((a, b) => a.mm - b.mm);
  if (ordered.length < 2) return null;
  return (ordered[ordered.length - 1].deg - ordered[0].deg) / (ordered.length - 1);
}
