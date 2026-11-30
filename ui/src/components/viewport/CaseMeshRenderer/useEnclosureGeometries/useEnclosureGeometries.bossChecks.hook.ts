/**
 * useEnclosureGeometries.bossChecks.hook -- the boss checks stage: the half's boss lines and the cap rule's strikes (the walls step's) published to the collisions bar. The boss lines are the pre-build read's own (`readHalf`: the bosses it skipped
 * or left short of the PCB's clearance, the screws merged or left on a socket, the defects it placed them with) and the
 * hardware step's (a boss with no web, a faceplate boss clipped too short, a PCB part's cut that misfits): no check
 * runs after the build.
 */
import { useEffect } from 'react';
import { setBuildFailures, wallsIssueFailure } from '../../validation/caseFailures';
import { halfName } from '../../validation/halfName';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import type { HalfWalls } from './useEnclosureGeometries.walls.hook';

export function useHalfBossChecks(props: UseEnclosureGeometriesProps, walls: HalfWalls): void {
  const { side } = props;
  const { enclosure } = walls;

  // One amber line each in the collisions bar, cleared when the stage builds again and when the half leaves.
  const bossDefectsKey = JSON.stringify(enclosure.bossFailures);
  useEffect(() => {
    setBuildFailures(side, 'bossClearance', enclosure.bossFailures.map((line) => wallsIssueFailure(side, line.message, line.partId)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `bossDefectsKey` is the list's value identity.
  }, [side, bossDefectsKey]);
  useEffect(() => () => setBuildFailures(side, 'bossClearance', []), [side]);

  // THE CAP RULE's strikes (the walls step), a cap_against_case line each; cleared when the walls build again and when
  // the half leaves.
  const capStrikes = enclosure.capStrikes;
  useEffect(() => {
    setBuildFailures(side, 'capRule', (capStrikes ?? []).map((strike) => ({
      kind: 'cap_against_case' as const,
      message: `${halfName(side)}: ${strike.keyId} strikes the case ${strike.depthMm.toFixed(2)} mm`,
      keyIds: [strike.keyId], depthMm: strike.depthMm,
    })));
  }, [side, capStrikes]);
  useEffect(() => () => setBuildFailures(side, 'capRule', []), [side]);
}
