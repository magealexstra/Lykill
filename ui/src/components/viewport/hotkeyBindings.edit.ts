/**
 * hotkeyBindings.edit -- how the user rebinds a row of the table (`hotkeyBindings.ts`): a key tapped onto a row, with
 * its chord, becomes the row's override.
 *
 * A key already on another row that is live at the same time moves to the row being set: that row is left with no key,
 * marked with the name of the row that took it (`takenBy`), and waits. Two rows are live at the same time unless one is
 * live only with a selection and the other only with none. A mark goes when its taker is given another key.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { HotkeyBindId, HotkeyOverrides, KeyChord } from '@/types/keyboardTypes';
import { sameChord, type HotkeyTable, type HotkeyWhen } from './hotkeyBindings';

/** True when two rows can be live at the same moment. */
const overlap = (a: HotkeyWhen, b: HotkeyWhen): boolean => a === 'always' || b === 'always' || a === b;

/**
 * The override map with `id` bound to `key` pressed with `chord`. Any other row that holds that key and chord and is
 * live with `id` is left with no key. A key that is the row's one default key, with its default chord, takes the
 * override off.
 */
export function overridesWith(
  table: HotkeyTable, overrides: HotkeyOverrides, id: HotkeyBindId, key: string, chord: KeyChord,
): HotkeyOverrides {
  const target = table.rows.find((row) => row.id === id);
  if (!target) return overrides;
  const next: HotkeyOverrides = {};
  for (const row of table.rows) {
    const kept = overrides[row.id];
    if (!kept) continue;
    next[row.id] = kept.takenBy === id ? { key: kept.key, chord: kept.chord } : kept;
  }
  for (const row of table.rows) {
    if (row.id === id || !row.keys.includes(key) || !sameChord(row.chord, chord) || !overlap(row.when, target.when)) continue;
    next[row.id] = { key: null, chord: row.chord, takenBy: id };
  }
  if (target.defaultKeys.length === 1 && target.defaultKeys[0] === key && sameChord(target.defaultChord, chord)) delete next[id];
  else next[id] = { key, chord };
  return next;
}
