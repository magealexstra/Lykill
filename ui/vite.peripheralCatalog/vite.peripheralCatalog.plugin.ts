/**
 * The peripheral catalog: `virtual:peripheral-catalog`, one entry per part folder under
 * `assets/peripherals/`, made when Vite builds the module (a production build, or the dev server's first request)
 * by `makeCatalog`. `src/data/peripheralCatalog.ts` indexes it for the app (typed in `peripheralCatalog.virtual.d.ts`).
 *
 * Dev: the server watches the peripherals folder; a file added, changed or removed under it invalidates the
 * module and reloads it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import path from 'path';
import type { Plugin } from 'vite';
import { makeCatalog } from './vite.peripheralCatalog.entry';

const CATALOG_ID = 'virtual:peripheral-catalog';
const RESOLVED_CATALOG_ID = `\0${CATALOG_ID}`;

export function peripheralCatalogPlugin(peripheralsDir: string): Plugin {
  return {
    name: 'peripheral-catalog',
    resolveId(id) {
      return id === CATALOG_ID ? RESOLVED_CATALOG_ID : undefined;
    },
    load(id) {
      if (id !== RESOLVED_CATALOG_ID) return undefined;
      return `export const peripheralCatalog = ${JSON.stringify(makeCatalog(peripheralsDir))};`;
    },
    configureServer(server) {
      // The peripherals folder is outside Vite's root, so the server's watcher is given it here.
      server.watcher.add(peripheralsDir);
      const refresh = (file: string): void => {
        if (!file.startsWith(peripheralsDir + path.sep)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_CATALOG_ID);
        if (!mod) return;
        server.moduleGraph.invalidateModule(mod);
        void server.reloadModule(mod);
      };
      server.watcher.on('add', refresh).on('change', refresh).on('unlink', refresh);
    },
  };
}
