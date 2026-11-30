/**
 * sculptedWalls.relax.ts -- the wall surface relaxed: the rigid ribbons blend into one surface. The outer skin is a
 * grid, one column per station with one row count; every interior sample moves toward the mean of its four neighbours
 * (the rows above and below in its column, the same row in the columns either side, round the loop), `passes` times by
 * `lambda`, the share ramping up from the pinned foot row over `rampRows` and full down to the pinned floor row (a
 * ramp at the floor too would leave each column's last rows its raw straight glide, a flat band over the floor; a
 * reflex corner the line swallows is one station, so no packed fan of ends needs it). The foot row and the floor row
 * are pinned: the wall still stands on the plate's edge and on the footer line. Only the outer skin is relaxed: the
 * inner skin is built under the relaxed one, the wall's thickness held along its normal
 * (`sculptedWalls.skins.ts` `holdUnderOuter`), so the wall keeps its thickness by construction. Smoothing here is of
 * heights and of positions between pinned rows whose order is set by construction; it never places an end or an edge.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { WallSoup } from './sculptedWalls.types';

/** Relaxes the skin's columns (`S`, vertex ids, row 0 the foot, the last row the floor end) in place in the soup. */
export function relaxSkin(W: WallSoup, S: number[][], passes: number, lambda: number, rampRows: number): void {
  const D = S.length;
  if (D < 3 || !(passes > 0) || !(lambda > 0)) return;
  const R = Math.min(...S.map((c) => c.length));
  if (R < 3) return;
  const next = new Float64Array(D * R * 3);
  // The share ramps up from the pinned foot row over `rampRows`: the rows nearest the plate edge, where a fan's
  // columns sit closest, move least. Full down to the floor row.
  const share = (r: number): number => lambda * Math.min(1, rampRows > 0 ? r / rampRows : 1);
  for (let pass = 0; pass < passes; pass++) {
    for (let j = 0; j < D; j++) {
      const left = S[(j - 1 + D) % D], right = S[(j + 1) % D], col = S[j];
      for (let r = 1; r < R - 1; r++) {
        const v = col[r], up = col[r - 1], dn = col[r + 1], l = left[r], rt = right[r];
        const lam = share(r);
        for (let k = 0; k < 3; k++) {
          const mean = (W.V[3 * up + k] + W.V[3 * dn + k] + W.V[3 * l + k] + W.V[3 * rt + k]) / 4;
          next[(j * R + r) * 3 + k] = W.V[3 * v + k] + lam * (mean - W.V[3 * v + k]);
        }
      }
    }
    for (let j = 0; j < D; j++) {
      for (let r = 1; r < R - 1; r++) {
        const v = S[j][r];
        for (let k = 0; k < 3; k++) W.V[3 * v + k] = next[(j * R + r) * 3 + k];
      }
    }
  }
}
