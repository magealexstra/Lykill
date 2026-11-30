/**
 * shellEdits.types.ts -- the dots edit record: the flat engine's plate outline and walls' bottom loop.
 *
 * Rules seed, edits persist: a derived loop is never stored. What is stored is
 * a list of displacements, each at a normalised arc-length position `t` on the derived loop and given
 * in the loop's local frame there (outward normal `d`, tangent `s`), together with the
 * `derivationKey` of the loop they were written against. When the loop re-derives the same records
 * are applied to the new loop, so nothing a user did is cleared by a rebuild. The stored record (`LoopEdits`) is
 * `types/keyboardTypes.loopEdits.ts`; the points, dots and options are here.
 *
 * Coordinates: right-handed, Z-up, mm, per-body origin, one flat plane (`ui/src/types/lykillBoard.ts`).
 * Every loop here is a plan (XY) polygon, implicitly closed (the last point is not repeated), CCW.
 *
 * Engine-neutral by contract: no store, no three.js, no WASM anywhere in this family.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** A plan-space point. `{x, y}` and not a tuple: it is what both engines' outlines carry. */
export interface LoopPoint {
  x: number;
  y: number;
}

/**
 * One handle on the loop. `baseX`/`baseY` is the dot on the derived loop, `nx`/`ny` the outward unit
 * normal there and `tx`/`ty` the unit tangent of the record's `s` (both in the loop's own frame), and
 * `x`/`y` where it is displayed: `base + d * n + s * t` with the dot's offset `(d, s)`. A drag is
 * converted back to an offset against `base`, `n` and the tangent, never against the displayed point.
 *
 * The dots are the eased field's control points (`shellEdits.apply.ts`): the grid dots `k / dotCount`,
 * less any within half a spacing of an edited dot, plus every edited dot at its own `t`.
 */
export interface LoopDot {
  t: number;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  nx: number;
  ny: number;
  tx: number;
  ty: number;
}

/** What `applyLoopEdits` returns: the edited loop (CCW, implicitly closed). */
export interface EditedLoop {
  loop: LoopPoint[];
  /** True when the loop still runs back on itself after the fold removal (`unfoldEditedLoop`); the
   * drag constraint refuses such a loop. */
  folded: boolean;
}

/**
 * How a loop's edits apply. A dot's offset spreads along the loop by the eased falloff: the dots
 * are control points. The offset field is defined at the dots of a `dotCount` grid (edited dots at their own
 * `t`, every other dot 0) and eased between consecutive dots by a smoothstep in arc length, so it has zero slope
 * at every dot: one dot pulled gives a bump spanning its two neighbours, two neighbouring dots pulled together
 * give a straight run between them. `dotCount` is the grid, not only the handles.
 */
export interface LoopEditOptions {
  /**
   * Parameterise the loop in its mirror image (x -> -x). A split board's right half passes `true`:
   * the halves are mirrors in x, so the same `(t, d)` then lands on mirrored points of the two loops
   * (the side rule's `'both'`). The returned loop and dots are in the loop's own frame.
   */
  mirrorX?: boolean;
}

/**
 * The eased falloff's fold limit on the tangent component: between two consecutive dots `L` mm apart
 * the tangent offsets may differ by at most this fraction of `L`. The smoothstep's steepest slope is
 * 1.5, so the along-loop map `u + ds * h(u / L)` stays monotone (no point overtakes its neighbour, the
 * loop cannot fold along itself) while `|ds| < L / 1.5`; 0.6 keeps a margin under that 0.667.
 */
export const LOOP_EDIT_TANGENT_SPAN_MAX = 0.6;

/** A grid dot closer than this many spacings to an edited dot is not a control point (eased falloff):
 * the edited dot stands in its place, and its zero neighbours stay at least half a spacing away. */
export const LOOP_EDIT_GRID_CLEARANCE = 0.5 - 1e-3;

/**
 * Densification spacing inside an edit's window. The derived outline carries its own vertices only
 * (a Round join at 32 segments per 360 degrees, straight runs between), so the eased field would have
 * nothing to bend on a long straight edge. Edges that reach into a window are split at this spacing
 * first; everywhere else the loop keeps its own vertices exactly. The chord error of the eased profile
 * is at most `h^2 / 8 * 6 d / L^2` (the smoothstep's second derivative peaks at `6 / L^2`): 0.007 mm for
 * a 10 mm push over a 16 mm span.
 */
export const LOOP_EDIT_DENSIFY_MM = 0.5;
