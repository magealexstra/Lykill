/**
 * Shared Overlay Close Button (`studio_ui_design_system.md` Section 5.2 D, last bullet).
 *
 * Every modal or overlay close X is ALERT RED (the collision-warning red token, `--nordic-coral` / its Tailwind
 * alias), never wool, pastel or any off-white. One shared component so every overlay (`HandMeasurementModal`,
 * `ProjectControls`' Save-As dialog, `InfoPopover`'s portal card, ...) renders the same red close X.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import React from 'react';
import { X } from 'lucide-react';
import { TONE_HOVER, TONE_TEXT } from './toneSteps';

interface OverlayCloseButtonProps {
  onClick: () => void;
  ariaLabel?: string;
  title?: string;
  className?: string;
  iconClassName?: string;
}

export const OverlayCloseButton: React.FC<OverlayCloseButtonProps> = ({
  onClick,
  ariaLabel = 'Close',
  title,
  className = '',
  iconClassName = 'w-4 h-4',
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={ariaLabel}
    title={title ?? ariaLabel}
    className={`${TONE_TEXT.coral} hover:bg-coral/10 rounded-lg p-1.5 transition cursor-pointer border border-transparent ${TONE_HOVER.coral} ${className}`}
  >
    <X className={iconClassName} />
  </button>
);
