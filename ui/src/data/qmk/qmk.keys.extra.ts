/**
 * The QMK key catalog: the keys beside the 100% board.
 *
 * The rest of the `basic` group (codes 0x66 to 0xA4, QMK `keycodes_0.0.1_basic.hjson`), the two
 * `internal` keys, the layer keys by name, and the US shifted symbols (QMK `quantum/keymap_extras/keymap_us.h`,
 * `docs/keycodes_us_ansi_shifted.md`; long names are canonical, the header's short names are aliases).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { defineKeys, type QmkRow } from './qmk.keys.define';
import type { QmkKey } from './qmk.types';

const FUNCTION_EXTRA: QmkRow[] = Array.from({ length: 12 }, (_, i): QmkRow => [`KC_F${i + 13}`, '', `F${i + 13}`]);

const INTERNATIONAL: QmkRow[] = Array.from({ length: 9 }, (_, i): QmkRow => [
  `KC_INTERNATIONAL_${i + 1}`, `KC_INT${i + 1}`, `INT ${i + 1}`, '',
  'International key for non-US layouts; what it types is set by the host layout.',
]);

const LANGUAGE: QmkRow[] = Array.from({ length: 9 }, (_, i): QmkRow => [
  `KC_LANGUAGE_${i + 1}`, `KC_LNG${i + 1}`, `LANG ${i + 1}`, '',
  'Language key (input method switching: Hangul, Hanja, Katakana, Hiragana and so on).',
]);

const BASIC_EXTRA = defineKeys('extra', [
  ['KC_KB_POWER', '', 'Power', 'Power', 'Keyboard Power usage (not the system power key).'],
  ['KC_KP_EQUAL', 'KC_PEQL', 'Pad =', 'Keypad Equals'],
  ...FUNCTION_EXTRA,
  ['KC_EXECUTE', 'KC_EXEC', 'Exec', 'Execute'],
  ['KC_HELP', '', 'Help'],
  ['KC_MENU', '', 'Menu'],
  ['KC_SELECT', 'KC_SLCT', 'Select'],
  ['KC_STOP', '', 'Stop'],
  ['KC_AGAIN', 'KC_AGIN', 'Again'],
  ['KC_UNDO', '', 'Undo'],
  ['KC_CUT', '', 'Cut'],
  ['KC_COPY', '', 'Copy'],
  ['KC_PASTE', 'KC_PSTE', 'Paste'],
  ['KC_FIND', '', 'Find'],
  ['KC_KB_MUTE', '', 'Mute', 'Mute', 'Keyboard Mute usage (the media Mute is on the Media tab).'],
  ['KC_KB_VOLUME_UP', '', 'Vol+', 'Volume Up', 'Keyboard Volume Up usage (the media one is on the Media tab).'],
  ['KC_KB_VOLUME_DOWN', '', 'Vol-', 'Volume Down', 'Keyboard Volume Down usage (the media one is on the Media tab).'],
  ['KC_LOCKING_CAPS_LOCK', 'KC_LCAP', 'LCaps', 'Caps Lock', 'Locking Caps Lock: stays down until released by the host.'],
  ['KC_LOCKING_NUM_LOCK', 'KC_LNUM', 'LNum', 'Num Lock', 'Locking Num Lock: stays down until released by the host.'],
  ['KC_LOCKING_SCROLL_LOCK', 'KC_LSCR', 'LScr', 'Scroll Lock', 'Locking Scroll Lock: stays down until released by the host.'],
  ['KC_KP_COMMA', 'KC_PCMM', 'Pad ,', 'Keypad Comma'],
  ['KC_KP_EQUAL_AS400', '', 'Pad =', 'Keypad Equals (AS/400)', 'The AS/400 keypad equals usage.'],
  ...INTERNATIONAL,
  ...LANGUAGE,
  ['KC_ALTERNATE_ERASE', 'KC_ERAS', 'AltErase', 'Alternate Erase'],
  ['KC_SYSTEM_REQUEST', 'KC_SYRQ', 'SysReq', 'SysReq/Attention'],
  ['KC_CANCEL', 'KC_CNCL', 'Cancel'],
  ['KC_CLEAR', 'KC_CLR', 'Clear'],
  ['KC_PRIOR', 'KC_PRIR', 'Prior'],
  ['KC_RETURN', 'KC_RETN', 'Return'],
  ['KC_SEPARATOR', 'KC_SEPR', 'Sep', 'Separator'],
  ['KC_OUT', '', 'Out'],
  ['KC_OPER', '', 'Oper'],
  ['KC_CLEAR_AGAIN', 'KC_CLAG', 'ClrAgn', 'Clear/Again'],
  ['KC_CRSEL', 'KC_CRSL', 'CrSel', 'CrSel/Props'],
  ['KC_EXSEL', 'KC_EXSL', 'ExSel'],
]);

const INTERNAL = defineKeys('layers', [
  ['KC_NO', 'XXXXXXX', 'None', 'N/A', 'Does nothing; ignores the key (blocks a lower layer).'],
  ['KC_TRANSPARENT', '_______ KC_TRNS', 'Trns', 'Transparent', 'Uses the key of the next lower active layer.'],
]);

/** The layer keys, by name only: a key prints its name, the layer it names is the firmware's. */
const LAYER_KEYS = defineKeys('layers', [
  ['TO', '', 'TO', 'Go To Layer', 'Turns on a layer and turns off all other layers, except the default layer.'],
  ['MO', '', 'MO', 'Momentary Layer', 'Turns on a layer while held.'],
  ['DF', '', 'DF', 'Default Layer', 'Sets the base (default) layer until the keyboard loses power.'],
  ['PDF', '', 'PDF', 'Persistent Default Layer', 'Sets the base (default) layer in the keyboard memory.'],
  ['TG', '', 'TG', 'Toggle Layer', 'Toggles a layer on or off.'],
  ['TT', '', 'TT', 'Tap Toggle Layer', 'Acts like MO, but tapped repeatedly toggles the layer on.'],
  ['OSL', '', 'OSL', 'One Shot Layer', 'Switches to a layer for one keypress.'],
  ['LM', '', 'LM', 'Layer with Mods', 'Turns on a layer (like MO) with mods active as well.'],
  ['LT', '', 'LT', 'Layer Tap', 'Turns on a layer when held, a basic key when tapped.'],
]);

const SHIFTED = defineKeys('shifted', [
  ['KC_TILDE', 'KC_TILD', '~', 'Tilde', 'Left Shift with KC_GRAVE.'],
  ['KC_EXCLAIM', 'KC_EXLM', '!', 'Exclamation', 'Left Shift with KC_1.'],
  ['KC_AT', '', '@', 'At', 'Left Shift with KC_2.'],
  ['KC_HASH', '', '#', 'Hash', 'Left Shift with KC_3.'],
  ['KC_DOLLAR', 'KC_DLR', '$', 'Dollar', 'Left Shift with KC_4.'],
  ['KC_PERCENT', 'KC_PERC', '%', 'Percent', 'Left Shift with KC_5.'],
  ['KC_CIRCUMFLEX', 'KC_CIRC', '^', 'Circumflex', 'Left Shift with KC_6.'],
  ['KC_AMPERSAND', 'KC_AMPR', '&', 'Ampersand', 'Left Shift with KC_7.'],
  ['KC_ASTERISK', 'KC_ASTR', '*', 'Asterisk', 'Left Shift with KC_8.'],
  ['KC_LEFT_PAREN', 'KC_LPRN', '(', 'Left Paren', 'Left Shift with KC_9.'],
  ['KC_RIGHT_PAREN', 'KC_RPRN', ')', 'Right Paren', 'Left Shift with KC_0.'],
  ['KC_UNDERSCORE', 'KC_UNDS', '_', 'Underscore', 'Left Shift with KC_MINUS.'],
  ['KC_PLUS', '', '+', 'Plus', 'Left Shift with KC_EQUAL.'],
  ['KC_LEFT_CURLY_BRACE', 'KC_LCBR', '{', 'Left Curly Brace', 'Left Shift with KC_LEFT_BRACKET.'],
  ['KC_RIGHT_CURLY_BRACE', 'KC_RCBR', '}', 'Right Curly Brace', 'Left Shift with KC_RIGHT_BRACKET.'],
  ['KC_PIPE', '', '|', 'Pipe', 'Left Shift with KC_BACKSLASH.'],
  ['KC_COLON', 'KC_COLN', ':', 'Colon', 'Left Shift with KC_SEMICOLON.'],
  ['KC_DOUBLE_QUOTE', 'KC_DQUO KC_DQT', '"', 'Double Quote', 'Left Shift with KC_QUOTE.'],
  ['KC_LEFT_ANGLE_BRACKET', 'KC_LABK KC_LT', '<', 'Left Angle Bracket', 'Left Shift with KC_COMMA.'],
  ['KC_RIGHT_ANGLE_BRACKET', 'KC_RABK KC_GT', '>', 'Right Angle Bracket', 'Left Shift with KC_DOT.'],
  ['KC_QUESTION', 'KC_QUES', '?', 'Question', 'Left Shift with KC_SLASH.'],
]);

export const QMK_EXTRA_KEYS: readonly QmkKey[] = [...BASIC_EXTRA, ...INTERNAL, ...LAYER_KEYS, ...SHIFTED];
