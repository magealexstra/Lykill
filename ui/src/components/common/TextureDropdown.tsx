/**
 * TextureDropdown -- the texture pick: the picture-and-name dropdown of the keyboard select
 * (`PresetSelectorDropdown.frame.tsx`) on the one texture list (`types/keyboardTypes.texture.ts`). Each row is a
 * swatch (`TextureSwatch`) beside the texture's name and its description; the chosen one is shown in the closed
 * trigger. A piece that can follow another piece's texture (the tenting wedge follows the case) passes the texture it
 * follows, and gets a leading row for it, drawn with that texture's swatch; picking it gives `undefined`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useId } from 'react';
import { Check } from 'lucide-react';
import { TEXTURES, type TextureId } from '@/types/keyboardTypes.texture';
import { PresetDropdownFrame } from './PresetSelectorDropdown.frame';
import { TextureSwatch } from './TextureSwatch';
import { TONE_OPTION, TONE_SELECTED } from './toneSteps';

/** The key of the leading row that follows another piece's texture. */
const FOLLOWS_KEY = 'follows';

interface TextureEntry {
  key: string;
  /** What picking the row gives: its texture, or `undefined` for the follow row. */
  id: TextureId | undefined;
  /** The texture the row's swatch is drawn in. */
  swatch: TextureId;
  label: string;
  desc: string;
}

interface TextureDropdownProps {
  /** The piece's texture; `undefined` while it follows another piece (only with `follows`). */
  value: TextureId | undefined;
  /** The texture the piece follows, drawn on the leading row. */
  follows?: TextureId;
  onPick: (id: TextureId | undefined) => void;
}

/** A texture entry's swatch, name and description, as a closed trigger or a list row. */
const TextureEntryFace: React.FC<{ entry: TextureEntry }> = ({ entry }) => (
  <span className="flex items-center gap-3.5 min-w-0 flex-1">
    <TextureSwatch textureId={entry.swatch} />
    <span className="flex-1 min-w-0">
      <span className="block truncate text-sm font-mono">{entry.label}</span>
      <span className="block truncate text-2xs font-mono text-wool/70">{entry.desc}</span>
    </span>
  </span>
);

export const TextureDropdown: React.FC<TextureDropdownProps> = ({ value, follows, onPick }) => {
  const triggerId = useId();
  const entries: readonly TextureEntry[] = [
    ...(follows ? [{ key: FOLLOWS_KEY, id: undefined, swatch: follows, label: 'Follows the case', desc: 'Drawn in the case\'s texture' }] : []),
    ...TEXTURES.map((t) => ({ key: t.id, id: t.id, swatch: t.id, label: t.label, desc: t.desc })),
  ];
  const chosenKey = value ?? FOLLOWS_KEY;
  const chosen = entries.find((e) => e.key === chosenKey);

  return (
    <PresetDropdownFrame
      triggerId={triggerId}
      ariaLabel="Material and Finish"
      tone="cobalt"
      trigger={chosen ? <TextureEntryFace entry={chosen} /> : <span className="text-sm text-wool font-mono">Select texture...</span>}
    >
      {(close) => (
        <div role="listbox" aria-label="Material and Finish" className="overflow-y-auto p-2 space-y-1">
          {entries.map((entry) => {
            const selected = entry.key === chosenKey;
            return (
              <button
                key={entry.key}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => { onPick(entry.id); close(); }}
                className={`w-full flex items-center gap-3.5 p-2.5 rounded-lg text-left transition-all cursor-pointer ${
                  selected ? `bg-cobalt/20 text-pastel ${TONE_SELECTED.cobalt}` : `hover:bg-card/80 ${TONE_OPTION.cobalt}`
                }`}
              >
                <TextureEntryFace entry={entry} />
                {selected && <Check className="w-4 h-4 text-cobalt shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </PresetDropdownFrame>
  );
};
