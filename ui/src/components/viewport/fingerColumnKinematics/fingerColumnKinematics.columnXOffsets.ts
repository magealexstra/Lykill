/**
 * The column X walk: each finger column's X placement, cascaded outward from the pointer along the anatomical
 * chain and floored by the pairwise keep-out clearance.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { FingerKey, HandKinematicsSolution } from '@/data/handKinematics';
import { chainOrder } from './fingerColumnKinematics.columnIdentity';
import type {
  CapTop, ColumnWalkShare, ExtendedColumnTurn, ExtendedMeetReading, ExtendedOwnMove, WellPose,
} from '../boardWellPose';
import type {
  ColumnKeyTurns, ColumnPairPitchSolve, PosedKey,
} from './fingerColumnKinematics.columnClearance';
import {
  EDGE_MEET_GAP_MM, EDGE_MEET_TRIM_DEG, edgeMeetRowPose, EXTENDED_ROLL_CAP_DEG, meetReading, primaryColumnKeyFor,
  splayTurn, turnBetween, turnPose,
} from '../boardWellPose';
import {
  deficitReadsShort, keySeparationAgainst, keysSeparationMm, rowPairDeficitAgainst, solveColumnPairPitchMm,
  solveColumnSlideMm,
} from './fingerColumnKinematics.columnClearance';
import { PLACEMENT_TOLERANCE_MM } from '../boardWellPose/boardWellPose.rows';
import {
  FINGER_OF_HOME_COLUMN, extendedColumnN, type AnatomicalColumnType, type ExtendedColumnCode,
} from '@/types/keyboardTypes.anatomicalColumn';

const DEG2RAD = Math.PI / 180;
import type { ColumnClearanceColumn, ColumnClearanceKey } from './fingerColumnKinematics.clearanceColumn';
import {
  columnKeyPose, columnRowPose, planYawRad, slideTurnAt,
} from './fingerColumnKinematics.clearanceColumn';

/** One finger column's identity: its assigned anatomical column (the group key) and that column's finger. */
export interface ColumnIdentity {
  anatomicalCol: AnatomicalColumnType;
  finger: FingerKey;
}

/** Every group key present, ordered outward from the pointer in one
 * direction (`dir = -1`: pinky side, ascending distance; `dir = 1`: pointer
 * side, ascending distance). Excludes the pointer's own group (order 0). */
export function orderedChain(
  columnIdentity: Record<string, ColumnIdentity>,
  dir: -1 | 1,
): string[] {
  return Object.entries(columnIdentity)
    .map(([key, id]) => ({ key, order: chainOrder(id.anatomicalCol) }))
    .filter((e): e is { key: string; order: number } => e.order !== undefined
      && (dir === -1 ? e.order < 0 : e.order > 0))
    .sort((a, b) => (dir === -1 ? b.order - a.order : a.order - b.order))
    .map((e) => e.key);
}

/** What the walk needs to place the extended columns by Edge Meet (`boardWellPose.extended.ts`). */
interface ExtendedWalkOpts {
  /** The selected cap's top (its width, and its height over the seat with the stack lift). */
  cap: CapTop;
}

export interface ColumnXOffsetsResult {
  columnXOffsetMm: Record<string, number>;
  /** Each extended key's move by its id, in the clearance model's frame (the left hand's, the pointer home
   * datum at the origin), the walk's slide included. */
  extendedKeyTurn: Record<string, ExtendedColumnTurn>;
  /** Each extended key's meeting edge against its row's parent key, by its id. */
  extendedKeyReading: Record<string, ExtendedMeetReading>;
  /** Edge Meet: each unlinked extended column the walk shifted by its own setback and height, by column
   * and splay (`WellParams.extendedOwnMove`). */
  extendedOwnMove: Record<string, ExtendedOwnMove>;
  /** Each column's offset split for the stage record (`WellParams.columnWalkTrace`): the cascade at
   * the measured or native pitch with the column's own spread, and the plan keep-out's share (of a pair it bound, the
   * pitch over the one at which the 3D test alone clears, read off the pair's own solve). */
  columnWalkTrace: Record<string, ColumnWalkShare>;
  /** Each column's X with no spread of its own (`TipSpreadWalk`): where it stands as it will stand, its tip offset's
   * turn, lift and splay in it, the spread alone left out. The point the tent turns about is read there. */
  unspreadXMm: Record<string, number>;
}

/**
 * The tip offsets' spread, for the walk (`resolveColumnXOffsets`): each column's own spread (`spreadMm`, its tip
 * offset's, board X in the left hand's frame), and the extended columns with a dot of their own (`unlinked`), whose
 * spread moves them alone.
 */
interface TipSpreadWalk {
  spreadMm: Readonly<Record<string, number>>;
  unlinked: ReadonlySet<string>;
}

/** The walk again after the inward push (`resolveColumnXOffsets`): each column's X with no spread of its own as the
 * first walk found it (`unspreadXMm`), and the columns the push moved, asked to stand where it left them
 * (`pushedXMm`). */
interface TipWalk extends TipSpreadWalk {
  pushed?: { unspreadXMm: Readonly<Record<string, number>>; pushedXMm: Readonly<Record<string, number>> };
}

/** How near a parent key's row distance must sit to an extended key's to be the row it meets, mm. */
const ROW_MATCH_MM = 0.5;

/** The keys' moves of a column Edge Meet did not move: none, one object, so a column's moves are known by identity. */
const NO_TURNS: ColumnKeyTurns = Object.freeze({});

/**
 * What the walks of one placement solved, kept for the walk after the inward push (`resolveColumnXOffsets`): a column
 * pair's pitch solve, and an extended column's meet and slide, each under every input it was made from (the column
 * before it at its X and with its keys' moves, known by identity; the floor or the meet's base X). A column the push
 * did not reach, standing beside a column that stands as it did, is not solved again.
 */
interface WalkMemo {
  pitch: Map<string, ColumnPairPitchSolve>;
  met: Map<string, {
    met: ReturnType<typeof placeExtendedColumn>;
    stand: Record<string, ExtendedColumnTurn>;
    slide: ColumnPairPitchSolve;
    slid: Map<number, Record<string, ExtendedColumnTurn>>;
  }>;
  ids: WeakMap<object, number>;
  nextId: number;
}

function newWalkMemo(): WalkMemo {
  return { pitch: new Map(), met: new Map(), ids: new WeakMap(), nextId: 0 };
}

/** A key for `memo` from a pair's inputs: the two columns, the side, the numbers by their exact figures, the column
 * before's keys' moves by identity. */
function memoKey(memo: WalkMemo, turnsA: ColumnKeyTurns, ...parts: ReadonlyArray<string | number>): string {
  let id = memo.ids.get(turnsA);
  if (id === undefined) { id = memo.nextId++; memo.ids.set(turnsA, id); }
  return [...parts, id].join('|');
}

/**
 * How far an unlinked extended column's own spread takes it toward the pointer, in mm along the walk's direction
 * (`dir`; at most 0): the move it makes alone, met or in plan, from where it stands without it. Zero for any
 * other column and for a spread away from the pointer (the walk and the clearance push the columns beyond that).
 */
function ownInwardOf(tips: TipSpreadWalk | undefined, key: string, dir: -1 | 1): number {
  return tips?.unlinked.has(key) ? Math.min(0, dir * (tips.spreadMm[key] ?? 0)) : 0;
}

/**
 * The Column Gap a finger column keeps from the column before it (toward the pointer) once its own spread toward the
 * pointer has used it up: the gap less that spread, never under 0, so the pair closes to the keep-out floor and no
 * further, and only the spread past the gap pushes the column before it (`inwardPushXMm`). The whole gap for an extended
 * column and for a spread away from the pointer or of zero.
 */
function gapLeftMm(
  columnIdentity: Record<string, ColumnIdentity>, tips: TipSpreadWalk | undefined, key: string, dir: -1 | 1,
  columnGapMm: number,
): number {
  if (extendedColumnN(columnIdentity[key].anatomicalCol) > 0) return columnGapMm;
  const inwardMm = -dir * (tips?.spreadMm[key] ?? 0);
  return inwardMm > 0 ? Math.max(0, columnGapMm - inwardMm) : columnGapMm;
}

/** The column's board key whose row distance is nearest `rowDistanceMm`, within `ROW_MATCH_MM`. */
function keyAtRow(column: ColumnClearanceColumn, rowDistanceMm: number): ColumnClearanceKey | undefined {
  let best: ColumnClearanceKey | undefined;
  for (const k of column.keys) {
    if (k.rider || Math.abs(k.rowDistanceMm - rowDistanceMm) > ROW_MATCH_MM) continue;
    if (!best || Math.abs(k.rowDistanceMm - rowDistanceMm) < Math.abs(best.rowDistanceMm - rowDistanceMm)) best = k;
  }
  return best;
}

/** A column's row at a row distance, as placed: its key in that row (moved by its turn), else its curve there. */
type RowPoseAt = (rowDistanceMm: number) => PosedKey;

function memo(f: RowPoseAt): RowPoseAt {
  const cache = new Map<number, PosedKey>();
  return (rd) => {
    let hit = cache.get(rd);
    if (hit === undefined) { hit = f(rd); cache.set(rd, hit); }
    return hit;
  };
}

/** A column's rows as placed at `xOffsetMm`, each key moved by its turn in `turns`, a row it has no key in by `virtual`
 * (a bare column: its curve there). */
function rowPoseAtOf(
  column: ColumnClearanceColumn, xOffsetMm: number, turns: ColumnKeyTurns, virtual?: (rd: number) => WellPose,
): RowPoseAt {
  return memo((rd) => {
    const k = keyAtRow(column, rd);
    if (k) {
      const flat = columnKeyPose(column, k, xOffsetMm);
      const turn = turns[k.keyId];
      return { keyId: k.keyId, pose: turn ? turnPose(flat, turn) : flat };
    }
    if (virtual) return { keyId: null, pose: virtual(rd) };
    return { keyId: null, pose: columnRowPose(column, rd, xOffsetMm) };
  });
}

/**
 * Resolves each finger column's X placement delta (LEFT-HAND CONVENTION, side-agnostic -- see
 * `WellParams.columnXOffsetMm`'s own doc comment for why this is safe to add unconditionally in
 * `evaluateWellPose`). Walks the fixed anatomical chain outward from the pointer group in both directions
 * (the chain is anatomical, never matrix-column adjacency), cascading each column's X from its immediate
 * (already-resolved) anatomical neighbour by the larger of: the measured spread between two BARE finger
 * columns (`handKinematics.restingTipXMm`), or the board's own native column pitch (any pair touching an
 * extended column, which has no `restingTipXMm` of its own, or a bare pair with no measured spread); and the
 * PAIRWISE BODY clearance minimum.
 *
 * That last term is `solveColumnPairPitchMm` (`fingerColumnKinematics.columnClearance.ts`): the same real body
 * test and the same tolerance the ROW chord solve closes to (by jumps of the shortfall: B's move is rigid), run
 * over both columns as they are actually placed. Every key of column A is tested against every key of column B
 * (the AABB broad phase decides which pairs are close, never a row index), and the answer is floored at the
 * measured/native pitch.
 *
 * EVERY COLUMN IS WALKED AS IT WILL STAND: its tip offset's turn and lift, and its splay
 * (`ColumnClearanceColumn.splay`), are in the column the pair solve places, so a splay toward the column before it
 * pushes it out as far as its turned keys need, and a splay away costs nothing. On the welled engine (`extended`) an
 * extended column is placed by Edge Meet first (`placeExtendedColumn`: each key posed at its finger's column at the
 * native pitch, then moved, per row against its parent's row), its own setback, height and splay laid on it as it will
 * stand, and its walk is the least slide outward from there that clears the pair (`solveColumnSlideMm`), Column Gap
 * after it. In plan (no `extended`) every column is walked alike.
 *
 * Never moves a column inward of its measured/native spread from the column before it, each read with no spread of
 * its own -- `Math.max`.
 *
 * THE SPREAD (`tips`): A TIP OFFSET'S SPREAD MOVES ITS OWN COLUMN. Each column first stands where it clears the column
 * before it as that one stands, with no spread of its own (`ColumnXOffsetsResult.unspreadXMm`), then is asked to stand
 * there plus its spread, or where the inward push left it (`TipWalk.pushed`), and the clearance floor alone (Column Gap
 * after it) holds it clear, as it stands, of the column before it, so the columns beyond a moved one are pushed clear
 * of it. A finger column's spread toward the pointer first uses up the Column Gap between it and the column before it
 * (`gapLeftMm`), so it closes the pair down to the keep-out floor and never under it. This walk alone stops a column
 * moved inward there; `resolveColumnXOffsets` pushes the columns inward first by what is left of the spread. An extended column Edge Meet placed rides the column
 * before it, and its own spread (unlinked, `boardWellPose.tipOffset.ts`) slides it further out or in, itself alone. In
 * plan an unlinked column's inward spread is the same move (`ownInwardOf`): it stands where it clears without it, then
 * goes in by it, the column before it and those inboard staying, and a column beyond keeps its pitch from it.
 *
 * `capDatumLiftMm` rides on every body of the clearance model, so the X walk agrees with the row block about
 * where the switch/socket/cap hardware actually sits on a standard-PCB board. `columnGapMm` ("Column Gap
 * (mm)") is added to each pair's resolved pitch AFTER `max(measured, clearance)` -- it opens every column pair
 * by the same amount, never below the floor, less what a finger column's own inward spread has used of it. The roll, rise and hardware-Z terms are resolved once per board
 * body inside `buildColumnClearanceModel` and carried by `clearanceColumns`.
 */
function walkColumnXOffsets(
  columnIdentity: Record<string, ColumnIdentity>,
  columnHomeX: Record<string, number>,
  handKinematics: HandKinematicsSolution | undefined,
  columnGapMm: number,
  /**
   * Every column group's placed row poses, resolved once per board body by `buildColumnClearanceModel`. A group
   * missing from this map gets no clearance floor -- its pitch is the
   * measured/native spread plus Column Gap.
   */
  clearanceColumns: Record<string, ColumnClearanceColumn>,
  /** Edge Meet's inputs on the welled engine; absent (in plan): the extended columns are walked as any column. */
  extended: ExtendedWalkOpts | undefined,
  /** The tip offsets' spread; absent: no column has a spread. */
  tips: TipWalk | undefined,
  /** What the placement's walks solved, read and filled (`WalkMemo`). */
  memo: WalkMemo,
): ColumnXOffsetsResult {
  const result: Record<string, number> = {};
  // Each column's X with no spread of its own, and its place in the measured cascade (the record's spread, no spread).
  const unspread: Record<string, number> = {};
  const cascadeMm: Record<string, number> = {};
  // Each column's keys' moves (empty on a column Edge Meet did not move), each column's rows as placed.
  const turns: Record<string, ColumnKeyTurns> = {};
  const rowsAt: Record<string, RowPoseAt> = {};
  const readings: Record<string, ExtendedMeetReading> = {};
  const shares: Record<string, ColumnWalkShare> = {};
  const ownMoves: Record<string, ExtendedOwnMove> = {};
  // In plan: how far toward the pointer (dir units, at most 0) each column stands for the own inward spread of the
  // unlinked columns before it and its own, which a column beyond follows.
  const inwardShiftMm: Record<string, number> = {};
  const done = (): ColumnXOffsetsResult => ({
    columnXOffsetMm: result,
    extendedKeyTurn: Object.assign({}, ...Object.values(turns)) as Record<string, ExtendedColumnTurn>,
    extendedKeyReading: readings,
    extendedOwnMove: ownMoves,
    columnWalkTrace: shares,
    unspreadXMm: unspread,
  });
  const pointerKey = Object.keys(columnIdentity).find((k) => columnIdentity[k].anatomicalCol === 'po');
  if (pointerKey === undefined) return done();
  const spreadOf = (key: string): number => tips?.spreadMm[key] ?? 0;
  const pushedOf = (key: string): number | undefined => tips?.pushed?.pushedXMm[key];
  // The pointer column stands at the datum plus its own spread, or where the inward push left it.
  unspread[pointerKey] = tips?.pushed?.unspreadXMm[pointerKey] ?? 0;
  cascadeMm[pointerKey] = 0;
  result[pointerKey] = pushedOf(pointerKey) ?? unspread[pointerKey] + spreadOf(pointerKey);
  shares[pointerKey] = { spreadMm: spreadOf(pointerKey), planMm: 0 };
  if (!handKinematics) return done();
  const placed = (key: string): void => {
    turns[key] ??= NO_TURNS;
    const column = clearanceColumns[key];
    if (column !== undefined && rowsAt[key] === undefined) rowsAt[key] = rowPoseAtOf(column, result[key] ?? 0, turns[key]);
  };
  placed(pointerKey);

  const walk = (dir: -1 | 1): void => {
    let prevKey = pointerKey;
    for (const key of orderedChain(columnIdentity, dir)) {
      const entry = columnIdentity[key];
      const prevEntry = columnIdentity[prevKey];

      const nA = extendedColumnN(prevEntry.anatomicalCol);
      const nB = extendedColumnN(entry.anatomicalCol);
      let measuredPitchMm: number;
      if (nA === 0 && nB === 0 && prevEntry.finger !== entry.finger) {
        const xA = handKinematics.restingTipXMm[prevEntry.finger];
        const xB = handKinematics.restingTipXMm[entry.finger];
        measuredPitchMm = xA != null && xB != null
          ? Math.abs(xA - xB)
          : Math.abs((columnHomeX[key] ?? 0) - (columnHomeX[prevKey] ?? 0));
      } else {
        // Extended column (either side), or two bare columns with no measured
        // spread: both take the board's own native gap.
        measuredPitchMm = Math.abs((columnHomeX[key] ?? 0) - (columnHomeX[prevKey] ?? 0));
      }

      const xOffsetAMm = result[prevKey] ?? 0;
      const columnA = clearanceColumns[prevKey];
      const columnB = clearanceColumns[key];
      const turnsA = turns[prevKey] ?? NO_TURNS;
      // The record's spread cascade with the column's own spread, and the plan's share carried out from the column
      // before.
      const shareA = shares[prevKey] ?? { spreadMm: 0, planMm: 0 };
      cascadeMm[key] = (cascadeMm[prevKey] ?? 0) + dir * measuredPitchMm;
      shares[key] = { spreadMm: cascadeMm[key] + spreadOf(key), planMm: shareA.planMm };
      const pushedXMm = pushedOf(key);
      const unspreadAMm = unspread[prevKey] ?? 0;
      // A pair the plan keep-out bound (its binding pair the placeholders): the pitch at which the 3D test alone clears,
      // read off the same solve; the difference is the plan's share of the pitch.
      const planShareOf = (solve: ColumnPairPitchSolve, floorMm: number, pitchMm: number, gapMm: number): void => {
        if (solve.bound !== 'floor' && solve.worst.planBound) {
          shares[key].planMm += dir * (pitchMm - (Math.max(floorMm, solve.boxPitchMm()) + gapMm));
        }
      };

      // An extended column on the welled engine is placed by Edge Meet first, then walked.
      const family = primaryColumnKeyFor(entry.anatomicalCol);
      const parentAt = rowsAt[prevKey];
      if (nB > 0 && extended && family !== undefined && columnA !== undefined && columnB !== undefined
        && parentAt !== undefined) {
        const baseXMm = xOffsetAMm + dir * measuredPitchMm;
        const side = FINGER_OF_HOME_COLUMN[family] === 'pinky' ? 'pinky' : 'pointer';
        // The meet and the slide are the column before's at its X and with its moves: solved once for the walks.
        const metKey = memoKey(memo, turnsA, prevKey, key, xOffsetAMm, baseXMm);
        const kept = memo.met.get(metKey);
        const met = kept?.met ?? placeExtendedColumn({
          cap: extended.cap, dir,
          trimRad: (EDGE_MEET_TRIM_DEG[entry.anatomicalCol as ExtendedColumnCode] ?? 0) * DEG2RAD,
          rollCapRad: EXTENDED_ROLL_CAP_DEG[side] * DEG2RAD, columnA, parentAt, columnB, baseXMm,
        });
        // THE COLUMN AS IT WILL STAND, before its slide: under Edge Meet an unlinked column's own setback and height are
        // laid on the whole met column (`met.shift`), so the height and the setback move the column up and along and
        // nothing else, then its own splay past its finger's (`met.ownSplayRad`) turns it about its home key as it
        // stands there, the meet having made it follow its parent's. The setback and the slide are along and square to
        // the column met, as its home row stands: board Y and X for a straight one, turned by its yaw for a splayed
        // one, so the column follows it as splayed.
        const yawRad = planYawRad(parentAt(0).pose);
        const [cos, sin] = [Math.cos(yawRad), Math.sin(yawRad)];
        const alongMm = met.shift?.alongMm ?? 0;
        const upMm = met.shift?.upMm ?? 0;
        if (met.shift || met.ownSplayRad !== undefined) {
          ownMoves[key] = { alongMm, upMm, splayDeg: ((met.ownSplayRad ?? 0) * 180) / Math.PI };
        }
        const ownShiftMm: [number, number, number] = [-alongMm * sin, alongMm * cos, upMm];
        const shifted = (p: WellPose, by: readonly [number, number, number]): WellPose => ({
          ...p, position: [p.position[0] + by[0], p.position[1] + by[1], p.position[2] + by[2]],
        });
        const homeKey = keyAtRow(columnB, 0);
        const metHome = homeKey ? turnPose(columnKeyPose(columnB, homeKey, baseXMm), met.turns[homeKey.keyId]) : met.virtual(0);
        const ownSplay = met.ownSplayRad !== undefined
          ? splayTurn(met.ownSplayRad, shifted(metHome, ownShiftMm).position)
          : undefined;
        const standing = (p: WellPose): WellPose => {
          const s = shifted(p, ownShiftMm);
          return ownSplay ? turnPose(s, ownSplay) : s;
        };
        const keyOf = new Map(columnB.keys.map((k) => [k.keyId, k]));
        const stand: Record<string, ExtendedColumnTurn> = kept?.stand ?? {};
        if (!kept) {
          for (const [keyId, turn] of Object.entries(met.turns)) {
            const flat = columnKeyPose(columnB, keyOf.get(keyId)!, baseXMm);
            stand[keyId] = met.shift || ownSplay ? turnBetween(flat, standing(turnPose(flat, turn))) : turn;
          }
        }
        // The walk: the column as it will stand slid further out until the pair clears as any pair must; Column Gap after
        // it; then as much further out as the column's own spread asks past where it rides. An unlinked column's own
        // spread inward is its own move too: it goes in by it from where it rides, the parent and the columns inboard
        // staying (a collision it makes is the bar's to name).
        const slide = kept?.slide ?? solveColumnSlideMm(columnA, xOffsetAMm, turnsA, columnB, baseXMm, stand, dir, yawRad);
        const entryOf = kept ?? { met, stand, slide, slid: new Map<number, Record<string, ExtendedColumnTurn>>() };
        if (!kept) memo.met.set(metKey, entryOf);
        const ownInwardMm = ownInwardOf(tips, key, dir);
        unspread[key] = unspreadAMm + dir * measuredPitchMm;
        const askedXMm = pushedXMm ?? unspread[key] + spreadOf(key);
        const ownMm = ownInwardMm < 0 ? ownInwardMm : Math.max(0, dir * (askedXMm - baseXMm));
        const slideMm = dir * (slide.pitchMm + columnGapMm + ownMm);
        let slid = entryOf.slid.get(slideMm);
        if (slid === undefined) {
          const turnsSlid: Record<string, ExtendedColumnTurn> = {};
          for (const [keyId, turn] of Object.entries(stand)) turnsSlid[keyId] = slideTurnAt(turn, slideMm, yawRad);
          slid = turnsSlid;
          entryOf.slid.set(slideMm, slid);
        }
        const slideXYMm: [number, number, number] = [slideMm * cos, slideMm * sin, 0];
        turns[key] = slid;
        result[key] = baseXMm;
        rowsAt[key] = rowPoseAtOf(columnB, baseXMm, slid, (rd) => shifted(standing(met.virtual(rd)), slideXYMm));
        // The walk's slide ran out with the column still short of the column before it, as the check reads it.
        const walkShort = slide.bound === 'guard' && deficitReadsShort(slide.worst.deficitMm);
        for (const k of columnB.keys) {
          const before = met.readings[k.keyId];
          const parent = parentAt(k.rowDistanceMm);
          const after = meetReading(parent.pose, turnPose(columnKeyPose(columnB, k, baseXMm), slid[k.keyId]), dir, extended.cap);
          readings[k.keyId] = {
            ...before, parentKeyId: parent.keyId,
            walkSlideMm: slide.pitchMm + columnGapMm + ownMm, planGapAfterMm: after.planGapMm,
            limit: before.limit ?? (walkShort ? 'walk' : null),
          };
        }
        prevKey = key;
        continue;
      }

      // The pitch from the column before at least the floor at which the column, as it will stand, clears it as it
      // stands (`gapMm` after it: it can only open the pair further). Each solve adds its plan share to the record
      // (the place with no spread of its own is the floor of the place asked, so its share is in the column's X); the
      // solve that places the column (`places`) writes its guard.
      const clearedPitchMm = (floorPitchMm: number, places: boolean, gapMm: number): number => {
        if (columnA === undefined || columnB === undefined) return floorPitchMm + gapMm;
        // A pair's solve is the column before's at its X and with its moves, from the floor: solved once for the walks.
        const pitchKey = memoKey(memo, turnsA, prevKey, key, dir, xOffsetAMm, floorPitchMm);
        let solve = memo.pitch.get(pitchKey);
        if (solve === undefined) {
          solve = solveColumnPairPitchMm(columnA, columnB, dir, xOffsetAMm, turnsA, floorPitchMm);
          memo.pitch.set(pitchKey, solve);
        }
        const pitchMm = Math.max(floorPitchMm, solve.pitchMm) + gapMm;
        planShareOf(solve, floorPitchMm, pitchMm, gapMm);
        // The pitch search ran out with the pair still short, as the check reads it: placed at the last searched.
        if (places && solve.bound === 'guard' && deficitReadsShort(solve.worst.deficitMm)) shares[key].atLimit = true;
        return pitchMm;
      };
      // Where the column stands with no spread of its own: no nearer the column before it, read with no spread of its
      // own, than the measured or native pitch, and clear of it as it stands. The walk after the inward push reads the
      // first walk's.
      const pushedUnspreadMm = tips?.pushed?.unspreadXMm[key];
      unspread[key] = pushedUnspreadMm ?? xOffsetAMm + dir * clearedPitchMm(
        dir * (unspreadAMm + dir * (measuredPitchMm + columnGapMm) - xOffsetAMm) - columnGapMm, false, columnGapMm,
      );
      // Then it is asked to stand there plus its own spread (or where the inward push left it), and the clearance alone
      // holds it apart. An unlinked extended column asks to stand without its own inward spread, a column beyond a moved
      // one with that move (the column before it already stands moved, so the pair keeps its pitch); the column then goes
      // in by its own spread from where it clears, as under Edge Meet, the column before it and those inboard staying.
      const ownInwardMm = ownInwardOf(tips, key, dir);
      const followMm = pushedXMm === undefined ? (inwardShiftMm[prevKey] ?? 0) : 0;
      inwardShiftMm[key] = followMm + ownInwardMm;
      const askedXMm = (pushedXMm ?? unspread[key] + spreadOf(key)) - dir * ownInwardMm + dir * followMm;
      // A spread away from the column before, and none at all, already clears it there: the floor holds. A spread toward
      // it closes the pair by up to the Column Gap before the clearance holds it (`gapLeftMm`).
      const gapMm = gapLeftMm(columnIdentity, tips, key, dir, columnGapMm);
      const pitchMm = clearedPitchMm(dir * (askedXMm - xOffsetAMm) - gapMm, true, gapMm);
      result[key] = xOffsetAMm + dir * (pitchMm + ownInwardMm);
      placed(key);
      prevKey = key;
    }
  };
  walk(-1); // toward the pinky
  walk(1); // toward the extended pointer columns
  return done();
}

/**
 * Each finger column's X placement (`walkColumnXOffsets`, whose comment says how). With the tip offsets (`tips`) A
 * TIP'S SPREAD PUSHES THE COLUMNS ON BOTH SIDES: the walk outward from the pointer pushes the columns beyond a moved
 * one outward; then the inward push (`inwardPushXMm`) walks each side from its outer end in, the pointer included,
 * and a column moved toward the pointer pushes the columns inside it clear, a finger column's own spread only by what
 * is left of it once it has used up the Column Gap to the column inside it; only where it moved any column does the
 * walk run once more, on the columns as they will stand, each pushed column asked to stand where the push left it, so
 * every pair clears again and a squeeze between two spreads ends with the outward push holding. Either way the last
 * walk is the one that places every column.
 */
export function resolveColumnXOffsets(
  columnIdentity: Record<string, ColumnIdentity>,
  columnHomeX: Record<string, number>,
  handKinematics: HandKinematicsSolution | undefined,
  columnGapMm: number,
  clearanceColumns: Record<string, ColumnClearanceColumn>,
  extended: ExtendedWalkOpts | undefined,
  tips?: TipSpreadWalk,
): ColumnXOffsetsResult {
  const memo = newWalkMemo();
  const outward = walkColumnXOffsets(columnIdentity, columnHomeX, handKinematics, columnGapMm, clearanceColumns, extended, tips, memo);
  if (!tips || !handKinematics) return outward;
  const pushedXMm = inwardPushXMm(
    columnIdentity, clearanceColumns, columnGapMm, extended !== undefined, tips, outward.columnXOffsetMm, outward.unspreadXMm,
  );
  if (!pushedXMm) return outward;
  return walkColumnXOffsets(
    columnIdentity, columnHomeX, handKinematics, columnGapMm, clearanceColumns, extended,
    { ...tips, pushed: { unspreadXMm: outward.unspreadXMm, pushedXMm } }, memo,
  );
}

/** Two X positions on side `dir` of the pointer, the one nearer the pointer. */
const innerOf = (dir: -1 | 1, a: number, b: number): number => (dir < 0 ? Math.max(a, b) : Math.min(a, b));

/**
 * THE INWARD PUSH: each side of the chain walked from its outer end in to the pointer, over the columns as the walk
 * placed them (`placedXMm`). A column whose own spread points toward the pointer asks to stand at its X with no spread
 * of its own (`unspreadXMm`) plus that spread (the walk held it at the column before it); a column the one outside it
 * moved inward is pushed clear of it as it will stand, Column Gap after the clearance less what the outer one's own
 * spread has used of it (`gapLeftMm`), as the walk outward does; a column the one outside it did not move stays. An extended column Edge Meet places (`metPlaced`, the welled engine) rides its parent, so a linked one's
 * move inward is asked of the parent, and it rides the parent's push. An unlinked extended column's spread inward is its
 * own, met or in plan (the walk makes it), asked of no one. Returns each column the push moved at its new X, undefined when none.
 */
function inwardPushXMm(
  columnIdentity: Record<string, ColumnIdentity>,
  clearanceColumns: Record<string, ColumnClearanceColumn>,
  columnGapMm: number,
  metPlaced: boolean,
  tips: TipSpreadWalk,
  placedXMm: Readonly<Record<string, number>>,
  unspreadXMm: Readonly<Record<string, number>>,
): Record<string, number> | undefined {
  const pointerKey = Object.keys(columnIdentity).find((k) => columnIdentity[k].anatomicalCol === 'po');
  if (pointerKey === undefined) return undefined;
  const pushed: Record<string, number> = {};
  const at = (key: string): number => pushed[key] ?? placedXMm[key] ?? 0;
  const rides = (key: string): boolean => metPlaced &&extendedColumnN(columnIdentity[key].anatomicalCol) > 0;
  for (const dir of [-1, 1] as const) {
    const chain = [pointerKey, ...orderedChain(columnIdentity, dir)];
    // Walking in: the column just placed outside, whether it moved inward, and the X a riding column asks of its parent.
    let outerKey: string | undefined;
    let outerMoved = false;
    let riderAskMm: number | undefined;
    for (let i = chain.length - 1; i >= 0; i--) {
      const key = chain[i];
      const placed = at(key);
      const spreadMm = tips.spreadMm[key] ?? 0;
      const ownInward = key !== pointerKey && -dir * spreadMm > 0 && !tips.unlinked.has(key);
      let wishMm = ownInward ? innerOf(dir, placed, (unspreadXMm[key] ?? 0) + spreadMm) : placed;
      if (riderAskMm !== undefined) wishMm = innerOf(dir, wishMm, riderAskMm);
      riderAskMm = undefined;
      let xMm = wishMm;
      const columnO = outerKey !== undefined ? clearanceColumns[outerKey] : undefined;
      const columnI = clearanceColumns[key];
      if (outerMoved && outerKey !== undefined && columnO !== undefined && columnI !== undefined && !rides(key)) {
        const xOMm = at(outerKey);
        // The outer column's own spread inward has used up the gap first (`gapLeftMm`): only its rest pushes.
        const gapMm = gapLeftMm(columnIdentity, tips, outerKey, dir, columnGapMm);
        const floorPitchMm = Math.max(0, dir * (xOMm - wishMm) - gapMm);
        const solve = solveColumnPairPitchMm(columnO, columnI, -dir as -1 | 1, xOMm, {}, floorPitchMm);
        xMm = xOMm - dir * (Math.max(floorPitchMm, solve.pitchMm) + gapMm);
      }
      const moved = Math.abs(xMm - placed) > 1e-9;
      if (rides(key)) {
        // A riding column's move inward is its parent's to make: the parent asked as far in.
        const parent = chain[i - 1];
        if (moved && parent !== undefined) riderAskMm = at(parent) + (xMm - placed);
        outerKey = undefined;
        outerMoved = false;
        continue;
      }
      if (moved) pushed[key] = xMm;
      outerKey = key;
      outerMoved = moved;
    }
    // Each riding column rides its parent's push, outward from the pointer.
    for (let i = 1; i < chain.length; i++) {
      const key = chain[i];
      if (!rides(key)) continue;
      const parent = chain[i - 1];
      const shiftMm = at(parent) - (placedXMm[parent] ?? 0);
      if (shiftMm !== 0) pushed[key] = (placedXMm[key] ?? 0) + shiftMm;
    }
  }
  return Object.keys(pushed).length > 0 ? pushed : undefined;
}

/**
 * One extended column placed by Edge Meet (`boardWellPose.extended.ts`), in the clearance model's frame, before the
 * walk: column B's keys posed as its finger's column at `baseXMm`, then moved, against column A (its neighbour, as
 * placed; `parentAt` its rows). Returns each key's move and its reading before the walk, and the pose of a row B
 * carries no key in (`virtual`, for a column placed beyond it).
 *
 * Each key meets its row's parent (`parentAt` at its row distance: the parent column's key in that row, or its curve
 * continued), `edgeMeetRowPose`, its turn the least at which the two keys' bodies stop meeting
 * (`keySeparationAgainst`) less B's own figure (`trimRad`), never past its side's roll cap (`rollCapRad`), slid out in plan where it stands under the
 * meet, slid along the meeting edge by B's step back against A's, and further, away from B's home row, as far as B's
 * own rows need to clear each other. B's rows carry its finger's arc, as its parent's do. An unlinked column with a
 * setback or height of its own (`ColumnClearanceColumn.ownShift`) is met as it stands without them, and returns them
 * as its `shift`, which the walk lays on the whole column before its slide. An unlinked column with a splay of its own
 * returns its difference from its finger's (`ownSplayRad`), which the walk turns the shifted column by, also before
 * the slide, so the slide clears the column as it will stand. The parent's own splay reaches it through the parent's
 * rows, which it meets as placed.
 */
function placeExtendedColumn(args: {
  cap: CapTop;
  dir: -1 | 1;
  /** B's own figure under the meet's least turn, and its side's roll cap from the hand's plane, radians. */
  trimRad: number;
  rollCapRad: number;
  columnA: ColumnClearanceColumn;
  parentAt: RowPoseAt;
  columnB: ColumnClearanceColumn;
  baseXMm: number;
}): {
  turns: Record<string, ExtendedColumnTurn>;
  readings: Record<string, Omit<ExtendedMeetReading, 'parentKeyId' | 'walkSlideMm' | 'planGapAfterMm'>>;
  virtual: (rowDistanceMm: number) => WellPose;
  /** Edge Meet: an unlinked column's own setback and height (`ColumnClearanceColumn.ownShift`), the whole column's
   * shift along board Y and up before the walk's slide; absent: none. */
  shift?: { alongMm: number; upMm: number };
  /** Edge Meet: an unlinked column's own splay past its finger's (`ColumnClearanceColumn.ownSplayRad`), the whole
   * column's turn about its home key after the shift, before the walk's slide; absent: none. */
  ownSplayRad?: number;
} {
  const { cap, dir, trimRad, rollCapRad, columnA, parentAt, columnB, baseXMm } = args;
  const turns: Record<string, ExtendedColumnTurn> = {};
  const readings: ReturnType<typeof placeExtendedColumn>['readings'] = {};
  // Per row. An unlinked column with a setback or height of its own (`ColumnClearanceColumn.ownShift`) is met as it
  // stands without them; the walk then shifts it by them (`shift`). The turn about the knuckle a setback makes on any
  // other column is not laid on it here: the shift stands in its place, so the setback reaches neither the step back
  // nor the meet's turn.
  const own = columnB.ownShift;
  const meetColumn = own?.column ?? columnB;
  // The step back slides the key along the meeting edge.
  const stepBackMm = meetColumn.home.yMm - columnA.home.yMm;
  const separationsOf = new Map<number, (pose: WellPose) => number>();
  const meet = (rd: number, edgeSlideMm = 0): ReturnType<typeof edgeMeetRowPose> => {
    const parent = parentAt(rd).pose;
    let separationAt = separationsOf.get(rd);
    if (separationAt === undefined) {
      separationAt = keySeparationAgainst(columnA, parent);
      separationsOf.set(rd, separationAt);
    }
    return edgeMeetRowPose({
      parent, outward: dir, cap, gapMm: EDGE_MEET_GAP_MM, alongMm: stepBackMm + edgeSlideMm, trimRad, rollCapRad,
      separationAt,
    });
  };
  // Each key turns by its own row's meet, so two of B's rows do not stand as their parents do: the row walk of B,
  // outward from its home row, slides a key further along its meeting edge (the meet holds anywhere on it), away from
  // home, until it passes the collisions bar's test (`rowPairDeficitAgainst`) against every row of B placed before it on
  // its side, home included. A rider (a user-added key) slides the same way, so a key added a pitch past the column's
  // last row stands clear of the rows before it.
  const placedRows: { rd: number; key: PosedKey }[] = [];
  // The board's keys go first, so a rider slides against them and the riders before it and moves none of them.
  const ordered = [...columnB.keys].sort(
    (a, b) => Number(Boolean(a.rider)) - Number(Boolean(b.rider)) || Math.abs(a.rowDistanceMm) - Math.abs(b.rowDistanceMm),
  );
  for (const key of ordered) {
    const rd = key.rowDistanceMm;
    const before = placedRows.filter((p) => Math.abs(p.rd) < Math.abs(rd) - 1e-6 && p.rd * rd >= 0).map((p) => p.key);
    const sign = rd >= 0 ? 1 : -1;
    // Each slide's meet is solved once: the search reads it, and the slide it settles on is placed from it.
    const slides = new Map<number, ReturnType<typeof edgeMeetRowPose>>();
    const slid = (edgeSlideMm: number): ReturnType<typeof edgeMeetRowPose> => {
      let m = slides.get(edgeSlideMm);
      if (m === undefined) { m = meet(rd, sign * edgeSlideMm); slides.set(edgeSlideMm, m); }
      return m;
    };
    const deficitOf = before.length > 0 ? rowPairDeficitAgainst(columnB, before) : undefined;
    const edge = deficitOf ? leastEdgeSlideMm((v) => deficitOf({ keyId: key.keyId, pose: slid(v).pose })) : { slideMm: 0 };
    const edgeSlideMm = edge.slideMm;
    const m = slid(edgeSlideMm);
    placedRows.push({ rd, key: { keyId: key.keyId, pose: m.pose } });
    turns[key.keyId] = turnBetween(columnKeyPose(columnB, key, baseXMm), m.pose);
    // A search that ran out is named where the key, as placed, still reads short at the check's 0.1 mm: its overlap of
    // its row's parent (the meet), or its shortfall against the rows before it (the slide along the edge).
    const parent = parentAt(rd).pose;
    const meetShort = m.limit !== undefined && deficitReadsShort(-keysSeparationMm(columnA, parent, m.pose));
    const limit = meetShort ? m.limit! : edge.shortMm !== undefined && deficitReadsShort(edge.shortMm) ? 'edgeSlide' : null;
    readings[key.keyId] = {
      ...meetReading(parent, m.pose, dir, cap), meetTurnDeg: m.meetRad / DEG2RAD, edgeSlideMm, limit,
    };
  }
  return {
    turns, readings, virtual: (rd) => meet(rd).pose, ...(own ? { shift: { alongMm: own.alongMm, upMm: own.upMm } } : {}),
    ...(columnB.ownSplayRad !== undefined ? { ownSplayRad: columnB.ownSplayRad } : {}),
  };
}

/** The furthest Edge Meet's row walk slides a key along its meeting edge, mm. */
const EDGE_SLIDE_LIMIT_MM = 16;

/** The least slide from 0 at which `deficitAt` is at or under 0: 0 when it already is, else a doubling probe to a
 * bracket, then bisection to `PLACEMENT_TOLERANCE_MM`, its clear end returned. Each slide solves the key's turn again,
 * so the slide is no rigid move and is halved, not jumped. Where no slide up to `EDGE_SLIDE_LIMIT_MM` clears, the
 * limit, with the deficit still standing there (`shortMm`). */
function leastEdgeSlideMm(deficitAt: (slideMm: number) => number): { slideMm: number; shortMm?: number } {
  if (deficitAt(0) <= 0) return { slideMm: 0 };
  let lo = 0;
  let hi = -1;
  for (const probe of [0.5, 1, 2, 4, 8, EDGE_SLIDE_LIMIT_MM]) {
    const deficitMm = deficitAt(probe);
    if (deficitMm <= 0) { hi = probe; break; }
    if (probe === EDGE_SLIDE_LIMIT_MM) return { slideMm: EDGE_SLIDE_LIMIT_MM, shortMm: deficitMm };
    lo = probe;
  }
  while (hi - lo > PLACEMENT_TOLERANCE_MM) {
    const mid = (lo + hi) / 2;
    if (deficitAt(mid) <= 0) hi = mid;
    else lo = mid;
  }
  return { slideMm: hi };
}
