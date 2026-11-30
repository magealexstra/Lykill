/**
 * layouts.shifted -- the SHIFTED characters of each host layout: for each key position (the grid of `types.ts`,
 * QWERTY's columns) the character the key types with Shift held, where a keycap of that layout carries a second
 * character. A position with none is an empty string: a letter (its keycap prints the capital, `keycapCharacters`)
 * and a key with one character (Space, a kana with no second legend).
 *
 * One grid per host layout, in the shape of the layout's `characters` or arrangement `matrix`: a language's own
 * grid sits beside its characters (`layouts.languages.ts`), a host arrangement's beside its matrix. A Latin
 * arrangement has none: it moves keys, and each key keeps the shifted character its position has on the language's
 * host.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyGrid } from './types';

/** A grid row of `width` empty positions with `shifted` (by column) in place. */
function row(width: number, shifted: Readonly<Record<number, string>> = {}): string[] {
  return Array.from({ length: width }, (_, col) => (Object.hasOwn(shifted, col) ? shifted[col] : ''));
}

/** The US ANSI keys' Shift characters: the number row's symbols, the brackets, colon, double quote and pipe. */
export const US_SHIFTED: KeyGrid = [
  ['~', '!', '@', '#', '$', '%', '^', '&', '*', '(', ')', '_', '+'],
  row(12, { 10: '{', 11: '}' }),
  row(12, { 9: ':', 10: '"', 11: '|' }),
  row(10, { 7: '<', 8: '>', 9: '?' }),
];

export const QWERTZ_SHIFTED: KeyGrid = [
  ['°', '!', '"', '§', '$', '%', '&', '/', '(', ')', '=', '?', '`'],
  row(12, { 11: '*' }),
  row(12, { 11: "'" }),
  row(10, { 7: ';', 8: ':', 9: '_' }),
];

export const NEO2_SHIFTED: KeyGrid = [
  ['ˇ', '°', '§', 'ℓ', '»', '«', '$', '€', '„', '“', '”', '—', '¸'],
  row(12, { 11: '~' }),
  row(12),
  row(10, { 7: '–', 8: '•' }),
];

export const AZERTY_SHIFTED: KeyGrid = [
  ['', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '°', '+'],
  row(12, { 10: '¨', 11: '£' }),
  row(12, { 11: 'µ' }),
  row(10, { 6: '?', 7: '.', 8: '/', 9: '§' }),
];

export const BEPO_SHIFTED: KeyGrid = [
  row(13, { 0: '#' }),
  row(12, { 11: '¨' }),
  row(12, { 4: ';' }),
  row(10, { 4: ':', 5: '?' }),
];

export const SPANISH_SHIFTED: KeyGrid = [
  ['ª', '!', '"', '·', '$', '%', '&', '/', '(', ')', '=', '?', '¿'],
  row(12, { 10: '^', 11: '*' }),
  row(12, { 10: '¨' }),
  row(10, { 7: ';', 8: ':', 9: '_' }),
];

export const SPANISH_LATIN_SHIFTED: KeyGrid = [
  ['°', '!', '"', '#', '$', '%', '&', '/', '(', ')', '=', '?', '¡'],
  row(12, { 10: '¨', 11: '*' }),
  row(12, { 10: '[', 11: ']' }),
  row(10, { 7: ';', 8: ':', 9: '_' }),
];

export const BRAZILIAN_SHIFTED: KeyGrid = [
  ['"', '!', '@', '#', '$', '%', '¨', '&', '*', '(', ')', '_', '+'],
  row(12, { 10: '`', 11: '{' }),
  row(12, { 10: '^', 11: '}' }),
  row(11, { 7: '<', 8: '>', 9: ':', 10: '?' }),
];

export const NORDIC_SHIFTED: KeyGrid = [
  ['½', '!', '"', '#', '¤', '%', '&', '/', '(', ')', '=', '?', '`'],
  row(12, { 11: '^' }),
  row(12, { 11: '*' }),
  row(10, { 7: ';', 8: ':', 9: '_' }),
];

export const JCUKEN_SHIFTED: KeyGrid = [
  ['', '!', '"', '№', ';', '%', ':', '?', '*', '(', ')', '_', '+'],
  row(12),
  row(12, { 11: '/' }),
  row(10, { 9: ',' }),
];

/** JIS Kana: the Latin symbol each key's keycap carries beside its kana (the kana of the same key are the main). */
export const JIS_KANA_SHIFTED: KeyGrid = [
  ['', '!', '"', '#', '$', '%', '&', "'", '(', ')', '', '=', '~'],
  row(12, { 10: '`', 11: '{' }),
  row(12, { 9: '+', 10: '*', 11: '}' }),
  row(11, { 7: '<', 8: '>', 9: '?', 10: '_' }),
];

/** Dubeolsik: the doubled consonants and the two vowels with a second stroke on the letter keys, the US symbols elsewhere. */
export const DUBEOLSIK_SHIFTED: KeyGrid = [
  US_SHIFTED[0],
  row(12, { 0: 'ㅃ', 1: 'ㅉ', 2: 'ㄸ', 3: 'ㄲ', 4: 'ㅆ', 8: 'ㅒ', 9: 'ㅖ', 10: '{', 11: '}' }),
  US_SHIFTED[2],
  US_SHIFTED[3],
];

/** Zhuyin: the US punctuation keys the input method's keycaps keep beside the Bopomofo. */
export const ZHUYIN_SHIFTED: KeyGrid = [
  row(13, { 0: '~', 12: '+' }),
  row(12, { 10: '{', 11: '}' }),
  row(12, { 10: ':', 11: '"' }),
  row(11, { 10: '?' }),
];

/** Cangjie: the digits and punctuation keep their US shifted characters; the letter keys print one glyph. */
export const CANGJIE_SHIFTED: KeyGrid = [
  US_SHIFTED[0],
  row(12, { 10: '{', 11: '}' }),
  row(12, { 10: '"', 11: '|' }),
  row(10, { 7: '<', 8: '>', 9: '?' }),
];
