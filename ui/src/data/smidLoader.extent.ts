/**
 * smidLoader.extent -- the rectangle each panel of a craft covers, from the craft's size by the edge rule, and the
 * thickness every panel is. A box's panels are sized and never shaped, so the file does not write their extents.
 *
 * The edge rule: the top (and the baseplate) cover the full footprint, length by width; the front and back run the full
 * length between the top and the baseplate, length by height; the left and right fit between the front and back, the
 * width less the thickness of the two, by height. A Panel's one panel is its length by width.
 *
 * Each panel is seen from outside, x to the right and y up (`types/lykillSmid.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSmid, SmidBoxFace } from '../types/lykillSmid';

/** The thickness of every panel, mm: the band depth of the power switches' sockets (5.0), which is the plate's slab. */
export const SMID_PANEL_THICKNESS_MM = 5;

/** A panel's rectangle on its own plane: `xMm` along its x, `yMm` along its y. */
export interface SmidFaceExtent {
  xMm: number;
  yMm: number;
}

/** The rectangle of `face` of `craft`. A Panel has the `top` alone. */
export function smidFaceExtentOf(craft: LykillSmid, face: SmidBoxFace): SmidFaceExtent {
  const { lengthMm, widthMm } = craft.size;
  if (craft.kind === 'panel') {
    if (face !== 'top') throw new Error(`a panel has no ${face} face`);
    return { xMm: lengthMm, yMm: widthMm };
  }
  const { heightMm } = craft.size;
  switch (face) {
    case 'top': return { xMm: lengthMm, yMm: widthMm };
    case 'front':
    case 'back': return { xMm: lengthMm, yMm: heightMm };
    case 'left':
    case 'right': return { xMm: widthMm - 2 * SMID_PANEL_THICKNESS_MM, yMm: heightMm };
  }
}
