/**
 * EditWristRestPose -- the selected wrist rest's pose as figures, on the shared slider card (`common/SliderCard`) in the
 * Edit menu: the turn about the middle of the rest's back edge and the two offsets, each a slider with its ticker to type
 * in. The pose is the board's one, as the left half has it; the right half's rest takes it mirrored. Reset puts the
 * field back to unset, no pose: the rest where the case puts it. A write is one undo step, as the gizmo's drag is.
 * Shown only while a rest is selected.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Hand } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { SliderCard, type SliderCardSlider } from '@/components/common/SliderCard';
import type { WristRestPose } from '@/types/keyboardTypes.wristRest';
import { WRIST_REST_NO_POSE } from '@/components/viewport/CaseMeshRenderer/WristRestPlan';

const CARD_INFO = 'Where the selected wrist rest stands: one pose for the board, as the left half has it; the right half\'s rest takes it mirrored, so the two move together. Drag the rest with the Move and Rotate tools, or type the figures here. Reset puts the rest back where the case puts it.';
const ANGLE_INFO = 'The turn of the rest about the middle of its back edge, in degrees, counter-clockwise seen from above on the left half. The right half turns the opposite way.';
const X_INFO = 'How far the rest slides along the case\'s front, in mm. Positive is along the left half\'s +X; the right half slides the opposite way. The back edge follows the case wherever the rest stands.';
const Y_INFO = 'How far the rest is moved toward the user, in mm. Negative moves it back toward the case: a rest pushed too far into the case fails to build, is drawn in the fault colour and is named in the collisions bar.';

export const EditWristRestPose: React.FC = () => {
  const selected = useKeyboardStore((s) => s.selectedWristRest);
  const stored = useKeyboardStore((s) => s.wristRestPose);
  const setPose = useKeyboardStore((s) => s.setWristRestPose);
  if (!selected) return null;
  const pose = stored ?? WRIST_REST_NO_POSE;
  const write = (change: Partial<WristRestPose>): void => setPose({ ...pose, ...change });
  const sliders: SliderCardSlider[] = [
    {
      id: 'angle', label: 'Turn', value: pose.angleDeg, min: -180, max: 180, step: 0.5, unit: 'deg', decimals: 1, declared: 0, fillOrigin: 'center',
      info: { title: 'Turn', content: ANGLE_INFO }, onChange: (deg) => write({ angleDeg: deg }),
    },
    {
      id: 'offset-x', label: 'Slide Along Front', value: pose.offsetXMm, min: -200, max: 200, step: 0.5, decimals: 1, declared: 0, fillOrigin: 'center',
      info: { title: 'Slide Along Front', content: X_INFO }, onChange: (mm) => write({ offsetXMm: mm }),
    },
    {
      id: 'offset-y', label: 'Toward User', value: pose.offsetYMm, min: -200, max: 200, step: 0.5, decimals: 1, declared: 0, fillOrigin: 'center',
      info: { title: 'Toward User', content: Y_INFO }, onChange: (mm) => write({ offsetYMm: mm }),
    },
  ];
  return (
    <SliderCard
      title="Wrist Rest Pose"
      icon={Hand}
      info={{ content: CARD_INFO }}
      colorTheme="aurora"
      sliders={sliders}
      onReset={() => setPose(null)}
      resetDisabled={stored === undefined}
    />
  );
};
