/**
 * poseHoldStore.ts -- the held pose block of the collisions bar's `[ POSE ]` entry.
 *
 * Session state only: never browser storage, never the project file, never an undo step. A reload clears it. Hold
 * keeps the numbers of the block shown at that moment (the header and one row per switch, keyed by switch id when
 * compared); Release clears it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';
import type { PoseBlock } from '@/components/viewport/validation/poseReadout/poseReadout.types';

interface PoseHoldState {
  held: PoseBlock | null;
  hold: (block: PoseBlock) => void;
  release: () => void;
}

export const usePoseHoldStore = create<PoseHoldState>((set) => ({
  held: null,
  hold: (block) => set({ held: block }),
  release: () => set({ held: null }),
}));
