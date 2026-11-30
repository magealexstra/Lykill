/**
 * The foot of the Tooling Steps & 6-DOF Nudge card, two columns down: Align Left / Right, Top / Bottom, Centre /
 * Distribute, Step / Snap to Surface, then Zero to World / Zero to Board and Match Angles / Match Plane, in the Edit Key
 * tab. Align is the resolver's (`EditNudgeSection.alignSelection.ts`), written to the key overrides or, in the welled
 * view, the thumb keys' welled shape; while a craft is open it reads the craft's group through its source
 * (`EditNudgeSection.alignCraft.ts`), written as each part's x and y, and a button the source never takes (Step) is
 * hidden. Zero is the keyboard store's
 * `zeroSelection` over the shown member frames; while a craft is open Zero to Board is off with its reason
 * (`useCraftZeroOff`). Match arms the selection (`armMatch`) and the next click on a key or a
 * part in the viewport is the target (`selectionActions.match.ts`); the arm drops with Escape, when the selection
 * changes and when the card goes (the Edit menu closes). Zero, Match and Snap are the card's ActionButton with its (i)
 * inside; Align has none; a button that cannot act is greyed (the part picker's unpickable style) and its title says
 * why. A press of Align that moves nothing says so on the line under the buttons, which clears itself after a few
 * seconds.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useState } from 'react';
import {
  AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceBetween, AlignStartHorizontal, AlignStartVertical,
  ArrowDownToLine, ChartNoAxesColumnIncreasing, Layers, Rotate3d, SquareDashed,
} from 'lucide-react';
import { ActionButton, SnapToSurfaceButton, useCraftZeroOff } from './EditNudgeSection.actions';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { shownSelectionKeyFrames } from '@/components/viewport/SelectionGizmo';
import type { ZeroTarget } from '@/types/keyboardTypes.selectionSet';
import type { MatchKind } from '@/types/keyboardTypes.keymapEdit';
import { selectionMoveMembersOf } from '@/stores/keyboardStore/selectionActions/selectionActions.move';
import type { AlignOp } from './EditNudgeSection.alignMath';
import {
  ALIGN_HELD_BY_CONTACT, ALIGN_MOVED_NOTHING, alignSelection, useAlignReasons,
} from './EditNudgeSection.alignSelection';
import { matchBlockedReason } from '@/stores/keyboardStore/selectionActions/selectionActions.match';
import { TONE_BORDER, TONE_DISABLED, TONE_FRAME, TONE_HOVER, TONE_HOVER_TEXT, TONE_SELECTED, TONE_TEXT, TOOL_THEME } from '@/components/common/toneSteps';
import { useSelectionGroup } from '@/stores/keyboardStore/selectionActions/selectionActions.groupView';
import { craftGroupIdsOf, useCraftStore } from '@/stores/craftStore';
import { useCraftAlignSource } from './EditNudgeSection.alignCraft';

/** Align, Zero and Match are the tool theme's actions (`TOOL_THEME.action`) in the card's frame (`TOOL_THEME.frame`); a
 * Match armed is lit in the active highlight (`TOOL_THEME.active`). */
const { frame: FRAME, action: ACTION, active: ACTIVE, danger: DANGER } = TOOL_THEME;

type IconType = React.ComponentType<{ className?: string }>;

const BUTTON_SHAPE = 'flex flex-1 min-w-0 items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-forest text-xs font-mono transition';
const BUTTON = `${BUTTON_SHAPE} ${TONE_BORDER[ACTION]} ${TONE_HOVER[ACTION]} ${TONE_DISABLED} text-wool hover:text-pastel`;

/** How long a press's message stays on the card (ms). */
const ALIGN_MESSAGE_MS = 4000;

const ALIGN_BUTTONS: ReadonlyArray<{ op: AlignOp; label: string; Icon: IconType }> = [
  { op: 'left', label: 'Align Left', Icon: AlignStartVertical },
  { op: 'right', label: 'Align Right', Icon: AlignEndVertical },
  { op: 'top', label: 'Align Top', Icon: AlignStartHorizontal },
  { op: 'bottom', label: 'Align Bottom', Icon: AlignEndHorizontal },
  { op: 'centre', label: 'Align Centre', Icon: AlignCenterVertical },
  { op: 'distribute', label: 'Distribute', Icon: AlignHorizontalSpaceBetween },
  { op: 'step', label: 'Step', Icon: ChartNoAxesColumnIncreasing },
];

const ZERO_BUTTONS: ReadonlyArray<{ target: ZeroTarget; label: string; Icon: IconType; text: string }> = [
  {
    target: 'world', label: 'Zero to World', Icon: ArrowDownToLine,
    text: 'Stands each selected member straight up and down to the desk: its pitch and roll are set so its up is the desk\'s up after everything that turns it (the half\'s split angle and tent; in the curved view the Ergonomics tent and the solved pose; its own adjustment). Its yaw (its turn about its own up) and its X, Y and Z are kept.',
  },
  {
    target: 'board', label: 'Zero to Board', Icon: Layers,
    text: 'Sets each selected member flat to the board\'s own plane in its half: its up is the board\'s up before the half\'s split angle and tent, so with 12 deg of Ergonomics tenting it sits at 12 deg to the desk like the rest of the board. Its yaw and its X, Y and Z are kept. In the flat view the two buttons differ only by the split angle and tent.',
  },
];

const ZERO_RULES = 'Every selected member (a key, a part, each key of a row, a column or the cluster) is zeroed on its own, never turned as one about a centre; a part keeps its place and its height. Under Both Halves the twins take the mirrored change. One undo step.';

const MATCH_BUTTONS: ReadonlyArray<{ kind: MatchKind; label: string; Icon: IconType; text: string }> = [
  {
    kind: 'matchAngles', label: 'Match Angles', Icon: Rotate3d,
    text: 'Tap it, then click a key or a part in the viewport: the selection takes that target\'s pitch, roll and yaw as shown, so it lies at the target\'s angles, and keeps its place (x, y and z).',
  },
  {
    kind: 'matchPlane', label: 'Match Plane', Icon: SquareDashed,
    text: 'Tap it, then click a key or a part in the viewport: the selection moves along its half\'s own Z until it lies in the target\'s plane (the target\'s place and up, extended as far as the selection), so its x and y in the half stay and its angles are kept. A plane standing nearly upright to that Z is refused.',
  },
];

const MATCH_RULES = 'The click on the target selects nothing, so the selection stays; each member of a set matches on its own. A key or a part, on either half, can be the target; under Both Halves the twins take the mirrored change. A part on a wall keeps to its wall, so it takes only the change its wall allows. One undo step. Tap the button again, press Escape, change the selection or close the Edit menu to drop the arm.';

export const EditNudgeAlignZero: React.FC = () => {
  const selectedKeyId = useKeyboardStore((s) => s.selectedKeyId);
  const zeroSelection = useKeyboardStore((s) => s.zeroSelection);
  const { members } = useSelectionGroup();
  // A craft's group is a selection of its own: a change of it clears the line and drops the arm too.
  const craftKey = useCraftStore((s) => craftGroupIdsOf(s).join('|'));
  const memberKey = `${members.map((m) => `${m.kind}:${m.id}`).join('|')}#${craftKey}`;
  const craftAlign = useCraftAlignSource();
  const alignReasons = useAlignReasons(craftAlign);
  // The line under the buttons: a refusal, or that a press moved nothing. Each press sets a new `id`, so the same text
  // pressed again restarts the clock.
  const [alignMessage, setAlignMessage] = useState<{ text: string; id: number } | null>(null);
  useEffect(() => setAlignMessage(null), [memberKey]);
  useEffect(() => {
    if (!alignMessage) return undefined;
    const timer = setTimeout(() => setAlignMessage(null), ALIGN_MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [alignMessage]);
  const pressAlign = (op: AlignOp) => {
    const text = alignSelection(op, craftAlign);
    setAlignMessage(text ? { text, id: Date.now() } : null);
  };

  const zeroBlocked = selectedKeyId || members.length > 0 ? null : 'Zero is off: nothing is selected.';
  const craftZeroOff = useCraftZeroOff();
  const matchWhy = useKeyboardStore((s) => matchBlockedReason(s, selectionMoveMembersOf(s)));
  const matchBlocked = matchWhy ? `Match is off: ${matchWhy}.` : null;
  const armedKind = useKeyboardStore((s) => s.armedMatch?.kind ?? null);
  const armMatch = useKeyboardStore((s) => s.armMatch);
  // The arm belongs to the selection it was made on and to this card: a change of the selection, or the Edit menu closing,
  // drops it.
  useEffect(() => {
    armMatch(null);
    return () => armMatch(null);
  }, [memberKey, armMatch]);

  return (
    <div className={`p-3 bg-forest/60 rounded-lg border ${TONE_FRAME[FRAME].group} space-y-2`}>
      <div className="grid grid-cols-2 gap-2">
        {/* No popover on Align (the names say it); a blocked button says why in its title. */}
        {ALIGN_BUTTONS.filter(({ op }) => !craftAlign?.hiddenOps.includes(op)).map(({ op, label, Icon }) => {
          const blocked = alignReasons[op];
          return (
            <button
              key={op}
              type="button"
              disabled={blocked !== null}
              title={blocked ?? label}
              onClick={() => pressAlign(op)}
              className={BUTTON}
            >
              <span className="truncate">{label}</span>
              <Icon className={`w-3.5 h-3.5 ${TONE_TEXT[ACTION]} shrink-0`} />
            </button>
          );
        })}
        <SnapToSurfaceButton />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {ZERO_BUTTONS.map(({ target, label, Icon, text }) => {
          const off = craftZeroOff(target) ?? zeroBlocked;
          return (
            <ActionButton
              key={target} label={label} title={label} text={`${off ? `${off} ` : ''}${text} ${ZERO_RULES}`}
              Icon={Icon} iconClass={TONE_TEXT[ACTION]} hoverClass={`${TONE_HOVER[ACTION]} ${TONE_HOVER_TEXT[ACTION]}`}
              onAct={() => zeroSelection(target, shownSelectionKeyFrames)} disabled={off !== null}
            />
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {MATCH_BUTTONS.map(({ kind, label, Icon, text }) => (
          <ActionButton
            key={kind} label={label} title={label} text={`${matchBlocked ? `${matchBlocked} ` : ''}${text} ${MATCH_RULES}`}
            Icon={Icon} iconClass={TONE_TEXT[armedKind === kind ? ACTIVE : ACTION]}
            hoverClass={`${TONE_HOVER[ACTION]} ${TONE_HOVER_TEXT[ACTION]}`}
            pressed={armedKind === kind} pressedClass={`${TONE_SELECTED[ACTIVE]} text-pastel`}
            onAct={() => armMatch(armedKind === kind ? null : kind)} disabled={matchBlocked !== null}
          />
        ))}
      </div>
      {alignMessage && (alignMessage.text === ALIGN_MOVED_NOTHING || alignMessage.text === ALIGN_HELD_BY_CONTACT
        ? <div className="text-wool font-mono text-xs">[ NOTE ] {alignMessage.text}</div>
        : <div className={`${TONE_TEXT[DANGER]} font-mono text-xs`}>[ FAIL ] {alignMessage.text}</div>)}
    </div>
  );
};
