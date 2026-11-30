/**
 * The Square the Top card's Fine Tune tabs, for the card's Fine Tune section (`common/SliderCard.fineTune`): THREE TABS
 * (Pinky bar, Middle bar, Pointer bar). Each tab holds three OFFSETS around
 * the Square the Top card's values: Easing (-50 to +50 percent of travel, added to the card's easing before the distance
 * is taken), Pitch (-15 to +15 deg) and Pocket Slope (-30 to +30 deg), all 0 by default; the effective value is the card's
 * plus the offset, held in the card slider's range (`sculptedPlate.square.ts`). A tab's Reset returns its three to 0.
 * The offsets are saved with the project (`sculptedSquareFine`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import type { FineTuneTabSpec } from '@/components/common/SliderCard.fineTune';
import { DEFAULT_SQUARE_FINE } from '@/components/viewport/sculpted/sculptedEdits';
import { SQUARE_FINE_LIMITS } from '@/components/viewport/sculpted/sculptedPlate';
import { SQUARE_BAR_LABELS, type SquareBarName, type SquareFineOffset } from '@/types/keyboardTypes.sculptedEdits';

/** The tabs in order, each a bar and the group it spans; its label is the bar's name (`SQUARE_BAR_LABELS`). */
const TABS: { id: SquareBarName; group: string }[] = [
  { id: 'pinky', group: 'the pinkies (the pinky column and any extended pinky columns)' },
  { id: 'middle', group: 'ring and middle' },
  { id: 'pointer', group: 'the pointers (the pointer column and any extended pointer columns)' },
];

/** The one write of a bar's Fine Tune offsets, as a slider here and the collisions bar's Ease the bar make it: `patch`
 * over the bar's offsets as the store holds them, one undo step. */
export function writeSquareFine(name: SquareBarName, patch: Partial<SquareFineOffset>): void {
  const { sculptedSquareFine: fine, updateParams } = useKeyboardStore.getState();
  updateParams({ sculptedSquareFine: { ...fine, [name]: { ...fine[name], ...patch } } });
}

export function useSquareFineTuneTabs(): FineTuneTabSpec[] {
  const fine = useKeyboardStore((st) => st.sculptedSquareFine);
  const write = writeSquareFine;
  const lim = SQUARE_FINE_LIMITS;

  return TABS.map((t) => ({ ...t, label: SQUARE_BAR_LABELS[t.id] })).map((t) => ({
    id: t.id,
    label: t.label,
    info: `The offsets of the bar section over ${t.group}. Each is added to the Square the Top card's own value for this section and the sum is held in that card slider's range; 0 leaves the section on the card. Saved with the project.`,
    onReset: () => write(t.id, DEFAULT_SQUARE_FINE[t.id]),
    sliders: [
      {
        id: 'ease', label: 'Easing', value: fine[t.id].easePct, min: -lim.easePct, max: lim.easePct, step: 1, unit: '%', decimals: 0, declared: 0,
        info: { title: `${t.label} Easing`, content: 'Added to the card\'s Easing for this section, in percent of travel: how much further toward the one bar this section has moved (positive) or how much less (negative). Every section travels the same millimetres per percent and stops when it arrives, so a positive offset on a section that has already arrived changes nothing.' },
        onChange: (val) => write(t.id, { easePct: val }),
      },
      {
        id: 'pitch', label: 'Pitch', value: fine[t.id].pitchDeg, min: -lim.pitchDeg, max: lim.pitchDeg, step: 1, unit: 'deg', decimals: 0, declared: 0,
        info: { title: `${t.label} Pitch`, content: 'Added to the card\'s Bar Pitch for this section alone, in degrees: positive raises its far edge. The sum is held between -30 and +30.' },
        onChange: (val) => write(t.id, { pitchDeg: val }),
      },
      {
        id: 'slope', label: 'Pocket Slope', value: fine[t.id].slopeDeg, min: -lim.slopeDeg, max: lim.slopeDeg, step: 1, unit: 'deg', decimals: 0, declared: 0,
        info: { title: `${t.label} Pocket Slope`, content: 'Added to the card\'s Pocket Slope for this section alone, in degrees: the steepest the plate may rise from this group\'s top keys to the bar. The sum is held between 20 and 90, and 90 is no cap, so a positive offset on a card at 90 changes nothing and a negative one caps the rise.' },
        onChange: (val) => write(t.id, { slopeDeg: val }),
      },
    ],
  }));
}
