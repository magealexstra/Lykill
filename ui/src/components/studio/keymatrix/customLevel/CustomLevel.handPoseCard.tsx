/**
 * The Hand Pose card of the Flat level's Board view, on the shared slider card (`common/SliderCard`): an optional set,
 * off by default, that lets the hand pose the open flat board (`flatHandPose`, a project setting, never the board file's).
 * The header's switch turns it on; off, the card is its header alone and the board stands as its file draws it. On, the
 * hand staggers its columns in plan and ladders its thumb cluster off the file's own placement by hand size, and the
 * hand size presets show in the card. The Stagger Disparity that sets how much is the Edit menu's Ergonomics
 * card's (`ergonomicsCard/ErgonomicsCard.tsx`), which shows for a flat board while this is on. Reset switches it off;
 * the hand size is the user's and stays.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Hand } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { SliderCard } from '@/components/common/SliderCard';
import { HandSizePresetButtons } from '@/components/studio/ergonomics/HandPresetsSection';

const HAND_POSE_INFO = 'Lets your hand pose this flat board. Off (the default), the board stays exactly as its file draws it. On, the columns are staggered in plan from your hand\'s finger lengths, and the thumb cluster starts from where the file puts it, clear of the finger keys, then steps back and slides toward the middle of your hand by hand size: Small the least, Large the most. Stagger Disparity, in the Edit menu\'s Ergonomics card, sets how much. Nothing is raised or tilted: a flat board stays flat, and the board file is never changed.';

export const HandPoseCard: React.FC = () => {
  const on = useKeyboardStore((s) => s.flatHandPose);
  const updateParams = useKeyboardStore((s) => s.updateParams);
  const declared = INITIAL_KEYBOARD_STATE.flatHandPose;

  return (
    <SliderCard
      title="Hand Pose"
      icon={Hand}
      info={{ content: HAND_POSE_INFO }}
      colorTheme="amethyst"
      activate={{ on, onChange: (next) => updateParams({ flatHandPose: next }) }}
      lead={<HandSizePresetButtons />}
      onReset={() => updateParams({ flatHandPose: declared })}
      resetDisabled={on === declared}
    />
  );
};
