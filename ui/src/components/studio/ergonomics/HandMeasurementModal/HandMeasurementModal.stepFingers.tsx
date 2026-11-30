/**
 * Hand Measurement Intake -- Step 2: Four Fingers. A 4-row by 4-field grid: pointer/middle/ring/pinky rows;
 * wrist-to-tip, big knuckle, middle knuckle, end knuckle columns.
 *
 * `HAND_STEP_FINGERS_FIELDS` is the registry filtered to this step's group,
 * in registry order -- the registry already lays these 16 fields out
 * digit-major (all 4 of pointer's fields, then all 4 of middle's, ...),
 * which IS the row order this grid renders in; column order within each
 * digit (wrist/big-knuckle/middle-knuckle/end-knuckle) is the registry's own
 * per-digit order (`fingerStep2Fields`). `groupFieldsByDigit` chunks that
 * same flat array on `field.digit` changes -- never a second hardcoded field
 * list -- so each of the four rows renders as its own 4-column grid with a
 * divider between the four finger rows.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import React from 'react';
import {
  HAND_MEASUREMENT_FIELDS,
  type HandMeasurementField,
  type HandMeasurementFieldId,
  type HandMeasurementValues,
} from './HandMeasurementModal.fields';
import { HandMeasurementFieldRow } from './HandMeasurementModal.field';
import type { SkraEntry } from '@/types/lykillSkra';

const HAND_STEP_FINGERS_FIELDS = HAND_MEASUREMENT_FIELDS.filter((field) => field.group === 'fingers');

/** Chunks a flat, digit-major field list into one array per consecutive run of the same `digit`. */
function groupFieldsByDigit(fields: readonly HandMeasurementField[]): HandMeasurementField[][] {
  const groups: HandMeasurementField[][] = [];
  let currentDigit: HandMeasurementField['digit'];
  for (const field of fields) {
    if (groups.length === 0 || field.digit !== currentDigit) {
      groups.push([]);
      currentDigit = field.digit;
    }
    groups[groups.length - 1].push(field);
  }
  return groups;
}

const FINGER_ROWS = groupFieldsByDigit(HAND_STEP_FINGERS_FIELDS);

interface HandMeasurementStepFingersProps {
  values: HandMeasurementValues;
  errors: Partial<Record<HandMeasurementFieldId, string>>;
  warnings: Partial<Record<HandMeasurementFieldId, string>>;
  /** How each entered value was entered. */
  entries: Partial<Record<HandMeasurementFieldId, SkraEntry>>;
  onChange: (id: HandMeasurementFieldId, value: number | undefined) => void;
}

export const HandMeasurementModalStepFingers: React.FC<HandMeasurementStepFingersProps> = ({
  values,
  errors,
  warnings,
  entries,
  onChange,
}) => (
  <div className="space-y-4">
    <p className="text-xs text-wool/80 font-mono leading-relaxed">
      Pointer, middle, ring, and pinky. Wrist-to-tip and big-knuckle-to-tip are recommended for
      each finger; middle-knuckle and end-knuckle are optional refinements.
    </p>
    {FINGER_ROWS.map((row, rowIndex) => (
      <div key={row[0]?.digit ?? rowIndex}>
        {rowIndex > 0 && <div className="border-t border-amethyst/15 mb-4" />}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-x-4 gap-y-5">
          {row.map((field) => (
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
    ))}
  </div>
);
