/**
 * Hand Measurement Intake -- Step 3: Thumb.
 * Wrist-to-tip and big-knuckle-to-tip are recommended; base-joint and
 * end-knuckle are optional refinements.
 *
 * `HAND_STEP_THUMB_FIELDS` is the registry filtered to this step's group, in
 * registry order.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import React from 'react';
import { HAND_MEASUREMENT_FIELDS, type HandMeasurementFieldId, type HandMeasurementValues } from './HandMeasurementModal.fields';
import { HandMeasurementFieldRow } from './HandMeasurementModal.field';
import type { SkraEntry } from '@/types/lykillSkra';

const HAND_STEP_THUMB_FIELDS = HAND_MEASUREMENT_FIELDS.filter((field) => field.group === 'thumb');

interface HandMeasurementStepThumbProps {
  values: HandMeasurementValues;
  errors: Partial<Record<HandMeasurementFieldId, string>>;
  warnings: Partial<Record<HandMeasurementFieldId, string>>;
  /** How each entered value was entered. */
  entries: Partial<Record<HandMeasurementFieldId, SkraEntry>>;
  onChange: (id: HandMeasurementFieldId, value: number | undefined) => void;
}

export const HandMeasurementModalStepThumb: React.FC<HandMeasurementStepThumbProps> = ({
  values,
  errors,
  warnings,
  entries,
  onChange,
}) => (
  <div className="space-y-4">
    <p className="text-xs text-wool/80 font-mono leading-relaxed">
      The thumb column. Wrist-to-tip and big-knuckle-to-tip are recommended; base joint and end
      knuckle are optional refinements.
    </p>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {HAND_STEP_THUMB_FIELDS.map((field) => (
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
