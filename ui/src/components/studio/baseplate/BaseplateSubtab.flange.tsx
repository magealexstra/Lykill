/**
 * BaseplateSubtab.flange -- the Desk Interaction card's Mounting Flange section: its Width, Thickness, Screw Count and
 * Drop, drawn when the card's Mount choice is Flange (the choice is the card's, `BaseplateSubtab.desk.tsx`). A welled board's mounting (a ring round the foot of the
 * walls with screw holes and no baseplate); a flat board is held by its baseplate, so the card does not draw it there.
 * The Drop is where the flange's underside sits up the wall from the walls' foot (`flangeDropMm`, 0: at the foot); the
 * walls, the floor, Board Height and Cavity Depth do not move, and its ceiling is the wall's lowest height (the floor
 * to the plate's lowest vertex: Cavity Depth and Board Height) less the flange's thickness. The flange is a solid, sage;
 * its Screw Count is hardware, glacier, in a group of its own under the flange's sliders.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { SliderCardSliders, type SliderCardSlider } from '@/components/common/SliderCard.sliders';
import { DEFAULT_SCULPTED_FLANGE_STORE_FIELDS } from '@/components/viewport/sculpted/sculptedEdits';
import { resolveSculptedBoardHeightMm } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.height';
import { useWelledLeast } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.reach';

const FLANGE_INFO =
  'A welled board\'s other way to hold the board down. Off (the default): a baseplate fits up inside the walls and ' +
  'screws into bosses on the inner wall. On: a ring round the foot of the walls, offset outward by the flange width ' +
  'and as thick as the flange thickness, with screw holes spread evenly along it, and no baseplate.';
const DROP_INFO =
  'Where the flange sits up the wall from the walls\' foot. 0 puts it at the foot. A drop lifts the flange up the wall: ' +
  'the walls below it hang through the mount\'s opening and the board sits that much lower than the mount\'s plane. ' +
  'The walls, the floor, Board Height and Cavity Depth do not move. The most it can be is the wall\'s lowest height ' +
  'less the flange\'s thickness.';

/** The drop slider's step, mm. */
const DROP_STEP_MM = 1;

/** The section, for a welled board (the card draws it only there). */
export const DeskFlangeSection: React.FC = () => {
  const s = useKeyboardStore(useShallow((st) => ({
    flangeEnabled: st.flangeEnabled,
    flangeWidthMm: st.flangeWidthMm,
    flangeThicknessMm: st.flangeThicknessMm,
    flangeScrewCount: st.flangeScrewCount,
    flangeDropMm: st.flangeDropMm,
    sculptedCavityDepthMm: st.sculptedCavityDepthMm,
    boardHeightRaiseMm: st.boardHeightRaiseMm,
    baseplateThicknessMm: st.baseplateThicknessMm,
    updateParams: st.updateParams,
  })));
  const engineBoard = useBoardStore((b) => b.activeBoard);
  const least = useWelledLeast(engineBoard?.id);

  // The wall's lowest height: the floor to the plate's lowest vertex, Cavity Depth over the board's height.
  const wallLowestMm = engineBoard
    ? s.sculptedCavityDepthMm + resolveSculptedBoardHeightMm({
      least, raiseMm: s.boardHeightRaiseMm, baseplateThicknessMm: s.baseplateThicknessMm, flangeEnabled: s.flangeEnabled, cavityDepthMm: s.sculptedCavityDepthMm,
    })
    : 0;
  const dropMaxMm = Math.max(0, Math.floor((wallLowestMm - s.flangeThicknessMm) / DROP_STEP_MM) * DROP_STEP_MM);
  const d = DEFAULT_SCULPTED_FLANGE_STORE_FIELDS;
  const slider = (id: string, label: string, value: number, min: number, max: number, step: number, declared: number, write: (v: number) => void, unit?: string): SliderCardSlider => ({
    id, label, value, min, max, step, decimals: 0, declared, unit, onChange: write,
  });

  return (
    <SliderCardSection title="Mounting Flange" info={FLANGE_INFO} colorTheme="sage">
      <SliderCardSliders
        colorTheme="sage"
        sliders={[
          slider('flange-width', 'Flange Width', s.flangeWidthMm, 5, 20, 1, d.flangeWidthMm, (v) => s.updateParams({ flangeWidthMm: v })),
          slider('flange-thickness', 'Flange Thickness', s.flangeThicknessMm, 1.5, 6, 1, d.flangeThicknessMm, (v) => s.updateParams({ flangeThicknessMm: v })),
          {
            ...slider('flange-drop', 'Flange Drop', s.flangeDropMm, 0, dropMaxMm, DROP_STEP_MM, d.flangeDropMm, (v) => s.updateParams({ flangeDropMm: v })),
            info: { title: 'Flange Drop', content: DROP_INFO },
          },
        ]}
      />
      <SliderCardSliders
        colorTheme="glacier"
        sliders={[
          slider('flange-screw-count', 'Flange Screw Count', s.flangeScrewCount, 0, 8, 1, d.flangeScrewCount, (v) => s.updateParams({ flangeScrewCount: Math.round(v) }), ''),
        ]}
      />
    </SliderCardSection>
  );
};
