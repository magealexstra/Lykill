/**
 * mountToWall.snap.read -- the wall at a part's face (`readWallAt`: the grid of rays and the face they leave by) and
 * the seat squared to it (`squaredSeat`).
 *
 * The public API is re-exported from `index.ts`.
 */

import * as THREE from 'three';
import type { LykillPartPlanSeat } from '@/types/lykillBoard';
import type { WallFace } from '@/data/wallParts';
import { isWallFace, throughSolid, trianglesNear, type WallTris } from '../mountToWall.rays';
import { movedSeat } from '../mountToWall.seat';
import { insideLoop } from '../../shell/outline2d';
import { MOUNT_REACH_MM, type WallRegion, type SeatBoxMm } from '../mountToWall.types';
import { attachFaceOf, levelledSeat, planDirectionOf, squareTurnOf, surfaceAheadOf } from './mountToWall.snap.surface';

/** The faces a part faces: within this of its axis, degrees (`readWallAt`). */
const FACING_ANGLE_DEG = 15;

/** The rays start this far behind the face, inside the case, so a face set through the wall still
 * meets the wall's inner face first, mm. */
const RAYS_BEHIND_MM = 10;

/** The rays over the face: this many across its width and up its height, its edges and middle among them. */
const FACE_RAYS = 3;

/** A ray leaves by the face the part stands on, for the lean, when its face's normal is within this of that face's,
 * degrees. */
const FACE_TOL_DEG = 10;

/** The grid's edge rays start this far inside the face's edges, mm. */
const FACE_INSET_MM = 0.5;

/** The square is read and made this many times, so the place it ends on is read where it ends. */
const SQUARE_PASSES = 3;

/** The wall as read at a part's face: its normal (out of the case, into the wall), how far the face's point stands
 * into the wall past the surface the part registers to, mm; and the same as a LEVEL part is squared (`level`: its face's
 * top edge's depth, the face a plane). For a face SET INTO its wall (`WallFace.embedMm`), along the face's axis from its
 * plane: how far on the wall's inner face stands where the ray the reading stands on enters it (`innerMm`), and the
 * least distance on to the outer face over every ray (`outerMm`: below 0 where the face already stands past it). */
interface WallReading {
  normal: THREE.Vector3;
  intoMm: number;
  level: { intoMm: number };
  embed: { innerMm: number; outerMm: number };
}

/**
 * The wall at the face of a part on `seat` (see the header), its surface the outer face the part stands on; `null`
 * where no ray over the face meets the wall within `MOUNT_REACH_MM` of it. `inCase`: the region inside the walls, where
 * only rays that start inside it are read (a ray that starts past a wall would read that wall from outside as the
 * part's own).
 */
export function readWallAt(
  tris: WallTris, seat: LykillPartPlanSeat, box: SeatBoxMm, datumZ: number, facingAxis: THREE.Vector3 | null = null,
  inCase: WallRegion | null = null,
): WallReading | null {
  const f = attachFaceOf(seat, box, datumZ);
  const faces = facingAxis ?? f.axis;
  const near = trianglesNear(tris, f.onFace, Math.hypot(f.halfU, f.halfV) + RAYS_BEHIND_MM + MOUNT_REACH_MM + 5);
  const reachMm = RAYS_BEHIND_MM + MOUNT_REACH_MM;
  // Each ray's leaving point on the outer face, the face's normal there, how far off the face's point it starts, and
  // where it enters and leaves the wall along the axis from the face's plane.
  type Exit = { at: THREE.Vector3; n: THREE.Vector3; offMm: number; row: number; inMm: number; outMm: number };
  const cast = (s: number, t: number, row: number): Exit | null => {
    const origin = f.onFace.clone().addScaledVector(f.u, s).addScaledVector(f.v, t).addScaledVector(f.axis, -RAYS_BEHIND_MM);
    if (inCase && !insideLoop(inCase.outline, origin.x, origin.y)) return null;
    const hit = surfaceAheadOf(near, origin, f.axis, reachMm);
    // The wall's inner face, met from inside the case: a face that looks down is the plate's.
    if (!hit || !isWallFace(hit.normal)) return null;
    const through = throughSolid(near, origin, f.axis, hit);
    if (!through || through.outTri === null) return null;
    return {
      at: origin.clone().addScaledVector(f.axis, through.outMm), n: near.n[through.outTri], offMm: Math.hypot(s, t), row,
      inMm: hit.d - RAYS_BEHIND_MM, outMm: through.outMm - RAYS_BEHIND_MM,
    };
  };
  const exits: Exit[] = [];
  const su = Math.max(0, f.halfU - FACE_INSET_MM), sv = Math.max(0, f.halfV - FACE_INSET_MM);
  for (let i = 0; i < FACE_RAYS; i++) {
    for (let j = 0; j < FACE_RAYS; j++) {
      const e = cast(su * ((2 * i) / (FACE_RAYS - 1) - 1), sv * ((2 * j) / (FACE_RAYS - 1) - 1), j);
      if (e) exits.push(e);
    }
  }
  if (exits.length === 0) return null;
  // A face set into its wall is held short of the outer face to its very corners, past the grid's inset.
  const corners = [[1, 1], [-1, 1], [1, -1], [-1, -1]].flatMap(([a, b]) => cast(a * f.halfU, b * f.halfV, -1) ?? []);
  const cosFacing = Math.cos(THREE.MathUtils.degToRad(FACING_ANGLE_DEG));
  const facing = exits.filter((e) => e.n.dot(faces) >= cosFacing);
  const stands = facing.length > 0
    ? facing.reduce((best, e) => (e.offMm < best.offMm ? e : best))
    : exits.reduce((best, e) => (e.n.dot(faces) > best.n.dot(faces) ? e : best));
  const cosTol = Math.cos(THREE.MathUtils.degToRad(FACE_TOL_DEG));
  const normal = stands.n.clone();
  if (new Set(exits.filter((e) => e.n.dot(stands.n) >= cosTol).map((e) => e.row)).size < 2) normal.addScaledVector(f.v, -normal.dot(f.v));
  normal.normalize();
  const intoMm = f.onFace.clone().sub(stands.at).dot(normal);
  const embed = { innerMm: stands.inMm, outerMm: Math.min(...[...exits, ...corners].map((e) => e.outMm)) };
  return { normal, intoMm, level: { intoMm: intoMm + f.halfV * f.v.dot(normal) }, embed };
}

/** How far a face read as `reading` moves toward its wall to stand at its distance (see the header), mm: a face set
 * through its wall to `face.intoMm` past the outer face; a face SET INTO it to `face.embedMm` past the inner face, held
 * short of the outer face at every ray. `topMm`: how far the face's top edge stands ahead of its point toward the wall
 * (a level part, squared by that edge; 0 for the point itself). */
function travelOf(reading: WallReading, face: WallFace, topMm: number): number {
  if (face.embedMm === undefined) return face.intoMm - (reading.intoMm + topMm);
  return Math.min(reading.embed.innerMm - topMm + face.embedMm, reading.embed.outerMm);
}

/** `seat` squared to the wall at its face and set at its distance, leaning with the wall or held `level` (see the
 * header); `null` where no wall is met. */
export function squaredSeat(
  tris: WallTris, seat: LykillPartPlanSeat, box: SeatBoxMm, datumZ: number, face: WallFace, level = false,
): LykillPartPlanSeat | null {
  let out = level ? levelledSeat(seat, box, datumZ) : seat;
  const facing = attachFaceOf(seat, box, datumZ).axis;
  for (let pass = 0; pass < SQUARE_PASSES; pass++) {
    const reading = readWallAt(tris, out, box, datumZ, facing);
    if (!reading) return pass === 0 ? null : out;
    const f = attachFaceOf(out, box, datumZ);
    if (!level) {
      const turn = squareTurnOf(f.axis, reading.normal, f.v);
      const to = f.onFace.clone().addScaledVector(reading.normal, travelOf(reading, face, 0));
      out = movedSeat(out, datumZ, f.onFace, to, turn);
      continue;
    }
    const along = planDirectionOf(reading.normal);
    const axis = planDirectionOf(f.axis);
    if (!along || !axis) return pass === 0 ? null : out;
    // The face's top edge into the wall past its surface: the face's point's reading carried up the face (a plane).
    const to = f.onFace.clone().addScaledVector(along, travelOf(reading, face, reading.level.intoMm - reading.intoMm) / along.dot(reading.normal));
    out = movedSeat(out, datumZ, f.onFace, to, new THREE.Quaternion().setFromUnitVectors(axis, along));
  }
  return out;
}
