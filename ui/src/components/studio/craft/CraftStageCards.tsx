/**
 * The craft's cards in the stages, shown in place of the keyboard's while a craft is open (each stage tab switches at
 * its top): Walls (a box only: the tab is gated for a panel), which sets the box's height and carries the box's
 * Attachment card, Base (a box only), which sets the baseplate's feet, and Export, which writes the craft's print files,
 * downloads the craft's own file and the hand profile (the Files card, `ProductionTab.files.tsx`) and carries a box's
 * hardware tolerances. The Plate tab's cards are `CraftPlateCards.tsx`. A box's joinery is fixed by its
 * screw (`data/smidLoader.blocks.ts`), which the Attachment card sets (`craftAttachmentSource.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import React, { useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { useCraftStore, selectOpenCraftKind } from '@/stores/craftStore';
import type { LykillSmid } from '@/types/lykillSmid';
import { SliderCard } from '@/components/common/SliderCard';
import {
  BOX_HEIGHT_MAX_MM, BOX_HEIGHT_MIN_MM, DECLARED_BOX_HEIGHT_MM, DECLARED_FEET, FOOT_DEPTH_MAX_MM, FOOT_DEPTH_MIN_MM,
  FOOT_DIAMETER_MAX_MM, FOOT_DIAMETER_MIN_MM, withBoxHeight, withFeet,
} from './craftBoxEdits';
import { AttachmentCardView } from '../attachment/AttachmentCard';
import { HardwareToleranceCard } from '../export/HardwareToleranceCard';
import { useCraftAttachmentSource } from './craftAttachmentSource';
import { StudioCardColumn } from '../studioCards';
import { useCraftExportSource, type CraftExportSource } from './craftExportSource';
import { CraftFilesCard } from '../ProductionTab.files';

type StageToken = 'sage' | 'rust';

export const CARD_BORDER: Record<StageToken, string> = { sage: 'border-sage/25', rust: 'border-rust/25' };

/** The open craft's file with `edit` applied: one undo step. */
export const editOpenFile = (edit: (file: LykillSmid) => LykillSmid): void => useCraftStore.getState().editOpenFile(edit);

/** A slider's edits of the open craft's file by `edit`: a drag, a step or a typed value is one undo step, begun at its
 * first change and ended at its release (`onCommit`, which Escape calls with the start value, putting it back). */
export function sliderEdits(edit: (file: LykillSmid, value: number) => LykillSmid): {
  onChange: (value: number) => void; onCommit: (value: number) => void;
} {
  return {
    onChange: (value) => {
      const store = useCraftStore.getState();
      store.beginGesture();
      store.editOpenFile((file) => edit(file, value));
    },
    onCommit: (value) => {
      const store = useCraftStore.getState();
      store.editOpenFile((file) => edit(file, value));
      store.endGesture();
    },
  };
}

/** The box's Height card: one full-width slider. */
const BoxHeightCard: React.FC<{ heightMm: number }> = ({ heightMm }) => (
  <SliderCard
    title="Box Height"
    colorTheme="sage"
    info={{
      content: 'How tall the box is: the height of its front, back, left and right panels. The top lies on them and the baseplate sits inside them at the foot. Its width and depth are set on the Plate tab, on the top.',
    }}
    sliders={[{
      id: 'height', label: 'Height', value: heightMm, min: BOX_HEIGHT_MIN_MM, max: BOX_HEIGHT_MAX_MM, step: 5, decimals: 0,
      declared: DECLARED_BOX_HEIGHT_MM,
      ...sliderEdits(withBoxHeight),
    }]}
    onReset={() => editOpenFile((f) => withBoxHeight(f, DECLARED_BOX_HEIGHT_MM))}
  />
);

/** The box's Attachment card: the one card, its source the open box's file. Null while no box is open. */
export const CraftAttachmentCard: React.FC = () => {
  const source = useCraftAttachmentSource();
  return source === null ? null : <AttachmentCardView source={source} />;
};

export const CraftWallsCards: React.FC = () => {
  const file = useCraftStore((s) => s.open?.file ?? null);
  if (file === null || file.kind !== 'box') return null;
  return (
    <StudioCardColumn>
      <BoxHeightCard heightMm={file.size.heightMm} />
      <CraftAttachmentCard />
    </StudioCardColumn>
  );
};

/** The box's Bumpons card: the baseplate's bumpon pockets, as the keyboard's Base tab sets them. The baseplate's own
 * thickness is the keyboard's one fixed slab. */
const BoxFeetCard: React.FC<{ feet: { diameterMm: number; depthMm: number } }> = ({ feet }) => (
  <SliderCard
    title="Bumpons"
    colorTheme="sage"
    info={{
      content: 'The baseplate is the keyboard\'s: a 3 mm slab inside the walls, screwed to the lower corner blocks, with a pocket in its underside for each silicone bumpon. A bumpon stands at each of the four corner screws, its pocket over the screw head\'s recess. A bumpon\'s pocket diameter and depth are set here.',
    }}
    sliders={[
      {
        id: 'foot-diameter', label: 'Bumpon Pocket Dia', value: feet.diameterMm, min: FOOT_DIAMETER_MIN_MM, max: FOOT_DIAMETER_MAX_MM, step: 0.5, decimals: 1,
        declared: DECLARED_FEET.diameterMm,
        ...sliderEdits((f, v) => withFeet(f, { diameterMm: v })),
      },
      {
        id: 'foot-depth', label: 'Bumpon Pocket Depth', value: feet.depthMm, min: FOOT_DEPTH_MIN_MM, max: FOOT_DEPTH_MAX_MM, step: 0.1, decimals: 1,
        declared: DECLARED_FEET.depthMm,
        ...sliderEdits((f, v) => withFeet(f, { depthMm: v })),
      },
    ]}
    onReset={() => editOpenFile((f) => withFeet(f, DECLARED_FEET))}
  />
);

export const CraftBaseCards: React.FC = () => {
  const file = useCraftStore((s) => s.open?.file ?? null);
  if (file === null || file.kind !== 'box') return null;
  return (
    <StudioCardColumn>
      <BoxFeetCard feet={file.feet} />
    </StudioCardColumn>
  );
};

/** The Export card: the craft's print files, its words and its action from the source (`craftExportSource.ts`). */
const CraftExportCard: React.FC<{ source: CraftExportSource }> = ({ source }) => {
  const [isExporting, setIsExporting] = useState(false);
  const run = (): void => {
    setIsExporting(true);
    void source.run().finally(() => setIsExporting(false));
  };
  return (
    <div className={`p-3.5 rounded-lg bg-forest-surface/80 border ${CARD_BORDER.rust} shadow-sm space-y-3`}>
      <div className="flex items-center gap-1.5 text-pastel font-mono uppercase tracking-wider text-xs font-bold">
        <span>{source.title}</span>
        <InfoPopover title={source.title} content={source.info} />
      </div>
      <button
        type="button"
        onClick={run}
        disabled={!source.isBuilt || isExporting}
        title={source.isBuilt ? undefined : 'The pieces are not all built: the collisions bar says why.'}
        className="w-full flex items-center justify-between p-3 rounded-lg bg-forest hover:bg-forest/80 transition-all border border-glacier/25 hover:border-glacier/60 shadow-sm active:scale-[0.99] group text-left disabled:opacity-50"
      >
        <div>
          <div className="font-bold text-pastel text-sm">{source.button}</div>
          <div className="text-xs text-wool font-mono mt-0.5">{source.hint}</div>
        </div>
        {isExporting
          ? <RefreshCw className="w-4 h-4 text-wool animate-spin flex-shrink-0" />
          : <Download className="w-4 h-4 text-wool group-hover:text-pastel transition flex-shrink-0" />}
      </button>
      {source.note !== null && <p className="text-wool font-mono text-xs">{source.note}</p>}
    </div>
  );
};

export const CraftExportCards: React.FC = () => {
  const source = useCraftExportSource();
  const kind = useCraftStore(selectOpenCraftKind);
  return (
    <StudioCardColumn>
      {source !== null && <CraftExportCard source={source} />}
      <CraftFilesCard />
      {kind === 'box' && <HardwareToleranceCard />}
    </StudioCardColumn>
  );
};
