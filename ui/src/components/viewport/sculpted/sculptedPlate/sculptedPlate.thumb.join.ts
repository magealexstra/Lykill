/**
 * sculptedPlate.thumb.join.ts -- the thumb's reach in the plan (`thumbReach`): whether a side of the thumb cluster
 * faces a side of the matrix within the plate's one long-span limit (`maxSpanMm`). The join takes that limit as every
 * web edge does: `buildPlan` (`sculptedPlate.thumb.ts`) peels a boundary web edge over it wherever it runs, the thumb's
 * join included, and names the cluster for the bar where no side of it reaches.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { P2, Participant } from './sculptedPlate.types';

/** How the thumb cluster reaches the matrix: the thumb's keys (the bodies on every thumb participant's outline), and the plan
 * distance from a thumb side to the nearest matrix side it faces (null where no side faces one at all). */
export interface ThumbReach {
  keyIds: string[];
  nearestMm: number | null;
}

/**
 * The thumb cluster's reach: the nearest pair of a thumb side and a matrix side that face each other. A SIDE is an
 * outline edge of a participant on one body (a socket's side on the outline), its outward normal read in plan. A thumb
 * side and a side of a participant that is not a thumb's face each other where each stands in front of the other (each
 * side's middle on the outward side of the other's line) and their outward normals point against each other, however
 * far apart they are turned; a side behind the other, or the two facing away (their normals the same way), are no pair.
 * The pair's span is the plan distance between the two sides' middles, the measure the long-span limit reads a web edge
 * by. Null where the plan has no thumb participant or no participant besides the thumb's.
 */
export function thumbReach(parts: Participant[]): ThumbReach | null {
  interface Side { mid: P2; n: P2 }
  const sidesOf = (p: Participant): Side[] => {
    const n = p.pts2d.length, out: Side[] = [];
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      if (n < 3 || p.where[k].body !== p.where[j].body) continue;
      const dx = p.pts2d[j][0] - p.pts2d[k][0], dy = p.pts2d[j][1] - p.pts2d[k][1], l = Math.hypot(dx, dy);
      if (l < 1e-6) continue;
      const mid: P2 = [(p.pts2d[k][0] + p.pts2d[j][0]) / 2, (p.pts2d[k][1] + p.pts2d[j][1]) / 2];
      out.push({ mid, n: [dy / l, -dx / l] }); // the outline runs CCW: outward is to its right
    }
    return out;
  };
  const thumbParts = parts.filter((p) => p.isThumb);
  const otherParts = parts.filter((p) => !p.isThumb);
  if (!thumbParts.length || !otherParts.length) return null;
  const thumbs = thumbParts.flatMap(sidesOf);
  const others = otherParts.flatMap(sidesOf);
  /** How far apart thumb side `f` and side `g` stand in plan, where they face each other; null where they do not. */
  const apart = (f: Side, g: Side): number | null => {
    if (!(f.n[0] * g.n[0] + f.n[1] * g.n[1] < 0)) return null;
    const dx = g.mid[0] - f.mid[0], dy = g.mid[1] - f.mid[1];
    if (!(dx * f.n[0] + dy * f.n[1] > 0) || !(-dx * g.n[0] - dy * g.n[1] > 0)) return null;
    return Math.hypot(dx, dy);
  };
  let nearestMm: number | null = null;
  for (const f of thumbs) for (const g of others) {
    const d = apart(f, g);
    if (d !== null && (nearestMm === null || d < nearestMm)) nearestMm = d;
  }
  return { keyIds: [...new Set(thumbParts.flatMap((p) => p.where.map((w) => p.bodies[w.body].keyId)))], nearestMm };
}
