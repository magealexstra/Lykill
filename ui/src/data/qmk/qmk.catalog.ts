/**
 * The QMK key catalog: every key, assembled, with lookups.
 *
 * Pure data and lookups: no store imports, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { QMK_ARG_KEYS } from './qmk.args';
import { QMK_BOARD_KEYS } from './qmk.keys.board';
import { QMK_EXTRA_KEYS } from './qmk.keys.extra';
import { QMK_MEDIA_KEYS } from './qmk.keys.media';
import { QMK_TABS } from './qmk.tabs';
import type { QmkArgKey, QmkKey, QmkTabId } from './qmk.types';

/** Every key the overlay offers, in tab order. */
export const QMK_KEYS: readonly QmkKey[] = [...QMK_BOARD_KEYS, ...QMK_EXTRA_KEYS, ...QMK_MEDIA_KEYS];

const KEY_BY_NAME = new Map<string, QmkKey>();
for (const key of QMK_KEYS) {
  KEY_BY_NAME.set(key.name, key);
  for (const alias of key.aliases) KEY_BY_NAME.set(alias, key);
}

const ARG_KEY_BY_NAME = new Map<string, QmkArgKey>();
for (const key of QMK_ARG_KEYS) {
  ARG_KEY_BY_NAME.set(key.name, key);
  for (const alias of key.aliases) ARG_KEY_BY_NAME.set(alias, key);
}

/** A key by its QMK name or any alias (`KC_ENT`, `KC_ENTER`); undefined when the catalog has no such key. */
export function findQmkKey(nameOrAlias: string): QmkKey | undefined {
  return KEY_BY_NAME.get(nameOrAlias);
}

/** A key that takes arguments, by its function name or any alias (`LT`, `CTL_T`). */
export function findQmkArgKey(nameOrAlias: string): QmkArgKey | undefined {
  return ARG_KEY_BY_NAME.get(nameOrAlias);
}

/** The keys of one tab, in order. */
export function qmkKeysOfTab(tab: QmkTabId): QmkKey[] {
  return QMK_KEYS.filter((key) => key.tab === tab);
}

/** The tabs that hold at least one key. */
export const QMK_TABS_IN_USE = QMK_TABS.filter((tab) => QMK_KEYS.some((key) => key.tab === tab.id));
