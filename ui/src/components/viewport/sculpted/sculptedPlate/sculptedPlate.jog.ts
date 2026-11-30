/**
 * sculptedPlate.jog.ts -- the plate edge's jog, shared by the plate and the walls: a segment between two
 * parallel runs offset by under the span. The walls span it with the rim (`sculptedWalls.rimStations.ts` `plateJogs`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** A jog whose runs are offset by less than this is spanned by the rim, mm: the rim's width. A
 * wider step (the top row down to L_M0C1, 12 mm) stays a corner with its own face. */
export const JOG_SPAN_MM = 4;

/** Two runs are parallel when their directions differ by no more than this, radians: the same direction to the
 * plate's float precision. */
export const JOG_PARALLEL_RAD = 1e-6;
