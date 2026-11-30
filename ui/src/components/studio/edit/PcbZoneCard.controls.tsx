/**
 * The controls the Markup panel's cards share (`PcbZoneCard.tsx`, `PcbZoneCard.assign.tsx`, `PcbZoneCard.group.tsx`,
 * `PcbZoneCard.markup.tsx`): the switch (`MarkSwitch`), the button (`MarkButton`), each disabled with its reason under
 * it, the name field (`NameField`), the fact lines (`FactList`) and the action runner (`runMarkAction`),
 * which logs an action's refusal, with its reason, to the collisions bar.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useState } from 'react';
import { Check, X, type LucideIcon } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { appendLog } from '@/stores/logStore';
import { MARK_NAME_MAX } from '@/stores/keyboardStore/keyboardStore.markNames';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_SELECTED, TONE_TEXT, type StepTone } from '@/components/common/toneSteps';

/** Logs a refused or failed markup action to the collisions bar, the one failure channel. */
function reportMarkFailure(err: unknown): void {
  appendLog({ level: 'error', source: 'engine', message: err instanceof Error ? err.message : String(err) });
}

/** Runs a markup action; its refusal, thrown or rejected, is logged with its reason. */
export function runMarkAction(act: () => unknown): void {
  try {
    const out = act();
    if (out instanceof Promise) void out.catch(reportMarkFailure);
  } catch (err) {
    reportMarkFailure(err);
  }
}

/** A disabled control's reason, under it. */
const Reason: React.FC<{ reason: string | null | undefined }> = ({ reason }) => (
  reason ? <p className="text-2xs text-wool/70 leading-snug">{reason}</p> : null
);

/** A labelled switch of the markup tool: `onChange` sets it on or off; with a reason it is disabled, the reason under it. */
export const MarkSwitch: React.FC<{
  label: string; info: { title: string; content: string }; on: boolean; onChange: (on: boolean) => void; reason?: string | null;
}> = ({ label, info, on, onChange, reason }) => (
  <div className="space-y-1 pt-1">
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-1.5 text-xs">
        <span className={`font-semibold ${on ? TONE_TEXT.aurora : 'text-wool/70'}`}>{label}</span>
        <InfoPopover title={info.title} content={info.content} />
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={Boolean(reason)}
        onClick={() => onChange(!on)}
        className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer focus:outline-none focus:ring-2 focus:ring-aurora/50 flex-shrink-0 ${TONE_DISABLED} ${
          on ? `bg-aurora ${TONE_SELECTED.aurora}` : `bg-forest ${TONE_BORDER.aurora} ${TONE_HOVER.aurora}`
        }`}
      >
        <div
          className={`w-4 h-4 rounded-full bg-pastel shadow-sm transition-transform absolute top-0.5 flex items-center justify-center ${
            on ? 'left-6 text-aurora' : 'left-1 text-wool/40'
          }`}
        >
          {on ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : <X className="w-2.5 h-2.5 stroke-[2]" />}
        </div>
      </button>
    </div>
    <Reason reason={reason} />
  </div>
);

/** A button of the markup tool in `tone` (aurora, the user's edit, by default); with a reason it is disabled, the
 * reason under it. */
export const MarkButton: React.FC<{
  icon: LucideIcon; label: string; onClick: () => void; reason?: string | null; tone?: StepTone; title?: string;
}> = ({ icon: Icon, label, onClick, reason, tone = 'aurora', title }) => (
  <div className="space-y-1 flex-1">
    <button
      type="button"
      disabled={Boolean(reason)}
      onClick={onClick}
      title={reason ?? title ?? label}
      className={`w-full py-2 px-3 rounded-lg bg-forest ${TONE_BORDER[tone]} ${TONE_HOVER[tone]} ${TONE_DISABLED} ${TONE_TEXT[tone]} shadow-sm font-mono font-semibold text-xs transition flex items-center justify-center gap-1.5`}
    >
      <Icon className="w-3.5 h-3.5" />
      <span>{label}</span>
    </button>
    <Reason reason={reason} />
  </div>
);

/** A name of the markup tool (a mark's, a pad's): written when it is left or Enter is pressed; Escape puts it back. */
export const NameField: React.FC<{ id: string; name: string | null; placeholder: string; onCommit: (name: string) => void }> = ({
  id, name, placeholder, onCommit,
}) => {
  const [draft, setDraft] = useState(name ?? '');
  useEffect(() => setDraft(name ?? ''), [name]);
  return (
    <label className="block space-y-1">
      <span className="flex items-baseline justify-between gap-3 text-xs">
        <span className="text-wool/70">Name</span>
        <span className="text-wool/70 break-all">{`Id ${id}`}</span>
      </span>
      <input
        type="text"
        value={draft}
        maxLength={MARK_NAME_MAX}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => onCommit(draft)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setDraft(name ?? '');
            e.currentTarget.blur();
          }
        }}
        className="w-full bg-void border border-cobalt/30 focus:border-cobalt focus:outline-none font-mono text-xs text-pastel font-medium px-2.5 py-1.5 rounded-md"
      />
    </label>
  );
};

/** Label-and-value lines of a card. */
export const FactList: React.FC<{ facts: readonly { label: string; value: string }[] }> = ({ facts }) => (
  <dl className="space-y-1 text-xs">
    {facts.map((fact) => (
      <div key={fact.label} className="flex items-baseline justify-between gap-3">
        <dt className="text-wool/70 flex-shrink-0">{fact.label}</dt>
        <dd className="text-pastel font-semibold text-right break-all">{fact.value}</dd>
      </div>
    ))}
  </dl>
);
