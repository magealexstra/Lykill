/**
 * Key legend resolver: the legend of each keycap.
 *
 * The board's keymap is the one source of a legend: a switch prints its binding in the keymap's
 * language (`data/layouts`). A board file does not declare which character a switch produces; its keymap does. A key
 * the keymap does not bind prints no legend. Which finger a column belongs to is a different question, answered by
 * `fingerColumnTypes.ts`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export { legendForBinding } from './keyLegendResolver.binding';
export { useShownKeyLegends } from './keyLegendResolver.capLegends';
export { resolveKeyLegend } from './keyLegendResolver.resolve';
