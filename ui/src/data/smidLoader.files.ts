/**
 * The craft files the app can open: every `assets/smid/<id>/lykill-smid.json`, found by one lazy glob that Vite
 * expands when it transforms this module, plus the craft index. No craft file is bundled into the first script: the
 * picker reads `smidIndex` (one small record per craft, made at build time by `vite.smidIndex.ts`); a craft's file is
 * fetched when that craft is opened, through `smidModules`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { smidIndex } from 'virtual:smid-index';

export { smidIndex };

/** Load path for a craft: one lazy import per file, keyed by its path relative to this folder. */
export const smidModules = import.meta.glob('../../../assets/smid/*/lykill-smid.json', { eager: false });
