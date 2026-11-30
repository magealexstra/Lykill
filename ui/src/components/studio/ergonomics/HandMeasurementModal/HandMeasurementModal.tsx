/**
 * The hand measurement window: where a profile (`lykill-skra`) is made and edited.
 *
 * Overlay style (scrim `fixed inset-0
 * z-50 ... bg-void/75 backdrop-blur-xs`, card `rounded-xl bg-forest-surface
 * border-2 ... shadow-2xl font-mono`), sized with flex so it grows and
 * shrinks with the viewport (`w-[min(94vw,1200px)]`, a `min-w`/`max-h` floor
 * and ceiling), fixed header/step-nav/footer, scrolling body. The profile's NAME
 * at the top (a preset or a personal profile). Five steps (Quick Build, Hand,
 * Fingers, Thumb, Resting position) as a chip group, all reachable at any time,
 * each typed step with a live issue-count badge (errors + warnings together);
 * Back/Next alongside. The exit X (top-right) is the shared `OverlayCloseButton`
 * (alert red) and, with Escape/scrim click, closes without saving. SAVE at the
 * bottom (green, `action-create`) is always enabled: any field still carrying a
 * hard error (a non-numeric or negative entry) is left out of the save, with an
 * inline note if that will happen.
 *
 * The window edits a draft of the profile in hand's facts (`skraFacts`): a typed number is a measured fact, a Quick
 * Build slider a quick one. Save with a preset in hand asks for a name and makes a personal profile; with a personal
 * profile in hand it saves over that profile's file. Either way the saved profile is picked (`HandMeasurementModal.save.ts`).
 * In the site version the button is Save and Download: the profile is kept for the session and downloaded as its file.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { OverlayCloseButton } from '@/components/common/OverlayCloseButton';
import { SaveNameForm } from '@/components/common/SaveNameForm';
import { showToast } from '@/components/common/Toast';
import { hasSkra, loadSkra, skraNameOf } from '@/data/skraLoader';
import { isSkraPresetId } from '@/data/skraLoader.presets';
import { SKRA_FACT_KEYS, type SkraEntry, type SkraFact, type SkraFactKey, type SkraFacts } from '@/types/lykillSkra';
import {
  HAND_MEASUREMENT_FIELDS,
  HAND_MEASUREMENT_METHOD_BANNER,
  type HandMeasurementField,
  type HandMeasurementFieldId,
  type HandMeasurementValues,
} from './HandMeasurementModal.fields';
import { isSubmittable, validateHandMeasurements } from './HandMeasurementModal.validation';
import { saveSkra, skraNameCheck, type SkraSaveOutcome, NAME_MESSAGES } from './HandMeasurementModal.save';
import { HandMeasurementModalStepQuick } from './HandMeasurementModal.stepQuick';
import { HandMeasurementModalStepHand } from './HandMeasurementModal.stepHand';
import { HandMeasurementModalStepFingers } from './HandMeasurementModal.stepFingers';
import { HandMeasurementModalStepThumb } from './HandMeasurementModal.stepThumb';
import { HandMeasurementModalStepResting } from './HandMeasurementModal.stepResting';
import { TONE_BORDER, TONE_DISABLED, TONE_FRAME, TONE_HOVER, TONE_OPTION, TONE_SELECTED } from '@/components/common/toneSteps';

interface HandMeasurementStep {
  id: 'quick' | 'hand' | 'fingers' | 'thumb' | 'resting';
  label: string;
  /** The registry group whose issues the chip counts; none for Quick Build. */
  group: HandMeasurementField['group'] | null;
}

const STEPS: readonly HandMeasurementStep[] = [
  { id: 'quick', label: 'Quick Build', group: null },
  { id: 'hand', label: 'Hand', group: 'hand' },
  { id: 'fingers', label: 'Fingers', group: 'fingers' },
  { id: 'thumb', label: 'Thumb', group: 'thumb' },
  { id: 'resting', label: 'Resting position', group: 'resting' },
];

/** The draft's entered values, for the field rows and the validation. */
function valuesOf(facts: SkraFacts): HandMeasurementValues {
  const values: HandMeasurementValues = {};
  for (const key of SKRA_FACT_KEYS) {
    const fact = facts[key];
    if (fact) values[key] = fact.value;
  }
  return values;
}

/** How each entered fact of the draft was entered. */
function entriesOf(facts: SkraFacts): Partial<Record<SkraFactKey, SkraEntry>> {
  const entries: Partial<Record<SkraFactKey, SkraEntry>> = {};
  for (const key of SKRA_FACT_KEYS) {
    const fact = facts[key];
    if (fact) entries[key] = fact.entry;
  }
  return entries;
}

interface HandMeasurementModalProps {
  onClose: () => void;
}

export const HandMeasurementModal: React.FC<HandMeasurementModalProps> = ({ onClose }) => {
  const { skraId, skraFacts } = useKeyboardStore(useShallow((s) => ({ skraId: s.skraId, skraFacts: s.skraFacts })));
  const [facts, setFacts] = useState<SkraFacts>(() => ({ ...skraFacts }));
  const [stepIndex, setStepIndex] = useState(0);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<SkraSaveOutcome | null>(null);

  const isPreset = isSkraPresetId(skraId);
  const values = useMemo(() => valuesOf(facts), [facts]);
  const entries = useMemo(() => entriesOf(facts), [facts]);
  const { errors, warnings } = useMemo(() => validateHandMeasurements(values), [values]);
  // The Save button never disables on it; it only shows the note under the button.
  const hardErrorsPresent = !isSubmittable(values);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // A typed number is a measured fact; an emptied field is no fact.
  const handleFieldChange = (id: HandMeasurementFieldId, value: number | undefined) => {
    const fact: SkraFact | null = value === undefined ? null : { value, entry: 'measured' };
    setFacts((prev) => ({ ...prev, [id]: fact }));
  };

  const handleQuick = (key: SkraFactKey, value: number) => {
    const fact: SkraFact = { value, entry: 'quick' };
    setFacts((prev) => ({ ...prev, [key]: fact }));
  };

  /** The draft as saved: any field still carrying a hard error is left out. */
  const savedFacts = (): SkraFacts => {
    const clean = { ...facts };
    for (const id of Object.keys(errors) as HandMeasurementFieldId[]) clean[id] = null;
    return clean;
  };

  const write = async (saveName: string, overwrite: boolean) => {
    setBusy(true);
    const description = !isPreset && hasSkra(skraId) ? loadSkra(skraId).description : null;
    const result = await saveSkra(saveName, savedFacts(), description, overwrite);
    setBusy(false);
    setOutcome(result);
    if (result.ok) {
      showToast('saved', __LYKILL_SITE__ ? `Kept profile ${skraNameOf(result.skraId)} here and downloaded it` : `Saved profile ${skraNameOf(result.skraId)}`);
      onClose();
    }
  };

  const handleSave = () => {
    setOutcome(null);
    if (isPreset) {
      setName('');
      setNaming(true);
      return;
    }
    void write(skraNameOf(skraId), true);
  };

  const errorCount = Object.keys(errors).length;

  const issueCountForGroup = (group: HandMeasurementField['group'] | null): number =>
    group === null
      ? 0
      : HAND_MEASUREMENT_FIELDS.filter((field) => field.group === group && (errors[field.id] || warnings[field.id])).length;

  const activeStep = STEPS[stepIndex];
  const stepProps = { values, errors, warnings, entries, onChange: handleFieldChange };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hand-measurement-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-void/75 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative flex flex-col w-[min(94vw,1200px)] min-w-[340px] max-h-[92vh] rounded-xl bg-forest-surface border-2 border-amethyst shadow-2xl font-mono overflow-hidden">
        {/* Header (fixed): the profile's name */}
        <div className={`shrink-0 border-b ${TONE_FRAME.amethyst.group} p-4`}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                id="hand-measurement-modal-title"
                className="text-pastel font-mono font-bold text-base uppercase tracking-wider"
              >
                {skraNameOf(skraId)}
              </h2>
              <span className={`px-1.5 rounded text-2xs font-mono border ${TONE_FRAME.amethyst.badge} text-amethyst`}>
                {isPreset ? '[ PRESET ]' : '[ PROFILE ]'}
              </span>
            </div>
            <OverlayCloseButton onClick={onClose} ariaLabel="Close without saving" title="Close without saving" />
          </div>
        </div>

        {/* Slim method banner, fixed at the top of every step */}
        <div className={`shrink-0 px-4 py-1.5 border-b ${TONE_FRAME.amethyst.divider} bg-forest/50`}>
          <p className="text-xs text-wool/80 font-mono leading-snug">{HAND_MEASUREMENT_METHOD_BANNER}</p>
        </div>

        {/* Step navigation (fixed) */}
        <div className={`shrink-0 px-4 py-3 border-b ${TONE_FRAME.amethyst.divider} flex items-center gap-2`}>
          <button
            type="button"
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            disabled={stepIndex === 0}
            className={`px-2.5 py-1.5 rounded-md font-mono text-sm ${TONE_BORDER.amethyst} ${TONE_HOVER.amethyst} ${TONE_DISABLED} text-wool hover:text-pastel transition`}
          >
            Back
          </button>

          <div className="flex-1 flex items-center justify-center gap-1.5 p-1 bg-card/80 rounded-lg border border-glacier/20">
            {STEPS.map((step, idx) => {
              const isActive = idx === stepIndex;
              const stepIssueCount = issueCountForGroup(step.group);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  className={`flex-1 px-3 py-1.5 text-sm font-mono font-medium rounded-md transition flex items-center justify-center gap-1.5 ${
                    isActive
                      ? `bg-forest ${TONE_SELECTED.amethyst} text-amethyst shadow-sm font-semibold`
                      : `bg-transparent ${TONE_OPTION.amethyst} hover:bg-forest/60`
                  }`}
                >
                  <span>{step.label}</span>
                  {stepIssueCount > 0 && (
                    <span className="px-1 rounded text-xs bg-void border border-aurora text-aurora font-mono">
                      {stepIssueCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setStepIndex((i) => Math.min(STEPS.length - 1, i + 1))}
            disabled={stepIndex === STEPS.length - 1}
            className={`px-2.5 py-1.5 rounded-md font-mono text-sm ${TONE_BORDER.amethyst} ${TONE_HOVER.amethyst} ${TONE_DISABLED} text-wool hover:text-pastel transition`}
          >
            Next
          </button>
        </div>

        {/* Body (scrolls inside the card) */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {activeStep.id === 'quick' && <HandMeasurementModalStepQuick facts={facts} onQuick={handleQuick} />}
          {activeStep.id === 'hand' && <HandMeasurementModalStepHand {...stepProps} />}
          {activeStep.id === 'fingers' && <HandMeasurementModalStepFingers {...stepProps} />}
          {activeStep.id === 'thumb' && <HandMeasurementModalStepThumb {...stepProps} />}
          {activeStep.id === 'resting' && <HandMeasurementModalStepResting {...stepProps} />}
        </div>

        {/* Footer (fixed): Save */}
        <div className={`shrink-0 border-t ${TONE_FRAME.amethyst.group} p-4 flex flex-col items-center gap-1.5`}>
          {naming ? (
            <div className="w-full max-w-md">
              <SaveNameForm
                inputId="hand-profile-save-name"
                label="Profile Name"
                tone="amethyst"
                name={name}
                check={skraNameCheck(name)}
                messages={NAME_MESSAGES}
                busy={busy}
                actionLabel="Save"
                onNameChange={(next) => { setName(next); setOutcome(null); }}
                onCancel={() => setNaming(false)}
                onSave={(overwrite) => void write(name, overwrite)}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              disabled={busy}
              title={__LYKILL_SITE__
                ? (isPreset ? 'Keep this as a new profile under a name you give, for this browser session, and download it' : `Keep ${skraNameOf(skraId)} as measured here and download it`)
                : (isPreset ? 'Save as a new profile under a name you give' : `Save over ${skraNameOf(skraId)}`)}
              className={`bg-action-create text-void font-mono font-bold text-sm uppercase tracking-wider py-2.5 px-8 rounded-lg border border-create shadow-sm transition hover:brightness-110 active:brightness-95 ${TONE_DISABLED}`}
            >
              {__LYKILL_SITE__ ? 'Save and Download' : 'Save'}
            </button>
          )}
          {busy && <p className="text-xs text-wool font-mono font-semibold">[ SAVING ]</p>}
          {!busy && outcome && !outcome.ok && <p className="text-xs text-coral font-mono text-center">[ FAIL ] {outcome.reason}</p>}
          {hardErrorsPresent && (
            <p className="text-xs text-destruct font-mono text-center">
              {errorCount} field{errorCount === 1 ? '' : 's'} still {errorCount === 1 ? 'has' : 'have'} an invalid
              value -- {errorCount === 1 ? 'it' : 'they'} will be left out of this save.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
