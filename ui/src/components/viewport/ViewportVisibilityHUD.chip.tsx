/**
 * ViewportVisibilityHUD.chip -- the HUD's parts the keyboard's list and the craft's list share: one chip (a toggle lit
 * while its layer is shown), the row the chips stand in and the frame the rows stand in.
 *
 * The HUD is one gapless rectangle. A chip is `flex-auto` (it starts at its own text and takes an equal share of what its
 * row has left), so every row fills the frame's full width however few chips it has; the frame is as wide as its widest
 * row's chips side by side, so no one row's labels set the width for the rest. A chip may shrink below its text
 * (`min-w-0`, the label truncates) when the HUD is narrowed.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { TONE_DISABLED, TONE_OPTION, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';
export const HudChip: React.FC<HudChipProps> = ({ label, tooltip, icon: Icon, isActive, isDisabled, onToggle, onSolo }) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onToggle();
    }}
    onDoubleClick={(e) => {
      e.stopPropagation();
      onSolo?.();
    }}
    title={tooltip}
    aria-pressed={isActive}
    disabled={isDisabled}
    className={`flex-auto min-w-0 justify-center flex items-center gap-1 px-2 py-1 rounded-md text-xs-plus font-medium transition-all ${TONE_DISABLED} ${
      isActive ? `bg-waters/30 ${TONE_SELECTED.waters} ${TONE_TEXT.waters} font-bold` : `bg-form/50 ${TONE_OPTION.waters} hover:bg-form`
    }`}
  >
    <Icon className={`w-3 h-3 shrink-0 ${isActive && !isDisabled ? 'text-waters' : 'text-wool/50'}`} />
    <span className="truncate">{label}</span>
  </button>
);

/** One row of the HUD: its chips (and the dev light, in the last row) side by side across the frame's full width. */
export const HudRow: React.FC<{ children: React.ReactNode; label?: string }> = ({ children, label }) => (
  <div className="flex items-center gap-1" role={label ? 'group' : undefined} aria-label={label}>
    {children}
  </div>
);

/** The HUD's frame: the card the chips' rows stand in. */
export const HudFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="relative flex flex-col gap-1 p-1.5 bg-card/95 backdrop-blur-md rounded-xl border border-glacier/25 shadow-nordic text-xs font-mono select-none">
    {children}
  </div>
);

/** One chip of the HUD: a toggle (a double-click solos it where it has a solo), lit while its layer is shown. */
interface HudChipProps {
  label: string;
  /** The chip's hover text. */
  tooltip?: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: boolean;
  /** Not pressable (greyed): the layer has nothing to show. */
  isDisabled?: boolean;
  onToggle: () => void;
  onSolo?: () => void;
}
