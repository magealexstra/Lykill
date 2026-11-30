/**
 * flatEdits.fasteners.ts -- where a screw hole may sit on a flat half.
 *
 * The rule: a boss follows its screw hole and exists only fused to the sidewall -- there is no
 * free-standing boss in the middle of the board -- and no boss disc (the catalog boss outer diameter)
 * ever lands on a switch or a socket body (in plan a switch sits inside its socket's footprint -- the
 * MX housing is 14 mm square inside the 18 mm body -- so the footprint covers both). The outline grows until
 * every default boss (the solve's position, `computeWallBossPerimeterInsetMm` from the outline) clears the
 * footprints (`flatEdits.outlineGrowth.ts`); a hole a plate edit carries onto a footprint slides along the
 * wall to the nearest clear position (`slideClearOfSockets`, in `followHalfFasteners`). A user's hole slides
 * along the same line and stops at a socket (`flatEdits.fastenerPlacement.ts`).
 *
 * A boss merges with the wall while its disc overlaps the wall's inner face by `BOSS_WALL_MIN_OVERLAP_MM`,
 * i.e. its centre is at most `wall + radius - BOSS_WALL_MIN_OVERLAP_MM` from the outer loop
 * (`bossInboardLimitMm`). Distances to the wall's inner face are the distance to the outer loop less the
 * wall thickness: the inner face is the outer loop offset inward by the wall (`buildSideEnclosure`'s
 * `innerContour`), and for a point inside an inward offset that identity is exact.
 *
 * Pure functions: plan-space geometry only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { resolveScrewHardware, type StandoffScrewSize } from '@/data/hardwareCatalog';
import * as THREE from 'three';
import type { FastenerMode, PcbMountDestination } from '@/types/keyboardTypes';
import { headRuleAxisMm, RIDGE_OUT_MM } from '../../enclosure/baseplateGenerator';
import { LoopSegmentIndex } from '../../enclosure/loopSegmentIndex';
import { projectPointToPerimeterInset } from '../../enclosure/wallBossGenerator';
import type { LoopPoint } from '../../shell/shellEdits';
import { distanceToSegment, insideLoop } from '../../shell/outline2d';
import { WALL_THICKNESS_MIN_MM } from '../flatOutline/flatOutline.types';
import { BASEPLATE_EDGE_SLIP_MM } from '../../../../data/baseplateStack';

/** Distances within this are equal: absorbs the 1e-3 mm quantisation the store writes positions at. */
const DRAG_TOLERANCE_MM = 1e-3;

/**
 * The least a boss disc may overlap the wall's inner face and still count as merged with the wall.
 *
 * Measured, not guessed (lily58-pro left): the sidewall
 * (`buildSideEnclosure`'s `sidewallGeometry`, one component, genus 1) unioned in Manifold with one
 * faceplate boss (`buildWallBossGeometry`, 16 segments) placed at a set overlap, 12 placements
 * (three holes, M2 and M3 bosses, walls of 3.0 and 1.5 mm). At an overlap of 0.00 to 0.05 mm the union
 * is one component in some placements and two in others, depending on where the boss's facets fall
 * against the wall polygon; from 0.10 mm on it is one component, genus 1, in every placement. The
 * spread is the boss polygon's own facet sag, `r (1 - cos(pi / 16))`: 0.081 mm on the M3 boss (r
 * 4.2), the largest in the catalog. This is twice the worst measured threshold, so a merge never rests
 * on one facet's width.
 */
export const BOSS_WALL_MIN_OVERLAP_MM = 0.2;

/** Shortest distance from a point to a closed loop's edges. A segment whose distance is not a number is passed by
 * (`d < best`), where `outline2d`'s `distanceToLoop` answers `NaN`; the two agree wherever every coordinate is finite. */
export function distanceToLoop(loop: readonly LoopPoint[], p: LoopPoint): number {
  let best = Infinity;
  for (let i = 0; i < loop.length; i++) {
    const d = distanceToSegment(p, loop[i], loop[(i + 1) % loop.length]);
    if (d < best) best = d;
  }
  return best;
}

/** The share a segment's squared distance may stand over the best's before it is passed by (`closestOnLoop`): far over
 * the rounding of a square, so the nearest segment, and the first of two equally near, are the same as with the exact
 * distance on every segment. */
const CLOSER_SQUARE_MARGIN = 1 + 1e-9;

/** The closest point of a closed loop to `p`, and its distance: the first segment in loop order at the least distance
 * wins a tie. A loop read many times is passed as its segment index (`LoopSegmentIndex`), which gives the same
 * answer: it reads each segment with this loop's arithmetic (`loopSegmentFoot2D`), so a change here is made there
 * too. */
export function closestOnLoop(ring: readonly LoopPoint[] | LoopSegmentIndex, p: LoopPoint): { x: number; y: number; d: number } {
  let loop: readonly LoopPoint[];
  if (ring instanceof LoopSegmentIndex) {
    const closest = ring.closestOnLoop(p);
    if (closest !== null) return closest;
    loop = ring.points;
  } else {
    loop = ring;
  }
  let bestX = p.x;
  let bestY = p.y;
  let bestD = Infinity;
  let bestSq = Infinity;
  const n = loop.length;
  for (let i = 0; i < n; i++) {
    const a = loop[i];
    const b = loop[i + 1 === n ? 0 : i + 1];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const l2 = ex * ex + ey * ey;
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / l2)) : 0;
    const x = a.x + ex * u;
    const y = a.y + ey * u;
    const dx = x - p.x;
    const dy = y - p.y;
    const sq = dx * dx + dy * dy;
    // A segment whose squared distance is clearly over the best's (by far more than rounding) cannot be nearer: the
    // exact `hypot` is read only for the ones that might be.
    if (sq > bestSq * CLOSER_SQUARE_MARGIN) continue;
    const d = Math.hypot(dx, dy);
    if (d < bestD) {
      bestD = d;
      bestSq = sq;
      bestX = x;
      bestY = y;
    }
  }
  return { x: bestX, y: bestY, d: bestD };
}

/** Signed clearance from the plate's outer loop: positive inside, negative outside. */
const clearanceMm = (outer: readonly LoopPoint[], p: LoopPoint): number =>
  (insideLoop(outer, p) ? 1 : -1) * distanceToLoop(outer, p);

/** The index of the first socket footprint a boss disc of `radiusMm` at `p` touches, or -1. */
export function socketHitBy(
  p: LoopPoint,
  radiusMm: number,
  footprints: readonly (readonly LoopPoint[])[],
): number {
  for (let i = 0; i < footprints.length; i++) {
    const footprint = footprints[i];
    if (footprint.length < 3) continue;
    if (insideLoop(footprint, p) || distanceToLoop(footprint, p) < radiusMm) return i;
  }
  return -1;
}

/** What sizes the wall bosses: each joint's screw, which sets its bosses' outer diameter and inset. */
export interface WallBossSizing {
  faceplateScrewSize: StandoffScrewSize;
  baseplateScrewSize: StandoffScrewSize;
  /** The baseplate joint's fastener; with `pcbMountDestination` it says whether the baseplate's screw counts in the
   * floors (`baseplateScrewCounts`). */
  baseplateFastenerMode: FastenerMode;
  /** Where the PCB is screwed. */
  pcbMountDestination: PcbMountDestination;
}

/** Whether the baseplate's screw counts in the wall and PCB Margin floors: only while something is screwed with it,
 * the baseplate joint on screws (its wall bosses stand in the wall) or the PCB Mount on the baseplate (its columns
 * are screwed with it in either joint mode). Magnets on the baseplate with the PCB on the faceplate: the
 * faceplate's screw alone sets the floors. */
export function baseplateScrewCounts(sizing: Pick<WallBossSizing, 'baseplateFastenerMode' | 'pcbMountDestination'>): boolean {
  return sizing.baseplateFastenerMode !== 'magnets' || sizing.pcbMountDestination !== 'faceplate';
}

/** One screw's wall floor (below). */
function bossWallFloorMm(screwSize: StandoffScrewSize): number {
  const spec = resolveScrewHardware(screwSize);
  const radius = spec.bossOuterDiameter / 2;
  const inset = spec.countersunkDiameter / 2 + spec.exteriorClearanceMm;
  return Math.ceil((inset - radius + BOSS_WALL_MIN_OVERLAP_MM) * 10 - 1e-9) / 10;
}

/**
 * The wall-thickness floor for a screw (the wall minimum follows the screw): the thinnest wall at which
 * the solved default boss still overlaps the wall's inner face by `BOSS_WALL_MIN_OVERLAP_MM`, rounded up
 * to 0.1 mm, and never under `WALL_THICKNESS_MIN_MM`.
 *
 * The solved centre sits `countersunkDiameter / 2 + exteriorClearanceMm` inside the outer face (the
 * formula of `computeWallBossPerimeterInsetMm`, `enclosure/wallBossGenerator/`, restated here), so the
 * overlap is `wall + radius - inset` and the floor is `inset - radius + BOSS_WALL_MIN_OVERLAP_MM`. Catalog
 * values before rounding: M1.4 1.50, M1.6 1.75, M2 1.70, M2.5 2.15, M3 2.70 mm -- every one
 * under `WALL_THICKNESS_MIN_MM`, which holds.
 *
 * Both joints' bosses merge into the one wall: the floor is the larger of the faceplate
 * screw's and the baseplate screw's, the baseplate's counting only while
 * something is screwed with it (`baseplateScrewCounts`).
 *
 * Read by every wall floor: the Wall Thickness slider's minimum, its setter and `updateParams`, the store's re-clamp
 * when a screw changes (`keyboardStore.floorClamps.ts`) and the wall builder.
 */
export function wallThicknessMinFor(sizing: WallBossSizing): number {
  const faceFloor = bossWallFloorMm(sizing.faceplateScrewSize);
  const needed = baseplateScrewCounts(sizing)
    ? Math.max(faceFloor, bossWallFloorMm(sizing.baseplateScrewSize))
    : faceFloor;
  return Math.max(WALL_THICKNESS_MIN_MM, needed);
}

/** The farthest in from the outer loop a hole's centre may sit and its boss still merge with the wall. */
const bossInboardLimitMm = (wallThicknessMm: number, bossDiameterMm: number): number =>
  wallThicknessMm + bossDiameterMm / 2 - BOSS_WALL_MIN_OVERLAP_MM;

/**
 * Where a baseplate screw sits, as an inset from the wall's bottom outer loop. The
 * baseplate's edge stands at the wall's inner face less the slip (`computeBaseplateRings`),
 * and the screw starts at the head rule (`headRuleAxisMm`): the
 * head's edge `HEAD_TO_BASEPLATE_EDGE_MM` from the baseplate's edge. The inset never goes past
 * `bossInboardLimitMm` read on the ridge (`RIDGE_OUT_MM` in from the inner face), so the boss still fuses to it
 * (M2 counterbored on a 3 mm wall: 7.05 mm in, the limit 8.00).
 */
export function baseplateHoleInsetMm(p: {
  bossInsetMm: number;
  wallThicknessMm: number;
  bossDiameterMm: number;
  /** The screw head's diameter on the baseplate's face (`screwHeadDiameterMm`). */
  headDiameterMm: number;
  /** The axis in from the wall's inner face where it is not the head rule's (a magnet's ring rule,
   * `magnetRingAxisMm`). */
  axisMm?: number;
}): number {
  const clear = p.wallThicknessMm + (p.axisMm ?? headRuleAxisMm(p.headDiameterMm, BASEPLATE_EDGE_SLIP_MM));
  return Math.min(Math.max(p.bossInsetMm, clear), bossInboardLimitMm(p.wallThicknessMm + RIDGE_OUT_MM, p.bossDiameterMm));
}

/**
 * Baseplate holes held to their inset from this half's own bottom loop: a hole shallower than `insetMm`
 * moves in to it along the loop's normal, the rest are returned as they are (the same objects). A right
 * half carries the left's holes mirrored, and where the halves' walls differ (lily58-pro: up
 * to 0.08 mm here) the carried hole would stand that much short of its recess's ring; the ring wins over
 * the exact mirror.
 */
export function holdBaseplateInset<T extends LoopPoint>(holes: readonly T[], bottom: readonly LoopPoint[], insetMm: number): T[] {
  if (bottom.length < 3) return holes.slice();
  const loop = bottom.map((p) => new THREE.Vector2(p.x, p.y));
  return holes.map((h) => {
    if (clearanceMm(bottom, h) >= insetMm - DRAG_TOLERANCE_MM) return h;
    const v = new THREE.Vector2(h.x, h.y);
    projectPointToPerimeterInset(v, loop, insetMm);
    return { ...h, x: v.x, y: v.y };
  });
}

/** The step the slide walks along the wall: fine enough that the clear position it finds is within
 * 0.1 mm of the footprint's tangent point. */
const SLIDE_STEP_MM = 0.1;

/** How far past its bare disc's place a hole slides on to keep its drafted radius clear of the socket
 * footprints (mm): a nudge only, as the footprints are the bodies' boxes and a body does not fill its box's
 * corners (sliding for the drafted radius alone can send an M3 screw 17 mm along the wall). */
const DRAFTED_SLIDE_MAX_MM = 2;

/**
 * Moves a solved hole along the wall to the nearest position where its boss disc touches no socket
 * footprint. `locus` is the line the solve's holes sit on: the outline inset by the wall-boss inset
 * (`computeWallBossPerimeterInsetMm`). The walk goes both ways from the hole's own place on the locus in
 * `SLIDE_STEP_MM` steps and takes the first clear position at the smaller arc distance; `null` when no
 * position on the whole locus is clear. With `draftedRadiusMm` (the boss's radius where it can meet a
 * socket body, widened by its draft), the walk goes on from that place up to
 * `DRAFTED_SLIDE_MAX_MM` to one clear at the drafted radius, and keeps the bare disc's place where there is
 * none. A clear hole is returned where it is.
 */
export function slideClearOfSockets(
  hole: LoopPoint,
  locus: readonly LoopPoint[],
  footprints: readonly (readonly LoopPoint[])[],
  radiusMm: number,
  draftedRadiusMm: number,
): { position: LoopPoint; slidMm: number } | null {
  if (socketHitBy(hole, draftedRadiusMm, footprints) < 0) return { position: hole, slidMm: 0 };
  const bareClear = socketHitBy(hole, radiusMm, footprints) < 0;
  if (locus.length < 3) return bareClear ? { position: hole, slidMm: 0 } : null;
  const arcs = loopArcs(locus);
  const s0 = arcs.arcOf(hole);
  const at = (step: number, sign: number): LoopPoint => (step === 0 ? hole : arcs.at(s0 + sign * step * SLIDE_STEP_MM));
  const nudgeSteps = Math.round(DRAFTED_SLIDE_MAX_MM / SLIDE_STEP_MM);
  const nudge = (fromStep: number, signs: readonly number[]): { position: LoopPoint; slidMm: number } | null => {
    if (draftedRadiusMm <= radiusMm) return null;
    for (let k = 1; k <= nudgeSteps; k++) {
      for (const sign of signs) {
        const p = at(fromStep + k, sign);
        if (socketHitBy(p, draftedRadiusMm, footprints) < 0) return { position: p, slidMm: (fromStep + k) * SLIDE_STEP_MM };
      }
    }
    return null;
  };
  if (bareClear) return nudge(0, [1, -1]) ?? { position: hole, slidMm: 0 };
  for (let step = 1; step * SLIDE_STEP_MM <= arcs.perimeter / 2; step++) {
    for (const sign of [1, -1]) {
      const p = at(step, sign);
      if (socketHitBy(p, radiusMm, footprints) < 0) return nudge(step, [sign]) ?? { position: p, slidMm: step * SLIDE_STEP_MM };
    }
  }
  return null;
}

/** Arc length along a closed loop: its perimeter, the arc of the loop point closest to `p`, the point
 * at an arc (any real number, wrapped), and the signed arc from one arc to another, in
 * (-perimeter / 2, perimeter / 2]. */
export interface LoopArcs {
  perimeter: number;
  arcOf: (p: LoopPoint) => number;
  at: (s: number) => LoopPoint;
  signedArc: (from: number, to: number) => number;
}

export function loopArcs(loop: readonly LoopPoint[]): LoopArcs {
  const n = loop.length;
  const cum = [0];
  for (let i = 0; i < n; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % n];
    cum.push(cum[i] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const perimeter = cum[n];
  const arcOf = (p: LoopPoint): number => {
    let s0 = 0;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      const a = loop[i];
      const b = loop[(i + 1) % n];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const l2 = ex * ex + ey * ey;
      const u = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / l2)) : 0;
      const d = Math.hypot(a.x + ex * u - p.x, a.y + ey * u - p.y);
      if (d < best) {
        best = d;
        s0 = cum[i] + (cum[i + 1] - cum[i]) * u;
      }
    }
    return s0;
  };
  const at = (s: number): LoopPoint => {
    const w = ((s % perimeter) + perimeter) % perimeter;
    let i = 0;
    while (i < n - 1 && cum[i + 1] < w) i++;
    const a = loop[i];
    const b = loop[(i + 1) % n];
    const len = cum[i + 1] - cum[i];
    const u = len > 0 ? (w - cum[i]) / len : 0;
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  };
  const signedArc = (from: number, to: number): number => {
    let d = (to - from) % perimeter;
    if (d > perimeter / 2) d -= perimeter;
    if (d <= -perimeter / 2) d += perimeter;
    return d;
  };
  return { perimeter, arcOf, at, signedArc };
}
