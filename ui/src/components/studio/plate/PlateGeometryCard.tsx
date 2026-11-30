/**
 * PlateGeometryCard -- the Plate tab's Plate Geometry & Tolerances card on the shared slider card
 * (`common/SliderCard`). Its features are titled sections:
 * - Plate Thickness: the Rim Thickness slider, the one thickness control both engines share (`shell/shellRim`), and a
 *   read-only line with the socket zone's thickness, derived from the socket in use. A flat board with a PCB keeps the
 *   socket zone as its plate thickness, so there the slider is not drawn and the line stands alone.
 * - Height: the Board Height of a sculpted board, shown as the height itself and written as the raise over the board's
 *   least height (`sculptedShell.height`, store `boardHeightRaiseMm`), or the Plate Z Offset of a flat one (store
 *   `plateZDelta`): each engine's own field, the board file's (`keyboardStore.boardHeight`).
 * - Edge Style: the profile of the plate's outer top edge, the choice in the title row. The flat engine builds it
 *   (`flat/flatPlate/flatPlate.edge`); a sculpted board has no separate plate edge, so the section is not drawn there.
 * The Reset puts the shown controls back to their declared values. The card has no Fine Tune: nothing on it is a
 * hardware fit.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Sliders } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { SliderCard, type SliderCardSlider } from '@/components/common/SliderCard';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { SliderCardSliders } from '@/components/common/SliderCard.sliders';
import { isSculptedEngineBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import {
  resolveSculptedBoardHeightMm,
  SCULPTED_BOARD_HEIGHT_STEP_MM,
  sculptedBoardHeightRange,
} from '@/components/viewport/sculpted/sculptedShell/sculptedShell.height';
import { useWelledLeast } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.reach';
import { RIM_THICKNESS_MAX_MM, RIM_THICKNESS_STEP_MM, resolveRimThicknessMm } from '@/components/viewport/shell/shellRim';
import { PLATE_EDGE_PROFILE_MIN_MM, PLATE_EDGE_PROFILE_MM } from '@/components/viewport/flat/flatPlate';
import { resolveSocketPlateThicknessMm } from '@/data/switchGeometry';
import { SOCKET_VARIANT_OPTIONS } from '@/data/socketVariants';
import { PLATE_Z_OFFSET_RANGE_MM } from '@/stores/keyboardStore/keyboardStore.boardHeight';
import { EDGE_STYLES } from './types';

const CARD_INFO =
  'The plate\'s thickness at its rim and in the socket zone, how high the plate stands, and on a flat board the profile of its outer top edge. Reset puts the shown controls back to their declared values.';

const FLAT_RIM_INFO =
  'How thick the key plate grows around its edge, from the socket zone (no thickening, the default) up to 8 mm. The plate\'s edge rests on the wall at the full thickness, flat underneath; the wall keeps its shape and its height, so the plate and the keys sit higher by the extra and the cavity under the sockets is that much deeper. From 2 mm out of each socket the underside slopes down at 45 degrees to the rim thickness; between close sockets the plate keeps the socket zone. The Plate Rim band grows to at least 2 mm plus the extra so the slope ends before the wall. Each screw head keeps its seat over the wall: its recess is that much deeper.';
const BOARD_HEIGHT_INFO =
  'Raises or lowers the whole key well -- the sockets, the plate, the switches and the keycaps -- by this much from the board design\'s own heights; the keys keep their places relative to each other and the walls and baseplate still reach the desk. The lowest setting is the least height the board needs: the lowest corner of the keys\' keep-out (the switch and its socket) stands on the baseplate (on the floor with the flange on). It is computed from the board\'s own key poses once its plate is built, so it follows the hand and every pose. The default is that least height at the default Cavity Depth, never under 0, on every board. The highest is 200 mm on every board; a height the build cannot make cleanly is built as set, and the bar names what fails.';
const Z_OFFSET_INFO =
  'Fine-tunes the socket collar Z position relative to the board-derived canonical height. Positive values raise the plate; negative values lower it. Use to compensate for non-standard PCB thicknesses or manufacturing tolerance stacks. The baseline Z is computed automatically from the registered board definition.';
const EDGE_STYLE_INFO =
  `The profile of the plate's outer top edge, where the top face meets the outside. Square leaves a 90 degree edge. Fillet rounds it with a ${PLATE_EDGE_PROFILE_MM.toFixed(1)} mm radius; Chamfer bevels it at 45 degrees, ${PLATE_EDGE_PROFILE_MM.toFixed(1)} mm each way. Only the outer top edge changes: the switch openings, the screw holes and their head recesses, and the underside that rests on the wall are left as they are. Where a socket or a screw head sits closer to the edge than that, the profile is made smaller to stay clear of it, and under ${PLATE_EDGE_PROFILE_MIN_MM.toFixed(1)} mm the edge stays square. The exported plate has the same edge.`;

export const PlateGeometryCard: React.FC = () => {
  const { rimThicknessMm, plateZDelta, boardHeightRaiseMm, baseplateThicknessMm, flangeEnabled, sculptedCavityDepthMm, switchType, socketVariant, plateEdgeStyle, useStandardPcb, updateParams } =
    useKeyboardStore(
      useShallow((s) => ({
        rimThicknessMm: s.rimThicknessMm,
        plateZDelta: s.plateZDelta,
        boardHeightRaiseMm: s.boardHeightRaiseMm,
        baseplateThicknessMm: s.baseplateThicknessMm,
        flangeEnabled: s.flangeEnabled,
        sculptedCavityDepthMm: s.sculptedCavityDepthMm,
        switchType: s.switchType,
        socketVariant: s.socketVariant,
        plateEdgeStyle: s.plateEdgeStyle,
        useStandardPcb: s.useStandardPcb,
        updateParams: s.updateParams,
      })),
    );
  const engineBoard = useBoardStore((st) => st.activeBoard);
  const isSculpted = useKeyboardStore((st) => isSculptedEngineBoard(st, engineBoard));
  const sculptedBoardId = useBoardStore((st) => st.activeBoard?.id ?? null);
  const least = useWelledLeast(sculptedBoardId);

  const boardHeight = useMemo(() => {
    if (!isSculpted || sculptedBoardId === null) return null;
    const input = { least, raiseMm: boardHeightRaiseMm, baseplateThicknessMm, flangeEnabled, cavityDepthMm: sculptedCavityDepthMm };
    return { range: sculptedBoardHeightRange(input), valueMm: resolveSculptedBoardHeightMm(input) };
  }, [isSculpted, sculptedBoardId, least, boardHeightRaiseMm, baseplateThicknessMm, flangeEnabled, sculptedCavityDepthMm]);

  const socketPlateThicknessMm = useMemo(() => resolveSocketPlateThicknessMm({ socketVariant, switchType }), [socketVariant, switchType]);
  const socketVariantLabel = useMemo(() => SOCKET_VARIANT_OPTIONS.find((o) => o.id === socketVariant)?.label ?? socketVariant, [socketVariant]);

  // A welled board has no rim: its walls leave the plate's own edge, so the control is the flat engine's alone.
  const rimShown = !isSculpted && !useStandardPcb;

  const rimSlider: SliderCardSlider = {
    id: 'rim', label: 'Rim Thickness', value: resolveRimThicknessMm(rimThicknessMm, socketPlateThicknessMm), min: socketPlateThicknessMm, max: RIM_THICKNESS_MAX_MM,
    step: RIM_THICKNESS_STEP_MM, decimals: 0, declared: socketPlateThicknessMm, info: { title: 'Rim Thickness', content: FLAT_RIM_INFO },
    onChange: (mm) => updateParams({ rimThicknessMm: mm }),
  };

  const heightSlider: SliderCardSlider = isSculpted && boardHeight
    ? {
        id: 'height', label: 'Board Height', value: boardHeight.valueMm, min: boardHeight.range.floorMm, max: boardHeight.range.maxMm, step: SCULPTED_BOARD_HEIGHT_STEP_MM,
        decimals: 0, declared: boardHeight.range.defaultMm, info: { title: 'Board Height', content: BOARD_HEIGHT_INFO },
        onChange: (mm) => updateParams({ boardHeightRaiseMm: mm - boardHeight.range.defaultMm }),
      }
    : {
        id: 'height', label: 'Plate Z Offset', value: plateZDelta, min: PLATE_Z_OFFSET_RANGE_MM.min, max: PLATE_Z_OFFSET_RANGE_MM.max, step: 0.05, decimals: 2,
        declared: INITIAL_KEYBOARD_STATE.plateZDelta, info: { title: 'Plate Z Offset', content: Z_OFFSET_INFO }, onChange: (mm) => updateParams({ plateZDelta: mm }),
      };

  const reset = (): void => {
    const d = INITIAL_KEYBOARD_STATE;
    updateParams({
      // The shown engine's height alone: the other engine's is not on the card.
      ...(isSculpted ? { boardHeightRaiseMm: d.boardHeightRaiseMm } : { plateZDelta: d.plateZDelta }),
      ...(rimShown ? { rimThicknessMm: d.rimThicknessMm } : {}),
      ...(isSculpted ? {} : { plateEdgeStyle: d.plateEdgeStyle }),
    });
  };

  const pickEdgeStyle = (id: string): void => {
    const option = EDGE_STYLES.find((o) => o.id === id);
    if (option) updateParams({ plateEdgeStyle: option.id });
  };

  return (
    <SliderCard title="Plate Geometry & Tolerances" icon={Sliders} info={{ content: CARD_INFO }} colorTheme="sage" onReset={reset}>
      <SliderCardSection title="Plate Thickness" colorTheme="sage">
        {rimShown && <SliderCardSliders sliders={[rimSlider]} colorTheme="sage" />}
        <div className="text-2xs text-wool/60 font-mono">
          Socket zone thickness: {socketPlateThicknessMm.toFixed(2)} mm (follows {socketVariantLabel})
        </div>
      </SliderCardSection>

      <SliderCardSection title="Height" colorTheme="sage">
        <SliderCardSliders sliders={[heightSlider]} colorTheme="sage" />
      </SliderCardSection>

      {!isSculpted && (
        <SliderCardSection
          title="Edge Style"
          info={EDGE_STYLE_INFO}
          choice={{ options: EDGE_STYLES, value: plateEdgeStyle, onSelect: pickEdgeStyle }}
          colorTheme="sage"
        />
      )}
    </SliderCard>
  );
};
