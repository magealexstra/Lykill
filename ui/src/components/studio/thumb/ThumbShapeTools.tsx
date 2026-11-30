/**
 * The Thumb view's "Thumb Shape" card, on the shared slider card (`common/SliderCard`): the welled thumb cluster's shape
 * tools, the thumb edits that are not the gizmo's -- the Thumb Row Step slider, and under the Arrangement title Suggest
 * arrangement and Re-seed from flat (`ThumbShapeTools.actions.ts`). Not drawn where the tools cannot apply (no board, a
 * PCB build, a board whose file sets its pose, a board shown flat). Where they apply but have nothing to act on, the two
 * buttons are disabled with the reason in each info. Reset returns the row step.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useState } from 'react';
import { RotateCcw, Sparkles, Spline } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { reseedThumbShape, suggestThumbShape, thumbShapeToolsNotApplicable, thumbShapeToolTarget } from './ThumbShapeTools.actions';
import { SliderCard, type SliderCardSlider } from '@/components/common/SliderCard';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER } from '@/components/common/toneSteps';
import { THUMB_ROW_STEP_MM_DEFAULT } from '@/components/viewport/boardWellPose';

const BUTTON = `flex flex-1 items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-forest ${TONE_BORDER.amethyst} ${TONE_HOVER.amethyst} ${TONE_DISABLED} text-wool hover:text-pastel text-xs font-mono transition`;

const CARD_INFO =
  "The welled thumb cluster's shape: how far each thumb row steps from the one nearer you, and two tools that lay the cluster out again. Reset returns the row step.";
const ARRANGEMENT_INFO =
  "Two ways to start the welled thumb cluster's shape over, for the hands the header's half selector puts in scope. Both are one undo step and leave the flat layout as it is.";
const ROW_STEP_INFO =
  'How far each thumb row rises over the row nearer you, like bleachers, on a curved board: the primary key\'s row keeps its height, rows nearer you step down, rows further away step up, every key at the same cluster tilt.';

const SUGGEST_INFO =
  "Lays the thumb cluster out along the thumb's sweep, in the welled view, for the hands the header's half selector "
  + 'puts in scope. The thumb sweep breaks most layouts today and needs significant work: the result is a starting '
  + "point to edit, not a finished layout. It replaces the board's own welled thumb cluster shape and the thumb keys' "
  + 'own moves (the whole-cluster move stays as it is); undo restores it. The flat layout is not changed.';

const RESEED_INFO =
  "Replaces the welled thumb cluster's shape with the arrangement the welled cluster starts from (the board's seats), "
  + "for the hands in scope, and clears those thumb keys' own welled moves. The whole-cluster move stays as it is. One "
  + 'undo step; the flat layout is not changed.';

export const ThumbShapeTools: React.FC = () => {
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const ergonomicMode = useKeyboardStore((s) => s.ergonomicMode);
  const activeBorderSide = useKeyboardStore((s) => s.activeBorderSide);
  const thumbClusterId = useKeyboardStore((s) => s.thumbClusterId);
  const assignmentEditsByBoard = useKeyboardStore((s) => s.assignmentEditsByBoard);
  const thumbRowStepMm = useKeyboardStore((s) => s.thumbRowStepMm);
  const updateParams = useKeyboardStore((s) => s.updateParams);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [activeBoard, ergonomicMode, activeBorderSide, thumbClusterId, assignmentEditsByBoard]);
  // Read at render: the fields above re-render the card when the target can change.
  const state = useKeyboardStore.getState();
  if (thumbShapeToolsNotApplicable(state) !== null) return null;
  const target = thumbShapeToolTarget(state);
  const blocked = 'blocked' in target ? target.blocked : null;
  const offLine = blocked ? `Not available now: ${blocked} ` : '';

  const rowStep: SliderCardSlider = {
    id: 'rowStep', label: 'Thumb Row Step', value: thumbRowStepMm, min: 4, max: 12, step: 0.5, unit: 'mm', decimals: 1,
    declared: THUMB_ROW_STEP_MM_DEFAULT, info: { title: 'Thumb Row Step', content: ROW_STEP_INFO }, onChange: (mm) => updateParams({ thumbRowStepMm: mm }),
  };

  return (
    <SliderCard
      title="Thumb Shape"
      icon={Spline}
      info={{ content: CARD_INFO }}
      colorTheme="amethyst"
      sliders={[rowStep]}
      onReset={() => updateParams({ thumbRowStepMm: THUMB_ROW_STEP_MM_DEFAULT })}
      resetDisabled={thumbRowStepMm === THUMB_ROW_STEP_MM_DEFAULT}
    >
      <SliderCardSection title="Arrangement" info={ARRANGEMENT_INFO} colorTheme="amethyst">
        <div className="flex items-center gap-1.5">
          <button type="button" disabled={blocked !== null} onClick={() => setError(suggestThumbShape())} className={BUTTON}>
            <span>Suggest arrangement</span>
            <Sparkles className="w-3.5 h-3.5 text-amethyst shrink-0" />
          </button>
          <InfoPopover title="Suggest arrangement" content={`${offLine}${SUGGEST_INFO}`} />
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" disabled={blocked !== null} onClick={() => setError(reseedThumbShape())} className={BUTTON}>
            <span>Re-seed from flat</span>
            <RotateCcw className="w-3.5 h-3.5 text-amethyst shrink-0" />
          </button>
          <InfoPopover title="Re-seed from flat" content={`${offLine}${RESEED_INFO}`} />
        </div>
        {error && <div className="text-coral font-mono text-xs">[ FAIL ] {error}</div>}
      </SliderCardSection>
    </SliderCard>
  );
};
