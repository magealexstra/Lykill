/**
 * The Thumb section of the Ergonomics card: Thumb Cluster Tilt, on a well. A flat board's cluster lies as its file
 * lays it, untilted, so the Flat level has no Thumb section. `thumbResetWrites` puts the tilt back to what the board
 * opens with under the profile in hand (`handKnobsFor`): the one the board's file sets for that hand, written into the
 * board's thumb set, so the writes are read from the store and the active board.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import type { KeyboardState } from '@/types/keyboardTypes';
import type { HandKnobFields } from '@/stores/keyboardStore/keyboardStore.poseDefaults';
import { thumbClusterTiltOf, withThumbClusterTilt } from '@/stores/keyboardStore/keyboardStore.thumbMoves';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { SliderCardSliders } from '@/components/common/SliderCard.sliders';
import { useThumbClusterTiltSlider } from '@/components/studio/ergonomics/PoseKnobControls';

const SECTION_INFO =
  'The hand places the thumb cluster from its own thumb home; Thumb Cluster Tilt turns the thumb keys toward the palm.';

/**
 * The writes that put the tilt back to `resetTo`, over `state` and the active board `boardId`; none on Flat. The tilt
 * is written into the board's thumb set, its moves kept; a board whose tilt is already that is left as it is.
 */
export function thumbResetWrites(
  state: KeyboardState, boardId: string, flat: boolean, resetTo: HandKnobFields,
): Partial<KeyboardState> {
  if (flat) return {};
  if (thumbClusterTiltOf(state, boardId) === resetTo.clusterTiltDeg) return {};
  return withThumbClusterTilt(state, boardId, resetTo.clusterTiltDeg);
}

/** The section on a well: Thumb Cluster Tilt. `resetTo`: the value the slider is marked at. */
export const ThumbSection: React.FC<{ resetTo: HandKnobFields }> = ({ resetTo }) => {
  const tilt = useThumbClusterTiltSlider(resetTo.clusterTiltDeg);
  return (
    <SliderCardSection title="Thumb" info={SECTION_INFO} colorTheme="amethyst">
      <SliderCardSliders sliders={[tilt]} colorTheme="amethyst" />
    </SliderCardSection>
  );
};
