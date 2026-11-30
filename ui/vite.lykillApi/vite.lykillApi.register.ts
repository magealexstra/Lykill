/**
 * vite.lykillApi -- register: the routes under `/api/lykill/` on the dev server.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';
import type { ViteDevServer } from 'vite';
import { handleBake } from './vite.lykillApi.bake';
import { createCommandQueue } from './vite.lykillApi.queue';
import { LykillApiError, MAX_BODY_BYTES, isObject, type Json } from './vite.lykillApi.types';

function readText(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new LykillApiError('Request too large.', 413));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJson(req: IncomingMessage): Promise<Json> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readText(req));
  } catch (err) {
    throw err instanceof LykillApiError ? err : new LykillApiError('The request body is not valid JSON.');
  }
  if (!isObject(parsed)) throw new LykillApiError('The request body must be a JSON object.');
  return parsed;
}

function replyJson(res: ServerResponse, status: number, body: Json): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function replyText(res: ServerResponse, status: number, text: string): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(text.endsWith('\n') ? text : `${text}\n`);
}

/** `{ name, args }`: the name a string, the args strings (a number is taken as its text). */
function commandOf(body: Json): { name: string; args: string[] } {
  const { name, args = [] } = body;
  if (typeof name !== 'string' || name === '') throw new LykillApiError('`name` must be a command name.');
  if (!Array.isArray(args) || !args.every((a) => typeof a === 'string' || typeof a === 'number')) {
    throw new LykillApiError('`args` must be an array of strings.');
  }
  return { name, args: args.map(String) };
}

/** Registers the channel on the dev server. Dev only: `configureServer` never runs in a build. `keyboardsDir`: the
 * boards' root, where a bake writes its file. */
export function registerLykillApi(server: ViteDevServer, keyboardsDir: string): void {
  const queue = createCommandQueue();
  const keyboardsRoot = path.resolve(keyboardsDir);
  const lastText: Record<'pose' | 'log' | 'shot', string | null> = { pose: null, log: null, shot: null };

  server.middlewares.use('/api/lykill', (req, res, next) => {
    const route = new URL(req.url ?? '/', 'http://localhost').pathname;
    const method = req.method ?? 'GET';
    const handle = async (): Promise<void> => {
      if (method === 'GET' && route === '/state') {
        replyJson(res, 200, await queue.run('state', []));
      } else if (method === 'POST' && route === '/command') {
        const { name, args } = commandOf(await readJson(req));
        replyJson(res, 200, await queue.run(name, args));
      } else if (method === 'GET' && route === '/poll') {
        const command = await queue.poll(res);
        if (!res.writableEnded && !res.destroyed) replyJson(res, 200, command ? { command } : {});
      } else if (method === 'POST' && route === '/result') {
        const body = await readJson(req);
        if (typeof body.id !== 'number' || !isObject(body.result)) throw new LykillApiError('`{ id, result }` expected.');
        replyJson(res, 200, { ok: queue.settle(body.id, body.result) });
      } else if (method === 'POST' && route === '/bake') {
        const baked = handleBake(keyboardsRoot, await readJson(req));
        // The board list is a glob expanded at transform time and `assets/` is outside the Vite root: drop the cached
        // transforms so the next page load lists the new board (as the board writer does after a save).
        server.moduleGraph.invalidateAll();
        replyJson(res, 200, baked);
      } else if ((route === '/pose' || route === '/log') && (method === 'POST' || method === 'GET')) {
        const key = route === '/pose' ? 'pose' : 'log';
        if (method === 'POST') {
          lastText[key] = await readText(req);
          replyJson(res, 200, { ok: true });
        } else {
          const text = lastText[key];
          if (text === null) replyText(res, 404, `No ${key} posted yet.`);
          else replyText(res, 200, text);
        }
      } else if (route === '/shot' && (method === 'POST' || method === 'GET')) {
        // The app posts the viewport as a PNG data URL; it is served back as the image.
        if (method === 'POST') {
          lastText.shot = await readText(req);
          replyJson(res, 200, { ok: true });
        } else if (lastText.shot === null) {
          replyText(res, 404, 'No shot posted yet.');
        } else {
          const comma = lastText.shot.indexOf(',');
          const bytes = Buffer.from(lastText.shot.slice(comma + 1), 'base64');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'image/png');
          res.setHeader('Content-Length', String(bytes.length));
          res.end(bytes);
        }
      } else {
        next();
      }
    };
    handle().catch((err: unknown) => {
      const status = err instanceof LykillApiError ? err.status : 500;
      if (!res.writableEnded) replyJson(res, status, { error: err instanceof Error ? err.message : String(err) });
    });
  });
}
