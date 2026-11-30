/**
 * KeymapOverlay.boardLayout -- the 100% board's picture as data: where each key of the catalog's first tab stands, in
 * key units (1 u is a standard key), the way an ANSI full-size board lays them out. The two ISO keys QMK names stand
 * above the number pad, where the function row leaves room. A cell names its key by the QMK name the catalog resolves;
 * a cell of the typing block (the digits, letters and punctuation) names the US key of its POSITION, and the picture
 * puts there the key the keymap's arrangement places at that position (`KeymapOverlay.picture.tsx`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** One key of the picture: its QMK name, its left and top and its width and height, all in key units. */
export interface BoardCell {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The picture's width and height in key units. */
export const BOARD_PICTURE_WIDTH = 22.5;
export const BOARD_PICTURE_HEIGHT = 6.5;

/** A row of keys of one width side by side from `x`. */
function run(y: number, x: number, names: readonly string[], w = 1): BoardCell[] {
  return names.map((name, i) => ({ name, x: x + i * w, y, w, h: 1 }));
}

/** Keys of different widths side by side from `x`. */
function runOfWidths(y: number, x: number, keys: ReadonlyArray<readonly [string, number]>): BoardCell[] {
  let at = x;
  return keys.map(([name, w]) => {
    const cell = { name, x: at, y, w, h: 1 };
    at += w;
    return cell;
  });
}

const FUNCTION_ROW: BoardCell[] = [
  ...run(0, 0, ['KC_ESC']),
  ...run(0, 2, ['KC_F1', 'KC_F2', 'KC_F3', 'KC_F4']),
  ...run(0, 6.5, ['KC_F5', 'KC_F6', 'KC_F7', 'KC_F8']),
  ...run(0, 11, ['KC_F9', 'KC_F10', 'KC_F11', 'KC_F12']),
  ...run(0, 15.25, ['KC_PSCR', 'KC_SCRL', 'KC_PAUS']),
  ...run(0, 19.5, ['KC_NUBS', 'KC_NUHS']),
];

const NUMBER_ROW: BoardCell[] = [
  ...runOfWidths(1.5, 0, [
    ['KC_GRV', 1], ['KC_1', 1], ['KC_2', 1], ['KC_3', 1], ['KC_4', 1], ['KC_5', 1], ['KC_6', 1],
    ['KC_7', 1], ['KC_8', 1], ['KC_9', 1], ['KC_0', 1], ['KC_MINS', 1], ['KC_EQL', 1], ['KC_BSPC', 2],
  ]),
  ...run(1.5, 15.25, ['KC_INS', 'KC_HOME', 'KC_PGUP']),
  ...run(1.5, 18.5, ['KC_NUM', 'KC_PSLS', 'KC_PAST', 'KC_PMNS']),
];

const TOP_LETTER_ROW: BoardCell[] = [
  ...runOfWidths(2.5, 0, [
    ['KC_TAB', 1.5], ['KC_Q', 1], ['KC_W', 1], ['KC_E', 1], ['KC_R', 1], ['KC_T', 1], ['KC_Y', 1], ['KC_U', 1],
    ['KC_I', 1], ['KC_O', 1], ['KC_P', 1], ['KC_LBRC', 1], ['KC_RBRC', 1], ['KC_BSLS', 1.5],
  ]),
  ...run(2.5, 15.25, ['KC_DEL', 'KC_END', 'KC_PGDN']),
  ...run(2.5, 18.5, ['KC_P7', 'KC_P8', 'KC_P9']),
  { name: 'KC_PPLS', x: 21.5, y: 2.5, w: 1, h: 2 },
];

const HOME_ROW: BoardCell[] = [
  ...runOfWidths(3.5, 0, [
    ['KC_CAPS', 1.75], ['KC_A', 1], ['KC_S', 1], ['KC_D', 1], ['KC_F', 1], ['KC_G', 1], ['KC_H', 1], ['KC_J', 1],
    ['KC_K', 1], ['KC_L', 1], ['KC_SCLN', 1], ['KC_QUOT', 1], ['KC_ENT', 2.25],
  ]),
  ...run(3.5, 18.5, ['KC_P4', 'KC_P5', 'KC_P6']),
];

const BOTTOM_LETTER_ROW: BoardCell[] = [
  ...runOfWidths(4.5, 0, [
    ['KC_LSFT', 2.25], ['KC_Z', 1], ['KC_X', 1], ['KC_C', 1], ['KC_V', 1], ['KC_B', 1], ['KC_N', 1], ['KC_M', 1],
    ['KC_COMM', 1], ['KC_DOT', 1], ['KC_SLSH', 1], ['KC_RSFT', 2.75],
  ]),
  ...run(4.5, 16.25, ['KC_UP']),
  ...run(4.5, 18.5, ['KC_P1', 'KC_P2', 'KC_P3']),
  { name: 'KC_PENT', x: 21.5, y: 4.5, w: 1, h: 2 },
];

const SPACE_ROW: BoardCell[] = [
  ...runOfWidths(5.5, 0, [
    ['KC_LCTL', 1.25], ['KC_LGUI', 1.25], ['KC_LALT', 1.25], ['KC_SPC', 6.25],
    ['KC_RALT', 1.25], ['KC_RGUI', 1.25], ['KC_APP', 1.25], ['KC_RCTL', 1.25],
  ]),
  ...run(5.5, 15.25, ['KC_LEFT', 'KC_DOWN', 'KC_RGHT']),
  { name: 'KC_P0', x: 18.5, y: 5.5, w: 2, h: 1 },
  ...run(5.5, 20.5, ['KC_PDOT']),
];

/** Every key of the 100% board, row by row from the function row down. */
export const BOARD_CELLS: readonly BoardCell[] = [
  ...FUNCTION_ROW, ...NUMBER_ROW, ...TOP_LETTER_ROW, ...HOME_ROW, ...BOTTOM_LETTER_ROW, ...SPACE_ROW,
];
