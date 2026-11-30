/**
 * lykillApi.post.ts -- the app's requests to the dev channel. The only file that names the
 * route; dev only (see `index.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CommandOutcome, QueuedCommand } from './lykillApi.types';

const API = '/api/lykill';

/** One held poll: the next command, or null when the server's hold ran out. Throws on a network error or a bad reply. */
export async function pollCommand(signal: AbortSignal): Promise<QueuedCommand | null> {
  const res = await fetch(`${API}/poll`, { cache: 'no-store', signal });
  if (!res.ok) throw new Error(`poll answered ${res.status}`);
  const body = (await res.json()) as { command?: QueuedCommand };
  return body.command ?? null;
}

export async function postResult(id: number, result: CommandOutcome): Promise<void> {
  const res = await fetch(`${API}/result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, result }),
  });
  if (!res.ok) throw new Error(`result answered ${res.status}`);
}

/** Posts a text (the pose block or the log); resolves true when the server kept it. */
export async function postText(kind: 'pose' | 'log' | 'shot', text: string): Promise<boolean> {
  try {
    const res = await fetch(`${API}/${kind}`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: text });
    return res.ok;
  } catch {
    return false;
  }
}
