/**
 * vite.skraWrite -- register.
 *
 * Mounts the skra write endpoint on the dev server's middleware. The public API is re-exported from `index.ts`.
 */

import path from 'path';
import type { ViteDevServer } from 'vite';
import { readBody, reply } from '../vite.boardWrite/vite.boardWrite.http';
import { BoardWriteError } from '../vite.boardWrite/vite.boardWrite.types';
import { handleSkraSave } from './vite.skraWrite.handlers';
import type { Json } from '../src/data/boardBuild/boardBuild.types';

/** Registers the skra write endpoint (`/api/skra-write`) on the dev server, beside `/api/board-write`. */
export function registerSkraWrite(server: ViteDevServer, skraDir: string): void {
  const root = path.resolve(skraDir);
  server.middlewares.use('/api/skra-write', (req, res, next) => {
    const route = new URL(req.url ?? '/', 'http://localhost').pathname;
    const run = async (): Promise<Json> => {
      if (req.method === 'POST' && route === '/save') {
        const saved = handleSkraSave(root, await readBody(req));
        // The profiles are an eager glob outside the Vite root: drop the cached transforms so the next page load
        // expands it again and reads the new file.
        server.moduleGraph.invalidateAll();
        return saved;
      }
      throw new BoardWriteError('Not a skra write endpoint.', 404);
    };
    run().then(
      (body) => reply(res, 200, body),
      (err: unknown) => {
        if (err instanceof BoardWriteError && err.status === 404 && route !== '/save') {
          next();
          return;
        }
        const status = err instanceof BoardWriteError ? err.status : 500;
        reply(res, status, { ok: false, error: err instanceof Error ? err.message : String(err) });
      },
    );
  });
}
