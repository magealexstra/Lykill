/**
 * The Columns section of the Ergonomics card, a welled board's: its features are titled sections within it.
 * - Spacing: Row Gap and Column Gap
 * - Arc and Splay: one column's arc offset in whole degrees and splay in half degrees (`ErgonomicsCard.arc.tsx`)
 * `columnsResetWrites` puts every control of the section back to what the board opens with under the profile in hand
 * (`handKnobsFor`), the value each slider is marked at.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import type { KeyboardState } from '@/types/keyboardTypes';
import type { HandKnobFields } from '@/stores/keyboardStore/keyboardStore.poseDefaults';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { SliderCardSliders } from '@/components/common/SliderCard.sliders';
import { useColumnGapSlider, useRowGapSlider } from '@/components/studio/ergonomics/PoseKnobControls';
import { ColumnArc } from './ErgonomicsCard.arc';

const SECTION_INFO =
  'The shape of the well beyond the hand\'s own measures: the gaps between rows and columns, and each finger column\'s arc and splay.';
const SPACING_INFO =
  'Space added between the rows along each finger column (Row Gap) and between the columns (Column Gap), on top of the cap clearance floor. 0 is as tight as the caps allow. The mark is the board\'s own gap, else the profile\'s, the value Reset returns it to.';

/** The writes that put the section's controls back to `resetTo`: the gaps, every finger's arc offsets and splay, and the
 * extended columns' own splays. */
export function columnsResetWrites(resetTo: HandKnobFields): Partial<KeyboardState> {
  return {
    rowGapMm: resetTo.rowGapMm,
    columnGapMm: resetTo.columnGapMm,
    fingerArcOffsetDeg: resetTo.fingerArcOffsetDeg,
    fingerSplayDeg: resetTo.fingerSplayDeg,
    extendedSplayDeg: resetTo.extendedSplayDeg,
  };
}

/** `resetTo`: the values the sliders are marked at. */
export const ColumnsSection: React.FC<{ resetTo: HandKnobFields }> = ({ resetTo }) => {
  const rowGap = useRowGapSlider(resetTo.rowGapMm);
  const columnGap = useColumnGapSlider(resetTo.columnGapMm);

  return (
    <SliderCardSection title="Columns" info={SECTION_INFO} colorTheme="amethyst">
      <SliderCardSection title="Spacing" info={SPACING_INFO} colorTheme="amethyst">
        <SliderCardSliders sliders={[rowGap, columnGap]} colorTheme="amethyst" />
      </SliderCardSection>

      <ColumnArc resetTo={resetTo} />
    </SliderCardSection>
  );
};
