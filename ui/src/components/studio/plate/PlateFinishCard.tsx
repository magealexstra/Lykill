/**
 * PlateFinishCard -- the Plate tab's Material and Finish card: the texture of the plate on the shared card
 * (`common/MaterialFinishCard`). On a welled board the plate and the walls are one body in this texture. The Reset puts
 * the texture back to a new board's.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { MaterialFinishCard } from '@/components/common/MaterialFinishCard';

const PLATE_DETAIL = 'On a welled board the plate and the walls are one body, so this texture covers both.';

export const PlateFinishCard: React.FC = () => {
  const plateMaterial = useKeyboardStore((s) => s.plateMaterial);
  const updateParams = useKeyboardStore((s) => s.updateParams);

  return (
    <MaterialFinishCard
      value={plateMaterial}
      onPick={(id) => updateParams({ plateMaterial: id })}
      detail={PLATE_DETAIL}
      onReset={() => updateParams({ plateMaterial: INITIAL_KEYBOARD_STATE.plateMaterial })}
    />
  );
};
