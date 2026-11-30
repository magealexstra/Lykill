/**
 * flatEdits.wallBottom.ts -- the walls' bottom outer loop with its edits applied.
 *
 * The loop is derived, never stored: the edited plate outline carried down by the draft over the
 * wall's drop (`buildSideEnclosure` offsets the wall's top ring outward by `drop * tan(draft)`). So a
 * plate edit reaches the bottom, and the bottom's own edits (`wallBottomEdits{Side}`, the shared
 * `LoopEdits` record) apply on top of it through `applyLoopEdits`, with the plate's falloff (eased, on
 * the `borderDotCount` grid, `FLAT_LOOP_EDIT_OPTIONS`).
 *
 * The wall is lofted between its top ring and its bottom ring vertex for vertex, so the edited bottom
 * has to stay paired with the top. The derived bottom is a per-vertex offset of the top (same count,
 * same order); `applyLoopEdits` keeps every input vertex and only adds vertices where it splits an edge
 * longer than `LOOP_EDIT_DENSIFY_MM` inside an edit's window (the eased falloff's fold removal moves
 * points, it never adds or drops one). So when a half has a bottom edit, both rings are first split in
 * lockstep, every edge under that spacing: the edit then adds no vertex, returns one point per input
 * point in the input's order (the loop is CCW in its own frame; with `mirrorX` the shared layer
 * re-winds and returns it in the same order), and top vertex k pairs with edited bottom vertex k. The
 * top ring gains only collinear points; its shape is the plate outline's exactly. A half with no bottom
 * edit is not split at all: its rings are the derived ones.
 *
 * `t` on the split loop is `t` on the derived loop (the same polygon: same perimeter, same area
 * centroid, same anchor), so the dots the gizmo resamples on `derived` write displacements that land
 * where the builder applies them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  LOOP_EDIT_DENSIFY_MM,
  applyLoopEdits,
  hasLoopEdit,
  seedLoopEdits,
  type LoopEdits,
  type LoopPoint,
} from '../../shell/shellEdits';
import type { Vec2 } from 'manifold-3d';
import { signedArea } from '../../shell/outline2d';
import { FLAT_LOOP_EDIT_OPTIONS, type WallBottomOutline } from './flatEdits.types';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';

/**
 * The lockstep split spacing: under the shared layer's own densify spacing with a margin, so no edge
 * it measures (in its mirrored frame, to floating-point) reaches the point where it would split it.
 */
const WALL_BOTTOM_PAIR_SPACING_MM = 0.9 * LOOP_EDIT_DENSIFY_MM;

/** The wall's two outer rings, paired vertex for vertex, and what the half publishes. */
interface WallBottomRings {
  /** The top outer ring the loft pairs with `bottom`: the plate outline, split in lockstep when the
   * bottom is edited. */
  top: LoopPoint[];
  /** The bottom outer ring: the derived bottom with the bottom edits applied. Same length as `top`. */
  bottom: LoopPoint[];
  /** Where each vertex of the unsplit rings sits in `top` / `bottom`: `bottom[originalIndex[i]]` is
   * derived bottom vertex `i`, edited. The identity when nothing was split. */
  originalIndex: number[];
  /** True when an edit was applied (the half's bottom differs from the derived one). */
  edited: boolean;
  /** What the half publishes to `geometryStore.wallBottomOutline{Side}`. */
  published: WallBottomOutline;
  /** Why the bottom edits were not applied (the bottom loop is CW, or the edit changed the vertex count, so the rings
   * cannot be paired): the half builds its derived bottom, and the line goes to the collisions bar. `null` when the
   * edits were applied or there were none. */
  failure: string | null;
}

const loopArea = (loop: readonly LoopPoint[]): number => signedArea(loop.map((p): Vec2 => [p.x, p.y]));

/** Both rings split in lockstep: edge i of each is cut into the same number of equal pieces, enough
 * that the longer of the two is under the pairing spacing. */
export function splitInLockstep(top: readonly LoopPoint[], bottom: readonly LoopPoint[]) {
  const n = top.length;
  const splitTop: LoopPoint[] = [];
  const splitBottom: LoopPoint[] = [];
  const originalIndex: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = top[i];
    const b = top[(i + 1) % n];
    const c = bottom[i];
    const e = bottom[(i + 1) % n];
    const len = Math.max(Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(e.x - c.x, e.y - c.y));
    const pieces = Math.max(1, Math.ceil(len / WALL_BOTTOM_PAIR_SPACING_MM));
    originalIndex.push(splitTop.length);
    for (let j = 0; j < pieces; j++) {
      const u = j / pieces;
      splitTop.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
      splitBottom.push({ x: c.x + (e.x - c.x) * u, y: c.y + (e.y - c.y) * u });
    }
  }
  return { splitTop, splitBottom, originalIndex };
}

/**
 * The wall's paired outer rings for one half. `top` is the wall's top outer ring (the edited plate
 * outline as the wall builder cleaned it), `derivedBottom` its per-vertex draft offset (same length,
 * same order), `derivationKey` the bottom loop's own key, `dotCount` the eased field's grid.
 */
export function resolveWallBottomRings(
  top: readonly LoopPoint[],
  derivedBottom: readonly LoopPoint[],
  stored: LoopEdits | null | undefined,
  side: HalfSide,
  derivationKey: string,
  dotCount: number,
): WallBottomRings {
  const mirrorX = side === 'right';
  const derived = derivedBottom.map((p) => ({ x: p.x, y: p.y }));
  // The gizmo checks a drag on the loop this builder edits, the lockstep-split bottom (the same
  // polygon, so the same dots and `t`), not the coarser derived one.
  const pairable = top.length === derivedBottom.length && top.length >= 3 && loopArea(derivedBottom) >= 0;
  const checked = pairable ? splitInLockstep(top, derivedBottom).splitBottom : derived;
  const published: WallBottomOutline = { outer: derived, derived: checked, derivationKey, mirrorX };
  const unedited: WallBottomRings = {
    top: top.map((p) => ({ x: p.x, y: p.y })),
    bottom: derived,
    originalIndex: derived.map((_, i) => i),
    edited: false,
    published,
    failure: null,
  };
  const edits = seedLoopEdits(stored, derivationKey);
  if (!hasLoopEdit(edits) || top.length !== derivedBottom.length || top.length < 3) {
    return unedited;
  }

  // The pairing needs the rings CCW in their own frame (the flat outline is, by construction:
  // `shell/outline2d` normalises it); the shared layer re-winds a CW loop and would return it reversed.
  if (loopArea(derivedBottom) < 0) {
    return { ...unedited, failure: 'the bottom edits are not applied: the bottom loop is wound clockwise and cannot be paired with the top; the wall builds its derived bottom' };
  }
  const { splitTop, splitBottom, originalIndex } = splitInLockstep(top, derivedBottom);
  const { loop } = applyLoopEdits(splitBottom, edits, dotCount, { ...FLAT_LOOP_EDIT_OPTIONS, mirrorX });
  if (loop.length !== splitBottom.length) {
    // The edit changed the vertex count, so the rings cannot be paired.
    return {
      ...unedited,
      failure: `the bottom edits are not applied: the edited bottom has ${loop.length} vertices against ${splitBottom.length} and cannot be paired with the top; the wall builds its derived bottom`,
    };
  }
  return {
    top: splitTop,
    bottom: loop,
    originalIndex,
    edited: true,
    published: { outer: loop, derived: splitBottom, derivationKey, mirrorX },
    failure: null,
  };
}
