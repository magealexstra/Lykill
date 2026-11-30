/**
 * The column X walk's pairwise-body clearance solve: the column-axis twin of the row chord solve
 * (`boardWellPose.rows.ts`'s `solveClearanceSeatChordMm`).
 *
 * Both columns are built as they are placed -- every key its one keep-out box (`buildKeepOutBox`) at its own seat,
 * row pitch and the column's total roll -- and the pitch is searched against the real minimum separation
 * (`keepOutSeparationMm`, `boardWellPose.bodies.ts`). A single horizontal plane per test could not see what binds on
 * these boards: a cap skirt beside a neighbouring column's upper body, and two columns whose near keys are a row apart
 * in Y rather than row-aligned. On the welled engine each extended key is placed by Edge Meet's move
 * (`boardWellPose.extended.ts`) first; its walk is a slide outward from there (`solveColumnSlideMm`), and Edge Meet's
 * turn per row is the least at which the key's body stops meeting its row's parent key's (`keySeparationAgainst`).
 *
 * Required separation. Two neighbouring columns' boxes must clear `SOCKET_WEB_MIN_MM` (1.20mm): the structural plate
 * web between two adjacent socket cutouts. The box is the switch's body under the plate and the cap over it, not the
 * socket, so the plate's web in plan is held by the footprints below; being larger than the 0.50mm safety clearance
 * the rows and the live check use, the same number covers that as well. Every column of a board body is boxed with
 * the one spec the board's selection resolves to
 * (`ColumnClearanceModelOpts.keepOutSelection`), the selection the live check uses.
 *
 * Beside the boxes, every key pair's placeholder footprints are held apart in plan (`boardWellPose.footprint.ts`,
 * `planRequiredMm`: 1.2 mm, or the pair's gap in the file where that is less); a pair's deficit is the larger of the
 * two.
 *
 * One column of the model, and the poses made of it (its splay in them), is `fingerColumnKinematics.clearanceColumn.ts`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  aabbsWithin,
  bodiesAabb,
  buildKeepOutBox,
  columnSplayDeg,
  columnTipMove,
  columnTipOffset,
  homeColumnRollRad,
  isUnlinkedExtended,
  keepOutSeparationMm,
  resolveKeepOutSpec,
  resolveRowPoseWithRunningCap,
  type RowWalks,
  tipMovedYZ,
  tipPlanShiftMm,
  turnPose,
} from '../boardWellPose';
import { SOCKET_WEB_MIN_MM } from '../shell/socketSolid/socketSolid.webMin';
import type {
  ColumnTipMove, ExtendedColumnTurn, KeepOutSelection, KeyBody, Vec3, WellPose,
} from '../boardWellPose';
import {
  footprintGapMm, footprintOf, planRequiredMm, type PlanKeepOut, type PlanPoint,
} from '../boardWellPose/boardWellPose.footprint';
import { PLACEMENT_TOLERANCE_MM, placementJumpMm } from '../boardWellPose/boardWellPose.rows';
import { CLEARANCE_SAFETY_BUFFER_MM } from '../validation/types';
import { clearanceReadsShort } from '../validation/clearanceReading';
import type { FingerKey, HandKinematicsSolution } from '@/data/handKinematics';
import type { AnatomicalColumnType, ExtendedColumnCode } from '@/types/keyboardTypes.anatomicalColumn';
import type { ArcOffsetDeg, TipOffsets } from '@/types/lykillSkra';
import {
  columnKeyPose, type ColumnClearanceColumn, type ColumnClearanceKey, type ColumnClearanceRow,
} from './fingerColumnKinematics.clearanceColumn';
import { translateKeyBody } from '../boardWellPose/boardWellPose.bodies';

const DEG2RAD = Math.PI / 180;

/**
 * Pitch growth the solve below is allowed to search. It closes to `PLACEMENT_TOLERANCE_MM`, the tolerance the row chord
 * solve (`boardWellPose.rows.ts`) closes to, deliberately, so the two axes cannot converge to different precisions and
 * disagree about what "clears" means.
 *
 * 16mm of growth is far past anything a real column pair asks for; it is a
 * guard against a pathological input spinning, not a budget.
 */
const COLUMN_PITCH_MAX_GROWTH_MM = 16;

/** How much room two neighbouring columns' keep-out boxes must have. The box footprint contains the socket body, so
 * holding the boxes `SOCKET_WEB_MIN_MM` apart holds the plate web between two adjacent socket cutouts, and it is
 * larger than the 0.50mm safety clearance, so it covers that too. See this file's header. */
const COLUMN_PAIR_REQUIRED_MM = Math.max(SOCKET_WEB_MIN_MM, CLEARANCE_SAFETY_BUFFER_MM);

/**
 * AABB broad-phase slack. It only has to be at least `COLUMN_PAIR_REQUIRED_MM`
 * for the solve to be exact -- a key pair further apart than that
 * cannot be deficient, so gating it out changes no answer. The extra
 * millimetre keeps the binding pair in the gate at the resolved pitch, where it sits
 * up to `PLACEMENT_TOLERANCE_MM` OUTSIDE its own buffer (where the search closed): the column
 * walk reads that pair (`ColumnPairWorst.planBound`) to split the pitch for the stage record.
 */
const BROAD_PHASE_SLACK_MM = COLUMN_PAIR_REQUIRED_MM + 1;

/** One key's flat (pre-ergonomics) board position, key overrides applied. */
interface ColumnClearanceSourceKey {
  keyId: string;
  flatMm: Vec3;
  /** A user-added key of a column with board keys (`ColumnClearanceKey.rider`). */
  rider?: true;
}

/** One column group's inputs to the model build below. */
export interface ColumnClearanceSourceColumn {
  groupKey: string;
  anatomicalCol: AnatomicalColumnType | undefined;
  finger: FingerKey;
  /** This group's own home-row datum (`columnHomeX` / `columnHomeY`). */
  homeXMm: number;
  homeYMm: number;
  /** The already-resolved `columnYOffsetMm` for this group (the extended
   * column's 4mm-per-N step back plus any user stagger override). Resolved
   * BEFORE the X walk on purpose: a column pair's near keys line up
   * differently once one of them has stepped back in Y, and the pairwise test
   * has to see the Y the well will really place. */
  columnYOffsetMm: number;
  /** The flat Y of the rows the column's row walk runs over (`columnRowYs`): the column's own keys', or, for a
   * lone column, its reference column's. Absent: the keys' own. */
  rowYsMm?: number[];
  keys: ColumnClearanceSourceKey[];
}

export interface ColumnClearanceModelOpts {
  /** The hand applies in plan alone (a flat board, `evaluatePlanPose`): each row stands at its native distance from
   * its column's home with its setback, at its flat height, untilted and unrolled; no row walk, no height, no roll. */
  inPlan: boolean;
  heightDisparityScale: number;
  /** Scales the setback `tipYMm` below, as `WellParams.staggerDisparityScale`. */
  staggerDisparityScale: number;
  /** `WellParams.fingerArcOffsetDeg`: each column's row walk reads its finger's, an extended column's too, as the
   * pose does. */
  fingerArcOffsetDeg: Readonly<Record<FingerKey, Readonly<ArcOffsetDeg>>>;
  /** Each finger's splay and the unlinked extended columns' own (`columnSplayDeg`), degrees; not in plan. */
  fingerSplayDeg: Readonly<Record<FingerKey, number>>;
  extendedSplayDeg: Readonly<Partial<Record<ExtendedColumnCode, number>>>;
  /** `WellParams.tipOffsets`: each column's turn about its knuckle and lift, as the pose moves it (in plan, the turn's
   * share along the column). */
  tipOffsets: Readonly<TipOffsets>;
  /** `WellParams.hRef`, passed through to the row solve. */
  hRef: number;
  /** `WellParams.rowGapMm`, passed through to the row solve: a column whose
   * rows have been opened by the Row Gap slider really does present a
   * different set of seats to its neighbour. */
  rowGapMm: number;
  capDatumLiftMm: number;
  /** The board's selected switch type and keycap profile, resolved to a `KeepOutSpec` ONCE below and shared by every
   * column of this board body. */
  keepOutSelection: KeepOutSelection;
  /** The half's plan keep-out, for the column pairs and the rows alike. */
  planKeepOut: PlanKeepOut;
  /** The hand's row walks (`RowWalks`), shared with the pose's own keys, so each step is solved once. */
  rowWalks: RowWalks;
}

/**
 * Resolve every finger column's placed row poses once per board body, so the
 * X walk's search only ever has to move a column sideways.
 *
 * The row block is the expensive part (each row is itself a bisection against
 * the same keep-out box). For a bare column it does NOT depend on X:
 * `resolveRowPoseWithRunningCap` reads only the finger's curve, the column's
 * own row distances, the shared roll, the lift, Row Gap and the keep-out
 * spec, so it runs exactly once per key here and the column solve below
 * re-evaluates nothing but the X offset (and an extended key's move). In plan (`ColumnClearanceModelOpts.inPlan`) every
 * row stands flat at its native distance, as a flat board's hand pose places it, so the walk clears the columns in plan.
 * A column's tip move is laid on its rows as solved (its row pairs tested turned), so the column is built as it will
 * stand; an unlinked extended column is also built with no tip move, its setback and height kept as its own shift for
 * Edge Meet (`ColumnClearanceColumn.ownShift`). A splayed column carries its yaw (`ColumnClearanceColumn.splay`), laid
 * on every pose made of it (`columnKeyPose`, `columnRowPose`), so the walk and Edge Meet see the column where the pose
 * places it.
 */
export function buildColumnClearanceModel(
  columns: ReadonlyArray<ColumnClearanceSourceColumn>,
  handKinematics: HandKinematicsSolution,
  opts: ColumnClearanceModelOpts,
): Record<string, ColumnClearanceColumn> {
  const model: Record<string, ColumnClearanceColumn> = {};
  const ptrPitchRad = handKinematics.fingers.pointer.restPitchRad;
  // The one resolution point for this path -- every column built
  // below shares this SAME spec, so the column X walk can never disagree
  // with itself about which box a key carries.
  const spec = resolveKeepOutSpec(opts.keepOutSelection);
  for (const source of columns) {
    const curve = handKinematics.fingers[source.finger];
    if (source.keys.length === 0) continue;
    // The same roll `evaluateWellPose` lays on the column ahead of its row block, so the rows here are solved as the
    // render places them.
    const rollRad = opts.inPlan ? 0 : homeColumnRollRad(source.finger);
    const reachOpts = {
      hRef: opts.hRef,
      capDatumLiftMm: opts.capDatumLiftMm,
      rowGapMm: opts.rowGapMm,
      columnRollRad: rollRad,
      keepOutSpec: spec,
      planKeepOut: opts.planKeepOut,
      arcOffsetDeg: opts.fingerArcOffsetDeg[source.finger],
      tipTurnRad: 0,
    };
    const columnDistancesMm = (source.rowYsMm ?? source.keys.map((k) => k.flatMm[1])).map((y) => y - source.homeYMm);
    const dzAnchorMm = opts.inPlan ? 0 : opts.heightDisparityScale * handKinematics.restingTipZMm[source.finger] * Math.cos(ptrPitchRad);
    const tipYMm = opts.staggerDisparityScale * handKinematics.restingTipYMm[source.finger];
    // The splay is the well's, never in plan. An unlinked column's own, past its finger's, is Edge Meet's to lay on it
    // after the meet (`ownSplayRad`).
    const splayRad = opts.inPlan ? 0 : columnSplayDeg(opts, source.finger, source.anatomicalCol) * DEG2RAD;
    const ownSplayRad = opts.inPlan ? 0 : splayRad - opts.fingerSplayDeg[source.finger] * DEG2RAD;
    const columnWith = (move: ColumnTipMove | undefined): ColumnClearanceColumn => {
      // The row walk, its pairs tested as the tip move turns them, once per row distance.
      const walkOpts = { ...reachOpts, tipTurnRad: opts.inPlan ? 0 : move?.turnRad ?? 0 };
      const walked = new Map<number, { dy: number; dz: number; rotXRad: number }>();
      const walkedAt = (rowDistanceMm: number): { dy: number; dz: number; rotXRad: number } => {
        let row = walked.get(rowDistanceMm);
        if (row === undefined) {
          const rowPose = resolveRowPoseWithRunningCap(curve, rowDistanceMm, columnDistancesMm, walkOpts, undefined, opts.rowWalks);
          row = { dy: rowPose.dy, dz: rowPose.dz, rotXRad: rowPose.dPitchDeg * DEG2RAD };
          walked.set(rowDistanceMm, row);
        }
        return row;
      };
      const rowAt = (rowDistanceMm: number, zMm = 0): ColumnClearanceRow => {
        if (opts.inPlan) {
          const yMm = rowDistanceMm + source.columnYOffsetMm + tipYMm;
          return { yMm: move ? yMm + tipPlanShiftMm(move) : yMm, baseZMm: zMm, rotXRad: 0 };
        }
        const row = walkedAt(rowDistanceMm);
        if (!move) {
          return { yMm: row.dy + source.columnYOffsetMm + tipYMm, baseZMm: zMm + row.dz + dzAnchorMm, rotXRad: row.rotXRad };
        }
        const [along, up] = tipMovedYZ(move, [row.dy, row.dz]);
        return { yMm: along + source.columnYOffsetMm + tipYMm, baseZMm: zMm + up + dzAnchorMm, rotXRad: row.rotXRad + move.turnRad };
      };
      const keys = source.keys.map((k): ColumnClearanceKey => {
        const rowDistanceMm = k.flatMm[1] - source.homeYMm;
        return {
          keyId: k.keyId,
          localXMm: k.flatMm[0] - source.homeXMm,
          ...rowAt(rowDistanceMm, k.flatMm[2]),
          rowDistanceMm,
          ...(k.rider ? { rider: true as const } : {}),
        };
      });
      const homeAlongMm = !move ? 0 : opts.inPlan ? tipPlanShiftMm(move) : tipMovedYZ(move, [0, 0])[0];
      // The splay turns the column about its home row's seat as laid (its tip move in it).
      return {
        rollRad,
        liftMm: opts.capDatumLiftMm,
        spec,
        planKeepOut: opts.planKeepOut,
        home: { yMm: source.columnYOffsetMm + tipYMm + homeAlongMm },
        keys,
        rowAt: (rowDistanceMm) => rowAt(rowDistanceMm),
        ...(splayRad !== 0 ? { splay: { rad: splayRad, pivotYMm: rowAt(0).yMm } } : {}),
      };
    };
    const ownSplay = ownSplayRad !== 0 ? { ownSplayRad } : {};
    const withOwnSplay = (move: ColumnTipMove | undefined): ColumnClearanceColumn => ({ ...columnWith(move), ...ownSplay });
    const offset = columnTipOffset(opts.tipOffsets, source.finger, source.anatomicalCol);
    const move = columnTipMove(curve, opts.hRef, offset);
    const before = withOwnSplay(undefined);
    if (!move) {
      model[source.groupKey] = before;
      continue;
    }
    // An unlinked extended column's offset is its own: Edge Meet shifts the met column by it (`ownShift`).
    const ownShift = isUnlinkedExtended(opts.tipOffsets, source.anatomicalCol)
      ? { ownShift: { column: before, alongMm: offset.setbackMm, upMm: offset.heightMm } }
      : {};
    model[source.groupKey] = { ...withOwnSplay(move), ...ownShift };
  }
  return model;
}

interface PlacedColumnKey {
  keyId: string;
  box: KeyBody;
  aabb: { min: Vec3; max: Vec3 };
  /** Its placeholder's footprint in plan. */
  footprint: PlanPoint[];
}

/** Each extended key's move by its id (Edge Meet); an empty map on any other column. */
export type ColumnKeyTurns = Readonly<Record<string, ExtendedColumnTurn>>;

/** A key's keep-out box at `pose`: the board's key at 1u, whatever size or part the key has, so a key resized or
 * re-parted moves no other column (the bar boxes it as it is and names any shortfall). */
function keyBoxAt(column: ColumnClearanceColumn, pose: WellPose): KeyBody {
  const { position: seat, rotation: [rx, ry, rz] } = pose;
  return buildKeepOutBox(seat, rx, ry, { liftMm: column.liftMm, spec: column.spec, rotZRad: rz, unitWidth: 1, unitHeight: 1 });
}

/** A key's keep-out box and plan footprint at `pose`. */
function placedKeyAt(column: ColumnClearanceColumn, keyId: string, pose: WellPose): PlacedColumnKey {
  const { position: seat, rotation: [rx, ry, rz] } = pose;
  const box = keyBoxAt(column, pose);
  const footprint = footprintOf(seat, rx, ry, rz, column.planKeepOut.plan);
  return { keyId, box, aabb: bodiesAabb([box]), footprint };
}

/**
 * The column's every board key as its placed keep-out box, at the given X offset, each moved by its turn in `turns`
 * when the column is an extended one Edge Meet placed (`boardWellPose.extended.ts`), as `evaluateWellPose` moves
 * it. A rider is not walked.
 *
 * One keep-out box per key: the socket, housing, cap and pins are
 * all inside it, for the rows and the columns alike.
 */
function placeColumn(column: ColumnClearanceColumn, xOffsetMm: number, turns: ColumnKeyTurns = {}): PlacedColumnKey[] {
  return column.keys.filter((key) => !key.rider).map((key) => {
    const flat = columnKeyPose(column, key, xOffsetMm);
    const turn = turns[key.keyId];
    return placedKeyAt(column, key.keyId, turn ? turnPose(flat, turn) : flat);
  });
}

/** The binding key pair between two placed columns: the pair of keep-out
 * boxes with the largest shortfall against `COLUMN_PAIR_REQUIRED_MM`, or
 * of placeholder footprints against the plan keep-out (`planBound`). */
interface ColumnPairWorst {
  /** `required - separation` at the binding pair; `<= 0` means the whole pair
   * of columns clears. `-Infinity` when no body pair is even close. */
  deficitMm: number;
  /** The keep-out boxes' own largest shortfall, the plan keep-out left out. */
  boxDeficitMm: number;
  /** The binding pair is two placeholders' plan gap, not two keep-out boxes. */
  planBound: boolean;
}

function columnPairWorst(
  placedA: ReadonlyArray<PlacedColumnKey>, placedB: ReadonlyArray<PlacedColumnKey>, planKeepOut: PlanKeepOut,
): ColumnPairWorst {
  let worst: ColumnPairWorst = { deficitMm: -Infinity, boxDeficitMm: -Infinity, planBound: false };
  let boxDeficitMm = -Infinity;
  for (const a of placedA) {
    for (const b of placedB) {
      // Broad phase. Every key pair of the two columns is a candidate -- NOT
      // only the row-aligned ones and their one-row diagonals: a key of one column
      // can stand beside any row of its neighbour (a lone column's key sits between
      // its reference column's rows). The AABB gate picks the close pairs
      // for the cost of a few box-bounds comparisons.
      if (!aabbsWithin(a.aabb, b.aabb, BROAD_PHASE_SLACK_MM)) continue;
      const deficitMm = COLUMN_PAIR_REQUIRED_MM - keepOutSeparationMm(a.box, b.box);
      boxDeficitMm = Math.max(boxDeficitMm, deficitMm);
      if (deficitMm > worst.deficitMm) worst = { deficitMm, boxDeficitMm: 0, planBound: false };
      // The two placeholders' footprints in plan, held to the pair's plan keep-out.
      const planDeficitMm = planRequiredMm(planKeepOut, a.keyId, b.keyId) - footprintGapMm(a.footprint, b.footprint);
      if (planDeficitMm > worst.deficitMm) worst = { deficitMm: planDeficitMm, boxDeficitMm: 0, planBound: true };
    }
  }
  return { ...worst, boxDeficitMm };
}

export interface ColumnPairPitchSolve {
  /** The resolved pitch (or slide), floored at the floor. Column Gap is NOT included
   * -- the caller adds it afterwards. */
  pitchMm: number;
  /** `'floor'`: the floor already cleared, one evaluation.
   * `'searched'`: the jumps by the shortfall reached it, to `PLACEMENT_TOLERANCE_MM` (`leastClearing`).
   * `'guard'`: even the full growth budget did not clear -- the largest
   * searched value is returned rather than spinning. */
  bound: 'floor' | 'searched' | 'guard';
  /** The binding body pair AT the resolved value. */
  worst: ColumnPairWorst;
  /** The least value at which the keep-out boxes alone clear, the plan keep-out left out (at most `pitchMm`): the
   * stage record's split of a value the plan keep-out bound, to `PLACEMENT_TOLERANCE_MM`. Read off the solve's own
   * evaluations, which bracket it; the bracket is bisected further only when this is asked. */
  boxPitchMm: () => number;
}

/**
 * The least value from `floorMm` up at which `worstAt` clears (a deficit of 0 or less), to `PLACEMENT_TOLERANCE_MM`,
 * on the clear side: the floor when it already does, else a jump by the shortfall (`placementJumpMm`) until it clears.
 * The value moves column B rigidly away from A (nothing else toward it), and a rigid move opens no gap faster than it
 * moves, so a value short by its deficit stands at least that deficit under the answer: a jump never passes it, and
 * the value it lands on is within the tolerance of it. Only a jump cut at the growth guard leaves a wider bracket,
 * which is halved to the tolerance. Every evaluation also reads the boxes' own deficit, so the boxes' least clearing
 * value stands bracketed by the same evaluations (`boxPitchMm`).
 */
function leastClearing(floorMm: number, worstAt: (valueMm: number) => ColumnPairWorst): ColumnPairPitchSolve {
  // The boxes' bracket: the least value they can clear at (each value evaluated short, carried by its box deficit),
  // and the least evaluated where they do.
  let boxLo = floorMm, boxHi = Infinity;
  const at = (v: number): ColumnPairWorst => {
    const w = worstAt(v);
    if (w.boxDeficitMm <= 0) boxHi = Math.min(boxHi, v);
    else boxLo = Math.max(boxLo, v + w.boxDeficitMm);
    return w;
  };
  const boxPitchMm = (resolvedMm: number) => (): number => {
    if (boxHi === floorMm) return floorMm;
    let lo = boxLo, hi = Math.min(boxHi, resolvedMm);
    while (hi - lo > PLACEMENT_TOLERANCE_MM) {
      const midMm = (lo + hi) / 2;
      const w = worstAt(midMm);
      if (w.boxDeficitMm <= 0) hi = midMm;
      else lo = midMm + w.boxDeficitMm;
    }
    return hi;
  };
  const limitMm = floorMm + COLUMN_PITCH_MAX_GROWTH_MM;
  let lo = floorMm;
  let atLo = at(floorMm);
  if (atLo.deficitMm <= 0) return { pitchMm: floorMm, bound: 'floor', worst: atLo, boxPitchMm: () => floorMm };
  for (;;) {
    const probeMm = Math.min(lo + placementJumpMm(atLo.deficitMm), limitMm);
    const w = at(probeMm);
    if (w.deficitMm > 0) {
      if (probeMm >= limitMm) return { pitchMm: limitMm, bound: 'guard', worst: w, boxPitchMm: boxPitchMm(limitMm) };
      [lo, atLo] = [probeMm, w];
      continue;
    }
    // The bracket left: from the least value the last short one allows to the clearing one.
    let least = lo + atLo.deficitMm;
    let [hi, atHi] = [probeMm, w];
    while (hi - least > PLACEMENT_TOLERANCE_MM) {
      const midMm = (least + hi) / 2;
      const m = at(midMm);
      if (m.deficitMm <= 0) [hi, atHi] = [midMm, m];
      else least = midMm + m.deficitMm;
    }
    return { pitchMm: hi, bound: 'searched', worst: atHi, boxPitchMm: boxPitchMm(hi) };
  }
}

/**
 * The smallest column pitch at which every body of column A clears every body
 * of column B by that pair's own required buffer --
 * the column-axis analogue of `solveClearanceSeatChordMm`, closed to the same
 * tolerance, by jumps (`leastClearing`: B's move is rigid), starting at `floorPitchMm` (the
 * measured anatomical spread, or the board's own native pitch).
 *
 * `xOffsetAMm` is column A's already-resolved X offset (the walk runs outward
 * from the pointer, so A is always resolved before B), and `turnsA` its keys'
 * moves when A is an extended column Edge Meet placed.
 */
export function solveColumnPairPitchMm(
  columnA: ColumnClearanceColumn,
  columnB: ColumnClearanceColumn,
  dir: 1 | -1,
  xOffsetAMm: number,
  turnsA: ColumnKeyTurns,
  floorPitchMm: number,
): ColumnPairPitchSolve {
  const placedA = placeColumn(columnA, xOffsetAMm, turnsA);
  // Column B moves rigidly in X with the pitch (its splay turns about its home at its own X), so it is boxed once and
  // carried to each probe.
  const placedB = placeColumn(columnB, xOffsetAMm);
  return leastClearing(floorPitchMm, (pitchMm) => (
    columnPairWorst(placedA, movedColumn(placedB, [dir * pitchMm, 0]), columnA.planKeepOut)
  ));
}

/** A placed column carried rigidly by `by` in plan: its boxes, bounds and footprints. */
function movedColumn(placed: readonly PlacedColumnKey[], by: readonly [number, number]): PlacedColumnKey[] {
  const [dx, dy] = by;
  return placed.map((k) => ({
    keyId: k.keyId,
    box: translateKeyBody(k.box, [dx, dy, 0]),
    aabb: { min: [k.aabb.min[0] + dx, k.aabb.min[1] + dy, k.aabb.min[2]], max: [k.aabb.max[0] + dx, k.aabb.max[1] + dy, k.aabb.max[2]] },
    footprint: k.footprint.map(([x, y]): PlanPoint => [x + dx, y + dy]),
  }));
}

/**
 * The walk over an extended column Edge Meet placed: the least slide outward (`dir`, along board X turned by `yawRad`,
 * the yaw of the column it meets, so it slides square to a splayed one) of every key of column B from its met
 * placement (`turnsB`) at which the column clears its neighbour as any pair must (`columnPairWorst`), 0 when it
 * already does.
 */
export function solveColumnSlideMm(
  columnA: ColumnClearanceColumn,
  xOffsetAMm: number,
  turnsA: ColumnKeyTurns,
  columnB: ColumnClearanceColumn,
  xOffsetBMm: number,
  turnsB: ColumnKeyTurns,
  dir: 1 | -1,
  yawRad: number,
): ColumnPairPitchSolve {
  const placedA = placeColumn(columnA, xOffsetAMm, turnsA);
  // The slide carries every key of B rigidly along the yaw (`slideTurnAt`), so B is boxed once and carried to each
  // probe.
  const placedB = placeColumn(columnB, xOffsetBMm, turnsB);
  const [cos, sin] = yawRad === 0 ? [1, 0] : [Math.cos(yawRad), Math.sin(yawRad)];
  return leastClearing(0, (slideMm) => (
    columnPairWorst(placedA, movedColumn(placedB, [dir * slideMm * cos, dir * slideMm * sin]), columnA.planKeepOut)
  ));
}

/** One key of a pair, as posed: its id (null for a row its column carries no key in) and its pose. */
export interface PosedKey {
  keyId: string | null;
  pose: WellPose;
}

/**
 * Whether a walk that stopped short of what it holds a pair to, by `deficitMm`, reports it: the shortfall as the check
 * reads it (`clearanceReadsShort`, to 0.1 mm), as the bar reads.
 */
export const deficitReadsShort = (deficitMm: number): boolean => clearanceReadsShort(-deficitMm, 0);

/** Two keys' keep-out boxes' separation, as posed, mm (negative: they overlap). */
export function keysSeparationMm(column: ColumnClearanceColumn, a: WellPose, b: WellPose): number {
  return keepOutSeparationMm(keyBoxAt(column, a), keyBoxAt(column, b));
}

/**
 * Edge Meet's test per row: a key's keep-out box's separation, at a pose, from its row's parent's (`parent`, boxed
 * once), mm; the two meet where it is 0 or less, and the overlap is how far Edge Meet's slide in plan jumps. The
 * meet asks only that the key bodies stop touching; what the walk holds a pair to (the boxes `COLUMN_PAIR_REQUIRED_MM` apart, the
 * placeholders the plan keep-out apart) is the walk's, after it: the two cap top edges, inside both boxes, are 1.0 mm
 * apart, under the walk's 1.2 mm, and the boxes' top slab (wider than the cap top, with the margin above it) swings
 * toward the parent as the key turns, so no turn short of 90 deg holds even the collisions bar's 0.5 mm.
 */
export function keySeparationAgainst(column: ColumnClearanceColumn, parent: WellPose): (pose: WellPose) => number {
  const parentBox = keyBoxAt(column, parent);
  return (pose) => keepOutSeparationMm(parentBox, keyBoxAt(column, pose));
}

/**
 * Edge Meet's row walk: how far a key of one extended column, at a pose, falls short of the collisions bar's test
 * (`evaluatePairwiseBodyCollisions`) against the worst of the keys `placed` before it: the keep-out boxes
 * `CLEARANCE_SAFETY_BUFFER_MM` apart, the placeholders the pair's plan keep-out apart (`planRequiredMm`). At or under 0
 * it passes them all. The keys placed before are boxed once, the key once per pose.
 */
export function rowPairDeficitAgainst(
  column: ColumnClearanceColumn, placed: readonly PosedKey[],
): (key: PosedKey) => number {
  const before = placed.map((p) => ({ id: p.keyId ?? '', at: placedKeyAt(column, p.keyId ?? '', p.pose) }));
  return (key) => {
    const at = placedKeyAt(column, key.keyId ?? '', key.pose);
    let worstMm = -Infinity;
    for (const b of before) {
      worstMm = Math.max(worstMm, Math.max(
        CLEARANCE_SAFETY_BUFFER_MM - keepOutSeparationMm(b.at.box, at.box),
        planRequiredMm(column.planKeepOut, b.id, key.keyId ?? '') - footprintGapMm(b.at.footprint, at.footprint),
      ));
    }
    return worstMm;
  };
}
