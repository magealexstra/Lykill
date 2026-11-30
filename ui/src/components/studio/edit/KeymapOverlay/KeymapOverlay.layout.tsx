/**
 * KeymapOverlay.layout -- the header's layout assigner: the LANGUAGE dropdown (the characters on the keycaps) and
 * the LAYOUT dropdown (the arrangement the keymap's keys are laid in: the language's
 * own layouts, and the Latin ones on a Latin-script language). Both are the open board's keymap's (`language`,
 * `arrangement`), written through `setKeymapLayout`.
 *
 * A choice that rewrites keys (the keymap names its layout and another is chosen) waits for Convert in a confirm row;
 * laying a layout on a board with no keymap, or reading a keymap that names none, writes at once.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { TYPING_LANGUAGES, arrangementsOf, findLanguage, keymapLayoutIds, layoutChoiceRewrites } from '@/data/layouts';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useShownKeymap } from '@/stores/keyboardStore/keyboardStore.keymapShown.access';
import { ARRANGEMENT_INFO, LANGUAGE_INFO } from './KeymapOverlay.info';
import { TONE_BORDER, TONE_HOVER, TONE_TEXT } from '@/components/common/toneSteps';

const SELECT_CLASS =
  'py-1 px-2 rounded-md bg-forest border border-aurora/30 text-pastel font-sans text-xs focus:outline-none focus:border-aurora cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

interface LayoutChoice {
  language: string;
  arrangement: string | null;
}

export const KeymapLayoutPicker: React.FC = () => {
  const keymap = useShownKeymap();
  const setKeymapLayout = useKeyboardStore((s) => s.setKeymapLayout);
  const [pending, setPending] = useState<LayoutChoice | null>(null);
  const ids = keymapLayoutIds(keymap);
  const language = ids ? findLanguage(ids.language) : undefined;
  const arrangements = language ? arrangementsOf(language) : [];
  const own = arrangements.filter((a) => a.kind === 'host');
  const latin = arrangements.filter((a) => a.kind === 'latin');

  const choose = (choice: LayoutChoice) => {
    if (layoutChoiceRewrites(keymap, choice.language, choice.arrangement)) setPending(choice);
    else {
      setPending(null);
      setKeymapLayout(choice.language, choice.arrangement);
    }
  };
  const pendingName = (() => {
    if (!pending) return '';
    const to = findLanguage(pending.language);
    const arrangement = to && pending.arrangement ? arrangementsOf(to).find((a) => a.id === pending.arrangement) : null;
    return arrangement ? `${to?.name}, ${arrangement.name}` : to?.name ?? pending.language;
  })();

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 font-sans">
      <label className="flex items-center gap-1.5">
        <span className="text-2xs uppercase tracking-wider text-aurora font-bold">Language</span>
        <select
          aria-label="Typing language"
          value={language?.id ?? ''}
          onChange={(e) => choose({ language: e.target.value, arrangement: null })}
          className={SELECT_CLASS}
        >
          {!language && <option value="" disabled className="bg-forest text-wool">Not set</option>}
          {TYPING_LANGUAGES.map((l) => (
            <option key={l.id} value={l.id} className="bg-forest text-pastel">{l.name}</option>
          ))}
        </select>
        <InfoPopover title="Language" content={LANGUAGE_INFO} />
      </label>
      <label className="flex items-center gap-1.5">
        <span className="text-2xs uppercase tracking-wider text-aurora font-bold">Layout</span>
        <select
          aria-label="Layout preset"
          value={ids?.arrangement ?? ''}
          disabled={!language}
          onChange={(e) => language && choose({ language: language.id, arrangement: e.target.value })}
          className={SELECT_CLASS}
        >
          {!ids?.arrangement && <option value="" disabled className="bg-forest text-wool">Not set</option>}
          {own.length > 0 && (
            <optgroup label={`${language?.name ?? ''} layouts`} className="bg-forest text-wool">
              {own.map((a) => <option key={a.id} value={a.id} className="bg-forest text-pastel">{a.name}</option>)}
            </optgroup>
          )}
          {latin.length > 0 && (
            <optgroup label="Latin arrangements" className="bg-forest text-wool">
              {latin.map((a) => <option key={a.id} value={a.id} className="bg-forest text-pastel">{a.name}</option>)}
            </optgroup>
          )}
        </select>
        <InfoPopover title="Layout" content={ARRANGEMENT_INFO} />
      </label>
      {pending && (
        <div role="alertdialog" aria-label="Convert the keymap" className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-pastel">
            Convert the base layer to <span className="text-aurora font-bold">{pendingName}</span>? Keys assigned by hand stay.
          </span>
          <button
            type="button"
            onClick={() => {
              setKeymapLayout(pending.language, pending.arrangement);
              setPending(null);
            }}
            className={`px-2.5 py-1 rounded-md bg-forest ${TONE_BORDER.aurora} ${TONE_HOVER.aurora} ${TONE_TEXT.aurora} font-bold transition cursor-pointer`}
          >
            Convert
          </button>
          <button
            type="button"
            onClick={() => setPending(null)}
            className={`px-2.5 py-1 rounded-md bg-forest ${TONE_BORDER.aurora} ${TONE_HOVER.aurora} text-wool hover:text-pastel transition cursor-pointer`}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
};
