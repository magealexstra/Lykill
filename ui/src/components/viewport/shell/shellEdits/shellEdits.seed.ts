/**
 * shellEdits.seed.ts -- the edit record's lifecycle: seeded empty, re-applied by `t` when the loop
 * re-derives, written one displacement at a time.
 *
 * Rules seed, edits persist. A loop with no record gets an empty one keyed to
 * its `derivationKey`. A record written against an older key keeps its displacements: `t` is the
 * normalised arc-length position on whatever loop is derived now (`shellEdits.apply.ts` anchors it
 * so it rides along with the shape), so the same pairs apply to the new loop and nothing a user did
 * is cleared by a rebuild. Only the user clears an edit.
 *
 * Pure functions: no store, no three.js, no WASM.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LoopDisplacement, LoopEdits } from '@/types/keyboardTypes.loopEdits';

/** Two `t` values closer than this are the same dot (a dot index at the same dot count always
 * reproduces its `t` exactly; this only absorbs the quantisation below). */
const SAME_T_EPS = 1e-6;

/** Stored precision: `t` to 1e-6 of the perimeter (under 1 um on any real board), `d` and `s` to
 * 1e-3 mm. */
const quantT = (t: number): number => {
  const wrapped = t - Math.floor(t);
  const q = Math.round(wrapped * 1e6) / 1e6;
  return q >= 1 ? 0 : q;
};
const quantD = (d: number): number => Math.round(d * 1000) / 1000;

/** Two `t` values name the same dot (circularly, to `SAME_T_EPS`). */
export function isSameLoopT(a: number, b: number): boolean {
  const dt = Math.abs(a - b) % 1;
  return Math.min(dt, 1 - dt) <= SAME_T_EPS;
}

/**
 * The record that applies to a loop derived now under `derivationKey`: an empty one when there is
 * none, the stored one when its key matches, and the stored displacements re-keyed to the new loop
 * when it does not.
 */
export function seedLoopEdits(stored: LoopEdits | null | undefined, derivationKey: string): LoopEdits {
  if (!stored) return { derivationKey, displacements: [] };
  if (stored.derivationKey === derivationKey) return stored;
  return { derivationKey, displacements: stored.displacements };
}

/** True when a record displaces anything: a normal offset or a tangent offset. */
export function hasLoopEdit(edits: LoopEdits | null | undefined): boolean {
  return (edits?.displacements ?? []).some((x) => x.d !== 0 || (typeof x.s === 'number' && x.s !== 0));
}

/**
 * Writes one displacement: takes the place of the one at the same `t`, drops it when it moves its dot nowhere
 * (`d <= 0` and `s = 0`: an inward drag stops at the derived loop, and a dot on the derived loop needs
 * no record), keeps the list sorted by `t`. `d` is clamped outward here, where it is written, so no record holds a
 * negative `d` and the readers (`editedRecords`, `loopOffsetAt`) take `d` as stored. `s` (the tangent component) is
 * written only when it is not 0, so a normal-only drag writes `{ t, d }` alone. The result is keyed to
 * `derivationKey`, the loop the drag was made on.
 */
export function withLoopDisplacement(
  stored: LoopEdits | null | undefined,
  derivationKey: string,
  t: number,
  d: number,
  s = 0,
): LoopEdits {
  const tq = quantT(t);
  const dq = Number.isFinite(d) ? quantD(Math.max(0, d)) : 0;
  const sq = Number.isFinite(s) ? quantD(s) + 0 : 0;
  const kept: LoopDisplacement[] = (stored?.displacements ?? []).filter((x) => !isSameLoopT(x.t, tq));
  if (sq !== 0) kept.push({ t: tq, d: dq, s: sq });
  else if (dq > 0) kept.push({ t: tq, d: dq });
  kept.sort((a, b) => a.t - b.t);
  return { derivationKey, displacements: kept };
}

/**
 * A short, stable string of what an edit record does to its loop: the displacements, not the key
 * (the caller's own stamp already carries the derivation). Two records that move the same dots by the
 * same amounts give the same string, so a build stamped with it is invalidated by an edit and by
 * nothing else. The dot count is the grid the eased field is defined on, so the
 * caller passes it and it is part of the string whenever something is edited.
 */
export function loopEditsSignature(edits: LoopEdits | null | undefined, dotCount?: number): string {
  const parts = (edits?.displacements ?? [])
    .filter((x) => x.d !== 0 || (typeof x.s === 'number' && x.s !== 0))
    .map((x) => {
      const base = `${quantT(x.t).toFixed(6)}:${quantD(x.d).toFixed(3)}`;
      return typeof x.s === 'number' && x.s !== 0 ? `${base}:${quantD(x.s).toFixed(3)}` : base;
    });
  if (parts.length === 0) return 'none';
  return dotCount !== undefined ? `${parts.join(',')}@${Math.floor(dotCount)}` : parts.join(',');
}
