/**
 * The Assign panel, a leaf of the Edit menu: the Edit menu's Homing button shows it in the menu's place while the store's
 * `assignOpen` is set, and the "edit" crumb of the breadcrumb at its top goes back to the menu. It assigns the switches of the board open in the studio to fingers: the Hand card chooses the
 * hand, mirrors it to the other hand and resets it; the group buttons (finger columns, thumb rows, primary thumb, home
 * keys, neither) arm a group, and a click on a switch in the viewport puts it in the armed group; the checklist is the
 * loader's assignment rules and the welled and thumb-swap needs, live, on the board as shown (its added keys in, its
 * deleted keys out), as a to-do list that never holds a save. At its top the standing line (`EditAssign.ask.tsx`): what
 * renames keys, shown whatever the assignment holds so no act moves the buttons below it (the act waiting for a yes and
 * why the last act did not happen are lines of the collisions bar). The assignment is
 * the board's edit in the keyboard store (`assignmentEditsByBoard`: an undo step per click, Reset Board and Reset to
 * pre-fill drop it), which the poses read live; the assign store holds the panel's state, open while this panel is
 * mounted; the header's save writes the assignment (`boardSave.work.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo } from 'react';
import { Info } from 'lucide-react';
import { OverlayCloseButton } from '@/components/common/OverlayCloseButton';
import { InfoPopover } from '@/components/common/InfoPopover';
import { MatrixBreadcrumb } from '../keymatrix/KeyMatrixTab.breadcrumb';
import { useAssignStore } from '@/stores/assignStore';
import { assignAddThumbRow } from '@/stores/assignStore.edits';
import { assignmentWorkOf } from '@/stores/keyboardStore/keyboardStore.assignmentEdits';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { withOffPcbSwitches } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { isPcbTierBoard } from '@/data/boardLoader';
import { AssignStandingLine } from './EditAssign.ask';
import { runAssignChecks } from './EditAssign.checks';
import { assignTableOf } from './EditAssign.labels';
import { AssignChecksCard } from './EditAssign.checksList';
import { AssignGroups } from './EditAssign.groups';
import { AssignHandCard } from './EditAssign.hand';
import { handOfWork } from './EditAssign.work';

const ASSIGN_INFO_REPOSITORY = 'Say which switches of the open board belong to which finger column, which are thumb keys and which are home keys. Choose the hand, arm a group, then click switches in the viewport; with nothing armed a click selects as usual. The Edit menu\'s Homing button opens this panel alone, and it closes by its X or the edit crumb at its top; the keymap window is the Keymap button\'s own. The assignment is kept per board while the app is open, each click is one undo step, and Save and Save As in the header write it into the board file as it stands, complete or not. The checklist at the foot lists what Welled and the thumb swap will need and ticks each off as you finish it; it is a to-do list only and never holds a save. Welled and the thumb swap ask for a complete assignment and say so when it is not.';

const ASSIGN_INFO_SITE = 'Say which switches of the open board belong to which finger column, which are thumb keys and which are home keys. Choose the hand, arm a group, then click switches in the viewport; with nothing armed a click selects as usual. The Edit menu\'s Homing button opens this panel alone, and it closes by its X or the edit crumb at its top; the keymap window is the Keymap button\'s own. The assignment is kept per board while the app is open, each click is one undo step, and Export board file on the Export tab carries it as it stands, complete or not. The checklist at the foot lists what Welled and the thumb swap will need and ticks each off as you finish it; it is a to-do list only and never holds an export. Welled and the thumb swap ask for a complete assignment and say so when it is not.';

const ASSIGN_INFO = __LYKILL_SITE__ ? ASSIGN_INFO_SITE : ASSIGN_INFO_REPOSITORY;

export const EditAssign: React.FC = () => {
  const closeAssign = useKeyboardStore((s) => s.closeAssign);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const activeBoardId = useBoardStore((s) => s.activeBoardId);
  const board = activeBoard && activeBoard.id === activeBoardId ? activeBoard : null;
  const hand = useAssignStore((s) => s.hand);
  const armed = useAssignStore((s) => s.armed);
  const arm = useAssignStore((s) => s.arm);
  // The board's assignment as edited, else its file's.
  const work = useKeyboardStore((s) => (board ? assignmentWorkOf(s.assignmentEditsByBoard, board) : undefined));
  const added = useKeyboardStore((s) => (board ? s.offPcbSwitchesByBoard[board.id] : undefined));
  const removed = useKeyboardStore((s) => (board ? s.removedNativeSwitchIdsByBoard[board.id] : undefined));

  // The viewport draws the keys' roles and routes an armed click here while the panel is mounted.
  useEffect(() => {
    useAssignStore.getState().setOpen(true);
    return () => useAssignStore.getState().setOpen(false);
  }, []);
  // The clicks act on the board open in the studio, whichever it is.
  useEffect(() => {
    const edits = useKeyboardStore.getState().assignmentEditsByBoard;
    useAssignStore.getState().setBoard(board, board ? handOfWork(assignmentWorkOf(edits, board)) : 'left');
  }, [board]);

  // The board as shown: its added keys in, its deleted keys out.
  const shown = useMemo(() => (board ? withOffPcbSwitches(board, added ?? [], removed ?? []) : null), [board, added, removed]);
  const checks = useMemo(() => (shown && work ? runAssignChecks(shown, work) : null), [shown, work]);
  const table = useMemo(() => (shown && work ? assignTableOf(shown, work) : null), [shown, work]);

  return (
    <div className="space-y-2">
      {/* Matrix's breadcrumb with "edit" and "assign" last: "edit" drops Assign and shows the menu, the levels
          before it close the menu and show Matrix. */}
      <MatrixBreadcrumb trail={[{ label: 'edit', onSelect: closeAssign }, { label: 'assign' }]} />
      <div className="flex items-center gap-1.5 text-2xs uppercase tracking-wider text-aurora font-bold font-mono">
        <span>Assign</span>
        <InfoPopover title="Assign" content={ASSIGN_INFO} />
        <span className="flex-1" />
        <OverlayCloseButton onClick={closeAssign} ariaLabel="Close Assign" title="Close Assign: back to the Edit menu" />
      </div>

      {!board && (
        <div className="p-4 bg-forest-surface/80 rounded-xl border border-dashed border-glacier/30 text-wool text-xs space-y-2 font-mono text-center">
          <div className="flex items-center justify-center gap-2 text-pastel font-semibold">
            <Info className="w-4 h-4 text-aurora" />
            <span>No Board Open</span>
          </div>
          <p className="text-xs-plus text-wool/80 leading-relaxed max-w-sm mx-auto">
            Open a board to assign its switches to fingers.
          </p>
        </div>
      )}

      {board && work && checks && table && (
        <>
          <AssignStandingLine renames={!isPcbTierBoard(board.id)} />
          <AssignHandCard board={board} names={table.names} />
          <AssignGroups key={`${board.id}-${hand}`} hand={work[hand]} thumbRows={table.thumbRows[hand]} armed={armed} onArm={arm} onAddThumbRow={assignAddThumbRow} />
          <AssignChecksCard checks={checks.checks} />
        </>
      )}
    </div>
  );
};
