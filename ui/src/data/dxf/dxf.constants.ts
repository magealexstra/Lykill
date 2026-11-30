/**
 * The DXF panel reader's constants: the facet rule, the closure tolerance, the size limit and the unit table.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** The largest gap a curve's polyline may leave from its true curve, mm: the viewport's facet rule for every round
 * it builds (a facet sag at or under 0.1 mm, the coarsest a 0.4 mm nozzle cannot tell from finer;
 * `SOLID_SEGMENTS` in `shell/shellCavity`). Arcs, circles, bulges and splines are sampled to it. */
export const DXF_FACET_SAG_MM = 0.1;

/** How near two segment ends must lie to be one joint, mm. CAD exports carry float noise of 1e-6 to 1e-4 mm at the
 * ends of segments drawn to meet, so the tolerance sits above that noise; it sits far below the 0.4 mm nozzle, so a
 * gap it closes never shows in a print and two features it merges were never apart on the printer. */
export const DXF_CLOSURE_TOLERANCE_MM = 0.01;

/** The most a loop may span in either axis, mm: the panel's size limit. */
export const DXF_MAX_EXTENT_MM = 400;

/** Millimetres per drawing unit, by the header's `$INSUNITS` code. Code 0 (unitless) is absent on purpose: a drawing
 * with no units is refused, never assumed. */
export const DXF_UNIT_MM: Readonly<Record<number, number>> = {
  1: 25.4,
  2: 304.8,
  3: 1609344,
  4: 1,
  5: 10,
  6: 1000,
  7: 1000000,
  8: 0.0000254,
  9: 0.0254,
  10: 914.4,
  13: 0.001,
  14: 100,
  15: 10000,
  16: 100000,
};
