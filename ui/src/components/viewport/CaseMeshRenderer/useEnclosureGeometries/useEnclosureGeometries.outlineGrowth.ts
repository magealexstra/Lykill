/**
 * useEnclosureGeometries.outlineGrowth.ts -- a half's derived outline grown for its screws.
 *
 * In Grow Outline mode the derived outline grows by one round offset until every boss, faceplate and baseplate with
 * its web, stands the wall raise's clearance off the switches' keep-out boxes in plan (`outlineGrowthNeedFor`,
 * `flat/flatEdits/flatEdits.outlineGrowth.ts`), so the raise has nothing to lift. Each half finds its
 * own need on its own derived outline and publishes it (`geometryStore.outlineGrowthNeed{Side}`, with its board and
 * the halves' key it was solved under); both halves grow by the larger, so they grow alike. A half's need never
 * reads the other's growth, so the two cannot feed each other. The grown outline's key carries the growth, so
 * the plate edits re-seed on it as on any other re-derivation.
 *
 * The need is solved with the screws where the build places them, off the PCB parts' boxes and their ports' cutter runs
 * (`halfInput.pcbCuts`) and the boxes of the parts on the walls, each seated on the trial outline's own walls (the
 * parts stand on the wall the growth moves). Nothing a build publishes is read, so a need never feeds itself through
 * the build it asks for.
 *
 * The need is solved in Bump at Screws too. There the case keeps the derived outline, and the grown one is
 * the line the screws are chosen on (`screwOuter`), so a switch between the modes moves no screw; the wall bumps out
 * round each screw instead (`flat/flatEdits/flatEdits.screwBumps.ts`).
 *
 * Settled: the board's growth is known once the other half has published its need under the same key. Both halves
 * solve in the same render, so after a change of the board or of a setting each half's view of the other's need is
 * one render late; until it lands the half reports `settled: false` and its case is not built
 * (`useEnclosureGeometries.hook.ts`), so no half builds at a growth the other's need then overrides.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useMemo } from 'react';
import type { ManifoldToplevel } from 'manifold-3d';
import { useGeometryStore } from '@/stores/geometryStore';
import type { ScrewPerimeterMode } from '@/types/keyboardTypes';
import type { FlatOutline } from '../../flat/flatOutline';
import { growFlatOutline, type OutlineGrowthNeed } from '../../flat/flatEdits/flatEdits.outlineGrowth';
import type { MountToWallInput } from '../../mountToWall/mountToWall.types';
import type { LoopPoint } from '../../shell/shellEdits';
import { outlineGrowthNeedFor, type SideEnclosureInput } from './useEnclosureGeometries.sideBuilder';
import { keptStage, sideStageInputOf, stageReadsOf, type FlatStages } from './useEnclosureGeometries.stageKeys';

/**
 * THE GROWTH FOR THE SCREWS as a stage, keyed on the outline: the derived outline's points, what the bosses are built
 * from with the footprints in their reach and the parts as asked (`sideStageInputOf`; the solve seats them on each
 * trial outline itself). It runs again when one of them moves, never on a key the bosses cannot reach, and never for
 * a mounting hole set built or not built, which the growth does not read.
 */
function growthStage(
  stages: FlatStages, mf: ManifoldToplevel, input: SideEnclosureInput, mounts: MountToWallInput[], derivedOuter: readonly LoopPoint[],
) {
  const asked = { ...input, mounts };
  const reads = stageReadsOf({ outer: derivedOuter, input: sideStageInputOf(asked, [derivedOuter], 'none', false) });
  return keptStage(stages, 'growth', reads, [], () => outlineGrowthNeedFor(mf, asked, derivedOuter));
}

interface HalfOutlineGrowthInput {
  side: 'left' | 'right';
  /** The board the half's keys are from. */
  boardId: string;
  /** The board and every setting both halves are given alike (`useEnclosureGeometries.hook.ts`, `halvesKey`). */
  halvesKey: string;
  mode: ScrewPerimeterMode;
  mf: ManifoldToplevel | null;
  /** The derived outline (`deriveFlatOutline`), before any growth or edit. */
  flatOutline: FlatOutline | null;
  /** What the half's bosses are built from (`buildSideEnclosure`'s input less the outline). */
  halfInput: SideEnclosureInput;
  /** The parts on the half's walls: their boxes join the growth's solve, seated on each trial outline. */
  mounts: MountToWallInput[];
  /** The case is built with its hardware (the Hardware pill, `useFlatCaseStage`). Below it no boss exists and no part is
   * cut, so the need is not solved and the outline is the derived one (the solve is 6 ms). */
  solve: boolean;
  /** The half's stage cache. */
  stages: FlatStages;
}

interface HalfOutlineGrowth {
  /** The outline the case is built on: in Grow Outline the derived outline grown by the growth (the outline itself
   * at 0); in Bump at Screws the derived outline. */
  outline: FlatOutline | null;
  /** Bump at Screws: the grown outline's loop, the line the screws are chosen on. Null in Grow Outline. */
  screwOuter: FlatOutline['outer'] | null;
  growthMm: number;
  /** Why the outline was not grown (the offset gave no polygon), for the half's collisions; `null` when it was. */
  failure: string | null;
  /** The other half's need for this key is in, so `growthMm` is the board's. Always true where this half solves none. */
  settled: boolean;
}

/** The derived outline grown by the board's growth (the outline itself at 0, below Hardware, or off a flat half), the
 * case's outline in Grow Outline and the screws' line in Bump at Screws. Prints the settled growth to the build log
 * when it is not 0. */
export function useHalfOutlineGrowth({ side, boardId, halvesKey, mode, mf, flatOutline, halfInput, mounts, solve, stages }: HalfOutlineGrowthInput): HalfOutlineGrowth {
  const ownGrowth = useMemo(
    () => (solve && mf && flatOutline ? growthStage(stages, mf, halfInput, mounts, flatOutline.outer).value : null),
    [solve, mf, flatOutline, halfInput, mounts, stages]
  );
  const ownGrowthMm = ownGrowth?.growthMm ?? null;
  // A need published before the halves solved (below Hardware) is not one solved now.
  const needKey = `${halvesKey}|${solve ? 'solved' : 'unsolved'}`;
  useEffect(() => {
    const need: OutlineGrowthNeed = { boardId, key: needKey, growthMm: ownGrowthMm };
    useGeometryStore.setState(side === 'right' ? { outlineGrowthNeedRight: need } : { outlineGrowthNeedLeft: need });
  }, [side, boardId, needKey, ownGrowthMm]);
  const otherNeed = useGeometryStore((st) => (side === 'right' ? st.outlineGrowthNeedLeft : st.outlineGrowthNeedRight));
  const otherKnown = otherNeed?.key === needKey;
  const settled = ownGrowthMm === null || otherKnown;
  const growthMm = ownGrowthMm === null ? 0 : Math.max(ownGrowthMm, otherKnown ? otherNeed.growthMm ?? 0 : 0);
  useEffect(() => {
    if (!settled || ownGrowthMm === null || growthMm <= 0) return;
    console.info(`buildSideEnclosure (${side}): outline grown ${growthMm.toFixed(1)} mm for the screws (this half needs ${ownGrowthMm.toFixed(1)} mm)`);
  }, [side, settled, growthMm, ownGrowthMm]);
  const { outline: grown, failure } = useMemo(
    () => (flatOutline && mf && growthMm > 0 ? growFlatOutline(mf, flatOutline, growthMm) : { outline: flatOutline, failure: null }),
    [flatOutline, mf, growthMm]
  );
  const bump = mode === 'bump';
  return { outline: bump ? flatOutline : grown, screwOuter: bump ? grown?.outer ?? null : null, growthMm, failure, settled };
}
