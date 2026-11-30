/**
 * Thumb-cluster placement for `boardWellPose`: the rows of a cluster and where
 * the cluster goes.
 *
 * On an assigned loaded board the cluster is a FIXED SHAPE moved as one piece
 * (`boardWellPose.thumbShape.ts`). This file gives only where it goes,
 * `resolveThumbClusterAnchor`: the primary key's pose on the resting thumb
 * tip, with the cluster's tilt about the primary's tangent. Every other key
 * follows rigidly from the shape; no key is laid along the path, widened or
 * stepped. The whole-cluster drop and -Y push
 * (`boardWellPose.thumbClearance.ts`) then move the cluster as a unit, and the
 * user's cluster move turns it about the primary, last. The sweep-path
 * suggestion (`boardWellPose.thumbSuggest.ts`) lays the cluster out from the
 * same anchor. A hand with no primary has its cluster on the half's origin
 * (`resolvePosedThumbOrigin`), turned by the same tilt.
 *
 * The anchor, in LEFT-hand space (a right half is mirrored in, solved, and
 * reflected back out): the PRIMARY key's centre is its HOME against the
 * pointer home key as the pose places it, tip offsets and push included: back
 * and across by the hand (`ThumbClusterPlacement.home`), high by the matrix's
 * depth (`thumbHomeRiseMm`). The cluster goes there as one rigid piece: its
 * heading stays the board's own and the cluster's tilt turns the keys only. No hand
 * difference is laid on after; the pose's push along the thumb's line (`pushThumbClusterAlong`)
 * moves the cluster only where it would strike the matrix.
 *
 * THE ORDER (when a thumb key is added, nothing moves): the cluster is placed
 * from the BOARD'S OWN thumb keys only (`resolvePosedThumbAnchor`).
 *
 * What is NOT applied: an FK origin's difference from Medium (an FK hand takes
 * the reference itself), `yawDeg` as a whole-cluster yaw, and the tip path's
 * own height change (`ThumbTipHalfPath.zMm`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type {
  RiderPose, ThumbAnchorInput, ThumbArcFrame, ThumbClusterMember, ThumbRowAssignment,
} from './boardWellPose.types';
import { resolveThumbSweepFrame } from './boardWellPose.thumbArc';
import type { WellPose } from '../../../types/keyboardTypes.poseStages';
import { reflectPose } from './boardWellPose.reflect';

/**
 * Two thumb switches belong to different rows once their separation ACROSS
 * the row direction exceeds this. Half the 19.05mm native key pitch: within
 * one row the cross-row spread is the cluster's own arc sag (3.3mm on
 * lily58-pro's four-key row, 3.5mm on pinky4's), and the nearest real second
 * row sits a full pitch away (21.4mm on pinky4), so any threshold between
 * those two separates them -- the midpoint is the least arbitrary choice. A ring is held to the same width about its
 * circle (`boardWellPose.thumbRing.ts`).
 */
export const THUMB_ROW_SPLIT_MM = 19.05 / 2;

/** The first thumb row step's rise, in mm (in the 6-8mm band): the nominal the Thumb Row Step control marks and
 * the store starts `thumbRowStepMm` at. The pose steps by the store's value. */
export const THUMB_ROW_STEP_MM_DEFAULT = 7;

/** The cluster's tilt, degrees off vertical (how far the thumb keys lean across the row toward the palm): its slider
 * range 0 to 35, 0.5 deg steps, declared 6. The board's own value is `ThumbBoardAdjustments.clusterTiltDeg`. */
export const THUMB_CLUSTER_TILT_RANGE: Readonly<{ minDeg: number; maxDeg: number; defaultDeg: number }> = {
  minDeg: 0, maxDeg: 35, defaultDeg: 6,
};

/**
 * The primary's height against the pointer home key, read off the matrix's depth at Large's scale: the hand-set
 * placements of two boards under Large, the tent out. A small matrix rests the hand (rot, 38.1 mm deep: the primary 10.9 mm under
 * the pointer home); a big one reaches (astvaldr, 102.75 mm deep: 1.8 mm over). A line between them, held at its ends.
 */
const THUMB_HOME_RISE_LINE = {
  shallow: { depthMm: 38.1, riseMm: -10.9 },
  deep: { depthMm: 102.75, riseMm: 1.8 },
} as const;

/**
 * The primary's height against the posed pointer home key, mm (positive up), for a matrix `matrixDepthMm` deep (its
 * keys nearest row to farthest by flat Y, `matrixDepthOf`) and a hand `handScale` the size of Large's (this hand's
 * home setback over Large's): the depth read at Large's scale (`matrixDepthMm / handScale`) on `THUMB_HOME_RISE_LINE`,
 * the figure scaled back by `handScale`.
 */
export function thumbHomeRiseMm(matrixDepthMm: number, handScale: number): number {
  const { shallow, deep } = THUMB_HOME_RISE_LINE;
  const t = Math.min(1, Math.max(0, (matrixDepthMm / handScale - shallow.depthMm) / (deep.depthMm - shallow.depthMm)));
  return handScale * (shallow.riseMm + t * (deep.riseMm - shallow.riseMm));
}

/**
 * Principal in-plane direction of a set of thumb switches -- the row axis.
 *
 * Plain 2x2 PCA (the covariance matrix's dominant eigenvector, in closed
 * form): a thumb row is a handful of switches strung out along one direction,
 * which is exactly the direction of greatest variance. Returned as a unit
 * vector; `[1, 0]` for a degenerate (single-point or radially symmetric) set,
 * which is the board-X axis and therefore the right answer for the one case
 * that reaches it -- a cluster whose members all sit at one point cannot have
 * a meaningful row axis and must not produce a NaN one.
 */
function principalDirection(points: ReadonlyArray<{ x: number; y: number }>): [number, number] {
  if (points.length < 2) return [1, 0];
  const meanX = points.reduce((s, p) => s + p.x, 0) / points.length;
  const meanY = points.reduce((s, p) => s + p.y, 0) / points.length;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of points) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  const trace = sxx + syy;
  if (trace < 1e-9) return [1, 0];
  // Dominant eigenvalue of [[sxx, sxy], [sxy, syy]].
  const diff = sxx - syy;
  const root = Math.sqrt(diff * diff + 4 * sxy * sxy);
  const lambda = (trace + root) / 2;
  // Eigenvector: either (sxy, lambda - sxx) or (lambda - syy, sxy); pick the
  // one with the larger magnitude so a near-axis-aligned set stays stable.
  const a: [number, number] = [sxy, lambda - sxx];
  const b: [number, number] = [lambda - syy, sxy];
  const lenA = Math.hypot(a[0], a[1]);
  const lenB = Math.hypot(b[0], b[1]);
  const best = lenA >= lenB ? a : b;
  const len = Math.max(lenA, lenB);
  if (len < 1e-9) return [1, 0];
  return [best[0] / len, best[1] / len];
}

/** Single-link clustering of a sorted 1D coordinate: a gap wider than
 * `THUMB_ROW_SPLIT_MM` starts a new group. */
function groupByGap(sorted: ReadonlyArray<{ keyId: string; coord: number }>): string[][] {
  const groups: string[][] = [];
  let current: string[] = [];
  let previous = Number.NaN;
  for (const entry of sorted) {
    if (current.length > 0 && entry.coord - previous > THUMB_ROW_SPLIT_MM) {
      groups.push(current);
      current = [];
    }
    current.push(entry.keyId);
    previous = entry.coord;
  }
  if (current.length > 0) groups.push(current);
  return groups;
}

/** The cluster grouped into rows across the axis `dir` (single-link, a gap
 * wider than `THUMB_ROW_SPLIT_MM` starts a row), and the widest row's own
 * spread across that axis, mm. */
function rowsAlong(
  members: ReadonlyArray<{ keyId: string; x: number; y: number }>, dir: [number, number],
): { rows: string[][]; widestMm: number } {
  const normal: [number, number] = [-dir[1], dir[0]];
  const projected = members
    .map((m) => ({ keyId: m.keyId, coord: m.x * normal[0] + m.y * normal[1] }))
    .sort((a, b) => a.coord - b.coord);
  const coordOf = new Map(projected.map((p) => [p.keyId, p.coord]));
  const rows = groupByGap(projected);
  let widestMm = 0;
  for (const row of rows) {
    const coords = row.map((id) => coordOf.get(id)!);
    widestMm = Math.max(widestMm, Math.max(...coords) - Math.min(...coords));
  }
  return { rows, widestMm };
}

/**
 * The row axis the cluster is read along. Candidates are the whole
 * cluster's principal direction (tried first, so it wins an exact tie) and the
 * direction between every two members. Admissible: every row the axis groups
 * is straight (`widestMm <= THUMB_ROW_SPLIT_MM`). Best: the fewest rows, then
 * the narrowest widest row. With no admissible candidate (a cluster with no
 * straight reading at all) the principal direction stands.
 */
function straightestRowAxis(members: ReadonlyArray<{ keyId: string; x: number; y: number }>): [number, number] {
  const principal = principalDirection(members);
  const candidates: Array<[number, number]> = [principal];
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const dx = members[j].x - members[i].x;
      const dy = members[j].y - members[i].y;
      const len = Math.hypot(dx, dy);
      if (len > 1e-6) candidates.push([dx / len, dy / len]);
    }
  }
  let best: { dir: [number, number]; rows: number; widestMm: number } | undefined;
  for (const dir of candidates) {
    const { rows, widestMm } = rowsAlong(members, dir);
    if (widestMm > THUMB_ROW_SPLIT_MM) continue;
    if (!best || rows.length < best.rows || (rows.length === best.rows && widestMm < best.widestMm - 1e-9)) {
      best = { dir, rows: rows.length, widestMm };
    }
  }
  return best?.dir ?? principal;
}

/**
 * Split a cluster into rows and number its members T1..Tn (the intake
 * standard's "Thumb order").
 *
 * Rows are found ACROSS the row axis, never by raw Y: pinky4's bottom row
 * runs 15.7mm downhill in Y across its four keys while its upper key sits
 * only 6.8mm above the nearest of them, so any Y-only grouping puts them in
 * the wrong rows. Projected onto the axis perpendicular to the row direction
 * the same four keys span 3.5mm and the upper key is 21.4mm away, which is
 * unambiguous.
 *
 * `T1` is the INNERMOST switch of the lowest row -- the member of the
 * lowest-Y row nearest the board centre, which on both shipped boards is also
 * that row's own lowest-Y member -- and the count runs OUTWARD across that
 * row, then steps up to the next row and repeats. Every coordinate here is in
 * LEFT-hand space (callers mirror a right half in before calling), so
 * "innermost" is uniformly the greatest x and "outward" is
 * uniformly descending x, and each side is still numbered from its own
 * innermost switch rather than by mirroring the other: on the left the
 * greatest x, on the right the least x, as the intake standard's "Thumb
 * order" states.
 */
export function resolveThumbRows(
  members: ReadonlyArray<ThumbClusterMember>,
): ThumbRowAssignment {
  const byKeyId = new Map<string, { thumbIndex: number; rowIndex: number }>();
  if (members.length === 0) {
    return { byKeyId, rows: [], rowDirection: [1, 0], rowNormal: [0, 1] };
  }

  // Row axis: the straightest reading of the cluster, then
  // re-derived from the largest row once the rows are known. A candidate
  // axis is the whole cluster's principal direction or the direction between
  // any two members; it is admissible only when every row it groups is
  // STRAIGHT -- no wider than `THUMB_ROW_SPLIT_MM` across the axis -- and the
  // admissible axis with the fewest rows wins (ties: the smallest widest
  // row). The whole set's principal direction alone would merge one key a
  // pitch above or below the END of a straight row into that row (the lone
  // key tilts the axis just enough for the chain to reach it). A key one row
  // step off the row is a row of its own, whichever key it stands over, so a
  // row-up and a row-down seat exist.
  const positionOf = new Map(members.map((m) => [m.keyId, m]));
  const largestOf = (r: string[][]): string[] =>
    r.reduce((best, row) => (row.length > best.length ? row : best), r[0]);
  let dir = straightestRowAxis(members);
  const first = rowsAlong(members, dir);
  let rows = first.rows;
  if (largestOf(rows).length >= 2) {
    dir = principalDirection(largestOf(rows).map((id) => positionOf.get(id)!));
    const refined = rowsAlong(members, dir);
    // The refinement may only straighten the reading, never merge a row
    // back into another.
    if (refined.widestMm <= THUMB_ROW_SPLIT_MM || first.widestMm > THUMB_ROW_SPLIT_MM) {
      rows = refined.rows;
      if (largestOf(rows).length >= 2) {
        dir = principalDirection(largestOf(rows).map((id) => positionOf.get(id)!));
      }
    }
  }

  // Order rows bottom-up by their own mean Y (lowest = the "lowest row"), and
  // orient the normal so it points from the lowest row toward the ones above.
  const rowStats = rows.map((row) => {
    const points = row.map((id) => positionOf.get(id)!);
    return {
      keyIds: row,
      meanX: points.reduce((s, p) => s + p.x, 0) / points.length,
      meanY: points.reduce((s, p) => s + p.y, 0) / points.length,
    };
  });
  rowStats.sort((a, b) => a.meanY - b.meanY);
  let normal: [number, number] = [-dir[1], dir[0]];
  if (rowStats.length > 1) {
    const spread =
      (rowStats[rowStats.length - 1].meanX - rowStats[0].meanX) * normal[0]
      + (rowStats[rowStats.length - 1].meanY - rowStats[0].meanY) * normal[1];
    if (spread < 0) {
      normal = [-normal[0], -normal[1]];
      dir = [-dir[0], -dir[1]];
    }
  }

  let thumbIndex = 1;
  const orderedRows: string[][] = [];
  for (let rowIndex = 0; rowIndex < rowStats.length; rowIndex++) {
    // Innermost first, then outward: descending x in left-hand space.
    const ordered = [...rowStats[rowIndex].keyIds].sort(
      (a, b) => positionOf.get(b)!.x - positionOf.get(a)!.x,
    );
    orderedRows.push(ordered);
    for (const keyId of ordered) {
      byKeyId.set(keyId, { thumbIndex, rowIndex });
      thumbIndex++;
    }
  }
  return { byKeyId, rows: orderedRows, rowDirection: dir, rowNormal: normal };
}

/**
 * The rows of an assigned cluster, as marked in Assign -- no row is grouped from geometry. `members` arrive in the assigned order (T1 first), in LEFT-hand space. The rows
 * are read in the table's order, never the order the file stores them in: from the user (their mean Y, nearest
 * first). The row axis is the principal direction of the largest row, of rows that size the primary's
 * (`primaryKeyId`), else the one nearest the user (or, when every row is one key, the perpendicular of
 * the line through the rows); the rows are ordered bottom-up by their mean Y and the normal points
 * from the lowest row toward the others, as `resolveThumbRows` does. An add puts its thumb key in the row its cell
 * names (`keyboardStore.offPcbSwitches.cells.ts`). A member in no row (a user-added thumb the assignment shown does not
 * list), the keys taken in order, joins the row it stands in across the row axis: the row whose keys stand nearest it
 * across the axis, within `THUMB_ROW_SPLIT_MM`, or is a row of its own. A cluster with no
 * marked row at all (only user-added thumbs) is read by `resolveThumbRows`.
 */
export function thumbRowsFromAssignment(
  members: ReadonlyArray<ThumbClusterMember>, assignedRows: ReadonlyArray<ReadonlyArray<string>>,
  primaryKeyId: string | undefined,
): ThumbRowAssignment {
  const positionOf = new Map(members.map((m) => [m.keyId, m]));
  const pointsOf = (row: ReadonlyArray<string>) => row.map((id) => positionOf.get(id)!);
  const meanOf = (row: ReadonlyArray<string>) => {
    const points = pointsOf(row);
    return {
      x: points.reduce((s, p) => s + p.x, 0) / points.length,
      y: points.reduce((s, p) => s + p.y, 0) / points.length,
    };
  };
  const rows = assignedRows.map((row) => row.filter((id) => positionOf.has(id))).filter((row) => row.length > 0)
    .sort((a, b) => meanOf(a).y - meanOf(b).y);
  if (rows.length === 0) return resolveThumbRows(members);
  const isPrimaryRow = (row: ReadonlyArray<string>) => primaryKeyId !== undefined && row.includes(primaryKeyId);
  const largest = rows.reduce((best, row) => (
    row.length > best.length || (row.length === best.length && isPrimaryRow(row) && !isPrimaryRow(best)) ? row : best
  ), rows[0]);
  let dir: [number, number];
  if (largest.length >= 2) {
    dir = principalDirection(pointsOf(largest));
  } else if (rows.length >= 2) {
    const across = principalDirection(rows.map(meanOf));
    dir = [-across[1], across[0]];
  } else {
    dir = [1, 0];
  }
  let normal: [number, number] = [-dir[1], dir[0]];

  // A user-added thumb joins the row it stands in across the row axis, or starts a row of its own: a new row takes
  // its own step (`stepThumbRows`).
  const across = (p: { x: number; y: number }) => p.x * normal[0] + p.y * normal[1];
  const rowAcross = (row: ReadonlyArray<string>) => row.reduce((sum, id) => sum + across(positionOf.get(id)!), 0) / row.length;
  const inRow = new Set(rows.flat());
  for (const m of members) {
    if (inRow.has(m.keyId)) continue;
    let best = -1;
    let bestMm = THUMB_ROW_SPLIT_MM;
    rows.forEach((row, i) => {
      const d = Math.abs(rowAcross(row) - across(m));
      if (d <= bestMm) { bestMm = d; best = i; }
    });
    if (best < 0) rows.push([m.keyId]);
    else rows[best] = [...rows[best], m.keyId];
    inRow.add(m.keyId);
  }

  const ordered = rows.map((row) => ({ row, mean: meanOf(row) })).sort((a, b) => a.mean.y - b.mean.y);
  if (ordered.length > 1) {
    const first = ordered[0].mean;
    const last = ordered[ordered.length - 1].mean;
    if ((last.x - first.x) * normal[0] + (last.y - first.y) * normal[1] < 0) {
      normal = [-normal[0], -normal[1]];
      dir = [-dir[0], -dir[1]];
    }
  }
  const memberOrder = new Map(members.map((m, i) => [m.keyId, i]));
  const orderedRows = ordered.map(({ row }) => [...row].sort((a, b) => memberOrder.get(a)! - memberOrder.get(b)!));
  const rowIndexOf = new Map<string, number>();
  orderedRows.forEach((row, rowIndex) => row.forEach((id) => rowIndexOf.set(id, rowIndex)));
  const byKeyId = new Map<string, { thumbIndex: number; rowIndex: number }>();
  members.forEach((m, i) => byKeyId.set(m.keyId, { thumbIndex: i + 1, rowIndex: rowIndexOf.get(m.keyId)! }));
  return { byKeyId, rows: orderedRows, rowDirection: dir, rowNormal: normal };
}

/**
 * A welled cluster's rows step like bleachers. The rows (`rows`, the
 * cluster's own grouping) are ordered by their placed mean board Y in `posesToOrder` (the cluster with no per-key move,
 * so a user's move never reorders them), each row read at the keys that ride no other (`RiderPose`), a row of riders
 * alone at its riders' own places: the row nearest the user is the lowest, each row further from the user one
 * `stepMm` higher. The primary's row keeps its height (with no primary, `primaryKeyId` undefined, the row nearest the
 * user); rows nearer the user sit a step a row below it, rows further a
 * step a row above, so a row added above or below the cluster takes its step and the rows there keep theirs. A rise
 * in board Z only: every key keeps its orientation (the cluster's tilt, no lean). Each map in `poseMaps` gets the same
 * rise; a key in no row is left as it is. `stepMm` 0 returns the maps as they are. A ring hand's rows (`ringRows`,
 * ordered from the user as its table reads them, `ringRowsFromUser`) rise in that order instead, the outermost ring
 * lowest, so the rows rise toward the ring's centre.
 * An add never moves the keys that are there: in the map of `posesToOrder`, the cluster with no per-key move that the
 * clearance solve reads, a key the user added stands on the key it rides, at that key's height, so it never pushes the
 * cluster.
 */
export function stepThumbRows(
  poseMaps: ReadonlyArray<Map<string, WellPose>>, posesToOrder: ReadonlyMap<string, WellPose>,
  rows: ReadonlyArray<ReadonlyArray<string>>, primaryKeyId: string | undefined, stepMm: number,
  ringRows?: ReadonlyArray<ReadonlyArray<string>>,
): Map<string, WellPose>[] {
  const orderPoses = new Map(posesToOrder);
  // The key each rider stands on in `orderPoses`: the end of its chain of rides.
  const standsOn = new Map<string, string>();
  for (const [id, pose] of posesToOrder) {
    const anchor = (pose as RiderPose).ridesKeyId;
    const anchorPose = anchor === undefined ? undefined : orderPoses.get(anchor);
    if (anchor === undefined || !anchorPose) continue;
    orderPoses.set(id, anchorPose);
    standsOn.set(id, standsOn.get(anchor) ?? anchor);
  }
  const maps = poseMaps.map((m) => (m === posesToOrder ? orderPoses : m));
  const placed = rows.map((row) => row.filter((id) => posesToOrder.has(id))).filter((row) => row.length > 0);
  const primaryRow = primaryKeyId === undefined ? placed[0] : placed.find((row) => row.includes(primaryKeyId));
  if (stepMm === 0 || placed.length < 2 || !primaryRow) return maps.map((m) => new Map(m));
  const meanY = (row: ReadonlyArray<string>) => {
    const fixed = row.filter((id) => !standsOn.has(id));
    const read = fixed.length > 0 ? fixed : row;
    return read.reduce((sum, id) => sum + posesToOrder.get(id)!.position[1], 0) / read.length;
  };
  const ordered = ringRows
    ? ringRows.map((row) => row.filter((id) => posesToOrder.has(id))).filter((row) => row.length > 0)
    : [...placed].sort((a, b) => meanY(a) - meanY(b));
  const primaryIndex = primaryKeyId === undefined ? 0 : ordered.findIndex((row) => row.includes(primaryKeyId));
  const riseOf = new Map<string, number>();
  ordered.forEach((row, i) => row.forEach((id) => riseOf.set(id, (i - primaryIndex) * stepMm)));
  return maps.map((m) => new Map([...m].map(([id, pose]) => {
    const rise = riseOf.get(m === orderPoses ? standsOn.get(id) ?? id : id) ?? 0;
    return [id, rise === 0 ? pose : {
      position: [pose.position[0], pose.position[1], pose.position[2] + rise] as [number, number, number],
      rotation: pose.rotation,
    }];
  })));
}

const DEG2RAD = Math.PI / 180;

/**
 * The cluster's tilt for a row
 * whose in-plane radial (CMC to tip) is `radial`. A rotation by `tiltDeg`
 * about the row's tangent, ACROSS the row toward the palm: key-up goes to
 * `cos t * z - sin t * radial`, i.e. the normal is exactly `tiltDeg` off
 * vertical, has no component along the row (pitch 0), and leans back toward
 * the CMC, the palm side of the thumb.
 */
function thumbClusterTiltRotation(radial: readonly [number, number], tiltDeg: number): THREE.Matrix4 {
  // -tangent = (u_y, -u_x): a rotation by +t about it carries z toward -u.
  const axis = new THREE.Vector3(radial[1], -radial[0], 0);
  if (axis.lengthSq() < 1e-18 || tiltDeg === 0) return new THREE.Matrix4();
  return new THREE.Matrix4().makeRotationAxis(axis.normalize(), tiltDeg * DEG2RAD);
}

/** A right half's input mirrored into LEFT-hand space (members' `x` and
 * `rotZ`, the pointer home key's X); any other side as it is. */
export function inLeftSpace<T extends Omit<ThumbAnchorInput, 'primaryKeyId'>>(input: T): T {
  if (input.side !== 'right') return input;
  return {
    ...input,
    side: 'left',
    members: input.members.map((m) => ({ ...m, x: -m.x, rotZRad: -m.rotZRad })),
    pointerHomeKeyX: -input.pointerHomeKeyX,
    pointerHomeMove: [-input.pointerHomeMove[0], input.pointerHomeMove[1], input.pointerHomeMove[2]],
  };
}

/** One half's thumb frame in LEFT-hand space: the resting tip, the rows, the
 * resolved primary, the tip path frame and the cluster's tilt, and the primary's
 * pose on the tip (the cluster anchor). */
export interface ThumbFrame {
  tip: THREE.Vector3;
  rows: ThumbRowAssignment;
  primary: ThumbClusterMember;
  arc: ThumbArcFrame;
  tilt: THREE.Matrix4;
  primaryPose: WellPose;
}

/** The cluster's rows, its tip path frame and its tilt, LEFT-hand space: what the cluster's frame turns by, whichever
 * key is primary (the row axis's tie goes to `rowKeyId`'s row, the stored shape's primary). */
function thumbTiltOf(input: Omit<ThumbAnchorInput, 'primaryKeyId'> & { primaryKeyId?: string }): {
  rows: ThumbRowAssignment; arc: ThumbArcFrame; tilt: THREE.Matrix4;
} {
  const { members } = input;
  const rowKeyId = input.rowKeyId ?? input.primaryKeyId;
  const rows = input.rows ? thumbRowsFromAssignment(members, input.rows, rowKeyId) : resolveThumbRows(members);
  const arc = resolveThumbSweepFrame({ path: input.tipPath, rowDirection: rows.rowDirection });
  return { rows, arc, tilt: thumbClusterTiltRotation(arc.radial, input.clusterTiltDeg) };
}

/**
 * The anchor and the cluster's tilt for one half, LEFT-hand space. The caller
 * owns which key is PRIMARY (`fingerColumnKinematics.thumbAssembly`: the
 * assigned primary). No other key is taken in its place: a primary that is not
 * a member gives no frame (undefined), and the cluster is not placed.
 */
export function thumbFrameOf(input: ThumbAnchorInput): ThumbFrame | undefined {
  const { members } = input;
  const primary = members.find((m) => m.keyId === input.primaryKeyId);
  if (!primary) return undefined;
  const { rows, arc, tilt } = thumbTiltOf(input);
  // The primary's home, against the pointer home key where the pose puts it (`pointerHomeMove`, its tip offset
  // included): across, back and up by the hand's home (`homeOffsetX/Y/Z`).
  const [moveX, moveY, moveZ] = input.pointerHomeMove;
  const tip = new THREE.Vector3(
    input.pointerHomeKeyX + moveX + input.homeOffsetX,
    input.pointerHomeKeyY + moveY + input.homeOffsetY,
    input.pointerHomeKeyZ + moveZ + input.homeOffsetZ,
  );
  // The cluster's tilt about the primary's tangent. The primary's
  // pose is its own heading (authored rotZ) first, the tilt after.
  const euler = new THREE.Euler().setFromRotationMatrix(
    tilt.clone().multiply(new THREE.Matrix4().makeRotationZ(primary.rotZRad)), 'XYZ',
  );
  return {
    tip, rows, primary, arc, tilt,
    primaryPose: { position: [tip.x, tip.y, tip.z], rotation: [euler.x, euler.y, euler.z] },
  };
}

/**
 * Where one half's rigid cluster goes -- the primary
 * key's pose on the resting thumb tip, leaning by the cluster's
 * tilt across the tip path's radial, in the half's own
 * coordinates. The shape's primary frame is put on it
 * (`placeThumbClusterShape`). Undefined for an empty cluster.
 */
function resolveThumbClusterAnchor(
  input: ThumbAnchorInput,
): { primaryKeyId: string; pose: WellPose } | undefined {
  const frame = thumbFrameOf(inLeftSpace(input));
  if (!frame) return undefined;
  return {
    primaryKeyId: frame.primary.keyId,
    pose: input.side === 'right' ? reflectPose(frame.primaryPose) : frame.primaryPose,
  };
}

/**
 * Where one half's rigid cluster goes as the pose places it (`resolveThumbClusterAnchor`), placed from the BOARD'S
 * OWN thumb keys only: a key the user added (`ThumbClusterMember.userAdded`) is taken out before the rows and the tip
 * frame are read, so it never enters the placement; it is then seated beside its anchor on the cluster as it stands
 * (`buildThumbClusterShape` on every member). A cluster of added keys alone is placed from them. Undefined for an
 * empty cluster.
 */
export function resolvePosedThumbAnchor(given: ThumbAnchorInput): { primaryKeyId: string; pose: WellPose } | undefined {
  return resolveThumbClusterAnchor(ownMembersOf(given));
}

/** `given` with the keys the user added taken out of its members, unless the cluster is made of them alone. */
function ownMembersOf<T extends Omit<ThumbAnchorInput, 'primaryKeyId'>>(given: T): T {
  const own = given.members.filter((m) => !m.userAdded);
  return own.length > 0 && own.length < given.members.length ? { ...given, members: own } : given;
}

/**
 * THE ANCHOR OF A HAND WITH NO PRIMARY: the half's origin, the cluster's frame turned by the cluster's tilt alone
 * (`thumbTiltOf`, read from the board's own thumb keys as `resolvePosedThumbAnchor` reads them). A primary's anchor
 * turns its frame by the same tilt, so the cluster on either anchor is the same shape moved rigidly, and the cluster
 * move's offsets, re-solved at the change, hold every key where it stood. A right half's is solved mirrored and
 * reflected back out, as the primary's is.
 */
export function resolvePosedThumbOrigin(given: Omit<ThumbAnchorInput, 'primaryKeyId'>): WellPose {
  const { tilt } = thumbTiltOf(inLeftSpace(ownMembersOf(given)));
  const euler = new THREE.Euler().setFromRotationMatrix(tilt, 'XYZ');
  const pose: WellPose = { position: [0, 0, 0], rotation: [euler.x, euler.y, euler.z] };
  return given.side === 'right' ? reflectPose(pose) : pose;
}
