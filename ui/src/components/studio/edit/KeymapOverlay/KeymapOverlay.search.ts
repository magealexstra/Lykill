/**
 * KeymapOverlay.search -- the overlay's search: which keys a typed text lights, and the tab of the closest.
 *
 * A key matches when a name it goes by (its symbol, the character it prints in the keymap's language, its label, its
 * QMK name and aliases without the `KC_` or `QK_` prefix) is the text, starts with it, or holds a word that starts
 * with it: "e" lights Enter, E, Equals, End and Esc, and narrows as more is typed; "play" lights Play/Pause; with
 * Japanese chosen the kana chi lights the key that prints it. The closest match is the best rank (exact, then a name that
 * starts with the text, then a word that does), the first of the catalog's order among equals.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeymapKeycaps } from '@/data/layouts';
import { QMK_KEYS, type QmkKey, type QmkTabId } from '@/data/qmk';

/** The character each basic key prints in the keymap's language (`keymapKeycaps`); null when it names no language. */
export type KeymapCharacters = KeymapKeycaps['characters'] | null;

/** The key as a keymap writes it: the shortest name QMK gives it (`KC_ENT`), else its own. */
export const bindingOfKey = (key: QmkKey): string => key.aliases[0] ?? key.name;

/**
 * What a key prints, as its keycap prints it: the character the keymap's language places on it (`KC_Y` prints Z in
 * German, a kana in Japanese), else QMK's symbol. Only a basic key the language places carries a character.
 */
export const printedSymbol = (key: QmkKey, characters: KeymapCharacters): string =>
  characters?.get(key.name) ?? key.symbol;

const PREFIX = /^(?:KC|QK)_/;

function termsOf(key: QmkKey, characters: KeymapCharacters): string[] {
  const names = [key.name, ...key.aliases].map((n) => n.replace(PREFIX, ''));
  return [key.symbol, printedSymbol(key, characters), key.label, ...names].map((t) => t.toLowerCase());
}

/** 0 exact, 1 starts with the text, 2 a word starts with it, null no match. `text` is lowercase and not empty. */
function rankOf(key: QmkKey, text: string, characters: KeymapCharacters): number | null {
  let best: number | null = null;
  for (const term of termsOf(key, characters)) {
    let rank: number | null = null;
    if (term === text) rank = 0;
    else if (term.startsWith(text)) rank = 1;
    else {
      for (let at = term.indexOf(text, 1); at !== -1; at = term.indexOf(text, at + 1)) {
        if (!/[a-z0-9]/.test(term.charAt(at - 1))) { rank = 2; break; }
      }
    }
    if (rank !== null && (best === null || rank < best)) best = rank;
    if (best === 0) break;
  }
  return best;
}

/** What a typed text lights. */
interface KeySearch {
  /** The names of the keys lit (`QmkKey.name`). */
  readonly lit: ReadonlySet<string>;
  /** The tabs that hold a lit key. */
  readonly tabs: ReadonlySet<QmkTabId>;
  /** The tab of the closest match, null with no match. */
  readonly closestTab: QmkTabId | null;
  /** The tabs holding a match of the closest rank. */
  readonly closestTabs: ReadonlySet<QmkTabId>;
}

const NO_SEARCH: KeySearch = { lit: new Set(), tabs: new Set(), closestTab: null, closestTabs: new Set() };

/** The keys `text` lights, a key matched by what it prints in the keymap's language too; nothing for an empty text. */
export function searchKeys(text: string, characters: KeymapCharacters): KeySearch {
  const q = text.trim().toLowerCase();
  if (q === '') return NO_SEARCH;
  const lit = new Set<string>();
  const tabs = new Set<QmkTabId>();
  const bestTabs = new Set<QmkTabId>();
  let bestRank = 3;
  let closestTab: QmkTabId | null = null;
  for (const key of QMK_KEYS) {
    const rank = rankOf(key, q, characters);
    if (rank === null) continue;
    lit.add(key.name);
    tabs.add(key.tab);
    if (rank < bestRank) {
      bestRank = rank;
      closestTab = key.tab;
      bestTabs.clear();
    }
    if (rank === bestRank) bestTabs.add(key.tab);
  }
  return { lit, tabs, closestTab, closestTabs: bestTabs };
}

/** The tab to show after the text changed: the current one when it holds a match as close as any, else the closest's. */
export function tabAfterSearch(search: KeySearch, current: QmkTabId): QmkTabId {
  if (search.closestTab === null || search.closestTabs.has(current)) return current;
  return search.closestTab;
}
