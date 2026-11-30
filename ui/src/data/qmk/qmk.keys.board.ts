/**
 * The QMK key catalog: the 100% board tab (the function row, the main block, the navigation block,
 * the arrows, the number pad and the modifiers).
 *
 * Names and aliases from QMK `data/constants/keycodes/keycodes_0.0.1_basic.hjson` (the `basic` and
 * `modifiers` groups, codes 0x04 to 0x65 and 0xE0 to 0xE7). The standard keys carry no legend.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { defineKeys } from './qmk.keys.define';
import type { QmkKey } from './qmk.types';

const LETTERS = defineKeys('board', [
  ['KC_A', '', 'A'], ['KC_B', '', 'B'], ['KC_C', '', 'C'], ['KC_D', '', 'D'], ['KC_E', '', 'E'],
  ['KC_F', '', 'F'], ['KC_G', '', 'G'], ['KC_H', '', 'H'], ['KC_I', '', 'I'], ['KC_J', '', 'J'],
  ['KC_K', '', 'K'], ['KC_L', '', 'L'], ['KC_M', '', 'M'], ['KC_N', '', 'N'], ['KC_O', '', 'O'],
  ['KC_P', '', 'P'], ['KC_Q', '', 'Q'], ['KC_R', '', 'R'], ['KC_S', '', 'S'], ['KC_T', '', 'T'],
  ['KC_U', '', 'U'], ['KC_V', '', 'V'], ['KC_W', '', 'W'], ['KC_X', '', 'X'], ['KC_Y', '', 'Y'],
  ['KC_Z', '', 'Z'],
]);

const NUMBER_ROW = defineKeys('board', [
  ['KC_1', '', '1', '', '', '!'], ['KC_2', '', '2', '', '', '@'], ['KC_3', '', '3', '', '', '#'],
  ['KC_4', '', '4', '', '', '$'], ['KC_5', '', '5', '', '', '%'], ['KC_6', '', '6', '', '', '^'],
  ['KC_7', '', '7', '', '', '&'], ['KC_8', '', '8', '', '', '*'], ['KC_9', '', '9', '', '', '('],
  ['KC_0', '', '0', '', '', ')'],
]);

const MAIN_BLOCK = defineKeys('board', [
  ['KC_ENTER', 'KC_ENT', 'Ent', 'Enter'],
  ['KC_ESCAPE', 'KC_ESC', 'Esc', 'Escape'],
  ['KC_BACKSPACE', 'KC_BSPC', 'Bksp', 'Backspace'],
  ['KC_TAB', '', 'Tab'],
  ['KC_SPACE', 'KC_SPC', 'Space', 'Spacebar'],
  ['KC_MINUS', 'KC_MINS', '-', 'Minus', '', '_'],
  ['KC_EQUAL', 'KC_EQL', '=', 'Equals', '', '+'],
  ['KC_LEFT_BRACKET', 'KC_LBRC', '[', 'Left Bracket', '', '{'],
  ['KC_RIGHT_BRACKET', 'KC_RBRC', ']', 'Right Bracket', '', '}'],
  ['KC_BACKSLASH', 'KC_BSLS', '\\', 'Backslash', '', '|'],
  ['KC_NONUS_HASH', 'KC_NUHS', '#', 'Non-US Hash', 'The ISO key beside Enter: # and ~ on a UK board.', '~'],
  ['KC_SEMICOLON', 'KC_SCLN', ';', 'Semicolon', '', ':'],
  ['KC_QUOTE', 'KC_QUOT', "'", 'Quote', '', '"'],
  ['KC_GRAVE', 'KC_GRV', '`', 'Grave', '', '~'],
  ['KC_COMMA', 'KC_COMM', ',', 'Comma', '', '<'],
  ['KC_DOT', '', '.', 'Dot', '', '>'],
  ['KC_SLASH', 'KC_SLSH', '/', 'Slash', '', '?'],
  ['KC_CAPS_LOCK', 'KC_CAPS', 'Caps', 'Caps Lock'],
  ['KC_NONUS_BACKSLASH', 'KC_NUBS', '\\', 'Non-US Backslash', 'The ISO key beside left Shift: \\ and | on a UK board.', '|'],
  ['KC_APPLICATION', 'KC_APP', 'App', 'Application', 'The menu key: opens the context menu.'],
]);

const FUNCTION_ROW = defineKeys('board', [
  ['KC_F1', '', 'F1'], ['KC_F2', '', 'F2'], ['KC_F3', '', 'F3'], ['KC_F4', '', 'F4'],
  ['KC_F5', '', 'F5'], ['KC_F6', '', 'F6'], ['KC_F7', '', 'F7'], ['KC_F8', '', 'F8'],
  ['KC_F9', '', 'F9'], ['KC_F10', '', 'F10'], ['KC_F11', '', 'F11'], ['KC_F12', '', 'F12'],
  ['KC_PRINT_SCREEN', 'KC_PSCR', 'PrtSc', 'Print Screen'],
  ['KC_SCROLL_LOCK', 'KC_SCRL KC_BRMD', 'ScrLk', 'Scroll Lock'],
  ['KC_PAUSE', 'KC_PAUS KC_BRK KC_BRMU', 'Pause', 'Pause'],
]);

const NAVIGATION = defineKeys('board', [
  ['KC_INSERT', 'KC_INS', 'Ins', 'Insert'],
  ['KC_HOME', '', 'Home'],
  ['KC_PAGE_UP', 'KC_PGUP', 'PgUp', 'Page Up'],
  ['KC_DELETE', 'KC_DEL', 'Del', 'Delete'],
  ['KC_END', '', 'End'],
  ['KC_PAGE_DOWN', 'KC_PGDN', 'PgDn', 'Page Down'],
  ['KC_RIGHT', 'KC_RGHT', '→', 'Right'],
  ['KC_LEFT', '', '←', 'Left'],
  ['KC_DOWN', '', '↓', 'Down'],
  ['KC_UP', '', '↑', 'Up'],
]);

const NUMBER_PAD = defineKeys('board', [
  ['KC_NUM_LOCK', 'KC_NUM', 'NumLk', 'Num Lock'],
  ['KC_KP_SLASH', 'KC_PSLS', 'Pad /', 'Keypad Slash'],
  ['KC_KP_ASTERISK', 'KC_PAST', 'Pad *', 'Keypad Asterisk'],
  ['KC_KP_MINUS', 'KC_PMNS', 'Pad -', 'Keypad Minus'],
  ['KC_KP_PLUS', 'KC_PPLS', 'Pad +', 'Keypad Plus'],
  ['KC_KP_ENTER', 'KC_PENT', 'Pad Ent', 'Keypad Enter'],
  ['KC_KP_1', 'KC_P1', 'Pad 1', 'Keypad 1'], ['KC_KP_2', 'KC_P2', 'Pad 2', 'Keypad 2'],
  ['KC_KP_3', 'KC_P3', 'Pad 3', 'Keypad 3'], ['KC_KP_4', 'KC_P4', 'Pad 4', 'Keypad 4'],
  ['KC_KP_5', 'KC_P5', 'Pad 5', 'Keypad 5'], ['KC_KP_6', 'KC_P6', 'Pad 6', 'Keypad 6'],
  ['KC_KP_7', 'KC_P7', 'Pad 7', 'Keypad 7'], ['KC_KP_8', 'KC_P8', 'Pad 8', 'Keypad 8'],
  ['KC_KP_9', 'KC_P9', 'Pad 9', 'Keypad 9'], ['KC_KP_0', 'KC_P0', 'Pad 0', 'Keypad 0'],
  ['KC_KP_DOT', 'KC_PDOT', 'Pad .', 'Keypad Dot'],
]);

const MODIFIERS = defineKeys('board', [
  ['KC_LEFT_CTRL', 'KC_LCTL', 'LCtl', 'Left Control'],
  ['KC_LEFT_SHIFT', 'KC_LSFT', 'LSft', 'Left Shift'],
  ['KC_LEFT_ALT', 'KC_LALT KC_LOPT', 'LAlt', 'Left Alt'],
  ['KC_LEFT_GUI', 'KC_LGUI KC_LCMD KC_LWIN', 'LGui', 'Left GUI', 'The Windows, Command or Super key.'],
  ['KC_RIGHT_CTRL', 'KC_RCTL', 'RCtl', 'Right Control'],
  ['KC_RIGHT_SHIFT', 'KC_RSFT', 'RSft', 'Right Shift'],
  ['KC_RIGHT_ALT', 'KC_RALT KC_ROPT KC_ALGR', 'RAlt', 'Right Alt', 'Also AltGr on international layouts.'],
  ['KC_RIGHT_GUI', 'KC_RGUI KC_RCMD KC_RWIN', 'RGui', 'Right GUI', 'The Windows, Command or Super key.'],
]);

/** The 100% board tab: 98 basic keys (codes 0x04 to 0x65) and the 8 modifiers. */
export const QMK_BOARD_KEYS: readonly QmkKey[] = [
  ...LETTERS,
  ...NUMBER_ROW,
  ...MAIN_BLOCK,
  ...FUNCTION_ROW,
  ...NAVIGATION,
  ...NUMBER_PAD,
  ...MODIFIERS,
];
