/**
 * shellEdits.apply.ts -- applies a loop's stored displacements to the loop.
 *
 * The eased falloff: the dots are control points. The offset field
 * -- normal `d` and tangent `s`, in the loop's local frame -- is given at the controls: every edited dot
 * at its own `t`, and the grid dots `k / dotCount` at zero, less any grid dot within half a spacing of
 * an edited dot (the edited dot stands in its place). Between consecutive controls the field is eased
 * by a smoothstep of the arc length, `h(u) = 3u^2 - 2u^3`: zero slope at every control, so there is no
 * kink anywhere. One dot pulled gives a bump from its left neighbour to its right one; two neighbouring
 * dots pulled by the same amount give a straight run (the offset of the outline) between them and ease
 * back to zero at the dots outside them. Each point moves by `d * n + s * T` in its own frame. The loop
 * then has its folds removed (`unfoldEditedLoop`: the swallowtails, then anything still running back on
 * itself), count and order kept, so it never folds at a concave corner or where a tangent offset slides
 * one point past the next. Changing the dot count moves no edited dot (each keeps its `t` and its
 * offset, and stays a control); it re-spaces the zero dots around them, so it changes how wide each
 * easing runs.
 *
 * The parameterisation (what `t` means), shared by the loop and the dots:
 *   - the loop is taken CCW; with `mirrorX` it is first mirrored x -> -x (and re-wound CCW), so a
 *     right half is parameterised in the left half's frame and the same `t` lands on mirrored points;
 *   - `t = 0` is where a ray straight down (-y) from the loop's area centroid leaves the loop (its
 *     lowest crossing). The centroid and the ray are mirror-equivariant and move continuously as the
 *     loop re-derives (a rim change, a key moved), so a stored `t` rides along with the shape instead
 *     of jumping to wherever the derivation's first vertex happens to fall;
 *   - `t` increases CCW, as arc length over the loop's perimeter.
 *
 * The loop keeps its own vertices exactly everywhere an edit does not reach; edges that reach into an
 * edit's window are split at `LOOP_EDIT_DENSIFY_MM` first. An edit record with nothing to apply
 * returns the input loop array itself, so an unedited board rebuilds nothing.
 *
 * Pure functions: no store, no three.js, no WASM.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  LOOP_EDIT_DENSIFY_MM,
  LOOP_EDIT_GRID_CLEARANCE,
  type EditedLoop,
  type LoopDot,
  type LoopEditOptions,
  type LoopPoint,
} from './shellEdits.types';
import { signedArea } from '../outline2d';
import { unfoldEditedLoop, type Vec } from './shellEdits.polygon';
import type { LoopEdits } from '@/types/keyboardTypes.loopEdits';

/** Area centroid of a simple polygon; the vertex mean for a degenerate (zero-area) one. */
function areaCentroid(poly: readonly Vec[]): Vec {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const cross = p[0] * q[1] - q[0] * p[1];
    a += cross;
    cx += (p[0] + q[0]) * cross;
    cy += (p[1] + q[1]) * cross;
  }
  if (Math.abs(a) < 1e-12) {
    let sx = 0;
    let sy = 0;
    for (const p of poly) { sx += p[0]; sy += p[1]; }
    return [sx / poly.length, sy / poly.length];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

/** Outward unit normal of a CCW polygon at vertex k: the bisector of its two edge normals. */
function outwardAt(poly: readonly Vec[], k: number): Vec {
  const n = poly.length;
  const p = poly[(k - 1 + n) % n];
  const c = poly[k];
  const q = poly[(k + 1) % n];
  const e1x = c[0] - p[0];
  const e1y = c[1] - p[1];
  const e2x = q[0] - c[0];
  const e2y = q[1] - c[1];
  const l1 = Math.hypot(e1x, e1y) || 1;
  const l2 = Math.hypot(e2x, e2y) || 1;
  const nx = e1y / l1 + e2y / l2;
  const ny = -e1x / l1 - e2x / l2;
  const l = Math.hypot(nx, ny) || 1;
  return [nx / l, ny / l];
}

/** Outward unit normal of the CCW edge a -> b. */
function edgeNormal(a: Vec, b: Vec): Vec {
  const ex = b[0] - a[0];
  const ey = b[1] - a[1];
  const l = Math.hypot(ex, ey) || 1;
  return [ey / l, -ex / l];
}

/** A loop in its canonical frame: CCW (mirrored first when asked), with the arc length of each vertex
 * and of the `t = 0` anchor. */
interface CanonicalLoop {
  pts: Vec[];
  /** `cum[i]` = arc length from vertex 0 to vertex i; `cum[n]` = the perimeter. */
  cum: number[];
  perimeter: number;
  /** Arc length from vertex 0 to the `t = 0` anchor. */
  anchorS: number;
  mirrorX: boolean;
}

function canonicalLoop(loop: readonly LoopPoint[], mirrorX: boolean): CanonicalLoop {
  let pts: Vec[] = loop.map((p) => [mirrorX ? -p.x : p.x, p.y]);
  // Drop consecutive duplicates (and a repeated closing point) so every edge has a length.
  pts = pts.filter((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-9;
  });
  if (signedArea(pts) < 0) pts.reverse();

  const cum = [0];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    cum.push(cum[i] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const perimeter = cum[pts.length];

  // t = 0: the lowest crossing of the downward vertical ray from the area centroid.
  const [cx, cy] = areaCentroid(pts);
  let anchorS = 0;
  let bestY = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    const dx = q[0] - p[0];
    if ((p[0] - cx) * (q[0] - cx) > 0 || Math.abs(dx) < 1e-12) continue;
    const u = (cx - p[0]) / dx;
    if (u < 0 || u > 1) continue;
    const y = p[1] + (q[1] - p[1]) * u;
    if (y > cy || y >= bestY) continue;
    bestY = y;
    anchorS = cum[i] + (cum[i + 1] - cum[i]) * u;
  }
  return { pts, cum, perimeter, anchorS, mirrorX };
}

/** `t` of an arc length measured from vertex 0. */
const tOfS = (c: CanonicalLoop, s: number): number => {
  const t = (s - c.anchorS) / c.perimeter;
  return t - Math.floor(t);
};

/** Arc length from vertex 0 of a `t`. */
const sOfT = (c: CanonicalLoop, t: number): number => {
  const s = c.anchorS + (t - Math.floor(t)) * c.perimeter;
  return s >= c.perimeter ? s - c.perimeter : s;
};

/** Back from the canonical frame to the loop's own: undo the mirror (and keep CCW in that frame). */
function toOwnFrame(c: CanonicalLoop, pts: Vec[]): LoopPoint[] {
  if (!c.mirrorX) return pts.map(([x, y]) => ({ x, y }));
  return pts.map(([x, y]) => ({ x: -x, y })).reverse();
}

/** A dot in the loop's own frame: on the canonical edge `a -> b` at fraction `u`, offset `d` along the
 * edge's outward normal and `s` along its CCW tangent (both canonical). */
function dotOn(c: CanonicalLoop, a: Vec, b: Vec, u: number, t: number, d: number, s: number): LoopDot {
  const bx = a[0] + (b[0] - a[0]) * u;
  const by = a[1] + (b[1] - a[1]) * u;
  const [nx, ny] = edgeNormal(a, b);
  const tx = -ny;
  const ty = nx;
  const sign = c.mirrorX ? -1 : 1;
  return {
    t,
    x: sign * (bx + nx * d + tx * s),
    y: by + ny * d + ty * s,
    baseX: sign * bx,
    baseY: by,
    nx: sign * nx,
    ny,
    tx: sign * tx,
    ty,
  };
}

// =============================================================================
// The eased field
// =============================================================================

/** One control point of the eased field, canonical frame. */
interface LoopEditControl {
  t: number;
  d: number;
  s: number;
  edited: boolean;
}

const circularDt = (a: number, b: number): number => {
  const dt = Math.abs(a - b) % 1;
  return Math.min(dt, 1 - dt);
};

/** The records that displace their dot: finite, `d` as stored, `s` 0 when absent, one per `t`. */
function editedRecords(edits: LoopEdits | null | undefined): LoopEditControl[] {
  const byT = new Map<number, LoopEditControl>();
  for (const x of edits?.displacements ?? []) {
    if (!Number.isFinite(x.t) || !Number.isFinite(x.d)) continue;
    const { d } = x;
    const s = typeof x.s === 'number' && Number.isFinite(x.s) ? x.s : 0;
    if (d === 0 && s === 0) continue;
    const t = x.t - Math.floor(x.t);
    byT.set(t, { t, d, s, edited: true });
  }
  return [...byT.values()];
}

/** The eased field's controls: every edited dot, and the grid dots not within half a spacing of one;
 * sorted by `t`. Empty when nothing is edited. */
function easedControls(displaced: readonly LoopEditControl[], dotCount: number): LoopEditControl[] {
  if (displaced.length === 0) return [];
  const count = Math.max(1, Math.floor(dotCount));
  const controls = [...displaced];
  for (let k = 0; k < count; k++) {
    const t = k / count;
    if (displaced.some((x) => circularDt(x.t, t) * count < LOOP_EDIT_GRID_CLEARANCE)) continue;
    controls.push({ t, d: 0, s: 0, edited: false });
  }
  return controls.sort((a, b) => a.t - b.t);
}

/** The controls a loop's edits give at a dot count, and the loop's perimeter in mm (a span's length is
 * `((next.t - prev.t) mod 1) * perimeterMm`). Canonical frame. */
export function loopEditControls(
  loop: readonly LoopPoint[],
  edits: LoopEdits | null | undefined,
  dotCount: number,
  options: LoopEditOptions = {},
): { perimeterMm: number; controls: LoopEditControl[] } {
  const c = canonicalLoop(loop, options.mirrorX === true);
  return { perimeterMm: c.perimeter, controls: easedControls(editedRecords(edits), dotCount) };
}

const smoothstep = (u: number): number => u * u * (3 - 2 * u);

/** The length in `t` of the span from `a` to `b` (circular; a lone control spans the whole loop). */
const spanDt = (a: LoopEditControl, b: LoopEditControl, m: number): number =>
  m === 1 ? 1 : ((((b.t - a.t) % 1) + 1) % 1) || 1;

/** The span (a control and the next, circularly) that holds `t`. */
function spanAt(controls: readonly LoopEditControl[], t: number): { a: LoopEditControl; b: LoopEditControl; u: number } {
  const m = controls.length;
  let lo = 0;
  let hi = m - 1;
  let i = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (controls[mid].t <= t) { i = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (i < 0) i = m - 1;
  const a = controls[i];
  const b = controls[(i + 1) % m];
  const along = (((t - a.t) % 1) + 1) % 1;
  return { a, b, u: Math.min(1, along / spanDt(a, b, m)) };
}

/** The eased field at `t`: normal and tangent offsets. */
function easedAt(controls: readonly LoopEditControl[], t: number): { d: number; s: number } {
  const { a, b, u } = spanAt(controls, t);
  if (!a.edited && !b.edited) return { d: 0, s: 0 };
  const h = smoothstep(u);
  return { d: a.d + (b.d - a.d) * h, s: a.s + (b.s - a.s) * h };
}

/** The dot handles of the eased field: its controls, or the plain grid when nothing is edited. */
function easedDots(c: CanonicalLoop, controls: readonly LoopEditControl[], dotCount: number): LoopDot[] {
  const list: LoopEditControl[] = controls.length > 0
    ? [...controls]
    : Array.from({ length: dotCount }, (_, k) => ({ t: k / dotCount, d: 0, s: 0, edited: false }));
  const n = c.pts.length;
  return list.map((k) => {
    const s = sOfT(c, k.t);
    // The first edge whose end reaches `s`.
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (c.cum[mid + 1] < s) lo = mid + 1; else hi = mid;
    }
    const len = c.cum[lo + 1] - c.cum[lo];
    return dotOn(c, c.pts[lo], c.pts[(lo + 1) % n], len > 0 ? (s - c.cum[lo]) / len : 0, k.t, k.d, k.s);
  });
}

// =============================================================================
// Dots and the edited loop
// =============================================================================

/** The loop split at the densify spacing wherever `inWindow(s0, len)` says an edge reaches an edit. */
function densify(c: CanonicalLoop, inWindow: (s0: number, len: number) => boolean): { dense: Vec[]; denseS: number[] } {
  const n = c.pts.length;
  const dense: Vec[] = [];
  const denseS: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = c.pts[i];
    const b = c.pts[(i + 1) % n];
    const len = c.cum[i + 1] - c.cum[i];
    dense.push(a);
    denseS.push(c.cum[i]);
    if (!inWindow(c.cum[i], len)) continue;
    const pieces = Math.ceil(len / LOOP_EDIT_DENSIFY_MM);
    for (let j = 1; j < pieces; j++) {
      const u = j / pieces;
      dense.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
      denseS.push(c.cum[i] + len * u);
    }
  }
  return { dense, denseS };
}

/**
 * The handles on a derived loop: the eased field's controls (see the file header), or the plain
 * `dotCount` grid when nothing is edited. A dot sits on the derived loop's edge at its `t`, its frame is
 * that edge's outward normal and CCW tangent, and it is displayed at `base + d * n + s * T`.
 */
export function resampleLoopDots(
  loop: readonly LoopPoint[],
  edits: LoopEdits | null | undefined,
  dotCount: number,
  options: LoopEditOptions = {},
): LoopDot[] {
  const count = Math.floor(dotCount);
  if (loop.length < 3 || !(count > 0)) return [];
  const c = canonicalLoop(loop, options.mirrorX === true);
  if (c.pts.length < 3 || !(c.perimeter > 0)) return [];
  return easedDots(c, easedControls(editedRecords(edits), count), count);
}

/** The edited loop: one point per dense vertex, in order (a wall ring split finer than the densify
 * spacing comes back with its count unchanged, so it stays paired), folds removed. */
function applyEased(c: CanonicalLoop, controls: readonly LoopEditControl[]): { pts: Vec[]; folded: boolean } {
  // The windows: every span with an edited control at either end, as [t0, t0 + dt].
  const m = controls.length;
  const windows: Array<[number, number]> = [];
  controls.forEach((a, i) => {
    const b = controls[(i + 1) % m];
    if (a.edited || b.edited) windows.push([a.t, spanDt(a, b, m)]);
  });
  const edgeInWindow = (s0: number, len: number): boolean => {
    const t0 = tOfS(c, s0);
    const dt = len / c.perimeter;
    return windows.some(([w0, wdt]) => (((w0 - t0) % 1) + 1) % 1 <= dt || (((t0 - w0) % 1) + 1) % 1 <= wdt);
  };
  const { dense, denseS } = densify(c, edgeInWindow);

  let moved = false;
  const pushed: Vec[] = dense.map((p, k) => {
    const { d, s } = easedAt(controls, tOfS(c, denseS[k]));
    if (d === 0 && s === 0) return p;
    moved = true;
    // Normal `n` (the vertex's outward bisector) and CCW tangent `(-n.y, n.x)`.
    const [nx, ny] = outwardAt(dense, k);
    return [p[0] + nx * d - ny * s, p[1] + ny * d + nx * s];
  });
  if (!moved) return { pts: pushed, folded: false };
  const { loop, folded } = unfoldEditedLoop(dense, pushed);
  return { pts: loop, folded };
}

/**
 * Applies a loop's displacements. Returns the edited loop, CCW and implicitly closed, and whether it still
 * runs back on itself after the fold removal (`folded`). The dot count is the grid the field is defined on;
 * with `dotCount < 1` the loop is returned unedited.
 *
 * With nothing to apply the input array itself is returned as the loop.
 */
export function applyLoopEdits(
  loop: readonly LoopPoint[],
  edits: LoopEdits | null | undefined,
  dotCount: number,
  options: LoopEditOptions = {},
): EditedLoop {
  const unedited: EditedLoop = { loop: loop as LoopPoint[], folded: false };
  if (loop.length < 3) return unedited;
  const displaced = editedRecords(edits);
  if (displaced.length === 0 || !(Math.floor(dotCount) >= 1)) return unedited;
  const c = canonicalLoop(loop, options.mirrorX === true);
  if (c.pts.length < 3 || !(c.perimeter > 0)) return unedited;
  const { pts, folded } = applyEased(c, easedControls(displaced, dotCount));
  return { loop: toOwnFrame(c, pts), folded };
}
