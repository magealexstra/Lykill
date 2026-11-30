/**
 * The pose knobs a board's pose defaults hold, as slider records for the shared slider card (`common/SliderCard`), one
 * hook each, so every card that shows one shows the one control (one range, info text and store write): Row Gap,
 * Column Gap and Thumb Cluster Tilt. Each hook reads and writes the keyboard store
 * itself; the tilt is the board's own (its thumb set, `boardThumbMoves`), not a project field. Each takes its declared
 * value (`declared`: the track's mark and what the card's Reset returns it to) from the card, which reads what the
 * board opens with under the profile in hand (`handKnobsFor`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { thumbClusterTiltOf, withThumbClusterTilt } from '@/stores/keyboardStore/keyboardStore.thumbMoves';
import type { SliderCardSlider } from '@/components/common/SliderCard';
import { THUMB_CLUSTER_TILT_RANGE } from '@/components/viewport/boardWellPose/boardWellPose.thumb';

/** Row Gap: space between the rows of each finger column, on a loaded board, marked at `declared` mm. */
export const useRowGapSlider = (declared: number): SliderCardSlider => {
  const rowGapMm = useKeyboardStore((s) => s.rowGapMm);
  const updateParams = useKeyboardStore((s) => s.updateParams);
  return {
    id: 'rowGap', label: 'Row Gap', value: rowGapMm, min: 0, max: 6, step: 0.5, unit: 'mm', decimals: 1,
    declared, onChange: (mm) => updateParams({ rowGapMm: mm }),
  };
};

/** Column Gap: space between the columns, on a loaded board, marked at `declared` mm. */
export const useColumnGapSlider = (declared: number): SliderCardSlider => {
  const columnGapMm = useKeyboardStore((s) => s.columnGapMm);
  const updateParams = useKeyboardStore((s) => s.updateParams);
  return {
    id: 'columnGap', label: 'Column Gap', value: columnGapMm, min: 0, max: 6, step: 0.5, unit: 'mm', decimals: 1,
    declared, onChange: (mm) => updateParams({ columnGapMm: mm }),
  };
};

const TILT_INFO =
  'How far the thumb keys turn toward the palm, in degrees off straight down: 0 to 35. The thumb presses down with its side. It turns the keys only; where the cluster sits is set by your hand\'s thumb rest. The mark is the tilt the board\'s file sets for the profile in hand (6 where it sets none), the value Reset returns it to.';

/** Thumb Cluster Tilt: the thumb keys' turn toward the palm, the active board's own (its thumb set's `clusterTiltDeg`),
 * marked at `declaredDeg`. */
export const useThumbClusterTiltSlider = (declaredDeg: number): SliderCardSlider => {
  const boardId = useBoardStore((s) => s.activeBoardId);
  const tiltDeg = useKeyboardStore((s) => (boardId === null ? THUMB_CLUSTER_TILT_RANGE.defaultDeg : thumbClusterTiltOf(s, boardId)));
  const updateParams = useKeyboardStore((s) => s.updateParams);
  const range = THUMB_CLUSTER_TILT_RANGE;
  return {
    id: 'tilt', label: 'Thumb Cluster Tilt', value: tiltDeg, min: range.minDeg, max: range.maxDeg, step: 0.5, unit: 'deg', decimals: 1,
    declared: declaredDeg, info: { title: 'Thumb Cluster Tilt', content: TILT_INFO },
    onChange: (deg) => {
      if (boardId !== null) updateParams(withThumbClusterTilt(useKeyboardStore.getState(), boardId, deg));
    },
  };
};
