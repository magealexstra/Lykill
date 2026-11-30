/**
 * shellEdits.constrain.ts -- where a dot drag may land.
 *
 * A dot moves in x and y: anywhere outside the derived outline, and a drag inward
 * stops at the outline (the plate never shrinks into the rim). The move is stored in the loop's local
 * frame at the dot's `t` (`LoopDisplacement`: normal `d`, tangent `s`), and a tangent move displaces
 * the loop sideways; the dot keeps its `t`. Three rules make that safe:
 *
 *   1. `d >= 0`: the dot never goes behind its own tangent line.
 *   2. the tangent component is bounded against the two neighbouring controls, so the eased field's
 *      along-loop map stays monotone and no point overtakes its neighbour (`LOOP_EDIT_TANGENT_SPAN_MAX`);
 *   3. the loop the builder makes of the record (`applyLoopEdits`, the same call on the same loop) is
 *      checked: no point inside the derived loop, no two edges crossing, nothing left running back on
 *      itself after the fold removal.
 *
 * The drag is clamped along itself, so a dot sliding into a limit stops there rather than jumping
 * sideways to a projected solution. Each frame the dot moves from where it stands
 * toward the requested offset and stops at the first point where a rule would fail: rules 1 and 2 are
 * linear along the move and are solved exactly, rule 3 is bisected. So a refused move leaves the dot on
 * the segment it was dragged along, never elsewhere.
 *
 * A consumer may add a test of its own (`LoopEditAcceptor`, additive): the
 * flat engine refuses a loop that would put two screw holes within a boss diameter. A move it refuses is cut back the same way.
 *
 * The gizmo calls this once per half under the side rule, feeding each half's result to the next, so
 * a `'both'` drag lands where it is sound on both halves.
 *
 * Pure functions: no store, no three.js, no WASM.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { applyLoopEdits, loopEditControls } from './shellEdits.apply';
import { deepestInside, loopSelfCrosses, type Vec } from './shellEdits.polygon';
import { isSameLoopT, withLoopDisplacement } from './shellEdits.seed';
import {
  LOOP_EDIT_TANGENT_SPAN_MAX,
  type LoopEditOptions,
  type LoopPoint,
} from './shellEdits.types';
import type { LoopEdits } from '@/types/keyboardTypes.loopEdits';

/** A dot's offset in its local frame: normal `d` (mm, outward), tangent `s` (mm, CCW canonical). */
export interface LoopOffset {
  d: number;
  s: number;
}

/** How deep a point may stand inside the derived loop and still count as on it (mm): floating-point
 * noise on a dot that slides along a straight edge. */
const INSIDE_TOLERANCE_MM = 1e-3;

/** Bisection steps when a move is cut back: 2^-12 of the drag, well under 0.01 mm for any drag. */
const CUT_BACK_STEPS = 12;

/** How far behind its tangent line a dot may be asked to go and still count as on it (mm): the
 * floating-point noise of a pointer sliding along the outline, which must not stop the slide. */
const ON_OUTLINE_TOLERANCE_MM = 1e-6;

/** The dot's stored offset at `t`, or zero. */
function loopOffsetAt(edits: LoopEdits | null | undefined, t: number): LoopOffset {
  const x = (edits?.displacements ?? []).find((r) => isSameLoopT(r.t, t));
  return x ? { d: x.d, s: typeof x.s === 'number' ? x.s : 0 } : { d: 0, s: 0 };
}

/**
 * A consumer's own test of an edited loop, on top of the three rules (the flat engine's screw holes,
 * `flatEdits.fastenerFollow.ts`). Given the loop the edits give, true when
 * the consumer can build it. Called only on a loop that already passes the three rules.
 */
type LoopEditAcceptor = (loop: readonly LoopPoint[]) => boolean;

/** True when the loop the builder makes of these edits neither enters the derived loop, nor crosses
 * itself, nor runs back on itself, and the consumer's `accept` (when given) takes it. */
function isLoopEditSound(
  derived: readonly LoopPoint[],
  edits: LoopEdits,
  dotCount: number,
  options: LoopEditOptions,
  accept?: LoopEditAcceptor,
): boolean {
  const { loop, folded } = applyLoopEdits(derived, edits, dotCount, options);
  if (loop === derived) return true;
  if (folded) return false;
  const base: Vec[] = derived.map((p) => [p.x, p.y]);
  const pts: Vec[] = loop.map((p) => [p.x, p.y]);
  // A point the edit did not move stands on the derived loop: only the moved ones can be inside it.
  const moved = loop.length === derived.length ? pts.filter((p, i) => p[0] !== derived[i].x || p[1] !== derived[i].y) : pts;
  return deepestInside(base, moved) <= INSIDE_TOLERANCE_MM && !loopSelfCrosses(pts) && (!accept || accept(loop));
}

/** Rule 2: the tangent offset's bounds at `t`, from the neighbouring controls and their spans. */
function tangentBounds(
  derived: readonly LoopPoint[],
  edits: LoopEdits,
  t: number,
  dotCount: number,
  options: LoopEditOptions,
): [number, number] {
  // The controls with this dot edited (any non-zero offset makes it a control at its own `t`).
  const probe = withLoopDisplacement(edits, edits.derivationKey, t, 1);
  const { perimeterMm, controls } = loopEditControls(derived, probe, dotCount, options);
  const i = controls.findIndex((k) => isSameLoopT(k.t, t));
  if (i < 0 || controls.length < 3) return [0, 0];
  const prev = controls[(i - 1 + controls.length) % controls.length];
  const next = controls[(i + 1) % controls.length];
  const lPrev = ((((t - prev.t) % 1) + 1) % 1) * perimeterMm;
  const lNext = ((((next.t - t) % 1) + 1) % 1) * perimeterMm;
  const k = LOOP_EDIT_TANGENT_SPAN_MAX;
  return [Math.max(prev.s - k * lPrev, next.s - k * lNext), Math.min(prev.s + k * lPrev, next.s + k * lNext)];
}

/** How far along a move from `from` by `step` a linear bound `value + f * rate` stays on its side of
 * `limit` (`above`: stays at or above it): the largest `f` in [0, 1], 0 when it already fails and the
 * move makes it worse. */
function linearReach(value: number, rate: number, limit: number, above: boolean): number {
  const gap = above ? value - limit : limit - value;
  const closing = above ? -rate : rate;
  if (closing <= 0) return 1;
  return Math.min(1, Math.max(0, gap / closing));
}

/**
 * The offset a drag of the dot at `t` may store on this loop: the furthest point along the move from
 * the dot's current offset toward `request` where the three rules (and the consumer's `accept`, when
 * given) hold. `derived` is the loop the edits are measured against, `edits` the half's record as it
 * stands (seeded to the loop's key). Returns the current offset when no part of the move is sound.
 */
export function constrainLoopOffset(
  derived: readonly LoopPoint[],
  edits: LoopEdits,
  t: number,
  request: LoopOffset,
  dotCount: number,
  options: LoopEditOptions = {},
  accept?: LoopEditAcceptor,
): LoopOffset {
  const current = loopOffsetAt(edits, t);
  const wanted: LoopOffset = {
    d: Number.isFinite(request.d) ? request.d : current.d,
    s: Number.isFinite(request.s) ? request.s : current.s,
  };
  const at = (f: number): LoopOffset => ({
    d: Math.max(0, current.d + (wanted.d - current.d) * f),
    s: current.s + (wanted.s - current.s) * f,
  });
  // Rules 1 and 2, exactly: the part of the move that keeps d >= 0 and s inside its bounds.
  const [sLo, sHi] = tangentBounds(derived, edits, t, dotCount, options);
  const dd = wanted.d - current.d;
  const ds = wanted.s - current.s;
  const reach = Math.min(
    linearReach(current.d, dd, -ON_OUTLINE_TOLERANCE_MM, true),
    sLo <= sHi ? linearReach(current.s, ds, sLo, true) : 1,
    sLo <= sHi ? linearReach(current.s, ds, sHi, false) : 1,
  );
  const sound = (o: LoopOffset) =>
    isLoopEditSound(derived, withLoopDisplacement(edits, edits.derivationKey, t, o.d, o.s), dotCount, options, accept);
  if (reach <= 0) return current;
  if (sound(at(reach))) return at(reach);
  // The loop as it stands is already unsound (a re-derived outline under an old edit): the drag is not
  // blocked, so the user can pull the dot out of the fault.
  if (!sound(current)) return at(reach);
  // Rule 3: bisected along the move.
  let lo = 0;
  let hi = reach;
  for (let step = 0; step < CUT_BACK_STEPS; step++) {
    const mid = (lo + hi) / 2;
    if (sound(at(mid))) lo = mid; else hi = mid;
  }
  return at(lo);
}
