/**
 * PresetSelectorDropdown.frame -- the frame every picture-and-name dropdown shares: the optional label, the trigger
 * button (the chosen entry beside a chevron), and the floating list that opens under it. It owns what is the same for
 * every list: open and closed, closing on a click outside, on Escape and when the list becomes disabled. The caller
 * draws the chosen entry and the list's contents (`PresetSelectorDropdown` the boards' and clusters', `TextureDropdown`
 * the textures'). The caller's list is given `close` to shut the list on a pick.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_SELECTED } from './toneSteps';

/** The tone a dropdown wears: cobalt for a picker of what is in play, amethyst on an ergonomics card. */
export type PresetDropdownTone = 'cobalt' | 'amethyst';

/** The tones the frame takes: the dropdowns', and aurora for a pick of the user's own edit (the Markup card's Assign). */
type FrameTone = PresetDropdownTone | 'aurora';

/** Each tone's classes that are not tone steps, written in full (the stylesheet reads whole class names). `rule` is
 * the list's inner borders, `text` its accent text, `chipOn` a lit filter chip's fill, `divide` the rule between groups. */
export const DROPDOWN_TONE_CLASSES: Record<FrameTone, {
  openRing: string; chevronOpen: string; list: string; rule: string; text: string; chipOn: string; divide: string;
}> = {
  cobalt: { openRing: 'ring-cobalt/40', chevronOpen: 'rotate-180 text-cobalt', list: 'border-cobalt/30', rule: 'border-cobalt/20', text: 'text-cobalt', chipOn: 'bg-cobalt/20', divide: 'divide-cobalt/15' },
  amethyst: { openRing: 'ring-amethyst/40', chevronOpen: 'rotate-180 text-amethyst', list: 'border-amethyst/30', rule: 'border-amethyst/20', text: 'text-amethyst', chipOn: 'bg-amethyst/20', divide: 'divide-amethyst/15' },
  aurora: { openRing: 'ring-aurora/40', chevronOpen: 'rotate-180 text-aurora', list: 'border-aurora/30', rule: 'border-aurora/20', text: 'text-aurora', chipOn: 'bg-aurora/20', divide: 'divide-aurora/15' },
};

/** The gap kept between the open list's bottom and the window's bottom edge, px. */
const LIST_BOTTOM_MARGIN_PX = 12;
/** The least height the open list takes when the trigger stands low in the window, px. */
const LIST_LEAST_PX = 240;

interface PresetDropdownFrameProps {
  /** The trigger button's id, the label's `htmlFor`. */
  triggerId: string;
  label?: string;
  /** The trigger's name for a screen reader where there is no label. */
  ariaLabel?: string;
  /** Grayed out and closed (the caller says why). */
  disabled?: boolean;
  triggerClassName?: string;
  tone: FrameTone;
  /** The chosen entry (or the placeholder), drawn in the trigger beside the chevron. */
  trigger: React.ReactNode;
  /** The open list's contents; `close` shuts it. */
  children: (close: () => void) => React.ReactNode;
}

export const PresetDropdownFrame: React.FC<PresetDropdownFrameProps> = ({
  triggerId,
  label,
  ariaLabel,
  disabled = false,
  triggerClassName,
  tone,
  trigger,
  children,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // The open list reaches down to the window's bottom edge (less a margin), never a set height: the room under the
  // trigger is the list's. Read when it opens and again when the window resizes.
  const [listMaxPx, setListMaxPx] = useState<number | null>(null);
  const close = useCallback(() => setIsOpen(false), []);
  const toneClasses = DROPDOWN_TONE_CLASSES[tone];

  // Close when clicking outside.
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (frameRef.current && !frameRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // A list that becomes disabled closes.
  useEffect(() => {
    if (disabled) setIsOpen(false);
  }, [disabled]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const fit = () => {
      const list = listRef.current;
      if (!list) return;
      const room = window.innerHeight - list.getBoundingClientRect().top - LIST_BOTTOM_MARGIN_PX;
      setListMaxPx(Math.max(LIST_LEAST_PX, Math.floor(room)));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [isOpen]);

  // Close on Escape key.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="space-y-1.5 relative" ref={frameRef}>
      {label && (
        <div className="flex items-center justify-between">
          <label
            htmlFor={triggerId}
            className="text-wool font-mono uppercase tracking-wider text-xs-plus font-semibold cursor-pointer"
          >
            {label}
          </label>
        </div>
      )}

      {/* Trigger Button */}
      <button
        id={triggerId}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full transition-all text-left flex items-center justify-between gap-3 cursor-pointer ${TONE_DISABLED} ${
          triggerClassName ?? 'p-2.5 sm:p-3 rounded-lg bg-forest text-pastel text-sm'
        } ${
          isOpen
            ? `${TONE_SELECTED[tone]} ring-1 ${toneClasses.openRing} shadow-nordic-glow`
            : `${TONE_BORDER[tone]} ${TONE_HOVER[tone]}`
        }`}
      >
        {trigger}
        <ChevronDown
          className={`w-4 h-4 text-wool shrink-0 transition-transform ${isOpen ? toneClasses.chevronOpen : ''}`}
        />
      </button>

      {/* Dropdown Floating Popover */}
      {isOpen && (
        <div
          ref={listRef}
          style={listMaxPx !== null ? { maxHeight: listMaxPx } : undefined}
          className={`absolute top-full left-0 right-0 mt-1.5 z-50 rounded-lg bg-card/95 border ${toneClasses.list} shadow-2xl backdrop-blur-md overflow-hidden flex flex-col`}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
};
