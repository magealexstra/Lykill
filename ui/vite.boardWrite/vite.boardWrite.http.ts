/**
 * vite.boardWrite -- http: reading a request's JSON body and answering it. The public API is re-exported from `index.ts`.
 */

import type { IncomingMessage, ServerResponse } from 'http';
import { BoardWriteError, MAX_BODY_BYTES } from './vite.boardWrite.types';
import { isObject, type Json } from '../src/data/boardBuild/boardBuild.types';

export function readBody(req: IncomingMessage): Promise<Json> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new BoardWriteError('Request too large.', 413));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
        if (!isObject(parsed)) throw new BoardWriteError('The request body must be a JSON object.');
        resolve(parsed);
      } catch (err) {
        reject(err instanceof BoardWriteError ? err : new BoardWriteError('The request body is not valid JSON.'));
      }
    });
    req.on('error', reject);
  });
}

export function reply(res: ServerResponse, status: number, body: Json): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}
