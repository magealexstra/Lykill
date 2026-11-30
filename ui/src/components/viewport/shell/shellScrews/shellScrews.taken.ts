/**
 * shellScrews.taken.ts -- the stretches of a wall loop no screw may stand on (`takenSpansOnLoop`), read by the caller's
 * own test along the loop, and the loop's points cleaned of zero-length edges, which the rule reads too.
 *
 * Pure: no store, no three.js, no WASM.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ScrewLoopPoint, ScrewTakenSpan } from './shellScrews.types';

/** Points closer than this are one point, mm. */
export const WELD_MM = 1e-6;

/** The loop's points without zero-length edges. */
export function cleaned(loop: readonly ScrewLoopPoint[]): ScrewLoopPoint[] {
  const out: ScrewLoopPoint[] = [];
  for (const p of loop) {
    const q = out.at(-1);
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > WELD_MM) out.push(p);
  }
  while (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= WELD_MM) out.pop();
  return out;
}

/**
 * What the taken scan reads at a point of the loop: whether a screw there is taken, and how far along the loop past the
 * point, mm, that reading is sure to hold (no taken stretch begins within it where the point is free, no free one where
 * it is taken). The reader proves the arc from its own clearance and the speed of what it measures along the loop; 0
 * promises nothing past the point.
 */
export interface TakenRead {
  taken: boolean;
  holdsMm: number;
}

/** How far inside a reading's sure arc a sample must stand to take that reading unread, mm: the arcs are floating
 * point. */
const HOLD_MARGIN_MM = 1e-6;

/**
 * The stretches of `loop` (arc lengths from its first point along its own order) where a screw is taken (`read`, given
 * the point and its arc), on samples every `stepMm` along it: each run of taken samples, out to the samples either
 * side, is one span. A sample inside the sure arc of the last one read (`TakenRead.holdsMm`) takes that reading
 * without being read, so the scan jumps over clear wall and the spans are exactly the ones every sample read gives.
 * Empty where nothing is taken; one span of the whole perimeter where everything is.
 */
export function takenSpansOnLoop(loop: readonly ScrewLoopPoint[], read: (x: number, y: number, arcMm: number) => TakenRead, stepMm: number): ScrewTakenSpan[] {
  const pts = cleaned(loop);
  const n = pts.length;
  if (n < 3) return [];
  const cum: number[] = [0];
  for (let i = 0; i < n; i++) cum.push(cum[i] + Math.hypot(pts[(i + 1) % n][0] - pts[i][0], pts[(i + 1) % n][1] - pts[i][1]));
  const L = cum[n];
  const count = Math.max(3, Math.ceil(L / stepMm));
  const step = L / count;
  const taken: boolean[] = new Array<boolean>(count);
  let i = 0;
  for (let k = 0; k < count;) {
    const s = k * step;
    while (i < n - 1 && cum[i + 1] < s) i++;
    const u = (s - cum[i]) / Math.max(1e-12, cum[i + 1] - cum[i]);
    const a = pts[i], b = pts[(i + 1) % n];
    const r = read(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, s);
    let next = k + 1;
    while (next < count && (next - k) * step < r.holdsMm - HOLD_MARGIN_MM) next++;
    taken.fill(r.taken, k, next);
    k = next;
  }
  if (taken.every(Boolean)) return [{ fromMm: 0, toMm: L }];
  const first = taken.findIndex((t) => !t);
  const spans: ScrewTakenSpan[] = [];
  for (let k = 0; k < count; k++) {
    const at = (first + k) % count;
    if (!taken[at] || taken[(at - 1 + count) % count]) continue;
    let len = 1;
    while (taken[(at + len) % count]) len++;
    spans.push({ fromMm: ((at - 1 + count) % count) * step, toMm: ((at + len) % count) * step });
  }
  return spans;
}
