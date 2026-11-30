/**
 * flatEdits.screwAnchors.ts -- where a flat board's screws go.
 *
 * The screws are the shared band rule's (`screwAnchorsOnLoop`, `shell/shellScrews/`), run on the half's UNEDITED
 * derived outline: a screw at every corner of the outline's band (its convex hull) that turns more than the rule's
 * angle, one from the part for each encoder on the band, and one at the centre of any run between screws over the
 * rule's long run. A bay, a column step and an inside turn never meet the band and take none. The count is the rule's,
 * and the user may ask for more (`askedCount`). Each anchor is then taken to the nearest point of the
 * boss-inset locus (the outline inset by the wall-boss inset, the line every default hole sits on); the faceplate and
 * baseplate twins, the socket rule and the follow of an edited wall run on that point in `buildSideEnclosure`.
 *
 * PLACE, NEVER SLIDE: the rule runs with the TAKEN spans out (`takenSpansOnLoop`): the stretches of the outline whose
 * point on the locus would put a boss's box in a part's box or a cutter's hole (`taken`, read in the half's own
 * frame), so every screw lands in free wall from the start.
 * The `taken` read is the caller's, at a point of the locus: it answers for the bosses the point becomes (the
 * faceplate boss and, where the pair is split apart, its baseplate twin at their built places), so a screw the rule
 * leaves in free wall builds in free wall. It also says how far along the outline its answer is sure to hold
 * (`FlatTakenRead`), and the scan jumps that far.
 *
 * Every body is solved on its own outline against its own keep-outs and encoders: each half of a split board, and a
 * board of one body as one. A right half is taken into the left half's mirror frame first (x -> -x). The anchors are
 * ordered by their angle round the outline's bounding-box centre, starting from the lower-left diagonal and going
 * counter-clockwise in that frame, so hole `i` is the same screw on both halves wherever the two runs agree.
 *
 * Pure functions: plan-space geometry only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { ensureCCW, offsetPolygon2D } from '../../enclosure';
import { LoopSegmentIndex } from '../../enclosure/loopSegmentIndex';
import type { LoopPoint } from '../../shell/shellEdits';
import { screwAnchorsOnLoop, takenSpansOnLoop, type ScrewAnchor, type ScrewCountRead, type ScrewEncoder, type TakenRead } from '../../shell/shellScrews';
import { closestOnLoop } from './flatEdits.fasteners';

/** How finely the taken spans are read along the outline, mm. */
export const TAKEN_STEP_MM = 0.25;

/** One flat screw: its plan position on the boss-inset locus, and the rule's anchor it comes from (on
 * the outline, in the half's own frame). */
interface FlatScrewAnchor extends LoopPoint {
  anchor: ScrewAnchor;
}

/** The screws of a half and whether the taken spans left the rule no free wall (a collision the build names). */
export interface FlatScrewAnchors {
  anchors: FlatScrewAnchor[];
  noFreeWall: boolean;
  /** What the rule placed by itself and the outline's perimeter (`null` for a loop of fewer than three points). */
  count: ScrewCountRead | null;
}

/**
 * What the flat rule's taken scan reads at a point `p` of the outline (`TakenRead`): whether the screw its locus point
 * `q` becomes is taken, and how far along the outline from `p` that is sure to hold. Both in the half's own frame;
 * `offLocusMm` is `p`'s distance to the locus, `|p - q|`. A clearance read at `p` holds for half its arc: a step of
 * `t` along the outline moves `p` at most `t` and its locus point at most `offLocusMm + 2t` off where `p` stood (`q` is
 * the nearest locus point to `p`, so its distance to the moved `p` is at most `offLocusMm + t`), however the projection
 * jumps at a corner.
 */
export type FlatTakenRead = (q: LoopPoint, p: LoopPoint, offLocusMm: number) => TakenRead;

/** What the flat rule reads of a half besides its outline: the boss's width (the wider of the pair's bosses), the
 * half's encoders in its own frame, and the least screws the user asks for (0 asks nothing). */
export interface FlatScrewRuleInput {
  bossWidthMm: number;
  encoders: readonly ScrewEncoder[];
  askedCount: number;
}

/**
 * The screws of a half: the band rule on `outline` (the unedited outer loop, in the half's own frame), each taken to
 * the boss-inset locus `insetMm` inside it (`computeWallBossPerimeterInsetMm`), with the outline's stretches out whose
 * screw is `taken` (`FlatTakenRead`). The count asked is added by the rule past its own, each at the middle of the
 * longest run. Empty for a loop of fewer than three points.
 */
export function flatScrewAnchors(
  outline: readonly LoopPoint[],
  insetMm: number,
  side: 'left' | 'right',
  taken: FlatTakenRead | undefined,
  input: FlatScrewRuleInput,
): FlatScrewAnchors {
  if (outline.length < 3) return { anchors: [], noFreeWall: false, count: null };
  const sx = side === 'right' ? -1 : 1;
  const canonical = outline.map((p) => ({ x: p.x * sx, y: p.y }));
  const encoders = input.encoders.map((e) => ({ name: e.name, box: e.box.map(([x, y]) => [x * sx, y] as const) }));
  const loop = canonical.map((p) => [p.x, p.y] as const);
  // The inset is inward on a counter-clockwise loop; the mirror reverses a right half's winding, so the loop is put
  // counter-clockwise first, or the locus (and every place the taken test reads) would stand outside the wall.
  const locus = offsetPolygon2D(ensureCCW(canonical.map((p) => new THREE.Vector2(p.x, p.y))), -insetMm)
    .map((v) => ({ x: v.x, y: v.y }));
  // Every sample of the scan and every anchor is taken to the locus: it is indexed once for the whole call.
  const locusIndex = new LoopSegmentIndex(locus);
  const onLocus = (p: LoopPoint): { x: number; y: number; d: number } => (locus.length >= 3 ? closestOnLoop(locusIndex, p) : { ...p, d: 0 });
  const spans = taken
    ? takenSpansOnLoop(loop, (x, y) => {
      const q = onLocus({ x, y });
      return taken({ x: q.x * sx, y: q.y }, { x: x * sx, y }, q.d);
    }, TAKEN_STEP_MM)
    : [];
  const rule = screwAnchorsOnLoop(loop, { bossWidthMm: input.bossWidthMm, encoders, askedCount: input.askedCount }, spans);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of canonical) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const start = Math.atan2(minY - cy, minX - cx);
  const order = (a: ScrewAnchor): number => {
    const t = Math.atan2(a.y - cy, a.x - cx) - start;
    return ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  };
  const anchors = rule.anchors
    .slice()
    .sort((a, b) => order(a) - order(b))
    .map((a) => {
      const p = onLocus({ x: a.x, y: a.y });
      return { x: p.x * sx, y: p.y, anchor: { ...a, x: a.x * sx } };
    });
  return { anchors, noFreeWall: rule.noFreeWall, count: { ownCount: rule.ownCount, perimeterMm: rule.perimeterMm, bossWidthMm: input.bossWidthMm } };
}
