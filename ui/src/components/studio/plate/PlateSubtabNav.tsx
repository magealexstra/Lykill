/**
 * Dual Subtab Navigation Pill Bar for Plate & Ergonomic Rest Studio.
 *
 * Implements [ Switch Plate ] and [ Wrist Rest ] subtab selection pills
 * styled strictly with sage tokens.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure ASCII.
 */

import React from 'react';
import { Layers, Hand } from 'lucide-react';
import { TONE_OPTION, TONE_SELECTED } from '@/components/common/toneSteps';

export type PlateStudioSubtab = 'plate' | 'wrist_rest';

interface PlateSubtabNavProps {
  activeSubtab: PlateStudioSubtab;
  onSelectSubtab: (subtab: PlateStudioSubtab) => void;
}

export const PlateSubtabNav: React.FC<PlateSubtabNavProps> = ({
  activeSubtab,
  onSelectSubtab,
}) => {
  return (
    <div
      role="tablist"
      aria-label="Plate Studio Subtabs"
      className="p-1 bg-forest-surface/80 border border-sage/25 rounded-lg grid grid-cols-2 gap-1.5 select-none"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeSubtab === 'plate'}
        onClick={() => onSelectSubtab('plate')}
        className={`flex items-center justify-center gap-2 bg-forest font-mono text-xs font-semibold py-2 px-2.5 rounded-md transition ${
          activeSubtab === 'plate' ? `${TONE_SELECTED.sage} text-sage font-bold shadow-sm` : TONE_OPTION.sage
        }`}
      >
        <Layers className="w-3.5 h-3.5 text-sage" />
        <span>Switch Plate</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeSubtab === 'wrist_rest'}
        onClick={() => onSelectSubtab('wrist_rest')}
        className={`flex items-center justify-center gap-2 bg-forest font-mono text-xs font-semibold py-2 px-2.5 rounded-md transition ${
          activeSubtab === 'wrist_rest' ? `${TONE_SELECTED.sage} text-sage font-bold shadow-sm` : TONE_OPTION.sage
        }`}
      >
        <Hand className="w-3.5 h-3.5 text-sage" />
        <span>Wrist Rest</span>
      </button>
    </div>
  );
};
