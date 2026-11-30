/**
 * The board open: a pick loads the board's file, and the file's facts are taken into the state once it lands.
 *
 * `createBoardOpen` closes over the store's `get` and `applyBoardSwitch` (a board switch is not an edit: it clears the
 * undo stacks). It answers `openBoard` (the pick), `loadBoardFile` and `guardedOpen` (which a project load shares).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { halvesOfBoard } from '@/data/boardHalves';
import { isPcbTierBoard, listBoards } from '@/data/boardLoader';
import type { LykillBoard } from '@/types/lykillBoard';
import { INITIAL_KEYBOARD_STATE } from '../initialKeyboardState';
import { partsOnLoad } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import type { KeyboardState } from './types';
import { boardHeightsOnLoad } from './keyboardStore.boardHeight';
import { buildBoardFactsState, buildBoardSwitchState } from './helpers';
import { selectIsPcbRendered } from './keyboardStore.pcbMode';
import { texturesAtDefault, texturesOfFile } from './keyboardStore.textures';
import { useGeometryStore } from '@/stores/geometryStore';
import { useBoardStore } from '@/stores/boardStore';
import { settling } from '@/stores/projectStore.settling';
import { holdLeave } from '@/components/studio/boardSave/boardSave.seam';
import { caseFieldsOfBoard } from '@/stores/projectStore.fields';
import { holdFileMovesAtOpen, seedFromBoardAdjustments } from './selectionActions/selectionActions.boardAdjustments';
import { openedBoardLevelFields } from './keyboardStore.matrixLevel';
import { skraPickFields } from './keyboardStore.biometricActions';
import { caseHeldOnOpen } from './keyboardStore.floorClamps';
import { markupEnded } from './keyboardStore.visibilityActions';
import { flatForUnwelledBoard } from './keyboardStore.wellRefusal';
import { withFileRemovedMarks } from './keyboardStore.removedMarks';
import { poseFieldsFor, profileOfBoard } from './keyboardStore.poseDefaults';
import { handSetIdOf, missingDefaultProfileLine, passedOverSetsLine } from './keyboardStore.handSets';
import { boardEditsCleared } from './keyboardStore.resetBoard';

/** The project's mode for a board with no PCB (a layout board, a PCB board's hand-wired copy): Custom, no PCB. */
export const HAND_WIRED_MODE = {
  useStandardPcb: false, isCustomErgoUnlocked: true, hardwareCategory: 'custom', topologyMode: 'custom',
} as const satisfies Partial<KeyboardState>;

export const createBoardOpen = (
  get: () => KeyboardState,
  applyBoardSwitch: (nextPartial: Partial<KeyboardState>) => void,
) => {
  /**
   * Loads board `boardId`'s file into the board store, where the board is picked. Answers the file as the board
   * store holds it, the one the viewport draws and the board's facts come from; or null when the load failed, whose
   * line is written to `boardMetadataError` while the board is still the one open (the collisions bar shows it). The
   * board store reports nothing itself: it imports no store.
   */
  const loadBoardFile = async (boardId: string): Promise<LykillBoard | null> => {
    try {
      return await useBoardStore.getState().loadBoardFile(boardId);
    } catch (err) {
      reportBoardFailure(boardId, 'load', err);
      return null;
    }
  };

  /**
   * A board that failed while it was opened, said in the bar by name (which board, which step, why) while it is still
   * the one open; the file held for the board open before is let go, so the board drawn is the one named or none.
   * `step` is `load` (the file could not be read or failed a check) or `open` (the file loaded and its facts could not
   * be taken into the state).
   */
  const reportBoardFailure = (boardId: string, step: 'load' | 'open', err: unknown) => {
    if (useBoardStore.getState().activeBoardId !== boardId) return;
    const reason = err instanceof Error ? err.message : String(err);
    useBoardStore.getState().failActiveBoard(boardId);
    get().setBoardMetadataError(step === 'load'
      ? `The board "${boardId}" failed to load: ${reason}`
      : `The board "${boardId}" loaded but could not be opened: ${reason}`);
  };

  /** Runs `open` (the taking in of board `boardId`'s file); a throw is reported (`reportBoardFailure`), never left unhandled. */
  const guardedOpen = (boardId: string, open: () => void) => {
    try {
      open();
    } catch (err) {
      reportBoardFailure(boardId, 'open', err);
    }
  };

  /**
   * The board's own facts once its file has loaded, in one write: its form facts, and on a board change its
   * switch, its parts, its pose defaults and its saved adjustments. Each step reads the state the steps before it
   * leave. The file takes its place as `activeBoard` in the same synchronous block, right after the write, so no
   * render reads the new file with the previous board's pose knobs (the tent among them). Nothing is written when
   * another board was picked while this one loaded.
   */
  const applyBoardFile = (boardId: string, board: LykillBoard, boardChanged: boolean) => {
    if (useBoardStore.getState().activeBoardId !== boardId) return;
    let next: Partial<KeyboardState> = {};
    const step = (build: (state: KeyboardState) => Partial<KeyboardState> | null) => {
      next = { ...next, ...build({ ...get(), ...next }) };
    };
    // The Matrix tab's halves are what the file has: Both for a two-body file, the one half of a one-half file. The
    // selector never carries over from the board before; it is the project's view, and never written into a file.
    if (boardChanged) step(() => ({ boardHalves: halvesOfBoard(board) }));
    // The category names the form factor.
    const category = listBoards().find((b) => b.id === boardId)?.category;
    step(() => buildBoardFactsState(board, { category }));
    if (boardChanged) {
      // The switch comes from the file, once, when the board changes (a re-pick of the board already open keeps
      // the user's own switch). A project load (`hydrateState`) never reaches here: the saved switch is the one
      // this load gave it.
      const pcbTier = isPcbTierBoard(boardId);
      step((state) => buildBoardSwitchState(board, { pcbTier, pcb: pcbTier && selectIsPcbRendered(state) }));
      // The parts the project holds come from the board: the parts its file lists (none where it lists none).
      step((state) => partsOnLoad(board, state));
      // A board chosen takes its own pose knobs (the tent and the tilt) and selects the profile it opens with (its
      // default flag, `profileOfBoard`) when that is not the one selected. The person's settings are then the selected
      // profile's. The previous board's working copies are gone, so this is no hand change.
      const profile = profileOfBoard(board);
      if (profile !== undefined) step((state) => (state.skraId === profile ? {} : skraPickFields(profile, state)));
      step((state) => poseFieldsFor(board, state));
      // The board's case: a file with a `case` block sets the knobs of its walls, fasteners, feet and wrist rest as
      // saved; a knob the file leaves out (or a file with no block) is the store's initial one, never the board
      // before's, held to the floors once they can be read (`caseHeldOnOpen`, below).
      step(() => caseFieldsOfBoard(board.case, INITIAL_KEYBOARD_STATE));
      // The board's saved adjustments are the starting point of the new board, and its file's own welled thumb
      // shape the project's starting copy.
      step((state) => seedFromBoardAdjustments(state, board));
      // A file with a `textures` block wears that block over the defaults, so a piece it does not name is the default,
      // never the launch's random pair; a file with none keeps what the open wrote (the defaults, or the launch's pair).
      step(() => (board.textures ? { ...texturesAtDefault(), ...texturesOfFile(board.textures) } : {}));
      const thumbShape = board.welled?.thumbShape;
      if (thumbShape) step(() => ({ boardThumbShapes: { [boardId]: structuredClone(thumbShape) } }));
    }
    // The file's removed keys join the board's deleted marks, as a delete in the app leaves them.
    step((state) => ({ removedNativeSwitchIdsByBoard: withFileRemovedMarks(state.removedNativeSwitchIdsByBoard, board) }));
    // A board that is never welled, opened while the welled mode stands, is put to Flat; no line, the well not asked of it.
    step((state) => flatForUnwelledBoard(state, board));
    // The case is held to the stack's floors as a write of it would be, once every field they read is set and the
    // engine it is shown in is known: a field the file leaves out at its floor on either engine, with no line; one the
    // file holds on the flat engine only, its raise in the flat case's line (`caseHeldOnOpen`).
    if (boardChanged) step((state) => caseHeldOnOpen(state, board));
    // The board's own height, each engine's, from its file: read once its switch and case are set, which its least reads.
    if (boardChanged) step((state) => boardHeightsOnLoad(state, board));
    // The board's saved moves held where they were saved, once every setting the pose reads is the board's: the active
    // set's under the hand in use, each solved again where the computation under it changed (`holdFileMovesAtOpen`),
    // and the board's moves seeded from them. The open writes the board's working copies: no hand is edited yet.
    if (boardChanged) {
      step((state) => {
        const line = holdFileMovesAtOpen(state, board);
        return { ...seedFromBoardAdjustments(state, board), editedHandSets: [], ...(line ? { boardMetadataError: state.boardMetadataError ? `${state.boardMetadataError} ${line}` : line } : {}) };
      });
    }
    // A default flag naming a hand profile this machine does not have opens on its set's size, and a set of such a
    // profile is passed over: each said in the bar.
    if (boardChanged) {
      for (const line of [missingDefaultProfileLine(board, handSetIdOf({ ...get(), ...next })), passedOverSetsLine(board)]) {
        if (line) step((state) => ({ boardMetadataError: state.boardMetadataError ? `${state.boardMetadataError} ${line}` : line }));
      }
    }
    applyBoardSwitch(next);
    useBoardStore.getState().landActiveBoard(boardId);
  };

  /**
   * Opens board `boardId`: the board is named, and the pick writes once (the board change's resets, and
   * `pickState`'s fields, read after the board is named). The board's facts and its file follow together
   * (`applyBoardFile`): in the same block when the file is already loaded, else when it lands. `launch` marks
   * the launch's open (`openLaunchBoard`): it leaves Matrix's crumb at its level, records the board as the launch's,
   * and is the app settling itself, not an edit of the project.
   */
  const openBoard = (boardId: string, pickState: () => Partial<KeyboardState>, launch = false) => {
    const boardChanged = boardId !== useBoardStore.getState().activeBoardId;
    // Another board picked while the open one differs from its file waits for the confirm, which opens it (or not).
    if (boardChanged && !launch && holdLeave('Opening another board', () => openBoard(boardId, pickState))) return;
    const loadedFile = useBoardStore.getState().boards[boardId] ?? null;
    useBoardStore.getState().setActiveBoardId(boardId);
    // The launch's open lets its follow-up writes (`openLaunchBoard`) stand before the facts, so it takes the file when it lands.
    const file = loadedFile && !launch ? loadedFile : loadBoardFile(boardId);
    // A board change clears the project's key edits, before the new board's adjustments are seeded, so nothing of
    // the previous board is left. The textures go back to the defaults here, ahead of `pickState`'s writes (the launch's
    // random pair stands over them); a file's own `textures` block is laid over the defaults when the file lands (`applyBoardFile`).
    const boardChangeReset = boardChanged ? { ...boardEditsCleared(), ...markupEnded(get()), ...texturesAtDefault() } : {};
    // The last board opened in each tier, for a Matrix level's entry board (session only).
    const openedTier = listBoards().find((b) => b.id === boardId)?.tier;
    const lastOpened = openedTier === 'pcbs'
      ? { lastPcbBoardId: boardId }
      : openedTier === 'layouts' ? { lastCustomBoardId: boardId } : {};
    // Matrix's crumb reads the opened board, wherever it was opened from; the launch's open leaves it at the top.
    const level = openedBoardLevelFields(boardId, get(), launch);
    // A board with no PCB never renders one: a board outside the `pcbs` tier opened while PCB mode stands leaves it
    // in the open's one write (what the Hardware card's Custom writes); a PCB board's mode is its pick's.
    const handWired = openedTier !== 'pcbs' && selectIsPcbRendered(get()) ? { ...HAND_WIRED_MODE, showPCB: false } : {};
    applyBoardSwitch({ isInitialized: true, boardMetadataError: null, flatCaseLine: null, ...lastOpened, ...level, launchBoardId: launch ? boardId : null, ...boardChangeReset, ...handWired, ...pickState() });
    // The stage pills are session state; a new board opens on its plate alone.
    if (boardChanged) useGeometryStore.getState().resetCaseStages();
    const apply = (board: LykillBoard) => guardedOpen(boardId, () => {
      if (launch) settling(() => applyBoardFile(boardId, board, boardChanged));
      else applyBoardFile(boardId, board, boardChanged);
    });
    if (file instanceof Promise) void file.then((board) => { if (board) apply(board); });
    else apply(file);
  };

  return { loadBoardFile, guardedOpen, openBoard };
};
