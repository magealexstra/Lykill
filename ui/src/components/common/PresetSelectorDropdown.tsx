/**
 * Interactive Preset Selector Dropdown Menu for Project Lykill.
 *
 * Provides searchable, grouped visual dropdown menus displaying live 2D SVG vector
 * wireframe thumbnails and badges for every board, the PCB boards among them.
 *
 * Every board is listed; the only filters are the ones in the dropdown's own filter row (the
 * search, the kind chips and the switch chips). Nothing outside the dropdown hides a board. The rows and the
 * filters read the same badges (`presetItemBadges`): the search compares every badge, a kind chip is a category
 * badge and a switch chip a switch badge of the listed entries. The trigger and the floating list are the shared
 * frame (`PresetSelectorDropdown.frame.tsx`), which the texture picker (`TextureDropdown`) wears too.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState, useMemo } from 'react';
import { PresetDropdownBadge } from './PresetDropdownBadge';
import { DROPDOWN_TONE_CLASSES, PresetDropdownFrame, type PresetDropdownTone } from './PresetSelectorDropdown.frame';
import { TONE_OPTION, TONE_SELECTED } from './toneSteps';
import { type BoardBadge, badgesNamed } from './boardBadges';
import { type PresetDropdownItem, presetItemBadges, presetItemId } from './presetItem';
import { Search, Filter } from 'lucide-react';

export interface DropdownOptionGroup {
  label: string;
  items: PresetDropdownItem[];
}

interface PresetSelectorDropdownProps {
  id?: string;
  /** The id shown; null (or empty) shows the placeholder. */
  value: string | null;
  options?: PresetDropdownItem[];
  groups?: DropdownOptionGroup[];
  /** Grayed out and closed (the caller says why). */
  disabled?: boolean;
  onChange: (id: string) => void;
  label?: string;
  triggerClassName?: string;
  placeholder?: string;
  /** The tone the trigger, the list's frame and its filter row wear. */
  tone: PresetDropdownTone;
}

/**
 * Interactive visual preset dropdown menu with live 2D vector previews and the entries' badges.
 */
export const PresetSelectorDropdown: React.FC<PresetSelectorDropdownProps> = ({
  id,
  value,
  options,
  groups,
  disabled = false,
  onChange,
  label,
  triggerClassName,
  placeholder = 'Select layout...',
  tone,
}) => {
  const toneClasses = DROPDOWN_TONE_CLASSES[tone];
  const fallbackSlug = label ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : 'preset';
  const triggerButtonId = id || `preset-dropdown-${fallbackSlug}-trigger`;
  const searchInputId = `${triggerButtonId}-search`;
  const searchInputName = `${fallbackSlug.replace(/-/g, '_')}_search`;
  const [searchQuery, setSearchQuery] = useState<string>('');
  // The dropdown's own filter chips, all off by default; a chip on narrows the list to its kind
  // (any of the kinds on) and, for the switch chips, to boards that support any of the switches on.
  const [kindsOn, setKindsOn] = useState<ReadonlySet<string>>(() => new Set());
  const [switchesOn, setSwitchesOn] = useState<ReadonlySet<string>>(() => new Set());
  const toggleIn = (set: ReadonlySet<string>, key: string): Set<string> => {
    const next = new Set(set);
    if (!next.delete(key)) next.add(key);
    return next;
  };
  // The entry the value names: the listed object (a board file or a cluster entry) when there is one, so its
  // picture is drawn from its own file; else the id.
  const selectedItem = useMemo((): PresetDropdownItem | null => {
    if (!value) return null;
    const listed = [...(options ?? []), ...(groups ?? []).flatMap((g) => g.items)];
    return listed.find((item) => typeof item !== 'string' && presetItemId(item) === value) ?? value;
  }, [value, options, groups]);

  // The kind and switch chips are the category and switch badges of the listed entries, one chip per value.
  const { kindChips, switchChips } = useMemo(() => {
    const kinds = new Map<string, BoardBadge>();
    const switches = new Map<string, BoardBadge>();
    const listed = [...(options ?? []), ...(groups ?? []).flatMap((g) => g.items)];
    for (const item of listed) {
      const badges = presetItemBadges(item);
      for (const b of badgesNamed(badges, 'category')) kinds.set(b.value, b);
      for (const b of badgesNamed(badges, 'switch')) switches.set(b.value, b);
    }
    const byText = (a: BoardBadge, b: BoardBadge) => a.text.localeCompare(b.text);
    return { kindChips: [...kinds.values()].sort(byText), switchChips: [...switches.values()].sort(byText) };
  }, [options, groups]);

  const filterItem = (item: PresetDropdownItem): boolean => {
    const badges = presetItemBadges(item);
    if (kindsOn.size > 0 && !badgesNamed(badges, 'category').some((b) => kindsOn.has(b.value))) return false;
    if (switchesOn.size > 0 && !badgesNamed(badges, 'switch').some((b) => switchesOn.has(b.value))) return false;
    const query = searchQuery.toLowerCase().trim();
    if (query && !badges.some((b) => b.text.toLowerCase().includes(query) || b.value.toLowerCase().includes(query))) {
      return false;
    }
    return true;
  };

  const handleSelect = (item: PresetDropdownItem, close: () => void) => {
    onChange(presetItemId(item));
    close();
    setSearchQuery('');
  };

  return (
    <PresetDropdownFrame
      triggerId={triggerButtonId}
      label={label}
      disabled={disabled}
      triggerClassName={triggerClassName}
      tone={tone}
      trigger={
        selectedItem ? (
          <PresetDropdownBadge
            presetOrId={selectedItem}
            variant="compact"
            isSelected={true}
            tone={tone}
          />
        ) : (
          <span className="text-sm text-wool font-mono">{placeholder}</span>
        )
      }
    >
      {(close) => (
        <>
          {/* Quick Search Header */}
          <div className={`p-2.5 border-b ${toneClasses.rule} bg-card/90 flex items-center gap-2.5`}>
            <Search className="w-3.5 h-3.5 text-wool" />
            <label htmlFor={searchInputId} className="sr-only">Search presets</label>
            <input
              id={searchInputId}
              name={searchInputName}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search layout, author, switches..."
              className="w-full bg-transparent border-none text-sm font-mono text-pastel focus:outline-none placeholder:text-wool/50"
            />
          </div>

          {/* The dropdown's own filter chips: the kinds, then the switches the listed boards support. */}
          <div className={`px-3 py-1.5 bg-card/80 border-b ${toneClasses.rule} flex items-center gap-1.5 flex-wrap text-xs font-mono`}>
            <Filter className={`w-3 h-3 ${toneClasses.text} shrink-0`} />
            <span className={`${toneClasses.text} font-semibold uppercase mr-1`}>Filter:</span>
            {kindChips.map((chip) => (
              <button
                key={chip.value}
                type="button"
                aria-pressed={kindsOn.has(chip.value)}
                onClick={() => setKindsOn((on) => toggleIn(on, chip.value))}
                className={`px-2 py-0.5 rounded font-semibold uppercase transition ${kindsOn.has(chip.value) ? `${toneClasses.chipOn} ${TONE_SELECTED[tone]} ${toneClasses.text}` : `bg-transparent ${TONE_OPTION[tone]}`}`}
              >
                {chip.text}
              </button>
            ))}
            {kindChips.length > 0 && switchChips.length > 0 && <span className="w-px h-3.5 bg-glacier/30 mx-0.5" />}
            {switchChips.map((chip) => (
              <button
                key={chip.value}
                type="button"
                aria-pressed={switchesOn.has(chip.value)}
                onClick={() => setSwitchesOn((on) => toggleIn(on, chip.value))}
                className={`px-2 py-0.5 rounded font-semibold transition ${switchesOn.has(chip.value) ? `${toneClasses.chipOn} ${TONE_SELECTED[tone]} ${toneClasses.text}` : `bg-transparent ${TONE_OPTION[tone]}`}`}
              >
                {chip.text}
              </button>
            ))}
          </div>

          {/* Scrollable Items List */}
          <div className={`overflow-y-auto p-2 space-y-1.5 divide-y ${toneClasses.divide}`}>
            {groups && groups.length > 0 ? (
              (() => {
                let totalVisible = 0;
                const renderedGroups = groups.map((grp) => {
                  const filteredGroupItems = grp.items.filter(filterItem);
                  if (filteredGroupItems.length === 0) return null;
                  totalVisible += filteredGroupItems.length;

                  return (
                    <div key={grp.label} className="pt-1.5 first:pt-0 space-y-1">
                      <div className={`px-2.5 py-1 text-xs font-mono font-bold uppercase tracking-wider ${toneClasses.text}`}>
                        {grp.label} ({filteredGroupItems.length})
                      </div>
                      <div className="space-y-1">
                        {filteredGroupItems.map((item) => {
                          const itemId = presetItemId(item);
                          const isSelected = itemId === value;
                          return (
                            <PresetDropdownBadge
                              key={itemId}
                              presetOrId={item}
                              variant="dropdown-item"
                              isSelected={isSelected}
                              tone={tone}
                              onClick={() => handleSelect(item, close)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                });

                if (totalVisible === 0) {
                  return (
                    <div className="p-4 text-center text-xs font-mono text-wool/60">
                      No matching presets found.
                    </div>
                  );
                }
                return renderedGroups;
              })()
            ) : options && options.length > 0 ? (
              (() => {
                const filteredOptions = options.filter(filterItem);
                if (filteredOptions.length === 0) {
                  return (
                    <div className="p-4 text-center text-xs font-mono text-wool/60">
                      No matching presets found.
                    </div>
                  );
                }
                return (
                  <div className="space-y-1">
                    {filteredOptions.map((item) => {
                      const itemId = presetItemId(item);
                      const isSelected = itemId === value;
                      return (
                        <PresetDropdownBadge
                          key={itemId}
                          presetOrId={item}
                          variant="dropdown-item"
                          isSelected={isSelected}
                          tone={tone}
                          onClick={() => handleSelect(item, close)}
                        />
                      );
                    })}
                  </div>
                );
              })()
            ) : null}
          </div>
        </>
      )}
    </PresetDropdownFrame>
  );
};
