/**
 * sculptedPlate.square.measure.ts -- Square the Top's measures (`sculptedPlate.square.ts`): the least gap between two
 * bodies' boxes (`boxDistance`), the true gap between two triangles (`triGapUnder`, the pairs' web) and between two
 * sheets (`sheetsGap`, the skin as built: the bar's reading and plate:check's), and the slide that tilts a bar's end to its column's corner (`endSlide`). Pure: points in, numbers out. Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec3 } from 'manifold-3d';
import { cross, dot, len3, sub } from './sculptedPlate.soup';

/** A body's box in the frame: its placement, half widths, depth under its top, and its eight corners (by x, y, top). */
export interface BodyBox { m: THREE.Matrix4; inv: THREE.Matrix4; hx: number; hy: number; depth: number; c: THREE.Vector3[] }

/** A box's twelve edges, as corner index pairs (corners differing in one bit). */
const BOX_EDGES: [number, number][] = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((a) => [1, 2, 4].filter((bit) => !(a & bit)).map((bit): [number, number] => [a, a | bit]));

/** A point's distance from a box (0 inside). */
function pointToBox(p: THREE.Vector3, b: BodyBox): number {
  const l = p.clone().applyMatrix4(b.inv);
  const dx = Math.max(Math.abs(l.x) - b.hx, 0), dy = Math.max(Math.abs(l.y) - b.hy, 0);
  const dz = Math.max(l.z, -b.depth - l.z, 0);
  return Math.hypot(dx, dy, dz);
}

/** The least distance between segments p1-q1 and p2-q2 (Ericson, Real-Time Collision Detection 5.1.9). */
function segmentGap(p1: THREE.Vector3, q1: THREE.Vector3, p2: THREE.Vector3, q2: THREE.Vector3): number {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  let s = den > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}

/** The least distance between two boxes' bodies: 0 when they overlap (separating axes); else the least of each one's
 * corners to the other and every pair of edges. */
export function boxDistance(A: BodyBox, B: BodyBox): number {
  const axesOf = (X: BodyBox): THREE.Vector3[] => [0, 1, 2].map((k) => new THREE.Vector3().setFromMatrixColumn(X.m, k).normalize());
  const aa = axesOf(A), ba = axesOf(B);
  const axes = [...aa, ...ba, ...aa.flatMap((u) => ba.map((v) => u.clone().cross(v)))].filter((n) => n.lengthSq() > 1e-10);
  const separated = axes.some((n) => {
    const pa = A.c.map((p) => p.dot(n)), pb = B.c.map((p) => p.dot(n));
    return Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa);
  });
  if (!separated) return 0;
  let d = Math.min(...A.c.map((p) => pointToBox(p, B)), ...B.c.map((p) => pointToBox(p, A)));
  for (const [i, j] of BOX_EDGES) for (const [k, l] of BOX_EDGES) d = Math.min(d, segmentGap(A.c[i], A.c[j], B.c[k], B.c[l]));
  return d;
}

/** THE BAR'S END TILTED TO THE COLUMN'S CORNER: how far, along the bar's length `ex` (its local x, a unit vector), the
 * bar's near bottom end corner `q` slides to lie in the plane through the end socket's outer corner edge (`t` its top
 * corner, `b` its bottom) and the bar's near top end corner `p`, so the four-cornered face closing that end lies flat.
 * Null when that plane runs along the bar, where no slide along it flattens the face. */
export function endSlide(t: Vec3, b: Vec3, p: Vec3, q: Vec3, ex: Vec3): number | null {
  const n = cross(sub(b, t), sub(p, t));
  const along = dot(ex, n);
  if (Math.abs(along) < 1e-9 * Math.max(len3(n), 1e-12)) return null;
  return -dot(sub(q, t), n) / along;
}

/** A triangle as its three corners. */
export type Tri3 = [Vec3, Vec3, Vec3];

/** The point the last `segSegSq` or `closestInto` read, written in place so the gap's hot loops allocate nothing. */
const hit: Vec3 = [0, 0, 0];

/** The square of the least distance between segments p-q and r-s (Ericson, Real-Time Collision Detection 5.1.9), with
 * the vector from the point on r-s to the point on p-q it is read at in `gap` and that point on p-q in `hit`. */
function segSegSq(p: Vec3, q: Vec3, r: Vec3, s: Vec3, gap: Vec3): number {
  const d0 = q[0] - p[0], d1 = q[1] - p[1], d2 = q[2] - p[2];
  const g0 = s[0] - r[0], g1 = s[1] - r[1], g2 = s[2] - r[2];
  const w0 = p[0] - r[0], w1 = p[1] - r[1], w2 = p[2] - r[2];
  const a = d0 * d0 + d1 * d1 + d2 * d2, e = g0 * g0 + g1 * g1 + g2 * g2, f = g0 * w0 + g1 * w1 + g2 * w2;
  let u = 0, v = 0;
  if (a <= 1e-12 && e <= 1e-12) {
    hit[0] = p[0]; hit[1] = p[1]; hit[2] = p[2];
    gap[0] = w0; gap[1] = w1; gap[2] = w2;
    return w0 * w0 + w1 * w1 + w2 * w2;
  }
  if (a <= 1e-12) v = Math.min(1, Math.max(0, f / e));
  else {
    const c = d0 * w0 + d1 * w1 + d2 * w2;
    if (e <= 1e-12) u = Math.min(1, Math.max(0, -c / a));
    else {
      const b = d0 * g0 + d1 * g1 + d2 * g2, den = a * e - b * b;
      u = den > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      v = (b * u + f) / e;
      if (v < 0) { v = 0; u = Math.min(1, Math.max(0, -c / a)); } else if (v > 1) { v = 1; u = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  const x0 = p[0] + d0 * u, x1 = p[1] + d1 * u, x2 = p[2] + d2 * u;
  hit[0] = x0; hit[1] = x1; hit[2] = x2;
  gap[0] = x0 - (r[0] + g0 * v); gap[1] = x1 - (r[1] + g1 * v); gap[2] = x2 - (r[2] + g2 * v);
  return gap[0] * gap[0] + gap[1] * gap[1] + gap[2] * gap[2];
}

/** Whether the segment p-q passes through the triangle (Moller and Trumbore, on the segment's span). */
function segPierces(p: Vec3, q: Vec3, a: Vec3, b: Vec3, c: Vec3): boolean {
  const d0 = q[0] - p[0], d1 = q[1] - p[1], d2 = q[2] - p[2];
  const e10 = b[0] - a[0], e11 = b[1] - a[1], e12 = b[2] - a[2];
  const e20 = c[0] - a[0], e21 = c[1] - a[1], e22 = c[2] - a[2];
  const h0 = d1 * e22 - d2 * e21, h1 = d2 * e20 - d0 * e22, h2 = d0 * e21 - d1 * e20;
  const det = e10 * h0 + e11 * h1 + e12 * h2;
  if (Math.abs(det) < 1e-12) return false;
  const s0 = p[0] - a[0], s1 = p[1] - a[1], s2 = p[2] - a[2];
  const u = (s0 * h0 + s1 * h1 + s2 * h2) / det;
  if (u < 0 || u > 1) return false;
  const q0 = s1 * e12 - s2 * e11, q1 = s2 * e10 - s0 * e12, q2 = s0 * e11 - s1 * e10;
  const v = (d0 * q0 + d1 * q1 + d2 * q2) / det;
  if (v < 0 || u + v > 1) return false;
  const t = (e20 * q0 + e21 * q1 + e22 * q2) / det;
  return t >= 0 && t <= 1;
}

/** The closest point to `p` on the triangle `a b c` (Ericson, Real-Time Collision Detection 5.1.5), written to `hit`. */
function closestInto(p: Vec3, a: Vec3, b: Vec3, c: Vec3): void {
  const ab0 = b[0] - a[0], ab1 = b[1] - a[1], ab2 = b[2] - a[2];
  const ac0 = c[0] - a[0], ac1 = c[1] - a[1], ac2 = c[2] - a[2];
  const ap0 = p[0] - a[0], ap1 = p[1] - a[1], ap2 = p[2] - a[2];
  const d1 = ab0 * ap0 + ab1 * ap1 + ab2 * ap2, d2 = ac0 * ap0 + ac1 * ap1 + ac2 * ap2;
  if (d1 <= 0 && d2 <= 0) { hit[0] = a[0]; hit[1] = a[1]; hit[2] = a[2]; return; }
  const bp0 = p[0] - b[0], bp1 = p[1] - b[1], bp2 = p[2] - b[2];
  const d3 = ab0 * bp0 + ab1 * bp1 + ab2 * bp2, d4 = ac0 * bp0 + ac1 * bp1 + ac2 * bp2;
  if (d3 >= 0 && d4 <= d3) { hit[0] = b[0]; hit[1] = b[1]; hit[2] = b[2]; return; }
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); hit[0] = a[0] + v * ab0; hit[1] = a[1] + v * ab1; hit[2] = a[2] + v * ab2; return; }
  const cp0 = p[0] - c[0], cp1 = p[1] - c[1], cp2 = p[2] - c[2];
  const d5 = ab0 * cp0 + ab1 * cp1 + ab2 * cp2, d6 = ac0 * cp0 + ac1 * cp1 + ac2 * cp2;
  if (d6 >= 0 && d5 <= d6) { hit[0] = c[0]; hit[1] = c[1]; hit[2] = c[2]; return; }
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); hit[0] = a[0] + w * ac0; hit[1] = a[1] + w * ac1; hit[2] = a[2] + w * ac2; return; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    hit[0] = b[0] + w * (c[0] - b[0]); hit[1] = b[1] + w * (c[1] - b[1]); hit[2] = b[2] + w * (c[2] - b[2]);
    return;
  }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  hit[0] = a[0] + ab0 * v + ac0 * w; hit[1] = a[1] + ab1 * v + ac1 * w; hit[2] = a[2] + ab2 * v + ac2 * w;
}

/** A triangle's bounding sphere, as its centre (`c`) and the furthest corner's distance from it (returned). */
function sphereOf(t: Tri3, c: Vec3): number {
  c[0] = (t[0][0] + t[1][0] + t[2][0]) / 3; c[1] = (t[0][1] + t[1][1] + t[2][1]) / 3; c[2] = (t[0][2] + t[1][2] + t[2][2]) / 3;
  return Math.max(Math.hypot(t[0][0] - c[0], t[0][1] - c[1], t[0][2] - c[2]), Math.hypot(t[1][0] - c[0], t[1][1] - c[1], t[1][2] - c[2]), Math.hypot(t[2][0] - c[0], t[2][1] - c[1], t[2][2] - c[2]));
}

const centreA: Vec3 = [0, 0, 0], centreB: Vec3 = [0, 0, 0], gapVec: Vec3 = [0, 0, 0];

/** THE TRUE GAP between two triangles where it is under `under` (null where their bounding spheres or boxes stand that
 * far apart or more): 0 where an edge of one passes through the other; else the least of each one's corners to the other
 * and every pair of edges. With the point of `a` it is read at. */
export function triGapUnder(a: Tri3, b: Tri3, under: number): { mm: number; at: Vec3 } | null {
  const ra = sphereOf(a, centreA), rb = sphereOf(b, centreB);
  if (Math.hypot(centreA[0] - centreB[0], centreA[1] - centreB[1], centreA[2] - centreB[2]) - ra - rb >= under) return null;
  // The triangles' bounding boxes stand `under` apart or more (never more than the true gap, kept clear of rounding by
  // a nanometre): the gap is no less, and no caller reads one that large.
  let boxGapSq = 0;
  for (let i = 0; i < 3; i++) {
    const lo = Math.max(Math.min(a[0][i], a[1][i], a[2][i]) - Math.max(b[0][i], b[1][i], b[2][i]), Math.min(b[0][i], b[1][i], b[2][i]) - Math.max(a[0][i], a[1][i], a[2][i]));
    if (lo > 0) boxGapSq += lo * lo;
  }
  if (boxGapSq > 0 && Math.sqrt(boxGapSq) >= under + 1e-9) return null;
  for (let k = 0; k < 3; k++) {
    if (segPierces(a[k], a[(k + 1) % 3], b[0], b[1], b[2])) return { mm: 0, at: a[k] };
    if (segPierces(b[k], b[(k + 1) % 3], a[0], a[1], a[2])) { closestInto(b[k], a[0], a[1], a[2]); return { mm: 0, at: [hit[0], hit[1], hit[2]] }; }
  }
  // A candidate is measured (its vector's length) only when its square is within a hair of the least so far: the least
  // is the shortest length, as the lengths compare, and a square past that hair cannot be one.
  let bestMm = Infinity, limitSq = Infinity;
  let bx = a[0][0], by = a[0][1], bz = a[0][2];
  const take = (sq: number, vx: number, vy: number, vz: number, x: number, y: number, z: number): void => {
    if (sq > limitSq) return;
    const mm = Math.hypot(vx, vy, vz);
    if (mm < bestMm) { bestMm = mm; limitSq = sq * (1 + 1e-9); bx = x; by = y; bz = z; }
  };
  for (const p of a) {
    closestInto(p, b[0], b[1], b[2]);
    const dx = p[0] - hit[0], dy = p[1] - hit[1], dz = p[2] - hit[2];
    take(dx * dx + dy * dy + dz * dz, dx, dy, dz, p[0], p[1], p[2]);
  }
  for (const p of b) {
    closestInto(p, a[0], a[1], a[2]);
    const qx = hit[0], qy = hit[1], qz = hit[2], dx = p[0] - qx, dy = p[1] - qy, dz = p[2] - qz;
    take(dx * dx + dy * dy + dz * dz, dx, dy, dz, qx, qy, qz);
  }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const sq = segSegSq(a[i], a[(i + 1) % 3], b[j], b[(j + 1) % 3], gapVec);
    take(sq, gapVec[0], gapVec[1], gapVec[2], hit[0], hit[1], hit[2]);
  }
  return { mm: bestMm, at: [bx, by, bz] };
}

/** THE SKIN'S WEB: the least true gap between a skin's top sheet and its bottom sheet (every top triangle against every
 * bottom one, `triGapUnder`) and the point of the top sheet it is read at; Infinity where either sheet is empty. */
export function sheetsGap(top: readonly Tri3[], bot: readonly Tri3[]): { mm: number; at: Vec3 } {
  let best: { mm: number; at: Vec3 } = { mm: Infinity, at: [0, 0, 0] };
  for (const t of top) for (const b of bot) { const g = triGapUnder(t, b, best.mm); if (g && g.mm < best.mm) best = g; }
  return best;
}
