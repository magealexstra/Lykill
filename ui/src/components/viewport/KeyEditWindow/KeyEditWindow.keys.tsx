/**
 * KeyEditWindow.keys -- the key edit window's body on keys: the picker's own controls (`PartPickerModal.keyPick.ts`),
 * scoped to the keys the window was opened on (`usePickerSelection` with `pinned`, never the live selection). The part
 * cards (every switch standard, and the rotary parts a key can take: on a PCB board whose file has encoder records those
 * are the PCB's, not a key's), the info panel's tiles (the part, its socket, the cap style, the cap size) as the picker
 * draws them (`InfoPanel`, `InfoStrip` on a phone), and Cancel and Apply. A tap selects, Apply writes what differs on
 * those keys, and under Both their twins (`withTwinIds` at the pick), in one undo step; the window stays open.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useBoardStore } from '@/stores/boardStore';
import { encoderRecordsOf, isPcbBoardFile } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { TONE_FRAME, TOOL_THEME } from '@/components/common/toneSteps';
import { PICKER_PARTS } from '../PartPickerModal/partPicker.parts';
import { describeSelection } from '../PartPickerModal/partPicker.info';
import { usePickerSelection } from '../PartPickerModal/partPicker.selection';
import { useKeyPick, useKeyTap } from '../PartPickerModal/PartPickerModal.keyPick';
import { ACTION_CLASS, CANCEL_CLASS, GRID_CLASS, PickerCard } from '../PartPickerModal/PartPickerModal.cards';
import { InfoPanel, InfoStrip } from '../PartPickerModal/PartPickerModal.info';

const FRAME_BORDER = TONE_FRAME[TOOL_THEME.frame];

export const KeyEditKeys: React.FC<{ keys: readonly string[]; onClose: () => void }> = ({ keys, onClose }) => {
  const tap = useKeyTap();
  const selection = usePickerSelection(tap.part, keys);
  const pick = useKeyPick(tap, selection);
  const board = useBoardStore((s) => s.activeBoard);
  const records = isPcbBoardFile(board) && encoderRecordsOf(board).length > 0;
  const parts = PICKER_PARTS.filter((p) => p.kind === 'switch' || !records);
  const info = pick.infoPart ? describeSelection(pick.infoPart, pick.infoSocket, selection.mode, selection.board, pick.cap.sizeName) : null;
  const heading = pick.chosenPart ? 'Selected' : keys.length === 1 ? 'The key holds' : 'The keys hold';
  const apply = (): void => {
    if (pick.differs) selection.pick(pick.pickOf());
  };

  return (
    <>
      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-3.5">
          <div className={`bg-forest/60 border ${FRAME_BORDER.group} rounded-lg p-3 ${GRID_CLASS}`}>
            {parts.map((p) => {
              const card = pick.cardOf(p);
              return (
                <PickerCard
                  key={p.id}
                  name={p.name}
                  thumbPath={p.thumbPath}
                  selected={card.selected}
                  current={card.current}
                  reason={card.reason}
                  onPick={card.onPick}
                />
              );
            })}
          </div>
        </div>
        <InfoPanel info={info} heading={heading} slot={pick.socketSlot} capSlots={pick.capSlots} spacing={null} sizes={null} />
      </div>
      <InfoStrip info={info} heading={heading} slot={pick.socketSlot} capSlots={pick.capSlots} spacing={null} sizes={null} />
      <div className={`shrink-0 border-t ${FRAME_BORDER.card} p-3.5 flex items-stretch gap-2`}>
        <button type="button" onClick={onClose} title="Close without changing anything" className={CANCEL_CLASS}>Cancel</button>
        <button
          type="button"
          disabled={!pick.differs}
          onClick={apply}
          title={pick.differs ? 'Apply the changes to these keys' : 'Apply: the keys already hold this'}
          className={ACTION_CLASS}
        >
          Apply
        </button>
      </div>
    </>
  );
};
