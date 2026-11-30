/**
 * flatEdits.fastenerPlacement.ts -- where a user puts a screw hole.
 *
 * The slide: a hole never leaves the line its set's holes sit on (its locus: the faceplate's is the plate
 * outline inset by the wall-boss inset, `computeWallBossPerimeterInsetMm`; the baseplate's is the walls' bottom
 * loop inset by `baseplateHoleInsetMm`), so it keeps its distance from the wall wherever it goes. A drag walks
 * the hole along that line from where it stands toward the pointer's nearest point on it, in `SLIDE_STEP_MM`
 * steps, and stops at the last clear place before what blocks it (`slideBlockerAt`): a socket footprint (its
 * boss disc touching one, `socketHitBy`), or for a faceplate hole in Grow Outline the PCB its boss would cut into,
 * the rule the builder skips a faceplate boss by there (`checkHalfBosses`; in Bump at Screws the wall steps round
 * it instead, so the half publishes no PCB to block by). A placed baseplate hole is fitted off the PCB by
 * the builder (`settlePlacedBaseplate`), so the PCB does not block its slide. A hole that starts blocked walks off
 * freely and stops at the next block. A faceplate hole is one placement for both halves: it walks the left half's
 * line alone, and the right half builds its mirror. A baseplate hole under the side rule's Both: the same hole on
 * the other half walks to the mirror of the first's place on its own line, and where either stops the other is
 * pulled back to the mirror of that place, so the two stay mirrors and both clear.
 *
 * A placed baseplate set is built where the user put it (`settlePlacedBaseplate`), with the default's wall
 * rules only: it follows a wall-bottom edit or a wall step round a boss the way the default does, and is fitted
 * to the wall over the boss's whole height. It bypasses the default's collision split.
 *
 * Pure functions: plan-space geometry only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { offsetPolygon2D } from '../../enclosure';
import type { LoopPoint } from '../../shell/shellEdits';
import { holdBaseplateInset, loopArcs, socketHitBy, type LoopArcs } from './flatEdits.fasteners';
import { reprojectWithinReach } from './flatEdits.fastenerFollow';
import type { BossColumnSpec, BossWallModel } from './flatEdits.bossFit';
import { bossPcbReachMm, type PcbKeepOut } from './flatEdits.pcbClearance';
import { fitBaseplateBosses } from './flatEdits.baseplateFit';

/** The step a slide walks along its locus, mm: fine enough that a stop is within 0.1 mm of the footprint. */
const SLIDE_STEP_MM = 0.1;

/** What stands in a slid hole's way: a socket footprint, or the PCB. */
export type SlideBlocker = 'socket' | 'pcb';

/** What a hole's boss meets at `p`: a socket footprint within `bossRadiusMm`, else the PCB its boss reaches into
 * (`pcb` given for the faceplate set where the half publishes one, Grow Outline: `checkHalfBosses` skips a
 * faceplate boss that reaches into it at all), else nothing. */
export function slideBlockerAt(
  p: LoopPoint,
  bossRadiusMm: number,
  footprints: readonly (readonly LoopPoint[])[],
  pcb: { keepOut: PcbKeepOut; column: BossColumnSpec } | null,
): SlideBlocker | null {
  if (socketHitBy(p, bossRadiusMm, footprints) >= 0) return 'socket';
  if (pcb && bossPcbReachMm(p, pcb.column, pcb.keepOut) > 1e-6) return 'pcb';
  return null;
}

/** A hole mid-slide on one half: its arc on the locus, and whether it has stood on a clear place yet. */
interface LocusSlideState {
  s: number;
  clearSeen: boolean;
}

/** Where a walk ends: the arc and its point, whether a block stopped it short, and what stopped it or stands at its
 * end. */
export interface LocusSlideResult extends LocusSlideState {
  position: LoopPoint;
  stopped: boolean;
  blocker: SlideBlocker | null;
}

/** One half's slide: its locus, the hole's state on it, and what blocks a place. */
export interface HalfSlide {
  arcs: LoopArcs;
  state: LocusSlideState;
  blockerAt: (p: LoopPoint) => SlideBlocker | null;
}

/** The slide state of a hole standing at `hole`: its nearest arc on the locus. */
export function startSlide(arcs: LoopArcs, hole: LoopPoint, blockerAt: HalfSlide['blockerAt']): LocusSlideState {
  const s = arcs.arcOf(hole);
  return { s, clearSeen: blockerAt(arcs.at(s)) === null };
}

/** Walks `deltaMm` along the locus from where the hole stands (`half.state`), by the file header's stop rule. */
function walkLocus(half: HalfSlide, deltaMm: number): LocusSlideResult {
  const { arcs, state, blockerAt } = half;
  const sign = Math.sign(deltaMm);
  const reach = Math.abs(deltaMm);
  let s = state.s;
  let clearSeen = state.clearSeen;
  for (let walked = SLIDE_STEP_MM; walked < reach + SLIDE_STEP_MM; walked += SLIDE_STEP_MM) {
    const next = state.s + sign * Math.min(walked, reach);
    const blocker = blockerAt(arcs.at(next));
    if (blocker && clearSeen) return { s, clearSeen, position: arcs.at(s), stopped: true, blocker };
    s = next;
    if (!blocker) clearSeen = true;
  }
  const position = arcs.at(s);
  return { s, clearSeen, position, stopped: false, blocker: blockerAt(position) };
}

/** Walks toward the locus point nearest `target`, the shorter way round. */
function walkToward(half: HalfSlide, target: LoopPoint): LocusSlideResult {
  return walkLocus(half, half.arcs.signedArc(half.state.s, half.arcs.arcOf(target)));
}

/**
 * One pointer move of a slide on every half in scope: `active` walks toward `target` (in its own frame), each
 * of `mirrored` toward the mirror (`mirror`) of where the active hole got to. Where a mirrored half stops short,
 * the active hole is walked again only as far as the mirror of that stop, and the rest follow it there.
 */
export function slideHalves(
  active: HalfSlide,
  mirrored: readonly HalfSlide[],
  target: LoopPoint,
  mirror: (p: LoopPoint) => LoopPoint,
): { active: LocusSlideResult; mirrored: LocusSlideResult[] } {
  let lead = walkToward(active, target);
  let rest = mirrored.map((h) => walkToward(h, mirror(lead.position)));
  const shortIdx = rest.findIndex((r) => r.stopped);
  if (shortIdx >= 0) {
    lead = walkToward(active, mirror(rest[shortIdx].position));
    rest = mirrored.map((h) => walkToward(h, mirror(lead.position)));
  }
  return { active: lead, mirrored: rest };
}

/** A loop as a locus's arcs, or `null` for fewer than three points. */
export const locusArcsOf = (locus: readonly LoopPoint[] | null | undefined): LoopArcs | null =>
  (locus && locus.length >= 3 ? loopArcs(locus) : null);

const insetLoop = (loop: readonly LoopPoint[], insetMm: number): LoopPoint[] =>
  (loop.length < 3 ? [] : offsetPolygon2D(loop.map((p) => new THREE.Vector2(p.x, p.y)), -insetMm).map((v) => ({ x: v.x, y: v.y })));

/** The two lines a slid hole keeps to (`HalfFastenerLayout.slideLoci`): the plate outline inset by the boss
 * inset, and the walls' bottom loop inset by the baseplate holes' inset, both before any wall step. */
export function fastenerSlideLoci(
  plateOuter: readonly LoopPoint[],
  bottom: readonly LoopPoint[],
  insetMm: number,
  baseplateInsetMm: number,
): { faceplate: LoopPoint[]; baseplate: LoopPoint[] } {
  return { faceplate: insetLoop(plateOuter, insetMm), baseplate: insetLoop(bottom, baseplateInsetMm) };
}

interface PlacedBaseplateInput<T extends LoopPoint> {
  /** The user's baseplate holes, where they were put: on the step-free bottom loop's locus. */
  placed: readonly T[];
  /** The walls' bottom loop before any wall step, and the loop the half is built with. */
  stepFreeBottom: readonly LoopPoint[];
  bottom: readonly LoopPoint[];
  baseplateInsetMm: number;
  /** The faceplate holes the half builds (a baseplate boss keeps its distance from them). */
  faceplate: readonly LoopPoint[];
  wall: BossWallModel;
  column: BossColumnSpec;
  twinSeparationMm: number;
  bossDiameterMm: number;
  pcb: PcbKeepOut | null;
}

/**
 * A placed baseplate set as the half builds it: each hole followed to a wall step round a boss (or a wall-bottom
 * edit) the way the default is (`reprojectWithinReach`, a no-op where the wall is where the hole was put), fitted
 * to the wall (`fitBaseplateBosses`, which leaves a hole that keeps the wall where it is) and held to its ring.
 * `unfit` lists the holes the fit found no place for; the half skips and names them.
 */
export function settlePlacedBaseplate<T extends LoopPoint>(input: PlacedBaseplateInput<T>): { holes: T[]; unfit: number[] } {
  const followed = reprojectWithinReach(input.placed, input.stepFreeBottom, input.bottom, input.baseplateInsetMm);
  const fit = fitBaseplateBosses(
    followed, input.faceplate, input.wall, input.column, input.baseplateInsetMm, input.twinSeparationMm, input.bossDiameterMm, input.pcb,
  );
  return { holes: holdBaseplateInset(fit.holes, input.bottom, input.baseplateInsetMm), unfit: fit.unfit };
}
