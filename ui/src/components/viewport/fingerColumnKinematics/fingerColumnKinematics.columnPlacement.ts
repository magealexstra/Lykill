/**
 * Column zeroing and X/Y placement for the generator's loaded-board path
 * (`fingerColumnKinematics.generator.ts`): the home datum
 * (`resolveColumnHomes`, which a stored pose reads too, for its rows), the zeroing
 * shift and the clearance-corrected X/Y offsets, once per assigned hand. They
 * are computed from the authored switch seats; the user's key moves are laid
 * on after the well, so nothing here sees them. The hand's switches are every
 * one its file gives it and every one the user added, the ones the user
 * deleted among them as full members of their columns (a delete moves no
 * other key). A column's home is the
 * seat of the home key the file names for it, whether that key is in the
 * column or given to another finger by the user's override: the key
 * moves to its new column, the column it left stays where it is with its home
 * row empty.
 *
 * A finger key the user added rides a key of its column, or its parent in a column of its own (`fingerRiderAnchors`):
 * the board's saved welled move of that key carries it rigidly, so it stands beside that key as the well placed the
 * two (`withFingerRidersCarried`); its own move goes on top.
 *
 * A key's column and each column's home key come from the board's
 * saved assignment (the user's in-app overrides laid on top,
 * `boardWellPose.assignment.ts`). Every group is keyed by its anatomical
 * column, the same key `evaluateWellPose` reads; thumb and "neither" keys are
 * not in any group. Nothing here reads the matrix.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { extendedColumnN } from '@/types/keyboardTypes.anatomicalColumn';
import {
  primaryColumnKeyFor,
  assignedKeyRole, offsetTurn, resolveKeepOutSpec, columnTipOffset, isUnlinkedExtended,
} from '../boardWellPose';
import type {
  AssignedHandIdentity, ColumnWalkShare, ExtendedColumnTurn, ExtendedMeetReading, ExtendedOwnMove,
  KeepOutSelection, RowWalks,
} from '../boardWellPose';
import { chainOrder, isUserAddedSwitch } from './fingerColumnKinematics.columnIdentity';
import type { PlanKeepOut } from '../boardWellPose/boardWellPose.footprint';
import { buildColumnClearanceModel } from './fingerColumnKinematics.columnClearance';
import type { ColumnClearanceSourceColumn } from './fingerColumnKinematics.columnClearance';
import { anatomicalColumnFamily } from '../fingerColumnTypes';
import * as THREE from 'three';
import type { FingerKey, HandKinematicsSolution } from '@/data/handKinematics';
import type { LykillKeyAdjustment, LykillSwitch } from '@/types/lykillBoard';
import type { KeyNode } from '@/types/keyboardTypes';
import { applyKeyOverride } from './fingerColumnKinematics.keyOverride';
import {
  type ColumnIdentity, orderedChain, resolveColumnXOffsets,
} from './fingerColumnKinematics.columnXOffsets';
import type { AnatomicalColumnType, ExtendedColumnCode } from '@/types/keyboardTypes.anatomicalColumn';
import type { ArcOffsetDeg, TipOffsets } from '@/types/lykillSkra';
import { columnSplayTurnAt } from './fingerColumnKinematics.clearanceColumn';

interface ColumnPlacementResult {
  columnRowYs: Record<string, number[]>;
  columnHomeY: Record<string, number>;
  /** The columns whose home key stands outside them (`ColumnHomes.homeGivenAway`). */
  homeGivenAway: ReadonlySet<string>;
  nativeHomeYShift: Record<string, number>;
  nativeHomeXShift: Record<string, number>;
  columnXOffsetMm: Record<string, number>;
  /** Each column's X offset with no spread of its own (`ColumnXOffsetsResult.unspreadXMm`): a tip offset's spread moves
   * its own column, never the point the tent turns about (the tent's middle home is read there). */
  columnXOffsetUnspreadMm: Record<string, number>;
  columnYOffsetMm: Record<string, number>;
  /** Each extended key's move (Edge Meet) by its id, in the left hand's pose frame
   * (`WellParams.extendedKeyTurn`). */
  extendedKeyTurn: Record<string, ExtendedColumnTurn>;
  /** Each extended key's meeting edge against its row's parent key (Edge Meet), by its id. */
  extendedKeyReading: Record<string, ExtendedMeetReading>;
  /** Edge Meet's own moves by column (`WellParams.extendedOwnMove`). */
  extendedOwnMove: Record<string, ExtendedOwnMove>;
  /** Each splayed column's yaw about its home key, in the left hand's pose frame (`WellParams.columnSplayTurn`). */
  columnSplayTurn: Record<string, ExtendedColumnTurn>;
  /** Each column's offset split for the stage record (`WellParams.columnWalkTrace`). */
  columnWalkTrace: Record<string, ColumnWalkShare>;
}

/** The person's offsets the placement reads (`effectiveOffsets`). */
interface ColumnPlacementOffsets {
  fingerArcOffsetDeg: Readonly<Record<FingerKey, Readonly<ArcOffsetDeg>>>;
  fingerSplayDeg: Readonly<Record<FingerKey, number>>;
  extendedSplayDeg: Readonly<Partial<Record<ExtendedColumnCode, number>>>;
  tipOffsets: Readonly<TipOffsets>;
}

/** A finger key of a hand: its switch, the column the assignment gives it and that column's finger. */
interface FingerSwitch {
  sw: LykillSwitch;
  anatomicalCol: AnatomicalColumnType;
  finger: FingerKey;
}

/** A hand's finger columns and each one's home datum (`resolveColumnHomes`), every record keyed by anatomical column. */
interface ColumnHomes {
  /** Every finger key of the hand. */
  fingers: FingerSwitch[];
  /** The Ys of the rows each column's row walk steps through: its keys', an added key's only past the column's board
   * rows; a lone column's are its reference column's. */
  columnRowYs: Record<string, number[]>;
  /** The Ys of each column's board keys; a column made only of added keys has no entry. */
  nativeRowYs: Record<string, number[]>;
  /** Each column's home datum: its home row's Y and its own X. */
  columnHomeY: Record<string, number>;
  columnHomeX: Record<string, number>;
  /** The columns whose home key stands outside them (the user's override gave it to another finger, to the thumb
   * or to none): the home row is the key's place in the file and holds no key. */
  homeGivenAway: ReadonlySet<string>;
  columnIdentity: Record<string, ColumnIdentity>;
  /** A column of one row, or made only of added keys. */
  isLoneGroupByKey: Record<string, boolean>;
  /** Each lone column's reference column, where it has one. */
  loneReferenceKey: Record<string, string>;
}

/**
 * The hand's finger columns and each one's home datum, from the hand's switches at the seats `flatOf` reads: where
 * each column's home row is. Every column has one: the seat of the home key the file names for it, wherever that
 * key stands (`homeGivenAway` names the columns it stands outside of); a column the file names none for (a column
 * made in the app among them) reads its own first key's, or a neighbour's or its reference column's home row, below,
 * and keeps its own X, its key's nearest that row. `fingerRowsFromHome` counts a column's rows
 * from it. It needs no hand model, so a stored pose reads it as the well does. A key the user deleted is a key of its
 * column like any other.
 */
export function resolveColumnHomes(
  /** The hand's assignment. */
  assigned: AssignedHandIdentity,
  handSwitches: readonly LykillSwitch[],
  flatOf: (sw: LykillSwitch) => [number, number, number],
  pointerHomeKeyPos: [number, number, number],
): ColumnHomes {
  const fingers: FingerSwitch[] = [];
  for (const s of handSwitches) {
    const role = assignedKeyRole(assigned, s);
    if (role.role !== 'finger') continue;
    // A finger column's family is never the thumb.
    const finger = anatomicalColumnFamily(role.anatomicalCol) as FingerKey;
    fingers.push({ sw: s, anatomicalCol: role.anatomicalCol, finger });
  }

  // Per-column key Y list: the flat Y of
  // every key of the column. Adjacency for the running clearance cap is by
  // real Y, never by row index (`resolveRowPoseWithRunningCap`).
  const columnRowYs: Record<string, number[]> = {};
  for (const r of fingers) (columnRowYs[r.anatomicalCol] ??= []).push(flatOf(r.sw)[1]);
  // Nothing already placed moves on an add: the board's own keys of each column. A column that has
  // any is placed from them alone (its step back, its X walk against its neighbours); a user-added key rides that
  // placement and is blocked only by a collision, never by the column making room for it.
  const nativeRowYs: Record<string, number[]> = {};
  for (const r of fingers) if (!isUserAddedSwitch(r.sw)) (nativeRowYs[r.anatomicalCol] ??= []).push(flatOf(r.sw)[1]);

  // Per-column home datum: the flat X/Y of the home key the file names for the column, at that key's own seat,
  // wherever the key stands: in the column, or given to another finger, to the thumb or to none by the user's
  // override (`handSwitches` holds it in every case). An override moves the key, never the column's home.
  // A column whose home key stands outside it (`homeGivenAway`) keeps the place as its home row, with no key in it.
  // A column the file names no home key for (made in the app) and that is lone takes the seat of its first key, a
  // board key before an added one.
  //
  // A lone column is one whose rows are one in all (its one board key, its home row counted when the home key
  // stands outside it), or one made only of added keys, however many. It keeps its own X datum but takes its row
  // datum, its rows and its step back from its reference column (below), so its keys keep their place against the
  // rows: an added key stands at its own row offset from the anchor's home, never from the column's first added
  // key (that key is the home only of a column with no home key in the file and no reference).
  const switchOf = new Map(handSwitches.map((s) => [s.id, s]));
  const columnHomeY: Record<string, number> = {};
  const columnHomeX: Record<string, number> = {};
  const columnIdentity: Record<string, ColumnIdentity> = {};
  const isLoneGroupByKey: Record<string, boolean> = {};
  const homeGivenAway = new Set<string>();
  const groupMembers: Record<string, FingerSwitch[]> = {};
  for (const r of fingers) (groupMembers[r.anatomicalCol] ??= []).push(r);
  for (const [key, members] of Object.entries(groupMembers)) {
    const native = members.filter((r) => !isUserAddedSwitch(r.sw));
    const assignedHomeId = assigned.homeKeyOf.get(key);
    if (assignedHomeId !== undefined && !members.some((r) => r.sw.id === assignedHomeId)) homeGivenAway.add(key);
    const boardRows = native.length + (homeGivenAway.has(key) ? 1 : 0);
    isLoneGroupByKey[key] = boardRows === 1 || native.length === 0;
    columnIdentity[key] = { anatomicalCol: members[0].anatomicalCol, finger: members[0].finger };
    const home = assignedHomeId !== undefined
      ? switchOf.get(assignedHomeId)!
      : isLoneGroupByKey[key] ? (native[0] ?? members[0]).sw : undefined;
    if (home) {
      const [fx, fy] = flatOf(home);
      columnHomeY[key] = fy;
      columnHomeX[key] = fx;
    }
  }

  // A column that borrows its home row (its home key not named, a column made in the app among them) keeps its own X:
  // the X of its key nearest that row, so the column is zeroed from where it stands and never onto its neighbour's
  // place. Every column read here holds a key (`groupMembers` and `columnRowYs` are made from the finger keys).
  const ownXAt = (key: string, y: number): number => {
    const nearest = groupMembers[key].reduce((a, b) => (Math.abs(flatOf(b.sw)[1] - y) < Math.abs(flatOf(a.sw)[1] - y) ? b : a));
    return flatOf(nearest.sw)[0];
  };
  // A column the file names no home key for that is not lone (several board keys stand in it) takes its
  // pointer-side anatomical neighbour's home row, walking the chain outward from the pointer in both directions.
  const pointerKey = Object.keys(columnIdentity).find((k) => columnIdentity[k].anatomicalCol === 'po');
  if (pointerKey !== undefined) {
    const fillFromPrimaryNeighbour = (dir: -1 | 1): void => {
      let prevKey = pointerKey;
      for (const key of orderedChain(columnIdentity, dir)) {
        if (columnHomeY[key] === undefined && columnHomeY[prevKey] !== undefined) {
          columnHomeY[key] = columnHomeY[prevKey];
          columnHomeX[key] = ownXAt(key, columnHomeY[key]);
        }
        prevKey = key;
      }
    };
    fillFromPrimaryNeighbour(-1);
    fillFromPrimaryNeighbour(1);
  }
  // Such a column with no neighbour to read (the pointer's own, or one of a hand with no key in its pointer
  // column): the pointer home position's row.
  for (const key of Object.keys(columnRowYs)) {
    if (columnHomeY[key] === undefined) {
      columnHomeY[key] = pointerHomeKeyPos[1];
      columnHomeX[key] = ownXAt(key, columnHomeY[key]);
    }
  }

  // The rows a column with board keys walks: its board keys' rows, and an added key's only past the last of them on
  // its side of home (the walk steps out to it from there). An added key between two board rows is no step of the
  // walk: it keeps its place between them (`resolveRowPoseWithRunningCap`), so it never splits a step and moves
  // the rows beyond it.
  for (const [key, natives] of Object.entries(nativeRowYs)) {
    const homeY = columnHomeY[key];
    if (homeY === undefined) continue;
    const reach = (sign: 1 | -1): number => Math.max(0, ...natives.map((y) => sign * (y - homeY)));
    const [far, near] = [reach(1), reach(-1)];
    columnRowYs[key] = columnRowYs[key].filter((y) => {
      const d = y - homeY;
      return natives.includes(y) || (d > 0 ? d > far + 1e-6 : -d > near + 1e-6);
    });
  }

  // A one-key column has no rows of its own to walk, so its one key would be taken as the home row and lose its
  // flat place against the rows (lily58-pro's `[`, between the home and bottom rows flat, posed above the home row).
  // Per column: its reference is the nearest column toward the pointer that has rows of its own (more than one key);
  // the lone column keeps its own X, and reads its home Y, its rows and its step back (below) from the reference, so
  // the well poses each of its keys at its flat place between the reference's rows. A lone column with no such
  // reference (the pointer's, or a hand of lone columns) keeps its own key as its home.
  const loneReferenceKey: Record<string, string> = {};
  for (const key of Object.keys(columnIdentity)) {
    if (!isLoneGroupByKey[key]) continue;
    const order = chainOrder(columnIdentity[key].anatomicalCol);
    if (order === undefined || order === 0) continue;
    let best: { key: string; order: number } | undefined;
    for (const other of Object.keys(columnIdentity)) {
      const otherOrder = chainOrder(columnIdentity[other].anatomicalCol);
      if (other === key || otherOrder === undefined || isLoneGroupByKey[other]) continue;
      if (columnHomeY[other] === undefined) continue;
      const towardPointer = order > 0 ? otherOrder >= 0 && otherOrder < order : otherOrder <= 0 && otherOrder > order;
      if (!towardPointer) continue;
      if (best === undefined || Math.abs(otherOrder - order) < Math.abs(best.order - order)) best = { key: other, order: otherOrder };
    }
    if (best !== undefined) loneReferenceKey[key] = best.key;
  }
  for (const [key, referenceKey] of Object.entries(loneReferenceKey)) {
    columnHomeY[key] = columnHomeY[referenceKey];
    columnRowYs[key] = [...columnRowYs[referenceKey]];
  }

  return {
    fingers, columnRowYs, nativeRowYs, columnHomeY, columnHomeX, homeGivenAway, columnIdentity, isLoneGroupByKey, loneReferenceKey,
  };
}

/**
 * Every per-column datum the generator needs to build `WellParams` for one
 * assigned hand -- each column's own key Y list and home key
 * (`columnRowYs` / `columnHomeY`), the zeroing shift, the clearance-corrected
 * X placement (`resolveColumnXOffsets`), and the full-height extended-column
 * Y step. One call per hand, not per key: a welled hand's, or a flat hand's in plan (`inPlan`).
 */
export function resolveColumnPlacement(
  /** The hand's assignment. */
  assigned: AssignedHandIdentity,
  handSwitches: readonly LykillSwitch[],
  flatOf: (sw: LykillSwitch) => [number, number, number],
  pointerHomeKeyPos: [number, number, number],
  handKinematics: HandKinematicsSolution | undefined,
  /** The hand applies in plan alone (a flat board, `evaluatePlanPose`): the walk clears the columns as they stand flat
   * (`ColumnClearanceModelOpts.inPlan`), and Edge Meet places no extended column. */
  inPlan: boolean,
  /** The half's plan keep-out (`boardWellPose.footprint.ts`), for the column walk and its rows. */
  planKeepOut: PlanKeepOut,
  heightDisparityScale: number,
  /** The setback twin of `heightDisparityScale`. */
  staggerDisparityScale: number,
  /** Stack-datum lift, `@see
   * WellParams.capDatumLiftMm`. Rides on every body the X clearance walk's
   * pairwise solve builds. */
  capDatumLiftMm: number,
  /** "Column Gap (mm)", `@see
   * resolveColumnXOffsets`'s own doc comment. */
  columnGapMm: number,
  /**
   * `WellParams.hRef` and `WellParams.rowGapMm`, the
   * two row-block inputs the column clearance model needs to reproduce each
   * column's placed rows before testing them against its neighbour's.
   */
  hRef: number,
  rowGapMm: number,
  /** The selected switch type / keycap profile for the column clearance model's keep-out boxes. */
  keepOutSelection: KeepOutSelection,
  /** The person's offsets as the pose reads them (`effectiveOffsets`): each finger's arc offset and splay and the
   * unlinked extended columns' own, read per column by the clearance model; the tip offsets, each column's move in the
   * clearance model and its spread in the walk. */
  offsets: ColumnPlacementOffsets,
  /** The hand's row walks (`RowWalks`): the clearance model's rows are the pose's own, each step solved once. */
  rowWalks: RowWalks,
): ColumnPlacementResult {
  const { tipOffsets } = offsets;
  const {
    fingers, columnRowYs, nativeRowYs, columnHomeY, columnHomeX, homeGivenAway, columnIdentity, isLoneGroupByKey, loneReferenceKey,
  } = resolveColumnHomes(assigned, handSwitches, flatOf, pointerHomeKeyPos);

  // Per-column zeroing shift, so the column's home key lands at
  // the pointer's home datum before the hand terms (stagger, spread, height)
  // are added. One constant per column; native key-to-key offsets and per-key
  // rotZ are untouched.
  const nativeHomeYShift: Record<string, number> = {};
  const nativeHomeXShift: Record<string, number> = {};
  for (const key of Object.keys(columnHomeY)) {
    nativeHomeYShift[key] = pointerHomeKeyPos[1] - columnHomeY[key];
    nativeHomeXShift[key] = pointerHomeKeyPos[0] - columnHomeX[key];
  }

  // A full-height extended column steps back 4mm x N in Y from
  // its primary column. Full height (from the assigned columns'
  // key positions, no matrix row): the column has at least as many keys
  // beyond its home key, away from the palm, as its primary column has. A
  // lone column is not stepped here; it steps back with its reference column (below).
  // Resolved before the X walk so the
  // pairwise column clearance sees the Y the well will place, welled or in
  // plan.
  const keysBeyondHome = (key: string): number =>
    (nativeRowYs[key] ?? columnRowYs[key]).filter((y) => y > columnHomeY[key] + 1e-6).length;
  const columnYOffsetMm: Record<string, number> = {};
  for (const key of Object.keys(columnIdentity)) {
    const n = extendedColumnN(columnIdentity[key].anatomicalCol);
    const primary = primaryColumnKeyFor(columnIdentity[key].anatomicalCol);
    const isFullHeight = primary !== undefined && columnRowYs[primary] !== undefined
      && keysBeyondHome(key) >= keysBeyondHome(primary);
    if (n > 0 && isFullHeight && !isLoneGroupByKey[key]) {
      columnYOffsetMm[key] = -4 * n;
    }
  }
  // A lone column steps back with its reference column, the rows it sits between.
  for (const [key, referenceKey] of Object.entries(loneReferenceKey)) {
    if (columnYOffsetMm[referenceKey] !== undefined) columnYOffsetMm[key] = columnYOffsetMm[referenceKey];
  }

  // Every finger column's placed row poses, resolved
  // once per hand so the X walk's bisection only moves columns sideways. The
  // model is built in the left hand's frame (its rolls and the walk's
  // direction are), so a right hand's flat X is mirrored into it, as
  // `evaluateWellPose` mirrors it.
  const frameX = assigned.hand === 'right' ? -1 : 1;
  const clearanceSources: ColumnClearanceSourceColumn[] = [];
  if (handKinematics) {
    const byGroup = new Map<string, ColumnClearanceSourceColumn>();
    for (const r of fingers) {
      const identity = columnIdentity[r.anatomicalCol];
      let source = byGroup.get(r.anatomicalCol);
      if (source === undefined) {
        source = {
          groupKey: r.anatomicalCol,
          anatomicalCol: identity.anatomicalCol,
          finger: identity.finger,
          homeXMm: frameX * columnHomeX[r.anatomicalCol],
          homeYMm: columnHomeY[r.anatomicalCol],
          columnYOffsetMm: columnYOffsetMm[r.anatomicalCol] ?? 0,
          rowYsMm: columnRowYs[r.anatomicalCol],
          keys: [],
        };
        byGroup.set(r.anatomicalCol, source);
        clearanceSources.push(source);
      }
      // A column with board keys is walked by them alone (see `nativeRowYs`); its added keys ride it.
      const rider = isUserAddedSwitch(r.sw) && nativeRowYs[r.anatomicalCol] !== undefined;
      const [fx, fy, fz] = flatOf(r.sw);
      source.keys.push({ keyId: r.sw.id, flatMm: [frameX * fx, fy, fz], ...(rider ? { rider: true as const } : {}) });
    }
  }
  const clearanceColumns = handKinematics
    ? buildColumnClearanceModel(clearanceSources, handKinematics, {
        inPlan,
        heightDisparityScale,
        staggerDisparityScale,
        fingerArcOffsetDeg: offsets.fingerArcOffsetDeg,
        fingerSplayDeg: offsets.fingerSplayDeg,
        extendedSplayDeg: offsets.extendedSplayDeg,
        tipOffsets,
        hRef,
        rowGapMm,
        capDatumLiftMm,
        keepOutSelection,
        planKeepOut,
        rowWalks,
      })
    : {};

  // Edge Meet reads the cap top (the selected profile's, at the stack lift); in plan it does not run.
  const spec = resolveKeepOutSpec(keepOutSelection);
  // A hand with no key in its pointer column (its keys given to other fingers) keeps the pointer
  // slot, so the walk still starts from it, at the pointer home (`pointerHomePosition`: the pointer home key's
  // seat in the file), with nothing of its own to clear.
  const hasPointer = columnIdentity.po !== undefined;
  const walkIdentity: Record<string, ColumnIdentity> = hasPointer
    ? columnIdentity
    : { ...columnIdentity, po: { anatomicalCol: 'po', finger: 'pointer' } };
  const walkHomeX = hasPointer ? columnHomeX : { ...columnHomeX, po: pointerHomeKeyPos[0] };
  const walkExtended = inPlan ? undefined : { cap: { widthMm: spec.capTopWidthMm, heightMm: capDatumLiftMm + spec.capTopZMm } };
  // The walk runs once, on every column as it will stand (its tip offset's turn and lift and its splay in it), each
  // column's spread its own sideways move from where it clears (`resolveColumnXOffsets`).
  const spreadMm = Object.fromEntries(Object.entries(walkIdentity).map(([k, id]) => [
    k, columnTipOffset(tipOffsets, id.finger, id.anatomicalCol).spreadMm,
  ]));
  const walked = resolveColumnXOffsets(
    walkIdentity, walkHomeX, handKinematics, columnGapMm, clearanceColumns, walkExtended,
    {
      spreadMm,
      unlinked: new Set(Object.entries(walkIdentity).filter(([, id]) => isUnlinkedExtended(tipOffsets, id.anatomicalCol)).map(([k]) => k)),
    },
  );
  // The model's frame has the pointer home datum at its origin; the pose's carries it.
  const extendedKeyTurn: Record<string, ExtendedColumnTurn> = {};
  const origin: [number, number, number] = [frameX * pointerHomeKeyPos[0], pointerHomeKeyPos[1], 0];
  for (const [keyId, turn] of Object.entries(walked.extendedKeyTurn)) extendedKeyTurn[keyId] = offsetTurn(turn, origin);
  // Each splayed column's yaw about its home key, at the X the walk placed the column at (`WellParams.columnSplayTurn`).
  const columnSplayTurn: Record<string, ExtendedColumnTurn> = {};
  for (const [key, column] of Object.entries(clearanceColumns)) {
    const turn = columnSplayTurnAt(column, walked.columnXOffsetMm[key] ?? 0);
    if (turn) columnSplayTurn[key] = offsetTurn(turn, origin);
  }

  return {
    columnRowYs, columnHomeY, homeGivenAway, nativeHomeYShift, nativeHomeXShift, columnXOffsetMm: walked.columnXOffsetMm,
    columnXOffsetUnspreadMm: walked.unspreadXMm, columnYOffsetMm, extendedKeyTurn,
    extendedKeyReading: walked.extendedKeyReading, extendedOwnMove: walked.extendedOwnMove, columnSplayTurn,
    columnWalkTrace: walked.columnWalkTrace,
  };
}

/**
 * THE RIDER RULE: the key each finger key the user added rides, by its id. An added key rides the nearest key of its
 * own column at the seats `flatOf` reads, among the column's board keys and the keys added before it in the hand's
 * order (the generator's `inHandOrder`: the added key nearest the board's keys first), so a chain of adds rides key by
 * key; in a column with no key of its own it rides its parent, the nearest finger key of the hand (an add seats a key
 * beside its parent, half of each key's size away, so the parent is the nearest by construction). A key of the file
 * is never a rider: it keeps its own saved move. A deleted key rides and is ridden as it is on the board.
 */
export function fingerRiderAnchors(
  assigned: AssignedHandIdentity,
  handSwitches: readonly LykillSwitch[],
  flatOf: (sw: LykillSwitch) => [number, number, number],
): Map<string, string> {
  const columnOf = new Map<string, AnatomicalColumnType>();
  for (const s of handSwitches) {
    const role = assignedKeyRole(assigned, s);
    if (role.role === 'finger') columnOf.set(s.id, role.anatomicalCol);
  }
  const fingers = handSwitches.filter((s) => columnOf.has(s.id));
  const known = fingers.filter((s) => !isUserAddedSwitch(s));
  const anchorOf = new Map<string, string>();
  for (const s of fingers) {
    if (!isUserAddedSwitch(s)) continue;
    const own = known.filter((o) => columnOf.get(o.id) === columnOf.get(s.id));
    const [x, y] = flatOf(s);
    const gap = (o: LykillSwitch) => Math.hypot(flatOf(o)[0] - x, flatOf(o)[1] - y);
    const pool = own.length > 0 ? own : known;
    if (pool.length > 0) anchorOf.set(s.id, pool.reduce((a, b) => (gap(b) < gap(a) ? b : a)).id);
    known.push(s);
  }
  return anchorOf;
}

/** A pose as one matrix: its turn (XYZ Euler, radians) and its place. */
const poseMatrix = (pose: Pick<KeyNode, 'position' | 'rotation'>): THREE.Matrix4 => new THREE.Matrix4()
  .makeRotationFromEuler(new THREE.Euler(...pose.rotation, 'XYZ')).setPosition(...pose.position);

/**
 * `nodes` (a hand's keys as posed, before any key's move) with each rider (`riders`, `fingerRiderAnchors`) carried by
 * the saved welled move of the key it rides (`boardMoves`, the board file's, never a user's): the move that takes the
 * anchor from its pose to its moved pose takes the rider with it as one rigid piece, so the rider keeps its place
 * against the anchor as the well posed the two. A rider of a rider is carried as its anchor was. The rider's own move
 * is laid on after, as every key's is.
 */
export function withFingerRidersCarried(
  nodes: readonly KeyNode[], riders: ReadonlyMap<string, string>, boardMoves: Readonly<Record<string, LykillKeyAdjustment>>,
): KeyNode[] {
  if (riders.size === 0) return [...nodes];
  const nodeOf = new Map(nodes.map((n) => [n.keyId, n]));
  const carried = new Map<string, Pick<KeyNode, 'position' | 'rotation'>>();
  for (const [riderId, anchorId] of riders) {
    const rider = nodeOf.get(riderId);
    const anchor = nodeOf.get(anchorId);
    if (!rider || !anchor) continue;
    const moved = carried.get(anchorId) ?? applyKeyOverride(anchor, boardMoves[anchorId]);
    const pose = poseMatrix(moved).multiply(poseMatrix(anchor).invert()).multiply(poseMatrix(rider));
    const p = new THREE.Vector3().setFromMatrixPosition(pose);
    const e = new THREE.Euler().setFromRotationMatrix(pose, 'XYZ');
    carried.set(riderId, { position: [p.x, p.y, p.z], rotation: [e.x, e.y, e.z] });
  }
  return nodes.map((n) => {
    const pose = carried.get(n.keyId);
    return pose ? { ...n, ...pose } : n;
  });
}
