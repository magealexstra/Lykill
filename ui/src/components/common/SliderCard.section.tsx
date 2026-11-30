/**
 * SliderCard.section -- a titled section of a slider card, and the two switches a title row carries.
 *
 * A section is one feature of the card: its title and info on the left of the title row, on the right either an Activate
 * switch (an optional set: off, the section is its title row alone; on, its controls stand under it) or a choice (a set
 * that is one thing or another: the two options in the title row, the chosen one's controls under it). A section with
 * neither is not optional and stays open. A section that cannot apply is not drawn by its caller, never greyed. The
 * switch is the one the card's header carries too (`SliderCard`). Controls on the tone steps (`toneSteps.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Check, Eye, EyeOff, X } from 'lucide-react';
import { InfoPopover } from './InfoPopover';
import type { SliderColorTheme } from './ParamSliderWidget';
import { THEME_CLASSES } from './SliderCard.theme';
import { TONE_BORDER, TONE_DISABLED, TONE_OPTION, TONE_SELECTED, TONE_TEXT } from './toneSteps';

/** The Activate switch: a pill with a knob that shows a check when on and a cross when off. A switch that only shows or
 * hides its card (`hides`) shows an open eye and a closed eye instead, so it never reads as turning a feature off. */
export const SliderCardSwitch: React.FC<{
  on: boolean;
  onChange: (on: boolean) => void;
  label: string;
  colorTheme: SliderColorTheme;
  hides?: boolean;
}> = ({ on, onChange, label, colorTheme, hides = false }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    onClick={() => onChange(!on)}
    className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer focus:outline-none focus:ring-2 ${THEME_CLASSES[colorTheme].ring} bg-forest ${TONE_DISABLED} ${
      on ? TONE_SELECTED[colorTheme] : TONE_BORDER[colorTheme]
    }`}
  >
    <div
      className={`w-4 h-4 rounded-full shadow-sm transition-transform absolute top-0.5 flex items-center justify-center ${
        on ? `left-6 ${THEME_CLASSES[colorTheme].knobOn}` : 'left-1 bg-wool/40 text-forest'
      }`}
    >
      {hides
        ? (on ? <Eye className="w-2.5 h-2.5 stroke-[3]" /> : <EyeOff className="w-2.5 h-2.5 stroke-[2]" />)
        : (on ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : <X className="w-2.5 h-2.5 stroke-[2]" />)}
    </div>
  </button>
);

interface SliderCardChoiceOption {
  id: string;
  label: string;
}

/** The choice toggle of a set that is one thing or another, and the tab bar of a section with tabs (`SliderCard.fineTune.tsx`):
 * its options side by side, the chosen one lit. One option
 * left (the other does not apply here) is drawn lit and takes no click. With `fill` the options share the card's whole
 * width, each an equal part. */
export const SliderCardChoice: React.FC<{
  title: string;
  options: readonly SliderCardChoiceOption[];
  value: string;
  onSelect: (id: string) => void;
  colorTheme: SliderColorTheme;
  fill?: boolean;
}> = ({ title, options, value, onSelect, colorTheme, fill = false }) => (
  <div role="radiogroup" aria-label={title} className="flex items-center gap-1 p-0.5 rounded-md bg-forest">
    {options.map((option) => {
      const chosen = option.id === value;
      return (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={chosen}
          disabled={options.length === 1}
          onClick={() => onSelect(option.id)}
          className={`${fill ? 'flex-1 text-center ' : ''}py-1 px-2.5 rounded text-2xs font-mono normal-case tracking-normal transition cursor-pointer disabled:cursor-default ${
            chosen ? `${TONE_SELECTED[colorTheme]} ${TONE_TEXT[colorTheme]} font-bold shadow-sm` : TONE_OPTION[colorTheme]
          }`}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);

interface SliderCardSectionProps {
  title: string;
  /** What the feature is, where its name does not say: the title's info popover. */
  info?: string;
  /** An optional set: off, the section is its title row alone. */
  toggle?: { on: boolean; onChange: (on: boolean) => void };
  /** A set that is one thing or another: the options in the title row, `value` the chosen one. */
  choice?: { options: readonly SliderCardChoiceOption[]; value: string; onSelect: (id: string) => void };
  colorTheme: SliderColorTheme;
  /** The section's controls; drawn under the title while the section is on (always, with no toggle). */
  children?: React.ReactNode;
}

export const SliderCardSection: React.FC<SliderCardSectionProps> = ({ title, info, toggle, choice, colorTheme, children }) => {
  const open = toggle === undefined || toggle.on;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className={`flex items-center gap-1.5 text-xs-plus ${THEME_CLASSES[colorTheme].title} font-mono uppercase tracking-wider font-semibold`}>
          <span>{title}</span>
          {info !== undefined && <InfoPopover title={title} content={info} />}
        </div>
        {toggle && <SliderCardSwitch on={toggle.on} onChange={toggle.onChange} label={title} colorTheme={colorTheme} />}
        {choice && <SliderCardChoice title={title} options={choice.options} value={choice.value} onSelect={choice.onSelect} colorTheme={colorTheme} />}
      </div>
      {open && children != null && <div className={`space-y-2.5 pl-2.5 border-l ${THEME_CLASSES[colorTheme].rule}`}>{children}</div>}
    </div>
  );
};
