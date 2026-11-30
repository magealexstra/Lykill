/**
 * BaseplateSubtab.legs -- the Desk Interaction card's sections of the bumpons you place and of the legs: Placed Bumpons,
 * Add a Bumpon and Remove Selected (the card draws it under its Bumpons section); Legs, an optional set with its Height
 * and Width under it; and the Mount Leg, an optional set with its insert, its Width, its Height and Return to Centre.
 * The numbers are the build's (`enclosure/baseplateGenerator.legs.ts`
 * `feetNumbersOf`): a slider's floor is the board's floor for it, computed from the joint's screw or magnet and the
 * pocket, and an unset number shows its floor. Each section is a titled section of the one card
 * (`common/SliderCard.section.tsx`); the card draws them only where the board has a baseplate. Placed Bumpons shows its
 * buttons once a baseplate stands (the published feet frame), and one sentence saying when it will until then. Controls
 * on the tone steps (`common/toneSteps.ts`): Placed Bumpons aurora (the user's own), Legs and the Mount Leg sage (solids),
 * the mount leg's Insert glacier (hardware), Remove Selected coral (a destructive act).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Crosshair, Plus, Trash2 } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { InfoPopover } from '@/components/common/InfoPopover';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { SliderCardSliders, type SliderCardSlider } from '@/components/common/SliderCard.sliders';
import { AttachmentOptionGroup, type AttachmentOption } from '../attachment/AttachmentCard.controls';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_TEXT, type StepTone } from '@/components/common/toneSteps';
import { magnetJointFor } from '@/data/hardwareCatalog';
import { feetNumbersOf, feetSettingsOf, jointHardwareOf } from '@/components/viewport/enclosure/baseplateGenerator.legs';
import type { MountLegInsert } from '@/types/keyboardTypes.feet';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';

/** A slider's top where the build sets none: the first run is raw, so a generous reach. */
const LEG_SLIDER_MAX_MM = 40;

const LEGS_INFO =
  'A leg under every bumpon: a column between the baseplate and the desk, with the bumpon pocket in its bottom face. ' +
  'Under a bumpon at a screw the head\'s recess runs up into the leg, so the bumpon hides the screw, and the column ' +
  'over the slab goes: the leg gives the depth. With magnets the magnet\'s hole runs through the whole leg to its ' +
  'stop in the baseplate. Off: the pockets are cut in the baseplate itself.';
const PLACED_INFO =
  'A bumpon you place yourself: a bumpon pocket (on a leg while Legs are on) with no screw under it. It is added at the ' +
  'half\'s centre on each half the header names; click its dot in the viewport and drag it, or step it on the Edit menu.';
const PLACED_WAITING = 'Appears once the baseplate builds, at the Hardware stage.';
const MOUNT_INFO =
  'One leg per half whose bottom face takes a threaded heat-set insert instead of a bumpon, for hanging the board on ' +
  'a mount (a camera tripod, a chair arm). Added with or without the legs. Where the leg and the baseplate are ' +
  'shorter than the insert, a column over the baseplate holds the rest.';
const INSERT_INFO = 'The insert in the mount leg: the 1/4-20 camera thread, or a metric heat-set insert.';
const MOUNT_HEIGHT_INFO =
  'The mount leg\'s height. With Legs on it is never longer than the legs (it may be shorter); with them off it is its ' +
  'own, by default the insert\'s length and 2 mm over it, less the baseplate.';
const CENTRE_INFO = 'The board\'s central point: the centre of each half\'s baseplate outline, by its perimeter (its area centroid).';

const INSERTS: readonly AttachmentOption<MountLegInsert>[] = [
  { id: 'tripod', label: '1/4-20' },
  { id: 'M1.4', label: 'M1.4' }, { id: 'M1.6', label: 'M1.6' }, { id: 'M2', label: 'M2' }, { id: 'M2.5', label: 'M2.5' },
  { id: 'M3', label: 'M3' }, { id: 'M4', label: 'M4' }, { id: 'M6', label: 'M6' }, { id: 'M10', label: 'M10' },
];

/** A secondary action on the tone steps, in the tone of what it acts on. */
const action = (tone: StepTone): string =>
  `flex-1 py-1.5 px-2.5 rounded-lg bg-forest ${TONE_BORDER[tone]} ${TONE_HOVER[tone]} ${TONE_TEXT[tone]} ${TONE_DISABLED} font-mono text-xs transition flex items-center justify-center gap-1.5`;

/** A whole-mm slider of the card, its floor the declared value unless `declared` says otherwise. */
const mmSlider = (id: string, label: string, value: number, min: number, max: number, declared: number, write: (mm: number) => void): SliderCardSlider => ({
  id, label, value, min, max: Math.max(max, min), step: 1, decimals: 0, declared, onChange: write,
});

/** Placed Bumpons: the bumpons you place yourself, Add a Bumpon and Remove Selected. Without a published feet frame (no
 * baseplate stands yet) one sentence stands in the buttons' place. */
export const DeskPlacedSection: React.FC = () => {
  const { selectedFoot, addPlacedFoot, removeSelectedFoot } = useKeyboardStore(useShallow((st) => ({
    selectedFoot: st.selectedFoot, addPlacedFoot: st.addPlacedFoot, removeSelectedFoot: st.removeSelectedFoot,
  })));
  const centreLeft = useGeometryStore((g) => g.feetFrameLeft?.centre ?? null);
  const centreRight = useGeometryStore((g) => g.feetFrameRight?.centre ?? null);
  const centres: Partial<Record<HalfSide, { x: number; y: number }>> = {
    ...(centreLeft ? { left: centreLeft } : {}),
    ...(centreRight ? { right: centreRight } : {}),
  };
  const placedSelected = selectedFoot?.at === 'placed';

  return (
    <SliderCardSection title="Placed Bumpons" info={PLACED_INFO} colorTheme="aurora">
      {centreLeft === null && centreRight === null ? (
        <p className="text-xs text-wool/80 font-mono">{PLACED_WAITING}</p>
      ) : (
        <div className="flex items-center gap-2">
          <button type="button" className={action('aurora')} onClick={() => addPlacedFoot(centres)}>
            <Plus className="w-3.5 h-3.5" />
            <span>Add a Bumpon</span>
          </button>
          <button
            type="button"
            className={action('coral')}
            disabled={!placedSelected}
            title={placedSelected ? undefined : 'Select a placed bumpon in the viewport first.'}
            onClick={removeSelectedFoot}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Remove Selected</span>
          </button>
        </div>
      )}
    </SliderCardSection>
  );
};

export const DeskLegSections: React.FC = () => {
  const s = useKeyboardStore(useShallow((st) => ({
    ...feetSettingsOf(st),
    baseplateScrewSize: st.baseplateScrewSize,
    baseplateScrewHeadStyle: st.baseplateScrewHeadStyle,
    baseplateThicknessMm: st.baseplateThicknessMm,
    fastenerMode: st.fastenerMode,
    magnetSize: st.magnetSize,
    magnetSeatToleranceMm: st.magnetSeatToleranceMm,
    insertBoreToleranceMm: st.insertBoreToleranceMm,
    updateParams: st.updateParams,
    returnMountLegToCentre: st.returnMountLegToCentre,
  })));
  const hardware = jointHardwareOf(s.baseplateScrewSize, s.baseplateScrewHeadStyle, magnetJointFor(s.fastenerMode, s.magnetSize, s.magnetSeatToleranceMm));
  const n = feetNumbersOf(s, hardware, s.baseplateThicknessMm, s.insertBoreToleranceMm);
  // The mount leg's own height where none is set: the slider's mark.
  const mountHeightDeclaredMm = feetNumbersOf({ ...s, mountLegHeightMm: undefined }, hardware, s.baseplateThicknessMm, s.insertBoreToleranceMm).mount.heightMm;
  return (
    <>
      <SliderCardSection title="Legs" info={LEGS_INFO} toggle={{ on: s.legsEnabled, onChange: (on) => s.updateParams({ legsEnabled: on }) }} colorTheme="sage">
        <SliderCardSliders
          colorTheme="sage"
          sliders={[
            mmSlider('leg-height', 'Leg Height', n.legHeightMm, n.legHeightFloorMm, Math.max(LEG_SLIDER_MAX_MM, n.legHeightFloorMm), n.legHeightFloorMm, (mm) => s.updateParams({ legHeightMm: mm })),
            mmSlider('leg-width', 'Leg Width', n.legWidthMm, n.legWidthFloorMm, Math.max(LEG_SLIDER_MAX_MM, n.legWidthFloorMm), n.legWidthFloorMm, (mm) => s.updateParams({ legWidthMm: mm })),
          ]}
        />
      </SliderCardSection>

      <SliderCardSection title="Mount Leg" info={MOUNT_INFO} toggle={{ on: s.mountLegEnabled, onChange: (on) => s.updateParams({ mountLegEnabled: on }) }} colorTheme="sage">
        <AttachmentOptionGroup
          title="Insert"
          info={INSERT_INFO}
          options={INSERTS}
          value={s.mountLegInsert}
          onSelect={(id) => s.updateParams({ mountLegInsert: id })}
          columns={3}
          colorTheme="glacier"
        />
        <SliderCardSliders
          colorTheme="sage"
          sliders={[
            mmSlider('mount-leg-width', 'Mount Leg Width', n.mount.widthMm, n.mount.widthFloorMm, Math.max(LEG_SLIDER_MAX_MM, n.mount.widthFloorMm), n.mount.widthFloorMm, (mm) => s.updateParams({ mountLegWidthMm: mm })),
            {
              ...mmSlider('mount-leg-height', 'Mount Leg Height', n.mount.heightMm, 0, n.mount.heightMaxMm ?? LEG_SLIDER_MAX_MM, mountHeightDeclaredMm, (mm) => s.updateParams({ mountLegHeightMm: mm })),
              info: { title: 'Mount Leg Height', content: MOUNT_HEIGHT_INFO },
            },
          ]}
        />
        <div className="flex items-center gap-2">
          <button type="button" className={action('sage')} onClick={s.returnMountLegToCentre}>
            <Crosshair className="w-3.5 h-3.5" />
            <span>Return to Centre</span>
          </button>
          <InfoPopover title="Return to Centre" content={CENTRE_INFO} />
        </div>
      </SliderCardSection>
    </>
  );
};
