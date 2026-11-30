/**
 * The Assign panel's group buttons, in three cards by what they assign: Finger columns and Thumb (the hand's own
 * parts, amethyst, fitting the Hand card) and Home Keys (the home row is the datum, cobalt: the home keys, the primary
 * thumb that is the thumb's resting key, and "neither"). Per hand, one button per finger column and thumb row. Click one
 * to arm it, then click switches in the viewport. The card and button styles are the panel's, shared by its other cards.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import type { LykillHandAssignment } from '@/types/lykillBoard';
import type { AssignGroup } from './EditAssign.work';
import type { AssignThumbRow } from './EditAssign.labels';
import {
  columnFingerOf, extendedColumnN, extendedColumnOf, extendedFingerOf, type AnatomicalColumnType,
} from '@/types/keyboardTypes.anatomicalColumn';
import { TONE_BORDER, TONE_HOVER, TONE_OPTION, TONE_SELECTED, TONE_TEXT, type StepTone } from '@/components/common/toneSteps';

/** The panel's tones by the map: the Hand card, the finger columns and the thumb rows are ergonomics (amethyst); the home
 * keys are the home row's datum (cobalt); the checklist is the user's to-do on their own edits
 * (aurora). */
export type AssignTone = 'aurora' | 'amethyst' | 'cobalt';

/** The cards' frames, one per tone (the class names written out so the stylesheet keeps them). */
export const ASSIGN_CARDS: Record<AssignTone, string> = {
  aurora: 'p-3.5 rounded-lg bg-forest-surface/80 border border-aurora/25 shadow-sm space-y-3',
  amethyst: 'p-3.5 rounded-lg bg-forest-surface/80 border border-amethyst/25 shadow-sm space-y-3',
  cobalt: 'p-3.5 rounded-lg bg-forest-surface/80 border border-cobalt/25 shadow-sm space-y-3',
};
export const ASSIGN_BUTTON_BASE = 'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-forest text-xs font-mono transition';

/** The panel's button steps in a tone: `rest` a lone button (add, reset, mirror, move) resting and hover, `option` an
 * option of a group (a column, a hand) that is not chosen, `armed` the chosen option. */
const assignButtonsOf = (tone: StepTone): { rest: string; option: string; armed: string } => ({
  rest: `${TONE_BORDER[tone]} ${TONE_HOVER[tone]} text-wool hover:text-pastel`,
  option: TONE_OPTION[tone],
  armed: `${TONE_SELECTED[tone]} ${TONE_TEXT[tone]} font-bold shadow-sm`,
});
export const ASSIGN_BUTTONS: Record<AssignTone, { rest: string; option: string; armed: string }> = {
  aurora: assignButtonsOf('aurora'),
  amethyst: assignButtonsOf('amethyst'),
  cobalt: assignButtonsOf('cobalt'),
};

/** Extended columns offered by default on each side of the four fingers: extended pinky 1 and extended pointer 1. */
const DEFAULT_EXTENDED = 1;

/** The extended column's number on `side` (`xpi` is 1, `xpi1` is 2), or 0 for any other column. */
function extendedNumber(column: AnatomicalColumnType, side: 'pinky' | 'pointer'): number {
  return extendedFingerOf(column) === side ? extendedColumnN(column) : 0;
}

/**
 * The columns shown, in hand order from the furthest extended pinky to the furthest extended pointer: extended
 * pinky `pinkyCount` down to 1, the four fingers, extended pointer 1 up to `pointerCount`. A column that holds
 * keys is always shown, however few were asked for.
 */
function visibleColumns(
  present: readonly AnatomicalColumnType[], pinkyAsked: number, pointerAsked: number,
): { columns: AnatomicalColumnType[]; pinkyCount: number; pointerCount: number } {
  const pinkyCount = Math.max(pinkyAsked, ...present.map((c) => extendedNumber(c, 'pinky')));
  const pointerCount = Math.max(pointerAsked, ...present.map((c) => extendedNumber(c, 'pointer')));
  const columns: AnatomicalColumnType[] = [];
  for (let n = pinkyCount; n >= 1; n--) columns.push(extendedColumnOf('pinky', n));
  columns.push('pi', 'ri', 'mi', 'po');
  for (let n = 1; n <= pointerCount; n++) columns.push(extendedColumnOf('pointer', n));
  return { columns, pinkyCount, pointerCount };
}

/** A column's button label: its finger, and an extended column's number from its finger's (`xpi` "Extended pinky 1"). */
function columnLabel(column: AnatomicalColumnType): string {
  const finger = columnFingerOf(column);
  const n = extendedColumnN(column);
  return n > 0 ? `Extended ${finger} ${n}` : finger.charAt(0).toUpperCase() + finger.slice(1);
}

function sameGroup(a: AssignGroup | null, b: AssignGroup): boolean {
  if (!a || a.kind !== b.kind) return false;
  if (a.kind === 'column' && b.kind === 'column') return a.column === b.column;
  if (a.kind === 'thumbRow' && b.kind === 'thumbRow') return a.row === b.row;
  return true;
}

interface GroupButtonProps {
  tone: AssignTone;
  label: string;
  count?: number | string;
  group: AssignGroup;
  armed: AssignGroup | null;
  onArm: (group: AssignGroup | null) => void;
}

const GroupButton: React.FC<GroupButtonProps> = ({ tone, label, count, group, armed, onArm }) => {
  const isArmed = sameGroup(armed, group);
  return (
    <button
      type="button"
      aria-pressed={isArmed}
      onClick={() => onArm(isArmed ? null : group)}
      className={`${ASSIGN_BUTTON_BASE} ${isArmed ? ASSIGN_BUTTONS[tone].armed : ASSIGN_BUTTONS[tone].option}`}
    >
      <span className="truncate">{label}</span>
      {count !== undefined && <span className="shrink-0 text-2xs">{count}</span>}
    </button>
  );
};

const CardHeader: React.FC<{ title: string; info: string }> = ({ title, info }) => (
  <div className="flex items-center justify-between">
    <span className="text-xs-plus font-semibold uppercase tracking-wide text-pastel">{title}</span>
    <InfoPopover title={title} content={info} />
  </div>
);

interface AssignGroupsProps {
  hand: LykillHandAssignment;
  /** The hand's thumb rows from the user, each with its line from the primary thumb's (`assignTableOf`). */
  thumbRows: readonly AssignThumbRow[];
  armed: AssignGroup | null;
  onArm: (group: AssignGroup | null) => void;
  onAddThumbRow: () => void;
}

export const AssignGroups: React.FC<AssignGroupsProps> = ({ hand, thumbRows, armed, onArm, onAddThumbRow }) => {
  const [asked, setAsked] = useState({ pinky: DEFAULT_EXTENDED, pointer: DEFAULT_EXTENDED });
  // A column that holds switches (one an add opened, too) is shown; an emptied extended slot shows only when asked
  // for or inside a shown one. The four fingers' slots are always shown.
  const present = (Object.keys(hand.columns) as AnatomicalColumnType[]).filter((column) => (hand.columns[column]?.length ?? 0) > 0);
  const { columns, pinkyCount, pointerCount } = visibleColumns(present, asked.pinky, asked.pointer);
  return (
    <>
      <div className={ASSIGN_CARDS.amethyst}>
        <CardHeader
          title="Finger columns"
          info="Click a column to arm it, then click one switch of that column in the viewport: the unassigned switches in line above and below it join the column with it. On a split board, start with the pointer: with no other finger column filled, its column names the rest by their count out from it (toward the thumb, extended pointer 1, 2 and on; away from it, middle, ring, pinky, then extended pinky 1, 2 and on). A click on a switch already in the armed column takes it out of the column, which deletes it from the board: it leaves the viewport and the plate, and its name, cell and column stay, so no key moves or is renamed; the plus into its cell, or undo, brings it back. To move a switch to another group, arm that group and click it. The other hand follows: the switches that mirror them join, or leave, the same column there. A switch can be in one group only. Extended pinky 1 and extended pointer 1 are offered; the add buttons reveal the next extended column on that side (2, then 3, and so on). A column that holds switches is always shown. A key added in the viewport joins a group on its own: above or below a finger key, its column; beside it, the next column that way (an empty finger column is filled, past the outermost column the next extended one opens); beside a thumb key, its row; above or below, the row beyond it or nearer the user (past the last row, a new row). A key added takes its name from its place in the table. Deleting every key of a column leaves the column empty, still that finger's."
        />
        <div className="grid grid-cols-2 gap-2">
          {columns.map((column) => (
            <GroupButton
              tone="amethyst"
              key={column}
              label={columnLabel(column)}
              count={hand.columns[column]?.length ?? 0}
              group={{ kind: 'column', column }}
              armed={armed}
              onArm={onArm}
            />
          ))}
          <button
            type="button"
            onClick={() => setAsked({ ...asked, pinky: pinkyCount + 1 })}
            className={`${ASSIGN_BUTTON_BASE} ${ASSIGN_BUTTONS.amethyst.rest}`}
          >
            <span className="truncate">Add pinky-side column</span>
            <Plus className="w-3.5 h-3.5 text-amethyst shrink-0" />
          </button>
          <button
            type="button"
            onClick={() => setAsked({ ...asked, pointer: pointerCount + 1 })}
            className={`${ASSIGN_BUTTON_BASE} ${ASSIGN_BUTTONS.amethyst.rest}`}
          >
            <span className="truncate">Add pointer-side column</span>
            <Plus className="w-3.5 h-3.5 text-amethyst shrink-0" />
          </button>
        </div>
      </div>

      <div className={ASSIGN_CARDS.amethyst}>
        <CardHeader
          title="Thumb"
          info="Click a thumb row to arm it, then click its switches in the order they lie along the row. The rows are named from the primary thumb's row and shown from the user: pri is the primary thumb's row, pri+1 the row beyond it (further from the user), pri-1 the row nearer the user. A row with no key yet, or the rows of a hand with no primary thumb, show as a new row. The primary thumb is one switch of the thumb rows; it is set under Home keys, as the thumb's resting key. A click on a switch already in the armed row takes it out, which deletes it from the board as a column's does: its name, cell and row stay. The other hand follows: the mirrored switch joins or leaves the same thumb row there."
        />
        <div className="grid grid-cols-2 gap-2">
          {thumbRows.map(({ index, line }) => (
            <GroupButton
              tone="amethyst"
              key={index}
              label={line ? `Thumb row ${line}` : 'Thumb row (new)'}
              count={hand.thumbRows[index].length}
              group={{ kind: 'thumbRow', row: index }}
              armed={armed}
              onArm={onArm}
            />
          ))}
          <button
            type="button"
            onClick={onAddThumbRow}
            className={`${ASSIGN_BUTTON_BASE} ${ASSIGN_BUTTONS.amethyst.rest}`}
          >
            <span className="truncate">Add thumb row</span>
            <Plus className="w-3.5 h-3.5 text-amethyst shrink-0" />
          </button>
        </div>
      </div>

      <div className={ASSIGN_CARDS.cobalt}>
        <CardHeader
          title="Home keys and other"
          info="Home keys: on a split board the home row sets itself once the four fingers hold switches: the second row from the bottom of the rows they all share, shown as home. With no finger column filled, the first click with Home keys armed names the primary pointer: the switch's column goes in as the pointer's, the other columns follow from it on a split board, and the switch is the pointer's home key. On a one-body board, arm it and click the pointer column's home key; each column with no home key yet takes one by row count, the same number of rows down from its column's top. A home key already set stays: moving a column's home key moves that column's alone and renames its keys only. A click on the pointer's own home key takes the hand's finger columns and home keys out together, to start the fingers again; its thumbs stay. A key taken out never has another chosen in its place. A home key set or taken out on one hand is set or taken out on the other hand's mirrored switch too. Click another switch of a column to make that one its home key; click the home key itself to take it out. The pointer column's home key is the home row's primary key and shows in the same colour as the primary thumb. Primary thumb: arm it, then click the thumb's resting key, one switch of the thumb rows. The other hand follows: the mirrored switch takes or loses the primary thumb. Neither: switches that are neither matrix nor thumb; a click on one already in Neither takes it out, which deletes it from the board as a column's does."
        />
        <div className="grid grid-cols-2 gap-2">
          <GroupButton
            tone="cobalt"
            label="Home keys"
            count={Object.keys(hand.homeKeys).length}
            group={{ kind: 'home' }}
            armed={armed}
            onArm={onArm}
          />
          <GroupButton
            tone="cobalt"
            label="Primary thumb"
            count={hand.primaryThumb ?? '-'}
            group={{ kind: 'primary' }}
            armed={armed}
            onArm={onArm}
          />
          <GroupButton
            tone="cobalt"
            label="Neither"
            count={hand.neither.length}
            group={{ kind: 'neither' }}
            armed={armed}
            onArm={onArm}
          />
        </div>
      </div>
    </>
  );
};
