/**
 * The Assign panel's edits and the viewport's reads of them: a click on a key with a group armed, the thumb row and
 * the hand buttons, and Reset to the file, each a write of the board's assignment edit in the keyboard store
 * (`assignmentEditsByBoard`, one undo step each) with the panel's hand and armed group in the assign store. Each goes
 * through `commitAct`: the keys the act renames take their new names in the same step, and on a complete board an act
 * that renames or opens a gap waits for a yes, a line of the collisions bar (`assignAskYes`, `assignAskNo`). A click on a key already in the armed group
 * takes it out of the group and nothing else: the key stays on the board; only the app's delete removes a key. The hooks
 * read the assignment as the panel works on it: the board's edit, else its file's (`assignmentWorkOf`). The poses and
 * the save read the same field through `keyboardStore.assignmentEdits.ts`, so a click poses live. A key an act makes
 * neither takes its place on its hand's anchor in the same step (`assignStore.neitherPlace.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useCallback } from 'react';
import type { LykillBoard, LykillHand } from '@/types/lykillBoard';
import type { SelectionMember } from '@/types/keyboardTypes.selectionSet';
import {
  type AssignGroup, type AssignKeyRole, type AssignWork,
  applyKeyClick, emptyWork, indexSwitches, isHandEmpty, isOneBody, keyRole, moveHandToOther,
  workFromBoard,
} from '@/components/studio/edit/EditAssign.work';
import { mirrorClickToOtherHand, mirrorHand } from '@/components/studio/edit/EditAssign.mirror';
import { askLineOf, planAssignAct, renamedWork } from '@/components/studio/edit/EditAssign.act';
import { isPcbTierBoard } from '@/data/boardLoader';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { appendLog } from '@/stores/logStore';
import { assignmentEditRefusal, assignmentWorkOf } from '@/stores/keyboardStore/keyboardStore.assignmentEdits';
import {
  getOffPcbSwitches, getRemovedNativeSwitchIds, withOffPcbSwitches,
} from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { useAssignStore } from './assignStore';
import { markRenamingStep, renameKeysForAssign } from './assignStore.renames';
import { holdThumbKeys, thumbHoldOf } from './assignStore.thumbHold';
import { placeNewNeitherKeys } from './assignStore.neitherPlace';

const otherHand = (hand: LykillHand): LykillHand => (hand === 'left' ? 'right' : 'left');

/** The panel's board and the assignment it works on there; null while no board is set. */
function panelWork(): { board: LykillBoard; work: AssignWork } | null {
  const { board } = useAssignStore.getState();
  if (!board) return null;
  return { board, work: assignmentWorkOf(useKeyboardStore.getState().assignmentEditsByBoard, board) };
}

/** `board` as shown: its file's keys, the keys added in the app in, the deleted ones carried beside. */
function shownOf(board: LykillBoard): LykillBoard {
  const s = useKeyboardStore.getState();
  return withOffPcbSwitches(board, getOffPcbSwitches(s, board.id), getRemovedNativeSwitchIds(s, board.id));
}

/** Says why an act did not happen, in the collisions bar and the log. */
function refuse(line: string): void {
  useAssignStore.setState({ ask: null, refusal: line });
  appendLog({ level: 'warn', source: 'engine', message: `Assign: ${line}` });
}

/**
 * THE ONE WRITE OF AN ASSIGN ACT: the board's assignment from `work` (`before`) to `next` (null: the file's own), with
 * the keys whose name the act changes renamed in the same act (`EditAssign.act.ts`, `renameKeysForAssign`), one undo
 * step that takes the names back with the data. An act that changes a hand's primary thumb re-solves that hand's
 * cluster move from the new anchor in the same step, so no thumb key moves (`assignStore.thumbHold.ts`); keys it did
 * not hold are said in the collisions bar. A rename the renamer refuses is said, and nothing is done. On a
 * complete board an act that renames or opens a gap waits for a yes (`AssignAsk`); every other act is made at once.
 * `made` runs once the act is made (the panel's own state that follows it); `clicked` is the key the act was made on.
 */
function commitAct(
  board: LykillBoard, before: AssignWork, next: AssignWork | null, made?: () => void, clicked?: string,
): void {
  const after = next ?? workFromBoard(board);
  if (next === before) return;
  // An edit naming both hands on a one-body board while Welled stands is refused, here and again at the yes.
  const welledRefusal = (): string | null => assignmentEditRefusal(useKeyboardStore.getState().ergonomicMode, board, next);
  const refusedNow = welledRefusal();
  if (refusedNow !== null) {
    refuse(`not done: ${refusedNow}`);
    return;
  }
  const plan = planAssignAct(shownOf(board), before, after, !isPcbTierBoard(board.id), clicked);
  if (plan.refusal !== null) {
    refuse(`not done: ${plan.refusal}`);
    return;
  }
  const make = (): void => {
    useAssignStore.setState({ ask: null });
    const held = panelWork();
    if (!held || held.board.id !== board.id || held.work !== before) {
      refuse('not done: the assignment changed while the act waited; make it again');
      return;
    }
    const refusedAtYes = welledRefusal();
    if (refusedAtYes !== null) {
      refuse(`not done: ${refusedAtYes}`);
      return;
    }
    const { renames } = plan;
    // The thumb keys of each hand whose primary the act changes, as they stand before it.
    const hold = thumbHoldOf(board.id, before, after);
    if (renames.size > 0) {
      const refusal = renameKeysForAssign(board.id, renames);
      if (refusal !== null) {
        refuse(`not done: ${refusal}`);
        return;
      }
    }
    useKeyboardStore.getState().setAssignmentEdit(board.id, next && renames.size > 0 ? renamedWork(next, renames) : next);
    if (renames.size > 0) markRenamingStep(board.id, renames);
    // Assignment never moves a thumb key: the cluster's offsets re-solved from the new anchor, in the same undo step.
    const moved = hold ? holdThumbKeys(hold, renames) : null;
    if (moved) appendLog({ level: 'error', source: 'engine', message: moved.line });
    // A key the act makes neither takes its place on its hand's anchor where it stands, in the same undo step.
    const unplaced = placeNewNeitherKeys(board.id, before, after, renames);
    if (unplaced) {
      appendLog({ level: 'error', source: 'engine', message: `Assign: ${unplaced.join(', ')} made neither, but the welled pose gave ${unplaced.length === 1 ? 'it' : 'them'} no anchor to place ${unplaced.length === 1 ? 'it' : 'them'} on: ${unplaced.length === 1 ? 'it stands' : 'they stand'} by the facing-edge rule, reading the finger keys` });
    }
    useAssignStore.setState({ refusal: null, moved });
    made?.();
  };
  const line = askLineOf(plan);
  if (line === null) make();
  else useAssignStore.setState({ ask: { line, renames: [...plan.renames], make }, refusal: null });
}

/** The act waiting for a yes is made. */
export function assignAskYes(): void {
  useAssignStore.getState().ask?.make();
}

/** The act waiting for a yes goes unmade: nothing changes. */
export function assignAskNo(): void {
  useAssignStore.setState({ ask: null });
}

/** A click on a key with a group armed: the key goes in the group (or out of it), on the other hand's mirrored key too. */
function assignClickKey(keyId: string, side: string): void {
  const ui = useAssignStore.getState();
  const held = panelWork();
  if (!ui.open || !ui.armed || !held) return;
  const { board, work } = held;
  // On a board with two bodies a key's hand is its body: a click on the other body's key moves to that hand.
  const hand: LykillHand = !isOneBody(board) && (side === 'left' || side === 'right') ? side : ui.hand;
  // An armed thumb row an undo has taken away names nothing.
  if (ui.armed.kind === 'thumbRow' && !work[hand].thumbRows[ui.armed.row]) {
    useAssignStore.setState({ armed: null });
    return;
  }
  // The keys as shown: a key added in the app is clicked as every other key.
  const shown = shownOf(board);
  const switchById = indexSwitches(shown);
  // On a board with two bodies a click's edit is made on the other hand too, on the keys that mirror the ones it
  // touched; a one-body board has one hand and nothing is mirrored.
  const click = (from: AssignWork, group: AssignGroup): AssignWork => {
    const applied = applyKeyClick(from, hand, group, keyId, switchById);
    return isOneBody(board) ? applied : mirrorClickToOtherHand(shown, from, applied, hand, group, keyId, switchById);
  };
  // With "Home keys" armed and no finger column filled, the first click names the primary pointer: the key's
  // column goes in as the pointer's (and names the rest, on a split board), then the key is made its home key.
  const noFingers = Object.values(work[hand].columns).every((keys) => (keys ?? []).length === 0);
  let next: AssignWork;
  if (ui.armed.kind === 'home' && noFingers) {
    const filled = click(work, { kind: 'column', column: 'po' });
    next = filled[hand].homeKeys.po === keyId ? filled : click(filled, ui.armed);
  } else {
    next = click(work, ui.armed);
  }
  useAssignStore.setState({ hand });
  commitAct(board, work, next, undefined, keyId);
}

/** A new empty thumb row on the panel's hand, armed. */
export function assignAddThumbRow(): void {
  const ui = useAssignStore.getState();
  const held = panelWork();
  if (!held) return;
  const h = held.work[ui.hand];
  commitAct(held.board, held.work, { ...held.work, [ui.hand]: { ...h, thumbRows: [...h.thumbRows, []] } },
    () => useAssignStore.setState({ armed: { kind: 'thumbRow', row: h.thumbRows.length } }));
}

/** The other hand filled from the panel's, each key matched to the one nearest its mirrored flat position. */
export function assignMirrorToOtherHand(): void {
  const ui = useAssignStore.getState();
  const held = panelWork();
  if (!held) return;
  useAssignStore.setState({ armed: null });
  commitAct(held.board, held.work, { ...held.work, [otherHand(ui.hand)]: mirrorHand(shownOf(held.board), held.work, ui.hand) });
}

/** One-body boards: the panel's hand's whole assignment moves to the other hand (which must be empty). */
export function assignMoveHandToOtherHand(): void {
  const ui = useAssignStore.getState();
  const held = panelWork();
  if (!held || !isOneBody(held.board)) return;
  const other = otherHand(ui.hand);
  if (isHandEmpty(held.work[ui.hand]) || !isHandEmpty(held.work[other])) return;
  useAssignStore.setState({ armed: null });
  commitAct(held.board, held.work, moveHandToOther(held.work, ui.hand), () => useAssignStore.setState({ hand: other }));
}

/** The board's assignment back to its file's: the session's edit of it comes off. */
export function assignResetToFile(): void {
  const held = panelWork();
  if (!held) return;
  useAssignStore.setState({ armed: null });
  if (useKeyboardStore.getState().assignmentEditsByBoard[held.board.id] === undefined) return;
  commitAct(held.board, held.work, null);
}

const EMPTY_WORK = emptyWork();

/** The assignment of the board the panel works on, or an empty one before a board is set. */
export function useAssignWork(): AssignWork {
  const board = useAssignStore((s) => s.board);
  return useKeyboardStore((s) => (board ? assignmentWorkOf(s.assignmentEditsByBoard, board) : EMPTY_WORK));
}

/** How a key reads in the viewport: null while the Assign panel is not showing (the keys draw as the app draws them). */
export function useAssignKeyRole(keyId: string): AssignKeyRole | null {
  const open = useAssignStore((s) => s.open);
  const board = useAssignStore((s) => s.board);
  const hand = useAssignStore((s) => s.hand);
  const armed = useAssignStore((s) => s.armed);
  return useKeyboardStore((s) => (open && board
    ? keyRole(assignmentWorkOf(s.assignmentEditsByBoard, board), hand, armed, keyId)
    : null));
}

/**
 * A key or part click handler, the one place the viewport's arm-and-pick clicks are read: with a Match armed in the
 * edit card (`armedMatch`) a click on a key or a part (`target`, absent for anything else) is the Match's target and
 * selects nothing; while the Assign panel shows and a group is armed the click assigns the key; otherwise it goes to
 * `onSelect` (the part picker acts on the store's selection, so a click with nothing armed must set it). Read at click
 * time so the key component does not re-render for it.
 */
export function useAssignAwareSelect(
  onSelect: (keyId: string, isCtrl?: boolean) => void,
  side: string,
  target?: SelectionMember,
): (keyId: string, isCtrl?: boolean) => void {
  const targetId = target?.id;
  const targetKind = target?.kind;
  const targetSide = target?.side;
  return useCallback((keyId: string, isCtrl?: boolean) => {
    if (targetId !== undefined && targetKind && targetSide
      && useKeyboardStore.getState().matchSelection({ id: targetId, kind: targetKind, side: targetSide })) return;
    const assign = useAssignStore.getState();
    if (assign.open && assign.armed) assignClickKey(keyId, side);
    else onSelect(keyId, isCtrl);
  }, [onSelect, side, targetId, targetKind, targetSide]);
}
