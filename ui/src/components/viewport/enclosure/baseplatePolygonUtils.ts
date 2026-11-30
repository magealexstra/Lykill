/**
 * baseplatePolygonUtils.ts -- the 2D polygon tools the flat case and the baseplates share: the
 * winding, point-in-polygon, the closest boundary point, cleaning, the per-vertex offset and the unfolded ring
 * offset the walls' loft and the baseplate inset with.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { removeBacktracking } from '../shell/shellEdits';
import { insideLoop, signedArea } from '../shell/outline2d';
import { LoopSegmentIndex, type ClosestPolygonPoint2D } from './loopSegmentIndex';

/**
 * Enforces Counter-Clockwise (CCW) winding on a 2D polygon.
 */
export function ensureCCW(pts: THREE.Vector2[]): THREE.Vector2[] {
  if (signedArea(pts) < 0) {
    return pts.slice().reverse();
  }
  return pts;
}

/**
 * Tests whether a 2D point lies strictly inside a simple 2D polygon using ray-casting. A loop read many times is
 * passed as its segment index (`LoopSegmentIndex`), which gives the same answer: it and the walk (`insideLoop`) test
 * each edge with the one ray test (`crossesRay`).
 */
export function isPointInPolygon2D(pt: THREE.Vector2, loop: readonly THREE.Vector2[] | LoopSegmentIndex): boolean {
  if (!(loop instanceof LoopSegmentIndex)) return insideLoop(loop, pt);
  return loop.contains(pt) ?? insideLoop(loop.points, pt);
}

/**
 * Finds the closest point on a polygon's boundary to `pt`, with the edge it lies on and its distance,
 * so callers can move `pt` relative to the boundary (the wall boss's perimeter inset re-projection).
 * The first edge in loop order at the least distance wins a tie. A loop read many times is passed as its segment
 * index (`LoopSegmentIndex`), which gives the same answer: it reads each segment with this loop's arithmetic
 * (`polygonSegmentFoot2D`), so a change here is made there too.
 */
export function closestPointOnPolygon2D(pt: THREE.Vector2, loop: readonly THREE.Vector2[] | LoopSegmentIndex): ClosestPolygonPoint2D {
  let poly: readonly THREE.Vector2[];
  if (loop instanceof LoopSegmentIndex) {
    const closest = loop.closestPoint(pt);
    if (closest !== null) return closest;
    poly = loop.points;
  } else {
    poly = loop;
  }
  let bestX = pt.x, bestY = pt.y, bestDistance = Infinity, bestEdge = -1;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % n];
    const lx = p2.x - p1.x, ly = p2.y - p1.y;
    const lineLenSq = lx * lx + ly * ly;
    let px: number, py: number;
    if (lineLenSq < 1e-6) {
      px = p1.x; py = p1.y;
    } else {
      const t = Math.max(0, Math.min(1, ((pt.x - p1.x) * lx + (pt.y - p1.y) * ly) / lineLenSq));
      px = p1.x + t * lx; py = p1.y + t * ly;
    }
    const dx = pt.x - px, dy = pt.y - py;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < bestDistance) {
      bestX = px; bestY = py; bestDistance = d; bestEdge = i;
    }
  }
  return { point: new THREE.Vector2(bestX, bestY), distance: bestDistance, edgeIndex: bestEdge };
}

/**
 * Cleans 2D polygon: eliminates duplicate vertices, removes micro-collinear spikes,
 * and ensures CCW winding.
 */
export function cleanPolygon2D(pts: THREE.Vector2[], minSegmentLength = 0.5): THREE.Vector2[] {
  if (pts.length < 3) return pts;

  // 1. Remove duplicate / near-duplicate consecutive vertices
  const deduped: THREE.Vector2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const prev = deduped.at(-1);
    if (!prev || curr.distanceTo(prev) >= minSegmentLength) {
      deduped.push(curr.clone());
    }
  }
  if (deduped.length > 2 && deduped[0].distanceTo(deduped[deduped.length - 1]) < minSegmentLength) {
    deduped.pop();
  }
  if (deduped.length < 3) return pts;

  // 2. Remove collinear vertices
  const nonCollinear: THREE.Vector2[] = [];
  const n = deduped.length;
  for (let i = 0; i < n; i++) {
    const prev = deduped[(i - 1 + n) % n];
    const curr = deduped[i];
    const next = deduped[(i + 1) % n];

    const v1 = new THREE.Vector2().subVectors(curr, prev).normalize();
    const v2 = new THREE.Vector2().subVectors(next, curr).normalize();
    const cross = Math.abs(v1.x * v2.y - v1.y * v2.x);
    const dot = v1.dot(v2);

    // Keep vertex if it forms a genuine bend (not a straight line or foldback spike)
    if (cross > 0.02 || dot < 0.98) {
      nonCollinear.push(curr);
    }
  }

  return ensureCCW(nonCollinear.length >= 3 ? nonCollinear : deduped);
}

/**
 * Insets or expands a 2D planar polygon by a radial distance delta, vertex by vertex, with no fold removal.
 * For a line holes sit on (the screw lines pair holes and twins by vertex index along it), never for a
 * contour a solid is built from: that is `offsetRingUnfolded`'s.
 */
export function offsetPolygon2D(pts: THREE.Vector2[], delta: number): THREE.Vector2[] {
  const n = pts.length;
  if (n < 3) return pts;
  const result: THREE.Vector2[] = [];

  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const v1 = new THREE.Vector2().subVectors(curr, prev).normalize();
    const v2 = new THREE.Vector2().subVectors(next, curr).normalize();

    // Outward edge normals in CCW system
    const n1 = new THREE.Vector2(v1.y, -v1.x);
    const n2 = new THREE.Vector2(v2.y, -v2.x);

    const bisector = new THREE.Vector2().addVectors(n1, n2).normalize();
    const cosHalfAngle = bisector.dot(n1);
    // Cap scale to prevent extreme overshoot at sharp concave corners.
    // Without a cap, bisector scale approaches infinity as the corner angle
    // approaches 180 degrees, creating self-intersecting loops.
    const rawScale = Math.abs(cosHalfAngle) > 0.1 ? delta / cosHalfAngle : delta;
    const scale = Math.sign(rawScale) * Math.min(Math.abs(rawScale), Math.abs(delta) * 2.0);

    // Clone bisector before multiplying: THREE.js Vector2.multiplyScalar mutates in place.
    result.push(new THREE.Vector2().addVectors(curr, bisector.clone().multiplyScalar(scale)));
  }

  return result;
}

/** Where segment p0-p1 crosses segment q0-q1, or `null`. */
function segmentCrossing(p0: THREE.Vector2, p1: THREE.Vector2, q0: THREE.Vector2, q1: THREE.Vector2): THREE.Vector2 | null {
  const rx = p1.x - p0.x;
  const ry = p1.y - p0.y;
  const sx = q1.x - q0.x;
  const sy = q1.y - q0.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const qpx = q0.x - p0.x;
  const qpy = q0.y - p0.y;
  const t = (qpx * sy - qpy * sx) / den;
  const u = (qpx * ry - qpy * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return new THREE.Vector2(p0.x + t * rx, p0.y + t * ry);
}

/** How many edges either side of a reversed run the crossing is looked for. */
const UNFOLD_SEARCH_EDGES = 200;

/**
 * A ring offset per vertex by `delta` (inward when negative), with its swallowtails removed.
 *
 * Where the ring bends more tightly than the offset distance allows (a concave bend inset past its
 * radius of curvature, or a convex one expanded past it), the per-vertex offset runs reversed
 * between two cusps and crosses itself: a wall's inner face would pass through itself. The walls' loft (`useEnclosureGeometries.sidewallLoft.ts`) and the baseplate
 * (`baseplateGenerator.ts`) both inset with it, so the baseplate's edge follows the wall's rebate
 * exactly. Each reversed run is found (an offset edge pointing against its ring edge), the nearest
 * crossing of the forward edges either side of it is found (never over more than half the ring), and
 * every vertex of the loop between them moves to that crossing, which is where the true offset has
 * its corner. Count and order are kept, so the ring stays paired with the ring it was offset from;
 * the loft's quads there collapse to zero area. A fold whose forward edges do not cross is then
 * collapsed by the edit layer's backtracking pass (`removeBacktracking`). A ring with no reversed
 * edge is returned exactly as `offsetPolygon2D` gives it.
 */
export function offsetRingUnfolded(ring: THREE.Vector2[], delta: number): THREE.Vector2[] {
  // Coincident consecutive points -- a ring this function already unfolded, inset again (the
  // baseplate's bevel is an inset of its inset edge) -- are offset as one point: a zero-length edge
  // has no normal, and the per-vertex offset would throw those points anywhere.
  const owner: number[] = [];
  const distinct: THREE.Vector2[] = [];
  for (const p of ring) {
    if (distinct.length > 0 && p.distanceTo(distinct[distinct.length - 1]) <= 1e-9) owner.push(distinct.length - 1);
    else owner.push(distinct.push(p) - 1);
  }
  if (distinct.length > 1 && distinct[0].distanceTo(distinct[distinct.length - 1]) <= 1e-9) {
    const last = distinct.length - 1;
    for (let i = 0; i < owner.length; i++) if (owner[i] === last) owner[i] = 0;
    distinct.pop();
  }
  if (distinct.length === ring.length) return unfoldedOffsetOfDistinct(ring, delta);
  const offset = unfoldedOffsetOfDistinct(distinct, delta);
  return owner.map((k) => offset[k].clone());
}

/**
 * The walls' bottom outer ring: the plate outline `outer` pushed out by the draft over the wall's height
 * (`draftExpansionMm`; none: the outline itself). Count and order are the outline's, which the wall loft and the
 * bottom edits pair the rings by, and a short concave segment cannot fold it.
 */
export function draftPushedBottomRing(outer: THREE.Vector2[], draftExpansionMm: number): THREE.Vector2[] {
  return draftExpansionMm > 0 ? offsetRingUnfolded(outer, draftExpansionMm) : outer;
}

/** `offsetRingUnfolded` on a ring with no coincident consecutive points. */
function unfoldedOffsetOfDistinct(ring: THREE.Vector2[], delta: number): THREE.Vector2[] {
  const out = offsetPolygon2D(ring, delta);
  const n = out.length;
  if (n < 4 || n !== ring.length) return out;
  const backwards = out.map((p, k) => {
    const q = out[(k + 1) % n];
    const a = ring[k];
    const b = ring[(k + 1) % n];
    return (q.x - p.x) * (b.x - a.x) + (q.y - p.y) * (b.y - a.y) < 0;
  });
  const start = backwards.indexOf(false);
  if (start < 0 || !backwards.includes(true)) return out;
  const reach = Math.min(UNFOLD_SEARCH_EDGES, Math.floor(n / 2) - 1);
  const span = Math.floor(n / 2);
  const edge = (k: number): [THREE.Vector2, THREE.Vector2] => [out[((k % n) + n) % n], out[(((k + 1) % n) + n) % n]];

  for (let step = 0; step < n; step++) {
    const a = start + step;
    if (!backwards[a % n]) continue;
    let b = a;
    while (b + 1 < start + n && backwards[(b + 1) % n]) b++;
    // The nearest pair of edges, one before the run and one after it, that cross.
    let found: { i: number; j: number; x: THREE.Vector2 } | null = null;
    for (let sum = 2; sum <= 2 * reach && !found; sum++) {
      for (let back = Math.max(1, sum - reach); back <= Math.min(reach, sum - 1) && !found; back++) {
        const i = a - back;
        const j = b + (sum - back);
        // A swallowtail is never more than half the ring: past that, edges `i` and `j` come round to
        // meet from the other side (circular neighbours share a vertex, which counts as a crossing),
        // and moving every vertex between them to that point would collapse the whole ring to a point:
        // the wall's inner face and rebate one point and the loft a solid block. The
        // guard is the edit layer's own (`shell/shellEdits/shellEdits.polygon.ts`, `unfoldEditedLoop`).
        if (j - i > span) continue;
        const x = segmentCrossing(...edge(i), ...edge(j));
        if (x) found = { i, j, x };
      }
    }
    if (found) {
      for (let v = found.i + 1; v <= found.j; v++) out[((v % n) + n) % n] = found.x.clone();
      step = found.j - start;
    } else {
      step = b - start;
    }
  }
  // A fold whose forward edges do not cross (a Z) is left by the rule above; the edit layer's
  // second pass collapses it.
  const net = removeBacktracking(ring.map((p) => [p.x, p.y]), out.map((p) => [p.x, p.y]));
  return net.loop.some((p, k) => p[0] !== out[k].x || p[1] !== out[k].y) ? net.loop.map(([x, y]) => new THREE.Vector2(x, y)) : out;
}
