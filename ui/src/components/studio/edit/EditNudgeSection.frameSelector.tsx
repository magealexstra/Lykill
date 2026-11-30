/**
 * The nudge card's frame selector: World, Board or Part, the axes the card's six steppers, the gizmo's handles and
 * the hotkeys act in: a label row with its InfoPopover and one row of buttons, in the tool theme's frame tone. The value is the keyboard store's `nudgeFrame`, a UI
 * preference: not saved with the project and not in undo. The GROUP / SOLO pill on the label row shows the store's
 * `selectionPivot`, the act of a move or a turn of several members; a frame pick leaves it as it is, a second member
 * sets it (Group where the selection can act together); a click flips it. Where the selection
 * cannot act together (`groupActOf`) the pill is greyed and its info text gives the reason; Solo always works.
 *
 * ON A CRAFT the selector is the craft's two frames (`CraftFrame`, `EditKeyTab.group.tsx`): Panel, the panel's own x and
 * y (the store's Board), and Part, the part's own yaw; World is the keyboard's and is hidden, a World pick reading as
 * Panel and lit so. The pill is the keyboard's, the same `selectionPivot` acting on the craft's selection set.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Box, Globe, LayoutGrid } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { InfoPopover } from '@/components/common/InfoPopover';
import type { NudgeFrame, SelectionPivot } from '@/types/keyboardTypes.selectionSet';
import { useEditTwin } from './EditNudgeSection.twins';
import { craftFrameOf, useGroupAct } from './EditKeyTab.group';
import { useCraftStore } from '@/stores/craftStore';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_OPTION, TONE_SELECTED, TONE_TEXT, TOOL_THEME } from '@/components/common/toneSteps';

/** The selector wears the tool theme's frame tone: a group of options, the chosen one lit. */
const FRAME = TOOL_THEME.frame;

const FRAMES: ReadonlyArray<{ id: NudgeFrame; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'world', label: 'WORLD', Icon: Globe },
  { id: 'board', label: 'BOARD', Icon: LayoutGrid },
  { id: 'part', label: 'PART', Icon: Box },
];

/** A craft's two frames, written to the store as Board (Panel) and Part. */
const CRAFT_FRAMES: ReadonlyArray<{ id: NudgeFrame; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'board', label: 'PANEL', Icon: LayoutGrid },
  { id: 'part', label: 'PART', Icon: Box },
];

const CRAFT_DESCRIPTION =
  "The axes the six steppers below, the gizmo's handles and the Align buttons move a craft's selection in. Panel: the panel's own X and Y, as the part's place is written. Part: the part's own axes as it stands, turned by its yaw (for the selection as one piece, the part selected first), so a set turned on the panel steps and aligns square to itself. What a Yaw turns about is the GROUP / SOLO pill's. A part seated in a corner slides along the panel's Y in either frame.";

const PIVOT_WORD: Record<SelectionPivot, string> = { group: 'GROUP', each: 'SOLO' };

const PIVOT_DESCRIPTION =
  'The act of a move or a turn of several members. Group: they move as one piece and turn about their centre. Solo: each moves in its own axes and turns about its own centre. The frame pick does not change it; selecting a second member sets Board (Panel on a craft) and Group; a click on the pill flips it. With one member selected there is no difference. Group is greyed where the selection cannot act together, and the reason is given here; Solo always works.';

const DESCRIPTION =
  "The axes the six steppers below, the gizmo's handles and the hotkeys move and turn in. Part (the default): the thing's own axes as it stands, its pose and its own adjustment included, so +Pitch tips it about its own left-right axis. Board: the board as a whole, the half's rotation with the member's cant, tent and pose (Y along the columns, X along the rows). World: the desk's axes, the cant of the halves and the tent taken out. The frame only picks the axes (for the yaw keys, the up the turn is about); what turns about where is the GROUP / SOLO pill's. Zero to World and Zero to Board name their own frame and do not read this.";

export const EditNudgeFrameSelector: React.FC = () => {
  const nudgeFrame = useKeyboardStore((s) => s.nudgeFrame);
  const setNudgeFrame = useKeyboardStore((s) => s.setNudgeFrame);
  const selectionPivot = useKeyboardStore((s) => s.selectionPivot);
  const setSelectionPivot = useKeyboardStore((s) => s.setSelectionPivot);
  const groupMove = useGroupAct('move');
  const groupTurn = useGroupAct('turn');
  const pillTwin = useEditTwin('pivotPill');
  const isCraft = useCraftStore((s) => s.open !== null);
  const blocked = groupMove.ok ? null : groupMove.reason;
  // Solo is always allowed: a blocked Group pill that is lit still flips to Solo, a Solo pill cannot flip to Group.
  const flipOff = blocked !== null && selectionPivot === 'each';
  const frames = isCraft ? CRAFT_FRAMES : FRAMES;
  // On a craft the frame in use is lit: a World pick acts as Panel there.
  const shownFrame: NudgeFrame = isCraft ? (craftFrameOf(nudgeFrame) === 'part' ? 'part' : 'board') : nudgeFrame;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <InfoPopover title="Nudge Frame" content={isCraft ? CRAFT_DESCRIPTION : DESCRIPTION} />
          <span className="text-xs font-mono text-wool">Nudge Frame</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label={`Turn pivot: ${PIVOT_WORD[selectionPivot]}`}
            disabled={flipOff}
            onClick={() => setSelectionPivot(selectionPivot === 'group' ? 'each' : 'group')}
            onPointerEnter={pillTwin.onPointerEnter}
            onPointerLeave={pillTwin.onPointerLeave}
            className={`px-2 py-0.5 rounded-full bg-transparent font-mono text-2xs font-semibold leading-none transition ${TONE_DISABLED} ${
              blocked !== null ? TONE_OPTION[FRAME] : `${TONE_BORDER[FRAME]} ${TONE_HOVER[FRAME]} ${TONE_TEXT[FRAME]} hover:text-pastel`
            } ${flipOff ? '' : 'cursor-pointer'} ${pillTwin.className}`}
          >
            {PIVOT_WORD[selectionPivot]}
          </button>
          <InfoPopover
            title="Group or Solo"
            content={`${blocked ? `Group is off: ${blocked}. ` : groupTurn.ok ? '' : `Group turns are off: ${groupTurn.reason}. `}${PIVOT_DESCRIPTION}`}
          />
        </div>
      </div>
      <div className={`grid ${isCraft ? 'grid-cols-2' : 'grid-cols-3'} gap-2`} role="group" aria-label="Nudge frame">
        {frames.map(({ id, label, Icon }) => {
          const pressed = shownFrame === id;
          return (
          <button
            key={id}
            type="button"
            aria-pressed={pressed}
            onClick={() => setNudgeFrame(id)}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg font-mono text-xs text-center transition cursor-pointer bg-forest ${
              pressed
                ? `${TONE_SELECTED[FRAME]} ${TONE_TEXT[FRAME]} font-bold shadow-sm`
                : TONE_OPTION[FRAME]
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{label}</span>
          </button>
          );
        })}
      </div>
    </div>
  );
};
