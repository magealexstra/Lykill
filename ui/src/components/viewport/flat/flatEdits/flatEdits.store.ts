/**
 * flatEdits.store.ts -- the store glue of the flat edit layer: the side
 * rule and the actions of the two edited loops (the plate outline, the walls' bottom outer loop) that
 * `keyboardStore.borderActions.ts` spreads into the store, and the field each screw set's placement lives in.
 *
 * The record and its write rule are the shared layer's (`shell/shellEdits`: `withLoopDisplacement`);
 * this file only decides which half's slot a write lands in. Saved with the project
 * (`stores/projectStore.ts`) and carried by the undo snapshot (`stores/keyboardHistory.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { withLoopDisplacement } from '../../shell/shellEdits';
import type { EditedLoopKind } from './flatEdits.types';
import type { BorderSide, FastenerSet, FlatEditsStoreActions, FlatEditsStoreFields, HalfSide } from '@/types/keyboardTypes.flatEdits';

/**
 * A board with one body (unibody, gamepad, macropad, one-handed): `topology.bodies` has length 1, and
 * the single body renders in the left slot (`KeyboardCanvas.tsx`'s `isSingleBodyBoard`, the same
 * test).
 */
export function isSingleBodyBoard(board: { topology?: { bodies?: readonly unknown[] } } | null | undefined): boolean {
  return board?.topology?.bodies?.length === 1;
}

/**
 * The halves an edit writes to under the side rule. A one-body board has no side
 * selector and its side is Left, whatever `activeBorderSide` holds; the stored value is left alone, so it
 * applies again on a split board.
 */
export function borderSidesOf(side: BorderSide | null | undefined, singleBody = false): HalfSide[] {
  if (singleBody) return ['left'];
  if (side === 'both') return ['left', 'right'];
  return [side === 'right' ? 'right' : 'left'];
}

/** The store field each screw set's placement lives in, per half: the faceplate's is its one placement for both
 * halves (`fastenerPositions`, written in the left half's frame), the baseplate's one per half. */
export const FASTENER_PLACEMENT_SLOTS = {
  faceplate: { left: 'fastenerPositions', right: 'fastenerPositions' },
  baseplate: { left: 'baseplateFastenerPositionsLeft', right: 'baseplateFastenerPositionsRight' },
} as const satisfies Record<FastenerSet, Record<HalfSide, string>>;

const SLOTS: Record<EditedLoopKind, Record<HalfSide, keyof FlatEditsStoreFields>> = {
  plate: { left: 'plateLoopEditsLeft', right: 'plateLoopEditsRight' },
  wallBottom: { left: 'wallBottomEditsLeft', right: 'wallBottomEditsRight' },
};

/** The two loops' actions over any store that carries the four slots. The record and its write rule
 * are the same for both loops; only the slot differs. */
export function createFlatEditsActions(
  update: (fn: (state: FlatEditsStoreFields) => Partial<FlatEditsStoreFields>) => void,
): FlatEditsStoreActions {
  const write = (kind: EditedLoopKind, side: HalfSide, derivationKey: string, t: number, d: number, s = 0) => {
    update((state) => {
      const slot = SLOTS[kind][side];
      return { [slot]: withLoopDisplacement(state[slot], derivationKey, t, d, s) };
    });
  };
  const reset = (kind: EditedLoopKind, side: BorderSide) => {
    update(() => {
      const cleared: Partial<FlatEditsStoreFields> = {};
      for (const half of borderSidesOf(side)) cleared[SLOTS[kind][half]] = null;
      return cleared;
    });
  };
  return {
    setPlateLoopDisplacement: (side, derivationKey, t, d, s) => write('plate', side, derivationKey, t, d, s),
    resetPlateLoopEdits: (side) => reset('plate', side),
    setWallBottomDisplacement: (side, derivationKey, t, d, s) => write('wallBottom', side, derivationKey, t, d, s),
    resetWallBottomEdits: (side) => reset('wallBottom', side),
  };
}
