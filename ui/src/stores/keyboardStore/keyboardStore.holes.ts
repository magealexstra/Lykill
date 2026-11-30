/**
 * The holes' actions (`types/keyboardTypes.holes.ts`): the selection of a hole, the chip's settings, and the holes
 * added, moved and removed, each under the side rule (`borderSidesOf`): with both halves in scope a hole and its mirror
 * (the other half's hole of the same id) move as one, as the placed feet do. Every write is one undo step.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useBoardStore } from '@/stores/boardStore';
import { borderSidesOf, isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import type { HoleDraft, HolePlace, HoleRecord, HolesState, SelectedHole } from '@/types/keyboardTypes.holes';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';
import type { KeyboardState } from './types';

export type HolesActions = Pick<HolesState, 'selectHole' | 'setHoleDraft' | 'addHole' | 'removeSelectedHole' | 'moveHole'>;

const otherHalf = (side: HalfSide): HalfSide => (side === 'left' ? 'right' : 'left');
/** A place as the store keeps it: to the micron, the mirror's x negated. */
const placeOf = (p: HolePlace, mirror: boolean): HolePlace => ({
  x: Number(((mirror ? -1 : 1) * p.x).toFixed(3)),
  y: Number(p.y.toFixed(3)),
  ...(p.heightMm !== undefined ? { heightMm: Number(p.heightMm.toFixed(3)) } : {}),
});

/** The halves the header's scope names on the open board. */
function scopeHalves(state: KeyboardState): HalfSide[] {
  return borderSidesOf(state.activeBorderSide, isSingleBodyBoard(useBoardStore.getState().activeBoard));
}

/** Whether `h` is `hole` or, with both halves in scope, its mirror. */
const inScope = (h: HoleRecord, hole: SelectedHole, both: boolean): boolean => h.id === hole.id && (both || h.side === hole.side);

export function createHolesActions(
  set: (partial: Partial<KeyboardState>) => void,
  get: () => KeyboardState,
  writeEdit: (nextPartial: Partial<KeyboardState>) => void,
): HolesActions {
  return {
    selectHole: (hole) => set(hole
      ? { selectedHole: hole, selectedFoot: null, selectedWristRest: null, selectedKeyId: null, selectedMembers: [], selectedZone: null }
      : { selectedHole: null }),

    setHoleDraft: (draft) => {
      const state = get();
      const holeDraft: HoleDraft = { ...state.holeDraft, ...draft };
      const sel = state.selectedHole;
      const spec = { ...(draft.shape ? { shape: draft.shape } : {}), ...(draft.sizeMm !== undefined ? { sizeMm: draft.sizeMm } : {}) };
      if (!sel || Object.keys(spec).length === 0) {
        set({ holeDraft });
        return;
      }
      const both = scopeHalves(state).length === 2;
      set({ holeDraft });
      writeEdit({ holes: state.holes.map((h) => (inScope(h, sel, both) ? { ...h, ...spec } : h)) });
    },

    addHole: (at) => {
      const state = get();
      const halves = scopeHalves(state).filter((h) => at[h]);
      if (halves.length === 0) return;
      const taken = new Set(state.holes.map((h) => h.id));
      let n = 1;
      while (taken.has(`hole_${n}`)) n++;
      const id = `hole_${n}`;
      const { shape, sizeMm, surface } = state.holeDraft;
      const added: HoleRecord[] = halves.map((side) => ({ id, surface, side, ...placeOf(at[side]!, false), shape, sizeMm }));
      writeEdit({ holes: [...state.holes, ...added] });
      set({ selectedHole: { side: halves[0], id }, selectedFoot: null, selectedWristRest: null, selectedKeyId: null, selectedMembers: [], selectedZone: null });
    },

    removeSelectedHole: () => {
      const state = get();
      const sel = state.selectedHole;
      if (!sel) return;
      const both = scopeHalves(state).length === 2;
      writeEdit({ holes: state.holes.filter((h) => !inScope(h, sel, both)) });
      set({ selectedHole: null });
    },

    moveHole: (hole, to) => {
      const state = get();
      const both = scopeHalves(state).length === 2;
      writeEdit({
        holes: state.holes.map((h) => {
          if (h.id !== hole.id) return h;
          if (h.side === hole.side) return { ...h, ...placeOf(to, false) };
          return both && h.side === otherHalf(hole.side) ? { ...h, ...placeOf(to, true) } : h;
        }),
      });
    },
  };
}
