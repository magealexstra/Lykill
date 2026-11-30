/**
 * Candidate Adjacency Calculation Engine -- shared data shapes.
 *
 * Strictly zero emojis.
 */

import type { EffectiveSwitchState } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';

/** The store fields the solver reads: the board's effective switches and the add pitch. */
export type AdjacencySolveState = EffectiveSwitchState;

export interface DeleteCandidate {
  id: string;
  position: [number, number, number];
  side: 'left' | 'right';
  actionType: 'remove_key' | 'remove_row' | 'remove_column';
}
