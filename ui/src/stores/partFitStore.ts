/**
 * partFitStore.ts -- Fit to Mount's session state: which part is being fitted inside its mount, and the figures each
 * fitted part's drawn board stands at.
 *
 * Session state only: never browser storage, never the board file, never an undo step. A reload clears it. A part's
 * figures are the mount block's, in the mount's own file frame (`FitSeat`: x across, y up, z along, mm); they are
 * seeded from the part's folder when the mode first opens on the part, moved by the part gizmo while the mode is on
 * (`SelectionGizmo.fit.tsx`), kept when the mode ends, and read by the part's node (`partModelInMount`,
 * `mountToWall.seat.ts`) in place of the folder's. Nothing here reaches the case: the mount, its cut and its sleeve read
 * the mount's own figures.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';

/** A part's board as it stands in its mount, in the mount's file frame: x across, y up from the mount's seat face, z
 * along (the figures the folder's `boardSeatXMm`, `boardSeatYMm` and `boardSeatZMm` name), mm. */
export interface FitSeat {
  x: number;
  y: number;
  z: number;
}

/** The part the mode is on, and the half whose gizmo moves it. */
export interface FitToMount {
  partId: string;
  side: 'left' | 'right';
}

interface PartFitState {
  fitToMount: FitToMount | null;
  /** The session's figures by the part instance's id. */
  fitSeats: Record<string, FitSeat>;
  /** Turns the mode on for `partId`; its figures are `seed` where the session holds none for it yet. */
  enterFit: (target: FitToMount, seed: FitSeat) => void;
  /** Turns the mode off; the figures stay. */
  exitFit: () => void;
  /** Sets `partId`'s figures. */
  setFitSeat: (partId: string, seat: FitSeat) => void;
}

export const usePartFitStore = create<PartFitState>((set) => ({
  fitToMount: null,
  fitSeats: {},
  enterFit: (target, seed) => set((s) => ({
    fitToMount: target,
    fitSeats: s.fitSeats[target.partId] ? s.fitSeats : { ...s.fitSeats, [target.partId]: seed },
  })),
  exitFit: () => set({ fitToMount: null }),
  setFitSeat: (partId, seat) => set((s) => ({ fitSeats: { ...s.fitSeats, [partId]: seat } })),
}));
