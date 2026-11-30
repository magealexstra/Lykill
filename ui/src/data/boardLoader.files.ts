/**
 * The board files the app can load: every `assets/keyboards/<tier>/<category>/<id>/lykill-board.json`, found by
 * one lazy glob that Vite expands when it transforms this module, plus the board index. Both are as the page loaded
 * them: a board written since is listed and read through the loader's saved records (`listSavedBoard`).
 *
 * No board file is bundled into the first script. The list, the dropdown and the tier test
 * read `boardIndex` (one small record per board, made at build time by `vite.boardIndex.ts`); a board's file
 * is fetched when that board is picked, through `boardModules`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { boardIndex } from 'virtual:board-index';

export { boardIndex };

/** Load path for a board: one lazy import per file, keyed by its path relative to this folder. */
export const boardModules = import.meta.glob('../../../assets/keyboards/**/lykill-board.json', { eager: false });

/** Load path for a PCB board's njosn (`lykill-njosn.json`), the same way. */
export const njosnModules = import.meta.glob('../../../assets/keyboards/**/lykill-njosn.json', { eager: false });
