/**
 * The Hand Profile card of the Ergonomics page, on the shared slider card (`common/SliderCard`): the hand the board is
 * posed for.
 * - Every profile (`skraLoader.ts`) as the card's selector: the three presets (Small, Medium, Large), then each
 *   personal profile (saved, or loaded this session) by the name its file carries. A pick is one action whichever it is
 *   (`pickSkra`): the profile's facts and its preferences; a pick of another hand swaps the open board's working copies
 *   to that hand's (`keyboardStore.handSetCopies.ts`). The profile in hand's size line and description show under
 *   the selector, and a personal file that fails the loader's check is named there.
 * - Measurements: opens the hand measurement window (`HandMeasurementModal`), which makes and edits a profile.
 * - Board Defaults: the pose knobs and the welled moves back at the board file's.
 * A pick has nothing to reset, so the card draws no Reset.
 * `HandSizePresetButtons` is the same pick as a button grid, which the Flat level's Hand Pose card draws.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { differsFromBoardDefaults } from '@/stores/keyboardStore/keyboardStore.poseDefaults';
import {
  hasSkra, invalidSkraFiles, listSkras, loadSkra, readSkrasVersion, skraNameOf, subscribeSkras, type SkraListing,
} from '@/data/skraLoader';
import type { SkraFacts } from '@/types/lykillSkra';
import { Hand, CheckCircle2, Ruler, RotateCcw } from 'lucide-react';
import { SliderCard } from '@/components/common/SliderCard';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { HandMeasurementModal } from './HandMeasurementModal';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_OPTION, TONE_SELECTED } from '@/components/common/toneSteps';

/** The profiles, re-read whenever one is saved. */
export const useSkraListings = (): SkraListing[] => {
  useSyncExternalStore(subscribeSkras, readSkrasVersion);
  return listSkras();
};

// The size line is read off a profile's facts, never typed here.
const sizeLine = (facts: SkraFacts): string => {
  const mm = (value: number | undefined): string => (value === undefined ? '--' : `${+value.toFixed(1)}mm`);
  return `${mm(facts.handLengthMm?.value)} Length | ${mm(facts.palmWidthMm?.value)} Palm`;
};

/** Every profile as a button grid; the Ergonomics page and the Flat level's Hand Pose card both draw the same pick. */
export const HandSizePresetButtons: React.FC = () => {
  const { skraId, pickSkra } = useKeyboardStore(useShallow((s) => ({ skraId: s.skraId, pickSkra: s.pickSkra })));
  const listings = useSkraListings();
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {listings.map((listing) => {
        const isSelected = skraId === listing.id;
        return (
          <button
            key={listing.id}
            type="button"
            onClick={() => pickSkra(listing.id)}
            className={`p-3 rounded-lg text-left transition flex flex-col justify-between ${
              isSelected
                ? `bg-forest ${TONE_SELECTED.amethyst} text-amethyst font-semibold shadow-sm`
                : `bg-forest ${TONE_OPTION.amethyst}`
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <span className={`font-mono text-xs font-bold ${isSelected ? 'text-amethyst' : 'text-pastel'}`}>
                {listing.name}
              </span>
              {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-amethyst" />}
            </div>
            <span className="text-2xs text-wool/80 font-mono mt-1">
              {sizeLine(loadSkra(listing.id).facts)}
            </span>
          </button>
        );
      })}
    </div>
  );
};

const CARD_INFO =
  'The hand the board is posed for, as a profile. Small, Medium and Large are three measured hands; every profile you ' + (__LYKILL_SITE__ ? 'keep or load' : 'save or load') + ' is listed by its name. A pick applies the profile\'s measurements and the settings it holds (the extended columns\' mode, Row Gap, Column Gap, the Height and Stagger Disparity); a setting the profile does not hold stays as it is.';
const INTAKE_INFO =
  'Opens the hand measurement window for the profile in hand: quick-build sliders for the hand and finger lengths, or a guided caliper-measurement form covering the whole hand, all four fingers, the thumb and (optionally) the resting position. '
  + (__LYKILL_SITE__
    ? 'Save and Download keeps the profile in this browser for the session and downloads it as its file, which Load brings back; with a preset in hand it asks for a name and makes a new profile of your own.'
    : 'Save writes the profile; with a preset in hand it asks for a name and makes a new profile of your own.');
const BOARD_DEFAULTS_INFO =
  'Returns the board to the pose its file holds: the hand it opens under, Tenting, the extended columns\' mode, Row Gap and Column Gap go back to the board\'s pose defaults, and the board\'s welled moves under that hand (the finger moves and the thumb moves) go back to the ones saved in its file. One undo step; going back to the board\'s hand is a change of hand, which clears the undo history (your edits under the other hand are kept with it). Off while nothing differs from the file.';

const ACTION_BUTTON = `w-full flex items-center justify-between gap-2 p-2.5 px-3 rounded-lg bg-forest ${TONE_BORDER.amethyst} ${TONE_HOVER.amethyst} ${TONE_DISABLED} text-wool hover:text-pastel transition shadow-sm text-left`;

export const HandPresetsSection: React.FC = () => {
  const { skraId, skraFacts, pickSkra } = useKeyboardStore(
    useShallow((s) => ({ skraId: s.skraId, skraFacts: s.skraFacts, pickSkra: s.pickSkra })),
  );
  const listings = useSkraListings();
  const [isMeasurementModalOpen, setIsMeasurementModalOpen] = useState(false);
  // Reset to Board Defaults is on while the pose knobs or the welled moves differ from the file's.
  const resetToBoardDefaults = useKeyboardStore((s) => s.resetToBoardDefaults);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const activeBoardId = useBoardStore((s) => s.activeBoardId);
  // The comparison reads these fields only, so it runs when one of them changes, not on every store write.
  const poseInputs = useKeyboardStore(
    useShallow((s) => ({
      skraId: s.skraId,
      ergonomicsTentingDeg: s.ergonomicsTentingDeg,
      ergonomicsTiltDeg: s.ergonomicsTiltDeg,
      rowGapMm: s.rowGapMm,
      columnGapMm: s.columnGapMm,
      heightDisparityScale: s.heightDisparityScale,
      staggerDisparityScale: s.staggerDisparityScale,
      fingerArcOffsetDeg: s.fingerArcOffsetDeg,
      fingerSplayDeg: s.fingerSplayDeg,
      extendedSplayDeg: s.extendedSplayDeg,
      keyOverrides: s.keyOverrides,
      boardCurvedAdjustments: s.boardCurvedAdjustments,
      boardHandPoseMoves: s.boardHandPoseMoves,
      thumbSwitchDeltas: s.thumbSwitchDeltas,
      boardThumbMoves: s.boardThumbMoves,
    })),
  );
  const differsFromFile = useMemo(
    () => differsFromBoardDefaults(poseInputs, activeBoard && activeBoard.id === activeBoardId ? activeBoard : null),
    [poseInputs, activeBoard, activeBoardId],
  );

  const description = hasSkra(skraId) ? loadSkra(skraId).description : null;
  const invalid = invalidSkraFiles();

  return (
    <SliderCard
      title="Hand Profile"
      icon={Hand}
      info={{ content: CARD_INFO }}
      colorTheme="amethyst"
      selector={{
        options: listings.map((listing) => ({ id: listing.id, label: listing.name })),
        activeId: skraId,
        onSelect: pickSkra,
      }}
      lead={
        <div className="p-2.5 rounded bg-forest/60 border border-amethyst/15 text-xs text-wool space-y-1">
          <div className="text-xs font-semibold text-pastel">
            {skraNameOf(skraId)}
            <span className="font-normal text-wool/80"> -- {sizeLine(skraFacts)}</span>
          </div>
          {description && <p className="text-xs text-wool leading-relaxed">{description}</p>}
          {invalid.map((file) => (
            <p key={file.id} className="text-xs text-coral font-mono leading-snug">[ FAIL ] {file.reason}</p>
          ))}
        </div>
      }
    >
      <SliderCardSection title="Measurements" info={INTAKE_INFO} colorTheme="amethyst">
        <button type="button" onClick={() => setIsMeasurementModalOpen(true)} className={ACTION_BUTTON}>
          <span className="flex items-center gap-2">
            <Ruler className="w-4 h-4 text-amethyst" />
            <span className="font-mono font-bold text-xs text-pastel">Enter Your Measurements</span>
          </span>
        </button>
      </SliderCardSection>

      {isMeasurementModalOpen && <HandMeasurementModal onClose={() => setIsMeasurementModalOpen(false)} />}

      <SliderCardSection title="Board Defaults" info={BOARD_DEFAULTS_INFO} colorTheme="amethyst">
        <button
          type="button"
          disabled={!differsFromFile}
          onClick={resetToBoardDefaults}
          title={differsFromFile ? 'Return the pose to the board file\'s' : 'The pose already matches the board file'}
          className={ACTION_BUTTON}
        >
          <span className="font-mono font-bold text-xs text-pastel">Reset to Board Defaults</span>
          <RotateCcw className="w-4 h-4 text-amethyst shrink-0" />
        </button>
      </SliderCardSection>

    </SliderCard>
  );
};
