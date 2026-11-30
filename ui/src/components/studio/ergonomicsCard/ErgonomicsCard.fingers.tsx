/**
 * The Fingers section of the Ergonomics card: Height Disparity and Stagger Disparity, in the ergonomics tone (amethyst).
 * Each finger's own position is the fingertip dot's (`ErgonomicsCard.fingertips.tsx`); these two scale how much of the
 * hand's measured resting height and setback every finger keeps.
 *
 * The section has its own switch, on in a new project (`disparityOn`, saved with the project). Off, the section is its
 * title row alone and the pose reads the neutral scales (height 50%, stagger 100%) whatever the sliders hold
 * (`effectiveDisparity`, the one reader). On, the two sliders stand under it, each marked at the profile's scale, the
 * value the card's Reset returns it to (`handKnobsFor`).
 *
 * On Flat the hand staggers the columns in plan alone, so height carries nothing there: the section shows Stagger
 * Disparity alone, its info says height applies to a well, and its reset (`fingersResetWrites`) resets what it shows.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import type { HandKnobFields } from '@/stores/keyboardStore/keyboardStore.poseDefaults';
import type { KeyboardState } from '@/types/keyboardTypes';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { SliderCardSliders, type SliderCardSlider } from '@/components/common/SliderCard.sliders';

const SECTION_INFO = 'How much of each finger\'s measured resting height and setback the well keeps. Off, the well is built at the neutral scales (height 50%, stagger 100%) whatever the sliders hold. On, Height Disparity and Stagger Disparity set it for every finger. Each finger\'s own position is its fingertip dot\'s, set with the Fingertips overlay on. The thumb follows Height Disparity.';
const FLAT_SECTION_INFO = 'How much of each finger\'s measured setback the hand keeps when it staggers a flat board\'s columns in plan. Off, the columns are staggered at the full measured setback whatever the slider holds. On, Stagger Disparity sets it for every finger. Height applies to a well: Height Disparity is set on the Welled level and does nothing to a flat board.';

/** The writes that put the section's controls back: the switch as a new project has it (a profile sets none), the
 * sliders at the scales of `resetTo`. On Flat the Stagger control alone: the Height one is the well's and not shown. */
export function fingersResetWrites(flat: boolean, resetTo: HandKnobFields): Partial<KeyboardState> {
  const disparityOn = INITIAL_KEYBOARD_STATE.disparityOn;
  return flat
    ? { disparityOn, staggerDisparityScale: resetTo.staggerDisparityScale }
    : { disparityOn, heightDisparityScale: resetTo.heightDisparityScale, staggerDisparityScale: resetTo.staggerDisparityScale };
}

/** `flat`: the section on the Flat level (Stagger alone); `resetTo`: the values the sliders are marked at. */
export const FingersSection: React.FC<{ flat: boolean; resetTo: HandKnobFields }> = ({ flat, resetTo }) => {
  const { disparityOn, heightDisparityScale, staggerDisparityScale, updateParams } = useKeyboardStore(
    useShallow((st) => ({
      disparityOn: st.disparityOn,
      heightDisparityScale: st.heightDisparityScale,
      staggerDisparityScale: st.staggerDisparityScale,
      updateParams: st.updateParams,
    })),
  );

  const sliders: SliderCardSlider[] = [
    ...(flat ? [] : [{
      id: 'height', label: 'Height Disparity', value: heightDisparityScale * 100, min: 0, max: 100, step: 1, unit: '%', decimals: 0, declared: resetTo.heightDisparityScale * 100,
      info: {
        title: 'Height Disparity',
        content: 'Scales how much every finger\'s resting height, and the thumb\'s, carries into the well. 100% asks a finger to lift back to its full resting height to reach its column; 50% keeps every finger closer to flexion and sets the thumb cluster at half its resting drop below the pointer. The mark is the profile\'s scale (50% where it sets none), the value Reset returns it to.',
      },
      onChange: (pct: number) => updateParams({ heightDisparityScale: pct / 100 }),
    }]),
    {
      id: 'stagger', label: 'Stagger Disparity', value: staggerDisparityScale * 100, min: 0, max: 100, step: 1, unit: '%', decimals: 0, declared: resetTo.staggerDisparityScale * 100,
      info: {
        title: 'Stagger Disparity',
        content: flat
          ? 'Scales how much every finger\'s resting setback (the column stagger) the hand gives a flat board\'s columns, in plan. 100% places each column at the finger\'s full measured setback behind the middle finger; 50% keeps half of it. The mark is the profile\'s scale (100% where it sets none), the value Reset returns it to.'
          : 'Scales how much every finger\'s resting setback (the column stagger) carries into the well. 100% places each column at the finger\'s full measured setback behind the middle finger; 50% keeps half of it. The mark is the profile\'s scale (100% where it sets none), the value Reset returns it to.',
      },
      onChange: (pct) => updateParams({ staggerDisparityScale: pct / 100 }),
    },
  ];

  return (
    <SliderCardSection
      title="Fingers"
      info={flat ? FLAT_SECTION_INFO : SECTION_INFO}
      toggle={{ on: disparityOn, onChange: (on) => updateParams({ disparityOn: on }) }}
      colorTheme="amethyst"
    >
      <SliderCardSliders sliders={sliders} colorTheme="amethyst" />
    </SliderCardSection>
  );
};
