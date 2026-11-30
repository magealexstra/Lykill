/**
 * shellHeadRecess.profile.ts -- a case screw's head recess with the facets its cutter is made with, and the
 * baseplate's thickness slider's range.
 *
 * Two styles, one per board (the recess's numbers are `data/baseplateStack.ts`'s `headRecessDims`):
 *   - counterbored: a flat-bottomed recess for a socket-head cap screw, the head's `dk max` plus
 *     `COUNTERBORE_RADIAL_CLEARANCE_MM` wide and its `k max` plus `HEAD_RECESS_BELOW_FLUSH_MM` deep;
 *   - countersunk: `HEAD_RECESS_BELOW_FLUSH_MM` straight at the countersink's diameter, then the cone
 *     down to the clearance hole over the catalog's `countersinkDepth`.
 * The baseplate is one slab of the board's `baseplateThicknessMm` (a new board's `CASE_BASEPLATE_THICKNESS_MM`), never
 * sized per screw: a screw or magnet that needs more stands on a column on its top (`data/baseplateStack.ts`
 * `baseplateColumnFor`: `FASTENER_PLASTIC_MM` over the recess's floor; on the 4 mm slab a counterbored M2 none, M3
 * 0.4 mm proud of the slab).
 *
 * The solid is `shellHeadRecess.solid.ts`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ScrewHardwareSpec, ScrewHeadStyle } from '@/data/hardwareCatalog';
import { type HeadRecessDims, headRecessDims, BASEPLATE_THICKNESS_MM } from '@/data/baseplateStack';
import { HOLE_SEGMENTS } from '../shellCavity';

/** Facets round every head recess and its clearance hole: the holes' count (`shell/shellCavity`, `HOLE_SEGMENTS`),
 * the solid cut at `holeRadiusMm` of each radius here so the flats stand at the radius (`shellHeadRecess.solid.ts`). */
const HEAD_RECESS_SEGMENTS = HOLE_SEGMENTS;

/** A head recess with the facets its cutter is made with. */
export interface HeadRecessProfile extends HeadRecessDims {
  segments: number;
}

/** The recess of one screw in one style. */
export function headRecessProfile(spec: ScrewHardwareSpec, style: ScrewHeadStyle): HeadRecessProfile {
  return { ...headRecessDims(spec, style), segments: HEAD_RECESS_SEGMENTS };
}

/** The keyboard baseplate's thickness slider: floor, ceiling and step, mm. On the flat engine a slab under the
 * default (`CASE_BASEPLATE_THICKNESS_MM`) brings the columns back by the same rule (`baseplateColumnFor`); the welled
 * walls take none and refuse a slab too thin for their hardware (`sculptedWalls.ridge.ts`). */
export const BASEPLATE_THICKNESS_RANGE_MM = { min: BASEPLATE_THICKNESS_MM, max: 8, step: 1 } as const;
