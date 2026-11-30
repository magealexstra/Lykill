/**
 * sculptedWalls.flange.ts -- the mounting flange. Off by default. It builds this description:
 *
 *   "Mounting is a flange: one extra row in the wall grid at the flange height (default the
 *   floor), offset outward by the flange width, extruded by the flange thickness, screw holes as 2D
 *   holes in its annulus; positions from the hardware catalog the flat faceplate uses."
 *
 * What it builds, with the flange on:
 *   - the outer skin's columns end at the flange's top (`zTop` = floor + height + thickness) instead
 *     of the floor (`flangeRowZ`, read by the build): that ring is the flange's inner edge on top;
 *   - the flange's outer loop: that ring offset outward by the width (`shell/outline2d` Round,
 *     resampled at the dot spacing);
 *   - the top annulus at `zTop` and the bottom annulus at `zBottom` = floor + height, each one
 *     constrained Delaunay triangulation (`cdt2d`) of the region between the two loops minus the
 *     screw holes, so every loop and hole vertex is shared exactly with the faces beside it;
 *   - the outer edge band and each hole's wall, vertical quads;
 *   - at height 0 the bottom annulus runs on inward to the inner skin's floor ring (it is the floor);
 *     above 0 the wall drops straight from the flange's underside to the floor (one vertical row) and
 *     the floor annulus is zippered as without a flange.
 * Holes: the catalog's panel clearance diameter for the screw size
 * (`resolveScrewHardware(size).plateDiameter`, `data/hardwareCatalog.ts`, the value the flat
 * faceplate's fastener holes use), a circle of `roundSegments` segments. Positions are the caller's
 * when it gives any (plan `{x, y}`, as the flat faceplate's fasteners carry them); otherwise
 * `holeCount` holes are placed by `placeFlangeHoles`: evenly by arc length along
 * the midline, a position that fails the margin sliding to the nearest one that passes. A hole whose
 * edge comes closer than `holeMarginMm` to either edge of the annulus or to another hole is skipped
 * and named in the log.
 * Every triangle is wound by its geometry (top faces up, bottom faces down, bands outward, hole
 * walls toward the hole's axis); the build's edge check and constructor hold it to the skins.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import cdt2d from 'cdt2d';
import type { ManifoldToplevel, Vec2 } from 'manifold-3d';
import { resolveScrewHardware } from '@/data/hardwareCatalog';
import { distanceToLoop, insideLoop, normalizeCcw, offsetRound, signedArea } from '../../shell/outline2d';
import { cumLen, largest, resample } from './sculptedWalls.geom';
import type { CTri, SculptedFlangeParams, WallSoup } from './sculptedWalls.types';

/** The z of the flange's top (where the outer columns end) and underside. */
export function flangeRowZ(floorZ: number, fp: SculptedFlangeParams): { zTop: number; zBottom: number } {
  return { zTop: floorZ + fp.heightMm + fp.thicknessMm, zBottom: floorZ + fp.heightMm };
}

export interface FlangeBuild {
  tris: CTri[];
  /** At height above 0: the ring at the floor the floor annulus is zippered to, and its directed
   * edges as the drop row's triangles run them. `null` at height 0 (the flange's bottom is the floor). */
  floorRing: number[] | null;
  floorRingEdges: Set<string>;
  /** The flange's outer edge in plan, counter-clockwise: the walls' bottom outer loop with the flange on. */
  outerRing: Vec2[];
  holes: number;
  skippedHoles: number;
  log: string[];
}

/** Step along the flange's midline when a hole slides, mm. */
const MIDLINE_STEP_MM = 0.25;

/** Why a hole centre cannot be cut, or '' when it can: outside the annulus, closer than the margin
 * to the wall or to the flange's edge, or overlapping a hole already kept. */
function holeBlock(c: Vec2, ringXY: Vec2[], outerXY: Vec2[], kept: Vec2[], r: number, marginMm: number): string {
  if (!insideLoop(outerXY, c) || insideLoop(ringXY, c)) return 'outside the annulus';
  const toWall = distanceToLoop(ringXY, c);
  if (toWall < r + marginMm) return `${(toWall - r).toFixed(2)} mm from the wall`;
  const toEdge = distanceToLoop(outerXY, c);
  if (toEdge < r + marginMm) return `${(toEdge - r).toFixed(2)} mm from the flange edge`;
  if (kept.some((k) => Math.hypot(k[0] - c[0], k[1] - c[1]) < 2 * r + marginMm)) return 'overlaps another hole';
  return '';
}

/**
 * The placement rule: `count` holes
 * spread evenly by arc length along the flange's midline (the wall's ring offset outward by half the
 * width), starting at the midline's front-most point (least y, then least x). A position that fails
 * the margin slides along the midline, in steps of `MIDLINE_STEP_MM`, to the nearest position that
 * passes, never further than half the even spacing (so no hole crosses its neighbour's slot); a hole
 * with no passing position within that is not placed. Returns the centres and each one's slide.
 */
function placeFlangeHoles(
  mf: ManifoldToplevel,
  ringXY: Vec2[],
  outerXY: Vec2[],
  fp: SculptedFlangeParams,
  r: number,
  roundSegments: number,
): { centres: Vec2[]; slidMm: number[]; unplaced: number; midlineMm: number } {
  const count = Math.max(0, Math.round(fp.holeCount));
  if (count === 0) return { centres: [], slidMm: [], unplaced: 0, midlineMm: 0 };
  const mid = resample(normalizeCcw(largest(offsetRound(mf, ringXY, fp.widthMm / 2, roundSegments))), MIDLINE_STEP_MM);
  const n = mid.length;
  const midlineMm = cumLen(mid)[n];
  const stepMm = midlineMm / n;
  let start = 0;
  mid.forEach((p, k) => { const s = mid[start]; if (p[1] < s[1] || (p[1] === s[1] && p[0] < s[0])) start = k; });
  const spacing = n / count;
  const maxSlide = Math.floor(spacing / 2);
  const centres: Vec2[] = [];
  const slidMm: number[] = [];
  let unplaced = 0;
  for (let h = 0; h < count; h++) {
    const k0 = start + Math.round(h * spacing);
    let placed = false;
    for (let j = 0; j <= maxSlide && !placed; j++) {
      for (const s of j === 0 ? [0] : [j, -j]) {
        const c = mid[(((k0 + s) % n) + n) % n];
        if (holeBlock(c, ringXY, outerXY, centres, r, fp.holeMarginMm)) continue;
        centres.push(c);
        slidMm.push(j * stepMm);
        placed = true;
        break;
      }
    }
    if (!placed) unplaced++;
  }
  return { centres, slidMm, unplaced, midlineMm };
}

/** The annulus between `outer` and `inner` minus `holes`, triangulated; indices into the
 * concatenation `[...inner, ...outer, ...holes.flat()]`, wound CCW in plan. */
function annulus(inner: Vec2[], outer: Vec2[], holes: Vec2[][]): CTri[] {
  const pts: [number, number][] = [];
  const edges: [number, number][] = [];
  const addLoop = (loop: Vec2[]): void => {
    const base = pts.length;
    loop.forEach((p, k) => { pts.push([p[0], p[1]]); edges.push([base + k, base + ((k + 1) % loop.length)]); });
  };
  addLoop(inner);
  addLoop(outer);
  for (const h of holes) addLoop(h);
  const opts = { delaunay: true, exterior: false };
  const tris = cdt2d(pts, edges, opts) as CTri[];
  return tris.map((t) => (signedArea([pts[t[0]], pts[t[1]], pts[t[2]]]) < 0 ? [t[0], t[2], t[1]] : t));
}

/**
 * Builds the flange's faces on the outer skin's last ring `ringTop` (at `zTop`, CCW) and, at height
 * 0, the inner skin's floor ring `innerRing` (at the floor, CCW). Appends its vertices to `W.V`.
 */
export function buildFlange(
  mf: ManifoldToplevel,
  W: WallSoup,
  ringTop: number[],
  innerRing: number[],
  floorZ: number,
  fp: SculptedFlangeParams,
  roundSegments: number,
  dotSpacingMm: number,
): FlangeBuild {
  const log: string[] = [];
  const { zTop, zBottom } = flangeRowZ(floorZ, fp);
  const xy = (i: number): Vec2 => [W.V[3 * i], W.V[3 * i + 1]];
  const ringXY = ringTop.map(xy);
  const outerXY = resample(normalizeCcw(largest(offsetRound(mf, ringXY, fp.widthMm, roundSegments))), dotSpacingMm);
  const pushV = (p: Vec2, z: number): number => { W.V.push(p[0], p[1], z); return W.V.length / 3 - 1; };

  // ---- the holes: the catalog's clearance diameter, kept only where the annulus holds them
  const diameter = resolveScrewHardware(fp.screwSize).plateDiameter;
  const r = diameter / 2;
  const placement = fp.holes.length > 0 ? null : placeFlangeHoles(mf, ringXY, outerXY, fp, r, roundSegments);
  const requested: Vec2[] = placement ? placement.centres : fp.holes.map((h) => [h.x, h.y] as Vec2);
  if (placement) {
    log.push(`flange holes by the rule: ${fp.holeCount} spread evenly along the ${placement.midlineMm.toFixed(1)} mm midline; ${placement.centres.length} placed (${placement.slidMm.filter((s) => s > 0).length} slid, at most ${Math.max(0, ...placement.slidMm).toFixed(2)} mm), ${placement.unplaced} with no position passing the ${fp.holeMarginMm} mm margin`);
  }
  const kept: Vec2[] = [];
  let skipped = (placement?.unplaced ?? 0);
  requested.forEach((c) => {
    const why = holeBlock(c, ringXY, outerXY, kept, r, fp.holeMarginMm);
    if (why) { skipped++; log.push(`flange: hole at (${c[0].toFixed(1)}, ${c[1].toFixed(1)}) skipped: ${why}`); return; }
    kept.push(c);
  });
  const holeLoops: Vec2[][] = kept.map((c) => Array.from({ length: roundSegments }, (_, i) => {
    const th = (2 * Math.PI * i) / roundSegments;
    return [c[0] + r * Math.cos(th), c[1] + r * Math.sin(th)] as Vec2;
  }));

  const tris: CTri[] = [];
  const outerTop = outerXY.map((p) => pushV(p, zTop));
  const outerBot = outerXY.map((p) => pushV(p, zBottom));
  const holeTop = holeLoops.map((h) => h.map((p) => pushV(p, zTop)));
  const holeBot = holeLoops.map((h) => h.map((p) => pushV(p, zBottom)));
  const band = (top: number[], bot: number[], towardAxis: boolean): void => {
    for (let k = 0; k < top.length; k++) {
      const k1 = (k + 1) % top.length;
      if (towardAxis) tris.push([top[k], top[k1], bot[k]], [top[k1], bot[k1], bot[k]]);
      else tris.push([top[k], bot[k], top[k1]], [top[k1], bot[k], bot[k1]]);
    }
  };

  // ---- the top annulus (up), the outer edge band (out), the hole walls (toward the axis)
  const topIds = [...ringTop, ...outerTop, ...holeTop.flat()];
  const topTris = annulus(ringXY, outerXY, holeLoops);
  for (const t of topTris) tris.push([topIds[t[0]], topIds[t[1]], topIds[t[2]]]);
  band(outerTop, outerBot, false);
  holeTop.forEach((h, i) => band(h, holeBot[i], true));

  // ---- the bottom annulus (down): to the inner floor ring at height 0, to the flange's own ring above
  let floorRing: number[] | null = null;
  const floorRingEdges = new Set<string>();
  if (fp.heightMm <= 0) {
    const ids = [...innerRing, ...outerBot, ...holeBot.flat()];
    for (const t of annulus(innerRing.map(xy), outerXY, holeLoops)) tris.push([ids[t[0]], ids[t[2]], ids[t[1]]]);
  } else {
    const ringBot = ringXY.map((p) => pushV(p, zBottom));
    const ids = [...ringBot, ...outerBot, ...holeBot.flat()];
    for (const t of topTris) tris.push([ids[t[0]], ids[t[2]], ids[t[1]]]);
    floorRing = ringXY.map((p) => pushV(p, floorZ));
    band(ringBot, floorRing, false);
    for (let k = 0; k < floorRing.length; k++) floorRingEdges.add(`${floorRing[k]}>${floorRing[(k + 1) % floorRing.length]}`);
  }
  log.push(`flange: ${fp.widthMm} mm wide, ${fp.thicknessMm} mm thick, underside ${fp.heightMm} mm above the floor (z ${zBottom.toFixed(2)} to ${zTop.toFixed(2)}); outer loop ${outerXY.length} dots; ${kept.length} ${fp.screwSize} holes of ${diameter} mm (catalog clearance), ${skipped} skipped; ${tris.length} triangles`);
  return { tris, floorRing, floorRingEdges, outerRing: outerXY, holes: kept.length, skippedHoles: skipped, log };
}
