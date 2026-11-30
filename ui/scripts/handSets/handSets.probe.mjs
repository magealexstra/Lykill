/**
 * handSets.probe.mjs -- the launcher of the promote check's read (`handSets.probe.ts`), through Vite's SSR loader with
 * the scripts config, from the `ui/` of the tree it runs in.
 *
 *   node scripts/handSets/handSets.probe.mjs <board id> <dump.json>
 *
 * Strictly zero emojis.
 */

/* global console, process */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const uiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [boardId, out] = process.argv.slice(2);
if (!boardId || !out) {
  console.log('usage: node scripts/handSets/handSets.probe.mjs <board id> <dump.json>');
  process.exit(2);
}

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
  const probe = await server.ssrLoadModule('/scripts/handSets/handSets.probe.ts');
  code = await probe.run(boardId, path.resolve(out), path.resolve(uiRoot, '..'));
} catch (err) {
  console.error(err);
} finally {
  await server.close();
}
process.exit(code);
