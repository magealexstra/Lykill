/**
 * mountToWall.snap.landing -- a part seated on the walls (`seatOnWalls`): its footprint, its band's height check and the
 * landing raised up its wall.
 *
 * The public API is re-exported from `index.ts`.
 */

import * as THREE from 'three';
import type { LykillPartPlanSeat, LykillPartWallSeat } from '@/types/lykillBoard';
import { type WallTris } from '../mountToWall.rays';
import { isWallSeat, mountPoseOf } from '../mountToWall.seat';
import { landingPlacesOf, landingWallOf, resolveWallSeat, resolveWallSeatOn } from '../mountToWall.wallSeat';
import { lowestCornerZ, wallAcrossBand, wallTopAtBand } from '../mountToWall.band';
import { placedBodyOf } from '../mountToWall.box';
import { type MountToWallInput, type WallRegion, type SeatBoxMm, type SeatedBand } from '../mountToWall.types';
import { isOnWallSeat, isSnappedWallSeat, stoodOnWall, untiltedOf } from './mountToWall.snap.onWall';

/** A seat read back from a pose stands within this of it, mm (`wallSeatHolds`, `mountToWall.standing.ts`). */
export const READ_BACK_MM = 3;

/** A part at its landing point is raised up its wall this many times at most, until its lowest point stands on the seat
 * floor. */
const LANDING_RAISES = 6;

/** Its lowest point this near the seat floor stands on it, mm. */
const LANDING_FLOOR_TOL_MM = 0.01;

/** A landing is tried every this far along its wall (a wall that cannot hold the band fails at every place alike, and
 * the wall's top varies over far more than this), and a place that holds is searched back to, in order, from the first
 * place not tried since the last one that failed, so the first place that holds is the one found. */
const LANDING_PROBE_MM = 6;

/**
 * The line for a part whose band stands taller than the wall under it, with both figures and what to do, or `null`
 * where it does not: the wall's top over the band's centre (`wallTopAtBand`) against the band's lowest edge as `pose`
 * stands it, then the band's height. `tris` and `pose` in one frame.
 */
export function bandTallLine(tris: WallTris, band: SeatedBand, pose: THREE.Matrix4): string | null {
  const wallTopZ = wallTopAtBand(tris, band, pose);
  if (wallTopZ === null) return null;
  const wallMm = wallTopZ - lowestCornerZ(band, pose);
  return band.heightMm > wallMm
    ? `the part's band is ${band.heightMm.toFixed(1)} mm tall; the wall here is ${wallMm.toFixed(1)} mm: turn the part, or raise the wall`
    : null;
}

/** How a part's seat stands on the walls (`seatOnWalls`): its pose; the wall seat its landing found (a part with no
 * seat whose landing held; else `null`); why its home did not hold where it is posed at its landing point instead, or
 * why there is no pose; the log's line for a snapped seat or a landing (empty for a free one); and for a wall seat that
 * did not resolve, the test that refused it with its numbers (`resolveWallSeatOn`), else absent. */
interface SeatOnWalls {
  seat: LykillPartPlanSeat | null;
  landed: LykillPartWallSeat | null;
  failure: string | null;
  line: string;
  refusal?: string;
}

/** A seat on the walls before its landing is known. */
type Placed = Omit<SeatOnWalls, 'landed' | 'refusal'>;

/** The plan footprint of a part seated on `seat` (its seat box, the same on both halves about its seat point): what a
 * landing keeps off. */
export function seatedFootprintOf(box: SeatBoxMm, seat: LykillPartPlanSeat): { x: number; y: number }[] {
  return placedBodyOf(box, box, seat, 0, false).polygon;
}

/**
 * The seat of `input` on the walls (see the header): `region` the region inside them, `tris` the walls themselves (the
 * half's own frame), `datumZ` the floor datum and `floorMm` the seat floor over it, `taken` the footprints of the parts
 * seated before this one.
 */
export function seatOnWalls(
  input: Pick<MountToWallInput, 'kind' | 'label' | 'landing' | 'seat' | 'face' | 'box' | 'band' | 'hand' | 'wallFit' | 'leaveUnposed'>, region: WallRegion | null, tris: WallTris | null,
  datumZ: number, floorMm: number, taken: readonly (readonly { x: number; y: number }[])[],
): SeatOnWalls {
  const { seat, face, box, hand } = input;
  if (seat && !isWallSeat(seat)) return { seat, landed: null, failure: null, line: '' };
  // A seat on its wall (see the header): its place resolved (`plan`) and squared, then its tilt.
  const standOn = (onWall: LykillPartWallSeat, plan: LykillPartPlanSeat | null, how: string): Placed => {
    if (!plan) return { seat: null, failure: `its place on its ${onWall.wall} wall no longer holds it`, line: '' };
    const done = region && tris && face ? stoodOnWall(region, tris, plan, onWall, box, datumZ, face) : null;
    if (!done || !face) return { seat: null, failure: `its face meets no ${onWall.wall} wall to stand square on`, line: '' };
    const proudMm = onWall.proudMm ?? 0;
    const depth = face.embedMm !== undefined
      ? `set ${face.embedMm.toFixed(2)} mm into the wall past its inner face, never past its outer face${proudMm ? `, pushed ${proudMm.toFixed(2)} mm out level` : ''}`
      : proudMm ? `${proudMm.toFixed(2)} mm proud of its outer face, pushed level` : `${face.intoMm.toFixed(2)} mm into its outer face`;
    return {
      seat: done, failure: null,
      line: `mount: ${how} on the ${onWall.wall} wall, ${onWall.alongMm.toFixed(2)} mm along from the anchor, square to it${!onWall.turnDeg && !onWall.pitchDeg ? '' : ` and turned off it (turn ${onWall.turnDeg.toFixed(1)}, pitch ${(onWall.pitchDeg ?? 0).toFixed(1)}, roll ${(onWall.rollDeg ?? 0).toFixed(1)})`}, its face ${depth}: at (${done.x.toFixed(2)}, ${done.y.toFixed(2)}), ${done.z.toFixed(2)} mm over the baseplate, yaw ${done.yawDeg.toFixed(1)}, pitch ${(done.pitchDeg ?? 0).toFixed(1)}`,
    };
  };
  const squared = (onWall: LykillPartWallSeat, how: string): Placed =>
    standOn(onWall, region ? resolveWallSeat(region, untiltedOf(onWall), box, hand) : null, how);
  // Whether the wall stands across the whole band at `at`.
  const wallAcross = (walls: WallTris, at: LykillPartPlanSeat): boolean =>
    input.band !== null && wallAcrossBand(walls, input.band, mountPoseOf(at, box, datumZ));
  // A landing place stood on: squared on its wall and raised up it until the squared part's lowest point stands on the
  // seat floor. Each place is stood once (`stood`, by its place along its wall).
  const stood = new Map<number, { placed: Placed; landing: LykillPartWallSeat }>();
  const standAt = (landing: LykillPartWallSeat): { placed: Placed; landing: LykillPartWallSeat } => {
    const known = stood.get(landing.alongMm);
    if (known) return known;
    let placed = squared(landing, 'no seat: it lands at its landing point');
    for (let raise = 0; raise < LANDING_RAISES && placed.seat; raise++) {
      const shortMm = floorMm - (placedBodyOf(box, box, placed.seat, datumZ, false).zMin - datumZ);
      if (shortMm <= LANDING_FLOOR_TOL_MM) break;
      landing.heightMm += shortMm;
      placed = squared(landing, 'no seat: it lands at its landing point');
    }
    const made = { placed, landing };
    stood.set(landing.alongMm, made);
    return made;
  };
  // The landing at `landing` where the wall stands across the part's band there.
  const heldAt = (landing: LykillPartWallSeat): SeatOnWalls | null => {
    const at = standAt(landing);
    return at.placed.seat && tris && wallAcross(tris, at.placed.seat) ? { ...at.placed, landed: at.landing } : null;
  };
  // The part's landing point: the first landing place clear of `clear` (the places of the parts seated before it) where
  // the wall stands across its band (with `across`; else the first place), the part raised up its wall until its lowest
  // point stands on the seat floor. A wall that cannot hold the band fails at every place alike, so the places are tried
  // every `LANDING_PROBE_MM`; the first place that holds is searched back to from the places left untried before it.
  const land = (clear: readonly (readonly { x: number; y: number }[])[], across: boolean): SeatOnWalls | null => {
    if (!face || !region) return null;
    const places = landingPlacesOf(region, input, box, face.intoMm, hand, floorMm, clear, input.wallFit.landing);
    if (!across) {
      const first = places.next();
      if (first.done) return null;
      const at = standAt(first.value);
      return { ...at.placed, landed: at.landing };
    }
    let untried: LykillPartWallSeat[] = [];
    let probedAt = -Infinity;
    const settle = (probe: LykillPartWallSeat | undefined, before: readonly LykillPartWallSeat[]): SeatOnWalls | null => {
      const held = probe ? heldAt(probe) : null;
      if (!held) return null;
      for (const earlier of before) {
        const found = heldAt(earlier);
        if (found) return found;
      }
      return held;
    };
    for (const landing of places) {
      // A second pass along the wall (the corners) starts back at its beginning: the places left over are settled first.
      if (landing.alongMm < probedAt) {
        const found = settle(untried[untried.length - 1], untried.slice(0, -1));
        if (found) return found;
        untried = [];
      }
      if (landing.alongMm - probedAt < LANDING_PROBE_MM && landing.alongMm >= probedAt) {
        untried.push(landing);
        continue;
      }
      probedAt = landing.alongMm;
      const found = settle(landing, untried);
      if (found) return found;
      untried = [];
    }
    return settle(untried[untried.length - 1], untried.slice(0, -1));
  };
  // A PART IS NEVER REFUSED: where its own seat or its landing finds no place, it is posed at its first landing
  // place over the places taken, unmounted, and the failure says why its home did not hold. The place it is posed at is
  // the landing place the report carries: the right half of a part on both halves is seated there as at a place that held.
  const posedAtLanding = (why: string | ((posed: LykillPartPlanSeat) => string)): SeatOnWalls => {
    const posed = land([], false);
    if (!posed?.seat) return { seat: null, landed: null, failure: posed?.failure ?? (typeof why === 'string' ? why : 'no place holds it'), line: '' };
    const line = typeof why === 'string' ? `${why}: posed at its landing point, unmounted; move it from there` : why(posed.seat);
    return { seat: posed.seat, landed: posed.landed, failure: line, line: posed.line };
  };
  if (seat) {
    // One resolve: the pose, or the test that refused it for the log.
    const onWall = isOnWallSeat(seat, face);
    const read = region ? resolveWallSeatOn(region, onWall ? untiltedOf(seat) : seat, box, hand) : null;
    const plan = read && 'pose' in read ? read.pose : null;
    const held: Placed = onWall
      ? standOn(seat, plan, isSnappedWallSeat(seat, face) ? 'snapped' : 'on its wall')
      : plan ? { seat: plan, failure: null, line: '' } : { seat: null, failure: `its place on its ${seat.wall} wall no longer holds it`, line: '' };
    if (held.seat) return { ...held, landed: null };
    // A wall seat that does not resolve: a reader of the landing takes no pose and no search here; a build poses the part
    // at its landing, so it is drawn where the gizmo reaches it, the same on every build of the same inputs.
    const refusal = read && 'refused' in read ? { refusal: read.refused } : {};
    const refused: SeatOnWalls = {
      seat: null, landed: null, failure: `${held.failure ?? 'its place no longer holds it'}: unmounted; Snap to Surface sets it back on a wall`, line: '',
      ...refusal,
    };
    if (input.leaveUnposed) return refused;
    const posed = posedAtLanding(() => `${held.failure ?? 'its place no longer holds it'}: posed at its landing point, unmounted; move it from there`);
    return posed.seat ? { ...posed, landed: null, ...refusal } : refused;
  }
  if (!face) return { seat: null, landed: null, failure: 'it declares no face to land on a wall by', line: '' };
  if (!region) return { seat: null, landed: null, failure: 'the walls give no region inside them to land it in', line: '' };
  const landed = land(taken, true);
  if (landed?.seat) return landed;
  // A reader of the landing leaves a part no place holds unposed; a build poses it at its landing point.
  if (input.leaveUnposed) {
    return { seat: null, landed: null, failure: `no free place on its ${landingWallOf(input)} wall holds it with the wall across its band: unmounted`, line: '' };
  }
  return posedAtLanding((posed) => {
    const tall = tris && input.band ? bandTallLine(tris, input.band, mountPoseOf(posed, box, datumZ)) : null;
    return tall ?? `no free place on its ${landingWallOf(input)} wall holds it with the wall across its band: posed at its landing point, unmounted; move it from there`;
  });
}
