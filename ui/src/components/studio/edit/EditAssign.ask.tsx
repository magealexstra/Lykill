/**
 * The Assign panel's standing line, at its top: on a board whose keys take their names from their cells, what a change
 * of a home key, a column or the primary thumb does. It stands whatever the assignment holds, complete or not, so no
 * act moves the panel's buttons under the pointer (an act that opens a gap would take a line that showed only on a
 * complete board away, and the group buttons below it would rise into the place the next click aims at). The act that
 * waits for a yes (what it renames and the gaps it opens, Go ahead or Cancel) and why the last act did not happen are
 * lines of the collisions bar, not of this panel.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { InfoPopover } from '@/components/common/InfoPopover';

const STANDING_LINE = 'Changing a home key, a column or the primary thumb renames keys; removing one opens a gap the bar shows.';

const STANDING_INFO = 'Every key is named by its cell: its hand, its column or thumb row, and its row from the home key or its key from the primary thumb. An edit that moves a home key, a column or the primary thumb, or puts a key into a row or a column, renames every key whose cell it changes, in the same step: its saved moves, keymap, part seats and selection follow it, and an undo gives the old names back. While the board is complete, an edit that renames keys or opens a gap says so in the collisions bar and waits for Go ahead. A change of the primary thumb never moves a thumb key: the cluster\'s offsets are solved again from the new anchor in the same step.';

interface AssignStandingLineProps {
  /** The board's keys take their names from their cells (a layout board; a PCB board keeps its designators). */
  renames: boolean;
}

export const AssignStandingLine: React.FC<AssignStandingLineProps> = ({ renames }) => {
  if (!renames) return null;
  return (
    <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-forest/60 border border-aurora/20 text-xs-plus font-mono">
      <span className="flex-1 text-wool">{STANDING_LINE}</span>
      <InfoPopover title="Names follow the cells" content={STANDING_INFO} />
    </div>
  );
};
