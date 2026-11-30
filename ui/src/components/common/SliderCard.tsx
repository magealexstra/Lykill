/**
 * The shared slider card: a Tier 2 structural card (`app-ui-theme-instruct.md` Section 2), one card per card type, with
 * - a header: the card's icon, title and info popover on the left; on the right the Reset, and for a card that is an
 *   optional set the Activate switch (off, the card is its header alone: title, Reset and switch), and a card's one action
 *   control (`headerAction`) before the Reset;
 * - an optional row of selector buttons, one of which is active;
 * - optional lead content between the header and the sliders (the buttons that open them);
 * - sliders (`ParamSliderWidget`), each bound to a field with its range and its declared value (the track's marker, the
 *   value a drag snaps to and the one Reset returns it to);
 * - an optional toggle;
 * - children: the card's titled sections (`SliderCard.section.tsx`), one per feature, a section off by default
 *   collapsed into its title, and the Fine Tune section where the card has offsets or a fit to point at
 *   (`SliderCard.fineTune.tsx`); a feature that cannot apply is not given, never greyed.
 *
 * The card holds no state (a Fine Tune section keeps only whether it is unfolded): the caller owns the values, the active selector, the toggle and the switch, and `onReset`
 * puts every control back to its declared value with no confirm (the slider-card rule: a card with more than one
 * adjustment carries a Reset at its top right, `studio_ui_design_system.md` Sections 6.2 and 6.4).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { RotateCcw, type LucideIcon } from 'lucide-react';
import { InfoPopover } from './InfoPopover';
import type { SliderColorTheme } from './ParamSliderWidget';
import { SliderCardSliders, type SliderCardSlider } from './SliderCard.sliders';
import { SliderCardSwitch } from './SliderCard.section';
import { THEME_CLASSES } from './SliderCard.theme';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_OPTION, TONE_SELECTED, TONE_TEXT } from './toneSteps';

export type { SliderCardSlider } from './SliderCard.sliders';

interface SliderCardSelector {
  options: readonly { id: string; label: string }[];
  activeId: string;
  onSelect: (id: string) => void;
}

interface SliderCardToggle {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
}

interface SliderCardProps {
  title: string;
  /** The card's icon, before its title. */
  icon?: LucideIcon;
  /** What the card does, in two lines: the header's info popover. */
  info: { title?: string; content: string };
  /** One action control in the header, between the title and the Reset (the Part fit card's Fit to Mount). */
  headerAction?: React.ReactNode;
  /** The stage token the card is framed in (the Edit menu's cards: `aurora`). */
  colorTheme?: SliderColorTheme;
  /** The card is an optional set: its Activate switch in the header. Off, nothing but the header is drawn. `hides`: the
   * switch only shows or hides the card, and draws eyes for it. */
  activate?: { on: boolean; onChange: (on: boolean) => void; hides?: boolean };
  selector?: SliderCardSelector;
  /** Content between the header (or the selector) and the sliders. */
  lead?: React.ReactNode;
  sliders?: readonly SliderCardSlider[];
  toggle?: SliderCardToggle;
  /** Puts every control of the card back to its declared value. A card with nothing to adjust, a picker or a single action, gives none and draws no Reset. */
  onReset?: () => void;
  /** The card is at its declared values already: Reset is greyed. */
  resetDisabled?: boolean;
  children?: React.ReactNode;
}

export const SliderCard: React.FC<SliderCardProps> = ({
  title, icon: Icon, info, headerAction, colorTheme = 'aurora', activate, selector, lead, sliders = [], toggle, onReset, resetDisabled = false, children,
}) => {
  const cls = THEME_CLASSES[colorTheme];
  const open = activate === undefined || activate.on;
  return (
    <div className={`p-3.5 rounded-lg bg-forest-surface/80 border ${cls.card} shadow-sm space-y-3 font-mono`}>
      <div className="flex items-center justify-between gap-2 text-2xs uppercase tracking-wider">
        <div className={`flex items-center gap-1.5 ${cls.title} font-bold`}>
          {Icon && <Icon className="w-3.5 h-3.5" />}
          <span>{title}</span>
          <InfoPopover title={info.title ?? title} content={info.content} />
        </div>
        <div className="flex items-center gap-2">
          {headerAction}
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              disabled={resetDisabled}
              aria-label={`Reset ${title} to the declared values`}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-md bg-forest border border-glacier/20 text-wool ${cls.resetHover} ${TONE_HOVER[colorTheme]} font-mono text-2xs normal-case tracking-normal transition cursor-pointer ${TONE_DISABLED}`}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
          {activate && <SliderCardSwitch on={activate.on} onChange={activate.onChange} label={title} colorTheme={colorTheme} hides={activate.hides} />}
        </div>
      </div>

      {open && (
        <>
          {selector && (
            <div className={`p-1 bg-forest border ${cls.selectorBar} rounded-lg flex items-center gap-1`}>
              {selector.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selector.activeId === option.id}
                  onClick={() => selector.onSelect(option.id)}
                  className={`flex-1 py-1.5 px-1.5 rounded text-xs font-mono transition cursor-pointer truncate ${
                    selector.activeId === option.id
                      ? `${TONE_SELECTED[colorTheme]} ${TONE_TEXT[colorTheme]} font-bold shadow-sm`
                      : TONE_OPTION[colorTheme]
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}

          {lead}

          <SliderCardSliders sliders={sliders} colorTheme={colorTheme} />

          {toggle && (
            <button
              type="button"
              role="switch"
              aria-checked={toggle.on}
              onClick={() => toggle.onChange(!toggle.on)}
              className={`w-full flex items-center justify-between p-2.5 rounded-lg font-mono text-xs transition cursor-pointer bg-forest ${
                toggle.on ? `${TONE_SELECTED[colorTheme]} ${TONE_TEXT[colorTheme]} font-bold shadow-sm` : `${TONE_BORDER[colorTheme]} ${TONE_HOVER[colorTheme]} text-wool hover:text-pastel`
              }`}
            >
              <span>{toggle.label}</span>
              <span className={`text-2xs px-2 py-0.5 rounded font-bold uppercase tracking-wider border ${toggle.on ? cls.badgeOn : cls.badgeOff}`}>
                {toggle.on ? 'ON' : 'OFF'}
              </span>
            </button>
          )}

          {children}
        </>
      )}
    </div>
  );
};
