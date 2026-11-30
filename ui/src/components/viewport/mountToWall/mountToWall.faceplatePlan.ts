/**
 * mountToWall.faceplatePlan.ts -- the plan reads of `mountToWall.faceplate.ts` (see its header): a frame's matrix and
 * normal, the gap in plan between two convex boxes and the key nearest a part's box, and THE LANDING, the place a part
 * with no seat is put (a grid over the keys' reach, scored by `landingOf`).
 *
 * Pure: no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { FaceplateFrame } from './mountToWall.types';
import * as THREE from 'three';
import type { LykillPartPlanSeat } from '@/types/lykillBoard';
import { convexHull2D, convexOverlap } from './mountToWall.box';
import { type PartWall } from '@/data/peripheralCatalog.part';
import { type SocketPlanRect } from '../shell/socketSolid';

/** The landing's grid step, mm. */
const LANDING_STEP_MM = 2;

/** A place within this of the least clearance hugs the keys, mm (a step and a half of the grid). */
const HUG_BAND_MM = 1.5 * LANDING_STEP_MM;

export type P2 = { x: number; y: number };

/** A frame's matrix, the half's frame. */
export const frameMatrixOf = (frame: Pick<FaceplateFrame, 'matrix'>): THREE.Matrix4 => new THREE.Matrix4().fromArray(frame.matrix);

/** A frame's up, the face's normal, in the half's frame. */
export const frameNormalOf = (frame: Pick<FaceplateFrame, 'matrix'>): THREE.Vector3 =>
  new THREE.Vector3(0, 0, 1).transformDirection(frameMatrixOf(frame));

/** A faceplate seat in plan, square to its face: a landing. */
export const landingSeat = (x: number, y: number): LykillPartPlanSeat => ({ x, y, z: 0, yawDeg: 0 });

/** One key a part in the faceplate keeps clear of in plan, convex: its PLATE BOX on a welled half (`keyPlateBandOf`),
 * its socket outline on a flat one (`socketOutlinesOf`). */
export interface FaceplateKey {
  id: string;
  plan: P2[];
}

/** The distance from `p` to the segment `a`-`b`. */
function toSegment(p: P2, a: P2, b: P2): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
}

/** The gap in plan between two convex polygons, mm: 0 where they meet. */
export function planGapMm(a: readonly P2[], b: readonly P2[]): number {
  if (convexOverlap(a, b)) return 0;
  let best = Infinity;
  for (const [from, to] of [[a, b], [b, a]] as const) {
    for (const p of from) for (let i = 0; i < to.length; i++) best = Math.min(best, toSegment(p, to[i], to[(i + 1) % to.length]));
  }
  return best;
}

/** The nearest key to `band` and the gap to it; `null` with no key. */
export function nearestKeyOf(band: readonly P2[], keys: readonly FaceplateKey[]): { keyId: string; gapMm: number } | null {
  let best: { keyId: string; gapMm: number } | null = null;
  for (const k of keys) {
    const gapMm = planGapMm(band, k.plan);
    if (!best || gapMm < best.gapMm) best = { keyId: k.id, gapMm };
  }
  return best;
}

/** Whether `p` lies inside the convex CCW polygon `hull`. */
const insideHull = (hull: readonly P2[], p: P2): boolean => hull.length >= 3 && hull.every((a, i) => {
  const b = hull[(i + 1) % hull.length];
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= 0;
});

/** The way a landing wall lies in the left half's frame (a right half lands in its mirror). */
const LANDING_WAY: Record<PartWall, P2> = { back: { x: 0, y: 1 }, front: { x: 0, y: -1 }, innerSide: { x: 1, y: 0 }, outerSide: { x: -1, y: 0 } };

/** A place's score: the faceplate's tilt there first (whole degrees, the level first), then the way to the wall. */
interface LandingScore {
  tiltDeg: number;
  toward: number;
}

const better = (a: LandingScore, b: LandingScore | null): boolean =>
  b === null || a.tiltDeg < b.tiltDeg || (a.tiltDeg === b.tiltDeg && a.toward > b.toward);

/**
 * THE LANDING of a band `rect`, clear of `keys` by `clearMm` (see the header), toward `wall`, on the most
 * level faceplate it can stand on (`tiltAt`: the faceplate's tilt at a place, degrees; a flat half's is level
 * everywhere); `bandAt`: the part's plate box set at a place (`bandPlanOf`); in the left half's frame. `null` where
 * no place holds.
 */
export function landingOf(
  rect: SocketPlanRect, clearMm: number, keys: readonly FaceplateKey[], wall: PartWall, tiltAt: (p: P2) => number, bandAt: (p: P2) => P2[],
): P2 | null {
  const corners = keys.flatMap((k) => k.plan);
  if (corners.length === 0) return null;
  const hull = convexHull2D(corners);
  const reach = Math.hypot(rect.maxXMm - rect.minXMm, rect.maxYMm - rect.minYMm) / 2 + clearMm + HUG_BAND_MM;
  const xs = corners.map((p) => p.x), ys = corners.map((p) => p.y);
  const way = LANDING_WAY[wall];
  let inside: { at: P2; score: LandingScore } | null = null;
  let hugging: { at: P2; score: LandingScore } | null = null;
  for (let x = Math.floor((Math.min(...xs) - reach) / LANDING_STEP_MM) * LANDING_STEP_MM; x <= Math.max(...xs) + reach; x += LANDING_STEP_MM) {
    for (let y = Math.floor((Math.min(...ys) - reach) / LANDING_STEP_MM) * LANDING_STEP_MM; y <= Math.max(...ys) + reach; y += LANDING_STEP_MM) {
      const band = bandAt({ x, y });
      const near = nearestKeyOf(band, keys);
      if (!near || near.gapMm <= 0 || near.gapMm < clearMm) continue;
      const within = band.every((p) => insideHull(hull, p));
      if (!within && near.gapMm > clearMm + HUG_BAND_MM) continue;
      const score = { tiltDeg: Math.round(tiltAt({ x, y })), toward: x * way.x + y * way.y };
      if (within && better(score, inside?.score ?? null)) inside = { at: { x, y }, score };
      else if (!within && better(score, hugging?.score ?? null)) hugging = { at: { x, y }, score };
    }
  }
  return (inside ?? hugging)?.at ?? null;
}

/** The tilt of a frame's face off the level, degrees. */
export const tiltDegOf = (frame: Pick<FaceplateFrame, 'matrix'>): number =>
  THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.abs(frameNormalOf(frame).z))));
