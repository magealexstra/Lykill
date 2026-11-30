/**
 * boardValidate.run.mjs -- the launcher for `npm run board:validate`.
 *
 * The check runs the app's own loader validation (`boardLoader.validation.ts`), so it is loaded through Vite's SSR
 * module loader with the scripts config (`vite.scripts.config.ts`), as `plate:check` is. This file owns the file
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

const io = {
  readText: (file) => fs.readFileSync(path.resolve(process.env.INIT_CWD ?? process.cwd(), file), 'utf8'),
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
  const main = await server.ssrLoadModule('/scripts/boardValidate/boardValidate.main.ts');
  code = main.runBoardValidate(process.argv.slice(2), io);
} catch (err) {
  console.error(err);
} finally {
  await server.close();
}
process.exit(code);
