/**
 * The Profile section of the Ergonomics card: the profile the board is posed for, picked from every profile the
 * Ergonomics page lists (the presets, then each personal profile by name; the pick is `pickSkra`), Edit Profile, which
 * opens the hand measurement window that makes and edits a profile, and the Offsets switch (`offsetsEnabled`): off, the
 * profile's preferences (the tip offsets and the ergonomics settings) stand aside and the pose reads the bare
 * measurements.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { Ruler } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { TONE_HOVER, TONE_HOVER_TEXT, TONE_OPTION, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';
import { ActionButton } from '../edit/EditNudgeSection.actions';
import { useSkraListings } from '../ergonomics/HandPresetsSection';
import { HandMeasurementModal } from '../ergonomics/HandMeasurementModal';

const PROFILE_INFO =
  'The hand the board is posed for. Small, Medium and Large are three measured hands; every profile you ' + (__LYKILL_SITE__ ? 'keep or load' : 'save') + ' is listed by its name. A pick applies the profile\'s measurements and the settings it holds. Edit Profile opens the measurement window for the profile in hand.';
const EDIT_PROFILE_INFO =
  'Opens the hand measurement window for the profile in hand: quick-build sliders for the hand and finger lengths, or a guided caliper-measurement form covering the whole hand, all four fingers, the thumb and (optionally) the resting position. '
  + (__LYKILL_SITE__
    ? 'Save and Download keeps the profile in this browser for the session and downloads it as its file, which Load brings back; with a preset in hand it asks for a name and makes a new profile of your own.'
    : 'Save writes the profile; with a preset in hand it asks for a name and makes a new profile of your own.');
const OFFSETS_INFO =
  'Whether the profile\'s preferences act on the facts: the fingertip offsets and the ergonomics settings. Off, the board is posed from the bare measurements, so a profile with offsets made for one use can build a board for another.';

export const ProfileSection: React.FC = () => {
  const { skraId, pickSkra, offsetsEnabled, setOffsetsEnabled } = useKeyboardStore(
    useShallow((s) => ({ skraId: s.skraId, pickSkra: s.pickSkra, offsetsEnabled: s.offsetsEnabled, setOffsetsEnabled: s.setOffsetsEnabled })),
  );
  const listings = useSkraListings();
  const [measuring, setMeasuring] = useState(false);

  return (
    <SliderCardSection title="Profile" info={PROFILE_INFO} colorTheme="amethyst">
      <div role="radiogroup" aria-label="Profile" className="flex flex-wrap items-stretch gap-1">
        {listings.map((listing) => {
          const chosen = listing.id === skraId;
          return (
            <button
              key={listing.id}
              type="button"
              role="radio"
              aria-checked={chosen}
              onClick={() => pickSkra(listing.id)}
              className={`flex-1 px-2.5 py-1.5 rounded bg-forest text-xs font-mono transition cursor-pointer truncate ${
                chosen ? `${TONE_SELECTED.amethyst} ${TONE_TEXT.amethyst} font-bold shadow-sm` : TONE_OPTION.amethyst
              }`}
            >
              {listing.name}
            </button>
          );
        })}
      </div>
      <ActionButton
        label="Edit Profile" title="Edit Profile" text={EDIT_PROFILE_INFO} Icon={Ruler} iconClass={TONE_TEXT.amethyst}
        hoverClass={`${TONE_HOVER.amethyst} ${TONE_HOVER_TEXT.amethyst}`} onAct={() => setMeasuring(true)}
      />
      {measuring && <HandMeasurementModal onClose={() => setMeasuring(false)} />}
      <SliderCardSection
        title="Offsets"
        info={OFFSETS_INFO}
        toggle={{ on: offsetsEnabled, onChange: setOffsetsEnabled }}
        colorTheme="amethyst"
      />
    </SliderCardSection>
  );
};
