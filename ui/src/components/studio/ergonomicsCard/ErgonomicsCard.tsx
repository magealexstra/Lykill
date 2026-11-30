/**
 * The Ergonomics card of the Edit menu: the hand's settings for the board in hand, in the ergonomics tone (amethyst), on
 * the shared slider card (`common/SliderCard`). Its header carries the title, the card's Reset and the switch that
 * shows or hides the card (hidden, it is its header alone). Its titled sections, in order:
 * - Profile: the profiles, Edit Profile, the Offsets switch (`ErgonomicsCard.profile.tsx`)
 * - Fingertips: the tip disparity overlay and Save Offsets to Profile (`ErgonomicsCard.fingertips.tsx`)
 * - Fingers: Height Disparity and Stagger Disparity (`ErgonomicsCard.fingers.tsx`)
 * - Columns: Spacing, Arc, Rise Mode, Extended Turn (`ErgonomicsCard.columns.tsx`), a welled board's
 * - Thumb: Thumb Cluster Tilt, on a well (`ErgonomicsCard.thumb.tsx`)
 * The Tenting card, the same card the Matrix tab's Board view shows and in the system cobalt, stands above it on a welled
 * board. Reset puts back what the board opens with under the profile in hand (`handKnobsFor`, the one rule a board open
 * reads): the gaps (the board's, else the profile's), the board's thumb cluster tilt, the profile's disparities, arcs
 * and splays, and the Disparity switch on. Each slider's mark is that same value, so Reset is greyed exactly when every
 * control stands at its mark. The tent, the profile and the fingertip offsets stay as they are. A profile saved under
 * the same name is read again (`subscribeSkras`).
 *
 * The card shows for a loaded board in the Welled mode, and for a loaded flat board while the hand poses it
 * (`flatHandPose`), where Fingers holds Stagger Disparity and there is no Thumb section; Reset writes only what
 * the level shows.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useSyncExternalStore } from 'react';
import { Hand } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { loadedBoardOf } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { handKnobsFor } from '@/stores/keyboardStore/keyboardStore.poseDefaults';
import { readSkrasVersion, subscribeSkras } from '@/data/skraLoader';
import type { KeyboardState } from '@/types/keyboardTypes';
import { isErgonomicMode } from '@/data/shapePresets';
import { SliderCard } from '@/components/common/SliderCard';
import { TentingCard } from '../keymatrix/customLevel/CustomLevel.tentingCard';
import { ProfileSection } from './ErgonomicsCard.profile';
import { FingertipsSection } from './ErgonomicsCard.fingertips';
import { FingersSection, fingersResetWrites } from './ErgonomicsCard.fingers';
import { ColumnsSection, columnsResetWrites } from './ErgonomicsCard.columns';
import { ThumbSection, thumbResetWrites } from './ErgonomicsCard.thumb';

const CARD_INFO =
  'The hand\'s settings for the board in hand: the profile it is posed for, where each fingertip rests, how much of the hand\'s height and setback the fingers keep, the columns\' spacing and arc, and the thumb. The switch shows or hides the card. Reset puts back what this board opens with under the profile in hand: the row and column gaps (the board\'s own, else the profile\'s), the board\'s thumb tilt, the profile\'s disparities, arcs and splays, and the Disparity switch on. Each slider\'s mark shows the value Reset returns it to. The tent, the profile and the fingertip offsets stay as they are. Tenting, above, is the board\'s own and also stands on the Matrix tab.';

/** Whether the store holds every write of `writes` already (the objects by their values). */
const holds = (state: KeyboardState, writes: Partial<KeyboardState>): boolean =>
  (Object.keys(writes) as (keyof KeyboardState)[]).every((key) => JSON.stringify(state[key]) === JSON.stringify(writes[key]));

export const ErgonomicsCard: React.FC = () => {
  const shown = useKeyboardStore((s) => s.ergonomicsCardShown);
  const setShown = useKeyboardStore((s) => s.setErgonomicsCardShown);
  const board = useBoardStore(loadedBoardOf);
  const skraId = useKeyboardStore((s) => s.skraId);
  const ergonomicMode = useKeyboardStore((s) => s.ergonomicMode);
  const flatHandPose = useKeyboardStore((s) => s.flatHandPose);
  const updateParams = useKeyboardStore((s) => s.updateParams);
  // A profile saved under the name in hand changes the values Reset reads: the card reads them again.
  useSyncExternalStore(subscribeSkras, readSkrasVersion);
  const welled = isErgonomicMode(ergonomicMode);
  const flat = !welled;
  // What the board opens with under the profile in hand: the Reset's writes and the sliders' marks alike.
  const resetTo = board === null ? null : handKnobsFor(board, { skraId });
  // The writes read the store: the thumb's tilt is written into the board's thumb set, its moves kept.
  const writesOf = (state: KeyboardState): Partial<KeyboardState> => (board === null || resetTo === null ? {} : {
    ...fingersResetWrites(flat, resetTo),
    ...(flat ? {} : columnsResetWrites(resetTo)),
    ...thumbResetWrites(state, board.id, flat, resetTo),
  });
  const atDeclared = useKeyboardStore((s) => holds(s, writesOf(s)));

  // The card reads the loaded board's file: while it loads there is nothing to show.
  if (resetTo === null || (flat && !flatHandPose)) return null;

  return (
    <>
      {welled && <TentingCard />}
      <SliderCard
        title="Ergonomics"
        icon={Hand}
        info={{ content: CARD_INFO }}
        colorTheme="amethyst"
        activate={{ on: shown, onChange: setShown, hides: true }}
        onReset={() => updateParams(writesOf(useKeyboardStore.getState()))}
        resetDisabled={atDeclared}
      >
        <ProfileSection />
        <FingertipsSection />
        <FingersSection flat={flat} resetTo={resetTo} />
        {welled && <ColumnsSection resetTo={resetTo} />}
        {welled && <ThumbSection resetTo={resetTo} />}
      </SliderCard>
    </>
  );
};
