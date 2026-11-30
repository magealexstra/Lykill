/**
 * craftBoxEdits.ts -- the Walls, Plate and Base tabs' edits of a box, each a pure function from the file to the edited file:
 * its height, its screws' head recess (the Attachment card's, beside the screw size in `craftPanelEdits.ts`), and its feet. The four sides take their height from it, and the edge rule sizes them
 * (`data/smidLoader.extent.ts`). A part or hole that the new height leaves off its side is refused by the build and named
 * in the collisions bar, and so is a height the corner blocks' inserts do not fit.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSmid, SmidScrewSize } from '@/types/lykillSmid';
import type { ScrewHeadStyle } from '@/types/keyboardTypes.fastenerMode';

/** A box's file: the kind with a height, a head recess and feet. */
export type CraftBoxFile = Extract<LykillSmid, { kind: 'box' }>;

/** The range the Height slider runs over, mm. */
export const BOX_HEIGHT_MIN_MM = 20;
export const BOX_HEIGHT_MAX_MM = 400;

/** The height Reset returns to, mm: the stock power box's. */
export const DECLARED_BOX_HEIGHT_MM = 40;

/** `file` at height `heightMm`. Only a box has a height. */
export function withBoxHeight(file: LykillSmid, heightMm: number): LykillSmid {
  if (file.kind !== 'box') throw new Error('only a box has a height to set');
  return { ...file, size: { ...file.size, heightMm } };
}

/** The screw and head recess the Attachment card's Reset returns a box to: the stock power box's. */
export const DECLARED_BOX_SCREW = { screwSize: 'M3', headStyle: 'counterbored' } as const satisfies { screwSize: SmidScrewSize; headStyle: ScrewHeadStyle };

/** `file` with every screw's head recess `headStyle`, the baseplate's included. Only a box has a head recess to set. */
export function withScrewHeadStyle(file: LykillSmid, headStyle: ScrewHeadStyle): LykillSmid {
  if (file.kind !== 'box') throw new Error('only a box has a head recess to set');
  return { ...file, screwHeadStyle: headStyle };
}

/** The ranges the Base tab's feet sliders run over, mm: the keyboard's Base tab's. */
export const FOOT_DIAMETER_MIN_MM = 4;
export const FOOT_DIAMETER_MAX_MM = 14;
export const FOOT_DEPTH_MIN_MM = 0.5;
export const FOOT_DEPTH_MAX_MM = 3;

/** The feet Reset returns to, mm: the keyboard's (a bumpon 8 mm across in a 1.5 mm pocket). */
export const DECLARED_FEET = { diameterMm: 8, depthMm: 1.5 } as const;

/** `file` with its feet's pocket diameter and pocket depth set (either alone). Only a box has feet. */
export function withFeet(file: LykillSmid, feet: Partial<{ diameterMm: number; depthMm: number }>): LykillSmid {
  if (file.kind !== 'box') throw new Error('only a box has feet to set');
  return { ...file, feet: { ...file.feet, ...feet } };
}
