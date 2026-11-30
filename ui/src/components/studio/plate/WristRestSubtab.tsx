/**
 * The Plate tab's Wrist Rest subtab: the one Wrist Rest card (`WristRestCard.tsx`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { WristRestCard } from './WristRestCard';

export const WristRestSubtab: React.FC = () => (
  <div className="space-y-2.5">
    <WristRestCard />
  </div>
);
