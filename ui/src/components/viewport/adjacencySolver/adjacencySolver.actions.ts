/**
 * Candidate Adjacency Calculation Engine -- the store call a delete candidate stands for.
 *
 * Strictly zero emojis.
 */

import type { DeleteCandidate } from './adjacencySolver.types';

/**
 * Dispatches the corresponding store action for a Delete candidate.
 */
export function executeDeleteAction(
  candidate: DeleteCandidate,
  store: {
    removeKey: (keyId?: string) => void;
    removeRow: () => void;
    removeColumn: () => void;
    setSelectedKey: (keyId: string | null) => void;
  }
): void {
  switch (candidate.actionType) {
    case 'remove_row':
      store.removeRow();
      store.setSelectedKey(null);
      break;
    case 'remove_column':
      store.removeColumn();
      store.setSelectedKey(null);
      break;
    case 'remove_key':
      store.removeKey(candidate.id);
      store.setSelectedKey(null);
      break;
  }
}
