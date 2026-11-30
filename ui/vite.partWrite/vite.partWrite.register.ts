/**
 * vite.partWrite -- register.
 *
 * Mounts the part write endpoint on the dev server's middleware. The public API is re-exported from `index.ts`.
 */

import path from 'path';
import type { ViteDevServer } from 'vite';
import { readBody, reply } from '../vite.boardWrite/vite.boardWrite.http';
import { BoardWriteError } from '../vite.boardWrite/vite.boardWrite.types';
import { handleFitSave } from './vite.partWrite.handlers';
import type { Json } from '../src/data/boardBuild/boardBuild.types';

/** Registers the part write endpoint (`/api/part-write`) on the dev server, beside `/api/board-write`. */
export function registerPartWrite(server: ViteDevServer, peripheralsDir: string): void {
  const root = path.resolve(peripheralsDir);
  server.middlewares.use('/api/part-write', (req, res, next) => {
    const route = new URL(req.url ?? '/', 'http://localhost').pathname;
    const run = async (): Promise<Json> => {
      if (req.method === 'POST' && route === '/fit') {
        const saved = handleFitSave(root, await readBody(req));
        // The catalog plugin watches the peripherals folder and drops its module on a change; announcing the file as
        // the watcher would makes the next load read the new figures at once.
        // `path` is relative to `assets/`.
        if (typeof saved.path === 'string') server.watcher.emit('change', path.join(path.dirname(root), saved.path));
        return saved;
      }
      throw new BoardWriteError('Not a part write endpoint.', 404);
    };
    run().then(
      (body) => reply(res, 200, body),
      (err: unknown) => {
        if (err instanceof BoardWriteError && err.status === 404 && route !== '/fit') {
          next();
          return;
        }
        const status = err instanceof BoardWriteError ? err.status : 500;
        reply(res, status, { ok: false, error: err instanceof Error ? err.message : String(err) });
      },
    );
  });
}
