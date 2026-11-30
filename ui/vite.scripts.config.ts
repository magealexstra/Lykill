/**
 * vite.scripts.config.ts -- the Vite config the offline scripts load the app's modules with (the plate check
 * and the other scripts that read the board list). Only what they need: the `@/` alias and the board index and
 * peripheral catalog and craft index plugins (`virtual:board-index`, `virtual:peripheral-catalog`, `virtual:smid-index`); none of the dev server's endpoints or the build's asset copy.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { boardIndexPlugin } from './vite.boardIndex';
import { peripheralCatalogPlugin } from './vite.peripheralCatalog';
import { smidIndexPlugin } from './vite.smidIndex';

const uiRoot = path.dirname(fileURLToPath(import.meta.url));
const keyboardsDir = path.resolve(uiRoot, '..', 'assets', 'keyboards');
const peripheralsDir = path.resolve(uiRoot, '..', 'assets', 'peripherals');
const smidDir = path.resolve(uiRoot, '..', 'assets', 'smid');

export default defineConfig({
  // The scripts read the repository version's words and code, as the dev server does.
  define: { __LYKILL_SITE__: 'false' },
  plugins: [boardIndexPlugin(keyboardsDir), peripheralCatalogPlugin(peripheralsDir), smidIndexPlugin(smidDir)],
  resolve: { alias: { '@': path.join(uiRoot, 'src') } },
});
