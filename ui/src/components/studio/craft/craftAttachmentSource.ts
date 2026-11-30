/**
 * craftAttachmentSource.ts -- the Attachment card's source on the open box (`studio/attachment/AttachmentCard.source.ts`),
 * handed to the one card (`AttachmentCardView`) on the box's Walls tab and its Plate tab: the plate and the walls are one
 * thing in a box. Its screw size and head recess are the file's (`screwSize`, `screwHeadStyle`), each edit one undo step
 * of the craft's history through the craft store. A box is screwed at the four corner blocks its joinery fixes, so the
 * card draws no magnets, no Top / Hidden, no PCB Mount, no count and no positions editor.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { useCraftStore } from '@/stores/craftStore';
import { SMID_SCREW_SIZES } from '@/types/lykillSmid';
import { DEFAULT_MAGNET_SIZE } from '@/data/hardwareCatalog';
import { smidBlockCornersOf } from '@/data/smidLoader.blocks';
import { BOX_COPY } from '../attachment/AttachmentCard.copy';
import type { AttachmentSource } from '../attachment/AttachmentCard.source';
import { DECLARED_BOX_SCREW, withScrewHeadStyle, type CraftBoxFile } from './craftBoxEdits';
import { withScrewSize } from './craftPanelEdits';

/** The Attachment card's source on box `file`. */
function boxAttachmentSourceOf(file: CraftBoxFile): AttachmentSource {
  const edit = useCraftStore.getState().editOpenFile;
  return {
    scope: 'box',
    copy: BOX_COPY,
    pointCount: smidBlockCornersOf(file).length,
    fastenerType: { value: 'screws', select: () => undefined, magnets: false },
    topHidden: null,
    screw: {
      size: file.screwSize,
      sizes: SMID_SCREW_SIZES,
      declaredSize: DECLARED_BOX_SCREW.screwSize,
      selectSize: (size) => edit((f) => withScrewSize(f, SMID_SCREW_SIZES.find((s) => s === size) ?? f.screwSize)),
      headStyle: file.screwHeadStyle,
      selectHeadStyle: (style) => edit((f) => withScrewHeadStyle(f, style)),
      headOffered: true,
    },
    magnet: { size: DEFAULT_MAGNET_SIZE, declaredSize: DEFAULT_MAGNET_SIZE, select: () => undefined },
    pcbMount: null,
    count: null,
    positions: null,
    reset: () => edit((f) => withScrewHeadStyle(withScrewSize(f, DECLARED_BOX_SCREW.screwSize), DECLARED_BOX_SCREW.headStyle)),
  };
}

/** The Attachment card's source on the open craft: null with no box open (a Panel has no Attachment card). */
export function useCraftAttachmentSource(): AttachmentSource | null {
  const file = useCraftStore((s) => s.open?.file ?? null);
  return useMemo(() => (file !== null && file.kind === 'box' ? boxAttachmentSourceOf(file) : null), [file]);
}
