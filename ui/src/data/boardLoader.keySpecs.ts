/**
 * boardLoader.keySpecs -- the board file's spec table. Most keys of a board share one switch, socket, cap profile and cap
 * size, so a file holds them once: `keySpecs`, a list of entries (`LykillKeySpec`) whose first is the most common, and a
 * key names its entry (`spec`) only when it takes another. The table is the file's alone: `expandKeySpecs` lays each
 * key's fields back into it at load (every reader sees a key's own `part`, `socket`, `keycapProfile`, `unitWidth` and
 * `unitHeight`), and `poolKeySpecs` builds the table from the keys' own fields at a save. A file with no table holds
 * the fields on its keys and loads as it is.
 *
 * Pure rules over plain records: the app's loader and the board-write server (node side) both import them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillKeySpec } from '../types/lykillBoard.keyPart';

/** The fields of a key a spec entry holds. */
export const KEY_SPEC_FIELDS = ['part', 'socket', 'keycapProfile', 'unitWidth', 'unitHeight'] as const;

type Record_ = Record<string, unknown>;

/** The spec fields `key` holds, those it names only. */
function ownSpecOf(key: Record_): Record_ {
  const own: Record_ = {};
  for (const field of KEY_SPEC_FIELDS) if (key[field] !== undefined) own[field] = key[field];
  return own;
}

/** `object` without the named fields. */
function withoutFields<T extends object>(object: T, fields: readonly string[]): Record_ {
  return Object.fromEntries(Object.entries(object).filter(([name]) => !fields.includes(name)));
}

/**
 * The board with the spec table laid into its keys: each key takes the fields of its entry (`spec`, else the first) where
 * it names none of its own, and the board carries neither the table nor any key's `spec`. A board with no table comes
 * back as it is.
 */
export function expandKeySpecs<T extends object>(board: T): T {
  const { keySpecs, switches } = board as Record_;
  if (!Array.isArray(keySpecs) || !Array.isArray(switches)) return board;
  const expanded = switches.map((key: Record_) => {
    const entry = (keySpecs[typeof key.spec === 'number' ? key.spec : 0] ?? {}) as Record_;
    const next = withoutFields(key, ['spec']);
    for (const field of KEY_SPEC_FIELDS) if (next[field] === undefined && entry[field] !== undefined) next[field] = entry[field];
    return next;
  });
  return { ...withoutFields(board, ['keySpecs']), switches: expanded } as T;
}

/** The spec table of `keys` and each key's entry in it: entries in first-seen order but the most common first (the first of equals). */
function specTableOf(keys: readonly Record_[]): { table: Record_[]; entryOf: number[] } {
  const table: Record_[] = [];
  const counts: number[] = [];
  const indexOf = new Map<string, number>();
  const entryOf = keys.map((key) => {
    const own = ownSpecOf(key);
    const name = JSON.stringify(KEY_SPEC_FIELDS.map((field) => own[field] ?? null));
    let index = indexOf.get(name);
    if (index === undefined) {
      index = table.length;
      indexOf.set(name, index);
      table.push(own);
      counts.push(0);
    }
    counts[index] += 1;
    return index;
  });
  const first = counts.reduce((best, count, i) => (count > counts[best] ? i : best), 0);
  const order = [first, ...table.map((_, i) => i).filter((i) => i !== first)];
  const rank = new Map(order.map((from, to) => [from, to]));
  return { table: order.map((i) => table[i]), entryOf: entryOf.map((i) => rank.get(i) as number) };
}

/**
 * The spec most keys of `keys` hold, when it names something and at least two keys hold it; null when no spec is shared
 * (a board whose keys name nothing, or each its own). It is the table's first entry (`poolKeySpecs`), and the switch,
 * socket and cap profile the board takes as its own at load.
 */
export function mostCommonKeySpec(keys: readonly object[]): LykillKeySpec | null {
  const { table, entryOf } = specTableOf(keys as readonly Record_[]);
  const shared = entryOf.filter((entry) => entry === 0).length >= 2;
  return shared && Object.keys(table[0] ?? {}).length > 0 ? (table[0] as LykillKeySpec) : null;
}

/**
 * The board with its keys' spec fields pooled into the table: the distinct specs the keys hold (a key's `part`,
 * `socket`, `keycapProfile`, `unitWidth`, `unitHeight`, each only where it names one), the most common first; each key
 * loses those fields and names its entry (`spec`) when it is not the first. A board whose keys share no spec comes back
 * with its keys as they are (`mostCommonKeySpec`). The board's keys are read as `expandKeySpecs` leaves them: a board
 * that still holds a table is expanded first.
 */
export function poolKeySpecs<T extends object>(board: T): T {
  const flat = expandKeySpecs(board) as Record_;
  const { switches } = flat;
  if (!Array.isArray(switches) || mostCommonKeySpec(switches) === null) return flat as T;
  const { table, entryOf } = specTableOf(switches as Record_[]);
  const pooled = (switches as Record_[]).map((key, i) => {
    const next = withoutFields(key, KEY_SPEC_FIELDS);
    if (entryOf[i] !== 0) next.spec = entryOf[i];
    return next;
  });
  return Object.fromEntries(Object.entries(flat).flatMap(([name, value]) => (
    name === 'switches' ? [['keySpecs', table], [name, pooled]] : [[name, value]]
  ))) as T;
}
