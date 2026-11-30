/**
 * Hand Measurement Intake Field Row.
 *
 * One numeric mm input per registry entry (`HandMeasurementModal.fields.ts`):
 * standard `bg-void` text input (Section 5 of `app-ui-theme-instruct.md`),
 * one decimal, unit suffix, placeholder from the medium preset's own fact
 * (greyed, for scale only), inline error/warning
 * from the validation module, and an InfoPopover (never inline description
 * text) holding the field's landmark text plus the left-hand diagram.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import React, { useEffect, useState } from 'react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { loadSkra } from '@/data/skraLoader';
import type { SkraEntry } from '@/types/lykillSkra';
import { HandMeasurementDiagram } from './HandMeasurementModal.diagram';
import type { HandMeasurementField, HandMeasurementFieldId } from './HandMeasurementModal.fields';

/** The medium preset's facts: each field's placeholder, none where the preset holds no value. */
const MEDIUM_FACTS = loadSkra('medium').facts;

interface HandMeasurementFieldRowProps {
  field: HandMeasurementField;
  value: number | undefined;
  onChange: (id: HandMeasurementFieldId, value: number | undefined) => void;
  error?: string;
  warning?: string;
  /** How the value was entered; a quick-build value is tagged. */
  entry?: SkraEntry;
}

export const HandMeasurementFieldRow: React.FC<HandMeasurementFieldRowProps> = ({
  field,
  value,
  onChange,
  error,
  warning,
  entry,
}) => {
  const [rawText, setRawText] = useState<string>(value !== undefined ? String(value) : '');
  const [isFocused, setIsFocused] = useState(false);

  // Keep the input in sync with external value changes (prefill, step
  // navigation) but never fight the user while they are actively typing.
  useEffect(() => {
    if (!isFocused) {
      setRawText(value !== undefined ? String(value) : '');
    }
  }, [value, isFocused]);

  const placeholder = MEDIUM_FACTS[field.id]?.value;
  const inputId = `hand-measurement-field-${field.id}`;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-wool font-mono text-sm font-semibold flex items-center gap-1.5">
          <span>{field.label}</span>
          {entry === 'quick' && (
            <span className="text-amethyst text-xs font-mono font-normal normal-case tracking-normal">[ QUICK ]</span>
          )}
          {field.required && (
            <span
              className="text-aurora text-xs font-mono font-normal normal-case tracking-normal"
              title="Recommended -- filling it in improves accuracy, but nothing blocks submission if it is left empty"
            >
              (recommended)
            </span>
          )}
        </label>
        <InfoPopover
          id={`${inputId}-info`}
          title={field.label}
          ariaLabel={`${field.label} measurement info`}
          content={
            <div className="space-y-2">
              <p>{field.landmarkText}</p>
              <HandMeasurementDiagram landmarkIds={field.landmarkIds} className="w-full h-auto" />
            </div>
          }
        />
      </div>
      <div className="flex items-center gap-1.5">
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          value={rawText}
          placeholder={placeholder !== undefined ? placeholder.toFixed(1) : undefined}
          onFocus={() => setIsFocused(true)}
          onChange={(e) => {
            const text = e.target.value;
            setRawText(text);
            if (text.trim() === '') {
              onChange(field.id, undefined);
              return;
            }
            const parsed = Number(text);
            if (Number.isFinite(parsed)) {
              onChange(field.id, parsed);
            }
          }}
          onBlur={(e) => {
            setIsFocused(false);
            const text = e.target.value;
            if (text.trim() === '') {
              onChange(field.id, undefined);
              return;
            }
            const parsed = Number(text);
            if (Number.isFinite(parsed)) {
              const rounded = Math.round(parsed * 10) / 10;
              setRawText(String(rounded));
              onChange(field.id, rounded);
            }
          }}
          className={`flex-1 min-w-0 bg-void font-mono text-sm text-pastel font-medium px-2.5 py-1.5 rounded-md border focus:outline-none transition ${
            error ? 'border-destruct focus:border-destruct' : 'border-amethyst/30 focus:border-amethyst'
          }`}
        />
        <span className="text-sm text-wool/80 font-mono shrink-0">mm</span>
      </div>
      {error && <p className="text-xs text-destruct font-mono leading-snug">{error}</p>}
      {!error && warning && <p className="text-xs text-aurora font-mono leading-snug">{warning}</p>}
    </div>
  );
};
