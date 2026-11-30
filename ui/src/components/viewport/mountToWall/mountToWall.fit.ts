/**
 * mountToWall.fit.ts -- AN INSTANCE'S OWN NUMBERS OVER ITS PART'S DECLARED ONES (`LykillPartFit`): the box's clearance
 * per face, the room a part on a wall keeps and a standing part's insert length. Pure: the box (`mountToWall.box.ts`)
 * reads an instance's numbers through `fitClearanceOf`; the wall rule, the sleeve and the arms read the wall figures
 * through `fitWallOf`; a standing part's bore reads its length through `fitInsertLengthOf`; the Part fit card
 * (`components/studio/edit/PartFitCard.tsx`) writes them through `fitWithClearance`, `fitWithWall` and
 * `fitWithInsertLength`.
 *
 * THE WALL FIGURES (`LykillWallFit`) are a part folder's (`wall.fitMm` in its `dimensions.json`); a folder that leaves
 * one out takes `STARTING_WALL_FIT`'s as the card's starting value, the instance's own over it.
 *
 * A number written equal to its declared one is not kept: `fit` holds only the fields the user moved, so a card back
 * at its declared numbers leaves the instance with no `fit` at all.
 *
 * THE FIT IS PER ENGINE AND PER HALF, as the seat is (`LykillPartFitsByEngine`: `flat` and `welled`, each `both`, `left`,
 * `right`): the flat board and the welled board are built apart, so the figures set for one are not read by the other. A
 * half reads its engine's own record whole, else that engine's `both` (`fitOfEngine`); a write goes to the engine shown
 * and the selected half (`fitsWith`). The readers below take that one record.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillPartEngine, LykillPartFits, LykillPartFitsByEngine } from '@/types/lykillBoard';
import type { WallPartOption } from '@/data/wallParts';
import { resolveScrewHardware, type StandoffScrewSize } from '@/data/hardwareCatalog';
import type { MountHand } from './mountToWall.types';
import type { LykillBoxClearance, LykillPartFit, LykillWallFit } from '@/types/lykillBoard.partSeat';

/** The box clearance's faces, in the order the card lists them. */
export const BOX_CLEARANCE_FIELDS = ['sides', 'face', 'back', 'below', 'over'] as const satisfies readonly (keyof LykillBoxClearance)[];

/** The wall figures, in the order the card lists them. */
export const WALL_FIT_FIELDS = ['landing', 'keepOutOver', 'blockOuterMargin'] as const satisfies readonly (keyof LykillWallFit)[];

/** A wall figure's starting value where the part's folder gives none, mm: the room a part at its landing point keeps off
 * the parts seated before it, the height its sleeve is cut round the keys over its body, and the margin its arms' blocks
 * stop short of the case's outer face. */
const STARTING_WALL_FIT: LykillWallFit = { landing: 2, keepOutOver: 1, blockOuterMargin: 1 };

/** Two figures are the same number to the file's precision. */
const sameMm = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

/** The clearance `declared` with the instance's moved faces over it. */
export const fitClearanceOf = (declared: LykillBoxClearance, fit: LykillPartFit | undefined): LykillBoxClearance => ({ ...declared, ...fit?.box });

/** The wall figures `option` declares: its folder's, a figure it gives none of taking its starting value. */
export const declaredWallFitOf = (option: Pick<WallPartOption, 'wallFitMm'>): LykillWallFit => ({ ...STARTING_WALL_FIT, ...option.wallFitMm });

/** The wall figures `declared` with the instance's moved ones over them. */
export const fitWallOf = (declared: LykillWallFit, fit: LykillPartFit | undefined): LykillWallFit => ({ ...declared, ...fit?.wall });

/** `fit` less its empty parts; `undefined` where nothing is left. */
function tidyFit(fit: LykillPartFit): LykillPartFit | undefined {
  const box = fit.box && Object.keys(fit.box).length > 0 ? { box: fit.box } : {};
  const wall = fit.wall && Object.keys(fit.wall).length > 0 ? { wall: fit.wall } : {};
  const insert = fit.insertLengthMm !== undefined ? { insertLengthMm: fit.insertLengthMm } : {};
  const tidy = { ...box, ...wall, ...insert };
  return Object.keys(tidy).length > 0 ? tidy : undefined;
}

/** The insert length a standing part declares, mm: its folder's (`insert.lengthMm`), else the card's for its screw. */
export const declaredInsertLengthOf = (option: Pick<WallPartOption, 'insertLengthMm'>, screw: StandoffScrewSize): number =>
  option.insertLengthMm ?? resolveScrewHardware(screw).pilotDepth;

/** A standing part's insert length, mm: the instance's own (`fit.insertLengthMm`), else `declaredMm`. */
export const fitInsertLengthOf = (declaredMm: number, fit: LykillPartFit | undefined): number => fit?.insertLengthMm ?? declaredMm;

/** `fit` with the insert length at `valueMm` (the declared `declaredMm` takes the field out). */
export function fitWithInsertLength(fit: LykillPartFit | undefined, valueMm: number, declaredMm: number): LykillPartFit | undefined {
  return tidyFit({ box: fit?.box, wall: fit?.wall, ...(sameMm(valueMm, declaredMm) ? {} : { insertLengthMm: valueMm }) });
}

/** `fit` with the box's `face` clearance at `valueMm` (the declared `declaredMm` takes the field out). */
export function fitWithClearance(
  fit: LykillPartFit | undefined, face: keyof LykillBoxClearance, valueMm: number, declaredMm: number,
): LykillPartFit | undefined {
  const box: Partial<LykillBoxClearance> = { ...fit?.box };
  if (sameMm(valueMm, declaredMm)) delete box[face];
  else box[face] = valueMm;
  return tidyFit({ ...fit, box });
}

/** `fit` with the wall `figure` at `valueMm` (the declared `declaredMm` takes the field out). */
export function fitWithWall(
  fit: LykillPartFit | undefined, figure: keyof LykillWallFit, valueMm: number, declaredMm: number,
): LykillPartFit | undefined {
  const wall: Partial<LykillWallFit> = { ...fit?.wall };
  if (sameMm(valueMm, declaredMm)) delete wall[figure];
  else wall[figure] = valueMm;
  return tidyFit({ ...fit, wall });
}

/** The half a fit is read or written for: a half's own, or `both` (a one-body board's only). */
export type FitHalf = 'left' | 'right' | 'both';

/** The entry `half` reads of a per-half record (`LykillPartFits`, `LykillPartFlags`): its own entry whole, else
 * `both`'s; `undefined` for the declared figures. `both` reads `both` alone; a one-body board writes `both` only, so its hand
 * (its one body) finds it there. */
export const fitOfHalf = <T>(fits: { both?: T; left?: T; right?: T } | undefined, half: FitHalf | MountHand): T | undefined =>
  ((half === 'left' || half === 'right') ? fits?.[half] : undefined) ?? fits?.both;

/** The figures `half` reads of `engine`'s record: its own entry whole, else that engine's `both`; `undefined` for the
 * declared figures. */
export const fitOfEngine = (fits: LykillPartFitsByEngine | undefined, half: FitHalf | MountHand, engine: LykillPartEngine): LykillPartFit | undefined =>
  fitOfHalf(fits?.[engine], half);

/** A per-half record after `scope` takes `fit` (`undefined`: its declared figures). Both writes the one record
 * both halves read and clears the halves' own, as a `both` seat does; a half writes its own entry, an empty one where
 * `both` holds figures (that half stays declared); `undefined` where nothing is left. */
function halvesWith(fits: LykillPartFits | undefined, scope: FitHalf, fit: LykillPartFit | undefined): LykillPartFits | undefined {
  if (scope === 'both') return fit ? { both: fit } : undefined;
  const next: LykillPartFits = { ...fits };
  if (fit) next[scope] = fit;
  else if (fits?.both) next[scope] = {};
  else delete next[scope];
  return Object.keys(next).length > 0 ? next : undefined;
}

/** The per-engine form after `scope` takes `fit` for `engine` alone (`undefined`: its declared figures); the other
 * engine's record is left as it is; `undefined` where nothing is left. */
export function fitsWith(
  fits: LykillPartFitsByEngine | undefined, engine: LykillPartEngine, scope: FitHalf, fit: LykillPartFit | undefined,
): LykillPartFitsByEngine | undefined {
  const next: LykillPartFitsByEngine = { ...fits };
  const halves = halvesWith(fits?.[engine], scope, fit);
  if (halves) next[engine] = halves;
  else delete next[engine];
  return Object.keys(next).length > 0 ? next : undefined;
}
