/**
 * The hover twins: the floating bar's tool and action buttons and the rows of the Edit menu's
 * nudge card that do the same job. The session's one field `hoveredEditTool` names the tool under the pointer; a twin
 * row sets it on pointer enter and clears it on leave, and a twin draws the one outline while its tool is hovered, on
 * either side of the pair. The pairs table is the single place both sides read. Nothing else moves or changes colour:
 * the outline never takes layout space. Touch pointers set nothing.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type React from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { TONE_OUTLINE, TOOL_THEME } from '@/components/common/toneSteps';

/** A bar button's name in `hoveredEditTool` (the same names the toolbar flyout reads). */
type EditToolName =
  | 'tool_select' | 'tool_translate' | 'tool_rotate'
  | 'scope_key' | 'scope_row' | 'scope_column' | 'scope_cluster'
  | 'action_snap' | 'action_change';

/** A twin on the card: its row (or the pill) and the tool it pairs with. Every bar button not named here has no twin. */
const TWIN_ROWS = {
  translationStep: 'tool_translate',
  linearTranslation: 'tool_translate',
  rotationStep: 'tool_rotate',
  angularRotation: 'tool_rotate',
  pivotPill: 'tool_rotate',
  snapAction: 'action_snap',
  changeSwitch: 'action_change',
} as const satisfies Record<string, EditToolName>;

type TwinRowName = keyof typeof TWIN_ROWS;

/** The one outline: the tool theme's active tone (`TOOL_THEME.active`), one pixel, offset so a bordered element keeps its own border. */
const TWIN_OUTLINE = TONE_OUTLINE[TOOL_THEME.active];

const TWIN_TOOLS: ReadonlySet<string> = new Set(Object.values(TWIN_ROWS));

/** A bar button's outline class: the outline while a twin of this button is hovered, nothing for a button with no twin. */
export function barButtonOutline(hovered: string | null, tool: EditToolName): string {
  return hovered === tool && TWIN_TOOLS.has(tool) ? TWIN_OUTLINE : '';
}

/**
 * A twin row's wiring: the pointer handlers that set and clear `hoveredEditTool` with the row's tool, and the outline
 * class while that tool is hovered (from this row or from the bar's button).
 */
export function useEditTwin(row: TwinRowName): {
  className: string;
  onPointerEnter: (e: React.PointerEvent) => void;
  onPointerLeave: (e: React.PointerEvent) => void;
} {
  const tool = TWIN_ROWS[row];
  const hovered = useKeyboardStore((s) => s.hoveredEditTool);
  const setHoveredEditTool = useKeyboardStore((s) => s.setHoveredEditTool);
  return {
    className: hovered === tool ? TWIN_OUTLINE : '',
    onPointerEnter: (e) => { if (e.pointerType !== 'touch') setHoveredEditTool(tool); },
    onPointerLeave: (e) => { if (e.pointerType !== 'touch') setHoveredEditTool(null); },
  };
}
