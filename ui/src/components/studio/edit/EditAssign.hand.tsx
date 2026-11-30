/**
 * The Assign panel's Hand card: the hand the group buttons act on, the count of switches assigned, Move to the other
 * hand on a one-body board, Reset to pre-fill and Mirror to the other hand. The selected key shows its id and its name
 * from the table (`assignTableOf`: `R_ri_+1`, `R_pri_0`, `R_ne_0`), "unassigned" for a key in no group, and says so
 * for a thumb key the table cannot name (its hand has no primary thumb). What
 * `children` holds sits at the card's foot.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { ArrowLeftRight, FlipHorizontal, RotateCcw } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { useAssignStore } from '@/stores/assignStore';
import {
  assignMirrorToOtherHand, assignMoveHandToOtherHand, assignResetToFile, useAssignWork,
} from '@/stores/assignStore.edits';
import type { LykillBoard, LykillHand } from '@/types/lykillBoard';
import { ASSIGN_HANDS, countAssigned, isHandEmpty, isKeyAssigned, isOneBody } from './EditAssign.work';
import { ASSIGN_BUTTON_BASE, ASSIGN_BUTTONS, ASSIGN_CARDS } from './EditAssign.groups';
import { TONE_DISABLED } from '@/components/common/toneSteps';
import { useKeyboardStore } from '@/stores/keyboardStore';

// The hand is ergonomics: the whole card wears amethyst.
const HAND = ASSIGN_BUTTONS.amethyst;

const HAND_INFO = 'The hand the group buttons below act on. A one-body board still has two hands in its one body: choose the hand, then click its switches. On a board with two bodies a click on a switch of the other body moves to that hand. The count is the switches assigned so far. Reset starts the board again from its pre-fill: its saved assignment, else every switch unassigned. Mirror to the other hand fills the other hand from this one, matching each switch to the one nearest its mirrored flat position (about the midline between two bodies, or the body\'s own centre line on a one-body board); correct the exceptions by hand.';

interface AssignHandCardProps {
  board: LykillBoard;
  /** Every named key's name by id (`assignTableOf`). */
  names: ReadonlyMap<string, string>;
  children?: React.ReactNode;
}

export const AssignHandCard: React.FC<AssignHandCardProps> = ({ board, names, children }) => {
  const hand = useAssignStore((s) => s.hand);
  const work = useAssignWork();
  const setHand = useAssignStore((s) => s.setHand);
  const selectedKeyId = useKeyboardStore((s) => s.selectedKeyId);
  const other: LykillHand = hand === 'left' ? 'right' : 'left';
  const moveBlocked = !isHandEmpty(work[other])
    ? `the ${other} hand already has keys; clear them first.`
    : isHandEmpty(work[hand]) ? `the ${hand} hand has no keys to move.` : null;
  return (
    <div className={ASSIGN_CARDS.amethyst}>
      <div className="flex items-center justify-between">
        <span className="text-xs-plus font-semibold uppercase tracking-wide text-pastel">Hand</span>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-2xs text-wool">{countAssigned(work, board)} / {board.switches.length}</span>
          <InfoPopover title="Hand" content={HAND_INFO} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {ASSIGN_HANDS.map((name: LykillHand) => (
          <button
            key={name}
            type="button"
            aria-pressed={hand === name}
            onClick={() => setHand(name)}
            className={`${ASSIGN_BUTTON_BASE} justify-center ${hand === name ? HAND.armed : HAND.option}`}
          >
            {name === 'left' ? 'Left hand' : 'Right hand'}
          </button>
        ))}
      </div>
      {selectedKeyId && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-forest/60 border border-amethyst/20 text-xs-plus font-mono">
          <span className="truncate text-wool">{selectedKeyId}</span>
          <span className="shrink-0 font-bold text-pastel">{names.get(selectedKeyId) ?? (ASSIGN_HANDS.some((name) => isKeyAssigned(work[name], selectedKeyId)) ? 'no name: no primary thumb' : 'unassigned')}</span>
        </div>
      )}
      {isOneBody(board) && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={moveBlocked !== null}
            onClick={assignMoveHandToOtherHand}
            className={`${ASSIGN_BUTTON_BASE} flex-1 ${TONE_DISABLED} ${HAND.rest}`}
          >
            <span>{`Move to the ${other} hand`}</span>
            <ArrowLeftRight className="w-3.5 h-3.5 text-amethyst shrink-0" />
          </button>
          <InfoPopover
            title="Move to the other hand"
            content={`${moveBlocked ? `Not available now: ${moveBlocked} ` : ''}A one-body board has two hands in one body. This moves everything assigned to this hand (columns, home keys, thumb rows, thumbs, the primary thumb and the keys marked neither) to the other hand, leaving this hand empty. It is available only while the other hand has no keys.`}
          />
        </div>
      )}
      <button type="button" onClick={assignResetToFile} className={`${ASSIGN_BUTTON_BASE} ${HAND.rest} w-full`}>
        <span>Reset to pre-fill</span>
        <RotateCcw className="w-3.5 h-3.5 text-amethyst shrink-0" />
      </button>
      <button type="button" onClick={assignMirrorToOtherHand} className={`${ASSIGN_BUTTON_BASE} ${HAND.rest} w-full`}>
        <span>{hand === 'left' ? 'Mirror to the right hand' : 'Mirror to the left hand'}</span>
        <FlipHorizontal className="w-3.5 h-3.5 text-amethyst shrink-0" />
      </button>
      {children}
    </div>
  );
};
