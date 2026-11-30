/**
 * The Walls studio tab (`case`): three cards on the shared slider card, each in `studio/walls/`
 * (the welled board's Mounting Flange is the Base tab's Desk Interaction card):
 * - Perimeter Dimensions & Bezel Geometry (`WallsDimensionsCard`): the wall's shape, its smoothing and its cavity depth.
 * - I/O Hardware Cutouts (`WallsCutoutsCard`): one chip per part on a wall; with it on the wall is cut for the part's
 *   band and the part is set in flush; off, the wall is left whole.
 * - Material and Finish (`WallsFinishCard`): the texture of a flat half's walls, not drawn when both halves are welled.
 * While a craft is open the tab shows the craft's cards (`craft/CraftStageCards.tsx`) instead.
 *
 * Strictly zero emojis. 100% pure 7-bit ASCII. Strict TypeScript.
 */

import React from 'react';
import { useCraftStore } from '@/stores/craftStore';
import { CraftWallsCards } from './craft/CraftStageCards';
import { WallsDimensionsCard } from './walls/WallsDimensionsCard';
import { WallsCutoutsCard } from './walls/WallsCutoutsCard';
import { WallsFinishCard } from './walls/WallsFinishCard';
import { StudioCardColumn } from './studioCards';

export const HullWallsTab: React.FC = () => {
  const craftOpen = useCraftStore((s) => s.open !== null);
  if (craftOpen) return <CraftWallsCards />;
  return (
    <StudioCardColumn>
      <WallsDimensionsCard />
      <WallsCutoutsCard />
      <WallsFinishCard />
    </StudioCardColumn>
  );
};
