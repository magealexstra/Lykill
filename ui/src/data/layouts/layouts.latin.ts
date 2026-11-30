/**
 * The Latin arrangements: the orders of the Latin letters and punctuation that any Latin-script language takes.
 *
 * Each matrix is written over US QWERTY's key positions with US characters, and each is a permutation of QWERTY's
 * keys: every character QWERTY places, once. Where a published layout pairs characters that are no pair on a US
 * board (Engram's quote and double quote, its question mark), the matrix places the unshifted key nearest it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { TypingArrangement } from './types';

const NUMBER_ROW = ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

export const LATIN_ARRANGEMENTS: readonly TypingArrangement[] = [
  {
    id: 'qwerty',
    name: 'QWERTY',
    kind: 'latin',
    matrix: [
      NUMBER_ROW,
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'", '\\'],
      ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'],
    ],
  },
  {
    id: 'colemak',
    name: 'Colemak',
    kind: 'latin',
    matrix: [
      NUMBER_ROW,
      ['q', 'w', 'f', 'p', 'g', 'j', 'l', 'u', 'y', ';', '[', ']'],
      ['a', 'r', 's', 't', 'd', 'h', 'n', 'e', 'i', 'o', "'", '\\'],
      ['z', 'x', 'c', 'v', 'b', 'k', 'm', ',', '.', '/'],
    ],
  },
  {
    id: 'colemak-dh',
    name: 'Colemak-DH',
    kind: 'latin',
    matrix: [
      NUMBER_ROW,
      ['q', 'w', 'f', 'p', 'b', 'j', 'l', 'u', 'y', ';', '[', ']'],
      ['a', 'r', 's', 't', 'g', 'm', 'n', 'e', 'i', 'o', "'", '\\'],
      ['z', 'x', 'c', 'd', 'v', 'k', 'h', ',', '.', '/'],
    ],
  },
  {
    id: 'colemak-dhm',
    name: 'Colemak-DHm',
    kind: 'latin',
    matrix: [
      NUMBER_ROW,
      ['q', 'w', 'f', 'p', 'b', 'j', 'l', 'u', 'y', ';', '[', ']'],
      ['a', 'r', 's', 't', 'g', 'h', 'n', 'e', 'i', 'o', "'", '\\'],
      ['z', 'x', 'c', 'd', 'v', 'k', 'm', ',', '.', '/'],
    ],
  },
  {
    id: 'dvorak',
    name: 'Dvorak',
    kind: 'latin',
    matrix: [
      ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '[', ']'],
      ["'", ',', '.', 'p', 'y', 'f', 'g', 'c', 'r', 'l', '/', '='],
      ['a', 'o', 'e', 'u', 'i', 'd', 'h', 't', 'n', 's', '-', '\\'],
      [';', 'q', 'j', 'k', 'x', 'b', 'm', 'w', 'v', 'z'],
    ],
  },
  {
    id: 'workman',
    name: 'Workman',
    kind: 'latin',
    matrix: [
      NUMBER_ROW,
      ['q', 'd', 'r', 'w', 'b', 'j', 'f', 'u', 'p', ';', '[', ']'],
      ['a', 's', 'h', 't', 'g', 'y', 'n', 'e', 'o', 'i', "'", '\\'],
      ['z', 'x', 'm', 'c', 'v', 'k', 'l', ',', '.', '/'],
    ],
  },
  {
    id: 'norman',
    name: 'Norman',
    kind: 'latin',
    matrix: [
      NUMBER_ROW,
      ['q', 'w', 'd', 'f', 'k', 'j', 'u', 'r', 'l', ';', '[', ']'],
      ['a', 's', 'e', 't', 'g', 'y', 'n', 'i', 'o', 'h', "'", '\\'],
      ['z', 'x', 'c', 'v', 'b', 'p', 'm', ',', '.', '/'],
    ],
  },
  {
    id: 'halmak',
    name: 'Halmak',
    kind: 'latin',
    matrix: [
      NUMBER_ROW,
      ['w', 'l', 'r', 'b', 'z', ';', 'q', 'u', 'd', 'j', '[', ']'],
      ['s', 'h', 'n', 't', ',', '.', 'a', 'e', 'o', 'i', "'", '\\'],
      ['f', 'm', 'v', 'c', '/', 'g', 'p', 'x', 'k', 'y'],
    ],
  },
  {
    id: 'engram',
    name: 'Engram',
    kind: 'latin',
    matrix: [
      ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '[', ']'],
      ['b', 'y', 'o', 'u', "'", ';', 'l', 'd', 'w', 'v', 'z', '='],
      ['c', 'i', 'e', 'a', ',', '.', 'h', 't', 's', 'n', 'q', '\\'],
      ['g', 'x', 'j', 'k', '-', '/', 'r', 'm', 'f', 'p'],
    ],
  },
  {
    id: 'gallium',
    name: 'Gallium',
    kind: 'latin',
    matrix: [
      NUMBER_ROW,
      ['b', 'l', 'd', 'c', 'v', 'j', 'f', 'o', 'u', ',', '[', ']'],
      ['n', 'r', 't', 's', 'g', 'y', 'h', 'a', 'e', 'i', '/', '\\'],
      ['x', 'q', 'm', 'w', 'z', 'k', 'p', "'", ';', '.'],
    ],
  },
  {
    id: 'graphite',
    name: 'Graphite',
    kind: 'latin',
    matrix: [
      ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '[', ']'],
      ['b', 'l', 'd', 'w', 'z', "'", 'f', 'o', 'u', 'j', ';', '='],
      ['n', 'r', 't', 's', 'g', 'y', 'h', 'a', 'e', 'i', ',', '\\'],
      ['q', 'x', 'm', 'c', 'v', 'k', 'p', '.', '-', '/'],
    ],
  },
  {
    id: 'canary',
    name: 'Canary',
    kind: 'latin',
    matrix: [
      NUMBER_ROW,
      ['w', 'l', 'y', 'p', 'k', 'z', 'x', 'o', 'u', ';', '[', ']'],
      ['c', 'r', 's', 't', 'b', 'f', 'n', 'e', 'i', 'a', "'", '\\'],
      ['j', 'v', 'd', 'g', 'q', 'm', 'h', '/', ',', '.'],
    ],
  },
  {
    id: 'hands-down-neu',
    name: 'Hands Down Neu',
    kind: 'latin',
    matrix: [
      NUMBER_ROW,
      ['w', 'f', 'm', 'p', 'v', ';', 'u', 'o', 'y', 'k', '[', ']'],
      ['r', 's', 'n', 't', 'b', ',', 'a', 'e', 'i', 'h', "'", '\\'],
      ['x', 'c', 'l', 'd', 'g', 'j', 'z', 'q', '.', '/'],
    ],
  },
];
