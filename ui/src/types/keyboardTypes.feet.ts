/**
 * keyboardTypes.feet.ts -- a FOOT, where a board meets the desk: one record for every kind, a bumpon pocket in the
 * baseplate's underside with an optional leg under it (a column between the baseplate and the desk, the pocket then
 * in the leg's bottom face). A leg height of 0 is a bare pocket in the slab.
 *   - at a screw: one at every baseplate screw, following it (the halves rule that mirrors the screws mirrors the
 *     feet with them); its pocket stands over the screw head's recess, so the bumpon covers the screw. In magnets
 *     mode it stands over the magnet's pocket and carries no screw hole.
 *   - placed: a foot the user adds and moves; nothing under it.
 *   - the mount leg: a leg whose bottom face takes a threaded insert in place of the pocket, with its own width.
 *
 * THE STORE'S FEET (`FeetState`): the legs' switch and their two shared numbers, the placed feet per half, the mount
 * leg's switch, insert, numbers and place per half, and the selected foot. A number left unset is its default
 * (`enclosure/baseplateGenerator.legs.ts`): the legs' height and width and the mount leg's width are their floors, the
 * mount leg's height its insert's own stack; a set number below its floor is read at the floor.
 *
 * Plan coordinates in the half's own frame, mm (`types/lykillBoard.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { StandoffScrewSize } from './keyboardTypes.fastenerMode';
import type { HalfSide } from './keyboardTypes.flatEdits';

interface FootPlace {
  x: number;
  y: number;
  /** The leg's height under the baseplate, mm; 0: no leg, the pocket is in the slab. */
  legHeightMm: number;
}

/** A foot at a baseplate screw, in the screws' order. */
interface ScrewFoot extends FootPlace {
  at: 'screw';
  /** Where the bare pocket's centre stands where it is slid off the screw to clear the plate's edge while it still
   * covers the screw's hole (`sculpted/sculptedBaseplate/sculptedBaseplate.pockets.ts`); unset: at the screw. */
  pocketAt?: { x: number; y: number };
}

/** A foot the user placed. */
interface PlacedFoot extends FootPlace {
  at: 'placed';
  id: string;
}

/** The metric heat-set inserts a mount leg takes: the case screws' sizes and the larger mounting sizes. */
export type MountInsertSize = StandoffScrewSize | 'M4' | 'M6' | 'M10';

/** The insert a mount leg's bottom face takes: the 1/4-20 camera mount, or a metric heat-set insert. */
export type MountLegInsert = 'tripod' | MountInsertSize;

/** The mount leg: its insert in place of the pocket, the bore the insert is cut to (the catalog's, with the Export tab's
 * tolerance), and its own width. */
interface MountLeg extends FootPlace {
  at: 'mount';
  insert: MountLegInsert;
  bore: { diameterMm: number; depthMm: number };
  widthMm: number;
}

export type Foot = ScrewFoot | PlacedFoot | MountLeg;

/** A placed foot's place in the store, in its half's frame; a foot of the same id on the other half is its mirror
 * while the edit scope is both halves. */
export interface FootSpot {
  id: string;
  x: number;
  y: number;
}

/** The foot the viewport and the edit module act on: a placed foot by its id, or a half's mount leg. */
export type SelectedFoot = { side: HalfSide; at: 'placed'; id: string } | { side: HalfSide; at: 'mount' };

export interface FeetState {
  /** A leg under every foot (the screws' and the placed); off: bare pockets in the slab. */
  legsEnabled: boolean;
  /** The legs' height and width, mm, shared by every leg; unset: the floor. */
  legHeightMm?: number;
  legWidthMm?: number;
  placedFeetLeft: FootSpot[];
  placedFeetRight: FootSpot[];
  /** The mount leg, one per half, added with or without the legs. */
  mountLegEnabled: boolean;
  mountLegInsert: MountLegInsert;
  /** The mount leg's width, mm; unset: the floor. */
  mountLegWidthMm?: number;
  /** The mount leg's height, mm; unset: its insert's own stack. With the legs on it is never longer than theirs. */
  mountLegHeightMm?: number;
  /** Each half's mount leg's place; `null`: the half's centre (its baseplate outline's area centroid). */
  mountLegAtLeft: { x: number; y: number } | null;
  mountLegAtRight: { x: number; y: number } | null;
  /** The foot selected in the viewport (session). */
  selectedFoot: SelectedFoot | null;
  /** Selects a foot (letting the keys', parts' and zones' selection go), or none. */
  selectFoot: (foot: SelectedFoot | null) => void;
  /** Adds a placed foot on each half the edit scope names, at that half's `at` (the halves without one are skipped);
   * one undo step. Selects it. */
  addPlacedFoot: (at: Partial<Record<HalfSide, { x: number; y: number }>>) => void;
  /** Removes the selected placed foot, and its mirror while the scope is both halves; one undo step. */
  removeSelectedFoot: () => void;
  /** Sets `foot`'s place to `to` on its half, and its mirror on the other half while the scope is both halves; one undo
   * step. */
  moveFoot: (foot: SelectedFoot, to: { x: number; y: number }) => void;
  /** Steps the selected foot by (dx, dy) in its half's plan, from `from` (where it stands); one undo step. */
  stepSelectedFoot: (from: { x: number; y: number }, dx: number, dy: number) => void;
  /** Returns the mount leg to the centre on the halves the edit scope names; one undo step. */
  returnMountLegToCentre: () => void;
}
