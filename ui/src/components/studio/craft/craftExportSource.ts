/**
 * craftExportSource.ts -- the Export card's source on the open craft (`CraftExportCard` in `CraftStageCards.tsx`): the
 * words and the one action for what the craft exports. A Panel's is one STL; a Box's is one zip of STLs, one per piece,
 * which at the Hardware stage takes the front and back with their corner blocks and the baseplate, and without it is the
 * five panels alone, which the card says (`craftExport.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useCraftStore, selectOpenCraftKind } from '@/stores/craftStore';
import { exportCraft, selectIsExportBuilt } from './craftExport';

/** What the Export card shows and does. */
export interface CraftExportSource {
  title: string;
  info: string;
  button: string;
  /** The line under the button: what the file or files are. */
  hint: string;
  /** A line under the hint where the export is less than the whole craft; null where it is whole. */
  note: string | null;
  /** Whether every piece is built; the button waits for it. */
  isBuilt: boolean;
  run: () => Promise<boolean>;
}

const PANEL_INFO = 'The panel as one binary STL, laid the way it prints: face down, its top face on the bed and the sockets\' depth going up, so it prints without supports. It is the solid the viewport shows; a solid that is not one whole body is refused in the collisions bar.';

const BOX_INFO = 'The box as one zip of binary STLs, one per piece, each laid the way it prints: face down, its outer face on the bed and the sockets\' depth going up, so each prints without supports. The pieces are the top, the front, the back, the left and the right, and with Hardware on the baseplate, which prints on its underside; the front and back carry their corner blocks. Each is the solid the viewport shows; a piece that is not one whole body is named in the collisions bar and nothing is written.';

const BOX_PLATE_NOTE = 'Hardware is off, so the corner blocks and the baseplate do not exist yet: this is the five panels alone. Turn Hardware on in the header to add the corner blocks on the front and back, and the baseplate.';

/** The Export card's source on the open craft: null with no craft open. */
export function useCraftExportSource(): CraftExportSource | null {
  const kind = useCraftStore(selectOpenCraftKind);
  const isHardware = useCraftStore((s) => s.stage === 'hardware');
  const isBuilt = useCraftStore(selectIsExportBuilt);
  if (kind === 'panel') {
    return { title: 'Panel File', info: PANEL_INFO, button: 'Export panel', hint: 'One STL, face down', note: null, isBuilt, run: exportCraft };
  }
  if (kind === 'box') {
    return {
      title: 'Box Files', info: BOX_INFO, button: 'Export box', isBuilt, run: exportCraft,
      hint: isHardware ? 'Six STLs in one zip, face down' : 'Five STLs in one zip, face down',
      note: isHardware ? null : BOX_PLATE_NOTE,
    };
  }
  return null;
}
