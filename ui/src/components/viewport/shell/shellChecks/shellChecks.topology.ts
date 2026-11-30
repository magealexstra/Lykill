/**
 * shellChecks.topology.ts -- components, genus against expected, volume, and the pre-constructor
 * edge check: the manifold-ness check run on a hand-assembled triangle soup before it is ever handed
 * to the Manifold constructor, which accepts hand-assembled meshes once their edges check clean.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { ShellCheckIssue, TopologyCheckResult } from './shellChecks.types';

/**
 * Walks a triangle soup's edges before any Manifold constructor call: every edge must be shared
 * by exactly two triangles, once in each direction (a closed, consistently wound 2-manifold). It
 * takes a plain flat triangle-index list, so any caller assembling a soup by hand can call this
 * before constructing.
 *
 * An undirected edge is the number `low * N + high` (N one past the largest vertex index), its value the
 * occurrence count in the bits above 2 and the directions seen in the low two bits (1: low to high, 2: high
 * to low, 3: a degenerate edge, both at once). An edge is matched when it occurs twice and has both bits.
 */
export function checkSoupEdges(triangles: ArrayLike<number>): { unmatchedEdges: number; totalEdges: number } {
  let top = 0;
  for (let i = 0; i < triangles.length; i++) if (triangles[i] > top) top = triangles[i];
  const N = top + 1;
  const seen = new Map<number, number>();
  const triCount = triangles.length / 3;
  for (let t = 0; t < triCount; t++) {
    const a = triangles[t * 3], b = triangles[t * 3 + 1], c = triangles[t * 3 + 2];
    for (let e = 0; e < 3; e++) {
      const u = e === 0 ? a : e === 1 ? b : c;
      const v = e === 0 ? b : e === 1 ? c : a;
      const key = u < v ? u * N + v : v * N + u;
      const dir = u < v ? 1 : u > v ? 2 : 3;
      const was = seen.get(key) ?? 0;
      seen.set(key, ((was >> 2) + 1) << 2 | ((was & 3) | dir));
    }
  }
  let unmatched = 0;
  for (const value of seen.values()) if (value !== (2 << 2 | 3)) unmatched++;
  return { unmatchedEdges: unmatched, totalEdges: seen.size };
}

/** A part counts as a body above this volume, mm3: the aperture check's numerical-noise floor. */
export const BODY_VOLUME_FLOOR_MM3 = 1e-3;

/**
 * Components, genus against `expectedGenus`, and volume on a finished `Manifold`. `soupEdges`, when supplied, folds
 * `checkSoupEdges`'s result into the same verdict (the caller ran it on the soup right before
 * building `solid`).
 */
export function checkTopology(
  mf: ManifoldToplevel,
  solid: Manifold,
  expectedGenus: number,
  soupEdges: { unmatchedEdges: number; totalEdges: number } | null = null
): TopologyCheckResult {
  const mesh = solid.getMesh();
  const rebuilt = new mf.Manifold(mesh);
  const parts = rebuilt.decompose();
  // A body has triangles and a volume: a mesh read back through `bufferGeometryToManifold` can carry unreferenced
  // vertices, which `decompose()` returns as empty parts of their own, and a zero-volume sheet (as at a PCB
  // column) is a part that holds nothing to print.
  const components = parts.filter((p) => p.numTri() > 0 && p.getProperties().volume > BODY_VOLUME_FLOOR_MM3).length;
  parts.forEach((p) => p.delete());
  const genus = rebuilt.genus();
  const volumeMm3 = rebuilt.getProperties().volume;
  rebuilt.delete();

  const issues: ShellCheckIssue[] = [];
  if (components !== 1) issues.push({ message: `${components} components, expected 1` });
  if (genus !== expectedGenus) issues.push({ message: `genus ${genus}, expected ${expectedGenus}` });
  if (!(volumeMm3 > 0)) issues.push({ message: `volume ${volumeMm3} mm3, expected > 0` });
  if (soupEdges && soupEdges.unmatchedEdges > 0) {
    issues.push({ message: `${soupEdges.unmatchedEdges} of ${soupEdges.totalEdges} soup edges unmatched before construction` });
  }

  return { pass: issues.length === 0, components, genus, expectedGenus, volumeMm3, issues };
}
