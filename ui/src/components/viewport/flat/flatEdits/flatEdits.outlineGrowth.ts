/**
 * flatEdits.outlineGrowth.ts -- the outline grows for the screws.
 *
 * In Grow Outline mode (`screwPerimeterMode: 'grow'`) a screw whose boss would come near a switch's keep-out box
 * does not slide along the wall or merge into its neighbour: the whole outer loop is pushed out by one uniform
 * round offset until every boss clears. The offset is derived, never a slider:
 *   1. solve the screws at zero growth (the side builder's solve, handed in as `solveAt`), each boss as it stands
 *      in plan (`GrowthBoss`: its centre, its widest radius, the band of its web to the wall where it has one);
 *   2. measure how far each boss must move out along its wall's outward normal until it stands `clearanceMm` off
 *      every keep-out box's plan footprint (`bossKeepOutPenetrationMm`);
 *   3. grow by the largest, re-solve, and repeat until every boss clears.
 * The measure is the wall raise's (`baseplateBossWebs`) taken in plan: the raise holds a
 * boss, its cap, its web and the web's 45-degree face a 3D gap off the keep-out solid (the footprints, from the box's bottom up to the
 * plate's underside); a boss held that gap off the footprints in plan is held it in 3D, so at the found growth the
 * raise has nothing to do. It is conservative where a boss's top stands below the box's bottom. The raise stays the
 * fallback past the cap and for what the plan measure does not see.
 * The same loop holds every boss its box's side (`BOSS_BOX_MM.side`) off the PCB's outline (its plan
 * disc anywhere, its silhouette at the slab's heights; `GrowthBoss.pcbReachMm`): the PCB's need is one more
 * penetration, and the whole loop grows by the larger. In Grow Outline mode the wall never steps round a boss for
 * the PCB; the loop stays one even offset.
 * The growth never passes `OUTLINE_GROWTH_MAX_MM`: a boss that needs more than the room left stays where it is
 * (the builder names it, the raise lifts the wall for it), and the others still get theirs. It is board-level:
 * each half finds its own need and both grow by the larger once both needs are in
 * (`CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.outlineGrowth.ts`), so the halves grow alike.
 *
 * The flat outline module (`flat/flatOutline`) keeps its three inputs; this is one step downstream of it
 * (`growFlatOutline`), and the grown outline's `derivationKey` carries the growth, so stored plate edits
 * re-seed on a new growth as they do on any other re-derivation.
 *
 * Plan-space geometry; `growFlatOutline` needs the WASM module for the round offset.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ManifoldToplevel, Vec2 } from 'manifold-3d';
import { DEFAULT_ROUND_SEGMENTS, distanceToSegment, insideLoop, normalizeCcw, offsetRound, signedArea } from '../../shell/outline2d';
import type { LoopPoint } from '../../shell/shellEdits';
import { FLAT_OUTLINE_SIMPLIFY_EPSILON_MM, type FlatOutline } from '../flatOutline';
import { closestOnLoop } from './flatEdits.fasteners';

/** The most the outline grows for the screws (mm). */
export const OUTLINE_GROWTH_MAX_MM = 6;

/** The growth's resolution (mm): each pass rounds up to it, so the value shown and keyed is stable. */
const OUTLINE_GROWTH_STEP_MM = 0.1;

/** The passes the loop takes at most; each re-solves the screws on the grown outline. */
const OUTLINE_GROWTH_PASSES = 6;

/** The step the penetration walk takes out along the normal (mm), refined by bisection to `PENETRATION_TOL_MM`. */
const PENETRATION_STEP_MM = 0.05;
const PENETRATION_TOL_MM = 1e-4;

/** A boss that comes nearer than its reach by no more than this counts as clear (mm): the walk's own tolerance, so
 * a growth rounded to its step never leaves a boss short by the bisection's last digit. */
export const OUTLINE_GROWTH_CLEAR_TOL_MM = 1e-3;

/** Up to the growth's step, forgiving the bisection's tolerance (2.00005 is 2.0, not 2.1). */
const ceilStep = (mm: number): number =>
  Math.round(Math.ceil((mm - PENETRATION_TOL_MM) / OUTLINE_GROWTH_STEP_MM) * OUTLINE_GROWTH_STEP_MM * 1e6) / 1e6;

/** The nearest point of a closed loop to `p` (a web's end: the wall on the straight line from its boss). */
export function nearestOnLoop(loop: readonly LoopPoint[], p: LoopPoint): LoopPoint {
  const { x, y } = closestOnLoop(loop, p);
  return { x, y };
}

const cross = (o: LoopPoint, a: LoopPoint, b: LoopPoint): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** Distance between the segments `ab` and `cd`, 0 where they cross. */
function segmentsMm(a: LoopPoint, b: LoopPoint, c: LoopPoint, d: LoopPoint): number {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
  return Math.min(distanceToSegment(a, c, d), distanceToSegment(b, c, d), distanceToSegment(c, a, b), distanceToSegment(d, a, b));
}

/** Plan distance from the segment `ab` (a point where `a` is `b`) to a filled footprint, 0 where it reaches in. */
function segmentToFootprintMm(a: LoopPoint, b: LoopPoint, footprint: readonly LoopPoint[]): number {
  if (insideLoop(footprint, a) || insideLoop(footprint, b)) return 0;
  let best = Infinity;
  for (let i = 0; i < footprint.length && best > 0; i++) {
    best = Math.min(best, segmentsMm(a, b, footprint[i], footprint[(i + 1) % footprint.length]));
  }
  return best;
}

/**
 * One boss of a solve as the growth measures it in plan: its centre, its widest radius, and, where it has a web to
 * the wall, the web's end there (the web is the band from the centre to that end, the boss's width across, so the
 * boss with its web is the capsule of `radiusMm` round the segment). `wall` is the loop the boss is inset from; as
 * the outline grows the boss moves out along that loop's normal, its web with it.
 */
interface GrowthBoss {
  at: LoopPoint;
  radiusMm: number;
  webTo?: LoopPoint | null;
  wall: readonly LoopPoint[];
  /**
   * How far the boss, with its axis at `at`, reaches past the PCB's outline, mm (positive:
   * into it; the larger of its plan disc's reach and its silhouette's at the PCB slab's heights). The growth holds it
   * `OutlineGrowthInput.pcbClearanceMm` off, as it holds the boss off the keep-out boxes. Absent with no PCB.
   */
  pcbReachMm?: (at: LoopPoint) => number;
}

/** Whether `boss`, moved by (`dx`, `dy`), comes nearer than `reachMm` to any of `footprints`. */
function bossHits(boss: GrowthBoss, dx: number, dy: number, reachMm: number, footprints: readonly (readonly LoopPoint[])[]): boolean {
  const a = { x: boss.at.x + dx, y: boss.at.y + dy };
  const b = boss.webTo ? { x: boss.webTo.x + dx, y: boss.webTo.y + dy } : a;
  return footprints.some((fp) => fp.length >= 3 && segmentToFootprintMm(a, b, fp) < reachMm);
}

/** Whether `boss`, moved by (`dx`, `dy`), comes nearer than `pcbClearanceMm` (less `tolMm`) to the PCB's outline. */
function bossHitsPcb(boss: GrowthBoss, dx: number, dy: number, pcbClearanceMm: number, tolMm: number): boolean {
  if (!boss.pcbReachMm) return false;
  return boss.pcbReachMm({ x: boss.at.x + dx, y: boss.at.y + dy }) > -pcbClearanceMm + tolMm;
}

/** Whether `boss` stands `clearanceMm` off every footprint where it is, and `pcbClearanceMm` off the PCB where it has
 * a PCB reach, within `OUTLINE_GROWTH_CLEAR_TOL_MM`. */
function bossClearsKeepOut(
  boss: GrowthBoss,
  footprints: readonly (readonly LoopPoint[])[],
  clearanceMm: number,
  pcbClearanceMm: number,
): boolean {
  return !bossHits(boss, 0, 0, boss.radiusMm + clearanceMm - OUTLINE_GROWTH_CLEAR_TOL_MM, footprints)
    && !bossHitsPcb(boss, 0, 0, pcbClearanceMm, OUTLINE_GROWTH_CLEAR_TOL_MM);
}

/**
 * How far `boss` must move out along its wall's outward normal (toward its nearest point on `boss.wall`) before it
 * and its web stand `clearanceMm` off every keep-out footprint in plan: 0 when it is clear where it stands,
 * `Infinity` when no move up to `maxMm` clears it.
 */
function bossKeepOutPenetrationMm(
  boss: GrowthBoss,
  footprints: readonly (readonly LoopPoint[])[],
  clearanceMm: number,
  maxMm: number,
  pcbClearanceMm: number,
): number {
  if (bossClearsKeepOut(boss, footprints, clearanceMm, pcbClearanceMm)) return 0;
  const foot = closestOnLoop(boss.wall, boss.at);
  if (!(foot.d > 1e-9) || maxMm <= 0) return Infinity;
  const nx = (foot.x - boss.at.x) / foot.d;
  const ny = (foot.y - boss.at.y) / foot.d;
  const reachMm = boss.radiusMm + clearanceMm;
  const clearAt = (t: number): boolean =>
    !bossHits(boss, nx * t, ny * t, reachMm, footprints) && !bossHitsPcb(boss, nx * t, ny * t, pcbClearanceMm, 0);
  for (let t = PENETRATION_STEP_MM; t <= maxMm + 1e-9; t += PENETRATION_STEP_MM) {
    if (!clearAt(t)) continue;
    let lo = t - PENETRATION_STEP_MM;
    let hi = t;
    while (hi - lo > PENETRATION_TOL_MM) {
      const mid = (lo + hi) / 2;
      if (clearAt(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }
  return Infinity;
}

/** One solve of a half's screws on the outline grown by some amount: every boss of it, faceplate and baseplate. */
interface OutlineGrowthSolve {
  bosses: readonly GrowthBoss[];
}

interface OutlineGrowthInput {
  /** The half's screw solve on its derived outline grown by `growthMm` (0: the derived outline itself). */
  solveAt: (growthMm: number) => OutlineGrowthSolve;
  /** The switches' keep-out boxes in plan, one footprint per socket: any simple polygon, not only a rectangle (an
   * encoder key's is the union of its socket's, its part's and its board's outlines). */
  footprints: readonly (readonly LoopPoint[])[];
  /** The gap a boss keeps off them: the wall raise's (`WEB_KEEP_OUT_CLEARANCE_MM`). */
  clearanceMm: number;
  /** The gap a boss with a `pcbReachMm` keeps off the PCB's outline (`BOSS_BOX_MM.side`). */
  pcbClearanceMm: number;
}

/** What the loop found: the half's growth, a multiple of `OUTLINE_GROWTH_STEP_MM`. */
export interface OutlineGrowth {
  growthMm: number;
}

/** The loop of the file header (steps 1 to 3). Each pass grows by the whole shortfall its solve measured, so a growth
 * that clears every boss is confirmed by one more solve: two solves where the first jump clears them all. A boss no
 * growth within the cap clears asks for none; when the passes run out while a boss still moves, the last growth
 * stands. At the cap no room is left, so no boss can ask for more and the cap stands without a solve. */
export function findOutlineGrowth(input: OutlineGrowthInput): OutlineGrowth {
  let growthMm = 0;
  for (let pass = 1; pass <= OUTLINE_GROWTH_PASSES; pass++) {
    if (growthMm >= OUTLINE_GROWTH_MAX_MM) return { growthMm };
    const solve = input.solveAt(growthMm);
    const roomMm = Math.max(0, OUTLINE_GROWTH_MAX_MM - growthMm);
    let needMm = 0;
    for (const boss of solve.bosses) {
      const t = bossKeepOutPenetrationMm(boss, input.footprints, input.clearanceMm, roomMm, input.pcbClearanceMm);
      if (Number.isFinite(t)) needMm = Math.max(needMm, t);
    }
    if (needMm <= 0) return { growthMm };
    growthMm = Math.min(OUTLINE_GROWTH_MAX_MM, ceilStep(growthMm + needMm));
  }
  return { growthMm };
}

/** A loop grown, and why it was not when the offset gave no polygon (`null` otherwise). */
interface GrownLoop {
  loop: LoopPoint[];
  failure: string | null;
}

/** A closed loop grown by one round offset (the flat outline's own segments and simplify epsilon). When the offset
 * gives no polygon the loop comes back as given, with a `failure` line for the collisions bar. */
export function growOutlineLoop(mf: ManifoldToplevel, loop: readonly LoopPoint[], growthMm: number): GrownLoop {
  const asGiven = loop.map((p) => ({ x: p.x, y: p.y }));
  if (growthMm <= 0 || loop.length < 3) return { loop: asGiven, failure: null };
  const polys = offsetRound(mf, loop.map((p) => [p.x, p.y] as Vec2), growthMm, DEFAULT_ROUND_SEGMENTS, FLAT_OUTLINE_SIMPLIFY_EPSILON_MM);
  let best: Vec2[] | null = null;
  let bestArea = -1;
  for (const poly of polys) {
    if (poly.length < 3) continue;
    const area = Math.abs(signedArea(poly));
    if (area > bestArea) {
      bestArea = area;
      best = poly;
    }
  }
  if (!best) {
    return { loop: asGiven, failure: `the outline growth of ${growthMm.toFixed(1)} mm for the screws is not applied: the offset gave no polygon; the outline stays as derived` };
  }
  return { loop: normalizeCcw(best).map(([x, y]) => ({ x, y })), failure: null };
}

/**
 * The derived outline grown for the screws: its outer loop offset by `growthMm`, and its key with the growth in
 * it, so a plate built from it re-stamps and stored plate edits re-seed on it. The outline itself when 0, and when the
 * offset gave no polygon (with the `failure` line for the collisions bar).
 */
export function growFlatOutline(mf: ManifoldToplevel, outline: FlatOutline, growthMm: number): { outline: FlatOutline; failure: string | null } {
  if (growthMm <= 0) return { outline, failure: null };
  const { loop, failure } = growOutlineLoop(mf, outline.outer, growthMm);
  if (failure) return { outline, failure };
  return {
    outline: { ...outline, outer: loop, derivationKey: `${outline.derivationKey}|grow:${growthMm.toFixed(1)}` },
    failure: null,
  };
}

/** A half's own growth need as it publishes it (`geometryStore.outlineGrowthNeed{Side}`): its board, the halves' key it
 * was solved under (`key`, the board and every setting both halves are given alike), and the growth, `null` where the
 * half solves none (below Hardware, Bump at Screws, off a flat half). */
export interface OutlineGrowthNeed {
  boardId: string;
  key: string;
  growthMm: number | null;
}

/** The board's growth: the larger of the two halves' needs published for `boardId`. */
export function boardOutlineGrowthMm(
  left: OutlineGrowthNeed | null | undefined,
  right: OutlineGrowthNeed | null | undefined,
  boardId: string,
): number {
  const of = (need: OutlineGrowthNeed | null | undefined): number => (need && need.boardId === boardId ? need.growthMm ?? 0 : 0);
  return Math.max(of(left), of(right));
}
