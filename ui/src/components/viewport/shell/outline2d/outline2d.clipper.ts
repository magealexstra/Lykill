/**
 * outline2d.clipper.ts -- the Clipper2 2D tools both engines call the same way: CCW normalisation
 * by signed area (`outline2d.plan.ts`), a Round-joined offset, and the `toPolygons()` object/tuple converter.
 *
 * The library's facts these follow: `CrossSection` is Clipper2-backed; CCW input is mandatory (the
 * `'Positive'` fill rule drops a CW contour silently); `'Round'` joins, never `'Miter'`;
 * `toPolygons()` returns `{x, y}` objects at runtime while the typings say `Vec2` tuples, so a
 * converter is needed; `simplify()` after each offset keeps outer vertex counts sane.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CrossSection, ManifoldToplevel, Polygons, SimplePolygon, Vec2 } from 'manifold-3d';
import { disposeAll } from './outline2d.dispose';
import { signedArea } from './outline2d.plan';

/** Segments per 360 degrees of a `'Round'` join. Every Round
 * offset in this file defaults to it; pass a different count for a coarser or finer arc. */
export const DEFAULT_ROUND_SEGMENTS = 32;

/** The `simplify()` epsilon run after every offset, mm. */
const DEFAULT_SIMPLIFY_EPSILON_MM = 0.005;

/** Reverses a polygon in place (by returning a new array) when its signed area reads negative
 * (clockwise). The Clipper2 `'Positive'` fill rule this codebase always constructs `CrossSection`
 * with drops a clockwise contour silently -- every polygon handed to a `CrossSection` constructor
 * goes through this first. */
export function normalizeCcw(poly: Vec2[]): Vec2[] {
  return signedArea(poly) < 0 ? [...poly].reverse() : poly;
}

/** Normalizes every polygon in a set (`Polygons` is one `SimplePolygon` or an array of them). */
function normalizeCcwAll(polys: SimplePolygon[]): SimplePolygon[] {
  return polys.map(normalizeCcw);
}

/**
 * `CrossSection.toPolygons()` hands back `{x, y}` objects at runtime while the `manifold-3d`
 * typings say `Vec2` tuples -- this converter
 * accepts both so a caller never has to special-case the runtime shape.
 */
export function toPolygons(cs: CrossSection): Vec2[][] {
  return (cs.toPolygons() as unknown as (Vec2 | { x: number; y: number })[][]).map((poly) =>
    poly.map((q) => (Array.isArray(q) ? [q[0], q[1]] : [q.x, q.y]) as Vec2)
  );
}

/**
 * Builds a `'Positive'`-filled `CrossSection` from CCW-normalized polygons, offsets it outward
 * (positive `deltaMm`) or inward (negative) with `'Round'` joins, simplifies, converts back to
 * plain polygons, and deletes every intermediate handle (`outline2d.dispose.ts`'s pattern, applied
 * here so a caller never has to).
 */
export function offsetRound(
  mf: ManifoldToplevel,
  polygons: Polygons,
  deltaMm: number,
  segments: number = DEFAULT_ROUND_SEGMENTS,
  simplifyEpsilonMm: number = DEFAULT_SIMPLIFY_EPSILON_MM
): Vec2[][] {
  // `Polygons` is one `SimplePolygon` (`Vec2[]`) or a set of them (`SimplePolygon[]`); a single
  // polygon's first element is a point (`Vec2`, a 2-number tuple), a set's first element is itself
  // a polygon (an array of points) -- `typeof point[0] === 'number'` tells them apart.
  const isSinglePolygon = (p: Polygons): p is SimplePolygon => typeof (p[0] as Vec2 | SimplePolygon)[0] === 'number';
  const normalized = isSinglePolygon(polygons) ? normalizeCcw(polygons) : normalizeCcwAll(polygons);
  const source = new mf.CrossSection(normalized, 'Positive');
  const offset = source.offset(deltaMm, 'Round', 2, segments).simplify(simplifyEpsilonMm);
  const result = toPolygons(offset);
  disposeAll(offset, source);
  return result;
}
