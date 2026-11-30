/**
 * flatPlate.section.ts -- the plate's 2D section: the outline as the outer loop and the socket
 * footprints, with any cut-outs, as its holes.
 *
 * The socket holes exist here, in 2D, before there is a solid; the screws are cut in 3D after the
 * extrusion (`flatPlate.headRecess.ts`), their countersink being a cone. The section is one
 * `CrossSection`; `flatPlate.build.ts` extrudes it once.
 *
 * The holes are subtracted rather than handed in as clockwise contours. Both are 2D Clipper2
 * operations and the result is the same region, but `subtract` states the intent in the code and
 * does not depend on a caller getting a winding right (the `'Positive'` fill rule drops a
 * clockwise outer contour silently).
 *
 * The socket footprints are the socket body's own footprint at each socket's pose
 * (`shell/socketSolid`'s `socketBodyFootprint`), never the collar loop the keycap's aspect scales. Each is drawn `FLAT_PLATE_SOCKET_SEAM_INTERFERENCE_MM` inside that
 * footprint so the body overlaps the slab rather than sharing its side faces exactly -- see that
 * constant for the genus measurement that settled the number.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CrossSection, ManifoldToplevel, Vec2 } from 'manifold-3d';
import { disposeAll, normalizeCcw, offsetRound } from '../../shell/outline2d';
import {
  FLAT_PLATE_SOCKET_SEAM_INTERFERENCE_MM,
  type FlatPlateSection,
  type FlatPlateSectionInput,
} from './flatPlate.types';

/**
 * Builds the plate's section. The caller owns `section.crossSection.delete()`.
 *
 * Throws when the outer loop has fewer than three points: a plate with no perimeter is not a
 * degenerate plate to render, it is an absent outline, and the caller (the build) reports it rather
 * than substituting a shape.
 */
export function buildFlatPlateSection(
  mf: ManifoldToplevel,
  input: FlatPlateSectionInput,
): FlatPlateSection {
  if (input.outer.length < 3) {
    throw new Error(`flatPlate.section: outer loop has ${input.outer.length} points, needs 3`);
  }

  const outerPoly = normalizeCcw(input.outer.map((p) => [p.x, p.y] as Vec2));
  const footprintPolys: Vec2[][] = [];
  for (const footprint of input.socketFootprints) {
    if (footprint.length < 3) continue;
    footprintPolys.push(normalizeCcw(footprint.map((p) => [p.x, p.y] as Vec2)));
  }
  // The seam interference: each footprint hole is drawn this far inside the body that fills it, with
  // the engine's own Round join at 32 segments per 360 degrees.
  const socketHolePolys: Vec2[][] = footprintPolys.length > 0
    ? offsetRound(mf, footprintPolys, -FLAT_PLATE_SOCKET_SEAM_INTERFERENCE_MM)
    : [];
  // A cut-out has no body to overlap: it is drawn as it is.
  const cutOutPolys = (input.cutOuts ?? []).filter((loop) => loop.length >= 3)
    .map((loop) => normalizeCcw(loop.map((p) => [p.x, p.y] as Vec2)));
  const holePolys = [...socketHolePolys, ...cutOutPolys];

  const outerSection = new mf.CrossSection([outerPoly], 'Positive');
  if (holePolys.length === 0) return { crossSection: outerSection };

  // One `CrossSection` of every hole (their own `'Positive'` union merges two overlapping collars
  // into one opening, exactly as the outline's union does), subtracted once.
  const holes = new mf.CrossSection(holePolys, 'Positive');
  const section: CrossSection = outerSection.subtract(holes);
  disposeAll(holes, outerSection);

  return { crossSection: section };
}
