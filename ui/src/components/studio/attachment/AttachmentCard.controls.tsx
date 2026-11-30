/**
 * AttachmentCard.controls -- the one control of the Attachment and Desk Interaction cards that a title row's choice
 * cannot hold: an option group of many options (the mount leg's insert), drawn on the tone steps (`common/toneSteps.ts`)
 * in the tone the caller names: the chosen option `TONE_SELECTED`, the others `TONE_OPTION`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { TONE_OPTION, TONE_SELECTED, TONE_TEXT, type StepTone } from '@/components/common/toneSteps';

export interface AttachmentOption<T extends string> {
  id: T;
  label: string;
}

interface AttachmentOptionGroupProps<T extends string> {
  title: string;
  info: string;
  options: readonly AttachmentOption<T>[];
  value: T;
  onSelect: (id: T) => void;
  columns: 2 | 3;
  colorTheme: StepTone;
}

const COLUMNS: Record<2 | 3, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3' };

/** One row: the label with its popover, then the options side by side. */
export function AttachmentOptionGroup<T extends string>({
  title, info, options, value, onSelect, columns, colorTheme,
}: AttachmentOptionGroupProps<T>): React.ReactElement {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="block text-xs-plus text-wool font-mono uppercase tracking-wider font-semibold">{title}</span>
        <InfoPopover title={title} content={info} />
      </div>
      <div className={`grid ${COLUMNS[columns]} gap-2`} role="radiogroup" aria-label={title}>
        {options.map((option) => {
          const chosen = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={chosen}
              onClick={() => onSelect(option.id)}
              className={`py-2 px-2.5 rounded-lg bg-forest text-center font-mono text-xs transition cursor-pointer ${
                chosen ? `${TONE_SELECTED[colorTheme]} ${TONE_TEXT[colorTheme]} font-bold shadow-sm` : TONE_OPTION[colorTheme]
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
