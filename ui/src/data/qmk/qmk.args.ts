/**
 * The QMK key catalog: the keys that take arguments, as a keymap already holds them, and what a keycap prints for each.
 *
 * Each form is taken from QMK's headers (`quantum/quantum_keycodes.h`, `quantum/modifiers.h`,
 * `quantum/quantum_keycodes_legacy.h`). A key is a string, the C expression as written in a `keymap.c`:
 * `"LT(1, KC_SPC)"`, `"MT(MOD_LCTL | MOD_LSFT, KC_ESC)"`. A layer argument is the layer's number. A mod argument is
 * `MOD_*` names ORed together, never `KC_*` (`docs/mod_tap.md`). The lookup is read-only: a legend is printed from it,
 * and no key of this table is entered.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { QmkArgKey, QmkArgKind } from './qmk.types';

/** The `MOD_*` names a `mod` argument is written with, and their bits (`quantum/modifiers.h`). */
const QMK_MOD_BITS: readonly { readonly name: string; readonly bits: number }[] = [
  { name: 'MOD_LCTL', bits: 0x01 },
  { name: 'MOD_LSFT', bits: 0x02 },
  { name: 'MOD_LALT', bits: 0x04 },
  { name: 'MOD_LGUI', bits: 0x08 },
  { name: 'MOD_RCTL', bits: 0x11 },
  { name: 'MOD_RSFT', bits: 0x12 },
  { name: 'MOD_RALT', bits: 0x14 },
  { name: 'MOD_RGUI', bits: 0x18 },
  { name: 'MOD_HYPR', bits: 0x0f },
  { name: 'MOD_MEH', bits: 0x07 },
];

/** The top-level comma-separated arguments of `text`; a comma inside parentheses belongs to the inner call. */
export function splitQmkArguments(text: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth += 1;
    else if (c === ')') depth -= 1;
    else if (c === ',' && depth === 0) {
      args.push(text.slice(from, i).trim());
      from = i + 1;
    }
  }
  args.push(text.slice(from).trim());
  return args;
}

/** The bits of a `mod` argument as written (`MOD_LCTL | MOD_LSFT`); null when a part is not a `MOD_*` name. */
function qmkModBits(written: string): number | null {
  let bits = 0;
  for (const part of written.split('|')) {
    const mod = QMK_MOD_BITS.find((m) => m.name === part.trim());
    if (!mod) return null;
    bits |= mod.bits;
  }
  return bits;
}

function argKey(name: string, aliases: string, args: readonly QmkArgKind[], symbol: string, sub?: string): QmkArgKey {
  return { name, aliases: aliases === '' ? [] : aliases.split(' '), args, symbol, ...(sub === undefined ? {} : { sub }) };
}

const LAYER_KEYS: readonly QmkArgKey[] = [
  argKey('TO', '', ['layer'], 'TO'),
  argKey('MO', '', ['layer'], 'MO'),
  argKey('DF', '', ['layer'], 'DF'),
  argKey('PDF', '', ['layer'], 'PDF'),
  argKey('TG', '', ['layer'], 'TG'),
  argKey('TT', '', ['layer'], 'TT'),
  argKey('OSL', '', ['layer'], 'OSL'),
  argKey('LM', '', ['layer', 'modMask'], 'LM'),
  argKey('LT', '', ['layer', 'basicKeycode'], 'LT'),
];

const ONE_SHOT_MOD = argKey('OSM', '', ['modMask'], 'OSM');

const MOD_TAP = argKey('MT', '', ['modMask', 'basicKeycode'], 'MT');

/** [id, keycap short, mods expression, wrap aliases, mod-tap aliases] */
const MOD_COMBOS: readonly (readonly [string, string, string, string, string])[] = [
  ['LCTL', 'LCtl', 'MOD_LCTL', 'C', 'CTL_T'],
  ['LSFT', 'LSft', 'MOD_LSFT', 'S', 'SFT_T'],
  ['LALT', 'LAlt', 'MOD_LALT', 'A LOPT', 'ALT_T LOPT_T OPT_T'],
  ['LGUI', 'LGui', 'MOD_LGUI', 'G LCMD LWIN', 'GUI_T LCMD_T LWIN_T CMD_T WIN_T'],
  ['LCS', 'LCS', 'MOD_LCTL | MOD_LSFT', '', 'C_S_T'],
  ['LCA', 'LCA', 'MOD_LCTL | MOD_LALT', '', ''],
  ['LCG', 'LCG', 'MOD_LCTL | MOD_LGUI', '', ''],
  ['LSA', 'LSA', 'MOD_LSFT | MOD_LALT', '', ''],
  ['LSG', 'LSG', 'MOD_LSFT | MOD_LGUI', 'SGUI SCMD SWIN', 'SGUI_T SCMD_T SWIN_T'],
  ['LAG', 'LAG', 'MOD_LALT | MOD_LGUI', '', ''],
  ['LCSG', 'LCSG', 'MOD_LCTL | MOD_LSFT | MOD_LGUI', '', ''],
  ['LCAG', 'LCAG', 'MOD_LCTL | MOD_LALT | MOD_LGUI', '', ''],
  ['LSAG', 'LSAG', 'MOD_LSFT | MOD_LALT | MOD_LGUI', '', ''],
  ['RCTL', 'RCtl', 'MOD_RCTL', '', ''],
  ['RSFT', 'RSft', 'MOD_RSFT', '', ''],
  ['RALT', 'RAlt', 'MOD_RALT', 'ROPT ALGR', 'ROPT_T ALGR_T'],
  ['RGUI', 'RGui', 'MOD_RGUI', 'RCMD RWIN', 'RCMD_T RWIN_T'],
  ['RCS', 'RCS', 'MOD_RCTL | MOD_RSFT', '', ''],
  ['RCA', 'RCA', 'MOD_RCTL | MOD_RALT', '', ''],
  ['RCG', 'RCG', 'MOD_RCTL | MOD_RGUI', '', ''],
  ['RSA', 'RSA', 'MOD_RSFT | MOD_RALT', 'SAGR', 'SAGR_T'],
  ['RSG', 'RSG', 'MOD_RSFT | MOD_RGUI', '', ''],
  ['RAG', 'RAG', 'MOD_RALT | MOD_RGUI', '', ''],
  ['RCSG', 'RCSG', 'MOD_RCTL | MOD_RSFT | MOD_RGUI', '', ''],
  ['RCAG', 'RCAG', 'MOD_RCTL | MOD_RALT | MOD_RGUI', '', ''],
  ['RSAG', 'RSAG', 'MOD_RSFT | MOD_RALT | MOD_RGUI', '', ''],
  ['MEH', 'Meh', 'MOD_MEH', '', ''],
  ['HYPR', 'Hyper', 'MOD_HYPR', '', 'ALL_T'],
];

/** The keycap text of each mod set QMK names a key for, by the set's bits. */
const MOD_SYMBOL_BY_BITS = new Map(MOD_COMBOS.map(([, cap, mods]) => [qmkModBits(mods), cap]));

/**
 * The keycap text of a `mod` argument as written: the short name of QMK's own key for that set of mods (`LCtl`,
 * `LCS`, `Meh`), else the names without `MOD_`, joined.
 */
export function qmkModSymbol(written: string): string {
  const bits = qmkModBits(written);
  const named = bits === null ? undefined : MOD_SYMBOL_BY_BITS.get(bits);
  return named ?? written.split('|').map((part) => part.trim().replace(/^MOD_/, '')).join(' ');
}

/** Each mod set's wrapper (`LCTL(kc)`), printing the key with the mods under it. */
function modWraps(): QmkArgKey[] {
  return MOD_COMBOS.map(([id, cap, , wrapAliases]) => argKey(id, wrapAliases, ['basicKeycode'], `${cap}+`, `${cap}+`));
}

/** Each mod set's mod-tap (`LCTL_T(kc)`), printing the tap key with the mods under it. */
function modTaps(): QmkArgKey[] {
  return MOD_COMBOS.map(([id, cap, , , tapAliases]) => argKey(`${id}_T`, tapAliases, ['basicKeycode'], `${cap}/`, cap));
}

export const QMK_ARG_KEYS: readonly QmkArgKey[] = [...LAYER_KEYS, ONE_SHOT_MOD, MOD_TAP, ...modWraps(), ...modTaps()];
