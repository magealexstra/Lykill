/**
 * The fingertip dots' store fields (`KeyboardState` picks them up through `extends`): the Offsets toggle, the overlay
 * toggle and the selected dot.
 *
 * - `offsetsEnabled` (the project's): off, the pose reads every tip offset and every arc offset as zero, the bare
 *   measurements, so a board made for another use need not carry the person's offsets; the values stay stored
 *   (`effectiveOffsets`, `boardWellPose.tipOffset.ts`).
 * - `tipOverlayShown` (the session's): the purple dot at each posed hand's fingertip (`KeyNode.tipDot`), each a target
 *   of the gizmo, the DOF card and the step keys.
 * - `selectedTipDot` (the session's): the dot those act on. It is one member: selecting it lets the keys', parts',
 *   marks', feet's and holes' selection go, and it is held only while nothing else is selected and the overlay is shown
 *   (`activeTipDotOf`), so a writer that selects anything else needs to know nothing of it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { TipTarget } from './lykillSkra';

/** A fingertip dot: its half and what it stands for (a digit, or an extended column). */
export interface SelectedTipDot {
  side: 'left' | 'right';
  target: TipTarget;
}

export interface TipDotsState {
  /** Off: the pose reads every tip offset and arc offset as zero, the values kept. Default on, saved with the project. */
  offsetsEnabled: boolean;
  setOffsetsEnabled: (on: boolean) => void;
  /** The fingertip dots drawn and pickable. Default off, the session's. */
  tipOverlayShown: boolean;
  /** Shows or hides the dots; hiding them lets the selected dot go. */
  setTipOverlayShown: (shown: boolean) => void;
  /** The dot the gizmo, the DOF card and the step keys act on; read it through `activeTipDotOf`. */
  selectedTipDot: SelectedTipDot | null;
  /** Selects a dot (the rest of the selection let go), or none. */
  selectTipDot: (dot: SelectedTipDot | null) => void;
}

/** The selected dot while it is the selection: the overlay shown and nothing else selected; null otherwise. */
export function activeTipDotOf(s: Pick<TipDotsState, 'tipOverlayShown' | 'selectedTipDot'> & {
  selectedKeyId: string | null; selectedMembers: readonly unknown[]; selectedFoot: unknown; selectedHole: unknown;
}): SelectedTipDot | null {
  if (!s.tipOverlayShown || !s.selectedTipDot) return null;
  if (s.selectedKeyId !== null || s.selectedMembers.length > 0 || s.selectedFoot !== null || s.selectedHole !== null) return null;
  return s.selectedTipDot;
}
