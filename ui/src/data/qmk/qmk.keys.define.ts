/**
 * The QMK key catalog: the row form the key tables are written in.
 *
 * A row is [name, aliases (space separated), symbol, label (empty: the symbol), legend, shift].
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { QmkKey, QmkTabId } from './qmk.types';

export type QmkRow = readonly [
  name: string,
  aliases: string,
  symbol: string,
  label?: string,
  legend?: string,
  shift?: string,
];

/** Turns a table of rows of one tab into keys. */
export function defineKeys(tab: QmkTabId, rows: readonly QmkRow[]): QmkKey[] {
  return rows.map(([name, aliases, symbol, label, legend, shift]) => ({
    name,
    aliases: aliases === '' ? [] : aliases.split(' '),
    symbol,
    label: label === undefined || label === '' ? symbol : label,
    tab,
    ...(legend === undefined || legend === '' ? {} : { legend }),
    ...(shift === undefined || shift === '' ? {} : { shift }),
  }));
}
