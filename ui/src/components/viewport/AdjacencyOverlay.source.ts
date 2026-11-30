/**
 * AdjacencyOverlay.source -- the seam the plus and delete buttons are fed through, as the part picker is fed through a
 * `PickerSource`: the one overlay (`AdjacencyOverlay.view.tsx`) draws whatever a source hands it, and each place that
 * adds switches hands its own.
 *
 * - The keyboard's source (`AdjacencyOverlay.tsx`): the plan of grid cells one step from the selection's keys
 *   (`AdjacencyOverlay.freeDirections.ts`), the solver's delete (`adjacencySolver/`).
 * - A craft's source (`CraftCanvas/craftPanel.adds.ts`): a new switch one MX pitch over from each switch of the set,
 *   the craft's own delete of the set.
 *
 * What a source supplies is what differs: whether a selection is held, whether its own edit is held open, its plus
 * buttons and its delete. What the overlay does with them is shared: the Select-tool gate (`useAddButtonsDrawn`), the
 * evaluation on a selection that stands still, the frozen and disabled buttons while an edit is in progress, the delete
 * placed clear of every plus, the sprites and the zoom marker.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';

/** A plus button's direction, read in the selection's frame. */
export type AddDirection = 'above' | 'below' | 'left' | 'right';

/** The order the overlay lists its plus buttons in; the `+`/`=` shortcut performs the first one offered. */
export const ADD_DIRECTION_ORDER: readonly AddDirection[] = ['above', 'below', 'left', 'right'];

/** A point in the overlay's frame (the frame of the group it is drawn in), mm. */
export type OverlayPoint = [number, number, number];

/** One plus button: its key among the overlay's buttons, where it stands, and the add a click performs. */
export interface OverlayPlus {
  key: string;
  position: OverlayPoint;
  add: () => void;
}

/** The delete button: its key, its home (the overlay fits it clear of every plus on screen), and the delete a click
 * performs. */
export interface OverlayDelete {
  key: string;
  position: OverlayPoint;
  remove: () => void;
}

/** What a source hands the overlay on each render. */
export interface AdjacencyAddSource {
  /** Whether a selection is held that plus buttons add from. */
  held: boolean;
  /** Whether an edit of the source's is held open as one undo step (a slider dragged or typed into, a gesture). */
  editing: boolean;
  /** The plus buttons of the selection as it stands, in the overlay's frame. Called by the overlay alone, under the
   * Select tool, on a held selection, never while an edit is in progress. */
  pluses: () => OverlayPlus[];
  /** The delete button; null for none. */
  remove: OverlayDelete | null;
  /** Called while the overlay draws no plus (nothing held, or another tool): whatever the source keeps of its last
   * evaluation is let go. Absent where it keeps nothing. */
  drop?: () => void;
}

/** THE SELECT-TOOL GATE: the buttons draw under the Select tool alone, so nothing of them is computed under another. The
 * edit bar's tool is one for the keys and a craft's parts alike. */
export function useAddButtonsDrawn(): boolean {
  return useKeyboardStore((s) => s.transformTool === 'select');
}
