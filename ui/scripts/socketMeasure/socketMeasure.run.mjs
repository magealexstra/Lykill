/**
 * socketMeasure.run.mjs -- the launcher for `npm run sockets:measure`.
 *
 * The measure script runs the app's own modules (the `@/` alias, the peripheral catalog, the Manifold WASM), so it is
 * loaded through Vite's SSR module loader with the scripts config (`vite.scripts.config.ts`) rather than plain Node, as
 * `plate:check` is (`plateCheck.run.mjs`). This file
 * owns the file system; the TypeScript side (`socketMeasure.main.ts`) is handed read and write for paths under the
 * repository root.
 *
 * Strictly zero emojis.
 */

/* global console, process */

import crypto from 'node:crypto';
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
  write: (relPath, text) => fs.writeFileSync(path.join(repoRoot, relPath), text),
  list: (relDir) => {
    const full = path.join(repoRoot, relDir);
    return fs.existsSync(full) ? fs.readdirSync(full).sort().map((e) => `${relDir}/${e}`) : [];
  },
  sha256: (bytes) => crypto.createHash('sha256').update(bytes).digest('hex'),
  log: (line) => console.log(line),
};

const server = await createServer({
  root: uiRoot,
  configFile: path.join(uiRoot, 'vite.scripts.config.ts'),
  logLevel: 'warn',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  resolve: { alias: { '@': path.join(uiRoot, 'src') } },
  optimizeDeps: { noDiscovery: true, include: [] },
});

let code = 2;
try {
  const main = await server.ssrLoadModule('/scripts/socketMeasure/socketMeasure.main.ts');
  code = await main.runSocketMeasure(process.argv.slice(2), io);
} catch (err) {
  console.error(err);
} finally {
  await server.close();
}
process.exit(code);
