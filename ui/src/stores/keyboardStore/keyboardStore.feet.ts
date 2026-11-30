/**
 * The feet's actions (`types/keyboardTypes.feet.ts`): the selection of a foot, and the placed feet and the mount leg
 * added, moved, removed and returned to the centre, each under the side rule (`borderSidesOf`): with both halves in
 * scope a placed foot and its mirror (the other half's foot of the same id) move as one, as the mount legs do. Every
 * write is one undo step.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useBoardStore } from '@/stores/boardStore';
import { borderSidesOf, isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import type { FeetState, FootSpot, SelectedFoot } from '@/types/keyboardTypes.feet';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';
import type { KeyboardState } from './types';
import { mirrorPointX } from '@/components/viewport/shell/outline2d';

export type FeetActions = Pick<FeetState, 'selectFoot' | 'addPlacedFoot' | 'removeSelectedFoot' | 'moveFoot' | 'stepSelectedFoot' | 'returnMountLegToCentre'>;

const PLACED_SLOT = { left: 'placedFeetLeft', right: 'placedFeetRight' } as const;
const MOUNT_SLOT = { left: 'mountLegAtLeft', right: 'mountLegAtRight' } as const;

const otherHalf = (side: HalfSide): HalfSide => (side === 'left' ? 'right' : 'left');
/** A place as the store keeps it: to the micron, as the screws' placement is. */
const rounded = (p: { x: number; y: number }) => ({ x: Number(p.x.toFixed(3)), y: Number(p.y.toFixed(3)) });

/** The halves the header's scope names on the open board. */
function scopeHalves(state: KeyboardState): HalfSide[] {
  return borderSidesOf(state.activeBorderSide, isSingleBodyBoard(useBoardStore.getState().activeBoard));
}

export function createFeetActions(
  set: (partial: Partial<KeyboardState>) => void,
  get: () => KeyboardState,
  writeEdit: (nextPartial: Partial<KeyboardState>) => void,
): FeetActions {
  /** The writes that put `foot` at `to` on its half and, with both halves in scope, its mirror on the other. */
  const placeWrites = (state: KeyboardState, foot: SelectedFoot, to: { x: number; y: number }): Partial<KeyboardState> => {
    const both = scopeHalves(state).length === 2;
    const at: Partial<Record<HalfSide, { x: number; y: number }>> = { [foot.side]: rounded(to) };
    if (both) at[otherHalf(foot.side)] = rounded(mirrorPointX(to));
    const next: Partial<KeyboardState> = {};
    for (const [half, p] of Object.entries(at) as [HalfSide, { x: number; y: number }][]) {
      if (foot.at === 'mount') {
        next[MOUNT_SLOT[half]] = p;
        continue;
      }
      const list = state[PLACED_SLOT[half]];
      if (!list.some((f) => f.id === foot.id)) continue;
      next[PLACED_SLOT[half]] = list.map((f) => (f.id === foot.id ? { ...f, ...p } : f));
    }
    return next;
  };

  return {
    selectFoot: (foot) => set(foot
      ? { selectedFoot: foot, selectedHole: null, selectedWristRest: null, selectedKeyId: null, selectedMembers: [], selectedZone: null }
      : { selectedFoot: null }),

    addPlacedFoot: (at) => {
      const state = get();
      const halves = scopeHalves(state).filter((h) => at[h]);
      if (halves.length === 0) return;
      const taken = new Set([...state.placedFeetLeft, ...state.placedFeetRight].map((f) => f.id));
      let n = 1;
      while (taken.has(`foot_${n}`)) n++;
      const id = `foot_${n}`;
      const next: Partial<KeyboardState> = {};
      for (const half of halves) {
        const spot: FootSpot = { id, ...rounded(at[half]!) };
        next[PLACED_SLOT[half]] = [...state[PLACED_SLOT[half]], spot];
      }
      writeEdit(next);
      set({ selectedFoot: { side: halves[0], at: 'placed', id }, selectedHole: null, selectedWristRest: null, selectedKeyId: null, selectedMembers: [], selectedZone: null });
    },

    removeSelectedFoot: () => {
      const state = get();
      const foot = state.selectedFoot;
      if (!foot || foot.at !== 'placed') return;
      const halves = scopeHalves(state).length === 2 ? (['left', 'right'] as const) : [foot.side];
      const next: Partial<KeyboardState> = {};
      for (const half of halves) next[PLACED_SLOT[half]] = state[PLACED_SLOT[half]].filter((f) => f.id !== foot.id);
      writeEdit(next);
      set({ selectedFoot: null });
    },

    moveFoot: (foot, to) => writeEdit(placeWrites(get(), foot, to)),

    stepSelectedFoot: (from, dx, dy) => {
      const state = get();
      if (!state.selectedFoot || (dx === 0 && dy === 0)) return;
      writeEdit(placeWrites(state, state.selectedFoot, { x: from.x + dx, y: from.y + dy }));
    },

    returnMountLegToCentre: () => {
      const next: Partial<KeyboardState> = {};
      for (const half of scopeHalves(get())) next[MOUNT_SLOT[half]] = null;
      writeEdit(next);
    },
  };
}
