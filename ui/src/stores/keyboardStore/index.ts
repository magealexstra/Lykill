/**
 * Parametric Keyboard State Store & Temporal History Management.
 *
 * - 50-snapshot undo / redo history; `updateParams` pushes a step only when it changes a geometric field
 * - the board switch, which clears the history (`applyBoardSwitch`); a pick loads the board's file (`openBoard`)
 * - project serialization through projectStore; view state and the undo stacks stay out
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { type ErgonomicMode, isErgonomicMode } from '@/data/shapePresets';
import { create } from 'zustand';
import { isPcbTierBoard } from '@/data/boardLoader';
import { halvesOfBoard } from '@/data/boardHalves';
import type { LykillBoard } from '@/types/lykillBoard';
import { defaultKeycapProfileOf } from '@/data/boardSwitchStandard';
import type { TextureId } from '@/types/keyboardTypes.texture';
import type {
  StudioTabId,
  TopologyMode,
  ViewportMode,
} from '@/types/keyboardTypes';
import {
  isSocketVariantCompatible,
  getDefaultSocketVariant,
  socketVariantRefusal,
} from '@/data/socketVariants';
import { halfCompressionReferenceHeight } from '@/data/handKinematics/handKinematics.fingerRow';
import {
  MAX_HISTORY_CAPACITY,
  GEOMETRIC_PARAM_KEYS,
  differByValue,
  extractSnapshot,
  pushCurrentToPast,
  snapshotToState,
  beginHistoryTransaction,
  commitHistoryTransaction,
  cancelHistoryTransaction,
} from '../keyboardHistory';
import { INITIAL_KEYBOARD_STATE } from '../initialKeyboardState';
import type { KeyboardState } from './types';
import { refuseWallThicknessOutOfRange } from '@/components/viewport/sculpted/sculptedEdits/sculptedEdits.store';
import { boardHeightsOnLoad } from './keyboardStore.boardHeight';
import {
  buildShapeState,
  buildPcbBoardSwitchState,
  buildSocketModeState,
  PCB_MODE_SHAPE_STATE,
} from './helpers';
import { selectIsPcbRendered } from './keyboardStore.pcbMode';
import { boardFileCopiesOf, hydrateKeyboardState } from './keyboardStore.hydration';
import { createSelectionActions } from './selectionActions';
import { createPcbSelectionActions } from './selectionActions/selectionActions.pcb';
import { useGeometryStore } from '@/stores/geometryStore';
import { useBoardStore } from '@/stores/boardStore';
import { settling } from '@/stores/projectStore.settling';
import { holdFileMovesAtOpen } from './selectionActions/selectionActions.boardAdjustments';
import { createMatrixActions } from './matrixActions';
import { createMatrixLevelActions, matrixLevelOfBoard } from './keyboardStore.matrixLevel';
import { createBiometricActions } from './keyboardStore.biometricActions';
import { createBorderActions } from './keyboardStore.borderActions';
import { createBoardHalvesActions, holdEditScopeOnHalves } from './keyboardStore.boardHalves';
import { createThumbClusterSettingActions } from './keyboardStore.thumbCluster';
import { createThumbShapeActions } from './keyboardStore.thumbShape';
import { applyStackFloors, caseHeldOnFlatEntry, caseHeldOnInsertWrite, caseHeldOnLoad, holdTentWithoutWedge } from './keyboardStore.floorClamps';
import { createVisibilityActions, markupEnded } from './keyboardStore.visibilityActions';
import { createMarkNameActions, holdMarksInSync } from './keyboardStore.markNames';
import { createAssignmentEditActions } from './keyboardStore.assignmentEdits';
import { renameAfterRedo, renameAfterUndo } from '@/stores/assignStore.renames';
import { refusedWellFields, wellRefusalLineOf } from './keyboardStore.wellRefusal';
import { withFileRemovedMarks } from './keyboardStore.removedMarks';
import { createParamSetterActions } from './keyboardStore.paramSetters';
import { createPoseDefaultsActions, missingProjectProfileLine } from './keyboardStore.poseDefaults';
import { passedOverSetsLine } from './keyboardStore.handSets';
import { handChangeFields, holdHandSetMarks } from './keyboardStore.handSetCopies';
import { createKeymapEditActions } from './keyboardStore.keymapEdit';
import { createFeetActions } from './keyboardStore.feet';
import { createWristRestActions } from './keyboardStore.wristRest';
import { createHolesActions } from './keyboardStore.holes';
import { createTipDotsActions } from './keyboardStore.tipDots';
import { createOffPcbGhostActions } from './keyboardStore.offPcbSwitches.ghosts';
import { createResetBoardAction } from './keyboardStore.resetBoard';
import { createPartSeatActions } from './keyboardStore.partSeat.actions';
import { createBoardOpen } from './keyboardStore.boardOpen';

export type {
  KeyboardState,
  KeyNode,
  SwitchType,
  KeycapProfile,
  SelectionScope,
  TransformTool,
  PlateEdgeStyle
} from './types';

export { selectIsPcbRendered };

export const useKeyboardStore = create<KeyboardState>((set, get) => {
  /** An edit: the write, with the state before it pushed as one undo step unless a transaction is open. An edit that
   * leaves PCB mode also ends Markup, the PCB mode's own view; the edit's flags win over the layers put back. */
  const writeEdit = (editPartial: Partial<KeyboardState>) => {
    const current = get();
    const leavesPcbMode = current.topologyMode === 'pcb' && editPartial.topologyMode !== undefined && editPartial.topologyMode !== 'pcb';
    // An edit that takes the board shown onto the flat engine holds its flat case to the floors in the same step.
    const ended = leavesPcbMode ? { ...markupEnded(current), ...editPartial } : editPartial;
    const nextPartial = { ...ended, ...caseHeldOnFlatEntry(current, ended) };
    if (current.isTransactionActive) {
      set(nextPartial);
    } else {
      set({ ...nextPartial, past: pushCurrentToPast(current), future: [] });
    }
  };

  /**
   * A board switch is not an edit. It wipes the undo and redo memory and the
   * new board starts from nothing, so Undo can never change which board is
   * loaded. A board change writes twice, both through here: the pick (the id's
   * resets, and `selectPcbBoard`'s mode with them) and the board's facts
   * once its file loads; so the stacks are empty after the last of them. An open
   * transaction is ended without committing: its base snapshot belongs to the
   * previous board.
   */
  const applyBoardSwitch = (nextPartial: Partial<KeyboardState>) => {
    set({
      ...nextPartial,
      past: [],
      future: [],
      isTransactionActive: false,
      transactionBaseSnapshot: null,
    });
  };

  const { loadBoardFile, guardedOpen, openBoard } = createBoardOpen(get, applyBoardSwitch);

  /**
   * Entering PCB mode on a PCB-tier board that is already open runs the load rule again
   * (the board's own switch), so a switch changed in Custom mode does not leave the PCB red. Empty for any
   * other board, or one whose file has not reached the board store yet (its own load applies the rule).
   */
  const pcbEntrySwitchState = (): Partial<KeyboardState> =>
    buildPcbBoardSwitchState(get(), useBoardStore.getState().activeBoard);

  /** Leaving PCB mode on a PCB-tier board: a socket made for the PCB gives way to the plain default. */
  const pcbExitSwitchState = (): Partial<KeyboardState> =>
    buildSocketModeState(get(), useBoardStore.getState().activeBoardId, false);

  /** What opening a PCB-tier board writes in its one write: PCB mode, flat, its entry switch. Its facts follow once the
   * file loads. */
  const pcbPickState = (): Partial<KeyboardState> => ({
    ...PCB_MODE_SHAPE_STATE,
    ...pcbEntrySwitchState(),
    useStandardPcb: true,
    showPCB: true,
    tentingAngle: 0.0,
    tiltAngle: 0.0,
    isCustomErgoUnlocked: false,
    topologyMode: 'pcb',
    hardwareCategory: 'pcb',
    // formFactor, isSplit and the switch/socket hardware are board facts, applied from the board file once
    // it loads (`applyBoardFile`).
  });

  /**
   * A hand's pick written. A pick of another hand set (`handSetIdOf`) is a HAND CHANGE: the open board's working copies
   * are swapped (`handChangeFields`: the leaving hand's held with its edits, the arriving hand's the session's or the
   * file's), and the undo and redo stacks are cleared as a board switch clears them. A snapshot holds one hand's copies
   * and not the hand itself (its profile, facts, preferences and solved kinematics are not in it), so no undo can step
   * across a hand change; picking the hand back is its undo, and gives its copy back as it was left. A pick of the hand
   * in use again is an edit (`writeEdit`).
   */
  const writeHand = (handFields: Partial<KeyboardState>) => {
    const current = get();
    if (handFields.skraId === undefined || handFields.skraId === current.skraId) {
      writeEdit(handFields);
      return;
    }
    const { activeBoardId, activeBoard } = useBoardStore.getState();
    applyBoardSwitch(handChangeFields(current, handFields, activeBoard && activeBoard.id === activeBoardId ? activeBoard : null));
  };

  const selectionActions = createSelectionActions(set, get, writeEdit);
  const pcbSelectionActions = createPcbSelectionActions(set, get);
  const matrixActions = createMatrixActions(get, writeEdit);
  const matrixLevelActions = createMatrixLevelActions(set, get);
  const biometricActions = createBiometricActions(set, get, writeHand);
  const borderActions = createBorderActions(set, get);
  const boardHalvesActions = createBoardHalvesActions(set);
  const thumbClusterSettingActions = createThumbClusterSettingActions(set);
  const thumbShapeActions = createThumbShapeActions(set, get);
  const visibilityActions = createVisibilityActions(set, get);
  const paramSetterActions = createParamSetterActions(get);
  const partSeatActions = createPartSeatActions(set, get, writeEdit);
  const markNameActions = createMarkNameActions(get, writeEdit);
  const assignmentEditActions = createAssignmentEditActions(get, writeEdit);
  const poseDefaultsActions = createPoseDefaultsActions(get);
  const keymapEditActions = createKeymapEditActions(set, get, writeEdit);
  const feetActions = createFeetActions(set, get, writeEdit);
  const holesActions = createHolesActions(set, get, writeEdit);
  const wristRestActions = createWristRestActions(set, writeEdit);
  const tipDotsActions = createTipDotsActions(set, get);
  const ghostActions = createOffPcbGhostActions(set, get);
  const resetBoardAction = createResetBoardAction(get, applyBoardSwitch);

  return {
    ...INITIAL_KEYBOARD_STATE,
    isTransactionActive: false,
    transactionBaseSnapshot: null,
    ...selectionActions,
    ...pcbSelectionActions,
    ...matrixActions,
    ...matrixLevelActions,
    ...biometricActions,
    ...borderActions,
    ...boardHalvesActions,
    ...thumbClusterSettingActions,
    ...thumbShapeActions,
    ...visibilityActions,
    ...paramSetterActions,
    ...partSeatActions,
    ...markNameActions,
    ...assignmentEditActions,
    ...poseDefaultsActions,
    ...keymapEditActions,
    ...feetActions,
    ...holesActions,
    ...wristRestActions,
    ...tipDotsActions,
    ...ghostActions,
    ...resetBoardAction,
    boardMetadataError: null,
    // The outcome of a board's load, reported where the board is picked (`loadBoardFile`): the app's fact, never
    // the user's edit. A report that repeats the held one is not written.
    setBoardMetadataError: (error: string | null) => {
      if (get().boardMetadataError === error) return;
      settling(() => set({ boardMetadataError: error }));
    },
    // The flat case's line: what the flat floors raised on the open board (`caseHeldOnLoad`), cleared by an open.
    flatCaseLine: null,

    startTransaction: () => {
      const current = get();
      if (current.isTransactionActive && current.transactionBaseSnapshot) {
        return;
      }
      const snapshot = beginHistoryTransaction(current, current.transactionBaseSnapshot);
      set({
        isTransactionActive: true,
        transactionBaseSnapshot: snapshot,
      });
    },

    commitTransaction: () => {
      const current = get();
      if (!current.isTransactionActive || !current.transactionBaseSnapshot) {
        set({ isTransactionActive: false, transactionBaseSnapshot: null });
        return;
      }
      const result = commitHistoryTransaction(current, current.transactionBaseSnapshot);
      if (result.committed) {
        set({
          past: result.past,
          future: [],
          isTransactionActive: false,
          transactionBaseSnapshot: null,
        });
      } else {
        set({
          isTransactionActive: false,
          transactionBaseSnapshot: null,
        });
      }
    },

    cancelTransaction: () => {
      const current = get();
      if (!current.isTransactionActive || !current.transactionBaseSnapshot) {
        set({ isTransactionActive: false, transactionBaseSnapshot: null });
        return;
      }
      set({
        ...cancelHistoryTransaction(current, current.transactionBaseSnapshot),
        isTransactionActive: false,
        transactionBaseSnapshot: null,
      });
    },

    pushSnapshot: () => {
      const current = get();
      set({ past: pushCurrentToPast(current), future: [] });
    },

    undo: () => {
      if (get().isTransactionActive) {
        get().cancelTransaction();
        return;
      }
      const current = get();
      const { past, future } = current;
      if (past.length === 0) return;
      const prev = past[past.length - 1];
      const currentSnapshot = extractSnapshot(current, prev);
      set({
        ...snapshotToState(prev, current),
        past: past.slice(0, -1),
        future: [currentSnapshot, ...future].slice(0, MAX_HISTORY_CAPACITY),
      });
      // A step that renamed keys in Assign gives the old names back with the old data.
      renameAfterUndo(prev);
    },

    redo: () => {
      if (get().isTransactionActive) {
        get().cancelTransaction();
      }
      const current = get();
      const { past, future } = current;
      if (future.length === 0) return;
      const next = future[0];
      const currentSnapshot = extractSnapshot(current, next);
      set({
        ...snapshotToState(next, current),
        past: [...past, currentSnapshot].slice(-MAX_HISTORY_CAPACITY),
        future: future.slice(1),
      });
      // A step that renamed keys in Assign renames them again.
      renameAfterRedo(next);
    },

    /**
     * Open a board by its board id: the one entry every picker calls. The board's file is loaded here, at the pick
     * (`openBoard`). Shape comes from `setErgonomicMode`, never from the board's identity.
     */
    setActiveBoardId: (boardId: string) => openBoard(boardId, () => ({})),

    /**
     * Apply an ergonomic shape. Does not change which board is loaded. A board that is never welled refuses the
     * welled mode: nothing is written, and the bar says why (`wellRefusalOf`).
     */
    setErgonomicMode: (mode: ErgonomicMode) => {
      const ergonomic = isErgonomicMode(mode);
      if (ergonomic) {
        const { activeBoardId, boards } = useBoardStore.getState();
        const open = activeBoardId ? boards[activeBoardId] : undefined;
        const refusal = open ? wellRefusalLineOf(get(), open) : null;
        if (refusal !== null) {
          get().setBoardMetadataError(refusal);
          return;
        }
      }
      const shapeState = buildShapeState(mode);

      // Ergonomic leaves PCB mode (a PCB is flat); Flat keeps whichever of
      // PCB / Custom Flat is current and never turns a PCB on.
      writeEdit({
        ...shapeState,
        ...(ergonomic
          ? { showPCB: false, topologyMode: 'custom' as const, hardwareCategory: 'custom' as const, ...pcbExitSwitchState() }
          : {}),
        isInitialized: true,
      });
    },

    setCustomErgoUnlocked: (unlocked: boolean) => {
      const current = get();
      const isPcb = current.useStandardPcb;
      const updates: Partial<KeyboardState> = {
        isCustomErgoUnlocked: unlocked,
        useStandardPcb: !unlocked,
        ...(unlocked ? { isSplit: true } : {}),
      };
      // Re-locking enters PCB mode, which is flat; unlocking leaves it.
      if (!unlocked) Object.assign(updates, PCB_MODE_SHAPE_STATE, pcbEntrySwitchState());
      else Object.assign(updates, pcbExitSwitchState());
      if (isPcb && !unlocked) {
        updates.showPCB = true;
        updates.tentingAngle = 0.0;
        updates.tiltAngle = 0.0;
      } else if (unlocked) {
        updates.showPCB = false;
        updates.tentingAngle = 0.0;
        updates.tiltAngle = 0.0;
      }
      writeEdit(updates);
    },

    setViewportMode: (mode: ViewportMode) => set({ viewportMode: mode }),
    // Leaving the Edit menu leaves Markup, which stands in its place: the layers it found are put back.
    setActiveStudioTab: (tab: StudioTabId) => set((s) => ({ ...markupEnded(s), activeStudioTab: tab, editMenuOpen: false, assignOpen: false })),
    openEditMenu: () => set({ editMenuOpen: true }),
    closeEditMenu: () => set((s) => ({ ...markupEnded(s), editMenuOpen: false, assignOpen: false })),
    setErgonomicsCardShown: (shown: boolean) => set({ ergonomicsCardShown: shown }),
    openAssign: () => set({ editMenuOpen: true, assignOpen: true }),
    closeAssign: () => set({ assignOpen: false }),
    setTopologyMode: (mode: TopologyMode) => {
      const updates: Partial<KeyboardState> = { topologyMode: mode };
      if (mode === 'pcb') {
        // On a board with no PCB (a `layouts`-tier or sculpted board) PCB mode waits for a PCB board to be
        // picked (`selectPcbBoard`).
        if (isPcbTierBoard(useBoardStore.getState().activeBoardId)) {
          Object.assign(updates, PCB_MODE_SHAPE_STATE, pcbEntrySwitchState());
          updates.useStandardPcb = true;
          updates.showPCB = true;
          updates.isCustomErgoUnlocked = false;
          updates.hardwareCategory = 'pcb';
          updates.tentingAngle = 0.0;
          updates.tiltAngle = 0.0;
        }
      } else {
        updates.useStandardPcb = false;
        updates.showPCB = false;
        updates.isCustomErgoUnlocked = true;
        updates.hardwareCategory = 'custom';
        Object.assign(updates, pcbExitSwitchState());
        updates.tentingAngle = 0.0;
        updates.tiltAngle = 0.0;
      }
      writeEdit(updates);
    },

    updateParams: (requested: Partial<KeyboardState>) => {
      const current = get();
      // The board height is never held here: a height outside its range is named in the bar (`keyboardStore.boardHeight.ts`).
      const params = refuseWallThicknessOutOfRange(requested);
      applyStackFloors(current, params);
      // A write that takes the board shown onto the flat engine holds its flat case to the floors with it, and so does
      // a new M3 insert length on it (the floors read the insert as cut); each raise named in the bar.
      Object.assign(params, caseHeldOnFlatEntry(current, params));
      Object.assign(params, caseHeldOnInsertWrite(current, params));
      holdTentWithoutWedge(current, params);
      if (params.switchType && !params.socketVariant) {
        const pcb = isPcbTierBoard(useBoardStore.getState().activeBoardId) && selectIsPcbRendered(current);
        if (!isSocketVariantCompatible(current.socketVariant, params.switchType)
          || socketVariantRefusal(current.socketVariant, { pcb, boardPitchMm: Infinity }) !== null) {
          params.socketVariant = getDefaultSocketVariant(params.switchType, { pcb });
        }
      }
      // The keycap profile follows the switch family. A switch change takes the family's default profile
      // unless the same write names one; a picked profile stands until then.
      if (params.switchType && params.switchType !== current.switchType && params.defaultKeycapProfile === undefined) {
        params.defaultKeycapProfile = defaultKeycapProfileOf(params.switchType);
      }
      // The reference height follows the switch and the keycap profile: a write of either sets it.
      if (params.switchType !== undefined || params.defaultKeycapProfile !== undefined) {
        params.hRef = halfCompressionReferenceHeight(
          params.switchType ?? current.switchType,
          params.defaultKeycapProfile ?? current.defaultKeycapProfile,
        );
      }
      // A write that changes nothing pushes nothing.
      const hasGeometricMutation = GEOMETRIC_PARAM_KEYS.some(
        (k) => k in params && params[k] !== current[k] && differByValue(params[k], current[k]),
      );
      const inTx = current.isTransactionActive;
      set((state) => ({
        ...state,
        ...params,
        past: (!inTx && hasGeometricMutation) ? pushCurrentToPast(current) : current.past,
        future: (!inTx && hasGeometricMutation) ? [] : state.future,
      }));
    },

    selectPcbBoard: (pcbId: string) => {
      // Only a `pcbs`-tier board enters PCB mode; a board with no PCB is left as it is.
      if (!isPcbTierBoard(pcbId)) return;
      openBoard(pcbId, pcbPickState);
    },

    openLaunchBoard: (boardId: string, texture: TextureId) => {
      // The walls stage and no further: the Walls pill's box checked (it survives the first edits; the pill's click
      // takes over), set after the open's own reset of the stages. The case and the faceplate take one texture.
      // THE BOARD IS OPENED WELLED: the launch draws only a board the Welled level lists (`keyboardStore.launch.ts`); a
      // PCB board and a flat-only board are opened from their own Matrix levels alone.
      settling(() => {
        openBoard(boardId, () => ({ caseMaterial: texture, plateMaterial: texture }), true);
        if (get().topologyMode !== 'custom') get().setTopologyMode('custom');
        get().setErgonomicMode('ergonomic');
        useGeometryStore.getState().setCaseStageLive('walls', true);
      });
    },

    hydrateState: (restored: Partial<KeyboardState>, boardId: string | null) => {
      get().setBoardMetadataError(null);
      if (get().flatCaseLine !== null) settling(() => set({ flatCaseLine: null }));
      // The restored board is named now and its file loaded, as a pick loads it.
      const loadedFile = boardId ? useBoardStore.getState().boards[boardId] ?? null : null;
      if (boardId) useBoardStore.getState().setActiveBoardId(boardId);
      else useBoardStore.getState().clearActiveBoard();
      const file = loadedFile ?? (boardId ? loadBoardFile(boardId) : null);
      hydrateKeyboardState(set, restored);
      // Matrix's crumb reads the opened board; a project with no board leaves Matrix at its top.
      if (boardId) set({ matrixLevel: matrixLevelOfBoard(boardId) });
      // PCB mode paired with an Ergonomic shape (which the renderer never draws) is restored as flat.
      const hydrated = get();
      if (selectIsPcbRendered(hydrated) && isErgonomicMode(hydrated.ergonomicMode)) {
        set({ ...PCB_MODE_SHAPE_STATE });
      }
      // The restored board's file lands live: the board file's own data a project does not save (its curved
      // adjustments, welled thumb moves and thumb shape) is put back from it, and a PCB-tier board also gives its switch, so a saved MX
      // on a Choc board is corrected; a layout-tier board keeps the saved switch. The file takes its place as
      // `activeBoard` in the same block as these facts.
      const land = (board: LykillBoard) => {
        if (!boardId || useBoardStore.getState().activeBoardId !== boardId) return;
        // The board's own facts settling into the loaded project, not the user's edit.
        settling(() => {
          // The file's saved moves held where they were saved, read at the project's settings with the file's removed keys
          // marked, before the board's copies are taken from them.
          const unheld = holdFileMovesAtOpen({ ...get(), removedNativeSwitchIdsByBoard: withFileRemovedMarks(get().removedNativeSwitchIdsByBoard, board) }, board);
          const landed: Partial<KeyboardState> = {
            ...(isPcbTierBoard(boardId) ? buildPcbBoardSwitchState(get(), board, selectIsPcbRendered(get())) : {}),
            ...boardFileCopiesOf(get(), board),
            // A project keeps its own halves for a two-body file; a one-half file shows its half alone.
            ...(halvesOfBoard(board) === 'both' ? {} : { boardHalves: halvesOfBoard(board) }),
            // The file's removed keys join the project's own deleted marks.
            removedNativeSwitchIdsByBoard: withFileRemovedMarks(get().removedNativeSwitchIdsByBoard, board),
            // A project saved welled on a board that is never welled opens Flat, with the refusal in the bar.
            ...refusedWellFields(get(), board),
          };
          // The project's case is held to the stack's floors as a write of it would be, with the board's parts in hand: a
          // project carries every case field, so each raise is said, in the flat case's line (`caseHeldOnLoad`).
          const caseHeld = { ...landed, ...caseHeldOnLoad({ ...get(), ...landed }, board) };
          // The board's own height, each engine's, from its file (a project does not carry it), on the case as held.
          const held = { ...caseHeld, ...boardHeightsOnLoad({ ...get(), ...caseHeld }, board) };
          const lines = [held.boardMetadataError ?? get().boardMetadataError, missingProjectProfileLine(get().skraId), passedOverSetsLine(board), unheld].filter((line): line is string => Boolean(line));
          applyBoardSwitch({ ...held, ...(lines.length > 0 ? { boardMetadataError: lines.join(' ') } : {}) });
        });
        useBoardStore.getState().landActiveBoard(boardId);
      };
      if (file instanceof Promise) void file.then((board) => { if (board && boardId) guardedOpen(boardId, () => land(board)); });
      else if (file && boardId) guardedOpen(boardId, () => land(file));
    },
  };
});

// With one half in play, the header's edit scope is held on it.
holdEditScopeOnHalves(useKeyboardStore);

// The open board's marks follow the store's entry of them.
holdMarksInSync(useKeyboardStore);

// A hand whose working copy of the open board the user edits is marked until a Save under it.
holdHandSetMarks(useKeyboardStore);

