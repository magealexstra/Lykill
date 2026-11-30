/**
 * flatEdits.baseplateFit.ts -- a baseplate boss moved to where it passes the wall rule.
 *
 * A baseplate boss that fails the wall's reading (`flatEdits.bossFit.ts`) moves inward at its place first, then
 * along its line (both ways, nearest first), never outward past its own inset (its head recess keeps its ring
 * inside the baseplate's edge) and never nearer another hole than the spacing it keeps. One with no place is left
 * where it was and reported, and the half skips it (`flatEdits.bossCheck.ts`); the wall-bottom dots refuse the
 * drag that would make it (`fastenerEditAcceptor`). Where a PCB is rendered, a fitted boss reaching into its
 * outline is fitted again clear of it (`flatEdits.pcbClearance.ts`): the same search, so a slide along its line
 * of up to `FIT_WALK_MAX_MM`, with the PCB's clearance as one more condition; with no such place it keeps its wall
 * fit and the wall steps out for it (`flatEdits.wallSteps.ts`). A boss that moves never moves to a place where its box
 * meets a part's box or a cutter's hole (`taken`, the test the screw rule places by, `flatEdits.screwAnchors.ts`); a
 * boss that already passes stays where it stands.
 *
 * Pure functions: plan-space geometry only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { offsetPolygon2D, projectPointToPerimeterInset } from '../../enclosure';
import type { LoopPoint } from '../../shell/shellEdits';
import { BOSS_WALL_MIN_OVERLAP_MM, loopArcs, closestOnLoop } from './flatEdits.fasteners';
import { bossPcbReachMm, bossWebRing, isClearOfPcb, type PcbKeepOut } from './flatEdits.pcbClearance';
import { FIT_TOLERANCE_MM, prepareWall, readBossOnPreparedWall, readWindowsAt, type BossColumnSpec, type BossWallModel, type BossWallReading } from './flatEdits.bossFit';

/** The step inward at a place, mm. */
const FIT_INWARD_STEP_MM = 0.1;

/** The step along the line between places, mm. */
const FIT_WALK_STEP_MM = 0.25;

/** How far along its line a boss walks looking for a place, each way, mm: about a boss diameter. */
const FIT_WALK_MAX_MM = 8;

/** What a baseplate boss's search keeps clear of: its faceplate twin at `twinSeparationMm`, the half's
 * other holes at `spacingMm` (a boss diameter). */
interface BossFitObstacles {
  twin: LoopPoint | null;
  twinSeparationMm: number;
  others: readonly LoopPoint[];
  spacingMm: number;
}

interface BaseplateBossFit<T extends LoopPoint> {
  hole: T;
  /** False when no place passes: `hole` is where it was. */
  fits: boolean;
  reading: BossWallReading;
}

/** `p` moved `t` inward from the loop along the direction from its nearest loop point. */
function inwardOf(p: LoopPoint, loop: readonly LoopPoint[], t: number): LoopPoint {
  const near = closestOnLoop(loop, p);
  if (near.d < 1e-9) return { x: p.x, y: p.y };
  return { x: p.x + ((p.x - near.x) / near.d) * t, y: p.y + ((p.y - near.y) / near.d) * t };
}

/**
 * A baseplate hole moved, if it must, to where its boss passes the rule (the file header): as it is if it
 * passes (the same object, to the bit); else inward at its place, then along its line (the bottom loop
 * inset by `insetMm`) both ways, nearest first, each place tried inward too. The first that passes and
 * keeps clear of `obstacles` wins.
 */
function fitBaseplateBoss<T extends LoopPoint>(
  hole: T,
  wallModel: BossWallModel,
  column: BossColumnSpec,
  insetMm: number,
  obstacles: BossFitObstacles,
  also: (p: LoopPoint) => boolean = () => true,
  taken?: (p: LoopPoint) => boolean,
): BaseplateBossFit<T> {
  const wall = prepareWall(wallModel);
  const win = readWindowsAt(wall, hole);
  const first = readBossOnPreparedWall(hole, wall, column, win);
  const clear = (p: LoopPoint): boolean =>
    (!obstacles.twin || Math.hypot(p.x - obstacles.twin.x, p.y - obstacles.twin.y) >= obstacles.twinSeparationMm - FIT_TOLERANCE_MM)
    && obstacles.others.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= obstacles.spacingMm - FIT_TOLERANCE_MM)
    && also(p);
  if ((first.ok && clear(hole)) || !wall.inner) return { hole, fits: first.ok && clear(hole), reading: first };
  const bottom = wallModel.bottom.map((p) => new THREE.Vector2(p.x, p.y));
  // Inward along the bottom loop's normal, from the hole's own inset, while the boss's circle still reaches the ridge's face.
  const inwardMaxMm = column.radiusMm + wallModel.wallThicknessMm + wallModel.rootRidgeMm;
  const tryInward = (p: LoopPoint): { p: LoopPoint; reading: BossWallReading } | null => {
    const v = new THREE.Vector2(p.x, p.y);
    projectPointToPerimeterInset(v, bottom, insetMm);
    for (let t = 0; t <= inwardMaxMm; t += FIT_INWARD_STEP_MM) {
      const q = t === 0 ? { x: v.x, y: v.y } : inwardOf(v, bottom, t);
      const reading = readBossOnPreparedWall(q, wall, column, win);
      if (reading.overlapMm < BOSS_WALL_MIN_OVERLAP_MM - FIT_TOLERANCE_MM && t > 0) break;
      if (reading.ok && clear(q) && !taken?.(q)) return { p: q, reading };
    }
    return null;
  };
  const here = tryInward(hole);
  if (here) return { hole: { ...hole, x: here.p.x, y: here.p.y }, fits: true, reading: here.reading };
  const locus = offsetPolygon2D(bottom, -insetMm).map((v) => ({ x: v.x, y: v.y }));
  if (locus.length >= 3) {
    const arcs = loopArcs(locus);
    const s0 = arcs.arcOf(hole);
    for (let walked = FIT_WALK_STEP_MM; walked <= FIT_WALK_MAX_MM + 1e-9; walked += FIT_WALK_STEP_MM) {
      for (const sign of [1, -1]) {
        const found = tryInward(arcs.at(s0 + sign * walked));
        if (found) return { hole: { ...hole, x: found.p.x, y: found.p.y }, fits: true, reading: found.reading };
      }
    }
  }
  return { hole, fits: false, reading: first };
}

/**
 * Every baseplate hole of a half fitted in turn, each clear of the half's faceplate holes and of the
 * baseplate holes already placed. With `pcb`, a fitted boss that reaches into the PCB's outline is fitted
 * again with the PCB's clearance as one more condition (the same search, so a slide along its line of up to
 * `FIT_WALK_MAX_MM`); with no such place it keeps its wall fit. `taken`: a hole that moves stands off the parts' boxes
 * and cutters' holes. `unfit` lists the holes with no place on the wall; `readings` is each hole's wall reading where it
 * ended.
 */
export function fitBaseplateBosses<T extends LoopPoint>(
  holes: readonly T[],
  faceplate: readonly LoopPoint[],
  wall: BossWallModel,
  column: BossColumnSpec,
  insetMm: number,
  twinSeparationMm: number,
  spacingMm: number,
  pcb: PcbKeepOut | null,
  taken?: (p: LoopPoint) => boolean,
): { holes: T[]; unfit: number[]; readings: BossWallReading[] } {
  const out = holes.slice();
  const unfit: number[] = [];
  const readings: BossWallReading[] = [];
  // The web finds the wall's inner face at the foot (`bossWebRing`), read once for the half.
  const webRing = pcb && column.flare ? bossWebRing(wall) : null;
  const reachAt = (p: LoopPoint): number => (pcb ? bossPcbReachMm(p, column, pcb, webRing) : -Infinity);
  out.forEach((hole, i) => {
    const obstacles = {
      twin: faceplate[i] ?? null,
      twinSeparationMm,
      others: [...faceplate.filter((_, j) => j !== i), ...out.filter((_, j) => j !== i)],
      spacingMm,
    };
    let fit = fitBaseplateBoss(hole, wall, column, insetMm, obstacles, undefined, taken);
    if (pcb && fit.fits && !isClearOfPcb(reachAt(fit.hole))) {
      const clearFit = fitBaseplateBoss(hole, wall, column, insetMm, obstacles, (p) => isClearOfPcb(reachAt(p)), taken);
      if (clearFit.fits) fit = clearFit;
    }
    out[i] = fit.hole;
    readings.push(fit.reading);
    if (!fit.fits) unfit.push(i);
  });
  return { holes: out, unfit, readings };
}
