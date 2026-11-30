/**
 * CraftPlateCards -- the Plate tab's cards while a craft is open: the panel (a Box's top) and a Panel's mounting holes. A
 * rectangle sets its width and depth, and a Panel's its corner radius and a corner hole pattern with its inset and screw
 * size, each edit written to the craft store's file (`craftPanelEdits.ts`), which the build follows; an imported outline
 * shows its size and holes as drawn, read only. A Panel also carries the Import DXF card (`craftFile.ts`
 * `importCraftDxf`). A Box's holes are its joinery's, fixed (`data/smidLoader.blocks.ts`): it has no holes card, and
 * carries the Attachment card instead, the one its Walls tab carries (`CraftAttachmentCard`). Last, the craft's texture
 * (`CraftTextureCard`), the one its scene draws with, shared with the keyboard's.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { SMID_SCREW_SIZES, type LykillSmid } from '@/types/lykillSmid';
import type { CraftPanelFile } from './craftPanelEdits';
import { useCraftStore } from '@/stores/craftStore';
import React, { useRef, type ChangeEvent } from 'react';
import { Upload } from 'lucide-react';
import { importCraftDxf } from './craftFile';
import { SliderCard } from '@/components/common/SliderCard';
import { TONE_BORDER, TONE_HOVER } from '@/components/common/toneSteps';
import {
  CORNER_RADIUS_MAX_MM, DECLARED_PANEL, HOLE_INSET_MAX_MM, HOLE_INSET_MIN_MM, PANEL_SIZE_MAX_MM, PANEL_SIZE_MIN_MM,
  holePatternOf, rectangleTopOf, withCornerHoles, withCornerRadius, withPanelSize, withScrewSize,
} from './craftPanelEdits';
import { InfoPopover } from '@/components/common/InfoPopover';
import { StudioCardColumn } from '../studioCards';
import { CARD_BORDER, CraftAttachmentCard, editOpenFile, sliderEdits } from './CraftStageCards';
import { MaterialFinishCard } from '@/components/common/MaterialFinishCard';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';

/** The width and depth sliders' step, mm. */
const PANEL_SIZE_STEP_MM = 5;

/** The rectangle's Panel Shape card: width and depth, and on a Panel the corner radius (a box's faces are sized, never
 * shaped, so a box's top has square corners and no radius slider). The sizes reach 400 mm and step 5 mm; the radius
 * steps 1 mm. */
const PanelShapeCard: React.FC<{ file: LykillSmid; cornerRadiusMm: number }> = ({ file, cornerRadiusMm }) => {
  return (
    <SliderCard
      title="Panel Shape"
      colorTheme="sage"
      info={{
        content: file.kind === 'box'
          ? 'The box\'s top: its width (along x) and depth (along y) are the box\'s own, and its four sides are sized from them. A box\'s faces are sized, never shaped: square corners, no radius.'
          : 'The panel\'s rectangle: its width (along x) and depth (along y), and the radius of its four corners. A panel is as thick as the sockets of the power switches are deep; there is no thickness to set.',
      }}
      sliders={[
        {
          id: 'width', label: 'Width', value: file.size.lengthMm, min: PANEL_SIZE_MIN_MM, max: PANEL_SIZE_MAX_MM, step: PANEL_SIZE_STEP_MM, decimals: 0,
          declared: DECLARED_PANEL.lengthMm,
          ...sliderEdits((f, v) => withPanelSize(f, v, f.size.widthMm)),
        },
        {
          id: 'depth', label: 'Depth', value: file.size.widthMm, min: PANEL_SIZE_MIN_MM, max: PANEL_SIZE_MAX_MM, step: PANEL_SIZE_STEP_MM, decimals: 0,
          declared: DECLARED_PANEL.widthMm,
          ...sliderEdits((f, v) => withPanelSize(f, f.size.lengthMm, v)),
        },
        ...(file.kind === 'box' ? [] : [{
          id: 'radius', label: 'Corner Radius', value: cornerRadiusMm, min: 0, max: CORNER_RADIUS_MAX_MM, step: 1, decimals: 0,
          declared: DECLARED_PANEL.cornerRadiusMm,
          ...sliderEdits(withCornerRadius),
        }]),
      ]}
      onReset={() => editOpenFile((f) => {
        const sized = withPanelSize(f, DECLARED_PANEL.lengthMm, DECLARED_PANEL.widthMm);
        return f.kind === 'box' ? sized : withCornerRadius(sized, DECLARED_PANEL.cornerRadiusMm);
      })}
    />
  );
};

/** A Panel's Mounting Holes card: a hole in each corner at an inset, and the screw they are sized for. */
const MountingHolesCard: React.FC<{ file: CraftPanelFile }> = ({ file }) => {
  const pattern = holePatternOf(file);
  return (
    <SliderCard
      title="Mounting Holes"
      colorTheme="sage"
      info={{
        content: 'A clearance hole in each corner of the panel with the screw\'s head recessed in the top face, for the screw size chosen. The inset is how far each hole stands in from both edges. Where the file places holes of its own, switching Corner Holes on replaces them with the corner pattern.',
      }}
      selector={{
        options: SMID_SCREW_SIZES.map((size) => ({ id: size, label: size })),
        activeId: file.screwSize,
        onSelect: (id) => editOpenFile((f) => withScrewSize(f, SMID_SCREW_SIZES.find((size) => size === id) ?? f.screwSize)),
      }}
      sliders={pattern.kind === 'corners' ? [{
        id: 'inset', label: 'Hole Inset', value: pattern.insetMm, min: HOLE_INSET_MIN_MM, max: HOLE_INSET_MAX_MM, step: 1, decimals: 0,
        declared: DECLARED_PANEL.holeInsetMm,
        ...sliderEdits(withCornerHoles),
      }] : []}
      toggle={{
        label: 'Corner Holes',
        on: pattern.kind === 'corners',
        onChange: (on) => editOpenFile((f) => withCornerHoles(f, on ? DECLARED_PANEL.holeInsetMm : null)),
      }}
      onReset={() => editOpenFile((f) => withScrewSize(withCornerHoles(f, DECLARED_PANEL.holeInsetMm), DECLARED_PANEL.screwSize))}
    >
      {pattern.kind === 'custom' && (
        <p className="text-xs text-wool font-mono">
          {pattern.count} mounting holes as the file places them.
        </p>
      )}
    </SliderCard>
  );
};

/** The Import DXF card of a Panel: a drawing from the browser's file picker becomes the panel's outline. */
const ImportDxfCard: React.FC<{ source: string | null }> = ({ source }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const onPick = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const picked = e.target.files?.[0];
    if (picked === undefined) return;
    try {
      importCraftDxf(await picked.text(), picked.name);
    } finally {
      // The same drawing can be picked again after it is edited.
      if (inputRef.current) inputRef.current.value = '';
    }
  };
  return (
    <div className={`p-3.5 rounded-lg bg-forest-surface/80 border ${CARD_BORDER.sage} shadow-sm space-y-3 font-mono`}>
      <div className="flex items-center gap-1.5 text-sage font-bold text-2xs uppercase tracking-wider">
        <span>Drawn Outline</span>
        <InfoPopover
          title="Import DXF"
          content="Reads a DXF drawing as the panel: its outer loop is the perimeter and every closed loop inside it is a cut-out hole, in millimetres, up to 400 x 400. The drawing is centred on the panel's origin and replaces the outline and the mounting holes; the parts stay where they are. A drawing that cannot be read is named in the collisions bar and the panel is unchanged."
        />
      </div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-forest ${TONE_BORDER.sage} ${TONE_HOVER.sage} text-xs text-wool hover:text-pastel transition`}
      >
        <Upload className="w-3.5 h-3.5 text-sage" />
        <span>Import DXF</span>
      </button>
      <label htmlFor="craft-import-dxf-input" className="sr-only">Import a DXF drawing as the panel</label>
      <input
        id="craft-import-dxf-input"
        name="craftImportDxf"
        ref={inputRef}
        type="file"
        accept=".dxf"
        onChange={(e) => void onPick(e)}
        className="hidden"
      />
      {source !== null && <p className="text-xs text-wool">Drawn in {source}</p>}
    </div>
  );
};

/** An imported outline's card: its size and holes as drawn, read only. */
const ImportedPanelCard: React.FC<{ file: CraftPanelFile; cutOuts: number }> = ({ file, cutOuts }) => (
  <div className={`p-3.5 rounded-lg bg-forest-surface/80 border ${CARD_BORDER.sage} shadow-sm space-y-3 font-mono`}>
    <div className="flex items-center gap-1.5 text-sage font-bold text-2xs uppercase tracking-wider">
      <span>Imported Outline</span>
      <InfoPopover
        title="Imported Outline"
        content="The panel's outline as it was drawn: its perimeter and every closed loop inside it, cut clean through the panel. Its size and its cut-outs are the drawing's and are not set here."
      />
    </div>
    <div className="bg-forest/60 border border-sage/20 rounded-lg p-3 space-y-2 text-xs">
      <div className="flex justify-between"><span className="text-wool">Size</span><span className="text-pastel font-bold">{file.size.lengthMm.toFixed(1)} x {file.size.widthMm.toFixed(1)} mm</span></div>
      <div className="flex justify-between"><span className="text-wool">Cut-outs</span><span className="text-pastel font-bold">{cutOuts}</span></div>
      <div className="flex justify-between"><span className="text-wool">Mounting holes</span><span className="text-pastel font-bold">{file.panels.top.holes.length}</span></div>
    </div>
  </div>
);

/** The craft's texture, last on the tab as on every other: the texture its scene draws with, shared with the keyboard's
 * (a Box's the baseplate's, `craftBox.scene.tsx`; a Panel's the plate's, `craftPanel.scene.tsx`). */
const CraftTextureCard: React.FC<{ kind: LykillSmid['kind'] }> = ({ kind }) => {
  const field = kind === 'box' ? 'baseplateMaterial' : 'plateMaterial';
  const value = useKeyboardStore((s) => s[field]);
  const updateParams = useKeyboardStore((s) => s.updateParams);
  return (
    <MaterialFinishCard
      value={value}
      onPick={(id) => updateParams({ [field]: id })}
      onReset={() => updateParams({ [field]: INITIAL_KEYBOARD_STATE[field] })}
    />
  );
};

/** The Plate tab's cards for the open craft: the panel (a Box's top) by its outline, a Panel's mounting holes, and the
 * craft's texture last. */
export const CraftPlateCards: React.FC = () => {
  const file = useCraftStore((s) => s.open?.file ?? null);
  if (file === null) return null;
  const top = rectangleTopOf(file);
  const { outline } = file.panels.top;
  return (
    <StudioCardColumn>
      {top !== null && <PanelShapeCard file={file} cornerRadiusMm={top.outline.cornerRadiusMm} />}
      {file.kind === 'box' && <CraftAttachmentCard />}
      {file.kind === 'panel' && top !== null && <MountingHolesCard file={file} />}
      {file.kind === 'panel' && <ImportDxfCard source={outline.shape === 'imported' ? outline.source : null} />}
      {file.kind === 'panel' && file.panels.top.outline.shape === 'imported' && (
        <ImportedPanelCard file={file} cutOuts={file.panels.top.outline.holes.length} />
      )}
      <CraftTextureCard kind={file.kind} />
    </StudioCardColumn>
  );
};
