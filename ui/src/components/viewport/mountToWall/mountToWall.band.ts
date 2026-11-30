/**
 * mountToWall.band.ts -- THE BAND: the uniform rectangle round a wall mount at its end face, read off its model and
 * declared in its folder (`part.mount.band`). THE CUT IS THE BAND, never the mount's outline.
 *
 * - THE SEATED BAND (`seatedBandOf`): the declared band in the seated frame (`data/wallParts.ts`, turned with the mount
 *   by `mountFaceSign`): its centre on the end face (the seated low z), its width along x, its height along y, its depth
 *   from the face into the case (+z), and the corner radius of the cut through the wall for it (the part's one
 *   declaration of its cut's rounding, `bandCutCornerOf`).
 * - ITS RAYS (`bandRays`): the centre's and the four corners' (inset `CORNER_INSET_MM` from the band's edges), each
 *   from behind the band's back (inside the case) out along the part's axis (the seated -z as posed), with where it
 *   passes through the wall's solid. One reading for the landing (`mountToWall.snap/`: a landing takes the first
 *   place where every ray meets the wall, `wallAcrossBand`) and for the check below.
 * - THE LIVE CHECK (`checkBandOnWalls`), on the bare walls' triangles, after the walls: rays only, no kernel call. It
 *   says THE CUT CAN BE MADE, or names why not for the collisions bar: no wall under the band (no ray meets one), the
 *   band through the baseplate (a corner of the band under the floor datum), no mount to set in, the instance's cut
 *   off. A wall lower than the band (a top corner's ray meets no wall), or one that does not reach its whole band, is
 *   amber: the cut can be made and the part stands proud of the wall there. A wall lower than the band carries its
 *   figures (`bandProudOf`: the wall's top at the band's centre against the band's highest corner, over the floor
 *   datum; `proudLine`). The openings are reported from the folder. A mount SET INTO its wall (`WallFace.embedMm`)
 *   takes the same check, its word that it can be set in: merged with the wall, never cut.
 *
 * Pure: no store, no React, no kernel.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillPartPlanSeat } from '@/types/lykillBoard';
import { isEmbeddedFace, mountFaceSign, type WallPartMountSpec } from '@/data/wallParts';
import type { PartOpeningDeclaration } from '@/data/peripheralCatalog.part';
import { readClearanceMm } from '../validation/clearanceReading';
import { mountPoseOf } from './mountToWall.seat';
import { type WallTris, firstHit, isWallFace, throughSolid, trianglesNear } from './mountToWall.rays';
import { MOUNT_REACH_MM, type MountToWallInput, type SeatedBand, type WallProud } from './mountToWall.types';
/** The rays start this far behind the band's back (inside the case), so a wall thicker than the band still shows its
 * inner face, mm. */
const RAYS_BEHIND_MM = 10.0;
/** The corner rays start this far inside the band's edges, mm. */
const CORNER_INSET_MM = 0.1;
/** A corner of the band more than this under the floor datum stands in the baseplate, mm: float noise above it. */
const BASEPLATE_TOL_MM = 1e-3;

/** `spec`'s declared band in the seated frame. */
export function seatedBandOf(spec: WallPartMountSpec): SeatedBand {
  const sign = mountFaceSign(spec);
  const b = spec.band;
  const faceZ = b.faceZMm * sign;
  return { widthMm: b.widthMm, heightMm: b.heightMm, depthMm: b.depthMm, corner: spec.cutCorner, centre: [b.centreMm[0] * sign, b.centreMm[1]], faceZ, backZ: faceZ + b.depthMm };
}

/** A ray through the wall: where it enters and leaves the wall's solid, mm from the ray's start. */
type Through = { inMm: number; outMm: number };

/** Where a ray along `dir` from `origin` meets the wall's solid: `null` when its first face is not the wall's
 * (`isWallFace`), or it leaves no solid. */
function wallThrough(tris: WallTris, origin: THREE.Vector3, dir: THREE.Vector3): Through | null {
  const hit = firstHit(tris, origin, dir);
  if (!hit || !isWallFace(tris.n[hit.tri])) return null;
  const through = throughSolid(tris, origin, dir, hit);
  return through && Number.isFinite(through.outMm) ? through : null;
}

/** The rays of a band (see the header): the centre's and the corners' (`top`: the band's +y edge, its upper edge when
 * the part is level), each with where it meets the wall. */
interface BandRays {
  centre: Through | null;
  corners: { top: boolean; through: Through | null }[];
}

/** How far the rays of `band` reach from its centre on the face, mm: the triangles within it are all they can meet. */
const bandRaysReachMm = (band: SeatedBand): number =>
  Math.hypot(band.widthMm, band.heightMm) / 2 + band.depthMm + RAYS_BEHIND_MM + MOUNT_REACH_MM + 5;

/** The rays of `band` (see `BandRays`) posed by `pose`, on the walls near it of `tris` (the same frame). */
function bandRays(tris: WallTris, band: SeatedBand, pose: THREE.Matrix4): BandRays {
  const near = trianglesNear(tris, new THREE.Vector3(band.centre[0], band.centre[1], band.faceZ).applyMatrix4(pose), bandRaysReachMm(band));
  const out = new THREE.Vector3(0, 0, -1).transformDirection(pose);
  const hw = band.widthMm / 2 - CORNER_INSET_MM, hh = band.heightMm / 2 - CORNER_INSET_MM;
  const cast = (dx: number, dy: number): Through | null =>
    wallThrough(near, new THREE.Vector3(band.centre[0] + dx, band.centre[1] + dy, band.backZ + RAYS_BEHIND_MM).applyMatrix4(pose), out);
  return {
    centre: cast(0, 0),
    corners: ([[1, 1], [-1, 1], [1, -1], [-1, -1]] as const).map(([sx, sy]) => ({ top: sy > 0, through: cast(sx * hw, sy * hh) })),
  };
}

/** Whether every ray of `band` posed by `pose` meets the wall of `tris`. */
export function wallAcrossBand(tris: WallTris, band: SeatedBand, pose: THREE.Matrix4): boolean {
  const rays = bandRays(tris, band, pose);
  return rays.centre !== null && rays.corners.every((c) => c.through !== null);
}

/** The lowest corner of `band` posed by `pose` (its face's four and its back's four), z. */
export function lowestCornerZ(band: SeatedBand, pose: THREE.Matrix4): number {
  let low = Infinity;
  for (const z of [band.faceZ, band.backZ]) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    low = Math.min(low, new THREE.Vector3(band.centre[0] + sx * band.widthMm / 2, band.centre[1] + sy * band.heightMm / 2, z).applyMatrix4(pose).z);
  }
  return low;
}

/** The highest corner of `band` posed by `pose` (its face's four and its back's four), z. */
function highestCornerZ(band: SeatedBand, pose: THREE.Matrix4): number {
  let high = -Infinity;
  for (const z of [band.faceZ, band.backZ]) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    high = Math.max(high, new THREE.Vector3(band.centre[0] + sx * band.widthMm / 2, band.centre[1] + sy * band.heightMm / 2, z).applyMatrix4(pose).z);
  }
  return high;
}

/** A ray starts this far past the band's face along the part's axis for the wall's top, mm. */
const WALL_PROBE_MM = 1;
/** The wall's top is read by a ray straight down from this far over the probe, mm. */
const WALL_TOP_OVER_MM = 1000;

/** The z of the wall's top at the centre of `band` posed by `pose` (a ray straight down just past the band's face along
 * the part's axis, on `tris`); `null` where the ray meets no wall. `tris` and `pose` in one frame. */
export function wallTopAtBand(tris: WallTris, band: SeatedBand, pose: THREE.Matrix4): number | null {
  const inside = new THREE.Vector3(band.centre[0], band.centre[1], band.faceZ).applyMatrix4(pose)
    .addScaledVector(new THREE.Vector3(0, 0, -1).transformDirection(pose), WALL_PROBE_MM);
  const hit = firstHit(tris, new THREE.Vector3(inside.x, inside.y, inside.z + WALL_TOP_OVER_MM), new THREE.Vector3(0, 0, -1));
  return hit ? inside.z + WALL_TOP_OVER_MM - hit.d : null;
}

/**
 * HOW FAR THE BAND STANDS PROUD OF THE WALL under it, or `null` where the wall reaches its top (or reads no wall): the
 * wall's top at the band's centre (`wallTopAtBand`) against the band's highest corner as `pose` stands it, both over
 * the floor datum `datumZ`.
 */
export function bandProudOf(tris: WallTris, band: SeatedBand, pose: THREE.Matrix4, datumZ: number): WallProud | null {
  const wallTopZ = wallTopAtBand(tris, band, pose);
  if (wallTopZ === null) return null;
  const bandTopZ = highestCornerZ(band, pose);
  // Proud as the line reads it: the excess to 0.1 mm, so one the print cannot show is not named.
  return readClearanceMm(bandTopZ - wallTopZ) > 0 ? { wallMm: wallTopZ - datumZ, bandMm: bandTopZ - datumZ, proudMm: bandTopZ - wallTopZ } : null;
}

/** The bar's line for a part `name`d whose band stands proud of the wall by `proud`, with the figures. */
export function proudLine(name: string, proud: WallProud): string {
  return `${name}: the wall there stands ${proud.wallMm.toFixed(1)} mm over the baseplate and the part's band reaches ${proud.bandMm.toFixed(1)} mm: `
    + `the part stands ${proud.proudMm.toFixed(1)} mm proud of the wall`;
}

/** What the live check found for one part (the rule's report holds the rest). */
interface BandCheck {
  canCut: boolean;
  failure: string | null;
  misfit: string | null;
  proud: WallProud | null;
  openings: readonly PartOpeningDeclaration[];
  log: string[];
}

/**
 * THE LIVE CHECK (see the header) of `input` on `seat`, over the floor datum `datumZ`, on `tris` (the bare walls'
 * triangles, the half's own frame). `name`: the bar's name for the part (it carries the half).
 */
export function checkBandOnWalls(
  tris: WallTris, input: Pick<MountToWallInput, 'band' | 'box' | 'mesh' | 'meshFailure' | 'openings' | 'setIn' | 'partName' | 'face'>,
  seat: LykillPartPlanSeat, datumZ: number, name: string,
): BandCheck {
  const refused = (failure: string | null, line: string): BandCheck => ({ canCut: false, failure, misfit: null, proud: null, openings: [], log: [line] });
  const { band } = input;
  if (!band) return refused(`${name}: no mount, not set in`, 'mount: no mount: nothing is set in');
  if (!input.setIn) return refused(null, `mount: the ${input.partName}'s cut is off: the wall is not cut and the part is not set in`);
  if (!input.mesh) return refused(`${name}: ${input.meshFailure ?? 'no mount'}, not set in`, `mount: ${input.meshFailure ?? 'no mount'}: not set in`);
  const pose = mountPoseOf(seat, input.box, datumZ);
  const what = `the band ${band.widthMm.toFixed(2)} x ${band.heightMm.toFixed(2)} mm, ${band.depthMm.toFixed(2)} mm deep`;
  const low = lowestCornerZ(band, pose);
  if (low < datumZ - BASEPLATE_TOL_MM) {
    return refused(`${name}: its band passes through the baseplate (its lowest corner ${(datumZ - low).toFixed(2)} mm under the baseplate's top): not set in`, `mount: ${what}: it passes through the baseplate: no cut`);
  }
  const rays = bandRays(tris, band, pose);
  const all = [rays.centre, ...rays.corners.map((c) => c.through)];
  if (all.every((r) => r === null)) return refused(`${name}: no wall under its band: not set in`, `mount: ${what}: no wall under it: no cut`);
  const missing = rays.corners.filter((c) => c.through === null);
  // A wall lower than the band (a top corner's ray meets no wall) is the proud line with its figures; where the wall's
  // top cannot be read at the band's centre, the line says so without them.
  const lowWall = missing.some((c) => c.top);
  const proud = lowWall ? bandProudOf(tris, band, pose, datumZ) : null;
  const misfit = lowWall
    ? (proud ? null : `${name}: the wall is lower than the part's band (its top could not be read at the band's centre): it is set in as placed and stands proud of the wall`)
    : missing.length > 0 || rays.centre === null
      ? `${name}: the wall does not reach the part's whole band (${all.filter((r) => r === null).length} of ${all.length} rays meet no wall): it is set in as placed and stands proud of the wall`
      : null;
  const reading = rays.centre
    ? `the wall it stands in ${(rays.centre.outMm - rays.centre.inMm).toFixed(2)} mm thick along its axis, its end face ${Math.abs(rays.centre.outMm - (RAYS_BEHIND_MM + band.depthMm)).toFixed(2)} mm off the wall's outside`
    : 'its axis meets no wall';
  const openings = input.openings.map((o) => `${o.name} (${o.shape} ${o.sizeMm[0].toFixed(1)} x ${o.sizeMm[1].toFixed(1)} mm)`).join(', ') || 'none declared';
  return {
    canCut: true,
    failure: null,
    misfit,
    proud,
    openings: input.openings,
    log: [
      isEmbeddedFace(input.face)
        ? `mount: ${what}: set into the wall and merged, no cut, ${reading}`
        : `mount: ${what}: the cut can be made, ${reading}; its openings ${openings}`,
      ...(misfit ? [`mount: ${misfit}`] : []), ...(proud ? [`mount: ${proudLine(name, proud)}`] : [])],
  };
}
