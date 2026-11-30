/**
 * KeyboardCanvas HUD popout: the heat-map legend (thickness mode) as a popout of the header bar's centre row.
 *
 * The legend behaves like the collisions bar (`GeometryHealthBanner`): a toggle chip sits in the centre row of the
 * header bar and the legend opens under it, clear of the viewport compass. The chip shows only in thickness mode, and
 * the popout opens by default whenever that mode is entered.
 *
 * Mount in the overlay row's centre (`canvasShell.overlayRow.tsx`), with nothing positioned between: the card is
 * anchored to the row's bottom edge, centred in the row, as the open collisions drawer is. With both open the legend
 * lies over the drawer.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { Gauge } from 'lucide-react';
import { KeyboardCanvasHeatmapLegend } from './KeyboardCanvas.heatmapLegend';
import { TONE_BORDER, TONE_HOVER, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';

export interface KeyboardCanvasHudPopoutProps {
  viewportMode: string;
}

export const KeyboardCanvasHudPopout: React.FC<KeyboardCanvasHudPopoutProps> = ({ viewportMode }) => {
  // Entering the mode reopens its popout: the open flag resets whenever the
  // mode changes (state adjusted during render, no effect).
  const [trackedMode, setTrackedMode] = useState(viewportMode);
  const [isOpen, setIsOpen] = useState(true);
  if (trackedMode !== viewportMode) {
    setTrackedMode(viewportMode);
    setIsOpen(true);
  }

  if (viewportMode !== 'thickness') return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full backdrop-blur-md shadow-lg cursor-pointer transition-all bg-card/90 text-xs-plus font-mono font-bold tracking-wider uppercase ${
          isOpen
            ? `${TONE_SELECTED.waters} ${TONE_TEXT.waters}`
            : `${TONE_BORDER.waters} ${TONE_HOVER.waters} text-wool hover:text-waters`
        }`}
      >
        <Gauge className="w-4 h-4 stroke-[2.2]" />
        <span>Heat-map</span>
      </button>

      {isOpen && (
        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 z-30 w-80 max-w-[92vw] bg-card/95 backdrop-blur-xl border border-glacier/30 rounded-xl p-4 shadow-2xl animate-in fade-in slide-in-from-top-2 duration-150">
          <KeyboardCanvasHeatmapLegend onClose={() => setIsOpen(false)} />
        </div>
      )}
    </>
  );
};
