/**
 * printFigures.ts -- the printer's figures that more than one part of the app holds a rule to, each in one place.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** What the print cannot hold closer than, mm (the printer's resolution and the gap a printed part is given beside its
 * neighbour): the gap a faceplate part keeps from its neighbour, the wrist rest from the case, a pocket's wall from the
 * plate's edge, a boss from the plate and the key boxes, a pushed foot past the perimeter's top edge, and how far a part
 * on screen may differ from what was built before it is rebuilt. */
export const BUILD_TOLERANCE_MM = 0.4;
