/**
 * plateCheck.run.mjs -- the launcher for `npm run plate:check`.
 *
 * The check runs the app's own modules (the board loader's `import.meta.glob`, the `@/` alias, the Manifold
 * WASM), so it is loaded through Vite's SSR module loader, with the
 * scripts config (`vite.scripts.config.ts`: the alias and the board index plugin). This file owns the file
 * system (read only: nothing is written).
 *
 * Strictly zero emojis.
 */

/* global console, process */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const uiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = path.resolve(uiRoot, '..');

const io = {
  read: (relPath) => {
    const full = path.join(repoRoot, relPath);
    return fs.existsSync(full) ? new Uint8Array(fs.readFileSync(full)) : null;
  },
  log: (line) => console.log(line),
};

const server = await createServer({
  root: uiRoot,
  configFile: path.join(uiRoot, 'vite.scripts.config.ts'),
  logLevel: 'warn',
  appType: 'custom',
  // No websocket: the check serves no page, and two checks at once would collide on Vite's one socket port.
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  resolve: { alias: { '@': path.join(uiRoot, 'src') } },
  optimizeDeps: { noDiscovery: true, include: [] },
});

let code = 2;
try {
  const main = await server.ssrLoadModule('/scripts/plateCheck/plateCheck.main.ts');
  code = await main.runPlateCheck(process.argv.slice(2), io);
} catch (err) {
  console.error(err);
} finally {
  await server.close();
}
process.exit(code);
