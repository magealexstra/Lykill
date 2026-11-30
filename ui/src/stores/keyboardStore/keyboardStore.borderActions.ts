/**
 * Border Sculpting and Fastener Actions for Keyboard State Store.
 *
 * The dot edits of the plate outline and of the walls' bottom loop are
 * the flat edit layer's (`flat/flatEdits/flatEdits.store.ts`, spread in below): one displacement per
 * drag, per half, under the side rule. A sculpted board's thumb map and notch map are the sculpted edit layer's
 * (`sculpted/sculptedEdits/sculptedEdits.store.ts`), spread
 * in the same way. Fastener placement is a plain position list. The screw
 * holes have two placements, the faceplate's (`fastenerPositions`, one for both halves in the left half's frame,
 * the Plate tab) and the baseplate's (`baseplateFastenerPositions{Side}`, per half, the Base tab), each written by
 * the screw gizmo's slide (`flatEdits.fastenerPlacement.ts` decides where a hole may go). Every reset follows the
 * side rule (`borderSidesOf`): a reset on one half leaves the other's work alone, but the faceplate's one placement
 * is both halves' on either.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure ASCII.
 */

import { borderSidesOf, createFlatEditsActions, FASTENER_PLACEMENT_SLOTS } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import { createSculptedEditsActions } from '@/components/viewport/sculpted/sculptedEdits/sculptedEdits.store';
import type {
  BorderEditTarget,
  FastenerPoint,
  KeyboardState,
} from './types';
import type { BorderSide, FastenerSet, FlatEditsStoreActions } from '@/types/keyboardTypes.flatEdits';
import type { SculptedEditsStoreActions } from '@/types/keyboardTypes.sculptedEdits';

export interface BorderActions extends FlatEditsStoreActions, SculptedEditsStoreActions {
  setBorderEditTarget: (target: BorderEditTarget) => void;
  setBorderDotCount: (count: number) => void;
  setSelectedBorderDotIndex: (idx: number | null) => void;
  setActiveBorderSide: (side: BorderSide) => void;
  resetBorderContour: (target: 'faceplate' | 'wall_bottom', side?: BorderSide) => void;
  /** Turns the screw gizmo on or off; `target` (default the faceplate's) is the set it shows bright and slides. */
  setIsEditingFasteners: (editing: boolean, target?: FastenerSet) => void;
  setSelectedFastenerIndex: (index: number | null) => void;
  updateFastenerPosition: (
    index: number,
    pos: { x: number; y: number },
    side?: 'left' | 'right',
    seed?: FastenerPoint[],
    target?: FastenerSet,
  ) => void;
  /** Clears one set's placement on the halves the side rule names (default: the header's scope). */
  resetFastenerPositions: (side?: BorderSide, target?: FastenerSet) => void;
}

export function createBorderActions(
  set: (partial: Partial<KeyboardState> | ((state: KeyboardState) => Partial<KeyboardState>)) => void,
  get: () => KeyboardState,
): BorderActions {
  return {
    ...createFlatEditsActions((fn) => set((state) => fn(state))),
    ...createSculptedEditsActions((fn) => set((state) => fn(state))),

    setBorderEditTarget: (target: BorderEditTarget) => {
      set({ borderEditTarget: target, selectedBorderDotIndex: null });
    },

    setBorderDotCount: (count: number) => {
      // The dots re-space with the count, so a selected index would name another dot.
      set({ borderDotCount: count, selectedBorderDotIndex: null });
    },

    setSelectedBorderDotIndex: (idx: number | null) => {
      set({ selectedBorderDotIndex: idx });
    },

    setActiveBorderSide: (side: BorderSide) => {
      set({ activeBorderSide: side, selectedBorderDotIndex: null, selectedFastenerIndex: null });
    },

    resetBorderContour: (target: 'faceplate' | 'wall_bottom', side?: BorderSide) => {
      // Both loops are derived every render; resetting one clears its dot edits on the halves the side
      // rule names.
      const halves = side ?? get().activeBorderSide;
      if (target === 'faceplate') get().resetPlateLoopEdits(halves);
      else get().resetWallBottomEdits(halves);
      set({ selectedBorderDotIndex: null });
    },

    setIsEditingFasteners: (editing: boolean, target: FastenerSet = 'faceplate') => {
      set({
        isEditingFasteners: editing,
        fastenerEditTarget: editing ? target : get().fastenerEditTarget,
        selectedFastenerIndex: null,
      });
    },

    setSelectedFastenerIndex: (index: number | null) => {
      set({ selectedFastenerIndex: index });
    },

    updateFastenerPosition: (
      index: number,
      pos: { x: number; y: number },
      side?: 'left' | 'right',
      seed?: FastenerPoint[],
      target: FastenerSet = 'faceplate',
    ) => {
      set((state) => {
        const key = FASTENER_PLACEMENT_SLOTS[target][side || 'left'];
        // A half with no user placement yet starts from the default set (`seed`): the first slide
        // places every hole where the build had it and moves the slid one.
        const placed = state[key];
        const current = placed && placed.length > 0 ? placed : seed;
        const positions = current ? current.map((p) => ({ ...p })) : [];
        if (index >= 0 && index < positions.length) {
          positions[index] = {
            ...positions[index],
            x: Number(pos.x.toFixed(3)),
            y: Number(pos.y.toFixed(3)),
          };
          const newState: Partial<KeyboardState> = { [key]: positions };
          return newState;
        }
        return {};
      });
    },

    resetFastenerPositions: (side?: BorderSide, target: FastenerSet = 'faceplate') => {
      const cleared: Partial<KeyboardState> = { selectedFastenerIndex: null };
      for (const half of borderSidesOf(side ?? get().activeBorderSide)) cleared[FASTENER_PLACEMENT_SLOTS[target][half]] = null;
      set(cleared);
    },
  };
}
