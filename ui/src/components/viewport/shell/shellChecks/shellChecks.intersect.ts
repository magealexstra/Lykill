/**
 * shellChecks.intersect.ts -- self-intersecting triangle pairs, the seam-sliver straddle rule.
 *
 * A spatial hash grids every triangle by its bounding box, then
 * for each nearby, non-adjacent pair, a hit requires each triangle to straddle the other's plane by
 * at least `SEAM_STRADDLE_MM` on both sides -- a coplanar seam or a glancing graze (the union's own
 * hairline riser faces) is deliberately not a hit; only a real crossing is.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import type { IntersectCheckResult, ShellCheckIssue } from './shellChecks.types';

/** A hit needs each triangle to straddle the other's plane by at least this much on both sides
 * -- coplanar and glancing contact are excluded on purpose. */
const SEAM_STRADDLE_MM = 0.05;
/** A hit whose straddle runs under this, mm, is a numerical graze and never counts. */
const TINY_STRADDLE_MM = 1e-3;
const PLANE_EPS = 1e-7;
const GRID_CELL_MM = 3;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

interface TriTriResult { kind: 'hit' | 'miss' | 'coplanar' | 'grazing'; lenMm: number }

function triTri(a: Vec3[], b: Vec3[]): TriTriResult {
  const plane = (p: Vec3[]) => {
    const n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
    const l = len3(n) || 1;
    const un: Vec3 = [n[0] / l, n[1] / l, n[2] / l];
    return { n: un, d: -dot(un, p[0]) };
  };
  const planeB = plane(b);
  const da = a.map((p) => { const x = dot(planeB.n, p) + planeB.d; return Math.abs(x) <= PLANE_EPS ? 0 : x; });
  if (da.every((x) => x > 0) || da.every((x) => x < 0)) return { kind: 'miss', lenMm: 0 };
  const planeA = plane(a);
  const db = b.map((p) => { const x = dot(planeA.n, p) + planeA.d; return Math.abs(x) <= PLANE_EPS ? 0 : x; });
  if (db.every((x) => x > 0) || db.every((x) => x < 0)) return { kind: 'miss', lenMm: 0 };
  if (da.every((x) => x === 0) || db.every((x) => x === 0)) return { kind: 'coplanar', lenMm: 0 };
  const depth = Math.min(Math.max(...da), -Math.min(...da), Math.max(...db), -Math.min(...db));
  if (depth < SEAM_STRADDLE_MM) return { kind: 'grazing', lenMm: 0 };
  const D = cross(planeA.n, planeB.n);
  const axis = [0, 1, 2].reduce((m, i) => (Math.abs(D[i]) > Math.abs(D[m]) ? i : m), 0);
  const interval = (p: Vec3[], d: number[]): [number, number] | null => {
    const pts: number[] = [];
    for (let i = 0; i < 3; i++) {
      if (d[i] === 0) pts.push(p[i][axis]);
      const j = (i + 1) % 3;
      if (d[i] * d[j] < 0) pts.push(p[i][axis] + (p[j][axis] - p[i][axis]) * d[i] / (d[i] - d[j]));
    }
    return pts.length ? [Math.min(...pts), Math.max(...pts)] : null;
  };
  const ia = interval(a, da), ib = interval(b, db);
  if (!ia || !ib) return { kind: 'miss', lenMm: 0 };
  const overlap = Math.min(ia[1], ib[1]) - Math.max(ia[0], ib[0]);
  if (overlap <= PLANE_EPS) return { kind: 'miss', lenMm: 0 };
  return { kind: 'hit', lenMm: (overlap * (len3(D) || 1)) / Math.abs(D[axis]) };
}

/**
 * Checks every exterior triangle pair of a whole solid for a real crossing. A hit whose straddle runs under
 * `TINY_STRADDLE_MM` does not fail the check.
 */
export function checkIntersections(
  vertProperties: ArrayLike<number>,
  stride: number,
  triVerts: ArrayLike<number>
): IntersectCheckResult {
  const triCount = triVerts.length / 3;
  const position = (i: number): Vec3 => [vertProperties[i * stride], vertProperties[i * stride + 1], vertProperties[i * stride + 2]];
  const lo = new Float64Array(triCount * 3), hi = new Float64Array(triCount * 3);
  const grid = new Map<string, number[]>();
  for (let t = 0; t < triCount; t++) {
    for (let k = 0; k < 3; k++) { lo[t * 3 + k] = Infinity; hi[t * 3 + k] = -Infinity; }
    for (let e = 0; e < 3; e++) {
      const p = position(triVerts[3 * t + e]);
      for (let k = 0; k < 3; k++) { lo[t * 3 + k] = Math.min(lo[t * 3 + k], p[k]); hi[t * 3 + k] = Math.max(hi[t * 3 + k], p[k]); }
    }
    for (let x = Math.floor(lo[t * 3] / GRID_CELL_MM); x <= Math.floor(hi[t * 3] / GRID_CELL_MM); x++)
      for (let y = Math.floor(lo[t * 3 + 1] / GRID_CELL_MM); y <= Math.floor(hi[t * 3 + 1] / GRID_CELL_MM); y++)
        for (let z = Math.floor(lo[t * 3 + 2] / GRID_CELL_MM); z <= Math.floor(hi[t * 3 + 2] / GRID_CELL_MM); z++) {
          const key = `${x},${y},${z}`;
          const arr = grid.get(key);
          if (arr) arr.push(t); else grid.set(key, [t]);
        }
  }
  const sharesVertex = (t: number, u: number): boolean => {
    const a = [triVerts[3 * t], triVerts[3 * t + 1], triVerts[3 * t + 2]];
    const b = [triVerts[3 * u], triVerts[3 * u + 1], triVerts[3 * u + 2]];
    if (a.some((i) => b.includes(i))) return true;
    for (const i of a) for (const j of b) {
      const p = position(i), q = position(j);
      if (Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[1] - q[1]) < 1e-6 && Math.abs(p[2] - q[2]) < 1e-6) return true;
    }
    return false;
  };

  let hits = 0, maxStraddleLenMm = 0;
  for (let t = 0; t < triCount; t++) {
    const candidates = new Set<number>();
    for (let x = Math.floor(lo[t * 3] / GRID_CELL_MM); x <= Math.floor(hi[t * 3] / GRID_CELL_MM); x++)
      for (let y = Math.floor(lo[t * 3 + 1] / GRID_CELL_MM); y <= Math.floor(hi[t * 3 + 1] / GRID_CELL_MM); y++)
        for (let z = Math.floor(lo[t * 3 + 2] / GRID_CELL_MM); z <= Math.floor(hi[t * 3 + 2] / GRID_CELL_MM); z++)
          for (const u of grid.get(`${x},${y},${z}`) ?? []) if (u !== t) candidates.add(u);
    for (const u of candidates) {
      if (u < t) continue;
      let separated = false;
      for (let k = 0; k < 3; k++) {
        if (lo[t * 3 + k] > hi[u * 3 + k] + 1e-9 || lo[u * 3 + k] > hi[t * 3 + k] + 1e-9) { separated = true; break; }
      }
      if (separated || sharesVertex(t, u)) continue;
      const result = triTri(
        [position(triVerts[3 * t]), position(triVerts[3 * t + 1]), position(triVerts[3 * t + 2])],
        [position(triVerts[3 * u]), position(triVerts[3 * u + 1]), position(triVerts[3 * u + 2])]
      );
      if (result.kind !== 'hit') continue;
      maxStraddleLenMm = Math.max(maxStraddleLenMm, result.lenMm);
      if (result.lenMm >= TINY_STRADDLE_MM) hits++;
    }
  }

  const issues: ShellCheckIssue[] = hits > 0
    ? [{ message: `${hits} self-intersecting triangle pairs (straddle >= ${SEAM_STRADDLE_MM} mm, max ${maxStraddleLenMm.toExponential(2)} mm)` }]
    : [];
  return { pass: hits === 0, hits, issues };
}
