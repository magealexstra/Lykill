/**
 * Baseplate Subtab Component.
 *
 * The Base tab's baseplate subtab, one card per card type, in this order. The cards that group several kinds of thing
 * (Dimensions, Attachment, Desk Interaction) are system cobalt and the Material and Finish card is cobalt; each section
 * inside wears what it is: the baseplate and the legs sage (solids), the screws and bumpons glacier (hardware), the
 * placed bumpons, the viewport dots and the screw positions aurora (the user's own):
 * - The Dimensions card (`BorderSculptingCard`, `wall_bottom`): the baseplate's thickness and the footprint's handles
 * - The baseplate's Attachment card (`attachment/AttachmentCard.tsx`): its fastener, screw or magnet, the count of
 *   fasteners, the PCB Mount and the screw positioning; on a welled board every case screw
 * - The Desk Interaction card (`BaseplateSubtab.desk.tsx`): the bumpons, the placed bumpons, the legs, the mount leg,
 *   the tripod mount and the mounting flange, each a titled section of the one card
 * - The Material and Finish card (`common/MaterialFinishCard`): the baseplate's texture, last
 *
 * Strictly zero emojis. 100% pure 7-bit ASCII. Strict TypeScript.
 */

import React from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { BorderSculptingCard } from '../BorderSculptingCard';
import { AttachmentCard } from '../attachment/AttachmentCard';
import { DeskInteractionCard } from './BaseplateSubtab.desk';
import { MaterialFinishCard } from '@/components/common/MaterialFinishCard';

export const BaseplateSubtab: React.FC = () => {
  const baseplateMaterial = useKeyboardStore((s) => s.baseplateMaterial);
  const updateParams = useKeyboardStore((s) => s.updateParams);

  return (
    <div className="space-y-2 text-xs">
      {/* The baseplate's thickness and the wall's bottom footprint. */}
      <BorderSculptingCard target="wall_bottom" />

      {/* Desk Interaction: every way the board meets the desk, chosen before how the baseplate is held. */}
      <DeskInteractionCard />

      {/* How the baseplate is held to the case. */}
      <AttachmentCard placement="base" />

      {/* The baseplate's texture. */}
      <MaterialFinishCard
        value={baseplateMaterial}
        onPick={(id) => updateParams({ baseplateMaterial: id })}
        onReset={() => updateParams({ baseplateMaterial: INITIAL_KEYBOARD_STATE.baseplateMaterial })}
      />
    </div>
  );
};
