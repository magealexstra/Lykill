/**
 * vite.boardWrite -- register.
 *
 * Mounts the board write endpoints on the dev server's middleware. The public API is re-exported from `index.ts`.
 */

import path from 'path';
import type { ViteDevServer } from 'vite';
import { handleSave, handleThumbClusterSave } from './vite.boardWrite.handlers';
import { readBody, reply } from './vite.boardWrite.http';
import { handleSmidSave } from './vite.boardWrite.smid';
import { BoardWriteError } from './vite.boardWrite.types';
import type { Json } from '../src/data/boardBuild/boardBuild.types';

const ROUTES = ['/save', '/thumb-cluster/save', '/smid/save'];

/** Registers the board write endpoints (`/api/board-write`) on the dev server, beside `/api/boards`. */
export function registerBoardWrite(server: ViteDevServer, keyboardsDir: string, smidDir: string): void {
  const root = path.resolve(keyboardsDir);
  const smidRoot = path.resolve(smidDir);
  const clustersRoot = path.resolve(keyboardsDir, '..', 'thumb_clusters');
  server.middlewares.use('/api/board-write', (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const route = url.pathname;
    const run = async (): Promise<Json> => {
      if (req.method === 'POST' && route === '/save') {
        const saved = handleSave(root, await readBody(req));
        // The app finds its boards with a glob that Vite expands when it transforms the importing module, and
        // `assets/` lies outside the Vite root, so a board file created here is never seen by the watcher.
        // Drop every cached transform: the page's next load expands the glob again and lists the new board. A page
        // already open takes the board's record from the reply (`listed`), as the server sends no hot update.
        server.moduleGraph.invalidateAll();
        return saved;
      }
      if (req.method === 'POST' && route === '/thumb-cluster/save') {
        const saved = handleThumbClusterSave(clustersRoot, await readBody(req));
        // The cluster list is a glob too: drop the cached transforms so the next page load lists the file. A page
        // already open takes the cluster from the reply (`cluster`), as the server sends no hot update.
        server.moduleGraph.invalidateAll();
        return saved;
      }
      if (req.method === 'POST' && route === '/smid/save') {
        const saved = handleSmidSave(smidRoot, await readBody(req));
        // The crafts' files are globs too; a rewrite of an existing one is seen by the watcher, and the cached
        // transforms go so the next load reads it.
        server.moduleGraph.invalidateAll();
        return saved;
      }
      throw new BoardWriteError('Not a board write endpoint.', 404);
    };
    run().then(
      (body) => reply(res, 200, body),
      (err: unknown) => {
        if (err instanceof BoardWriteError && err.status === 404 && !ROUTES.includes(route)) {
          next();
          return;
        }
        const status = err instanceof BoardWriteError ? err.status : 500;
        reply(res, status, { ok: false, error: err instanceof Error ? err.message : String(err) });
      },
    );
  });
}
