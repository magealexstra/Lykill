/**
 * WallsFinishCard -- the Walls tab's Material and Finish card: the texture of a flat half's walls on the shared card
 * (`common/MaterialFinishCard`). In the well the faceplate and the walls are one body in the Plate tab's material, so
 * with both halves welled the card does not apply and is not drawn. The Reset puts the texture back to a new board's.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { MaterialFinishCard } from '@/components/common/MaterialFinishCard';
import { useIsSculptedEngineHalf } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.halfEngine';

const WALLS_DETAIL =
  'This is the texture of a flat half\'s walls. In the well the faceplate\'s texture (the Plate tab) drives the whole body, walls included, so the card is shown only while a half is flat.';

export const WallsFinishCard: React.FC = () => {
  const caseMaterial = useKeyboardStore((s) => s.caseMaterial);
  const updateParams = useKeyboardStore((s) => s.updateParams);
  const leftSculptedHalf = useIsSculptedEngineHalf('left');
  const rightSculptedHalf = useIsSculptedEngineHalf('right');
  if (leftSculptedHalf && rightSculptedHalf) return null;

  return (
    <MaterialFinishCard
      value={caseMaterial}
      onPick={(id) => updateParams({ caseMaterial: id })}
      detail={WALLS_DETAIL}
      onReset={() => updateParams({ caseMaterial: INITIAL_KEYBOARD_STATE.caseMaterial })}
    />
  );
};
