/**
 * holes.issues.ts -- A HOLE THAT CUTS NOTHING, in the collisions bar (the one failure channel): a plate or base hole
 * whose centre stands off its surface's outline, a wall hole whose centre stands under the floor or over the wall's
 * top, a wall hole that stands in a part's box or band or another hole (a start with no free span on the wall, or a
 * hole slid onto a part). The hole is drawn where it stands, never refused; its line names it. Read on the surfaces as the half last built
 * them (`holes.frames.ts`), both engines; a surface the half has not built names nothing.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect } from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { holeFailureLine, setBuildFailures } from '../validation/caseFailures';
import { holeNameOf, planHoleOff, wallHoleOffWall, type HoleCut } from './holes.cut';
import { boreHolesOf, useHoleFrames, usePartBores, wallHoleKeepOutHit, type HalfHoleFrames } from './holes.frames';

/** One line of a hole that cuts nothing, the part instance it is about (`partId`; absent on a line about the hole
 * alone, or about a keep-out that is no part's) and the Cutter hole it is about (`holeId`; absent on a bore's line,
 * which is its part's). */
export interface HoleLine {
  message: string;
  partId?: string;
  holeId?: string;
}

/** The lines of `holes` on a half with surfaces `frames`. A bore's line is about its part (`HoleCut.partId`), so a
 * click on it selects the part; a hole's that stands in a part's keep-out is about that part. */
export function holeIssuesOf(holes: readonly HoleCut[], frames: HalfHoleFrames): HoleLine[] {
  return holes.flatMap((h): HoleLine[] => {
    const own = h.partId ? { partId: h.partId } : { holeId: h.id };
    if (h.surface === 'wall') {
      const line = frames.wall ? wallHoleOffWall(h, frames.wall.floorZ, frames.wall.topZ) : null;
      const hit = frames.wall && !line ? wallHoleKeepOutHit(frames.wall, h) : null;
      if (line) return [{ message: line, ...own }];
      const about = hit?.partId ? { ...own, partId: hit.partId } : own;
      return hit ? [{ message: `the ${holeNameOf(h)} stands in the ${hit.name}: slide it along the wall to a free span`, ...about }] : [];
    }
    const line = planHoleOff(h, frames[h.surface]?.outline ?? null, h.surface === 'plate' ? 'the plate' : 'the base');
    return line ? [{ message: line, ...own }] : [];
  });
}

/** Publishes each half's holes that cut nothing, its bored parts' bores among them (`boreHolesOf`), into the bar's
 * `holes` slot, cleared with the viewport. */
export function useHoleIssues(): void {
  const holes = useKeyboardStore((s) => s.holes);
  const frames = useHoleFrames();
  const bores = usePartBores();
  const left = JSON.stringify(holeIssuesOf([...holes.filter((h) => h.side === 'left'), ...boreHolesOf(bores.left, frames.left, 'left')], frames.left));
  const right = JSON.stringify(holeIssuesOf([...holes.filter((h) => h.side === 'right'), ...boreHolesOf(bores.right, frames.right, 'right')], frames.right));
  useEffect(() => setBuildFailures('left', 'holes', (JSON.parse(left) as HoleLine[]).map((l) => holeFailureLine('left', l.message, l.partId, l.holeId))), [left]);
  useEffect(() => setBuildFailures('right', 'holes', (JSON.parse(right) as HoleLine[]).map((l) => holeFailureLine('right', l.message, l.partId, l.holeId))), [right]);
  useEffect(() => () => {
    setBuildFailures('left', 'holes', []);
    setBuildFailures('right', 'holes', []);
  }, []);
}
