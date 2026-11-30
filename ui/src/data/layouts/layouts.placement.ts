/**
 * layouts.placement -- a layout laid out: for each key position, the QMK key a keymap binds there, and the keycap
 * character each key prints. A QMK basic key is a place on a US board (`KC_Y` is the key right of T); the host's
 * language decides what it prints (a German host prints Z for `KC_Y`).
 *
 * A HOST arrangement binds each position's own key and prints its matrix. A LATIN arrangement is laid on the
 * language's characters (`latinCharacters`) and binds, for each character, the key the language's host prints it
 * with, so the keys themselves move.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { findQmkKey } from '@/data/qmk';
import { LATIN_ARRANGEMENTS } from './layouts.latin';
import type { KeyGrid, TypingArrangement, TypingLanguage } from './types';

/** QMK's key at each position of the grid, as a keymap writes it. */
const POSITION_KEYS: KeyGrid = [
  ['KC_GRV', 'KC_1', 'KC_2', 'KC_3', 'KC_4', 'KC_5', 'KC_6', 'KC_7', 'KC_8', 'KC_9', 'KC_0', 'KC_MINS', 'KC_EQL'],
  ['KC_Q', 'KC_W', 'KC_E', 'KC_R', 'KC_T', 'KC_Y', 'KC_U', 'KC_I', 'KC_O', 'KC_P', 'KC_LBRC', 'KC_RBRC'],
  ['KC_A', 'KC_S', 'KC_D', 'KC_F', 'KC_G', 'KC_H', 'KC_J', 'KC_K', 'KC_L', 'KC_SCLN', 'KC_QUOT', 'KC_BSLS'],
  // The tenth key of the bottom row is the ISO and JIS key right of the slash (ABNT2's slash, JIS's ro).
  ['KC_Z', 'KC_X', 'KC_C', 'KC_V', 'KC_B', 'KC_N', 'KC_M', 'KC_COMM', 'KC_DOT', 'KC_SLSH', 'KC_INT1'],
];

/** US QWERTY's characters, the grid every Latin arrangement is written over. */
const US_QWERTY: KeyGrid = LATIN_ARRANGEMENTS[0].matrix;

/** The 26 Latin letters, which every Latin arrangement moves. */
const LATIN_LETTERS: ReadonlySet<string> = new Set('abcdefghijklmnopqrstuvwxyz');

/** A layout by position, the grid's shape: the QMK key the keymap binds at each position, null where the layout places
 * nothing. */
export type Placement = readonly (readonly (string | null)[])[];

interface Cell {
  row: number;
  col: number;
}

const cellId = ({ row, col }: Cell): string => `${row}:${col}`;

/** Where each character of `grid` sits (its first place). */
function cellsOf(grid: KeyGrid): Map<string, Cell> {
  const at = new Map<string, Cell>();
  grid.forEach((keys, row) => keys.forEach((ch, col) => {
    if (ch && !at.has(ch)) at.set(ch, { row, col });
  }));
  return at;
}

/** The QMK name a key is known by, so an alias and its canonical name compare equal. */
export const canonicalKey = (key: string): string => findQmkKey(key)?.name ?? key;

/**
 * The characters of Latin arrangement `arrangement` laid on `language`'s keys.
 *
 * The arrangement moves the Latin letters and each punctuation character it places away from QWERTY's place for it;
 * every other character of the language (an umlaut, a sharp s, a dead key, a digit) keeps its place. A moved
 * character lands where the arrangement puts it when that key holds a moved character in the language. One the
 * language has a character of its own at that key is displaced: it keeps its own key when the arrangement frees it,
 * else takes the freed key nearest the arrangement's place for it. The keys freed are those where the arrangement
 * puts a character the language does not move, so every moved character lands once.
 */
function latinCharacters(characters: KeyGrid, arrangement: KeyGrid): string[][] {
  const qwertyAt = cellsOf(US_QWERTY);
  const arrangedAt = cellsOf(arrangement);
  const moves = new Set<string>(LATIN_LETTERS);
  for (const [ch, cell] of arrangedAt) {
    const home = qwertyAt.get(ch);
    if (!home || cellId(home) !== cellId(cell)) moves.add(ch);
  }
  const result = characters.map((keys) => [...keys]);
  const moving: { ch: string; home: Cell }[] = [];
  characters.forEach((keys, row) => keys.forEach((ch, col) => {
    if (ch && moves.has(ch)) moving.push({ ch, home: { row, col } });
  }));
  const movingChars = new Set(moving.map((m) => m.ch));
  const slots = new Set(moving.map((m) => cellId(m.home)));
  for (const { home } of moving) result[home.row][home.col] = '';
  const claimed = new Set<string>();
  const freed = (cell: Cell): boolean =>
    slots.has(cellId(cell)) && !claimed.has(cellId(cell)) && !movingChars.has(arrangement[cell.row]?.[cell.col] ?? '');
  const land = (ch: string, cell: Cell) => {
    result[cell.row][cell.col] = ch;
    claimed.add(cellId(cell));
  };

  const displaced: { ch: string; home: Cell; target: Cell }[] = [];
  for (const { ch, home } of moving) {
    const target = arrangedAt.get(ch) ?? home;
    if (slots.has(cellId(target))) land(ch, target);
    else displaced.push({ ch, home, target });
  }
  const unplaced = displaced.filter(({ ch, home }) => {
    if (!freed(home)) return true;
    land(ch, home);
    return false;
  });
  const freeCells = [...slots].map((id) => {
    const [row, col] = id.split(':').map(Number);
    return { row, col };
  });
  for (const { ch, target } of unplaced) {
    const nearest = freeCells
      .filter(freed)
      .sort((a, b) => (Math.abs(a.row - target.row) + Math.abs(a.col - target.col))
        - (Math.abs(b.row - target.row) + Math.abs(b.col - target.col)) || a.row - b.row || a.col - b.col)[0];
    if (nearest) land(ch, nearest);
  }
  return result;
}

/** The characters `language`'s host prints for each key under `arrangement`: a host arrangement is its own host. */
const hostCharacters = (language: TypingLanguage, arrangement: TypingArrangement | null): KeyGrid =>
  arrangement?.kind === 'host' ? arrangement.matrix : language.characters;

/** `arrangement` laid on `language`: the key that prints each position's character on the language's host. */
export function placementOf(language: TypingLanguage, arrangement: TypingArrangement): Placement {
  if (arrangement.kind === 'host') {
    return POSITION_KEYS.map((keys, row) => keys.map((key, col) => (arrangement.matrix[row]?.[col] ? key : null)));
  }
  const keyOf = new Map<string, string>();
  language.characters.forEach((chars, row) => chars.forEach((ch, col) => {
    const key = POSITION_KEYS[row]?.[col];
    if (ch && key && !keyOf.has(ch)) keyOf.set(ch, key);
  }));
  const laid = latinCharacters(language.characters, arrangement.matrix);
  return POSITION_KEYS.map((keys, row) => keys.map((_, col) => {
    const character = laid[row]?.[col];
    return (character ? keyOf.get(character) : undefined) ?? null;
  }));
}

/**
 * The key `placement` puts at each position of the US board, by the position's own key name (`KC_W` names the position
 * right of Q): the picture of a typing block under that layout. A position the layout leaves unplaced keeps its own key
 * while no other position holds it, so a key stays assignable; else it holds none (null).
 */
export function positionKeysOf(placement: Placement): ReadonlyMap<string, string | null> {
  const placed = new Set(placement.flat().flatMap((key) => (key ? [canonicalKey(key)] : [])));
  const at = new Map<string, string | null>();
  POSITION_KEYS.forEach((keys, row) => keys.forEach((own, col) => {
    const key = placement[row]?.[col] ?? null;
    at.set(own, key ?? (placed.has(canonicalKey(own)) ? null : own));
  }));
  return at;
}

/**
 * The keycap character of each key on `language`'s host under `arrangement` (null: the language alone), by QMK's
 * canonical key name. A single letter prints in upper case, as a keycap does; a character with no one-letter upper
 * case (sharp s) prints as it is.
 */
export function keycapCharacters(language: TypingLanguage, arrangement: TypingArrangement | null): ReadonlyMap<string, string> {
  const characters = new Map<string, string>();
  hostCharacters(language, arrangement).forEach((chars, row) => chars.forEach((ch, col) => {
    const key = POSITION_KEYS[row]?.[col];
    if (!ch || !key) return;
    const upper = ch.toUpperCase();
    characters.set(canonicalKey(key), upper.length === 1 ? upper : ch);
  }));
  return characters;
}

/** The shifted characters of the host `language` prints under `arrangement`: a host arrangement's own, else the language's. */
const hostShifted = (language: TypingLanguage, arrangement: TypingArrangement | null): KeyGrid =>
  (arrangement?.kind === 'host' ? arrangement.shifted : undefined) ?? language.shifted;

/**
 * The character each key types with Shift on `language`'s host under `arrangement`, by QMK's canonical key name: the
 * second character a keycap of that layout carries above the first. A key with one character (a letter, whose keycap
 * prints the capital) has no entry.
 */
export function keycapShifted(language: TypingLanguage, arrangement: TypingArrangement | null): ReadonlyMap<string, string> {
  const shifted = new Map<string, string>();
  hostShifted(language, arrangement).forEach((chars, row) => chars.forEach((ch, col) => {
    const key = POSITION_KEYS[row]?.[col];
    if (ch && key) shifted.set(canonicalKey(key), ch);
  }));
  return shifted;
}
