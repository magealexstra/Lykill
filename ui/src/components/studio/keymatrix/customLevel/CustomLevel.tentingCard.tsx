/**
 * The Tenting card, mounted in two places: the Welled level's Board view and under the Edit menu's Ergonomics card
 * (`ergonomicsCard/ErgonomicsCard.tsx`). The welled hand's Tent and Tilt on the shared slider card
 * (`common/SliderCard`) with the shared pair (`common/TentTiltSliders`), in the system cobalt: tenting is the board's
 * posture on the desk, not the hand's (amethyst is the hand's). Not optional on a welled board: no Activate, and no
 * Fine Tune (the turn has no hardware fit). The pair writes
 * `ergonomicsTentingDeg` and `ergonomicsTiltDeg`; the declared tent is `ERGONOMICS_TENT_RANGE`'s, the declared tilt 0,
 * and Reset returns both to them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Compass } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { SliderCard } from '@/components/common/SliderCard';
import { TentTiltSliders } from '@/components/common/TentTiltSliders';
import { ERGONOMICS_TENT_RANGE } from '@/components/viewport/boardWellPose/boardWellPose.tent';

const TENTING_INFO =
  'Turns the whole hand -- the finger matrix and the thumb cluster together, as one piece -- about its middle finger ' +
  'home key: Tent about the hand\'s long axis, then Tilt about its short axis. It is the last step of the pose: every ' +
  'fit rule runs before it, and the case is shaped round the turned keys. The declared Tent is 12 deg, the declared ' +
  'Tilt 0; Reset returns both. ' +
  'Separate from the tenting wedge, which lifts a flat or PCB board from underneath; a board with a stored pose (the ' +
  'dactyls) keeps its own tent.';

export const TentingCard: React.FC = () => {
  const { tentDeg, tiltDeg, updateParams } = useKeyboardStore(
    useShallow((s) => ({
      tentDeg: s.ergonomicsTentingDeg,
      tiltDeg: s.ergonomicsTiltDeg,
      updateParams: s.updateParams,
    })),
  );
  const declared = { tentDeg: ERGONOMICS_TENT_RANGE.defaultDeg, tiltDeg: INITIAL_KEYBOARD_STATE.ergonomicsTiltDeg };

  return (
    <SliderCard
      title="Tenting"
      icon={Compass}
      info={{ content: TENTING_INFO }}
      colorTheme="cobalt"
      onReset={() => updateParams({ ergonomicsTentingDeg: declared.tentDeg, ergonomicsTiltDeg: declared.tiltDeg })}
      resetDisabled={tentDeg === declared.tentDeg && tiltDeg === declared.tiltDeg}
    >
      <TentTiltSliders
        tentDeg={tentDeg}
        tiltDeg={tiltDeg}
        onTentChange={(deg) => updateParams({ ergonomicsTentingDeg: deg })}
        onTiltChange={(deg) => updateParams({ ergonomicsTiltDeg: deg })}
        declared={declared}
        colorTheme="cobalt"
      />
    </SliderCard>
  );
};
