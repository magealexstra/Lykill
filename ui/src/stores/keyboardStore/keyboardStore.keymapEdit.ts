/**
 * keyboardStore.keymapEdit -- the keymap editor's actions: the pick, and the session's edits of the open board's keymap
 * (a binding for one switch, and the layout the keymap is laid in). Each edit writes the board's whole keymap into
 * `keymapEditsByBoard` (read through `keyboardStore.keymapShown.ts`) as one undo step; the loaded board is never
 * written. Every assignment drops the pick. The edit card's Match tools arm and pick the same way (`armMatch`, `matchSelection`): the click that completes one is a move
 * of the armed members, one undo step.
 *
 * THE KEYS A KEYMAP EDIT TAKES are the keys as shown: the file's switches with the session's adds, less the session's
 * deletes (`shownBoardOf`, over `withOffPcbSwitches`, the one merge), so an added key takes a binding before the Save.
 * A refused edit writes nothing and says so in the log and in the collisions bar (`publishKeymapRefusal`); the next
 * edit of the board that goes through clears the bar's line.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { keymapWithLayout } from '@/data/layouts';
import { useBoardStore } from '@/stores/boardStore';
import { appendLog } from '@/stores/logStore';
import { publishKeymapRefusal } from '@/components/viewport/validation/keymapRefusal';
import type { KeymapEditState } from '@/types/keyboardTypes.keymapEdit';
import { matchBlockedReason, matchWrites, MATCH_NAMES } from '@/stores/keyboardStore/selectionActions/selectionActions.match';
import type { LykillBoard, LykillKeymap } from '@/types/lykillBoard';
import type { KeyboardState } from './types';
import { selectionMoveMembersOf } from './selectionActions/selectionActions.move';
import { shownKeymapOf, withKeymapEdit, withShownKeymap, type KeymapEdits } from './keyboardStore.keymapShown';
import { getOffPcbSwitches, getRemovedNativeSwitchIds, withOffPcbSwitches } from './keyboardStore.offPcbSwitches';

type KeymapEditActions = Pick<
  KeymapEditState,
  'armKeymapKey' | 'assignKeymapKey' | 'setKeymapLayout' | 'armMatch' | 'matchSelection'
>;

/** No key picked. */
const NO_PICK = { armedKeymapKey: null } as const;

/** The keymap of a board with none: a QMK keymap with its base layer empty. */
const emptyKeymap = (): LykillKeymap => ({ sourceFormat: 'qmk', layers: [{ name: '0', bindings: {} }] });

/**
 * `keymap` with `binding` on switch `keyId`, assigned by hand: the switch is listed in `handAssigned`, so converting the
 * keymap to another layout leaves it.
 */
function keymapWithBinding(keymap: LykillKeymap, keyId: string, binding: string): LykillKeymap {
  const handAssigned = keymap.handAssigned ?? [];
  const base = keymap.layers[0] ?? { name: '0', bindings: {} };
  return {
    ...keymap,
    layers: [{ ...base, bindings: { ...base.bindings, [keyId]: binding } }],
    ...(handAssigned.includes(keyId) ? {} : { handAssigned: [...handAssigned, keyId] }),
  };
}

/** The log and the collisions bar name why a keymap edit wrote nothing. */
function refuse(why: string): void {
  appendLog({ level: 'warn', source: 'engine', message: `Keymap edit refused: ${why}.` });
  const boardId = useBoardStore.getState().activeBoardId;
  if (boardId) publishKeymapRefusal({ boardId, lines: [`${why}.`] });
}

/** `board` as shown: its file's switches with the session's adds, less the session's deletes (`withOffPcbSwitches`). */
function shownBoardOf(state: Pick<KeyboardState, 'offPcbSwitchesByBoard' | 'removedNativeSwitchIdsByBoard'>, board: LykillBoard): LykillBoard {
  return withOffPcbSwitches(board, getOffPcbSwitches(state, board.id), getRemovedNativeSwitchIds(state, board.id));
}

/** The open board when its keymap (if it has one) can be edited, or null with the refusal logged. */
function editableBoard(): LykillBoard | null {
  const { activeBoard, activeBoardId } = useBoardStore.getState();
  if (!activeBoard || activeBoard.id !== activeBoardId) {
    refuse('no board is open');
    return null;
  }
  const format = activeBoard.keymap?.sourceFormat;
  if (format !== undefined && format !== 'qmk') {
    refuse(`board '${activeBoard.id}' keeps a ${format} keymap and only QMK keymaps are edited`);
    return null;
  }
  return activeBoard;
}

/** The open board and the keymap an edit starts from (the shown one: the session's edit, else the file's), or null with the refusal logged. */
function editableKeymap(edits: KeymapEdits): { board: LykillBoard; keymap: LykillKeymap } | null {
  const board = editableBoard();
  return board ? { board, keymap: shownKeymapOf(edits, board) ?? emptyKeymap() } : null;
}

/** The open board and its keymap when switch `keyId` can take a key (a key as shown), or null with the refusal published. */
function editableKeycap(state: KeyboardState, keyId: string): { board: LykillBoard; keymap: LykillKeymap } | null {
  const open = editableKeymap(state.keymapEditsByBoard);
  if (!open) return null;
  if (!shownBoardOf(state, open.board).switches.some((s) => s.id === keyId)) {
    refuse(`'${keyId}' is not a key of board '${open.board.id}' as shown`);
    return null;
  }
  return open;
}

export function createKeymapEditActions(
  set: (partial: Partial<KeyboardState>) => void,
  get: () => KeyboardState,
  writeEdit: (nextPartial: Partial<KeyboardState>) => void,
): KeymapEditActions {
  /** A keymap edit goes through: it is the one undo step, and the bar's line for the last refusal clears. */
  const writeKeymap = (nextPartial: Partial<KeyboardState>): void => {
    publishKeymapRefusal(null);
    writeEdit(nextPartial);
  };
  return {
    armMatch: (kind) => {
      if (kind === null) {
        set({ armedMatch: null });
        return;
      }
      const members = selectionMoveMembersOf(get());
      const blocked = matchBlockedReason(get(), members);
      if (blocked) {
        appendLog({ level: 'warn', source: 'engine', message: `${MATCH_NAMES[kind]} refused: ${blocked}.` });
        return;
      }
      set({ armedMatch: { kind, members } });
    },

    matchSelection: (target) => {
      const state = get();
      const arm = state.armedMatch;
      if (!arm) return false;
      const result = matchWrites(state, arm, target);
      if ('writes' in result) {
        writeEdit({ ...result.writes, armedMatch: null });
        return true;
      }
      appendLog({ level: result.unwritten.level, source: 'engine', message: `${MATCH_NAMES[arm.kind]}: ${result.unwritten.why}.` });
      set({ armedMatch: null });
      return true;
    },

    armKeymapKey: (binding) => set({ armedKeymapKey: binding }),

    assignKeymapKey: (keyId) => {
      const { armedKeymapKey: binding, keymapEditsByBoard: edits } = get();
      if (binding === null) return false;
      const open = editableKeycap(get(), keyId);
      if (!open) {
        set(NO_PICK);
        return true;
      }
      writeKeymap({ keymapEditsByBoard: withKeymapEdit(edits, open.board.id, keymapWithBinding(open.keymap, keyId, binding)), ...NO_PICK });
      return true;
    },

    setKeymapLayout: (languageId, arrangementId) => {
      const board = editableBoard();
      if (!board) return;
      const edits = get().keymapEditsByBoard;
      const laid = keymapWithLayout(withShownKeymap(edits, board), languageId, arrangementId);
      if ('refusal' in laid) {
        refuse(laid.refusal);
        return;
      }
      writeKeymap({ keymapEditsByBoard: withKeymapEdit(edits, board.id, laid.keymap) });
      appendLog({ level: 'note', source: 'engine', message: `Keymap layout: ${laid.summary}.` });
    },
  };
}
