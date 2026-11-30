/**
 * Hand Measurement Intake -- Quick Build: the hand and finger lengths as sliders, for a profile built without
 * calipers. Each slider writes its fact as a quick entry (`SkraEntry`): hand length, palm width, the four finger lengths
 * (big knuckle to tip) and the thumb's reach (big knuckle to tip).
 *
 * A QUICK BUILD NEVER OVERWRITES A MEASUREMENT WITHOUT ASKING: a slider on a measured fact keeps the measured value and asks
 * for confirmation, naming it; the slider's value replaces it only when the person confirms. A fact not entered shows
 * the medium preset's value, and moving the slider enters it. Each slider's declared value is the medium preset's.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import React, { useState } from 'react';
import { loadSkra } from '@/data/skraLoader';
import type { SkraFactKey, SkraFacts } from '@/types/lykillSkra';
import type { SliderCardSlider } from '@/components/common/SliderCard';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { SliderCardSliders } from '@/components/common/SliderCard.sliders';
import { TONE_BORDER, TONE_FRAME, TONE_HOVER } from '@/components/common/toneSteps';

interface QuickSliderSpec {
  fact: SkraFactKey;
  label: string;
  min: number;
  max: number;
  /** The slider's own info popover, for a field whose label does not say what it is. */
  info?: string;
}

const HAND_AND_PALM: readonly QuickSliderSpec[] = [
  {
    fact: 'handLengthMm',
    label: 'Hand Length (Crease to Middle Tip)',
    min: 140,
    max: 260,
    info: 'The length of your hand from the wrist crease to the tip of your middle finger. It sets the size of the hand the board is posed for: it picks which measured hand (Small, Medium or Large) your resting fingertip positions are borrowed from, and the extended pinky and pointer columns roll by a step that follows it. Set it with a ruler along your open palm.',
  },
  {
    fact: 'palmWidthMm',
    label: 'Palm Width (Metacarpal Heads)',
    min: 60,
    max: 130,
  },
];

const FINGER_LENGTHS: readonly QuickSliderSpec[] = [
  {
    fact: 'middleMcpToTipMm',
    label: 'Middle Finger Length (mi, Primary Datum)',
    min: 80,
    max: 160,
    info: 'The length of your middle finger from its knuckle to its tip. The middle finger is the datum of the hand: the other fingertips are placed relative to it, and the thumb\'s base sits back from it by a share of this length.',
  },
  {
    fact: 'pointerMcpToTipMm',
    label: 'Index Finger Length (po)',
    min: 70,
    max: 150,
  },
  {
    fact: 'ringMcpToTipMm',
    label: 'Ring Finger Length (ri)',
    min: 70,
    max: 150,
  },
  {
    fact: 'pinkyMcpToTipMm',
    label: 'Pinky Finger Length (pi)',
    min: 50,
    max: 120,
  },
  {
    fact: 'thumbMcpToTipMm',
    label: 'Thumb Reach Length',
    min: 45,
    max: 110,
    info: 'The length of your thumb from where it joins the palm to its tip. It sets how far your thumb can reach, so it moves where the thumb cluster\'s primary key sits for your hand.',
  },
];

const HAND_AND_PALM_INFO = 'The size of the whole hand and the width of the palm.';
const FINGER_LENGTHS_INFO = 'How long each finger is from its knuckle to its tip, and how far the thumb reaches.';

/** The medium preset's facts: each slider's declared value, and its value while its fact is not entered. */
const MEDIUM_FACTS = loadSkra('medium').facts;

/** A slider's declared value, the medium preset's fact; a preset without it throws, naming the fact, in place of a slider declared at zero. */
const declaredOf = (fact: SkraFactKey): number => {
  const declared = MEDIUM_FACTS[fact];
  if (!declared) throw new Error(`The medium hand preset holds no ${fact}: the quick slider has no value to declare`);
  return declared.value;
};

const BUTTON = `px-2.5 py-1.5 rounded-lg bg-forest ${TONE_BORDER.amethyst} ${TONE_HOVER.amethyst} text-wool hover:text-pastel text-xs font-mono transition`;

interface HandMeasurementStepQuickProps {
  facts: SkraFacts;
  /** Writes a fact as a quick entry. */
  onQuick: (fact: SkraFactKey, value: number) => void;
}

export const HandMeasurementModalStepQuick: React.FC<HandMeasurementStepQuickProps> = ({ facts, onQuick }) => {
  // A slider moved on a measured fact: the value it would write, held until the person confirms.
  const [pending, setPending] = useState<{ spec: QuickSliderSpec; value: number } | null>(null);

  const slider = (spec: QuickSliderSpec): SliderCardSlider => {
    const fact = facts[spec.fact];
    const tag = fact?.entry === 'measured' ? ' [ MEASURED ]' : fact ? ' [ QUICK ]' : ' [ NOT ENTERED ]';
    return {
      id: spec.fact,
      label: `${spec.label}${tag}`,
      value: fact?.value ?? declaredOf(spec.fact),
      min: spec.min,
      max: spec.max,
      step: 1,
      unit: 'mm',
      declared: declaredOf(spec.fact),
      info: spec.info === undefined ? undefined : { title: spec.label, content: spec.info },
      onChange: (mm) => {
        if (fact?.entry === 'measured') setPending({ spec, value: mm });
        else onQuick(spec.fact, mm);
      },
    };
  };

  const measured = pending ? facts[pending.spec.fact] : null;

  return (
    <div className="space-y-4">
      <SliderCardSection title="Hand and Palm" info={HAND_AND_PALM_INFO} colorTheme="amethyst">
        <SliderCardSliders sliders={HAND_AND_PALM.map(slider)} colorTheme="amethyst" />
      </SliderCardSection>

      <SliderCardSection title="Finger Lengths" info={FINGER_LENGTHS_INFO} colorTheme="amethyst">
        <SliderCardSliders sliders={FINGER_LENGTHS.map(slider)} colorTheme="amethyst" />
      </SliderCardSection>

      {pending && measured && (
        <div role="alert" className={`bg-forest/60 border ${TONE_FRAME.aurora.badge} rounded-lg p-3 space-y-2 font-mono text-xs`}>
          <p className="text-aurora font-semibold">[ WARNING ] Precise measurements are recorded.</p>
          <p className="text-pastel">
            {pending.spec.label}: measured {measured.value.toFixed(1)} mm. Replace it with the quick value{' '}
            {pending.value.toFixed(1)} mm?
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setPending(null)} className={BUTTON}>Keep Measured</button>
            <button
              type="button"
              onClick={() => {
                onQuick(pending.spec.fact, pending.value);
                setPending(null);
              }}
              className={BUTTON}
            >
              Replace
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
