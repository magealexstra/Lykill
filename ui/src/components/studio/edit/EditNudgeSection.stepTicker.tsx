/**
 * The number field of the DOF card's step tickers (Translation Step in mm, Rotation Step in deg): the field between
 * the card's minus and plus steppers. While it has focus it holds what is typed as a draft string, so a half-typed
 * number ("", "0.", "1.5") is never parsed and clamped under the cursor; the value is parsed, clamped to `min` and
 * `max` and written on blur or Enter. Escape drops the draft and shows the stored value again. A draft that is not a
 * number writes nothing on blur and the field shows the stored value. The steppers and the preset pills write the
 * value directly and the field shows it as soon as it changes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';

interface StepTickerInputProps {
  id: string;
  name: string;
  /** The stored step. */
  value: number;
  min: number;
  max: number;
  /** Called with the parsed and clamped step when the draft is committed. */
  onCommit: (value: number) => void;
}

export const StepTickerInput: React.FC<StepTickerInputProps> = ({ id, name, value, min, max, onCommit }) => {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const text = draft.trim();
    const parsed = text === '' ? Number.NaN : Number(text);
    setDraft(null);
    if (Number.isFinite(parsed)) onCommit(Math.max(min, Math.min(max, parsed)));
  };

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode="decimal"
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          commit();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setDraft(null);
        }
      }}
      className="w-14 text-center bg-transparent font-mono font-bold text-xs text-pastel focus:outline-none"
    />
  );
};
