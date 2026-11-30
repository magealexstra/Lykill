/**
 * PartPickerModal.cards -- the picker's card, a part's thumbnail and its name, the thumbnail box the panel and the
 * socket strip share, the dropdown of a card that is several parts or sizes of one (and the panel's dropdown of sizes), the chip styles of its filter rows and orientation selector, and the cards' grid and the foot's buttons (the key edit window's too). A card the board cannot take is
 * greyed and not pickable; its reason is on its info popover, which stays live beside the disabled button.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Check, ImageOff } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import {
  TONE_BORDER, TONE_DISABLED, TONE_FILL, TONE_FRAME, TONE_HOVER, TONE_HOVER_TEXT, TONE_OPTION, TONE_SELECTED, TONE_TEXT, TOOL_THEME,
} from '@/components/common/toneSteps';

/** The picker wears the tool theme (`TOOL_THEME`): an entry to pick is an action, the chosen one the active tone. A card the
 * board's keys already fit is sage, the fits tone, whatever the theme. */
const { frame: FRAME, action: ACTION, active: ACTIVE } = TOOL_THEME;

/** One entry of a card's dropdown: a part of the category (the All view), or a size of a size set. */
export interface VariantChoice {
  value: string;
  label: string;
  /** The part cannot be picked on this board: the entry is listed and not selectable. */
  disabled?: boolean;
}

interface CardProps {
  name: string;
  thumbPath: string;
  /** The one lit card: the picker's own selection (the held part only until another is picked). */
  selected?: boolean;
  /** Every selected key holds this one: marked quietly (check and tag), never lit by this alone. */
  current: boolean;
  /** A line under the name: the kind a wall part belongs to. */
  caption?: string;
  /** Why the card cannot be picked; null when it can. */
  reason: string | null;
  /** The badge a blocked card carries (a part with no socket: the default). */
  blockedLabel?: string;
  /** The card is one the board's rules favour (an MCU that fits a PCB board's controller bay): a green border. */
  fits?: boolean;
  onPick: () => void;
  /** The card is several parts or sizes of one part: the dropdown under the card lists them in the order given. */
  variants?: VariantChoice[];
  /** The entry the card shows (a `variants` value). */
  variant?: string;
  onVariant?: (value: string) => void;
  /** What the dropdown is for, read aloud; default: the variant of the card's part. */
  variantsLabel?: string;
}

/** The dropdown of a card's variants, and of the panel's sizes. */
export const VariantSelect: React.FC<{ label: string; value: string | undefined; choices: VariantChoice[]; onPick: (value: string) => void }> = ({ label, value, choices, onPick }) => (
  <select
    aria-label={label}
    value={value}
    onChange={(event) => onPick(event.target.value)}
    className={`mt-1 w-full py-1.5 px-2 rounded-lg bg-forest border ${TONE_FRAME[FRAME].field} text-pastel font-mono text-xs focus:outline-none ${TONE_FRAME[ACTION].focus} cursor-pointer`}
  >
    {choices.map((v) => (
      <option key={v.value} value={v.value} disabled={v.disabled} className="bg-forest text-pastel">{v.label}</option>
    ))}
  </select>
);

export const PickerCard: React.FC<CardProps> = ({ name, thumbPath, selected = false, current, caption, reason, blockedLabel = 'No socket', fits = false, onPick, variants, variant, onVariant, variantsLabel }) => {
  const blocked = reason !== null;
  return (
    <div className="relative">
      <button
        type="button"
        disabled={blocked}
        onClick={onPick}
        aria-pressed={selected}
        className={`w-full flex flex-col items-center gap-1.5 p-2 rounded-lg text-center transition font-mono bg-forest ${TONE_DISABLED} ${
          selected
            ? `${TONE_SELECTED[ACTIVE]} ${TONE_TEXT[ACTIVE]} font-semibold shadow-sm`
            : fits
              ? `${TONE_SELECTED.sage} text-wool hover:text-pastel`
              : TONE_OPTION[ACTION]
        }`}
      >
        <span className="w-full aspect-square rounded-md bg-forest-surface flex items-center justify-center overflow-hidden">
          {thumbPath ? (
            <img src={thumbPath} alt="" loading="lazy" draggable={false} className="w-full h-full object-contain" />
          ) : (
            <ImageOff className="w-6 h-6 text-wool/40" />
          )}
        </span>
        <span className="flex items-center gap-1 text-xs-plus leading-tight line-clamp-2">
          {current && <Check className="w-3.5 h-3.5 shrink-0" />}
          <span>{name}</span>
        </span>
        {caption && <span className="text-2xs text-wool/70 leading-tight">{caption}</span>}
        {current && !blocked && (
          <span className="px-1.5 py-0.5 rounded text-2xs font-mono font-semibold border border-wool/40 text-wool/80 bg-card/60">
            Current
          </span>
        )}
        {blocked && (
          <span className="px-1.5 py-0.5 rounded text-2xs font-mono font-semibold border border-wool/40 text-wool/80 bg-card/60">
            {blockedLabel}
          </span>
        )}
      </button>
      {variants && variants.length > 1 && (
        <VariantSelect label={variantsLabel ?? `Variant of ${name}`} value={variant} choices={variants} onPick={(value) => onVariant?.(value)} />
      )}
      {blocked && (
        <span className="absolute top-1 right-1">
          <InfoPopover title={name} content={reason} ariaLabel={`Why ${name} cannot be picked`} />
        </span>
      )}
    </div>
  );
};

/** The square box a thumbnail sits in; a part with none shows a placeholder. */
export const Thumb: React.FC<{ path: string; className: string }> = ({ path, className }) => (
  <span className={`${className} shrink-0 rounded-md bg-forest-surface flex items-center justify-center overflow-hidden`}>
    {path ? <img src={path} alt="" draggable={false} className="w-full h-full object-contain" /> : <ImageOff className="w-5 h-5 text-wool/40" />}
  </span>
);

/** The chip group (design system 5.2 B): a `bg-card/80` capsule of chips; the active chip is outlined with no infill (theme 2.1 4). */
export const CHIP_GROUP_CLASS = 'flex flex-wrap items-center gap-1.5 p-1 bg-card/80 rounded-lg border border-glacier/20';

export const filterClass = (active: boolean): string =>
  `px-3 py-1.5 text-xs font-mono font-medium rounded-md transition ${
    active
      ? `bg-forest ${TONE_SELECTED[ACTIVE]} ${TONE_TEXT[ACTIVE]} shadow-sm font-semibold`
      : `bg-transparent ${TONE_OPTION[ACTION]} hover:bg-card`
  }`;

/** The foot's Add and Apply: filled in the action tone. */
export const ACTION_CLASS =
  `flex-1 py-2.5 px-4 rounded-lg font-mono font-bold text-xs uppercase tracking-wider transition shadow-sm ${TONE_FILL[ACTION]} text-void hover:brightness-110 active:brightness-95 disabled:opacity-40 disabled:cursor-not-allowed`;

/** The foot's Cancel: resting and hover in the action tone. */
export const CANCEL_CLASS =
  `py-2.5 px-4 rounded-lg font-mono text-xs uppercase tracking-wider ${TONE_BORDER[ACTION]} ${TONE_HOVER[ACTION]} text-wool ${TONE_HOVER_TEXT[ACTION]} transition`;

/** The grid the cards stand in. */
export const GRID_CLASS = 'grid grid-cols-2 sm:grid-cols-3 gap-2';
