/**
 * Removable Bottom Baseplate, Hardware Standoffs, & Tenting Wedge Studio Tab.
 *
 * - Subtab Navigation Bar (Baseplate | Tenting Wedge with sage tokens) on a flat half; on a welled half the wedge
 *   means nothing, so the bar is not drawn and the Baseplate subtab stands alone
 * - Subtab 1: Baseplate (visibility, thickness, fasteners, standoffs, bumpons, MCU bay, tripod, cavity)
 * - Subtab 2: Tenting Wedge (top-level enable switch, pitch/roll angles 5.0-40.0 deg, ribs, magnets)
 * - While a craft is open: the craft's cards (`craft/CraftStageCards.tsx`) instead.
 *
 * Strictly zero emojis. 100% pure 7-bit ASCII. Strict TypeScript.
 */

import React, { useState } from 'react';
import { Layers, Compass } from 'lucide-react';
import { BaseplateSubtab } from './baseplate/BaseplateSubtab';
import { TentingWedgeSubtab } from './baseplate/TentingWedgeSubtab';
import { useGeometryStore } from '@/stores/geometryStore';
import { useCraftStore } from '@/stores/craftStore';
import { CraftBaseCards } from './craft/CraftStageCards';
import { StudioCardColumn } from './studioCards';
import { TONE_OPTION, TONE_SELECTED } from '@/components/common/toneSteps';

type BasePlateSubtabId = 'baseplate' | 'tenting';

export const BasePlateTab: React.FC = () => {
  const craftOpen = useCraftStore((s) => s.open !== null);
  return craftOpen ? <CraftBaseCards /> : <KeyboardBasePlateTab />;
};

const KeyboardBasePlateTab: React.FC = () => {
  const [chosenSubtab, setActiveSubtab] = useState<BasePlateSubtabId>('baseplate');
  // The tenting wedge means nothing on a welled half: its subtab is not offered there.
  const welled = useGeometryStore((g) => g.halfEngineLeft === 'sculpted' || g.halfEngineRight === 'sculpted');
  const activeSubtab: BasePlateSubtabId = welled ? 'baseplate' : chosenSubtab;

  return (
    <StudioCardColumn>

      {/* The subtab bar, on a flat half alone: with one subtab there is nothing to pick. */}
      {!welled && <div className="grid grid-cols-2 gap-1.5 p-1 bg-forest-surface/80 border border-sage/25 rounded-lg">
        <button
          type="button"
          onClick={() => setActiveSubtab('baseplate')}
          className={`flex items-center justify-center gap-2 py-2 px-2.5 rounded-md font-mono text-xs transition cursor-pointer ${
            activeSubtab === 'baseplate'
              ? `bg-forest ${TONE_SELECTED.sage} text-sage font-bold shadow-sm`
              : `${TONE_OPTION.sage} hover:bg-forest/60`
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Baseplate</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubtab('tenting')}
          className={`flex items-center justify-center gap-2 py-2 px-2.5 rounded-md font-mono text-xs transition cursor-pointer ${
            activeSubtab === 'tenting'
              ? `bg-forest ${TONE_SELECTED.sage} text-sage font-bold shadow-sm`
              : `${TONE_OPTION.sage} hover:bg-forest/60`
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>Tenting Wedge</span>
        </button>
      </div>}

      {/* Active Subtab Content */}
      {activeSubtab === 'baseplate' ? <BaseplateSubtab /> : <TentingWedgeSubtab />}
    </StudioCardColumn>
  );
};
