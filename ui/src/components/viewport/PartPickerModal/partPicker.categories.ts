/**
 * partPicker.categories -- the picker's categories as it shows them: the catalog's list (`CATALOG_CATEGORIES`,
 * `partCatalog.categories.ts`) with each card resolved to what the picker places. A card is a part a key takes (a switch
 * standard, a rotary part: `partPicker.parts.ts`) or a part of the board, alone or a size set (`partPicker.wallParts.ts`).
 * The chips are these categories; a part under several appears under each, as the same entry. A card the picker has
 * nothing to place throws, naming it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { CATALOG_CATEGORIES } from '@/data/partCatalog';
import type { CategoryCard, CategoryMode } from '@/data/partCatalog.categories';
import { PICKER_PARTS, partMatches, type PickerPart } from './partPicker.parts';
import { WALL_PICKER_GROUPS, wallGroupMatches, type WallPickerGroup } from './partPicker.wallParts';

/** One card of a category, the part (or size set) it places. */
export type PickerEntry =
  | { source: 'key'; id: string; name: string; part: PickerPart }
  | { source: 'wall'; id: string; name: string; group: WallPickerGroup };

/** One category of the chips, with its image and the entries under it. */
export interface PickerCategory {
  id: string;
  name: string;
  /** The category's image, a web path. */
  imagePath: string;
  entries: readonly PickerEntry[];
}

/** The entry `card` places. */
function entryOf(card: CategoryCard): PickerEntry {
  const key = PICKER_PARTS.find((p) => card.partIds.includes(p.id));
  if (key) return { source: 'key', id: card.id, name: key.name, part: key };
  const group = WALL_PICKER_GROUPS.find((g) => g.parts.some((p) => card.partIds.includes(p.option.value)));
  if (group) return { source: 'wall', id: card.id, name: group.name, group };
  throw new Error(`picker: the card ${card.id} (${card.partIds.join(', ')}) is neither a part a key takes nor a part of the board`);
}

/** The categories of the catalog that hold a part, in the list's order, as `mode` reads them: the mode's lead part's card
 * first in each, and its thumbnail the category's image. */
const pickerCategoriesOf = (mode: CategoryMode): readonly PickerCategory[] => CATALOG_CATEGORIES.map((c) => ({
  id: c.id, name: c.name, imagePath: c.views[mode].imagePath, entries: c.views[mode].cards.map(entryOf),
}));

/** Every entry once, in the categories' order: a part under several categories is listed at its first. */
const allEntriesOf = (categories: readonly PickerCategory[]): readonly PickerEntry[] => categories
  .flatMap((c) => c.entries)
  .filter((e, i, all) => all.findIndex((o) => o.id === e.id) === i);

/** The picker's lists in each mode: its categories and every entry once. */
export const PICKER_LISTS: Readonly<Record<CategoryMode, { categories: readonly PickerCategory[]; allEntries: readonly PickerEntry[] }>> = {
  handWired: { categories: pickerCategoriesOf('handWired'), allEntries: allEntriesOf(pickerCategoriesOf('handWired')) },
  pcb: { categories: pickerCategoriesOf('pcb'), allEntries: allEntriesOf(pickerCategoriesOf('pcb')) },
};

/** The categories in the hand-wired lead order: what a question of membership reads, which no mode changes. */
const PICKER_CATEGORIES = PICKER_LISTS.handWired.categories;

/** Whether `id` is a category that holds a part of the board. */
export const isWallCategory = (id: string): boolean =>
  PICKER_CATEGORIES.find((c) => c.id === id)?.entries.some((e) => e.source === 'wall') ?? false;

/** The names of the categories `entry` stands under. */
const categoryNamesOf = (entry: PickerEntry): string[] =>
  PICKER_CATEGORIES.filter((c) => c.entries.some((e) => e.id === entry.id)).map((c) => c.name.toLowerCase());

/** Whether `entry` matches the search text: every word is in its name, its id, its kind or the name of a category it
 * stands under. */
export function entryMatches(entry: PickerEntry, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const categories = categoryNamesOf(entry);
  return words.every((w) => categories.some((c) => c.includes(w))
    || (entry.source === 'key' ? partMatches(entry.part, w) : wallGroupMatches(entry.group, w)));
}
