/**
 * BaseplateSubtab.desk -- the Desk Interaction card: every way the board meets the desk. A welled board opens the card
 * with its MOUNT CHOICE, Baseplate or Flange (the store's `flangeEnabled`), which decides the sections under it; then
 * titled sections in one fixed order, each off by default and collapsed into its title until it is switched on:
 * - Bumpons (hardware, glacier): one bumpon at every baseplate screw, on or off as one
 * - Placed Bumpons (the user's own, aurora), directly under it, then the Legs and the Mount Leg (solids, sage; the
 *   insert is hardware, glacier) (`BaseplateSubtab.legs.tsx`)
 * - the 1/4-20 tripod mount (hardware, glacier)
 * - with Flange chosen, the Mounting Flange in their place (a solid, sage; its screw count hardware, glacier)
 *   (`BaseplateSubtab.flange.tsx`)
 * The card groups several kinds of thing, so its own frame is system cobalt; each section wears its subject whole.
 * The card is the shared slider card (`common/SliderCard`): its Fine Tune section's info says where the bumpon cut and the insert fit
 * are set (the Export tab), and its Reset returns every section to its declared value. A section the board cannot have
 * is not drawn: a welled board mounted by its flange has no baseplate, so no bumpons, legs or tripod mount; a flat board
 * has no flange.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Footprints } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { SliderCard } from '@/components/common/SliderCard';
import { SliderCardFineTune } from '@/components/common/SliderCard.fineTune';
import { SliderCardChoice, SliderCardSection } from '@/components/common/SliderCard.section';
import { borderSidesOf, isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import { isSculptedEngineBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import type { KeyboardState } from '@/types/keyboardTypes';
import { DeskFlangeSection } from './BaseplateSubtab.flange';
import { DeskLegSections, DeskPlacedSection } from './BaseplateSubtab.legs';

const DESK_INFO =
  'Every way the board meets the desk: the silicone bumpons under the baseplate, one at every baseplate screw and covering it; legs under the bumpons; bumpons you place yourself; the mount leg with its threaded insert; the 1/4-20 camera tripod mount; and, on a welled board, the mounting flange that holds it in place of a baseplate. Each is a section that is off until you switch it on. The Fine Tune section says where the bumpon cut and the insert fit are set (the Export tab). Reset returns every section to its declared value.';
const DESK_FINE_TUNE = 'The bumpon cut and the insert fit are set on the Export tab, under Adjust Hardware Tolerance.';
const BUMPONS_INFO =
  'A silicone bumpon at every baseplate screw: its pocket is cut over the screw head\'s recess, so the bumpon covers ' +
  'the screw. The bumpons follow the screws wherever the Attachment card\'s positions put them, and are mirrored with ' +
  'them. With magnets the pocket stands over the magnet. Off: no pockets and no bumpons.';
const TRIPOD_INFO = 'A standard 1/4-20 UNC threaded brass insert boss at the board\'s geometric centroid, for a camera tripod.';

/** A welled board's two ways onto the desk: a baseplate under the walls, or a flange that holds it in a baseplate's place. */
const MOUNT_CHOICES = [{ id: 'baseplate', label: 'Baseplate' }, { id: 'flange', label: 'Flange' }] as const;

export const DeskInteractionCard: React.FC = () => {
  const { hasTripodMount, hasRubberFeet, flangeEnabled, activeBorderSide, updateParams } = useKeyboardStore(
    useShallow((s) => ({
      hasTripodMount: s.hasTripodMount,
      hasRubberFeet: s.hasRubberFeet,
      flangeEnabled: s.flangeEnabled,
      activeBorderSide: s.activeBorderSide,
      updateParams: s.updateParams,
    })),
  );
  const engineBoard = useBoardStore((b) => b.activeBoard);
  const welled = useKeyboardStore((s) => isSculptedEngineBoard(s, engineBoard));
  // A welled board mounted by its flange has no baseplate: its bumpons, legs and tripod mount are not drawn.
  const baseplate = !(welled && flangeEnabled);

  // Every section to a new board's value, the placed bumpons and the mount leg's place on the halves the header names.
  const reset = (): void => {
    const d = INITIAL_KEYBOARD_STATE;
    const halves = borderSidesOf(activeBorderSide, isSingleBodyBoard(engineBoard));
    const perHalf: Partial<KeyboardState> = {};
    for (const half of halves) {
      if (half === 'left') Object.assign(perHalf, { placedFeetLeft: d.placedFeetLeft, mountLegAtLeft: d.mountLegAtLeft });
      else Object.assign(perHalf, { placedFeetRight: d.placedFeetRight, mountLegAtRight: d.mountLegAtRight });
    }
    updateParams({
      hasRubberFeet: d.hasRubberFeet,
      legsEnabled: d.legsEnabled,
      legHeightMm: undefined,
      legWidthMm: undefined,
      mountLegEnabled: d.mountLegEnabled,
      mountLegInsert: d.mountLegInsert,
      mountLegWidthMm: undefined,
      mountLegHeightMm: undefined,
      hasTripodMount: d.hasTripodMount,
      selectedFoot: null,
      flangeEnabled: d.flangeEnabled,
      flangeWidthMm: d.flangeWidthMm,
      flangeThicknessMm: d.flangeThicknessMm,
      flangeScrewCount: d.flangeScrewCount,
      flangeDropMm: d.flangeDropMm,
      ...perHalf,
    });
  };

  return (
    <SliderCard
      title="Desk Interaction"
      icon={Footprints}
      info={{ content: DESK_INFO }}
      colorTheme="cobalt"
      onReset={reset}
    >
      {welled && (
        <SliderCardChoice
          title="Mount"
          options={MOUNT_CHOICES}
          value={flangeEnabled ? 'flange' : 'baseplate'}
          onSelect={(id) => updateParams({ flangeEnabled: id === 'flange' })}
          colorTheme="cobalt"
          fill
        />
      )}
      {baseplate && (
        <>
          <SliderCardSection title="Bumpons" info={BUMPONS_INFO} toggle={{ on: hasRubberFeet, onChange: (on) => updateParams({ hasRubberFeet: on }) }} colorTheme="glacier" />
          <DeskPlacedSection />
          <DeskLegSections />
          <SliderCardSection title="1/4-20 Tripod Mount" info={TRIPOD_INFO} toggle={{ on: hasTripodMount, onChange: (on) => updateParams({ hasTripodMount: on }) }} colorTheme="glacier" />
        </>
      )}
      {welled && flangeEnabled && <DeskFlangeSection />}
      <SliderCardFineTune colorTheme="glacier" note={DESK_FINE_TUNE} />
    </SliderCard>
  );
};
