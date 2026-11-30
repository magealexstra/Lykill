/**
 * partPicker.corner.ts -- THE FACE SELECTOR's choice, for a part whose mount has a second face (the Pi 4's side and
 * back): which face is primary, flush in its panel, and on a box's wall panel the corner it is seated in (the panel it
 * meets there, its second face on that panel's outside; none: the panel alone). A place with corners (a craft) hands
 * the picker its corner seam through its source (`PickerSource.corners`); a keyboard hands none, and there a part with
 * a second face mounts by its end face alone, its other ports reached through a hole the Cutter makes.
 *
 * In a corner the face follows the corner by the place's corner rule (`PickerCornerSeam.uprightFace`): a handed mount
 * stands upright at each corner of a panel with one face primary, so a corner picked takes that face, and a face picked
 * with a corner takes the panel's corner where that face stands upright. The choice shown is always one the rule seats
 * upright.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SmidBoxFace } from '@/types/lykillSmid';
import type { MountFaceChoice } from '../mountToWall/mountToWall.corner';
import type { WallPartOption } from '@/data/wallParts';

/** What the selector reads of a part: its option, which the corner rule takes. */
type PartWithMount = { option: WallPartOption };

/** The picker's choice for a part with a second face: the corner it is seated in (null: none) and its primary face. */
export interface CornerPick {
  corner: SmidBoxFace | null;
  face: MountFaceChoice;
}

/** The corner seam a place hands the picker: the corners of its chosen panel (none on a panel with no corners), the
 * choice the selected part holds (null with none selected, or one with a single face), and the place's corner rule: the
 * face of `option`'s mount that stands it upright primary in the chosen panel at `corner` (null where none does). */
export interface PickerCornerSeam {
  corners: readonly SmidBoxFace[];
  held: CornerPick | null;
  uprightFace: (option: WallPartOption, corner: SmidBoxFace) => MountFaceChoice | null;
}

/** Whether `part`'s mount has a second face. */
export const hasSecondFace = (part: { option: Pick<WallPartOption, 'mount'> }): boolean => part.option.mount?.secondFace !== undefined;

/** The choice the selector shows for `part`: the user's pick where made, else the selected part's, else the panel's
 * first corner with the face that stands it upright there; null for a part with one face. */
export function cornerPickOf(part: PartWithMount, seam: PickerCornerSeam, picked: CornerPick | null): CornerPick | null {
  if (!hasSecondFace(part)) return null;
  const corner = seam.corners[0] ?? null;
  return picked ?? seam.held ?? { corner, face: (corner === null ? null : seam.uprightFace(part.option, corner)) ?? 'end' };
}

/** `pick` changed by the user's `change` of its corner or its face, the other following by the corner rule (see the
 * header): a corner picked takes the face upright there; a face picked in a corner takes the panel's corner where it
 * stands upright, the corner kept where none does. */
export function cornerPickChanged(part: PartWithMount, seam: PickerCornerSeam, pick: CornerPick, change: Partial<CornerPick>): CornerPick {
  if (change.corner !== undefined) {
    const corner = change.corner;
    return { corner, face: (corner === null ? null : seam.uprightFace(part.option, corner)) ?? pick.face };
  }
  const face = change.face ?? pick.face;
  if (pick.corner === null) return { corner: null, face };
  const corner = seam.corners.find((c) => seam.uprightFace(part.option, c) === face) ?? pick.corner;
  return { corner, face };
}

/** Whether `pick` differs from `held`. */
export const cornerPickDiffers = (pick: CornerPick | null, held: CornerPick | null): boolean =>
  pick !== null && (held === null || pick.corner !== held.corner || pick.face !== held.face);
