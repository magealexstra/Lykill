/**
 * flatEdits.fastenerFollow.ts -- the screw holes under plate and wall-bottom edits.
 *
 * The rule:
 *   1. Which holes exist, and roughly where, is chosen on the UNEDITED derived outline (the solve,
 *      collision split, re-projection and socket slide, run by `buildSideEnclosure` on that outline), so
 *      an edit never adds, drops or swaps a hole. Those positions are the anchors.
 *   2. Each anchor then follows the EDITED wall at its own place (`followEditedWall`): the hole's foot on
 *      the derived outline is the wall point it belongs to; that point is carried out along the derived
 *      wall's normal to where the edited wall now stands, the hole moves by the same amount, and is then
 *      re-projected to exactly the boss inset from the edited wall. So at that loop the boss still
 *      overlaps the wall's inner face by what it did unedited. A hole whose distance to the wall the edit
 *      does not change is returned as it is, to the bit. A followed hole whose boss would touch a socket
 *      footprint slides along the edited wall's inset locus, as the solve does. The baseplate holes follow
 *      the walls' bottom loop the same way, and are then fitted to the wall over the boss's whole height
 *      (`flatEdits.baseplateFit.ts`): a leaning wall can leave a boss out of it above the loop it was
 *      inset from. A boss reaching into the PCB's outline slides along its line clear of it, or
 *      the wall steps out for it (`flatEdits.pcbClearance.ts`, `flatEdits.wallSteps.ts`).
 *      A hole the follow moved never stands where its boss's box meets a part's box or a cutter's hole
 *      (`taken`, the test the screw rule places by, `flatEdits.screwAnchors.ts`): it stands at the nearer end
 *      of the taken span along the edited wall's line, as the placement does. No free place on the line is
 *      reported (`noFreeWall`) and the hole stays where the follow put it. A baseplate hole a wall-bottom edit moves
 *      (`reprojectWithinReach`) and a baseplate boss the wall fit moves (`fitBaseplateBosses`) read `taken` the same way.
 *   3. No two holes closer than a boss diameter. The dots gizmo refuses a drag that would do it
 *      (`fastenerEditAcceptor`, handed to `constrainLoopOffset`), the same way it refuses a folding move.
 *   4. User-placed holes keep their place along the wall: each goes onto the active line (the step-free
 *      outline inset by the boss inset, whichever plate edit made it; in Bump at Screws Grow Outline's line) along
 *      the wall's normal (`placedHolesOnLine`), and a wall step round a boss carries them as it carries the defaults
 *      (`buildSideEnclosure`). A plate drag is judged on the holes that rule gives on the dragged outline (rule 3).
 *   5. The faceplate holes are the left half's: a right half builds the left's mirrored in x, never followed to its
 *      own wall (`useEnclosureGeometries.sideBuilder.read.ts`); there the follow places only its baseplate twins.
 *
 * Pure functions: plan-space geometry only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { offsetPolygon2D, projectPointToPerimeterInset } from '../../enclosure';
import type { LoopPoint } from '../../shell/shellEdits';
import { distanceToLoop, loopArcs, slideClearOfSockets, socketHitBy, type LoopArcs, closestOnLoop } from './flatEdits.fasteners';
import { readBossOnWall, readHiddenRunOnWall, type BossColumnSpec } from './flatEdits.bossFit';
import { bossPcbReachMm, isClearOfPcb, slideAlongLine, type PcbKeepOut } from './flatEdits.pcbClearance';
import type { FastenerHole, HalfFastenerLayout } from './flatEdits.types';
import { fitBaseplateBosses } from './flatEdits.baseplateFit';
import { LoopSegmentIndex } from '../../enclosure/loopSegmentIndex';
import { TAKEN_STEP_MM } from './flatEdits.screwAnchors';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';

/** A hole whose distance to the wall an edit changes by no more than this is not moved (mm). The same
 * test `buildSideEnclosure` applies to the baseplate bosses under a bottom push. */
const FOLLOW_REACH_EPS_MM = 1e-4;

/** How far behind its start a ray may meet the edited wall and still count (mm): the edited loop never
 * stands inside the derived one by more than the edit layer's own tolerance (`shellEdits.constrain`). */
const RAY_BACK_TOLERANCE_MM = 1e-3;

/** How much under a boss diameter two holes may stand before they count as too close (mm):
 * absorbs floating-point noise only. */
const SPACING_TOLERANCE_MM = 1e-6;

const toVectors = (loop: readonly LoopPoint[]): THREE.Vector2[] => loop.map((p) => new THREE.Vector2(p.x, p.y));

/**
 * The nearest place to `hole` along `line` (a wall's inset locus), both ways, `TAKEN_STEP_MM` apart, where `clear`
 * holds: the end of the span the hole stands in, on the side it is nearer. `hole` itself where it is clear; `null` where
 * no place on the whole line is.
 */
function nearestClearOnLine<T extends LoopPoint>(hole: T, line: readonly LoopPoint[], clear: (p: LoopPoint) => boolean): T | null {
  if (clear(hole)) return hole;
  if (line.length < 3) return null;
  const arcs = loopArcs(line);
  const s0 = arcs.arcOf(hole);
  for (let step = 1; step * TAKEN_STEP_MM <= arcs.perimeter / 2; step++) {
    for (const sign of [1, -1]) {
      const p = arcs.at(s0 + sign * step * TAKEN_STEP_MM);
      if (clear(p)) return { ...hole, x: p.x, y: p.y };
    }
  }
  return null;
}

/** The nearest distance along the ray `o + lambda * (nx, ny)`, `lambda >= -RAY_BACK_TOLERANCE_MM`, at
 * which it meets the loop; `null` when it never does. */
function firstRayHit(loop: readonly LoopPoint[], o: LoopPoint, nx: number, ny: number): number | null {
  let best: number | null = null;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const den = nx * ey - ny * ex;
    if (Math.abs(den) < 1e-12) continue;
    const qx = a.x - o.x;
    const qy = a.y - o.y;
    const lambda = (qx * ey - qy * ex) / den;
    const u = (qx * ny - qy * nx) / den;
    if (u < 0 || u > 1 || lambda < -RAY_BACK_TOLERANCE_MM) continue;
    if (best === null || lambda < best) best = lambda;
  }
  return best;
}

/**
 * One hole, anchored `insetMm` inside `derived`, moved to the same inset from `edited` at its own place
 * (rule 2 of the file header). Returns `hole` itself when the edit does not reach it.
 */
function followEditedWall<T extends LoopPoint>(
  hole: T,
  derived: readonly LoopPoint[],
  edited: readonly LoopPoint[],
  insetMm: number,
  onRayMiss: () => void,
): T {
  if (edited === derived || edited.length < 3 || derived.length < 3) return hole;
  const foot = closestOnLoop(derived, hole);
  const reach = distanceToLoop(edited, hole) - foot.d;
  if (Math.abs(reach) <= FOLLOW_REACH_EPS_MM) return hole;
  const p = new THREE.Vector2(hole.x, hole.y);
  if (foot.d > 1e-9) {
    const nx = (foot.x - hole.x) / foot.d;
    const ny = (foot.y - hole.y) / foot.d;
    // A wall pulled inward is inside the foot, so the ray is cast the opposite way for it.
    // Only a normal line meeting the edited wall nowhere is a miss, and that is named.
    const forward = firstRayHit(edited, foot, nx, ny);
    const backward = forward === null ? firstRayHit(edited, foot, -nx, -ny) : null;
    if (forward === null && backward === null) onRayMiss();
    const lambda = forward ?? (backward === null ? Math.max(0, reach) : -backward);
    p.x += nx * lambda;
    p.y += ny * lambda;
  }
  projectPointToPerimeterInset(p, toVectors(edited), insetMm);
  return { ...hole, x: p.x, y: p.y };
}

/**
 * RULE 4 (see the file header), read here alone: the user's placed faceplate holes, each moved along the wall's normal
 * onto the line `insetMm` inside `line` (the step-free outline). The builder builds them there and the dots gizmo's
 * acceptor judges a plate drag by them.
 */
export function placedHolesOnLine<T extends LoopPoint>(placed: readonly T[], line: readonly LoopPoint[], insetMm: number): T[] {
  if (line.length < 3) return placed.slice();
  const loop = toVectors(line);
  return placed.map((f) => {
    const p = new THREE.Vector2(f.x, f.y);
    projectPointToPerimeterInset(p, loop, insetMm);
    return { ...f, x: p.x, y: p.y };
  });
}

/** The collision line for placed holes a line of fewer than three points cannot hold (`placedHolesOnLine` then returns
 * them where they were put); none when the line holds them or there are none. */
export function placedHolesUnprojectedLines(placedCount: number, line: readonly LoopPoint[]): string[] {
  if (placedCount === 0 || line.length >= 3) return [];
  return [`${placedCount} placed screw(s) stay where they were put: the wall outline they belong on has ${line.length} point(s), too few to hold a line`];
}

/** The step the baseplate twin walks away from its faceplate twin (mm). */
const TWIN_STEP_MM = 0.1;

/** The baseplate holes' line: the bottom loop inset by their inset, with its arc lengths. */
function baseLocusArcs(bottom: readonly LoopPoint[], baseInsetMm: number): LoopArcs {
  return loopArcs(offsetPolygon2D(toVectors(bottom), -baseInsetMm).map((v) => ({ x: v.x, y: v.y })));
}

/** The other holes of the half a baseplate twin keeps its distance from (`placeBaseplateTwin`), and where a boss's
 * box meets a part's box or a cutter's hole (`taken`), which it keeps off too. */
interface TwinObstacles {
  faces: readonly LoopPoint[];
  bases: readonly LoopPoint[];
  taken?: (p: LoopPoint) => boolean;
}

/**
 * Where a baseplate hole goes when its faceplate twin moves from `faceBefore` to `face`. It slides the same arc length along its own line (the bottom loop inset by
 * `baseInsetMm`), not by the same vector: at a corner the same vector re-inset lands the twin back
 * beside its faceplate hole (reviung61: 0.48 mm, the two bosses and the wall closing a loop, walls plus
 * bosses genus 3). Then, while it stands closer than `minSeparationMm` to its faceplate twin -- or to
 * any of `others` (the half's other faceplate holes and baseplate holes: on reviung61 with M3 a twin
 * walked clear of its own faceplate hole onto the next one, 0.56 mm from it, the two bosses 250 mm3 in each
 * other) -- it walks along its line to the first place clear of
 * all of them, each way, and takes the one nearer its faceplate hole, its own side on a tie. With only
 * its own faceplate hole near, that is the walk away from it on its own side. A twin already
 * clear of them all whose faceplate hole did not move is returned as it is, to the bit.
 */
function placeBaseplateTwin<T extends LoopPoint>(
  base: T,
  faceBefore: LoopPoint,
  face: LoopPoint,
  arcs: LoopArcs,
  bottom: readonly LoopPoint[] | LoopSegmentIndex,
  baseInsetMm: number,
  minSeparationMm: number,
  others?: TwinObstacles,
): T {
  const moved = face.x !== faceBefore.x || face.y !== faceBefore.y;
  const clearOf = (p: LoopPoint, q: LoopPoint): boolean => Math.hypot(p.x - q.x, p.y - q.y) >= minSeparationMm - SPACING_TOLERANCE_MM;
  const apart = (p: LoopPoint): boolean =>
    clearOf(p, face) && (!others || (others.faces.every((q) => clearOf(p, q)) && others.bases.every((q) => clearOf(p, q)) && !others.taken?.(p)));
  if (!moved && apart(base)) return base;
  const loop = bottom instanceof LoopSegmentIndex ? bottom : toVectors(bottom);
  const place =(s: number): LoopPoint => {
    const q = arcs.at(s);
    const v = new THREE.Vector2(q.x, q.y);
    projectPointToPerimeterInset(v, loop, baseInsetMm);
    return { x: v.x, y: v.y };
  };
  const sFace0 = arcs.arcOf(faceBefore);
  const sBase0 = arcs.arcOf(base);
  const delta = arcs.signedArc(sFace0, arcs.arcOf(face));
  const sideArc = arcs.signedArc(sFace0, sBase0);
  const dir = sideArc !== 0 ? Math.sign(sideArc) : delta >= 0 ? -1 : 1;
  const s0 = sBase0 + delta;
  const start: LoopPoint = moved ? place(s0) : base;
  if (apart(start)) return { ...base, x: start.x, y: start.y };
  // The first clear place walking each way. With only its own faceplate hole to clear, its own side is
  // the answer (the other side's first clear place is as far or further from the hole). With others, the
  // one nearer its own faceplate hole, its own side on a tie.
  const firstClear = (side: number): LoopPoint | null => {
    for (let walked = TWIN_STEP_MM; walked <= arcs.perimeter / 2; walked += TWIN_STEP_MM) {
      const p = place(s0 + side * walked);
      if (apart(p)) return p;
    }
    return null;
  };
  const ownSide = firstClear(dir);
  const otherSide = others ? firstClear(-dir) : null;
  const toFace = (p: LoopPoint): number => Math.hypot(p.x - face.x, p.y - face.y);
  const pick = ownSide && otherSide
    ? (toFace(otherSide) < toFace(ownSide) - TWIN_STEP_MM ? otherSide : ownSide)
    : ownSide ?? otherSide ?? start;
  return { ...base, x: pick.x, y: pick.y };
}

/** The pair of hole sets a half builds its bosses at. */
export interface FollowedHoles<T extends LoopPoint> {
  baseplate: T[];
  faceplate: T[];
}

export interface FollowHalfInput<T extends LoopPoint> {
  /** The holes chosen on the unedited outline. */
  anchors: FollowedHoles<T>;
  /** The plate outline: derived and edited (the same array when nothing is edited). */
  derivedPlate: readonly LoopPoint[];
  editedPlate: readonly LoopPoint[];
  /** The walls' bottom loop carried down from each (before any wall-bottom edit). */
  derivedBottom: readonly LoopPoint[];
  editedBottom: readonly LoopPoint[];
  insetMm: number;
  /** The baseplate holes' inset, when it is not `insetMm` (`baseplateHoleInsetMm`). */
  baseplateInsetMm?: number;
  /** The radius a faceplate boss keeps clear of the socket footprints with: its column's, widened by the
   * draft down to the socket bodies' bottom (`buildSideEnclosure`). */
  bossRadiusMm: number;
  /** The boss's radius where it can meet a socket body (`slideClearOfSockets`); the bare radius if none. */
  draftedSocketRadiusMm?: number;
  socketFootprints?: readonly (readonly LoopPoint[])[] | null;
  /** How far apart a faceplate hole and its baseplate twin stand at least (`placeBaseplateTwin`); 0 (the
   * default) where the two bosses stack in one column. */
  twinSeparationMm?: number;
  /** Where a boss's box meets a part's box or a cutter's hole (`bossTakenBy`): a hole the follow moved does not stand there. */
  taken?: (p: LoopPoint) => boolean;
}

/** The holes of a half the follow found no free place on the wall for, by index: faceplate holes and baseplate holes. */
export interface FollowNoFreeWall {
  faceplate: number[];
  baseplate: number[];
}

/** The collision lines for the holes the follow found no free wall for: the hole is named as `label` (a screw, a placed screw). */
export function followNoFreeWallLines(noFreeWall: FollowNoFreeWall, label: string): string[] {
  const line = (which: string, i: number): string => `${which}${label} ${i} follows the edited wall and the parts' boxes and cuts take the whole wall: it has no free wall`;
  return [...noFreeWall.faceplate.map((i) => line('', i)), ...noFreeWall.baseplate.map((i) => line('baseplate ', i))];
}

/** The collision lines for the holes whose ray along the derived wall's normal met no edited wall (`followEditedWall`):
 * each is carried by the wall's shift alone and then re-projected onto the edited wall's line; `label` names the hole. */
export function followRayMissLines(rayMissed: FollowNoFreeWall, label: string): string[] {
  const line = (which: string, i: number): string => `${which}${label} ${i} follows the edited wall but the wall's normal through it meets no edited wall: it is carried by the wall's shift and re-projected onto the edited wall`;
  return [...rayMissed.faceplate.map((i) => line('', i)), ...rayMissed.baseplate.map((i) => line('baseplate ', i))];
}

/**
 * Every hole of a half followed to its edited wall: the faceplate holes to the plate outline, the
 * baseplate holes to the bottom loop. A followed faceplate hole whose boss would touch a socket slides
 * along the edited wall's inset locus, and its baseplate twin moves with it (`placeBaseplateTwin`),
 * the socket rule of `buildSideEnclosure`. `unclearable` lists the holes no position along the wall
 * clears; they are kept where the follow put them. A hole the follow moved then stands clear of `taken` at the nearer
 * end of its span along the edited wall's line, clear of the sockets too (a faceplate hole); `noFreeWall` lists
 * those with no such place, kept where they are.
 */
export function followHalfFasteners<T extends LoopPoint>(
  input: FollowHalfInput<T>,
): FollowedHoles<T> & { unclearable: number[]; noFreeWall: FollowNoFreeWall; rayMissed: FollowNoFreeWall } {
  const { anchors, insetMm, bossRadiusMm, taken } = input;
  const drafted = input.draftedSocketRadiusMm ?? bossRadiusMm;
  const baseInsetMm = input.baseplateInsetMm ?? insetMm;
  const rayMissed: FollowNoFreeWall = { faceplate: [], baseplate: [] };
  const faceplate = anchors.faceplate.map((f, i) => followEditedWall(f, input.derivedPlate, input.editedPlate, insetMm, () => rayMissed.faceplate.push(i)));
  const baseplate = anchors.baseplate.map((f, i) => followEditedWall(f, input.derivedBottom, input.editedBottom, baseInsetMm, () => rayMissed.baseplate.push(i)));
  const unclearable: number[] = [];
  const noFreeWall: FollowNoFreeWall = { faceplate: [], baseplate: [] };
  const footprints = input.socketFootprints;
  const hasSockets = !!footprints && footprints.length > 0;
  let baseArcs: LoopArcs | null = null;
  // The baseplate twin of faceplate hole `i`, carried from where its faceplate hole stood to where it stands now.
  const carryTwin = (i: number, from: LoopPoint): void => {
    const base = baseplate.at(i);
    if (!base) return;
    baseArcs ??= baseLocusArcs(input.editedBottom, baseInsetMm);
    baseplate[i] = placeBaseplateTwin(base, from, faceplate[i], baseArcs, input.editedBottom, baseInsetMm, input.twinSeparationMm ?? 0, {
      faces: faceplate.filter((_, j) => j !== i),
      bases: baseplate.filter((_, j) => j !== i),
      taken,
    });
  };
  if (hasSockets) {
    let locus: LoopPoint[] | null = null;
    faceplate.forEach((face, i) => {
      if (face === anchors.faceplate[i] || socketHitBy(face, drafted, footprints) < 0) return;
      locus ??= offsetPolygon2D(toVectors(input.editedPlate), -insetMm).map((v) => ({ x: v.x, y: v.y }));
      const slid = slideClearOfSockets(face, locus, footprints, bossRadiusMm, drafted);
      if (!slid) {
        unclearable.push(i);
        return;
      }
      faceplate[i] = { ...face, x: slid.position.x, y: slid.position.y };
      carryTwin(i, face);
    });
  }
  if (taken) {
    const faceLine = offsetPolygon2D(toVectors(input.editedPlate), -insetMm).map((v) => ({ x: v.x, y: v.y }));
    const baseLine = offsetPolygon2D(toVectors(input.editedBottom), -baseInsetMm).map((v) => ({ x: v.x, y: v.y }));
    const faceClear = (p: LoopPoint): boolean => !taken(p) && !(hasSockets && socketHitBy(p, drafted, footprints) >= 0);
    faceplate.forEach((face, i) => {
      if (face === anchors.faceplate[i] || unclearable.includes(i)) return;
      const placed = nearestClearOnLine(face, faceLine, faceClear);
      if (!placed) noFreeWall.faceplate.push(i);
      else if (placed !== face) {
        faceplate[i] = placed;
        carryTwin(i, face);
      }
    });
    baseplate.forEach((base, i) => {
      if (base === anchors.baseplate[i]) return;
      const placed = nearestClearOnLine(base, baseLine, (p) => !taken(p));
      if (placed) baseplate[i] = placed;
      else noFreeWall.baseplate.push(i);
    });
  }
  return { baseplate, faceplate, unclearable, noFreeWall, rayMissed };
}

/**
 * The baseplate holes under a wall-bottom edit: a boss the push reaches (its
 * distance to the edited loop differs from its distance to the derived one) is re-projected to the
 * inset from the edited loop; one it does not reach is returned as it is. With `taken` a re-projected hole stands at
 * the nearer end of the taken span along the edited loop's inset line, as the follow's holes do; one with no free
 * place on the line stays where the re-projection put it, and the build names it (`bossesInKeepOuts`).
 */
export function reprojectWithinReach<T extends LoopPoint>(
  holes: readonly T[],
  derived: readonly LoopPoint[],
  edited: readonly LoopPoint[],
  insetMm: number,
  taken?: (p: LoopPoint) => boolean,
): T[] {
  if (edited === derived || edited.length < 3) return holes.slice();
  const loop = toVectors(edited);
  const line = taken ? offsetPolygon2D(loop, -insetMm).map((v) => ({ x: v.x, y: v.y })) : null;
  return holes.map((f) => {
    if (Math.abs(distanceToLoop(edited, f) - distanceToLoop(derived, f)) <= FOLLOW_REACH_EPS_MM) return f;
    const p = new THREE.Vector2(f.x, f.y);
    projectPointToPerimeterInset(p, loop, insetMm);
    const projected = { ...f, x: p.x, y: p.y };
    return line && taken ? nearestClearOnLine(projected, line, (q) => !taken(q)) ?? projected : projected;
  });
}

export interface SettleSolvedInput<T extends LoopPoint> {
  /** The rule's holes, index for index: the faceplate hole and its baseplate twin. */
  anchors: FollowedHoles<T>;
  /** The line the faceplate holes sit on: the outline inset by the boss inset. */
  faceLocus: readonly LoopPoint[];
  /** The walls' bottom loop the baseplate holes are inset from, and their inset. */
  bottom: readonly LoopPoint[];
  /** The solve's own index of `bottom` (`solveHalfAnchors`), which the twins' re-projection reads in place of walking
   * the loop; absent for holes that did not come from a solve (a carried set), which walk the loop as before. */
  bottomIndex?: LoopSegmentIndex;
  baseplateInsetMm: number;
  bossDiameterMm: number;
  socketFootprints: readonly (readonly LoopPoint[])[];
  /** How far apart a faceplate hole and its baseplate twin stand at least (`placeBaseplateTwin`); 0
   * where the two bosses stack in one column. */
  twinSeparationMm: number;
  /** Whether two holes closer than a boss diameter share one screw (the solve on the unedited
   * outline); off on a right half building the board's set, so the halves keep the same holes. */
  mergeClose: boolean;
  /** The PCB the faceplate bosses keep clear of, and their column; absent with no
   * PCB rendered. */
  pcb?: { keepOut: PcbKeepOut; column: BossColumnSpec } | null;
  /** Where a boss's box meets a part's box or a cutter's hole: the PCB slide and the twins keep off it. */
  taken?: (p: LoopPoint) => boolean;
}

/** The rule's holes once settled: the kept pair, whether any kept hole slid and the dropped (merged) holes. */
export type SettledHoles<T extends LoopPoint> = FollowedHoles<T> & {
  /** Whether any kept hole slid. */
  anySlid: boolean;
  dropped: number[];
};

/**
 * The rule's holes settled on Grow Outline's line, in both screw modes (the outline grows so the bosses clear the
 * sockets, and no hole slides along the wall for them): the PCB slide, the merge of holes within a boss
 * diameter (`mergeClose`; only a guard, which the caller names), and each baseplate twin placed by its faceplate hole.
 */
export function settleSolvedHoles<T extends LoopPoint>(input: SettleSolvedInput<T>): SettledHoles<T> {
  const radius = input.bossDiameterMm / 2;
  const arcs = baseLocusArcs(input.bottom, input.baseplateInsetMm);
  const faceplate = input.anchors.faceplate.slice();
  const baseplate = input.anchors.baseplate.slice();
  const slidMm = faceplate.map(() => 0);
  // A faceplate boss reaching into the PCB's outline slides along the same line to the
  // nearest place clear of it, still clear of the sockets and a boss diameter from the other holes. With
  // none within `PCB_SLIDE_MAX_MM` it stays; the wall steps out for it (`flatEdits.pcbClearance.ts`).
  const pcb = input.pcb;
  if (pcb) {
    const faceArcs = loopArcs(input.faceLocus);
    faceplate.forEach((face, i) => {
      if (isClearOfPcb(bossPcbReachMm(face, pcb.column, pcb.keepOut))) return;
      const ok = (p: LoopPoint): boolean =>
        isClearOfPcb(bossPcbReachMm(p, pcb.column, pcb.keepOut))
        && socketHitBy(p, radius, input.socketFootprints) < 0
        && !input.taken?.(p)
        && faceplate.every((q, j) => j === i || Math.hypot(p.x - q.x, p.y - q.y) >= input.bossDiameterMm - SPACING_TOLERANCE_MM);
      const slid = slideAlongLine(face, faceArcs, ok);
      if (!slid) return;
      slidMm[i] += slid.slidMm;
      faceplate[i] = { ...face, x: slid.position.x, y: slid.position.y };
    });
  }
  const dropped: number[] = [];
  if (input.mergeClose) {
    const taken: number[] = [];
    const order = faceplate.map((_, i) => i).sort((a, b) => slidMm[a] - slidMm[b] || a - b);
    for (const i of order) {
      const close = taken.some((j) => Math.hypot(faceplate[i].x - faceplate[j].x, faceplate[i].y - faceplate[j].y) < input.bossDiameterMm - SPACING_TOLERANCE_MM);
      if (close) dropped.push(i);
      else taken.push(i);
    }
  }
  const keep = (_: T, i: number): boolean => !dropped.includes(i);
  // The twins, once every kept faceplate hole has its place: each keeps
  // clear of the kept faceplate holes and the kept baseplate holes, not only its own.
  baseplate.forEach((base, i) => {
    if (!base || !keep(base, i)) return;
    baseplate[i] = placeBaseplateTwin(base, input.anchors.faceplate[i], faceplate[i], arcs, input.bottomIndex ?? input.bottom, input.baseplateInsetMm, input.twinSeparationMm, {
      faces: faceplate.filter((f, j) => j !== i && keep(f, j)),
      bases: baseplate.filter((b, j) => j !== i && keep(b, j)),
      taken: input.taken,
    });
  });
  return {
    faceplate: faceplate.filter(keep),
    baseplate: baseplate.filter(keep),
    anySlid: slidMm.some((s, i) => s > 0 && !dropped.includes(i)),
    dropped: dropped.sort((a, b) => a - b),
  };
}

/** The smallest distance between any two holes of a set (Infinity with fewer than two). */
function minHoleSpacingMm(holes: readonly LoopPoint[]): number {
  let best = Infinity;
  for (let i = 0; i < holes.length; i++) {
    for (let j = i + 1; j < holes.length; j++) {
      best = Math.min(best, Math.hypot(holes[i].x - holes[j].x, holes[i].y - holes[j].y));
    }
  }
  return best;
}

/** Rule 3: no two holes closer than a boss diameter. */
export const holesSpacedApart = (holes: readonly LoopPoint[], bossDiameterMm: number): boolean =>
  minHoleSpacingMm(holes) >= bossDiameterMm - SPACING_TOLERANCE_MM;

export interface FastenerEditAcceptorInput {
  /** Which loop the drag edits, and on which half. */
  target: 'plate' | 'wallBottom';
  side: HalfSide;
  layout: HalfFastenerLayout;
  /** The loop the edit is measured against (`plateOutline{Side}.derived` or `wallBottomOutline{Side}.derived`). */
  derived: readonly LoopPoint[];
  /** The faceplate's one placement (`fastenerPositions`, the left half's frame), when there is one. */
  placed?: readonly FastenerHole[] | null;
  socketFootprints?: readonly (readonly LoopPoint[])[] | null;
}

/**
 * What the dots gizmo hands `constrainLoopOffset` as its extra test (rules 3 and 4): given a candidate
 * edited loop, true when the holes that loop would give are sound.
 *   - Plate, a right half: it builds the left's faceplate holes mirrored, which no plate drag of its own moves, so
 *     nothing is refused for them.
 *   - Plate, no placed holes: the anchors followed to the candidate outline are a boss diameter apart.
 *   - Plate, placed holes: the holes rule 4 puts on the candidate outline's line (`placedHolesOnLine`, as the builder
 *     builds them) are a boss diameter apart. In Bump at Screws they keep the screws' line (`screwLine`), which no
 *     plate drag moves, so nothing is refused for them.
 *   - Wall bottom: the baseplate holes the half builds (the defaults re-projected under the candidate bottom, or
 *     the placed set where it is), fitted to the wall it makes against the faceplate holes the half builds
 *     (`flatEdits.baseplateFit.ts`), are a boss diameter apart; every baseplate boss that has a place on the
 *     unedited wall still has one, and every faceplate boss that keeps the unedited wall still keeps it
 *     (a push that leaves a boss out of the wall is refused).
 */
export function fastenerEditAcceptor(input: FastenerEditAcceptorInput): (loop: readonly LoopPoint[]) => boolean {
  const { target, layout, derived, placed } = input;
  const diameter = layout.bossDiameterMm;
  if (target === 'wallBottom') {
    const fit = layout.bossWall;
    // The holes the half builds: a placed baseplate set stays where it was put under a bottom edit.
    const faces = layout.builtFaceplate;
    const holesOn = (loop: readonly LoopPoint[]) => layout.placedBaseplate
      ?? reprojectWithinReach(layout.baseplate, derived, loop, layout.baseplateInsetMm, layout.taken);
    const readOn = (loop: readonly LoopPoint[]) => {
      const wall = { ...fit.wall, bottom: loop };
      const holes = holesOn(loop);
      const base = fitBaseplateBosses(holes, faces, wall, fit.base, layout.baseplateInsetMm, fit.twinSeparationMm, diameter, null, layout.taken);
      return {
        holes: base.holes,
        baseOk: holes.map((_, i) => !base.unfit.includes(i)),
        // A hidden screw keeps its run from the open bottom, not a boss in the wall.
        faceOk: faces.map((f) => (fit.faceRun ? readHiddenRunOnWall(f, wall, fit.faceRun).ok : readBossOnWall(f, wall, fit.face).ok)),
      };
    };
    // A boss that fails on the unedited wall already is not the drag's doing: it does not refuse it.
    const before = readOn(derived);
    return (loop) => {
      // A loop not paired with the wall's top ring cannot be read: only the spacing is held.
      if (loop.length !== fit.wall.top.length) return holesSpacedApart(holesOn(loop), diameter);
      const now = readOn(loop);
      return holesSpacedApart(now.holes, diameter)
        && now.baseOk.every((ok, i) => ok || !before.baseOk[i])
        && now.faceOk.every((ok, i) => ok || !before.faceOk[i]);
    };
  }
  if (input.side === 'right') return () => true;
  if (placed && placed.length > 0) {
    if (layout.screwLine) return () => true;
    return (loop) => holesSpacedApart(placedHolesOnLine(placed, loop, layout.insetMm), diameter);
  }
  return (loop) => holesSpacedApart(followHalfFasteners({
    anchors: { faceplate: layout.anchors, baseplate: [] },
    derivedPlate: derived,
    editedPlate: loop,
    derivedBottom: [],
    editedBottom: [],
    insetMm: layout.insetMm,
    bossRadiusMm: layout.bossRadiusMm,
    draftedSocketRadiusMm: layout.socketClearRadiusMm,
    socketFootprints: input.socketFootprints,
    taken: layout.taken,
  }).faceplate, diameter);
}
