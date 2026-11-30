/**
 * layouts.keymap -- the layout assigner: a language and an arrangement laid on a board's keymap.
 *
 * A board with no keymap gets one: every key with a typing position takes the layout's key for that position. A
 * keymap that names no layout is READ as the one chosen: the keymap takes the choice and keeps every key (the
 * keys with no binding take the layout's). A keymap that names its layout is CONVERTED to the one chosen: each base
 * layer key the old layout places moves to the key the new one places at the same position, a tap-hold's tap key
 * with it; every other key (a modifier, a layer key, a shortcut) and every key assigned by
 * hand stays as it is.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { findQmkArgKey, type QmkArgKey, type QmkKey } from '@/data/qmk';
import type { LykillBoard, LykillHand, LykillHandAssignment, LykillKeymap } from '@/types/lykillBoard';
import { canonicalKey, keycapCharacters, keycapShifted, placementOf, positionKeysOf, type Placement } from './layouts.placement';
import { LATIN_ARRANGEMENTS } from './layouts.latin';
import { TYPING_LANGUAGES } from './layouts.languages';
import type { TypingArrangement, TypingLanguage } from './types';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';

/** The language registered under `id`. */
export const findLanguage = (id: string): TypingLanguage | undefined => TYPING_LANGUAGES.find((l) => l.id === id);

/** The arrangements `language` takes: its own (its standard first), then every Latin one when its script is Latin. */
export const arrangementsOf = (language: TypingLanguage): readonly TypingArrangement[] =>
  language.latin ? [...language.ownArrangements, ...LATIN_ARRANGEMENTS] : language.ownArrangements;

const findArrangement = (language: TypingLanguage, id: string): TypingArrangement | undefined =>
  arrangementsOf(language).find((a) => a.id === id);

/** A keymap's layout as data; `arrangement` null when the keymap names a language only. */
interface KeymapLayout {
  language: TypingLanguage;
  arrangement: TypingArrangement | null;
}

/** The ids of the layout `keymap` is in: what it names, else English (US) QWERTY, which a keymap that names nothing is
 * by construction (QMK's keycodes are US positions); null with no keymap. */
export function keymapLayoutIds(keymap: LykillKeymap | undefined): { language: string; arrangement: string | null } | null {
  if (!keymap) return null;
  if (!keymap.language) return { language: 'en', arrangement: 'qwerty' };
  return { language: keymap.language, arrangement: keymap.arrangement ?? null };
}

/** The layout `keymap` is in (`keymapLayoutIds`): null with no keymap, a refusal when it names one no layout has. */
function keymapLayoutOf(keymap: LykillKeymap | undefined): KeymapLayout | null | { refusal: string } {
  const ids = keymapLayoutIds(keymap);
  if (!ids) return null;
  const language = findLanguage(ids.language);
  if (!language) return { refusal: `the keymap names the language '${ids.language}', which no layout has` };
  if (!ids.arrangement) return { language, arrangement: null };
  const arrangement = findArrangement(language, ids.arrangement);
  if (!arrangement) {
    return { refusal: `the keymap names the arrangement '${ids.arrangement}', which ${language.name} does not have` };
  }
  return { language, arrangement };
}

/** Why the open board's keymap names a layout the app cannot read, or null when it can (or names none). */
export function keymapLayoutProblem(keymap: LykillKeymap | undefined): string | null {
  const layout = keymapLayoutOf(keymap);
  return layout && 'refusal' in layout ? `The ${layout.refusal}` : null;
}

/** The keymap's layout by name (`German, Neo2`), or null when it names none or one no layout has. */
export function keymapLayoutName(keymap: LykillKeymap | undefined): string | null {
  const layout = keymapLayoutOf(keymap);
  if (!layout || 'refusal' in layout) return null;
  return layout.arrangement ? `${layout.language.name}, ${layout.arrangement.name}` : layout.language.name;
}

/** What a keymap's keys print on their keycaps. */
export interface KeymapKeycaps {
  /** The character each key prints in the keymap's language, by QMK's canonical key name. */
  characters: ReadonlyMap<string, string>;
  /** The character each key types with Shift in the keymap's language, by QMK's canonical key name: a key with one character has none. */
  shifted: ReadonlyMap<string, string>;
}

const keycapCache = new Map<string, KeymapKeycaps>();

/** The keymap's keycaps (`KeymapKeycaps`); null when the keymap names no language (a key prints QMK's own legend). */
export function keymapKeycaps(keymap: LykillKeymap | undefined): KeymapKeycaps | null {
  const layout = keymapLayoutOf(keymap);
  if (!layout || 'refusal' in layout) return null;
  const { language, arrangement } = layout;
  const id = `${language.id}|${arrangement?.id ?? ''}`;
  const cached = keycapCache.get(id);
  if (cached) return cached;
  const keycaps: KeymapKeycaps = {
    characters: keycapCharacters(language, arrangement),
    shifted: keycapShifted(language, arrangement),
  };
  keycapCache.set(id, keycaps);
  return keycaps;
}

/**
 * The second character a keycap of `key` carries above its first (`;` over `:`), or null when it carries one. In the
 * keymap's language when the language places a character on the key (`keycaps`), else the US character QMK's catalog
 * gives the key (all of it when the keymap names no language).
 */
export function shiftedCharacterOf(keycaps: KeymapKeycaps | null, key: QmkKey): string | null {
  if (keycaps?.characters.has(key.name)) return keycaps.shifted.get(key.name) ?? null;
  return key.shift ?? null;
}

const positionKeyCache = new Map<string, ReadonlyMap<string, string | null>>();

/**
 * The key the keymap's layout places at each typing position, by the position's own US key name (QWERTY's `KC_D` names
 * the home-row position right of S): what the 100% board's letters, digits and punctuation cells hold. Null when the
 * keymap names no arrangement (the cells stay QWERTY's); a position the layout leaves empty maps to null.
 */
export function keymapPositionKeys(keymap: LykillKeymap | undefined): ReadonlyMap<string, string | null> | null {
  const layout = keymapLayoutOf(keymap);
  if (!layout || 'refusal' in layout || !layout.arrangement) return null;
  const { language, arrangement } = layout;
  const id = `${language.id}|${arrangement.id}`;
  const cached = positionKeyCache.get(id);
  if (cached) return cached;
  const keys = positionKeysOf(placementOf(language, arrangement));
  positionKeyCache.set(id, keys);
  return keys;
}

// ---------------------------------------------------------------------------
// Laying a layout on a board's keys by position
// ---------------------------------------------------------------------------

/** The grid column of each finger column (QWERTY's: the left pinky on Q, the right pointer on J); -1 is left of Q. */
const GRID_COLUMN: Record<LykillHand, Partial<Record<AnatomicalColumnType, number>>> = {
  left: { xpi: -1, pi: 0, ri: 1, mi: 2, po: 3, xpo: 4 },
  right: { xpo: 5, po: 6, mi: 7, ri: 8, pi: 9, xpi: 10, xpi1: 11 },
};

/** The keys round the typing block that every layout shares, where the grid places no character. */
const FRAME_KEYS: Record<LykillHand, Record<string, string>> = {
  left: { '1:-1': 'KC_TAB', '2:-1': 'KC_CAPS', '3:-1': 'KC_LSFT' },
  right: { '3:10': 'KC_RSFT' },
};

/** The thumbs' keys, the primary thumb first: the layouts' modifier row, its Space and Enter on the primaries. */
const THUMB_KEYS: Record<LykillHand, readonly string[]> = {
  left: ['KC_SPC', 'KC_BSPC', 'KC_TAB', 'KC_LGUI', 'KC_LALT', 'KC_LCTL'],
  right: ['KC_ENT', 'KC_SPC', 'KC_RALT', 'KC_RGUI', 'KC_RCTL'],
};

/** The key `placement` gives grid row `row` (0 the number row, 2 the home row) of grid column `col` on `hand`. */
function keyAtPosition(placement: Placement, hand: LykillHand, col: number, row: number): string | undefined {
  if (row < 0 || row > 3) return undefined;
  // The number row sits half a key left: its first key is left of the 1 above Q.
  const cell = row === 0 ? placement[0]?.[col + 1] : col >= 0 ? placement[row]?.[col] : null;
  return cell ?? FRAME_KEYS[hand][`${row}:${col}`];
}

/** One hand's keys with their layout keys: each finger column's keys by row from its home key, then the thumbs. */
function handBindings(
  board: LykillBoard, placement: Placement, hand: LykillHand, assigned: LykillHandAssignment, out: Record<string, string>,
): void {
  const yOf = new Map(board.switches.map((s) => [s.id, s.y]));
  for (const [column, keys] of Object.entries(assigned.columns) as [AnatomicalColumnType, string[]][]) {
    const col = GRID_COLUMN[hand][column];
    const home = assigned.homeKeys[column];
    if (col === undefined || home === undefined) continue;
    // Farthest from the palm first: a key's row is its rank less the home key's, the home row being grid row 2.
    const ordered = [...keys].sort((a, b) => (yOf.get(b) ?? 0) - (yOf.get(a) ?? 0));
    const homeRank = ordered.indexOf(home);
    ordered.forEach((id, rank) => {
      const key = keyAtPosition(placement, hand, col, 2 + rank - homeRank);
      if (key) out[id] = key;
    });
  }
  const thumbs = assigned.primaryThumb
    ? [assigned.primaryThumb, ...assigned.thumbs.filter((id) => id !== assigned.primaryThumb)]
    : assigned.thumbs;
  thumbs.forEach((id, i) => {
    const key = THUMB_KEYS[hand][i];
    if (key) out[id] = key;
  });
}

/** Every key of `board` with a typing position, bound to `placement`'s key there; a refusal when the board has none. */
function bindingsByPosition(
  board: LykillBoard, placement: Placement,
): { bindings: Record<string, string> } | { refusal: string } {
  const hands = board.assignment?.hands;
  if (!hands) {
    return {
      refusal: `board '${board.id}' has no finger assignment, so its keys have no typing positions to lay a layout by; `
        + 'assign its fingers with Homing first',
    };
  }
  const bindings: Record<string, string> = {};
  for (const hand of ['left', 'right'] as const) {
    const assigned = hands[hand];
    if (assigned) handBindings(board, placement, hand, assigned, bindings);
  }
  return { bindings };
}

// ---------------------------------------------------------------------------
// Converting a keymap's base layer from one layout to another
// ---------------------------------------------------------------------------

/** A tap-hold: a key whose tap types its basic key (a layer tap, a mod-tap). */
const isTapHold = (argKey: QmkArgKey): boolean => argKey.name === 'LT' || argKey.name === 'MT' || argKey.name.endsWith('_T');

/** The top-level comma-separated segments of `text`, as written; a comma inside parentheses is the inner call's. */
function segmentsOf(text: string): string[] {
  const segments: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')') depth -= 1;
    else if (text[i] === ',' && depth === 0) {
      segments.push(text.slice(from, i));
      from = i + 1;
    }
  }
  segments.push(text.slice(from));
  return segments;
}

/** `binding` with its layout key moved by `moves` (a basic key, or a tap-hold's tap key); null when it holds none. */
function movedBinding(binding: string, moves: ReadonlyMap<string, string>): string | null {
  const text = binding.trim();
  const direct = moves.get(canonicalKey(text));
  if (direct !== undefined) return direct;
  const call = /^([A-Z][A-Z0-9_]*)\((.*)\)$/.exec(text);
  const argKey = call ? findQmkArgKey(call[1]) : undefined;
  if (!call || !argKey || !isTapHold(argKey)) return null;
  const tap = argKey.args.indexOf('basicKeycode');
  const segments = segmentsOf(call[2]);
  const written = segments[tap];
  const moved = written === undefined ? undefined : moves.get(canonicalKey(written.trim()));
  if (written === undefined || moved === undefined) return null;
  segments[tap] = written.replace(written.trim(), moved);
  return `${call[1]}(${segments.join(',')})`;
}

/** The key each key of `from` moves to: the key `to` places at the same position; a position `to` leaves is no move. */
function keyMoves(from: Placement, to: Placement): Map<string, string> {
  const moves = new Map<string, string>();
  from.forEach((cells, row) => cells.forEach((cell, col) => {
    const target = to[row]?.[col];
    if (cell && target && !moves.has(canonicalKey(cell))) moves.set(canonicalKey(cell), target);
  }));
  return moves;
}

/** A keymap written by the assigner, and what it did, for the log. */
interface LaidKeymap {
  keymap: LykillKeymap;
  /** What the write did, one sentence. */
  summary: string;
}

/**
 * True when choosing `languageId` and `arrangementId` rewrites keys of `keymap` (it names its layout and the choice
 * is another), so the choice is confirmed first.
 */
export function layoutChoiceRewrites(keymap: LykillKeymap | undefined, languageId: string, arrangementId: string | null): boolean {
  const ids = keymapLayoutIds(keymap);
  return Boolean(ids?.arrangement) && arrangementId !== null
    && (ids?.language !== languageId || ids.arrangement !== arrangementId);
}

/**
 * THE LAYOUT ASSIGNER: `board`'s keymap with language `languageId` and arrangement `arrangementId` chosen. A board with
 * no keymap gets one laid by position (null: the language's standard arrangement). A keymap that names nothing is in
 * English (US) QWERTY by construction (`keymapLayoutIds`), so its first pick converts from that; a keymap that names
 * a language and no arrangement is read as the choice, its unbound keys laid by position. For a keymap in a layout, an
 * arrangement chosen converts its keys, and a language chosen alone (null) rewrites nothing: the keymap keeps its
 * arrangement when the new language has it and has none otherwise. A refusal names why nothing was written.
 */
export function keymapWithLayout(
  board: LykillBoard, languageId: string, arrangementId: string | null,
): LaidKeymap | { refusal: string } {
  const language = findLanguage(languageId);
  if (!language) return { refusal: `no layout has the language '${languageId}'` };
  const named = arrangementId === null ? null : findArrangement(language, arrangementId);
  if (named === undefined) return { refusal: `${language.name} has no arrangement '${arrangementId}'` };
  const keymap = board.keymap;

  if (!keymap) {
    const arrangement = named ?? arrangementsOf(language)[0];
    const laid = bindingsByPosition(board, placementOf(language, arrangement));
    if ('refusal' in laid) return laid;
    const { bindings } = laid;
    return {
      keymap: { sourceFormat: 'qmk', layers: [{ name: '0', bindings }], language: language.id, arrangement: arrangement.id },
      summary: `laid ${language.name}, ${arrangement.name} on ${Object.keys(bindings).length} keys of '${board.id}'`,
    };
  }

  const from = keymapLayoutOf(keymap);
  if (from && 'refusal' in from) return from;

  if (!from?.arrangement) {
    const read: LykillKeymap = { ...keymap, language: language.id, arrangement: named?.id };
    if (!named) return { keymap: read, summary: `the keymap of '${board.id}' is read as ${language.name}` };
    const laid = bindingsByPosition(board, placementOf(language, named));
    const base = keymap.layers[0]?.bindings ?? {};
    const unbound = 'refusal' in laid ? {} : Object.fromEntries(Object.entries(laid.bindings).filter(([id]) => !base[id]));
    const layers = [{ ...(keymap.layers[0] ?? { name: '0' }), bindings: { ...base, ...unbound } }];
    return {
      keymap: { ...read, layers },
      summary: `the keymap of '${board.id}' is read as ${language.name}, ${named.name}; `
        + ('refusal' in laid
          ? `no key was laid by position: ${laid.refusal}`
          : `${Object.keys(unbound).length} unbound keys laid by position`),
    };
  }

  // A language chosen alone never rewrites a key: the keymap keeps its arrangement when the new language has it, else
  // the keymap has no arrangement and is read as the language alone.
  if (!named) {
    const kept = arrangementsOf(language).some((a) => a.id === from.arrangement?.id) ? from.arrangement : undefined;
    return {
      keymap: { ...keymap, language: language.id, arrangement: kept?.id },
      summary: `the keymap of '${board.id}' is read as ${language.name}${kept ? `, ${kept.name}` : ' alone, with no arrangement'}`,
    };
  }
  const arrangement = named;
  const moves = keyMoves(placementOf(from.language, from.arrangement), placementOf(language, arrangement));
  const byHand = new Set(keymap.handAssigned ?? []);
  let rewritten = 0;
  const base = keymap.layers[0];
  const bindings = Object.fromEntries(Object.entries(base?.bindings ?? {}).map(([id, binding]) => {
    const moved = byHand.has(id) ? null : movedBinding(binding, moves);
    if (moved === null || moved === binding) return [id, binding];
    rewritten += 1;
    return [id, moved];
  }));
  const layers = [{ ...(base ?? { name: '0' }), bindings }];
  return {
    keymap: { ...keymap, layers, language: language.id, arrangement: arrangement.id },
    summary: `converted the keymap of '${board.id}' to ${language.name}, ${arrangement.name}: ${rewritten} keys rewritten, `
      + `${byHand.size} assigned by hand kept`,
  };
}
