/**
 * The Plate tab's Switch Plate subtab: one card per card type, in this order:
 * - The plate's outline (`BorderSculptingCard`, target faceplate; flat boards only)
 * - The faceplate's Attachment card (`attachment/AttachmentCard.tsx`, flat boards only: a welled board's plate is the
 *   case top and its screws are the Base tab's)
 * - Plate Geometry & Tolerances (`PlateGeometryCard.tsx`): the rim thickness, the height, the edge style
 * - Square the Top (`SquareTopCard.tsx`): a welled board's far-side bar
 * - Material and Finish (`PlateFinishCard.tsx`): the plate's texture
 * A card that cannot apply to the shown board is not drawn.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { isSculptedEngineBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import { BorderSculptingCard } from '../BorderSculptingCard';
import { AttachmentCard } from '../attachment/AttachmentCard';
import { PlateGeometryCard } from './PlateGeometryCard';
import { SquareTopCard } from './SquareTopCard';
import { PlateFinishCard } from './PlateFinishCard';

export const SwitchPlateSubtab: React.FC = () => {
  const engineBoard = useBoardStore((st) => st.activeBoard);
  const isSculpted = useKeyboardStore((st) => isSculptedEngineBoard(st, engineBoard));

  return (
    <div className="space-y-2.5">
      <BorderSculptingCard target="faceplate" />
      {!isSculpted && <AttachmentCard placement="plate" />}
      <PlateGeometryCard />
      <SquareTopCard />
      <PlateFinishCard />
    </div>
  );
};
