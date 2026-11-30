/**
 * TentTiltSliders -- the two tenting sliders every tenting card shows, Tent and Tilt, with their labels, range, signs
 * and info texts, in one group box (`SliderCard.sliders.tsx`).
 *
 * TENT is the turn about the half's long axis: positive raises the thumb side, negative the pinky side. TILT is the
 * turn about the half's short axis: positive raises the far edge, negative the near edge. Both are centre-point
 * sliders over `TENT_TILT_RANGE_DEG`, 0 in the middle, so a number means one pose wherever it is set. The caller owns
 * the two values, their writes and their declared values (the track's marker, the value a drag snaps to, what its
 * card's Reset returns); the card's own sliders, if any, follow the pair in the same box.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import type { SliderColorTheme } from './ParamSliderWidget';
import { SliderCardSliders, type SliderCardSlider } from './SliderCard.sliders';

/** Both sliders' reach, degrees. */
export const TENT_TILT_RANGE_DEG = { min: -30, max: 30 } as const;

const TENT_INFO =
  'The turn about the half\'s long axis. Positive raises the thumb side, negative the pinky side; 0 is flat.';
const TILT_INFO =
  'The turn about the half\'s short axis. Positive raises the far edge, negative the near edge; 0 is level.';

interface TentTiltSlidersProps {
  tentDeg: number;
  tiltDeg: number;
  onTentChange: (deg: number) => void;
  onTiltChange: (deg: number) => void;
  /** The declared tent and tilt, degrees. */
  declared: { tentDeg: number; tiltDeg: number };
  colorTheme: SliderColorTheme;
  /** The card's own sliders, drawn under the pair in the same box. */
  more?: readonly SliderCardSlider[];
}

export const TentTiltSliders: React.FC<TentTiltSlidersProps> = ({
  tentDeg, tiltDeg, onTentChange, onTiltChange, declared, colorTheme, more = [],
}) => {
  const angle = (id: string, label: string, value: number, declaredDeg: number, content: string, onChange: (deg: number) => void): SliderCardSlider => ({
    id, label, value, min: TENT_TILT_RANGE_DEG.min, max: TENT_TILT_RANGE_DEG.max, step: 1, unit: 'deg', decimals: 1,
    declared: declaredDeg, fillOrigin: 'center', info: { title: label, content }, onChange,
  });
  const sliders: SliderCardSlider[] = [
    angle('tent', 'Tent', tentDeg, declared.tentDeg, TENT_INFO, onTentChange),
    angle('tilt', 'Tilt', tiltDeg, declared.tiltDeg, TILT_INFO, onTiltChange),
    ...more,
  ];
  return <SliderCardSliders sliders={sliders} colorTheme={colorTheme} />;
};
