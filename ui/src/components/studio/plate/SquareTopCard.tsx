/**
 * SquareTopCard -- the Plate tab's Square the Top card on the shared slider card (`common/SliderCard`): one bar across
 * the far side of a welled board's plate, a section per finger group, as close as the mesh allows. It is an optional
 * set: the header's switch turns the bar on (the default) or off, and off the card is its header alone. On, the sliders
 * set its easing, pitch and pocket slope; the card's Fine Tune section unfolds the per-bar offsets (`SquareTopCard.fineTune`).
 * The card applies to a flat board the well pose curves (the sculpted engine) and is not drawn on any other board,
 * a generator board included. The Reset puts the switch, the three sliders and the nine Fine Tune offsets back.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Box } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { SliderCard, type SliderCardSlider } from '@/components/common/SliderCard';
import { isSculptedBoard, isSculptedEngineBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import { DEFAULT_SCULPTED_EDITS_STORE_FIELDS } from '@/components/viewport/sculpted/sculptedEdits';
import { SliderCardFineTune } from '@/components/common/SliderCard.fineTune';
import { useSquareFineTuneTabs } from './SquareTopCard.fineTune';

const CARD_INFO =
  "On (the default): a bar across the far side of the board, the wall thickness deep and the socket band tall, in three sections, one per finger group (the pinkies, ring with middle, the pointers), each spanning its group's columns of two or more keys and sitting as close to them as the plate between stays at least the web minimum thick. At full easing the sections are one bar on one line at the centre of the lowest and highest column tops. Each group's top face is skinned out to its section, the sections are stitched together, and the walls stand on the bar's far face. Real keys never move; single-key columns, the bottom row and the thumbs are left alone. Off: no bar, the plate ends at each column's own top key. Reset puts the switch, the sliders and the Fine Tune offsets back.";

export const SquareTopCard: React.FC = () => {
  const { sculptedSquareTop, sculptedSquareEase, sculptedSquareBarPitchDeg, sculptedSquarePocketSlopeDeg, setSculptedSquareTop, updateParams } = useKeyboardStore(
    useShallow((s) => ({
      sculptedSquareTop: s.sculptedSquareTop,
      sculptedSquareEase: s.sculptedSquareEase,
      sculptedSquareBarPitchDeg: s.sculptedSquareBarPitchDeg,
      sculptedSquarePocketSlopeDeg: s.sculptedSquarePocketSlopeDeg,
      setSculptedSquareTop: s.setSculptedSquareTop,
      updateParams: s.updateParams,
    })),
  );
  const fineTuneTabs = useSquareFineTuneTabs();
  const engineBoard = useBoardStore((st) => st.activeBoard);
  const isSculpted = useKeyboardStore((st) => isSculptedEngineBoard(st, engineBoard));
  if (!isSculpted || isSculptedBoard(engineBoard)) return null;

  const d = DEFAULT_SCULPTED_EDITS_STORE_FIELDS;
  const reset = (): void => {
    updateParams({
      sculptedSquareTop: d.sculptedSquareTop,
      sculptedSquareEase: d.sculptedSquareEase,
      sculptedSquareBarPitchDeg: d.sculptedSquareBarPitchDeg,
      sculptedSquarePocketSlopeDeg: d.sculptedSquarePocketSlopeDeg,
      sculptedSquareFine: d.sculptedSquareFine,
    });
  };

  const sliders: SliderCardSlider[] = [
    {
      id: 'ease', label: 'Easing', value: sculptedSquareEase, min: 0, max: 100, step: 1, unit: '%', decimals: 0, declared: d.sculptedSquareEase,
      info: {
        title: 'Easing',
        content:
          'At 0 each finger group\'s bar section sits at its own group\'s centre height, as close to its columns as the mesh allows. At 100 (the default) the three sections are one bar on one line at the centre of the lowest and highest column tops, as close as the group needing the most room allows. Between, the slider sets a distance: every section travels the same millimetres per percent from its own place toward the one bar and stops when it arrives, so the pointers arrive first, ring and middle next and the pinkies at 100; never closer than its own mesh allows. Fine Tune offsets each bar around this.',
      },
      onChange: (val) => updateParams({ sculptedSquareEase: val }),
    },
    {
      id: 'pitch', label: 'Bar Pitch', value: sculptedSquareBarPitchDeg, min: -30, max: 30, step: 1, unit: 'deg', decimals: 0, declared: d.sculptedSquareBarPitchDeg,
      info: {
        title: 'Bar Pitch',
        content: 'The tilt of the bar about its long axis, shared by every section: 0 (the default) is level before the tent, so the bar tilts with the board; positive raises its far edge.',
      },
      onChange: (val) => updateParams({ sculptedSquareBarPitchDeg: val }),
    },
    {
      id: 'slope', label: 'Pocket Slope', value: sculptedSquarePocketSlopeDeg, min: 20, max: 90, step: 1, unit: 'deg', decimals: 0, declared: d.sculptedSquarePocketSlopeDeg,
      info: {
        title: 'Pocket Slope',
        content: 'The steepest the plate may rise from a column\'s top key to the bar. A lower cap moves the bar further out so the rise is gentler. 90 (the default) is no cap: the bar sits as close as the mesh allows.',
      },
      onChange: (val) => updateParams({ sculptedSquarePocketSlopeDeg: val }),
    },
  ];

  return (
    <SliderCard
      title="Square the Top"
      icon={Box}
      info={{ content: CARD_INFO }}
      colorTheme="sage"
      activate={{ on: sculptedSquareTop, onChange: setSculptedSquareTop }}
      sliders={sliders}
      onReset={reset}
    >
      <SliderCardFineTune colorTheme="sage" tabs={fineTuneTabs} />
    </SliderCard>
  );
};
