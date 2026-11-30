/**
 * keyLegendResolver.binding -- one keymap binding (QMK) as the legends a keycap prints, read from the QMK key catalog
 * (`data/qmk`): the main legend, and the small sub-legend under it for a key that holds or wraps a basic key.
 *
 * TAP LARGE, HOLD SMALL: a tap-hold prints its tap key as the main legend and its hold (a layer number, a modifier)
 * as the sub-legend; a wrapped key prints the key and the mods it is pressed with. A layer is printed by its number
 * as the app counts layers, from 1 (QMK's `MO(2)` is the third layer, printed 3).
 *
 * THE KEYMAP'S LANGUAGE: a basic key prints the character the keymap's language prints with it (`KC_Y` prints Z in
 * German), passed in as the keymap's `characters`; with none, a key prints QMK's own symbol.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { findQmkArgKey, findQmkKey, qmkModSymbol, splitQmkArguments, type QmkArgKey } from '@/data/qmk';

/** The character each basic key prints in the keymap's language, by QMK's canonical key name; null: QMK's symbols. */
type KeycapCharacters = ReadonlyMap<string, string> | null;

/** The legends of a keycap: the main one, and the small one under it (null when the key has none). */
export interface KeyLegends {
  main: string;
  sub: string | null;
}

/** A layer argument as the app numbers layers (from 1); a name a keymap.c gave the layer prints as written. */
const layerText = (arg: string): string => (/^\d+$/.test(arg) ? String(Number(arg) + 1) : arg);

/** One argument as a legend prints it: a layer by its number, a mod argument by its keycap name. */
function argumentText(argKey: QmkArgKey, index: number, arg: string): string {
  const kind = argKey.args[index];
  if (kind === 'layer') return layerText(arg);
  if (kind === 'modMask') return qmkModSymbol(arg);
  return arg;
}

/**
 * The legends of a key that takes arguments, written as a call (`LT(1,KC_SPC)`, `MO(2)`, `LCTL_T(KC_A)`).
 *
 * A key that carries a basic key prints that key's legend large (a nested call resolves the same way) and under it
 * the hold: its layer or mod argument, else the key's own `sub` (`LCtl` for a mod-tap, `LCtl+` for a wrapper). A layer
 * hold with no tap (MO, and LM with its mods under it) prints the layer's number. Any other prints its symbol and its
 * arguments (`TG 3`, `OS LSft`). A call QMK has no key for prints as written.
 */
function legendsOfCall(text: string, name: string, args: readonly string[], characters: KeycapCharacters): KeyLegends {
  const argKey = findQmkArgKey(name);
  if (!argKey) return { main: text, sub: null };
  const tapIndex = argKey.args.indexOf('basicKeycode');
  const layerIndex = argKey.args.indexOf('layer');
  const modIndex = argKey.args.indexOf('modMask');
  if (tapIndex >= 0 && args[tapIndex] !== undefined) {
    const holdIndex = layerIndex >= 0 ? layerIndex : modIndex;
    const hold = holdIndex >= 0 && args[holdIndex] !== undefined
      ? argumentText(argKey, holdIndex, args[holdIndex])
      : argKey.sub ?? null;
    return { main: legendForBinding(args[tapIndex], characters) ?? text, sub: hold };
  }
  if ((argKey.name === 'MO' || argKey.name === 'LM') && args[layerIndex] !== undefined) {
    const mods = modIndex >= 0 && args[modIndex] !== undefined ? qmkModSymbol(args[modIndex]) : null;
    return { main: layerText(args[layerIndex]), sub: mods };
  }
  if (argKey.name === 'OSM' && args[0] !== undefined) return { main: `OS ${qmkModSymbol(args[0])}`, sub: null };
  return { main: `${argKey.symbol} ${args.map((arg, i) => argumentText(argKey, i, arg)).join(' ')}`.trim(), sub: null };
}

/**
 * The keycap legends of one keymap binding (QMK). Board data only, never a positional guess.
 *
 * A QMK key name or alias prints its character in the keymap's language (`characters`), else the catalog's symbol
 * (`KC_ENT` -> "Ent"); a call prints by `legendsOfCall`; the `<MOD>_<KEY>` aliases of a thumb mod-tap (`CTL_BSPC`)
 * print the key's legend the same way. A bare custom token with no recognized structure (a layer key like `LOWER`) prints
 * Titlecase; anything else prints as written.
 *
 * Returns null only when `binding` itself is empty or absent.
 */
export function legendsOfBinding(binding: string | undefined | null, characters: KeycapCharacters = null): KeyLegends | null {
  const text = binding?.trim();
  if (!text) return null;

  const key = findQmkKey(text);
  if (key) return { main: characters?.get(key.name) ?? key.symbol, sub: null };

  const call = /^([A-Z][A-Z0-9_]*)\((.*)\)$/.exec(text);
  if (call) return legendsOfCall(text, call[1], splitQmkArguments(call[2]), characters);

  const aliasKey = findQmkKey(`KC_${/^[A-Z]+_([A-Z]+)$/.exec(text)?.[1] ?? ''}`);
  if (aliasKey) return { main: characters?.get(aliasKey.name) ?? aliasKey.symbol, sub: null };

  if (/^[A-Z][A-Z0-9]*$/.test(text)) return { main: text.charAt(0) + text.slice(1).toLowerCase(), sub: null };

  return { main: text, sub: null };
}

/** The main keycap legend of one keymap binding (`legendsOfBinding`); null only for an empty or absent binding. */
export function legendForBinding(binding: string | undefined | null, characters: KeycapCharacters = null): string | null {
  return legendsOfBinding(binding, characters)?.main ?? null;
}
