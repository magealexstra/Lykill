/**
 * Hand Measurement Intake -- Step 4: Resting Position. Whole step optional.
 * Per digit (pointer, ring, pinky, thumb -- middle excluded, it is the fixed
 * { 0, 0, 0 } datum) spread/setback/height relative to the middle fingertip,
 * with the prescriptive resting note shown once at the top.
 *
 * `HAND_STEP_RESTING_FIELDS` is the registry filtered to this step's group,
 * in registry order -- the registry lays the 12 resting fields out
 * digit-major (pointer's spread/setback/height, then ring's, then pinky's,
 * then thumb's), matching this step's 3-column (spread/setback/height) grid
 * read row by row.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import React from 'react';
import {
  HAND_MEASUREMENT_FIELDS,
  HAND_MEASUREMENT_RESTING_NOTE,
  type HandMeasurementFieldId,
  type HandMeasurementValues,
} from './HandMeasurementModal.fields';
import { HandMeasurementFieldRow } from './HandMeasurementModal.field';
import type { SkraEntry } from '@/types/lykillSkra';

const HAND_STEP_RESTING_FIELDS = HAND_MEASUREMENT_FIELDS.filter((field) => field.group === 'resting');

interface HandMeasurementStepRestingProps {
  values: HandMeasurementValues;
  errors: Partial<Record<HandMeasurementFieldId, string>>;
  warnings: Partial<Record<HandMeasurementFieldId, string>>;
  /** How each entered value was entered. */
  entries: Partial<Record<HandMeasurementFieldId, SkraEntry>>;
  onChange: (id: HandMeasurementFieldId, value: number | undefined) => void;
}

export const HandMeasurementModalStepResting: React.FC<HandMeasurementStepRestingProps> = ({
  values,
  errors,
  warnings,
  entries,
  onChange,
}) => (
  <div className="space-y-4">
    <p className="text-xs text-wool/80 font-mono leading-relaxed">
      Optional. Spread / setback / height for each finger and the thumb, relative to the
      middle fingertip: {HAND_MEASUREMENT_RESTING_NOTE}.
    </p>

    <div className="bg-forest/60 border border-amethyst/20 rounded-lg p-3 space-y-1">
      <div className="text-wool font-mono text-sm font-semibold">Middle: fixed datum</div>
      <div className="text-xs text-wool/70 font-mono">
        Spread 0.0 mm / Setback 0.0 mm / Height 0.0 mm -- every other digit is measured relative
        to this fingertip. Not editable.
      </div>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-5">
      {HAND_STEP_RESTING_FIELDS.map((field) => (
        <HandMeasurementFieldRow
          key={field.id}
          field={field}
          value={values[field.id]}
          error={errors[field.id]}
          warning={warnings[field.id]}
          entry={entries[field.id]}
          onChange={onChange}
        />
      ))}
    </div>
  </div>
);
