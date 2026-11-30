/**
 * PartFitCard.save -- the Part fit card's own Save: Fit to Mount's three figures posted to the dev server's part write
 * endpoint (`vite.partWrite`), which writes them into the part's folder (`dimensions.json`), never the board's file. The
 * outcome is the reply as the card says it, or why none came. Dev only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { FitSeat } from '@/stores/partFitStore';

/** The save as the card shows it: where the figures went (the folder's file, relative to `assets/`), or why not. */
export type PartFitOutcome =
  | { ok: true; path: string }
  | { ok: false; reason: string };

interface Reply {
  ok?: boolean;
  path?: string;
  error?: string;
}

/** `seat` written to the folder of the part option `partOptionId`: the request to the endpoint and the outcome as the reply says it. */
export async function postPartFit(partOptionId: string, seat: FitSeat): Promise<PartFitOutcome> {
  try {
    const res = await fetch('/api/part-write/fit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ partOptionId, boardSeatXMm: seat.x, boardSeatYMm: seat.y, boardSeatZMm: seat.z }),
    });
    let parsed: Reply | null = null;
    try {
      parsed = JSON.parse(await res.text()) as Reply;
    } catch {
      parsed = null;
    }
    if (res.ok && parsed?.ok && typeof parsed.path === 'string') return { ok: true, path: parsed.path };
    return { ok: false, reason: parsed?.error ?? `The save did not reach the part writer (the dev server answered ${res.status}); the figures were not written.` };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
