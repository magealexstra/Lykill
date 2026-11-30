/**
 * keyModels.legendFont -- the one font every keycap legend is drawn in: Lykill Legend, Inter Bold's glyphs with a
 * subset of Noto Sans JP Bold merged behind them for the kana, Hangul, Bopomofo and Han characters the typing
 * languages place on keys (both SIL Open Font License, their licences beside the file in `assets/fonts/lykill-legend/`;
 * the merge is made in the storehouse, `skemma/lykill_skemma/reference/fonts/noto-sans-jp/`). One file, because the
 * keycap text takes one font. Every character the app's own key tables print is in it; a legend from a loaded file is
 * read against the font first (`keyModels.legendCoverage.ts`), so the renderer's own fallback (a fetch of another font
 * from a public CDN for a glyph the font lacks) is never reached.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** The legend font: Lykill Legend Bold. */
export const LEGEND_FONT_URL = '/assets/fonts/lykill-legend/LykillLegend-Bold.ttf';
