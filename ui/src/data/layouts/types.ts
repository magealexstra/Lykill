/**
 * The typing layouts' types: a LANGUAGE (the characters a host prints for each key) and an ARRANGEMENT (the order the
 * keys are laid in). A layout is one of each.
 *
 * Every matrix is a grid of key positions laid out as QWERTY's: four rows (the number row, the top, home and bottom
 * letter rows), each position the key QMK names for that place on a US board (`layouts.placement.ts`). An empty string
 * is a position the matrix leaves unplaced.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** Characters by key position: four rows, QWERTY's columns. */
export type KeyGrid = readonly (readonly string[])[];

/**
 * How an arrangement lays its keys.
 * - `latin`: a Latin-script arrangement, its matrix written over US QWERTY's characters. It moves the Latin letters
 *   and the punctuation it places on any Latin-script language; the language's own characters (an umlaut, a sharp s,
 *   a dead key) keep their places. Its keys are the host's: the keymap binds the key that prints each character.
 * - `host`: a language's own layout: its matrix is the characters the host prints for each key, and the keymap binds
 *   each position's own key.
 */
type ArrangementKind = 'latin' | 'host';

export interface TypingArrangement {
  id: string;
  name: string;
  kind: ArrangementKind;
  matrix: KeyGrid;
  /** A host arrangement's shifted characters, in the shape of its matrix (`layouts.shifted.ts`); a Latin one has none. */
  shifted?: KeyGrid;
}

export interface TypingLanguage {
  id: string;
  name: string;
  /** The characters the language's standard host layout prints for each key position. */
  characters: KeyGrid;
  /** The characters the standard host layout types with Shift, in the shape of `characters` (`layouts.shifted.ts`); an empty string where the key carries one character. */
  shifted: KeyGrid;
  /** The language's own arrangements, its standard first: host layouts that only this language has. */
  ownArrangements: readonly TypingArrangement[];
  /** True for a Latin-script language: every Latin arrangement can be laid on it. */
  latin: boolean;
}
