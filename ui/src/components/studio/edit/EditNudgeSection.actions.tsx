/**
 * The card's action button and its last group in the Edit Key tab: Reset Overrides alone at the foot, centred over the
 * two columns of the Align grid above it; Snap to Surface, the Align grid's last button, is exported from here. Each
 * button reads (i) at the left, the name, then the action icon at the right. The outer control is a `div`
 * with `role="button"` (the InfoPopover's trigger is itself a button, and a button inside a button is invalid HTML);
 * Enter and Space act only when the key press is on the outer control, never on the popover's trigger. Snap to Surface
 * is the twin of the floating bar's button (`EditNudgeSection.twins`). Reset has no bar pair; it is the card's one Reset
 * (`useResetSelection`), acting on the members of the selection, keys and parts alike; Snap is a wall part's button and
 * is off for a set of keys and faceplate parts. In a craft Snap acts on the craft's set (`snapSelectedCraftParts`: each
 * part onto the panel its face points at), Reset finds nothing of the keyboard's selected and is off, and Zero to Board
 * is off with its reason (`useCraftZeroOff`).
 * Delete is the Del key and the viewport's right-click menu. The board's save is the header's (`ProjectControls`: Save,
 * and Save As for a new board).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { RefreshCw, Magnet } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { partCategoryOf } from '@/components/viewport/mountToWall/mountToWall.standing';
import { useCraftEditSource, useResetSelection } from './EditKeyTab.group';
import { useEditTwin } from './EditNudgeSection.twins';
import { TONE_FRAME, TONE_HOVER, TONE_HOVER_TEXT, TONE_TEXT, TOOL_THEME } from '@/components/common/toneSteps';
import { useSelectionGroup } from '@/stores/keyboardStore/selectionActions/selectionActions.groupView';
import { snapSelectedCraftParts } from '@/components/studio/craft/craftPlacing';
import type { ZeroTarget } from '@/types/keyboardTypes.selectionSet';

/** The foot buttons wear the tool theme: Snap the action tone, Reset Overrides the danger tone, in the card's frame. */
const { frame: FRAME, action: ACTION, danger: DANGER } = TOOL_THEME;

const BUTTON_BASE = 'flex items-center gap-2 min-w-0 px-2.5 py-2 rounded-lg bg-forest border border-glacier/25 text-wool '
  + 'hover:text-pastel font-semibold text-xs font-mono transition cursor-pointer select-none '
  + 'focus:outline-none focus-visible:ring-1 focus-visible:ring-aurora/50';

const RESET_TEXT = 'Puts each selected member back where it starts. A key returns to the procedural pose of the view it is in; a thumb switch\'s own adjustment goes too, back to the board\'s own value; a row, a column or a thumb cluster resets every key in it. A part returns to the board file\'s seat or, where the file names none, to the seat its case finds by default: the project\'s seat for it is cleared, as the header\'s edit scope says (Both: the pair; Left or Right: that half\'s own). The reset and the snap that follows it are one undo step. It is off while nothing selected is off its start.';
const SNAP_TEXT = 'Snaps a part on a wall square to the wall where it stands, leaning with it, its face at its distance, its place along the wall and its height kept (it lets go of Zero to Board\'s level hold). One undo step.';
const SNAP_OFF_REASON = 'Wall parts only; Reset Overrides returns a key or a faceplate part to its slot';
const CRAFT_SNAP_TEXT = 'Moves each selected part of a box onto the panel its face points at: a ray runs from the face that is flush in its panel into the box, and the part lands flush on the first panel it meets, at that point, as that panel\'s part. A part in a corner keeps its corner where the new panel meets it. Where the ray meets no panel, the collisions bar says so and the part stays. One undo step.';
interface ActionButtonProps {
  label: string;
  title: string;
  text: string;
  Icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  hoverClass: string;
  onAct: () => void;
  disabled?: boolean;
  twinClass?: string;
  pointer?: { onPointerEnter: (e: React.PointerEvent) => void; onPointerLeave: (e: React.PointerEvent) => void };
  /** An armed (toggle) button: `pressed` lit in `pressedClass` in place of its hover class (Match Angles, Match Plane). */
  pressed?: boolean;
  pressedClass?: string;
}

/** THE CARD'S ACTION BUTTON, the one control for every action at the foot of the DOF card (Zero and Match too, in
 * `EditNudgeSection.alignZero`): the popover's (i) at the left inside the button's box, the name, the action icon at
 * the right. */
export const ActionButton: React.FC<ActionButtonProps> = ({
  label, title, text, Icon, iconClass, hoverClass, onAct, disabled = false, twinClass = '', pointer, pressed, pressedClass = '',
}) => (
  <div
    role="button"
    tabIndex={disabled ? -1 : 0}
    aria-disabled={disabled}
    aria-pressed={pressed}
    onClick={() => { if (!disabled) onAct(); }}
    onKeyDown={(e) => {
      if (e.target !== e.currentTarget || disabled) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onAct();
      }
    }}
    onPointerEnter={pointer?.onPointerEnter}
    onPointerLeave={pointer?.onPointerLeave}
    className={`${BUTTON_BASE} ${disabled ? 'opacity-50 cursor-not-allowed' : pressed ? pressedClass : hoverClass} ${twinClass}`}
  >
    <InfoPopover title={title} content={text} />
    <span className="flex-1 min-w-0 truncate text-left">{label}</span>
    <Icon className={`w-3.5 h-3.5 shrink-0 ${iconClass}`} />
  </div>
);

/** Snap to Surface, the card's button for a wall part and for a craft's parts (it sits in the Align grid,
 * `EditNudgeSection.alignZero`). */
export const SnapToSurfaceButton: React.FC = () => {
  const selectedKeyId = useKeyboardStore((s) => s.selectedKeyId);
  const snapSelectedToSurface = useKeyboardStore((s) => s.snapSelectedToSurface);
  const { members } = useSelectionGroup();
  const snapTwin = useEditTwin('snapAction');
  // In a craft the card acts on the craft's set: each part snapped onto the panel its face points at.
  const craft = useCraftEditSource();
  const nothing = craft ? craft.selected === null : !selectedKeyId && members.length === 0;
  // Snap is a wall part's button: a set of keys and faceplate parts has nothing to snap (Reset Overrides returns those).
  // The list is read so the button follows a part moved between a wall and the faceplate.
  useKeyboardStore((s) => s.parts);
  const snapOff = !craft && !members.some((m) => m.kind === 'part' && partCategoryOf(useKeyboardStore.getState(), { id: m.id, side: m.side }) === 'wall');
  const text = craft ? CRAFT_SNAP_TEXT : SNAP_TEXT;
  return (
    <ActionButton
      label="Snap to Surface" title="Snap to Surface" text={snapOff ? `${text} Off now: ${SNAP_OFF_REASON}.` : text}
      Icon={Magnet} iconClass={TONE_TEXT[ACTION]}
      hoverClass={`${TONE_HOVER[ACTION]} ${TONE_HOVER_TEXT[ACTION]}`} onAct={craft ? snapSelectedCraftParts : snapSelectedToSurface} disabled={nothing || snapOff}
      twinClass={snapTwin.className} pointer={snapTwin}
    />
  );
};

/** Why Zero to Board is off while a craft is open, the reason its popover gives. */
const CRAFT_ZERO_BOARD_OFF = 'Zero to Board is off on a craft: a part set in a panel lies flush in it, so a craft has no board to zero it to.';

/** Zero's craft reason (the Zero buttons sit in the Align grid's foot, `EditNudgeSection.alignZero`): for each target,
 * why it is off while a craft is open (Zero to Board), else null. */
export function useCraftZeroOff(): (target: ZeroTarget) => string | null {
  const craft = useCraftEditSource();
  return (target) => (craft && target === 'board' ? CRAFT_ZERO_BOARD_OFF : null);
}

/** The foot of the card: Reset Overrides alone, as wide as one column of the Align grid and centred over the two. */
export const EditNudgeActions: React.FC = () => {
  const { canReset, reset } = useResetSelection();
  return (
    <div className={`p-3 bg-forest/60 rounded-lg border ${TONE_FRAME[FRAME].group} grid grid-cols-4 gap-2`}>
      <div className="col-start-2 col-span-2 min-w-0">
        <ActionButton
          label="Reset Overrides" title="Reset Overrides" text={RESET_TEXT} Icon={RefreshCw} iconClass={TONE_TEXT[DANGER]}
          hoverClass={`${TONE_HOVER[DANGER]} ${TONE_HOVER_TEXT[DANGER]}`} onAct={reset} disabled={!canReset}
        />
      </div>
    </div>
  );
};
