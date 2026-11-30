/**
 * The name a file is written or downloaded under: the field, what the name would write (the id it gives, refused, taken
 * or free) and Cancel beside the caller's action (`actionLabel`), or Write Over for a taken name. Shared by Save As
 * Thumb Cluster, the profile saves and the Export tab's exports. The caller owns the name, the check and the write; Enter saves a free name, Escape
 * cancels.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { TONE_BORDER, TONE_DISABLED, TONE_FRAME, TONE_HOVER, type StepTone } from './toneSteps';

/** What a name would write: nothing (`empty`, `invalid`), or the id it gives, `refused` (a file never written over),
 * `taken` (written over only on Write Over) or `free`. */
export type SaveNameCheck =
  | { kind: 'empty' | 'invalid' }
  | { kind: 'refused' | 'taken' | 'free'; id: string };

/** The line under the field for each check. */
export interface SaveNameMessages {
  empty: string;
  invalid: string;
  refused: (id: string) => string;
  taken: (id: string) => string;
  free: (id: string) => string;
}

interface SaveNameFormProps {
  /** The field's element id. */
  inputId: string;
  label: string;
  tone: StepTone;
  name: string;
  check: SaveNameCheck;
  messages: SaveNameMessages;
  busy: boolean;
  /** The word on the button that acts on a free name: what the caller does with it ("Save", "Export"). */
  actionLabel: string;
  onNameChange: (name: string) => void;
  onCancel: () => void;
  /** The action on a free name (`overwrite` false), or Write Over a taken name (true). */
  onSave: (overwrite: boolean) => void;
}

export const SaveNameForm: React.FC<SaveNameFormProps> = ({
  inputId, label, tone, name, check, messages, busy, actionLabel, onNameChange, onCancel, onSave,
}) => {
  const button = `flex items-center justify-center gap-2 px-2.5 py-1.5 rounded-lg bg-forest ${TONE_BORDER[tone]} ${TONE_HOVER[tone]} ${TONE_DISABLED} text-wool hover:text-pastel text-xs font-mono transition`;
  return (
    <div className={`bg-forest/60 border ${TONE_FRAME[tone].group} rounded-lg p-3 space-y-2`}>
      <label htmlFor={inputId} className="block text-xs text-wool">{label}</label>
      <input
        id={inputId}
        name={inputId}
        type="text"
        value={name}
        disabled={busy}
        onChange={(e) => onNameChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && check.kind === 'free') onSave(false);
          if (e.key === 'Escape') {
            e.stopPropagation();
            onCancel();
          }
        }}
        autoFocus
        className={`w-full bg-void border ${TONE_FRAME[tone].field} ${TONE_FRAME[tone].focus} focus:outline-none font-mono text-xs text-pastel font-medium px-2.5 py-1.5 rounded-md`}
      />
      <div className="font-mono text-2xs text-wool">
        {check.kind === 'empty' && messages.empty}
        {check.kind === 'invalid' && messages.invalid}
        {check.kind === 'refused' && <span className="text-coral">{messages.refused(check.id)}</span>}
        {check.kind === 'taken' && <span className="text-aurora">{messages.taken(check.id)}</span>}
        {check.kind === 'free' && messages.free(check.id)}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={onCancel} className={button}>Cancel</button>
        {check.kind === 'taken'
          ? <button type="button" disabled={busy} onClick={() => onSave(true)} className={button}>Write Over</button>
          : <button type="button" disabled={busy || check.kind !== 'free'} onClick={() => onSave(false)} className={button}>{actionLabel}</button>}
      </div>
    </div>
  );
};
