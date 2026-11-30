/**
 * keyLegendResolver.capLegends -- the legends a keycap prints: the open board's keymap (its one layer) for that key.
 * The main legend is the pose's (`resolveKeyLegend`: the keymap's layer and the swapped-in cluster's keys). The
 * sub-legend (a tap-hold's hold) is the keymap's binding's. Every legend prints in the keymap's language. A bare basic
 * key the language gives two characters also prints its shifted one above the main legend, as a keycap does
 * (`shifted`); a call and a tap-hold print the one.
 *
 * Read at the keycap, not in the pose. The keymap is the shown one (`keyboardStore.keymapShown.ts`: the session's edit
 * over the file's).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { keymapKeycaps, shiftedCharacterOf } from '@/data/layouts';
import { findQmkKey } from '@/data/qmk';
import { useShownKeymap } from '@/stores/keyboardStore/keyboardStore.keymapShown.access';
import { legendsOfBinding, type KeyLegends } from './keyLegendResolver.binding';

/** The legends of a cap: the main and the sub-legend, and the shifted character above the main when the key has two. */
export interface ShownKeyLegends extends KeyLegends {
  shifted: string | null;
}

/** The legends on key `keyId`'s cap; `baseLegend` is the key's main legend. */
export function useShownKeyLegends(keyId: string, baseLegend: string): ShownKeyLegends {
  const keymap = useShownKeymap();
  const keycaps = keymapKeycaps(keymap);
  const binding = keymap?.layers[0]?.bindings[keyId];
  const legends = legendsOfBinding(binding, keycaps?.characters ?? null);
  const key = binding === undefined ? undefined : findQmkKey(binding.trim());
  return {
    main: baseLegend,
    sub: legends?.sub ?? null,
    shifted: key ? shiftedCharacterOf(keycaps, key) : null,
  };
}
