/**
 * The Keyboard page's layout pick: the layout the user types on, wearing the shared dropdown frame
 * (`common/PresetSelectorDropdown.frame.tsx`). The first row is "The board's" (the default: the step keys read the
 * shown keymap's layout); under it every layout the app knows, grouped by language, each named as the layout badge
 * names it in the trigger; a row under its language's heading shows the arrangement's own name. The choice is the
 * project's (`userKeyboardLayout`) and changes nothing in the board.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useId } from 'react';
import { Check } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { PresetDropdownFrame } from '@/components/common/PresetSelectorDropdown.frame';
import { TONE_OPTION, TONE_SELECTED } from '@/components/common/toneSteps';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { knownUserLayout, userLayoutEntries, type UserLayoutEntry } from '@/data/layouts/layouts.userChoice';

const BOARDS_LABEL = "The board's";

const LAYOUT_INFO =
  "The layout your own keyboard prints. The step and turn keys are read through it, so they sit where your hands expect them on your own keyboard, whatever layout the open board's keymap is in. \"The board's\" reads the open board's keymap layout. The choice is saved with the project and changes nothing in the board.";

const groupsOf = (entries: readonly UserLayoutEntry[]): { language: string; entries: UserLayoutEntry[] }[] => {
  const groups: { language: string; entries: UserLayoutEntry[] }[] = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    if (last && last.language === entry.languageName) last.entries.push(entry);
    else groups.push({ language: entry.languageName, entries: [entry] });
  }
  return groups;
};

const rowClass = (selected: boolean): string =>
  `w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs font-mono transition-all cursor-pointer ${
    selected ? `bg-cobalt/20 text-pastel ${TONE_SELECTED.cobalt}` : `hover:bg-card/80 ${TONE_OPTION.cobalt}`
  }`;

export const UserLayoutPick: React.FC = () => {
  const triggerId = useId();
  const chosen = useKeyboardStore((s) => knownUserLayout(s.userKeyboardLayout));
  const entries = userLayoutEntries();
  const chosenName = entries.find((entry) => entry.id === chosen)?.name ?? BOARDS_LABEL;
  const pick = (id: string | null) => useKeyboardStore.setState({ userKeyboardLayout: id });

  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-center gap-1.5">
        <label htmlFor={triggerId} className="text-wool cursor-pointer">Your keyboard layout</label>
        <InfoPopover title="Your keyboard layout" content={LAYOUT_INFO} />
      </span>
      <div className="w-full">
        <PresetDropdownFrame
          triggerId={triggerId}
          tone="cobalt"
          triggerClassName="w-full px-2.5 py-1.5 rounded-lg bg-forest text-pastel text-xs"
          trigger={<span className="font-mono text-xs">{chosenName}</span>}
        >
          {(close) => (
            <div role="listbox" aria-label="Your keyboard layout" className="overflow-y-auto p-2 space-y-1">
              <button
                type="button"
                role="option"
                aria-selected={chosen === null}
                onClick={() => { pick(null); close(); }}
                className={rowClass(chosen === null)}
              >
                <span className="truncate">{BOARDS_LABEL}</span>
                {chosen === null && <Check className="w-3.5 h-3.5 text-cobalt shrink-0" />}
              </button>
              {groupsOf(entries).map((group) => (
                <div key={group.language} className="pt-1.5 space-y-1">
                  <div className="px-2.5 py-1 text-xs font-mono font-bold uppercase tracking-wider text-cobalt">{group.language}</div>
                  {group.entries.map((entry) => {
                    const selected = entry.id === chosen;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => { pick(entry.id); close(); }}
                        className={rowClass(selected)}
                      >
                        <span>{entry.arrangementName}</span>
                        {selected && <Check className="w-3.5 h-3.5 text-cobalt shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </PresetDropdownFrame>
      </div>
    </div>
  );
};
