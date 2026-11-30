/**
 * WallsCutoutsCard -- the Walls tab's I/O Hardware Cutouts card, one card on the shared slider card
 * (`common/SliderCard`) with one titled section, Port & Switch Relief: one chip per part on a wall (an MCU, a TRRS, a
 * power switch, any part to come). A chip on cuts the wall for the part's band and sets the part in flush
 * (`mountToWall.sleeve.ts`, `mountToWall.setIn.ts`); off, the wall is left whole. The Reset turns every part's cut on,
 * as a part opens when it is added. The part's fit is set in the Edit menu, so the card has no Fine Tune.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Cable } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { partFitScopeOf } from '@/stores/keyboardStore/keyboardStore.partSeat';
import { partFlagOf } from '@/components/viewport/mountToWall/mountToWall.partFlags';
import { partNameOn, partOptionOf } from '@/data/wallPartKinds';
import { SliderCard } from '@/components/common/SliderCard';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { TONE_OPTION, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';

const CARD_INFO =
  'Each chip turns one part\'s set-in on and off, one chip per part on the board. With the chip on, the wall is cut for the band the part\'s mount carries at its end face, inset 0.2 mm so the mount overlaps the wall all round, and the mount is set in with its face flush with the wall\'s outside; its window or bore is in the mount itself, so nothing else is cut. With the chip off the wall is left whole and the part is not set in. The cut is made in the case that prints and in the finished case after a pause; on screen the part is drawn in place at once, and the collisions bar says when its cut cannot be made: no wall under the band, a wall lower than the band, or the band through the baseplate. A part on both halves cuts per half: with Left Half or Right Half selected a chip turns that half\'s cut alone, with Both Halves it turns both. The parts themselves are added in the part picker. Reset turns every chip on.';

export const WallsCutoutsCard: React.FC = () => {
  const parts = useKeyboardStore((s) => s.parts);
  const setPartCut = useKeyboardStore((s) => s.setPartCut);
  // Each chip shows and writes the selected half's cut (`partFitScopeOf`), as the Part fit card does its figures.
  const scopes = useKeyboardStore(useShallow((s) => s.parts.map((p) => partFitScopeOf(s, p.id))));

  const reset = (): void => {
    parts.forEach((part, i) => { if (!partFlagOf(part.cut, scopes[i])) setPartCut(part.id, true); });
  };

  // A board with no wall part has nothing to cut: the card is absent, not a sentence.
  if (parts.length === 0) return null;

  return (
    <SliderCard title="I/O Hardware Cutouts" icon={Cable} info={{ content: CARD_INFO }} colorTheme="glacier" onReset={reset}>
      <SliderCardSection title="Port & Switch Relief" colorTheme="glacier">
        <div className="grid grid-cols-3 gap-2">
          {parts.map((part, i) => {
            const cut = partFlagOf(part.cut, scopes[i]);
            return (
              <button
                key={part.id}
                type="button"
                role="switch"
                aria-checked={cut}
                onClick={() => setPartCut(part.id, !cut)}
                className={`p-2 rounded-lg text-left transition cursor-pointer bg-forest ${
                  cut ? `${TONE_SELECTED.glacier} ${TONE_TEXT.glacier} shadow-sm` : TONE_OPTION.glacier
                }`}
              >
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-xs font-semibold text-pastel">{partNameOn(parts, part.id, 'center')}</span>
                  <span className={`text-3xs border px-1 rounded ${cut ? 'border-glacier text-glacier' : 'border-glacier/20 text-wool/50'}`}>
                    {cut ? 'Active' : 'Off'}
                  </span>
                </div>
                <p className="text-3xs text-wool/70 font-sans">{partOptionOf(part)?.label ?? part.type}</p>
              </button>
            );
          })}
        </div>
      </SliderCardSection>
    </SliderCard>
  );
};
