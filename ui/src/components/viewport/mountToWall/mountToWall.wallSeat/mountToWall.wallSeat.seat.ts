/**
 * mountToWall.wallSeat.seat -- a wall seat on a region, whichever engine's (see `index.ts`): its wall's corners
 * (`wallCornersOf`), the pose it gives (`resolveWallSeat`), a pose read back (`readWallSeat`), the wall a part faces
 * (`wallFacedBy`), a shift on its wall (`shiftOnWall`) and the landing places (`landingPlacesOf`).
 *
 * Pure.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillPartPlanSeat, LykillPartWallSeat } from '@/types/lykillBoard';
import { mirrorPlanSeat, mountPoseOf, seatSpanOf, tiltFields } from '../mountToWall.seat';
import { MOUNT_REACH_MM, type MountHand, type SeatBoxMm, type WallRegion } from '../mountToWall.types';
import { HALF_ORIGIN, anchorPointOf, anchorStampOf, type AnchorMatrix } from '../mountToWall.anchor';
import type { PartWall } from '@/data/peripheralCatalog.part';
import { wrappedDeg } from '@/data/wrappedDeg';
import { insideLoop } from '../../shell/outline2d';
import { WALLS, asLeft, leftOf, turned, type FrameCorners, type P2, type WallName, type WallSpec } from './mountToWall.wallSeat.frame';
import { outlineCornersOf, outlinePlaceOf, outlineReadOf, topEdgeAt } from './mountToWall.wallSeat.outline';
import { onRunOf, ringFrameOf, ringPlaceOf, ringReadOf } from './mountToWall.wallSeat.ring';

/** The landing's search along its wall from the wall's start: its step and its length, mm. */
const LANDING_STEP_MM = 0.5;

const LANDING_SCAN_MM = 400;

/** The landing footprint's wall end is read this far back from the face's place, so the face's own distance into the
 * wall is not taken for the part leaving the region, mm. */
const LANDING_FACE_BACK_MM = 0.5;

/** A place is on a straight stretch of its wall when the wall across the part's width strays no more than this off its
 * face, mm. */
const STRAIGHT_STRAY_MM = 0.4;

/** The corners of the wall `spec` names on `region` read for `hand`, in the wall's frame (`turnedOutline`, the region's
 * outline read as a left half's and turned into it): the keys' (`KeyWallRegion`) or the outline's own; `null` where the
 * region gives the wall none. */
function wallCornersOf(turnedOutline: readonly P2[], region: WallRegion, hand: MountHand, spec: WallSpec): FrameCorners | null {
  if (turnedOutline.length < 3) return null;
  if (region.cornersFrom === 'outline') return outlineCornersOf(turnedOutline, spec.startSign);
  const corners = region.corners[spec.wall];
  return corners ? { corner: turned(leftOf(corners.start, hand), spec.quarterTurns), far: turned(leftOf(corners.far, hand), spec.quarterTurns) } : null;
}

/** The half's anchor a place along `region`'s walls is measured from (see the header): a welled region's
 * (`KeyWallRegion.anchor`), a flat region's own origin. */
export const regionAnchorOf = (region: WallRegion): AnchorMatrix => (region.cornersFrom === 'keys' ? region.anchor : HALF_ORIGIN);

/** The new form's stamp for a seat read on `region` (`LykillPartWallSeat.anchor`): the anchor its place is measured from. */
export const regionAnchorField = (region: WallRegion): Pick<LykillPartWallSeat, 'anchor'> => ({ anchor: anchorStampOf(regionAnchorOf(region)) });

/** The frame x of the half's anchor on the wall `spec` names (see the header): its point read as a left half's, turned
 * into the wall's frame. */
const anchorXOn = (region: WallRegion, hand: MountHand, spec: WallSpec): number =>
  turned(leftOf(anchorPointOf(regionAnchorOf(region)), hand), spec.quarterTurns)[0];

/** How far along the wall `spec` names its start corner stands from the half's anchor, where a place is measured, mm: a
 * place `alongMm` from the anchor stands `alongMm + startShiftOf(...)` from the start corner. */
const startShiftOf = (region: WallRegion, hand: MountHand, spec: WallSpec, corners: FrameCorners): number =>
  spec.startSign * (corners.corner[0] - anchorXOn(region, hand, spec));

/** `seat` (in the new form) measured again from the anchor's point `to` where it was measured from `from` (each in the
 * half's own frame of `hand`'s half), its place on its wall held: the load's re-solve where the computation moved the
 * anchor (`boardSave.partSeatHold.ts`). Its stamp is the caller's to write. */
export function wallSeatReanchored(seat: LykillPartWallSeat, from: P2, to: P2, hand: MountHand): LykillPartWallSeat {
  const spec = WALLS.find((w) => w.wall === seat.wall);
  if (!spec) return seat;
  const xOn = (p: P2): number => turned(leftOf(p, hand), spec.quarterTurns)[0];
  return { ...seat, alongMm: seat.alongMm + spec.startSign * (xOn(to) - xOn(from)) };
}

/** The part's middle in plan (see the header) for its seat point at `point` on a flat yaw, the box `box`. */
function middleOf(point: P2, yawRad: number, box: SeatBoxMm): P2 {
  const back = (box.max[2] - box.min[2]) / 2 - seatSpanOf(box).setbackMm;
  return [point[0] + back * Math.sin(yawRad), point[1] - back * Math.cos(yawRad)];
}

/**
 * The pose a wall seat gives on `region` (the region inside the walls and its corners, the half's own frame) for the
 * part seated by `box`, on `hand`'s half; `null` when the wall or the place does not hold it (see the header).
 */
export function resolveWallSeat(region: WallRegion, seat: LykillPartWallSeat, box: SeatBoxMm, hand: MountHand): LykillPartPlanSeat | null {
  const read = resolveWallSeatOn(region, seat, box, hand);
  return 'pose' in read ? read.pose : null;
}

/** A wall seat resolved (see the header): its pose and how far the wall strays from its face across the part's width
 * (`strayMm`), or the test that refused it with its numbers. */
type WallSeatRead = { pose: LykillPartPlanSeat; strayMm: number } | { refused: string };

/** `resolveWallSeat` read in full (`WallSeatRead`): where the seat does not hold, the test that refused it (the corner,
 * the place off the wall, the slant, the middle outside) with the corners or the frame's extent, the place and the
 * span. */
export function resolveWallSeatOn(region: WallRegion, seat: LykillPartWallSeat, box: SeatBoxMm, hand: MountHand): WallSeatRead {
  const { widthMm, setbackMm } = seatSpanOf(box);
  const spec = WALLS.find((w) => w.wall === seat.wall);
  const leftOutline = asLeft(region.outline, hand);
  const turnedOutline = spec ? leftOutline.map((p) => turned(p, spec.quarterTurns)) : [];
  const corners = spec ? wallCornersOf(turnedOutline, region, hand, spec) : null;
  if (!spec || !corners) {
    return {
      refused: region.cornersFrom === 'keys'
        ? `no corner: the keys give the ${seat.wall} wall no corner on the ${region.outline.length}-point outline`
        : `no corner: the ${region.outline.length}-point outline gives the ${seat.wall} wall no corner in the back third of its depth`,
    };
  }
  const cornerX = corners.corner[0];
  const fromX = anchorXOn(region, hand, spec);
  const placeX = fromX - spec.startSign * seat.alongMm;
  // The numbers a refusal names (the corners or the frame's extent, the place), made only for one.
  const placeAndSpan = `the place at x ${placeX.toFixed(2)} (${seat.alongMm.toFixed(2)} mm along from the anchor at x ${fromX.toFixed(2)}), the span ${widthMm.toFixed(2)} mm`;
  const where = (): string => {
    if (region.cornersFrom === 'keys') return `the corner at x ${cornerX.toFixed(2)}, the far corner at x ${corners.far[0].toFixed(2)}, ${placeAndSpan}`;
    const xs = turnedOutline.map((p) => p[0]);
    return `the corner at x ${cornerX.toFixed(2)}, the frame's extent x ${Math.min(...xs).toFixed(2)} to ${Math.max(...xs).toFixed(2)}, ${placeAndSpan}`;
  };
  const read = region.cornersFrom === 'keys'
    ? ringPlaceOf(ringFrameOf(turnedOutline, spec, corners), placeX, widthMm, seat.gapMm, where)
    : outlinePlaceOf(turnedOutline, placeX, widthMm, seat.gapMm, where);
  if ('refused' in read) return read;
  // A right half's own turn is the left's negated (the half is read as a left one).
  const turnDeg = hand === 'right' ? -seat.turnDeg : seat.turnDeg;
  const yawRad = read.slantRad + (turnDeg * Math.PI) / 180;
  const { end } = read;
  // The seat point: its setback back from the end's point, along the yaw (yaw 0 faces +y).
  const point: P2 = [end[0] + setbackMm * Math.sin(yawRad), end[1] - setbackMm * Math.cos(yawRad)];
  const [x, y] = turned(point, -spec.quarterTurns);
  const [mx, my] = turned(middleOf(point, yawRad, box), -spec.quarterTurns);
  if (!insideLoop(leftOutline, mx, my)) return { refused: `the middle outside: the part's middle at (${mx.toFixed(2)}, ${my.toFixed(2)}) is outside the outline; ${where()}` };
  const asLeftPose: LykillPartPlanSeat = {
    x, y, z: seat.heightMm, yawDeg: wrappedDeg((yawRad * 180) / Math.PI - 90 * spec.quarterTurns),
    ...tiltFields(seat.pitchDeg, hand === 'right' ? -(seat.rollDeg ?? 0) : seat.rollDeg),
  };
  return { pose: hand === 'right' ? mirrorPlanSeat(asLeftPose) : asLeftPose, strayMm: read.strayMm };
}

/** A plan shift `dx`, `dy` (the half's own frame) as it moves a seat on `wall` of `hand`'s half: how far along the wall
 * (`alongMm`, in the sense its place is measured) and how far out of the case, square to the wall's frame (`outMm`). */
export function shiftOnWall(wall: WallName, hand: MountHand, dx: number, dy: number): { alongMm: number; outMm: number } {
  const spec = WALLS.find((w) => w.wall === wall);
  if (!spec) return { alongMm: 0, outMm: 0 };
  const [fx, fy] = turned([hand === 'right' ? -dx : dx, dy], spec.quarterTurns);
  return { alongMm: -spec.startSign * fx, outMm: fy };
}

/** The point of a left-read `pose` where its wall-facing end stands (its seat point pushed along its yaw by `setbackMm`),
 * in the frame of a wall turned by `quarterTurns`. */
function endPointIn(pose: LykillPartPlanSeat, setbackMm: number, quarterTurns: number): P2 {
  const yawRad = ((pose.yawDeg + 90 * quarterTurns) * Math.PI) / 180;
  const [px, py] = turned([pose.x, pose.y], quarterTurns);
  return [px - setbackMm * Math.sin(yawRad), py + setbackMm * Math.cos(yawRad)];
}

/**
 * A pose read against its nearest wall on `region` (as `resolveWallSeat` takes them), or against `only` where it is
 * named: the wall seat that resolves back to the pose, in the new form (its place measured from the half's anchor, the
 * anchor stamped on it); `null` when no wall (or not `only`) holds it.
 */
export function readWallSeat(
  region: WallRegion, pose: LykillPartPlanSeat, box: SeatBoxMm, hand: MountHand, only: WallName | null = null,
): LykillPartWallSeat | null {
  const { widthMm, setbackMm } = seatSpanOf(box);
  const left = hand === 'right' ? mirrorPlanSeat(pose) : pose;
  const leftOutline = asLeft(region.outline, hand);
  const [mx, my] = middleOf([left.x, left.y], (left.yawDeg * Math.PI) / 180, box);
  if (!insideLoop(leftOutline, mx, my)) return null;
  let best: LykillPartWallSeat | null = null;
  for (const spec of WALLS) {
    if (only !== null && spec.wall !== only) continue;
    const turnedOutline = leftOutline.map((p) => turned(p, spec.quarterTurns));
    const corners = wallCornersOf(turnedOutline, region, hand, spec);
    if (!corners) continue;
    const yawRad = ((left.yawDeg + 90 * spec.quarterTurns) * Math.PI) / 180;
    const end = endPointIn(left, setbackMm, spec.quarterTurns);
    const at = region.cornersFrom === 'keys' ? ringReadOf(ringFrameOf(turnedOutline, spec, corners), end, widthMm) : outlineReadOf(turnedOutline, end, widthMm);
    if (!at) continue;
    const turnLeftDeg = wrappedDeg(((yawRad - at.slantRad) * 180) / Math.PI);
    const read: LykillPartWallSeat = {
      wall: spec.wall,
      alongMm: spec.startSign * (anchorXOn(region, hand, spec) - at.x),
      gapMm: at.gapMm,
      turnDeg: hand === 'right' ? -turnLeftDeg : turnLeftDeg,
      heightMm: pose.z,
      ...tiltFields(pose.pitchDeg, pose.rollDeg),
      ...regionAnchorField(region),
    };
    if (best === null || Math.abs(read.gapMm) < Math.abs(best.gapMm) - 1e-9) best = read;
  }
  return best;
}

/** A point this near the flat engine's wall edge stands on it, mm (`wallFacedBy`). */
const ON_EDGE_MM = 1e-3;

/** The wall a part faces (`wallFacedBy`) and the place along it the snap stands the part at, measured from the half's
 * anchor (the new form, `regionAnchorField`). */
export interface FacedWall {
  wall: WallName;
  alongMm: number;
}

/** A part turned no more than this off the square of its own wall faces that wall, degrees: half a right angle, past
 * which it faces a neighbouring wall more than its own (`wallFacedBy`). */
const FACING_OWN_DEG = 45;

/** A part stands AT its own wall where its wall-facing end, read against that wall, is no farther off its face than
 * this, mm: the reach a part's face reads its wall within (`MOUNT_REACH_MM`, `mountToWall.snap/`), so the snap can
 * square it there (`wallFacedBy`). */
const AT_OWN_WALL_MM = MOUNT_REACH_MM;

/** The wall of `spec` as `wallFacedBy` reads it for a part whose seat point is `o` with its axis `d` (both in the wall's
 * frame): how squarely the wall's frame (+y, out through the wall) faces the axis, and where the line through the seat
 * point along the axis crosses the wall's run, `t` along the axis from the seat point (the nearest meeting ahead and
 * the nearest behind; `null` where it does not cross on that side). */
interface WallAhead {
  spec: WallSpec;
  corners: FrameCorners;
  o: P2;
  d: P2;
  squareness: number;
  ahead: number | null;
  behind: number | null;
}

/** The wall of `spec` as `wallFacedBy` reads it (`WallAhead`), `seatPoint` and `axis` in the half read as a left half;
 * `null` where the region gives it no corners. */
function wallAheadOf(region: WallRegion, hand: MountHand, leftOutline: readonly P2[], spec: WallSpec, seatPoint: P2, axis: P2): WallAhead | null {
  const turnedOutline = leftOutline.map((p) => turned(p, spec.quarterTurns));
  const corners = wallCornersOf(turnedOutline, region, hand, spec);
  if (!corners) return null;
  const o = turned(seatPoint, spec.quarterTurns), d = turned(axis, spec.quarterTurns);
  const lo = Math.min(corners.corner[0], corners.far[0]), hi = Math.max(corners.corner[0], corners.far[0]);
  const frame = region.cornersFrom === 'keys' ? ringFrameOf(turnedOutline, spec, corners) : null;
  const onWall = (p: P2): boolean => (frame
    ? onRunOf(frame, p)
    : p[0] >= lo - ON_EDGE_MM && p[0] <= hi + ON_EDGE_MM && Math.abs((topEdgeAt(turnedOutline, p[0])?.y ?? Infinity) - p[1]) <= ON_EDGE_MM);
  let ahead: number | null = null, behind: number | null = null;
  for (let i = 0; i < turnedOutline.length; i++) {
    const a = turnedOutline[i], b = turnedOutline[(i + 1) % turnedOutline.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const den = d[0] * ey - d[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const wx = a[0] - o[0], wy = a[1] - o[1];
    const t = (wx * ey - wy * ex) / den, u = (wx * d[1] - wy * d[0]) / den;
    if (u < 0 || u > 1 || !onWall([o[0] + t * d[0], o[1] + t * d[1]])) continue;
    if (t >= 0) ahead = ahead === null ? t : Math.min(ahead, t);
    else behind = behind === null ? t : Math.max(behind, t);
  }
  return { spec, corners, o, d, squareness: d[1], ahead, behind };
}

/**
 * THE WALL A PART FACES (see the header) for a part on `pose` (a flat pose, its yaw its axis in plan) seated by `box`,
 * `own` the wall it stands on: `null` where it faces its own wall or the region gives no wall corners. A part standing
 * AT its own wall (its end within `AT_OWN_WALL_MM` of it, read against it) faces that wall where it is turned no more
 * than `FACING_OWN_DEG` off its square, else the wall whose frame faces its axis most squarely. Any other part (moved
 * off its wall) faces, of the walls its axis meets ahead of its seat point, the one its axis faces most squarely;
 * meeting none, the wall whose frame faces its axis most squarely (`null` where the wall it faces is its own). The
 * place along it: where the line through the seat point along the axis meets its run (the
 * first meeting ahead of the seat point; for a part through the wall, the nearest behind it), else the seat point's
 * own place along it; either kept on the wall, the part's edge at a corner at most.
 */
export function wallFacedBy(region: WallRegion, pose: LykillPartPlanSeat, box: SeatBoxMm, hand: MountHand, own: WallName | null): FacedWall | null {
  const onOwn = own ? readWallSeat(region, pose, box, hand, own) : null;
  const atOwn = !!onOwn && Math.abs(onOwn.gapMm) <= AT_OWN_WALL_MM;
  if (onOwn && atOwn && Math.abs(onOwn.turnDeg) <= FACING_OWN_DEG) return null;
  const left = hand === 'right' ? mirrorPlanSeat(pose) : pose;
  const leftOutline = asLeft(region.outline, hand);
  const yawRad = (left.yawDeg * Math.PI) / 180;
  const axis: P2 = [-Math.sin(yawRad), Math.cos(yawRad)];
  const walls = WALLS.flatMap((spec) => wallAheadOf(region, hand, leftOutline, spec, [left.x, left.y], axis) ?? []);
  const squarest = (of: readonly WallAhead[]): WallAhead | null => of.reduce<WallAhead | null>((b, w) => (b === null || w.squareness > b.squareness ? w : b), null);
  // A part turned off its own wall faces by direction alone; a part moved off it, the wall before it.
  const best = (atOwn ? null : squarest(walls.filter((w) => w.ahead !== null && w.squareness > 0))) ?? squarest(walls);
  if (!best || best.spec.wall === own) return null;
  const { spec, corners, o, d, ahead, behind } = best;
  const lo = Math.min(corners.corner[0], corners.far[0]), hi = Math.max(corners.corner[0], corners.far[0]);
  const t = ahead ?? behind;
  const x = t === null ? o[0] : o[0] + t * d[0];
  // The place along the wall, kept so the part's edge stands at a corner at most.
  const halfMm = seatSpanOf(box).widthMm / 2;
  const lengthMm = hi - lo;
  const along = spec.startSign * (corners.corner[0] - x);
  const fromStart = lengthMm > 2 * halfMm ? Math.min(lengthMm - halfMm, Math.max(halfMm, along)) : lengthMm / 2;
  return { wall: spec.wall, alongMm: fromStart - startShiftOf(region, hand, spec, corners) };
}

type Pt = { x: number; y: number };

/** Whether two convex outlines stand at least `gapMm` apart along one of their edges' normals. */
function apart(a: readonly Pt[], b: readonly Pt[], gapMm: number): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len < 1e-9) continue;
      const nx = (q.y - p.y) / len, ny = -(q.x - p.x) / len;
      const span = (pts: readonly Pt[]): [number, number] => {
        let lo = Infinity, hi = -Infinity;
        for (const r of pts) { const d = r.x * nx + r.y * ny; lo = Math.min(lo, d); hi = Math.max(hi, d); }
        return [lo, hi];
      };
      const [aLo, aHi] = span(a), [bLo, bHi] = span(b);
      if (bLo - aHi >= gapMm || aLo - bHi >= gapMm) return true;
    }
  }
  return false;
}

/** The plan rectangle of a flat part on `pose` (see the header), its wall end drawn back by `backMm`. */
function flatFootprint(pose: LykillPartPlanSeat, box: SeatBoxMm, backMm: number): Pt[] {
  const m = mountPoseOf(pose, box, 0);
  const x0 = box.min[0], x1 = box.max[0];
  const z0 = box.min[2] + backMm, z1 = box.max[2];
  return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => {
    const v = new THREE.Vector3(x, box.min[1], z).applyMatrix4(m);
    return { x: v.x, y: v.y };
  });
}

/**
 * THE LANDING PLACES of `part` with no seat (see `landingWallOf`), in order along its landing wall from its
 * start: each the snapped wall seat in the new form (its gap the part's distance `-intoMm`, square, on the seat floor
 * `heightMm`, its place measured from the half's anchor) at a place where the part resolves on `region`, its plan footprint stands inside the region and it keeps `clearanceMm`
 * (the part's own landing clearance) off every footprint in `taken` (the parts seated before it, the half's own frame).
 */
export function* landingPlacesOf(
  region: WallRegion, part: LandingOwner, box: SeatBoxMm, intoMm: number, hand: MountHand, heightMm: number,
  taken: readonly (readonly Pt[])[], clearanceMm: number,
): Generator<LykillPartWallSeat> {
  const wall = landingWallOf(part);
  const spec = WALLS.find((w) => w.wall === wall);
  const corners = spec ? wallCornersOf(asLeft(region.outline, hand).map((p) => turned(p, spec.quarterTurns)), region, hand, spec) : null;
  // The search runs from the wall's start corner; each place is written from the anchor.
  const shiftMm = spec && corners ? startShiftOf(region, hand, spec, corners) : 0;
  const anchor = regionAnchorField(region);
  // The straight stretches come first, the corner rounds (and any bend) after them.
  for (const straight of [true, false]) {
    for (let fromStart = 0; fromStart <= LANDING_SCAN_MM; fromStart += LANDING_STEP_MM) {
      const seat: LykillPartWallSeat = { wall, alongMm: fromStart - shiftMm, gapMm: -intoMm, turnDeg: 0, heightMm, ...anchor };
      const resolved = resolveWallSeatOn(region, seat, box, hand);
      if (!('pose' in resolved) || (resolved.strayMm <= STRAIGHT_STRAY_MM) !== straight) continue;
      const plan = flatFootprint(resolved.pose, box, Math.max(0, intoMm) + LANDING_FACE_BACK_MM);
      if (!plan.every((p) => insideLoop(region.outline, p.x, p.y))) continue;
      if (taken.every((other) => apart(plan, other, clearanceMm))) yield seat;
    }
  }
}

/** What names a part's landing wall: the option a folder declares or the rule's input made from it. */
interface LandingOwner {
  label: string;
  landing?: PartWall | null;
}

/** The wall `part` lands on: the `landing` its folder declares. Throws, naming the part, for one with none. */
export function landingWallOf(part: LandingOwner): WallName {
  if (!part.landing) throw new Error(`${part.label} declares no landing wall`);
  return part.landing;
}
