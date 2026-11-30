/**
 * sculptedWalls.faces.ts -- the walls' two faces at a height, in plan, read off the walls' own skins
 * (`SculptedWallsResult.skins`), never off a slice of their mesh. Each column of a skin runs from its foot at the plate's
 * edge down to its end on the plinth's top; the face at a height is the loop of the columns' places there, in station
 * order. Under a column's end the face is the end itself (the plinth stands plumb to the floor); over a column's foot it
 * is the foot (the plate's edge stands there).
 *
 * Pure arithmetic on plain data.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec2, Vec3 } from 'manifold-3d';

/** The heights the bosses read the faces at stand this far apart over the seat, each in the middle of its step, mm:
 * finer costs a loop of every column per step; coarser lets a leaning face move between two reads by its lean over
 * half a step, which no comparison sees. */
export const FACE_STEP_MM = 0.5;

/** Height `k` over the seat, mm: the middle of step `k`. */
export const faceLevelMm = (k: number): number => (k + 0.5) * FACE_STEP_MM;

/** Where `column` (its foot first, down to its end) stands at height `z`, in plan: on the first of its segments, from
 * the end up, that spans `z`. */
function columnAt(column: readonly Vec3[], z: number): Vec2 {
  const end = column[column.length - 1];
  if (z <= end[2]) return [end[0], end[1]];
  for (let i = column.length - 1; i > 0; i--) {
    const lo = column[i], hi = column[i - 1];
    if ((lo[2] - z) * (hi[2] - z) <= 0) {
      const dz = hi[2] - lo[2];
      const t = Math.abs(dz) > 1e-12 ? (z - lo[2]) / dz : 0;
      return [lo[0] + (hi[0] - lo[0]) * t, lo[1] + (hi[1] - lo[1]) * t];
    }
  }
  return [column[0][0], column[0][1]];
}

/** Both faces of a half's walls over a seat at `seatZ`: each height's loop made the first time it is asked for and kept. */
export interface WallFaces {
  /** The inner face (the cavity's edge) and the outer face at `z` over the seat, in station order. */
  inner(z: number): Vec2[];
  outer(z: number): Vec2[];
  /** The highest height read so far over the seat (`-Infinity` before any), how many loops were made, and their cost,
   * ms. */
  highestMm: number;
  made: number;
  ms: number;
}

/** The faces of `skins` over a seat at `seatZ`. */
export function wallFacesOver(skins: { outer: readonly (readonly Vec3[])[]; inner: readonly (readonly Vec3[])[] }, seatZ: number): WallFaces {
  const kept = { inner: new Map<number, Vec2[]>(), outer: new Map<number, Vec2[]>() };
  const faces: WallFaces = {
    inner: (z) => loopAt('inner', z),
    outer: (z) => loopAt('outer', z),
    highestMm: -Infinity,
    made: 0,
    ms: 0,
  };
  function loopAt(skin: 'inner' | 'outer', z: number): Vec2[] {
    const known = kept[skin].get(z);
    if (known) return known;
    const t0 = performance.now();
    const loop = skins[skin].map((column) => columnAt(column, seatZ + z));
    kept[skin].set(z, loop);
    faces.highestMm = Math.max(faces.highestMm, z);
    faces.made++;
    faces.ms += performance.now() - t0;
    return loop;
  }
  return faces;
}
