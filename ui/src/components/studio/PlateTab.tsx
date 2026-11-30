/**
 * Switch Plate & Wrist Rest Studio Tab: the subtab bar ([ Switch Plate ] and [ Wrist Rest ]) and the subtab
 * shown; each subtab's cards are listed in its own file. While a craft is open the tab shows the craft's cards
 * (`craft/CraftStageCards.tsx`) instead.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure ASCII.
 */

import React, { useState } from 'react';
import { PlateSubtabNav, PlateStudioSubtab } from './plate/PlateSubtabNav';
import { SwitchPlateSubtab } from './plate/SwitchPlateSubtab';
import { WristRestSubtab } from './plate/WristRestSubtab';
import { StudioCardColumn } from './studioCards';
import { useCraftStore } from '@/stores/craftStore';
import { CraftPlateCards } from './craft/CraftPlateCards';

export const PlateTab: React.FC = () => {
  const craftOpen = useCraftStore((s) => s.open !== null);
  return craftOpen ? <CraftPlateCards /> : <KeyboardPlateTab />;
};

const KeyboardPlateTab: React.FC = () => {
  const [activeSubtab, setActiveSubtab] = useState<PlateStudioSubtab>('plate');

  return (
    <StudioCardColumn>
      {/* Subtab Nav bar */}
      <PlateSubtabNav
        activeSubtab={activeSubtab}
        onSelectSubtab={setActiveSubtab}
      />

      {/* Subtab Views */}
      {activeSubtab === 'plate' && <SwitchPlateSubtab />}
      {activeSubtab === 'wrist_rest' && <WristRestSubtab />}
    </StudioCardColumn>
  );
};
