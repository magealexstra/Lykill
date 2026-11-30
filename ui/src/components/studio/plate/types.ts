/**
 * Domain types and static option lists for Plate & Wrist Rest Studio Tab.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure ASCII.
 */

import { PlateEdgeStyle } from '@/stores/keyboardStore';
import type { WristRestEdgeStyle } from '@/types/keyboardTypes.wristRest';

/** One option of the plate's Edge Style choice. What each does is in the section's info (`PlateGeometryCard.tsx`); the
 * flat engine builds it (`flat/flatPlate/flatPlate.edge.ts`). */
interface EdgeStyleOption {
  id: PlateEdgeStyle;
  label: string;
}

export const EDGE_STYLES: EdgeStyleOption[] = [
  { id: 'square', label: 'Square' },
  { id: 'fillet', label: 'Fillet' },
  { id: 'chamfer', label: 'Chamfer' },
];

interface RestEdgeOption {
  id: WristRestEdgeStyle;
  label: string;
}

export const REST_EDGES: RestEdgeOption[] = [
  { id: 'none', label: 'Square' },
  { id: 'chamfer', label: 'Chamfer' },
  { id: 'fillet', label: 'Fillet' },
];
