/**
 * PartPickerModal.sockets -- the socket image of the info panel and the strip beneath it. The image shows what the
 * selected part sits in (MIXED where the selected keys hold different ones) and opens the strip when tapped; the strip
 * is a row of thumb-sized entries, each an image with its name on top, that scrolls sideways. A tap on an entry picks it
 * and closes the strip, a second tap on the image closes it. The entry made for the PCB carries a green border. The
 * entries are `partPicker.sockets.ts`'s: only the sockets the board's mode lists. The cap size and the cap style are
 * the same tile and strip with text in place of the image (a slot carrying `text`), the orientation chips on top of the
 * size's strip.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { MixedTag } from '@/components/studio/edit/EditKeyTab.group';
import { CHIP_GROUP_CLASS, Thumb, filterClass } from './PartPickerModal.cards';
import { TONE_BORDER, TONE_HOVER, TONE_OPTION, TONE_SELECTED, TONE_TEXT, TOOL_THEME } from '@/components/common/toneSteps';
import type { SocketChoice, SocketSlot } from './partPicker.sockets';

/** The strip wears the tool theme: the image that opens it an action, the chosen entry the active tone (sage for an entry the part fits). */
const { action: ACTION, active: ACTIVE } = TOOL_THEME;

/** The size of the socket image and of each strip entry's image: a thumb for the tap. */
const IMAGE_CLASS = 'w-24 h-24';

/** The name the panel gives the socket in effect: MIXED where the keys differ, else `fallback` (the info's own, which
 * may carry the catalog name too) or the entry's label. */
export function socketNameOf(slot: SocketSlot, fallback: string): string {
  if (slot.value === null) return 'Mixed';
  return fallback || slot.choices.find((c) => c.id === slot.value)?.label || '';
}

interface SocketImageProps {
  slot: SocketSlot;
  /** The name shown under the image. */
  name: string;
  open: boolean;
  onToggle: () => void;
}

/** The panel's socket: its image (a button that opens the strip) and its name beneath. */
export const SocketImage: React.FC<SocketImageProps> = ({ slot, name, open, onToggle }) => {
  const chosen = slot.choices.find((c) => c.id === slot.value);
  const { text } = slot;
  return (
    <div className="space-y-1 w-24 shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={text ? `${text.label}: ${chosen?.label ?? text.blank}` : `Sockets: ${name}`}
        className={`relative block rounded-md transition ${open ? TONE_SELECTED[ACTION] : `${TONE_BORDER[ACTION]} ${TONE_HOVER[ACTION]}`}`}
      >
        {slot.value === null || text ? (
          <span className={`${IMAGE_CLASS} rounded-md bg-forest-surface flex items-center justify-center text-center text-xs-plus font-mono text-pastel px-1`}>
            {slot.value === null ? <MixedTag /> : chosen?.label ?? text?.blank}
          </span>
        ) : (
          <Thumb path={chosen?.thumbPath ?? ''} className={IMAGE_CLASS} />
        )}
        <span className={`absolute bottom-0.5 right-0.5 rounded bg-forest/80 ${TONE_TEXT[ACTION]}`}>
          {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>
      {text ? (
        <div className="flex items-center gap-1.5 text-xs-plus font-mono text-pastel font-semibold leading-tight">
          <span>{text.label}</span>
          <InfoPopover title={text.label} content={text.info} />
        </div>
      ) : (
        <div className="text-xs-plus font-mono text-pastel font-semibold leading-tight">{name}</div>
      )}
    </div>
  );
};

const Entry: React.FC<{ choice: SocketChoice; selected: boolean; textOnly: boolean; onPick: () => void }> = ({ choice, selected, textOnly, onPick }) => (
  <button
    type="button"
    onClick={onPick}
    aria-pressed={selected}
    className={`shrink-0 ${textOnly ? 'min-w-14 px-3 py-2' : 'w-24 p-1'} flex flex-col items-center gap-1 rounded-lg text-center transition font-mono bg-forest ${
      selected
        ? `${TONE_SELECTED[ACTIVE]} ${TONE_TEXT[ACTIVE]} font-semibold shadow-sm`
        : choice.fits
          ? `${TONE_SELECTED.sage} text-wool hover:text-pastel`
          : TONE_OPTION[ACTION]
    }`}
  >
    <span className={`${textOnly ? 'text-xs-plus' : 'text-2xs'} leading-tight line-clamp-2`}>{choice.label}</span>
    {!textOnly && <Thumb path={choice.thumbPath} className="w-full aspect-square" />}
  </button>
);

/** The strip beneath the tile: the chips of a text tile, then every entry, scrolling sideways. */
export const SocketStrip: React.FC<{ slot: SocketSlot; onPick: (id: string) => void }> = ({ slot, onPick }) => (
  <div className="space-y-2">
    {slot.text && slot.text.chips.length > 0 && (
      <div className={CHIP_GROUP_CLASS} role="group" aria-label={`${slot.text.label} options`}>
        {slot.text.chips.map((chip) => (
          <button key={chip.id} type="button" aria-pressed={chip.active} title={chip.title} onClick={chip.onPick} className={filterClass(chip.active)}>
            {chip.label}
          </button>
        ))}
      </div>
    )}
    <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label={slot.text?.label ?? 'Sockets'}>
      {slot.choices.map((c) => (
        <Entry key={c.id} choice={c} selected={c.id === slot.value} textOnly={slot.text !== undefined} onPick={() => onPick(c.id)} />
      ))}
    </div>
  </div>
);
