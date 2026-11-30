/**
 * WallsDimensionsCard -- the Walls tab's Perimeter Dimensions & Bezel Geometry card, one card on the shared slider card
 * (`common/SliderCard`) whose features are titled sections, each open (none is optional). A feature the board's engine
 * has no use for is not drawn:
 * - Wall Shape. A sculpted board: Wall Thickness, Departure Disparity (drawn without a number), Shoulder Radius and Glide. A flat half: Draft Angle.
 * - Smoothing. A sculpted board only: Wall Smoothing and Floor Smoothing.
 * - Cavity Depth. A sculpted board: the floor raise under the lowest key well, floored by the keys' boxes at the current
 *   Board Height. A flat half: the under-PCB clearance, floored by its stack (`underPcbClearanceMinFor`, the parts on
 *   the PCB's underside included; the store clamps to the same number).
 * The Reset returns the shown engine's sliders to their declared values: the sculpted defaults, or on a flat half the
 * opening Draft Angle and the Cavity Depth at its floor (a new board opens there). The card has no hardware fit, so no
 * Fine Tune.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Sliders } from 'lucide-react';
import { selectIsPcbRendered, useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { SliderCard } from '@/components/common/SliderCard';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { SliderCardSliders, type SliderCardSlider } from '@/components/common/SliderCard.sliders';
import { isSculptedEngineBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import { resolveSculptedBoardHeightMm, sculptedCavityDepthFloorMm } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.height';
import { useWelledLeast } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.reach';
import { underPcbClearanceMaxFor, underPcbClearanceMinFor } from '@/components/viewport/flat/flatEdits/flatEdits.caseStack';
import { partsUnderPcbOf } from '@/components/viewport/flat/flatEdits/flatEdits.partsUnderPcb';
import {
  DEFAULT_SCULPTED_EDITS_STORE_FIELDS,
  SCULPTED_CAVITY_DEPTH_RANGE_MM,
  SCULPTED_DEPARTURE_DISPARITY_RANGE,
  SCULPTED_FLOOR_SMOOTHING_RANGE_MM,
  SCULPTED_GLIDE_RANGE_DEG,
  SCULPTED_SHOULDER_RADIUS_RANGE_MM,
  SCULPTED_THICKNESS_RANGE_MM,
  SCULPTED_WALL_SMOOTHING_RANGE_PASSES,
} from '@/components/viewport/sculpted/sculptedEdits';

const CARD_INFO =
  'The shape and height of the walls. A welled board: the wall\'s thickness, the round where it leaves the key plate, ' +
  'its lean, how smooth it is, and how tall it stands. A flat half: its draft and the space under the PCB. Reset ' +
  'returns the card to its declared values.';
const SHOULDER_INFO =
  'The radius of the round the wall turns through as it leaves the edge of the key plate. A larger radius makes a broader, softer shoulder and carries the wall further out before it heads down; a smaller one makes a tighter corner.';
const DEPARTURE_DISPARITY_INFO =
  'Where the plate\'s top slopes at the wall, up or down, the wall\'s round would leave along that slope. This scales it toward level: at 0 the round leaves along the surface as it is; at 100 it leaves level with the desk at the rim\'s edge; in between, that share of the slope. Pulling both ways evens out a notch where the slope swings from one side to the other (a thumb block beside a column). The rim\'s width never moves with it.';
const GLIDE_INFO =
  'How far off plumb the straight run from the shoulder down to the floor leans outward. 0 drops the wall straight down below the round; higher angles flare the foot further out from the plate.';
const WALL_SMOOTHING_INFO =
  'How many passes the wall surface is relaxed toward one smooth skin between the plate edge and the floor. More passes even out the ripples between neighbouring columns; 0 leaves the wall as built.';
const FLOOR_SMOOTHING_INFO =
  'The radius the outline of the floor is closed with, where the wall meets the baseplate. It rounds every inside corner of that outline and fills every dip narrower than twice the radius, so a larger value bridges a gap such as the one between the thumb cluster and the matrix and the wall continues its arc across it instead of tucking under the board; 0 leaves the outline as it falls.';
const SCULPTED_CAVITY_INFO =
  'The clear space under the lowest key well down to the baseplate\'s top face (the floor, with the flange on). More makes the walls taller. Its minimum stands every switch\'s keep-out box on the baseplate at the current Board Height.';
const FLAT_CAVITY_INFO =
  'The space under the PCB, down to the baseplate (on a handwired board, the space under the switch sockets). It sets how tall the walls are. Its minimum stands each switch\'s keep-out box on the baseplate (with a PCB the box reaches through it), holds every part mounted under the PCB by its own box, and fits the screw bosses and the standoff column under the plate (with a PCB, the baseplate bosses and their caps stand wholly under the PCB, so the minimum is tall). A new board opens there; any height above it is yours, up to 20 mm over the minimum, in 1 mm steps. A longer screw raises the minimum. Where a screw boss would still come near a switch\'s keep-out box, that half\'s walls rise for it.';

export const WallsDimensionsCard: React.FC = () => {
  const s = useKeyboardStore(
    useShallow((st) => ({
      draftAngle: st.draftAngle,
      flangeEnabled: st.flangeEnabled,
      sculptedWallThicknessMm: st.sculptedWallThicknessMm,
      sculptedShoulderRadiusMm: st.sculptedShoulderRadiusMm,
      sculptedGlideDeg: st.sculptedGlideDeg,
      sculptedDepartureDisparity: st.sculptedDepartureDisparity,
      sculptedWallSmoothingPasses: st.sculptedWallSmoothingPasses,
      sculptedFloorSmoothingMm: st.sculptedFloorSmoothingMm,
      sculptedCavityDepthMm: st.sculptedCavityDepthMm,
      underPcbClearanceMm: st.underPcbClearanceMm,
      setUnderPcbClearanceMm: st.setUnderPcbClearanceMm,
      boardHeightRaiseMm: st.boardHeightRaiseMm,
      baseplateThicknessMm: st.baseplateThicknessMm,
      updateParams: st.updateParams,
    })),
  );

  // A board is on the sculpted engine or a flat half; the wall sliders are the engine's.
  const engineBoard = useBoardStore((st) => st.activeBoard);
  const isSculpted = useKeyboardStore((st) => isSculptedEngineBoard(st, engineBoard));
  const isPcbRendered = useKeyboardStore(selectIsPcbRendered);
  const clearanceMinMm = useKeyboardStore((st) => underPcbClearanceMinFor({
    ...st, baseplateFastenerMode: st.fastenerMode, hasPcb: isPcbRendered, partsUnderPcb: partsUnderPcbOf(engineBoard, st),
  }));
  const least = useWelledLeast(engineBoard?.id);
  const sculptedCavityFloorMm = useMemo(() => {
    if (!isSculpted || !engineBoard) return SCULPTED_CAVITY_DEPTH_RANGE_MM.min;
    const boardHeightMm = resolveSculptedBoardHeightMm({
      least, raiseMm: s.boardHeightRaiseMm, baseplateThicknessMm: s.baseplateThicknessMm, flangeEnabled: s.flangeEnabled, cavityDepthMm: s.sculptedCavityDepthMm,
    });
    return sculptedCavityDepthFloorMm({ least, boardHeightMm, baseplateThicknessMm: s.baseplateThicknessMm, flangeEnabled: s.flangeEnabled });
  }, [isSculpted, engineBoard, least, s.boardHeightRaiseMm, s.baseplateThicknessMm, s.flangeEnabled, s.sculptedCavityDepthMm]);

  const d = DEFAULT_SCULPTED_EDITS_STORE_FIELDS;
  const slider = (
    id: string, label: string, value: number, range: { min: number; max: number; step: number }, declared: number, write: (v: number) => void,
    unit: string, info?: string, decimals = 0,
  ): SliderCardSlider => ({
    id, label, value, ...range, unit, decimals, declared, info: info ? { title: label, content: info } : undefined, onChange: write,
  });

  const reset = (): void => {
    if (isSculpted) {
      s.updateParams({
        sculptedWallThicknessMm: d.sculptedWallThicknessMm, sculptedShoulderRadiusMm: d.sculptedShoulderRadiusMm,
        sculptedGlideDeg: d.sculptedGlideDeg, sculptedDepartureDisparity: d.sculptedDepartureDisparity, sculptedWallSmoothingPasses: d.sculptedWallSmoothingPasses,
        sculptedFloorSmoothingMm: d.sculptedFloorSmoothingMm, sculptedCavityDepthMm: d.sculptedCavityDepthMm,
      });
      return;
    }
    s.updateParams({ draftAngle: INITIAL_KEYBOARD_STATE.draftAngle });
    s.setUnderPcbClearanceMm(clearanceMinMm);
  };

  const sculptedCavity = slider(
    'cavity-depth', 'Cavity Depth', s.sculptedCavityDepthMm,
    { min: sculptedCavityFloorMm, max: Math.max(SCULPTED_CAVITY_DEPTH_RANGE_MM.max, sculptedCavityFloorMm + 20), step: SCULPTED_CAVITY_DEPTH_RANGE_MM.step },
    d.sculptedCavityDepthMm, (v) => s.updateParams({ sculptedCavityDepthMm: v }), 'mm', SCULPTED_CAVITY_INFO,
  );
  const flatCavity = slider(
    'cavity-depth', 'Cavity Depth', s.underPcbClearanceMm,
    { min: clearanceMinMm, max: underPcbClearanceMaxFor(clearanceMinMm), step: 1 },
    clearanceMinMm, (v) => s.setUnderPcbClearanceMm(v), 'mm', FLAT_CAVITY_INFO,
  );

  return (
    <SliderCard title="Perimeter Dimensions & Bezel Geometry" icon={Sliders} info={{ content: CARD_INFO }} colorTheme="sage" onReset={reset}>
      <SliderCardSection title="Wall Shape" colorTheme="sage">
        <SliderCardSliders
          colorTheme="sage"
          sliders={isSculpted ? [
            slider('wall-thickness', 'Wall Thickness', s.sculptedWallThicknessMm, SCULPTED_THICKNESS_RANGE_MM, d.sculptedWallThicknessMm, (v) => s.updateParams({ sculptedWallThicknessMm: v }), 'mm'),
            slider('departure-disparity', 'Departure Disparity', s.sculptedDepartureDisparity, SCULPTED_DEPARTURE_DISPARITY_RANGE, d.sculptedDepartureDisparity, (v) => s.updateParams({ sculptedDepartureDisparity: Math.round(v) }), '%', DEPARTURE_DISPARITY_INFO),
            slider('shoulder-radius', 'Shoulder Radius', s.sculptedShoulderRadiusMm, SCULPTED_SHOULDER_RADIUS_RANGE_MM, d.sculptedShoulderRadiusMm, (v) => s.updateParams({ sculptedShoulderRadiusMm: v }), 'mm', SHOULDER_INFO),
            slider('glide', 'Glide', s.sculptedGlideDeg, SCULPTED_GLIDE_RANGE_DEG, d.sculptedGlideDeg, (v) => s.updateParams({ sculptedGlideDeg: Math.round(v) }), 'deg', GLIDE_INFO),
          ] : [
            slider('draft-angle', 'Draft Angle', s.draftAngle, { min: 0, max: 15, step: 0.5 }, INITIAL_KEYBOARD_STATE.draftAngle, (v) => s.updateParams({ draftAngle: v }), 'deg', undefined, 1),
          ]}
        />
      </SliderCardSection>
      {isSculpted && (
        <SliderCardSection title="Smoothing" colorTheme="sage">
          <SliderCardSliders
            colorTheme="sage"
            sliders={[
              slider('wall-smoothing', 'Wall Smoothing', s.sculptedWallSmoothingPasses, SCULPTED_WALL_SMOOTHING_RANGE_PASSES, d.sculptedWallSmoothingPasses, (v) => s.updateParams({ sculptedWallSmoothingPasses: Math.round(v) }), 'passes', WALL_SMOOTHING_INFO),
              slider('floor-smoothing', 'Floor Smoothing', s.sculptedFloorSmoothingMm, SCULPTED_FLOOR_SMOOTHING_RANGE_MM, d.sculptedFloorSmoothingMm, (v) => s.updateParams({ sculptedFloorSmoothingMm: Math.round(v) }), 'mm', FLOOR_SMOOTHING_INFO),
            ]}
          />
        </SliderCardSection>
      )}
      <SliderCardSection title="Height" colorTheme="sage">
        <SliderCardSliders colorTheme="sage" sliders={[isSculpted ? sculptedCavity : flatCavity]} />
      </SliderCardSection>
    </SliderCard>
  );
};
