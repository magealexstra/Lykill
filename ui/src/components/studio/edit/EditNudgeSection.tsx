/**
 * THE DOF CARD, mounted in the Edit Key tab. Its first part is the part-info card (`EditPartInfo.tsx`: the identity
 * line and the Board / Offset chart with a Reset per axis); then the frame selector (`EditNudgeSection.frameSelector.tsx`),
 * which picks the axes the six steppers act in; the step inputs with their +/- steppers and preset pills for
 * Translation (mm, every axis) and Rotation (deg); the six steppers; Align (with Snap to Surface), Zero and Match
 * (`EditNudgeSection.alignZero.tsx`); and at the foot the master Reset (`EditNudgeSection.actions.tsx`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import {
  Sliders,
  Move,
  RotateCw,
  Minus,
  Plus,
  Link,
  Unlink,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { InfoPopover } from '@/components/common/InfoPopover';
import { shownSelectionGroupPoses, shownSelectionKeyFrames } from '@/components/viewport/SelectionGizmo';
import { EditNudgeFrameSelector } from './EditNudgeSection.frameSelector';
import { EditPartInfo } from './EditPartInfo';
import { EditNudgeAlignZero } from './EditNudgeSection.alignZero';
import { StepTickerInput } from './EditNudgeSection.stepTicker';
import { ActionButton, EditNudgeActions } from './EditNudgeSection.actions';
import { useEditTwin } from './EditNudgeSection.twins';
import { CRAFT_NUDGE, PLANE_NUDGE, craftCornerReasonOf, useCraftEditSource, usePlaneEditSource, useGroupAct } from './EditKeyTab.group';
import { BAY_LOCK_REASON, partCategoryOf } from '@/components/viewport/mountToWall/mountToWall.standing';
import {
  TONE_BORDER, TONE_DISABLED, TONE_FRAME, TONE_HOVER, TONE_HOVER_TEXT, TONE_OPTION, TONE_SELECTED, TONE_TEXT, TOOL_THEME, type Tone,
} from '@/components/common/toneSteps';
import { LINEAR_AXES, ANGULAR_AXES } from './EditNudgeSection.axes';
import { useFlatLevelReason } from './EditNudgeSection.flatLevel';
import { useSelectionGroup } from '@/stores/keyboardStore/selectionActions/selectionActions.groupView';

/** The link button's popover. */
const TIP_LINK_TEXT = 'An extended column reaches with the same finger as its column, so its fingertip dot moves with that finger\'s while linked (the default): moving either moves both. Unlink it to give this column its own offset; it starts where it stands, so nothing moves until you move it. Linking it again gives it the finger\'s offset. One undo step.';

/** The card's frame wears the tool theme (`TOOL_THEME`): its borders, titles, icons, rules and option groups. The six axis
 * steppers and their tones (`TONE_CLASS`, `LINEAR_AXES`, `ANGULAR_AXES`) are the card's own scheme and stay as they are. */
const FRAME = TOOL_THEME.frame;
const FRAME_BORDER = TONE_FRAME[FRAME];

const TRANSLATION_PRESETS = [0.1, 0.5, 1.0, 2.0, 5.0];
const ROTATION_PRESETS = [1.0, 5.0, 45.0, 90.0, 180.0];


/** A nudge button's tone: its border and text by the one set of steps (`common/toneSteps.ts`). */
const TONE_CLASS: Record<Tone, string> = {
  coral: `${TONE_BORDER.coral} ${TONE_HOVER.coral} ${TONE_TEXT.coral} hover:bg-coral/10`,
  sage: `${TONE_BORDER.sage} ${TONE_HOVER.sage} ${TONE_TEXT.sage} hover:bg-sage/10`,
  cobalt: `${TONE_BORDER.cobalt} ${TONE_HOVER.cobalt} ${TONE_TEXT.cobalt} hover:bg-cobalt/10`,
};

const NUDGE_BUTTON = `flex-1 py-2 rounded-lg bg-forest ${TONE_DISABLED} font-bold transition text-center text-xs`;
const SIGNS = [-1, 1] as const;

/** The turn's sign for a button: Yaw + turns clockwise seen from above (about -Z), as the Yaw hotkeys do. */
const turnSignOf = (index: 0 | 1 | 2, sign: -1 | 1): number => (index === 2 ? -sign : sign);

/** `value` along axis `index`, the others 0. */
const axisVector = (index: 0 | 1 | 2, value: number): [number, number, number] =>
  [index === 0 ? value : 0, index === 1 ? value : 0, index === 2 ? value : 0];

/**
 * The last group (Reset Overrides) is part of the card and goes wherever it is mounted.
 * ONE SET OF CONTROLS: the card moves whatever is selected, a key or a part alike: the
 * store's `translateSelection` and `rotateSelection` send each move to its members in the frame the selector names; in
 * a craft the same steppers move its selection set on its panel's plane in the frame the selector names, Panel or
 * Part, and turn it Group or Solo by the same pill (`CRAFT_NUDGE`; a part seated in a corner along Y alone, X and Yaw off with
 * the reason, `CRAFT_CORNER_REASON`), and a selected foot or hole on
 * its plane (`PLANE_NUDGE`: X and Y; Z and the turns off with the reason), and a selected fingertip dot in its hand's
 * axes (X, Y and Z; the turns off), an extended column's dot with its link to its finger under the part-info card.
 * With nothing selected the steppers are off; with several members selected and Group on, a stepper the set cannot
 * take together (`groupActOf`) is off with the reason. A finger key on the Flat level takes no lift and no tilt: Z,
 * Pitch and Roll are off with the reason (`EditNudgeSection.flatLevel.ts`).
 */
export const EditNudgeSection: React.FC = () => {
  const {
    selectedKeyId,
    selectionPivot,
    stepTickTranslation,
    setStepTickTranslation,
    stepTickRotation,
    setStepTickRotation,
    translateSelection: translateInStore,
    rotateSelection: rotateInStore,
    nudgeFrame,
  } = useKeyboardStore(useShallow((s) => ({
    selectedKeyId: s.selectedKeyId,
    selectionPivot: s.selectionPivot,
    stepTickTranslation: s.stepTickTranslation,
    setStepTickTranslation: s.setStepTickTranslation,
    stepTickRotation: s.stepTickRotation,
    setStepTickRotation: s.setStepTickRotation,
    translateSelection: s.translateSelection,
    rotateSelection: s.rotateSelection,
    nudgeFrame: s.nudgeFrame,
  })));

  // Any member, a key or a part: the steppers move it; in a craft, its group (the craft seam).
  const { members } = useSelectionGroup();
  const craft = useCraftEditSource();
  // A selected foot or hole: the steppers move it on its plane (the plane seam); a fingertip dot in its hand's axes.
  const footSource = usePlaneEditSource();
  // On a craft the plane seam is its selected hole's (a craft part and a hole are never selected together).
  const foot = footSource;
  // A selected extended column's fingertip dot: its link to its finger.
  const tipLink = foot?.tip?.link ?? null;
  const hasSelection = foot !== null || (craft ? craft.selected !== null : Boolean(selectedKeyId) || members.length > 0);
  // With Group on, a set the group rule refuses (`groupActOf`) cannot take that act; Solo always can.
  const groupMove = useGroupAct('move');
  const groupTurn = useGroupAct('turn');
  // A controller on its bay alone takes no move and no turn at all: the steppers are off with its reason.
  const bayOnly = members.length > 0 && members.every((m) => m.kind === 'part' && partCategoryOf(useKeyboardStore.getState(), { id: m.id, side: m.side }) === 'bay');
  const moveBlocked = foot ? null : bayOnly ? BAY_LOCK_REASON : selectionPivot === 'group' && !groupMove.ok ? `Group is off: ${groupMove.reason}` : null;
  const turnBlocked = foot ? foot.reason : bayOnly ? BAY_LOCK_REASON : selectionPivot === 'group' && !groupTurn.ok ? `Group is off: ${groupTurn.reason}` : null;
  // A finger key on the Flat level takes no lift and no tilt: Z, Pitch and Roll are off with the reason; X, Y and Yaw act.
  const flatReason = useFlatLevelReason(foot || craft ? [] : members);
  // A craft's part seated in a corner takes Y alone: X and Yaw are off with the reason; Y acts.
  const cornerReason = foot ? null : craftCornerReasonOf(craft?.selected);
  const moveOff = !hasSelection || moveBlocked !== null;
  const turnOff = !hasSelection || turnBlocked !== null;
  // The rows that pair with a bar button outline while its tool is hovered, and set the field on hover.
  const translationTwin = useEditTwin('translationStep');
  const rotationTwin = useEditTwin('rotationStep');
  const linearTwin = useEditTwin('linearTranslation');
  const angularTwin = useEditTwin('angularRotation');
  // The steppers act in the frame selector's axes, read from the members as shown. With Group on, several members
  // turn as one piece about their centre, placed where shown, as the gizmo does. A craft's set steps in the craft's
  // frame (Panel or Part) and turns by the same pill.
  const aim = { frame: nudgeFrame, frames: shownSelectionKeyFrames };
  const translateSelection = (delta: [number, number, number]) =>
    (foot ? PLANE_NUDGE.translate(delta, foot) : craft ? CRAFT_NUDGE.translate(delta) : translateInStore(delta, aim));
  const rotateSelection = (deltaRad: [number, number, number]) =>
    (foot ? undefined : craft ? CRAFT_NUDGE.rotate(deltaRad) : rotateInStore(deltaRad, shownSelectionGroupPoses, aim));

  const handleStepTranslation = (delta: number) => {
    const next = Math.max(0.01, Math.min(50.0, +(stepTickTranslation + delta * 0.1).toFixed(2)));
    setStepTickTranslation(next);
  };

  const handleStepRotation = (delta: number) => {
    const next = Math.max(0.1, Math.min(180.0, +(stepTickRotation + delta * 0.5).toFixed(1)));
    setStepTickRotation(next);
  };

  return (
    <div className={`p-3.5 rounded-lg bg-forest-surface/80 border ${FRAME_BORDER.card} shadow-sm space-y-3 font-mono text-xs`}>
      {/* Section Sub-Header */}
      <div className="flex items-center justify-between text-pastel font-bold text-2xs tracking-wider uppercase">
        <div className="flex items-center gap-1.5">
          <Sliders className={`w-3.5 h-3.5 ${TONE_TEXT[FRAME]}`} />
          <span className="truncate">Tooling Steps &amp; 6-DOF Nudge Matrix</span>
          <InfoPopover
            title="Tooling Steps & 6-DOF Nudge Matrix"
            content="What is selected and where it stands (the identity line and the Board and Offset chart, a Reset under each axis), the frame the steppers act in, the step increments for the nudge buttons and the viewport's step keys (the hotkeys step in the same frame by the same increments; the Options menu's Keyboard page lists them), the six steppers, and at the foot Align and Zero. The controls move whatever is selected, a key or a part."
          />
        </div>
        {hasSelection && <span className="text-2xs text-wool/70">Live Nudge</span>}
      </div>

      <EditPartInfo />

      {/* A selected extended column's fingertip dot: its link to its finger */}
      {tipLink && (
        <ActionButton
          label={tipLink.linked ? `Linked to ${tipLink.finger}` : `Unlinked from ${tipLink.finger}`}
          title="Link to Finger"
          text={TIP_LINK_TEXT}
          Icon={tipLink.linked ? Link : Unlink}
          iconClass={TONE_TEXT.amethyst}
          hoverClass={`${TONE_HOVER.amethyst} ${TONE_HOVER_TEXT.amethyst}`}
          onAct={() => tipLink.set(!tipLink.linked)}
        />
      )}

      <EditNudgeFrameSelector />

      {/* Directly Editable Tooling Steps Card */}
      <div className={`p-3 bg-forest/60 rounded-lg border ${FRAME_BORDER.group} space-y-3`}>
        {/* 1. XY Translation Step */}
        <div className={`space-y-1.5 rounded-md ${translationTwin.className}`} onPointerEnter={translationTwin.onPointerEnter} onPointerLeave={translationTwin.onPointerLeave}>
          <div className="flex items-center justify-between">
            <label htmlFor="nudge-translation-step-input" className="text-pastel text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Move className={`w-3.5 h-3.5 ${TONE_TEXT[FRAME]}`} />
              <span>Translation Step</span>
            </label>
            <div className={`flex items-center gap-1 bg-void px-2 py-1 rounded-md border ${FRAME_BORDER.field}`}>
              <button
                type="button"
                onClick={() => handleStepTranslation(-1)}
                className="p-1 rounded text-wool hover:text-pastel hover:bg-forest/60 transition"
                title="Decrease Translation Step (-0.1mm)"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center">
                <StepTickerInput
                  id="nudge-translation-step-input"
                  name="nudgeTranslationStep"
                  value={stepTickTranslation}
                  min={0.01}
                  max={50.0}
                  onCommit={setStepTickTranslation}
                />
                <span className="text-xs text-wool/80 font-mono ml-0.5 mr-0.5">mm</span>
              </div>
              <button
                type="button"
                onClick={() => handleStepTranslation(1)}
                className="p-1 rounded text-wool hover:text-pastel hover:bg-forest/60 transition"
                title="Increase Translation Step (+0.1mm)"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="flex gap-1 font-mono text-xs-plus">
            {TRANSLATION_PRESETS.map((p) => (
              <button
                key={`trans-${p}`}
                type="button"
                onClick={() => setStepTickTranslation(p)}
                className={`flex-1 py-1 rounded text-center transition ${
                  stepTickTranslation === p
                    ? `bg-forest ${TONE_SELECTED[FRAME]} ${TONE_TEXT[FRAME]} font-bold`
                    : `bg-forest ${TONE_OPTION[FRAME]}`
                }`}
              >
                {p}mm
              </button>
            ))}
          </div>
        </div>

        {/* 2. Rotation Step */}
        <div className={`space-y-1.5 pt-2 border-t ${FRAME_BORDER.divider} rounded-md ${rotationTwin.className}`} onPointerEnter={rotationTwin.onPointerEnter} onPointerLeave={rotationTwin.onPointerLeave}>
          <div className="flex items-center justify-between">
            <label htmlFor="nudge-rotation-step-input" className="text-pastel text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <RotateCw className={`w-3.5 h-3.5 ${TONE_TEXT[FRAME]}`} />
              <span>Rotation Step</span>
            </label>
            <div className={`flex items-center gap-1 bg-void px-2 py-1 rounded-md border ${FRAME_BORDER.field}`}>
              <button
                type="button"
                onClick={() => handleStepRotation(-1)}
                className="p-1 rounded text-wool hover:text-pastel hover:bg-forest/60 transition"
                title="Decrease Rotation Step (-0.5deg)"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center">
                <StepTickerInput
                  id="nudge-rotation-step-input"
                  name="nudgeRotationStep"
                  value={stepTickRotation}
                  min={0.1}
                  max={180.0}
                  onCommit={setStepTickRotation}
                />
                <span className="text-xs text-wool/80 font-mono ml-0.5 mr-0.5">deg</span>
              </div>
              <button
                type="button"
                onClick={() => handleStepRotation(1)}
                className="p-1 rounded text-wool hover:text-pastel hover:bg-forest/60 transition"
                title="Increase Rotation Step (+0.5deg)"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="flex gap-1 font-mono text-xs-plus">
            {ROTATION_PRESETS.map((p) => (
              <button
                key={`rot-${p}`}
                type="button"
                onClick={() => setStepTickRotation(p)}
                className={`flex-1 py-1 rounded text-center transition ${
                  stepTickRotation === p
                    ? `bg-forest ${TONE_SELECTED[FRAME]} ${TONE_TEXT[FRAME]} font-bold`
                    : `bg-forest ${TONE_OPTION[FRAME]}`
                }`}
              >
                {p}deg
              </button>
            ))}
          </div>
        </div>

      </div>

      {/* 6-DOF Directional Nudge Matrix Buttons */}
      <div className={`p-3 bg-forest/60 rounded-lg border ${FRAME_BORDER.group} space-y-2.5`}>
        <div className="flex items-center justify-between text-2xs text-wool/80 font-bold uppercase tracking-wider">
          <div className="flex items-center gap-1.5">
            <span>6-DOF Directional Actuators</span>
            <InfoPopover
              title="6-DOF Directional Actuators"
              content="Moves or turns the selection by the configured step sizes along X, Y and Z and about them (Pitch about X, Roll about Y, Yaw about Z), in the axes the Nudge Frame selector names: the thing's own (Part), the board's (Board) or the desk's (World). With several members selected, the GROUP / SOLO pill says whether they act as one piece or each on its own; a button is greyed with the reason where the set cannot act as one. On the Flat level a key takes no lift or tilt, so Z, Pitch and Roll are greyed with the reason while X, Y and Yaw act."
            />
          </div>
          <span className={`${TONE_TEXT[FRAME]} font-semibold`}>{hasSelection ? 'Active' : 'No Selection'}</span>
        </div>

        {/* Translation 3-Axis Grid: X, Y, Z */}
        <div className={`space-y-1 rounded-md ${linearTwin.className}`} onPointerEnter={linearTwin.onPointerEnter} onPointerLeave={linearTwin.onPointerLeave}>
          <span className="text-2xs text-wool/60 uppercase font-semibold">
            Linear Translation (X / Y / Z)
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {LINEAR_AXES.map(({ name, tone, index }) => {
              const step = stepTickTranslation;
              return (
                <div key={name} className="flex gap-1">
                  {SIGNS.map((sign) => (
                    <button
                      key={sign}
                      type="button"
                      disabled={moveOff || (foot !== null && !foot.takesZ && index === 2) || (flatReason !== null && index === 2) || (cornerReason !== null && index === 0)}
                      onClick={() => translateSelection(axisVector(index, sign * step))}
                      className={`${NUDGE_BUTTON} ${TONE_CLASS[tone]}`}
                      title={moveBlocked ?? (foot !== null && !foot.takesZ && index === 2 ? foot.reason : flatReason !== null && index === 2 ? flatReason : cornerReason !== null && index === 0 ? cornerReason : `Translate ${sign < 0 ? '-' : '+'}${step}mm along ${name}`)}
                    >
                      {sign < 0 ? '-' : '+'}{name}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        {/* Angular 3-Axis Grid: Pitch, Roll, Yaw */}
        <div className={`space-y-1 pt-1.5 border-t ${FRAME_BORDER.divider} rounded-md ${angularTwin.className}`} onPointerEnter={angularTwin.onPointerEnter} onPointerLeave={angularTwin.onPointerLeave}>
          <span className="text-2xs text-wool/60 uppercase font-semibold">
            Angular Rotation (Pitch / Roll / Yaw)
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {ANGULAR_AXES.map(({ name, tone, index }) => (
              <div key={name} className="flex gap-1">
                {SIGNS.map((sign) => (
                  <button
                    key={sign}
                    type="button"
                    disabled={turnOff || (flatReason !== null && index !== 2) || (cornerReason !== null && index === 2)}
                    onClick={() => rotateSelection(axisVector(index, (turnSignOf(index, sign) * stepTickRotation * Math.PI) / 180))}
                    className={`${NUDGE_BUTTON} ${TONE_CLASS[tone]}`}
                    title={turnBlocked ?? (flatReason !== null && index !== 2 ? flatReason : cornerReason !== null && index === 2 ? cornerReason : `Rotate ${sign < 0 ? '-' : '+'}${stepTickRotation}deg ${name}`)}
                  >
                    {sign < 0 ? '-' : '+'}{name}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <EditNudgeAlignZero />
      <EditNudgeActions />
    </div>
  );
};
