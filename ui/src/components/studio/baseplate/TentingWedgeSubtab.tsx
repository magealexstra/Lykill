/**
 * TentingWedgeSubtab -- the Base tab's Tenting Wedge card: an optional set on the shared slider card
 * (`common/SliderCard`), the wedge's Activate switch in the header and, with it on, its two angles and its floor.
 *
 * The wedge a tented flat half stands on is a ring under the case's bottom outline with a lip round it, the middle
 * open (`viewport/enclosure/tentBody`). Its one number of its own is the Wedge Floor, the ring's thickness at its
 * thinnest point: the slider's floor rises with the tallest leg under either half (`tentRingFloorMm`), so a longer-
 * legged board gets a taller wedge and every leg clears the desk. The switch is the wedge's layer (`showTentingWedge`,
 * the HUD's Tenting chip too); turning it on with both angles at 0 sets the tent to 10 deg so the wedge has a turn to
 * stand at. The two angles are the shared tenting pair (`common/TentTiltSliders`): Tent (`tentingAngle`) and Tilt
 * (`tiltAngle`), signed, the ring's top the plane they turn the half to, both declared at 0. The card is a built body,
 * sage, and the two angles are the board's posture, system cobalt (Mage 2026-10-23), in a group of their own above the Wedge
 * Floor. Off, the card is its header alone: title, Reset and the switch. With it on, its Fine Tune section's info says the Export tab sets the bumpon cut of the ring's pads. The On / Off writes are the `.switch` file's, the dev channel's too.
 *
 * Strictly zero emojis. 100% pure 7-bit ASCII. Strict TypeScript.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Compass } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { TENT_RING_FLOOR_RANGE_MM, tentRingFloorMm } from '@/components/viewport/enclosure/tentBody';
import { SliderCard, type SliderCardSlider } from '@/components/common/SliderCard';
import { SliderCardFineTune } from '@/components/common/SliderCard.fineTune';
import { SliderCardSliders } from '@/components/common/SliderCard.sliders';
import { TentTiltSliders } from '@/components/common/TentTiltSliders';
import { TentingWedgeTexture } from './TentingWedgeTexture';
import { tentingWedgeSwitchWrites } from './TentingWedgeSubtab.switch';

const WEDGE_INFO =
  'The stand a tented flat half sits in: a ring under the case\'s bottom outline, 4 mm wide (2 mm under the wall\'s ' +
  'foot, 2 mm outside it), its top the plane Tent and Tilt turn the case to and its bottom flat, with a lip ' +
  '2 mm tall on its outer edge, 0.3 mm clear of the wall, that holds the case against sliding. The middle is open: ' +
  'the bumpons and legs hang inside the ring, the Wedge Floor keeping the ring thick enough under its lowest point for ' +
  'them to clear the desk. Four or five round pads stand inside the ring\'s wall, hidden from outside and flush with its ' +
  'bottom, each with a bumpon pocket (sized on the Export tab) whose bumpon meets the desk. It prints flat on its ' +
  'bottom, as its own file in the export. The switch shows the wedge under each ' +
  'half; turning it on with Tent and Tilt both at 0 sets Tent to 10 deg. Reset ' +
  'returns the card to its declared values.';
const WEDGE_FINE_TUNE = 'The bumpon cut of the pads inside the ring is set on the Export tab, under Adjust Hardware Tolerance.';
const FLOOR_INFO =
  'The ring\'s thickness at its thinnest point, where the turned top comes nearest the desk. Its floor is 2 mm, or the ' +
  'tallest leg under the board and 1 mm, so every leg hangs 1 mm clear of the ring\'s bottom.';

export const TentingWedgeSubtab: React.FC = () => {
  const { showTentingWedge, tentingAngle, tiltAngle, wedgeFloorMm, updateParams } = useKeyboardStore(
    useShallow((s) => ({
      showTentingWedge: s.showTentingWedge,
      tentingAngle: s.tentingAngle,
      tiltAngle: s.tiltAngle,
      wedgeFloorMm: s.wedgeFloorMm,
      updateParams: s.updateParams,
    })),
  );
  // The floor the legs set, the taller of the two halves' (one wedge number for the board).
  const feetLeft = useGeometryStore((g) => g.feetLeft);
  const feetRight = useGeometryStore((g) => g.feetRight);
  const floorMm = Math.max(tentRingFloorMm(TENT_RING_FLOOR_RANGE_MM.min, feetLeft), tentRingFloorMm(TENT_RING_FLOOR_RANGE_MM.min, feetRight));

  const setOn = (on: boolean): void => {
    const writes = tentingWedgeSwitchWrites(on, { showTentingWedge, tentingAngle, tiltAngle });
    if (writes) updateParams(writes);
  };

  const reset = (): void => {
    const d = INITIAL_KEYBOARD_STATE;
    updateParams({ showTentingWedge: d.showTentingWedge, tentingAngle: d.tentingAngle, tiltAngle: d.tiltAngle, wedgeFloorMm: d.wedgeFloorMm });
  };

  const wedgeFloor: SliderCardSlider = {
    id: 'tenting-floor', label: 'Wedge Floor', value: Math.max(wedgeFloorMm, floorMm), min: floorMm, max: Math.max(TENT_RING_FLOOR_RANGE_MM.max, floorMm),
    step: 1, unit: 'mm', decimals: 0, declared: floorMm, info: { title: 'Wedge Floor', content: FLOOR_INFO }, onChange: (mm) => updateParams({ wedgeFloorMm: mm }),
  };

  return (
    <div className="space-y-2 text-xs">
      <SliderCard
        title="Tenting Wedge"
        icon={Compass}
        info={{ content: WEDGE_INFO }}
        colorTheme="sage"
        activate={{ on: showTentingWedge, onChange: setOn }}
        onReset={reset}
      >
        <TentTiltSliders
          tentDeg={tentingAngle}
          tiltDeg={tiltAngle}
          onTentChange={(deg) => updateParams({ tentingAngle: deg })}
          onTiltChange={(deg) => updateParams({ tiltAngle: deg })}
          declared={{ tentDeg: INITIAL_KEYBOARD_STATE.tentingAngle, tiltDeg: INITIAL_KEYBOARD_STATE.tiltAngle }}
          colorTheme="cobalt"
        />
        <SliderCardSliders sliders={[wedgeFloor]} colorTheme="sage" />
        <SliderCardFineTune colorTheme="glacier" note={WEDGE_FINE_TUNE} />
      </SliderCard>
      <TentingWedgeTexture />
    </div>
  );
};
