/**
 * keyLegendResolver.resolve -- the legend of a key as the pose builds it. The legend is the base layer's binding for
 * the key, printed in the keymap's language; a key the keymap does not bind prints none. The keymap is the one source
 * of every legend: no layout is laid over it and no key is given a legend by its place.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeymapKeycaps } from '@/data/layouts';
import { legendForBinding } from './keyLegendResolver.binding';

/**
 * One key's legend. `keymapBinding` is the base layer's binding for this switch (undefined: the keymap binds none, or
 * the board has no keymap); `keycaps` the keymap's (`keymapKeycaps`, null when it names no language).
 */
export function resolveKeyLegend(keymapBinding: string | undefined, keycaps: KeymapKeycaps | null): string {
  return legendForBinding(keymapBinding, keycaps?.characters ?? null) ?? '';
}
