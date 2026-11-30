/**
 * The Ergonomics page (a modal), opened from the Ergonomics button on Matrix's Custom level: where a hand is made.
 *
 * The overlay style the studio's other modals use (`HardwareGaugeModal`): scrim, card, the shared red close X,
 * Escape and a scrim click close it. It needs no board open. Its one card, on the shared slider card:
 * - Hand Profile (`ergonomics/HandPresetsSection.tsx`): the profiles (the presets and every personal skra), the hand
 *   measurement window that makes and edits one, the board defaults
 * The hand's sliders and the fingertip dots are the Edit menu's Ergonomics card's (`ergonomicsCard/ErgonomicsCard.tsx`).
 *
 * The amethyst token (the Hand's) throughout.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect } from 'react';
import { Hand } from 'lucide-react';
import { HandPresetsSection } from './ergonomics/HandPresetsSection';
import { OverlayCloseButton } from '@/components/common/OverlayCloseButton';

interface ErgonomicsTabProps {
  onClose: () => void;
}

export const ErgonomicsTab: React.FC<ErgonomicsTabProps> = ({ onClose }) => {
  // Escape closes the measurement intake modal first when it is open over this one: it is the second dialog.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && document.querySelectorAll('[role="dialog"]').length === 1) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hand-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-void/75 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative flex flex-col w-full max-w-lg max-h-[90vh] rounded-xl bg-forest-surface border-2 border-amethyst shadow-2xl font-mono overflow-hidden">
        <div className="shrink-0 border-b border-amethyst/20 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <Hand className="w-4 h-4 text-amethyst" />
              <h2 id="hand-modal-title" className="text-sm font-bold uppercase tracking-wider text-pastel">
                Ergonomics
              </h2>
            </div>
            <OverlayCloseButton onClick={onClose} ariaLabel="Close" />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6 text-sm">
          <HandPresetsSection />
        </div>
      </div>
    </div>
  );
};
