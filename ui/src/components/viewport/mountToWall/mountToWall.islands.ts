/**
 * mountToWall.islands.ts -- THE PIECES A CUT LEAVES STANDING FREE go: a cut through a wall or the faceplate near a
 * corner can leave a piece joined to nothing, a floating part no print can hold. Of a solid's bodies the rule keeps the
 * one of the largest volume and drops every other, with no threshold. The drop is the rule working, so nothing
 * reports it. A body is what the export's tripwire counts as one (`checkTopology`): triangles and a volume; a part
 * with none (an unreferenced vertex, a zero-volume sheet) is no island, and a solid with no island is left as it is.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold } from 'manifold-3d';
import { BODY_VOLUME_FLOOR_MM3 } from '../shell/shellChecks/shellChecks.topology';

/** `solid`'s body of the largest volume, the others dropped (see the header): `solid` itself where it had no island,
 * else a new solid, the caller's to delete. */
export function dropIslands(solid: Manifold): Manifold {
  const parts = solid.decompose();
  try {
    const bodies = parts.map((p) => ({ part: p, volumeMm3: p.numTri() > 0 ? p.getProperties().volume : 0 })).filter((b) => b.volumeMm3 > BODY_VOLUME_FLOOR_MM3);
    if (bodies.length <= 1) return solid;
    const largest = bodies.reduce((a, b) => (b.volumeMm3 > a.volumeMm3 ? b : a));
    // The kept body is handed over as a solid of its own, apart from the decomposed parts deleted below.
    return largest.part.translate(0, 0, 0);
  } finally {
    parts.forEach((p) => p.delete());
  }
}
