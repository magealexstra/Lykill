/**
 * The flat engine's store fields and actions: the two loops' dot edits per half, the screw placements and which
 * set the screw gizmo edits, and the half and side selectors they are written through. `KeyboardState` carries
 * them (`FlatEditsState`); `flatEdits.store.ts` writes them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LoopEdits } from './keyboardTypes.loopEdits';

/** One half of a split board. */
export type HalfSide = 'left' | 'right';

/** Which halves an edit writes to (the Border Sculpting card's selector). */
export type BorderSide = HalfSide | 'both';

/** The persisted store slots of the two loops' edits (`stores/projectStore.ts`, the undo snapshot). */
export interface FlatEditsStoreFields {
  plateLoopEditsLeft: LoopEdits | null;
  plateLoopEditsRight: LoopEdits | null;
  wallBottomEditsLeft: LoopEdits | null;
  wallBottomEditsRight: LoopEdits | null;
}

/** The store actions of the two loops' edits (`keyboardStore.borderActions.ts`, through
 * `flatEdits.store.ts`). */
export interface FlatEditsStoreActions {
  /** Writes one plate dot's offset (normal `d`, tangent `s`, the loop's local frame at `t`) to one
   * half, keyed to the loop the drag was made on. The caller applies the side rule (`borderSidesOf`)
   * and calls once per half. */
  setPlateLoopDisplacement: (side: HalfSide, derivationKey: string, t: number, d: number, s?: number) => void;
  /** Clears the plate outline's edits on the given halves. */
  resetPlateLoopEdits: (side: BorderSide) => void;
  /** Writes one wall-bottom dot's displacement to one half, as `setPlateLoopDisplacement` does. */
  setWallBottomDisplacement: (side: HalfSide, derivationKey: string, t: number, d: number, s?: number) => void;
  /** Clears the wall-bottom loop's edits on the given halves. */
  resetWallBottomEdits: (side: BorderSide) => void;
}

/** Which screw set a placement edits: the faceplate's (the Plate tab) or the baseplate's (the Base tab). */
export type FastenerSet = 'faceplate' | 'baseplate';

/** The screw placements, persisted and undone; `null` builds a set's default. */
interface FlatFastenerPlacementFields {
  /** The faceplate's one placement, in the left half's frame; the right half builds the left's holes mirrored. */
  fastenerPositions: FastenerPoint[] | null;
  /** The baseplate's own placement per half; `null` builds the default (`splitCollidingBossFasteners`' baseplate set:
   * the faceplate's, or the lateral split on a short case). */
  baseplateFastenerPositionsLeft: FastenerPoint[] | null;
  baseplateFastenerPositionsRight: FastenerPoint[] | null;
}

/** The screw gizmo's session state: which set it shows bright and slides, the one whose tab's toggle turned it on. */
interface FlatFastenerEditFields {
  fastenerEditTarget: FastenerSet;
}

export type FlatEditsState = FlatEditsStoreFields & FlatEditsStoreActions & FlatFastenerPlacementFields & FlatFastenerEditFields;

export type FastenerStyle = 'screw' | 'magnet';

export interface FastenerPoint {
  id: string;
  x: number;
  y: number;
  style: FastenerStyle;
}
