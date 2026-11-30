/**
 * shellChecks.nearCuts.ts -- the cuts the case builder makes on purpose, as the thin-wall sampler leaves them alone.
 *
 * A cut is the solid the builder subtracted (a port or MCU opening, a sleeve's bore, a pass-through hole, a screw bore,
 * a plate hole), a closed mesh in the case's frame. The edge of an opening is the builder's own, never a wall that
 * prints thin, so a sample whose point lies within the print's tolerance of a cut's surface is not read; a sample farther
 * off is, so a sliver standing beside a cut is still named.
 *
 * Triangles are held in a sparse grid of `NEAR_CELL_MM` cells (each triangle in every cell its box, grown by the
 * tolerance, covers); a triangle covering more than `NEAR_CELLS_MAX` cells (the long side of a through-cutter) is held
 * apart and tried by every query.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** A cut's solid: a mesh as the case builders hand one on. */
export interface CutMesh {
  vertProperties: ArrayLike<number>;
  triVerts: ArrayLike<number>;
}

const NEAR_CELL_MM = 2;
const NEAR_CELLS_MAX = 512;

/** The distance from point `p` to triangle `abc`, squared (the closest point of the triangle). */
function distanceSqToTriangle(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number,
): number {
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  const sq = (x: number, y: number, z: number): number => x * x + y * y + z * z;
  if (d1 <= 0 && d2 <= 0) return sq(apx, apy, apz);
  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return sq(bpx, bpy, bpz);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return sq(px - (ax + v * abx), py - (ay + v * aby), pz - (az + v * abz));
  }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return sq(cpx, cpy, cpz);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return sq(px - (ax + w * acx), py - (ay + w * acy), pz - (az + w * acz));
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return sq(px - (bx + w * (cx - bx)), py - (by + w * (cy - by)), pz - (bz + w * (cz - bz)));
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom, w = vc * denom;
  return sq(px - (ax + abx * v + acx * w), py - (ay + aby * v + acy * w), pz - (az + abz * v + acz * w));
}

/**
 * The test `nearCut(x, y, z)` for `cuts`: whether the point lies within `toleranceMm` of the surface of any cut. With no
 * cut it is `null`, so the caller tests nothing.
 */
export function nearCutsOf(cuts: readonly CutMesh[], toleranceMm: number): ((x: number, y: number, z: number) => boolean) | null {
  // Every triangle's nine corner numbers in one array, by index.
  const corners: number[] = [];
  for (const cut of cuts) {
    const v = cut.vertProperties, t = cut.triVerts;
    for (let k = 0; k + 2 < t.length; k += 3) {
      for (let c = 0; c < 3; c++) corners.push(v[3 * t[k + c]], v[3 * t[k + c] + 1], v[3 * t[k + c] + 2]);
    }
  }
  const count = corners.length / 9;
  if (count === 0) return null;
  const cell = (x: number): number => Math.floor(x / NEAR_CELL_MM);
  const cells = new Map<string, number[]>();
  const large: number[] = [];
  for (let i = 0; i < count; i++) {
    const o = 9 * i;
    const lo = [0, 1, 2].map((a) => cell(Math.min(corners[o + a], corners[o + 3 + a], corners[o + 6 + a]) - toleranceMm));
    const hi = [0, 1, 2].map((a) => cell(Math.max(corners[o + a], corners[o + 3 + a], corners[o + 6 + a]) + toleranceMm));
    if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > NEAR_CELLS_MAX) { large.push(i); continue; }
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const key = `${x},${y},${z}`;
      const list = cells.get(key);
      if (list) list.push(i); else cells.set(key, [i]);
    }
  }
  const limitSq = toleranceMm * toleranceMm;
  const within = (i: number, x: number, y: number, z: number): boolean => {
    const o = 9 * i;
    return distanceSqToTriangle(x, y, z, corners[o], corners[o + 1], corners[o + 2], corners[o + 3], corners[o + 4], corners[o + 5], corners[o + 6], corners[o + 7], corners[o + 8]) <= limitSq;
  };
  return (x, y, z) => {
    if (large.some((i) => within(i, x, y, z))) return true;
    return (cells.get(`${cell(x)},${cell(y)},${cell(z)}`) ?? []).some((i) => within(i, x, y, z));
  };
}
