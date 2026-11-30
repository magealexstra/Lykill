/**
 * The typing languages: the characters each language's standard host layout prints for each key,
 * and the host layouts that only that language has (its own arrangements, the standard first).
 *
 * A Latin-script language takes every Latin arrangement besides its own. A language of another script (Russian,
 * Japanese, Chinese, Korean) takes its own arrangements only: a Latin order means nothing on its keys. Chinese is
 * typed through an input method on a US host, so its host characters are US QWERTY's and its two arrangements
 * (Zhuyin, Cangjie) are the input methods' key legends.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { LATIN_ARRANGEMENTS } from './layouts.latin';
import {
  AZERTY_SHIFTED, BEPO_SHIFTED, BRAZILIAN_SHIFTED, CANGJIE_SHIFTED, DUBEOLSIK_SHIFTED, JCUKEN_SHIFTED, JIS_KANA_SHIFTED, NEO2_SHIFTED,
  NORDIC_SHIFTED, QWERTZ_SHIFTED, SPANISH_LATIN_SHIFTED, SPANISH_SHIFTED, US_SHIFTED, ZHUYIN_SHIFTED,
} from './layouts.shifted';
import type { KeyGrid, TypingArrangement, TypingLanguage } from './types';

const US_CHARACTERS: KeyGrid = LATIN_ARRANGEMENTS[0].matrix;

const QWERTZ: KeyGrid = [
  ['^', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'ß', '´'],
  ['q', 'w', 'e', 'r', 't', 'z', 'u', 'i', 'o', 'p', 'ü', '+'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ö', 'ä', '#'],
  ['y', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '-'],
];

const AZERTY: KeyGrid = [
  ['²', '&', 'é', '"', "'", '(', '-', 'è', '_', 'ç', 'à', ')', '='],
  ['a', 'z', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '^', '$'],
  ['q', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm', 'ù', '*'],
  ['w', 'x', 'c', 'v', 'b', 'n', ',', ';', ':', '!'],
];

const JCUKEN: TypingArrangement = {
  id: 'jcuken',
  name: 'JCUKEN',
  kind: 'host',
  shifted: JCUKEN_SHIFTED,
  matrix: [
    ['ё', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
    ['й', 'ц', 'у', 'к', 'е', 'н', 'г', 'ш', 'щ', 'з', 'х', 'ъ'],
    ['ф', 'ы', 'в', 'а', 'п', 'р', 'о', 'л', 'д', 'ж', 'э', '\\'],
    ['я', 'ч', 'с', 'м', 'и', 'т', 'ь', 'б', 'ю', '.'],
  ],
};

const JIS_KANA: TypingArrangement = {
  id: 'jis-kana',
  name: 'JIS Kana',
  kind: 'host',
  shifted: JIS_KANA_SHIFTED,
  matrix: [
    ['半角', 'ぬ', 'ふ', 'あ', 'う', 'え', 'お', 'や', 'ゆ', 'よ', 'わ', 'ほ', 'へ'],
    ['た', 'て', 'い', 'す', 'か', 'ん', 'な', 'に', 'ら', 'せ', '゛', '゜'],
    ['ち', 'と', 'し', 'は', 'き', 'く', 'ま', 'の', 'り', 'れ', 'け', 'む'],
    ['つ', 'さ', 'そ', 'ひ', 'こ', 'み', 'も', 'ね', 'る', 'め', 'ろ'],
  ],
};

const DUBEOLSIK: TypingArrangement = {
  id: 'dubeolsik',
  name: 'Dubeolsik',
  kind: 'host',
  shifted: DUBEOLSIK_SHIFTED,
  matrix: [
    ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
    ['ㅂ', 'ㅈ', 'ㄷ', 'ㄱ', 'ㅅ', 'ㅛ', 'ㅕ', 'ㅑ', 'ㅐ', 'ㅔ', '[', ']'],
    ['ㅁ', 'ㄴ', 'ㅇ', 'ㄹ', 'ㅎ', 'ㅗ', 'ㅓ', 'ㅏ', 'ㅣ', ';', "'", '\\'],
    ['ㅋ', 'ㅌ', 'ㅊ', 'ㅍ', 'ㅠ', 'ㅜ', 'ㅡ', ',', '.', '/'],
  ],
};

export const TYPING_LANGUAGES: readonly TypingLanguage[] = [
  {
    id: 'en', name: 'English (US)', characters: US_CHARACTERS, shifted: US_SHIFTED, ownArrangements: [], latin: true,
  },
  {
    id: 'es',
    name: 'Spanish (Spain)',
    latin: true,
    ownArrangements: [],
    shifted: SPANISH_SHIFTED,
    characters: [
      ['º', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', "'", '¡'],
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '`', '+'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ñ', '´', 'ç'],
      ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '-'],
    ],
  },
  {
    id: 'es-la',
    name: 'Spanish (Latin America)',
    latin: true,
    ownArrangements: [],
    shifted: SPANISH_LATIN_SHIFTED,
    characters: [
      ['|', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', "'", '¿'],
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '´', '+'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ñ', '{', '}'],
      ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '-'],
    ],
  },
  {
    id: 'de',
    name: 'German',
    latin: true,
    shifted: QWERTZ_SHIFTED,
    characters: QWERTZ,
    ownArrangements: [
      {
        id: 'qwertz',
        name: 'QWERTZ',
        kind: 'host',
        shifted: QWERTZ_SHIFTED,
        matrix: QWERTZ,
      },
      {
        id: 'neo2',
        name: 'Neo2',
        kind: 'host',
        shifted: NEO2_SHIFTED,
        matrix: [
          ['^', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '`'],
          ['x', 'v', 'l', 'c', 'w', 'k', 'h', 'g', 'f', 'q', 'ß', '´'],
          ['u', 'i', 'a', 'e', 'o', 's', 'n', 'r', 't', 'd', 'y', '\\'],
          ['ü', 'ö', 'ä', 'p', 'z', 'b', 'm', ',', '.', 'j'],
        ],
      },
    ],
  },
  {
    id: 'fr',
    name: 'French',
    latin: true,
    shifted: AZERTY_SHIFTED,
    characters: AZERTY,
    ownArrangements: [
      {
        id: 'azerty',
        name: 'AZERTY',
        kind: 'host',
        shifted: AZERTY_SHIFTED,
        matrix: AZERTY,
      },
      {
        id: 'bepo',
        name: 'BEPO',
        kind: 'host',
        shifted: BEPO_SHIFTED,
        matrix: [
          ['$', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '°', '`'],
          ['b', 'é', 'p', 'o', 'è', 'v', 'd', 'l', 'j', 'z', 'w', '^'],
          ['a', 'u', 'i', 'e', ',', 'c', 't', 's', 'r', 'n', 'm', 'ç'],
          ['à', 'y', 'x', 'k', '.', "'", 'q', 'g', 'h', 'f'],
        ],
      },
    ],
  },
  {
    id: 'pt-br',
    name: 'Portuguese (Brazil)',
    latin: true,
    ownArrangements: [],
    shifted: BRAZILIAN_SHIFTED,
    characters: [
      ["'", '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '´', '['],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ç', '~', ']'],
      ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', ';', '/'],
    ],
  },
  {
    id: 'nordic',
    name: 'Nordic',
    latin: true,
    ownArrangements: [],
    shifted: NORDIC_SHIFTED,
    characters: [
      ['§', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '+', '´'],
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', 'å', '¨'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ö', 'ä', "'"],
      ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '-'],
    ],
  },
  {
    id: 'eurkey',
    name: 'EurKEY (Multilingual European)',
    latin: true,
    ownArrangements: [],
    characters: US_CHARACTERS,
    shifted: US_SHIFTED,
  },
  { id: 'ru', name: 'Russian', latin: false, characters: JCUKEN.matrix, shifted: JCUKEN_SHIFTED, ownArrangements: [JCUKEN] },
  { id: 'ja', name: 'Japanese', latin: false, characters: JIS_KANA.matrix, shifted: JIS_KANA_SHIFTED, ownArrangements: [JIS_KANA] },
  {
    id: 'zh',
    name: 'Chinese',
    latin: false,
    characters: US_CHARACTERS,
    shifted: US_SHIFTED,
    ownArrangements: [
      {
        id: 'zhuyin',
        name: 'Zhuyin (Bopomofo)',
        kind: 'host',
        shifted: ZHUYIN_SHIFTED,
        matrix: [
          ['`', 'ㄅ', 'ㄉ', 'ˇ', 'ˋ', 'ㄓ', 'ˊ', '˙', 'ㄚ', 'ㄞ', 'ㄢ', 'ㄦ', '='],
          ['ㄆ', 'ㄊ', 'ㄍ', 'ㄐ', 'ㄔ', 'ㄗ', '一', 'ㄛ', 'ㄟ', 'ㄣ', '[', ']'],
          ['ㄇ', 'ㄋ', 'ㄎ', 'ㄑ', 'ㄕ', 'ㄘ', 'ㄨ', 'ㄜ', 'ㄠ', 'ㄤ', ';', "'"],
          ['ㄈ', 'ㄌ', 'ㄏ', 'ㄒ', 'ㄖ', 'ㄙ', 'ㄩ', 'ㄝ', 'ㄡ', 'ㄥ', '/'],
        ],
      },
      {
        id: 'cangjie',
        name: 'Cangjie',
        kind: 'host',
        shifted: CANGJIE_SHIFTED,
        matrix: [
          ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
          ['手', '田', '水', '口', '廿', '卜', '山', '戈', '人', '心', '[', ']'],
          ['日', '尸', '木', '火', '土', '竹', '十', '大', '中', '重', "'", '\\'],
          ['難', '難', '金', '女', '月', '弓', '一', ',', '.', '/'],
        ],
      },
    ],
  },
  { id: 'ko', name: 'Korean', latin: false, characters: DUBEOLSIK.matrix, shifted: DUBEOLSIK_SHIFTED, ownArrangements: [DUBEOLSIK] },
];
