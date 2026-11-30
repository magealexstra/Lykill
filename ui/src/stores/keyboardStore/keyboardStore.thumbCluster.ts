/**
 * The project's thumb cluster setter: `thumbClusterId`, a cluster file's id or null for the board's own. Saved
 * with the project; cleared by a board change (`setActiveBoardId`). Which cluster is shown is read in one place,
 * `resolveShownThumbCluster` (`viewport/thumbClusterSwap/thumbClusterSwap.view.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyboardState } from './types';

export interface ThumbClusterSettingActions {
  setThumbClusterId: (id: string | null) => void;
}

export function createThumbClusterSettingActions(
  set: (partial: Partial<KeyboardState>) => void,
): ThumbClusterSettingActions {
  return {
    setThumbClusterId: (id: string | null) => set({ thumbClusterId: id }),
  };
}
