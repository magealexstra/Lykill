/**
 * A hand's pose kept between edits. A board is posed once and stands until something it is posed from changes: the
 * user's move of a key is laid on that pose and is no part of it. What is kept is the pose before those moves, under
 * a key of everything it was made from (`contentKeyOf`), the moves taken off first (`posedOverrides`). The same key
 * means the same inputs, value for value, so a kept pose is the one a new run would give.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyOverride } from '@/types/keyboardTypes.keyOverride';

/** The fields of a key's override that are its move; every other field (its finger, its part, its size) the pose is
 * made from. */
const MOVE_FIELDS: ReadonlySet<string> = new Set(['offsetX', 'offsetY', 'offsetZ', 'rotX', 'rotY', 'rotZ']);

/** What of `overrides` a pose is made from: every key's move taken off but for the keys in `keepMoves`; a key left
 * with nothing has no entry. */
export function posedOverrides(
  overrides: Readonly<Record<string, KeyOverride>>, keepMoves: ReadonlySet<string>,
): Record<string, KeyOverride> {
  const out: Record<string, KeyOverride> = {};
  for (const [keyId, override] of Object.entries(overrides)) {
    const rest = Object.fromEntries(Object.entries(override)
      .filter(([field]) => keepMoves.has(keyId) || !MOVE_FIELDS.has(field)));
    if (Object.keys(rest).length > 0) out[keyId] = rest;
  }
  return out;
}

/**
 * THE NAMES OF THE TEXTS. An object's text is written with each object inside it standing as its name, so a text is one
 * level deep and short; a name is given to each distinct text once (`nameOfText`), so two objects share a name exactly
 * when their texts, read all the way down, are the same. The names of one generation are never given again: when the
 * table grows past `NAMED_TEXTS_LIMIT`, a new generation starts with an empty table (and an empty `nameOf`), and a key
 * of the old one matches nothing new.
 */
let generation = 0;
let namedTexts = new Map<string, string>();
const NAMED_TEXTS_LIMIT = 20000;

/** The name of a one-level text (see above): every name begins with `#`, which no other part of a text does. */
function nameOfText(text: string): string {
  let name = namedTexts.get(text);
  if (name === undefined) {
    name = `#${generation}.${namedTexts.size}`;
    namedTexts.set(text, name);
  }
  return name;
}

/**
 * The name of each plain array and plain object already walked, by identity (`null`: it holds what a text cannot stand
 * for). The pose's inputs are the store's and the board's data, never changed in place: a change is a new object, so
 * an object seen before holds the name it had, and only the fresh objects of a call (the wrappers the pose's settings
 * and the board are given in) are walked again. A map, a set and a typed array are walked every time, and so is every
 * object that holds one: those are the values code fills in place.
 */
let nameOf = new WeakMap<object, string | null>();

/** How many maps, sets and typed arrays the walks have read: an object whose walk read one is not kept. */
let fillableReads = 0;

/** Whether `v` is an array or an object of no class: the values `nameOf` keeps. */
const isPlain = (v: object): boolean => {
  if (Array.isArray(v)) return true;
  const proto: unknown = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

/**
 * A key two values share exactly when they hold the same data in the same order: numbers, strings, booleans, arrays,
 * plain objects, maps, sets and typed arrays, to any depth. `null` when the value holds anything a text cannot stand
 * for (a function, an instance of another class, a loop back to itself); such a value is not kept under any key.
 * An object's key is the name of its text (see THE NAMES OF THE TEXTS). A plain array or object's name is the same
 * wherever it stands (a loop through it is a loop of its own), so it is kept by identity (`nameOf`) unless it holds a
 * value filled in place.
 */
export function contentKeyOf(value: unknown): string | null {
  if (namedTexts.size > NAMED_TEXTS_LIMIT) {
    generation++;
    namedTexts = new Map();
    nameOf = new WeakMap();
  }
  const open = new Set<object>();
  const walk = (v: unknown): string | null => {
    if (v === null) return 'null';
    if (v === undefined) return 'undef';
    if (typeof v === 'number') return Object.is(v, -0) ? '-0' : String(v);
    if (typeof v === 'string') return JSON.stringify(v);
    if (typeof v === 'boolean') return v ? 'T' : 'F';
    if (typeof v !== 'object' || open.has(v)) return null;
    const plain = isPlain(v);
    if (plain) {
      const kept = nameOf.get(v);
      if (kept !== undefined) return kept;
    } else if (v instanceof Map || v instanceof Set || ArrayBuffer.isView(v)) {
      fillableReads++;
    }
    const readsBefore = fillableReads;
    open.add(v);
    let text: string | null;
    try {
      text = textOfObject(v, walk);
    } finally {
      open.delete(v);
    }
    const name = text === null ? null : nameOfText(text);
    if (plain && fillableReads === readsBefore) nameOf.set(v, name);
    return name;
  };
  return walk(value);
}

/** One object's one-level text, each value inside it as `walk` gives it (an object by its name); `null` when any of
 * them has none. */
function textOfObject(v: object, walk: (item: unknown) => string | null): string | null {
  if (Array.isArray(v)) {
    let text = '[';
    for (const item of v) {
      const t = walk(item);
      if (t === null) return null;
      text += t + ',';
    }
    return text + ']';
  }
  if (v instanceof Map) {
    let text = 'M{';
    for (const [k, item] of v) {
      const tk = walk(k);
      if (tk === null) return null;
      const t = walk(item);
      if (t === null) return null;
      text += tk + '>' + t + ',';
    }
    return text + '}';
  }
  if (v instanceof Set) {
    let text = 'S{';
    for (const item of v) {
      const t = walk(item);
      if (t === null) return null;
      text += t + ',';
    }
    return text + '}';
  }
  if (ArrayBuffer.isView(v) && !(v instanceof DataView)) return `A[${Array.prototype.join.call(v, ',')}]`;
  if (!isPlain(v)) return null;
  let text = '{';
  for (const [k, item] of Object.entries(v)) {
    const t = walk(item);
    if (t === null) return null;
    text += JSON.stringify(k) + ':' + t + ',';
  }
  return text + '}';
}

/** The last `limit` values by key, the least lately read dropped first. */
export function createKept<T>(limit: number): { take: (key: string, make: () => T) => T } {
  const held = new Map<string, T>();
  return {
    take(key, make) {
      const hit = held.get(key);
      if (hit !== undefined) {
        held.delete(key);
        held.set(key, hit);
        return hit;
      }
      const made = make();
      held.set(key, made);
      if (held.size > limit) held.delete(held.keys().next().value as string);
      return made;
    },
  };
}
