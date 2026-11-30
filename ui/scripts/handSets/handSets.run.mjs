/**
 * handSets.run.mjs -- the launcher of the one-time pass into the hand sets' shape (`handSets.main.ts`, which names
 * its modes). The pass runs the app's own modules (the skra loader's `import.meta.glob`, the `@/` alias), so it is
 * loaded through Vite's SSR module loader with the scripts config, as the plate check is.
 *
 * Strictly zero emojis.
 */

/* global console, process */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const uiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = path.resolve(uiRoot, '..');

const server = await createServer({
  root: uiRoot,
  configFile: path.join(uiRoot, 'vite.scripts.config.ts'),
  logLevel: 'warn',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  resolve: { alias: { '@': path.join(uiRoot, 'src') } },
  optimizeDeps: { noDiscovery: true, include: [] },
});

let code = 2;
try {
  const main = await server.ssrLoadModule('/scripts/handSets/handSets.main.ts');
  code = await main.run(process.argv.slice(2), repoRoot, { log: (line) => console.log(line) });
} catch (err) {
  console.error(err);
} finally {
  await server.close();
}
process.exit(code);
