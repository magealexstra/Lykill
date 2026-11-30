/**
 * The Fingertips section of the Ergonomics card: the tip disparity overlay (`tipOverlayShown`), the purple dots over
 * each finger's home key and the primary thumb key that the gizmo and the DOF card move, and, while the overlay is on,
 * Save Offsets to Profile.
 *
 * Save Offsets to Profile writes the profile in hand through the measurement window's save (`saveSkra`): the facts as
 * they stand and the person's settings as the store holds them, the fingertip offsets (`tipOffsets`) and the arc offsets
 * (`fingerArcOffsetDeg`) and the splays (`fingerSplayDeg`, `extendedSplayDeg`) among them. A personal profile is saved over its own file; with a preset in hand the button asks
 * for a name and makes a personal profile. In the site version the save keeps the profile for the session and downloads
 * it (`saveSkra`), and its words say so.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { SaveNameForm } from '@/components/common/SaveNameForm';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { showToast } from '@/components/common/Toast';
import { TONE_HOVER, TONE_HOVER_TEXT, TONE_TEXT } from '@/components/common/toneSteps';
import { hasSkra, loadSkra, skraNameOf } from '@/data/skraLoader';
import { isSkraPresetId } from '@/data/skraLoader.presets';
import { ActionButton } from '../edit/EditNudgeSection.actions';
import { NAME_MESSAGES, saveSkra, skraNameCheck, type SkraSaveOutcome } from '../ergonomics/HandMeasurementModal';

const SECTION_INFO =
  'Shows a purple dot over each finger\'s home key and over the primary thumb key. Move a dot with the gizmo or the DOF card to set where that finger rests; the column follows through the kinematics, turning about its knuckle for setback and lifting as one piece for height.';
const SAVE_INFO = __LYKILL_SITE__
  ? 'Keeps the fingertip offsets and the arc offsets, with the profile\'s measurements and the ergonomics settings as they stand, in the profile in hand for this browser session, and downloads the profile as its file; Load brings it back. With a preset in hand it asks for a name and makes a profile of your own.'
  : 'Writes the fingertip offsets and the arc offsets, with the profile\'s measurements and the ergonomics settings as they stand, into the profile in hand. With a preset in hand it asks for a name and makes a profile of your own; a profile of your own is saved over.';

/** The Save Offsets to Profile button, and the name form a preset in hand asks for. */
const SaveOffsets: React.FC = () => {
  const { skraId, skraFacts } = useKeyboardStore(useShallow((s) => ({ skraId: s.skraId, skraFacts: s.skraFacts })));
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<SkraSaveOutcome | null>(null);
  const isPreset = isSkraPresetId(skraId);

  const write = async (saveName: string, overwrite: boolean): Promise<void> => {
    setBusy(true);
    const description = !isPreset && hasSkra(skraId) ? loadSkra(skraId).description : null;
    const result = await saveSkra(saveName, skraFacts, description, overwrite);
    setBusy(false);
    setOutcome(result);
    if (result.ok) {
      showToast('saved', `Saved offsets to profile ${skraNameOf(result.skraId)}`);
      setNaming(false);
    }
  };

  const onAct = (): void => {
    setOutcome(null);
    if (isPreset) {
      setName('');
      setNaming(true);
      return;
    }
    void write(skraNameOf(skraId), true);
  };

  return (
    <>
      {naming ? (
        <SaveNameForm
          inputId="ergonomics-card-profile-name"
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
      ) : (
        <ActionButton
          label="Save Offsets to Profile" title="Save Offsets to Profile" text={SAVE_INFO} Icon={Save} iconClass={TONE_TEXT.amethyst}
          hoverClass={`${TONE_HOVER.amethyst} ${TONE_HOVER_TEXT.amethyst}`} onAct={onAct} disabled={busy}
        />
      )}
      {busy && <p className="text-xs text-wool font-mono font-semibold">[ SAVING ]</p>}
      {!busy && outcome && !outcome.ok && <p className="text-xs text-coral font-mono">[ FAIL ] {outcome.reason}</p>}
    </>
  );
};

export const FingertipsSection: React.FC = () => {
  const { tipOverlayShown, setTipOverlayShown } = useKeyboardStore(
    useShallow((s) => ({ tipOverlayShown: s.tipOverlayShown, setTipOverlayShown: s.setTipOverlayShown })),
  );
  return (
    <SliderCardSection
      title="Fingertips"
      info={SECTION_INFO}
      toggle={{ on: tipOverlayShown, onChange: setTipOverlayShown }}
      colorTheme="amethyst"
    >
      <SaveOffsets />
    </SliderCardSection>
  );
};
