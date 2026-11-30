/**
 * plateCheck.halfInputs -- one half of a board, its inputs derived as `useSculptedShell` derives them (datum, sockets,
 * flange, edits, baseplate) and its socket template made from the GLB bytes, for the headless plate check.
 */

import { feetSettingsOf } from '@/components/viewport/enclosure/baseplateGenerator.legs';
import type { ManifoldToplevel } from 'manifold-3d';
import type { LykillBoard } from '@/types/lykillBoard';
import type { InitialStateFields } from '@/stores/initialKeyboardState';
import { useBoardStore } from '@/stores/boardStore';
import { isSculptedBoard, socketBodyPaths, socketFileKey, sculptedBoardHeightOf, sculptedHalfInputParts, sculptedSocketTemplate, SCULPTED_SOCKET_DATUM_Z, type SculptedShellFlange, type SculptedSocketTemplate } from '@/components/viewport/sculpted/sculptedShell';
import { welledLeastOf } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.reach';
import { PLATE_CHECK_PARENTS, type PlateCheckParentId } from './plateCheck.parents';
import type { KeyNode, SocketVariant, SwitchType } from '@/types/keyboardTypes';
import { computeSocketCriticalPoints, parseSocketGlb } from '@/components/viewport/shell/socketSolid';
import { defaultKeycapProfileOf } from '@/data/boardSwitchStandard';
import { buildShownHalfNodes } from '@/components/viewport/KeyboardCanvas/KeyboardCanvas.keyNodes';
import { resolveSocketModelPath } from '@/components/viewport/keyModels/keyModels.socketPaths';
import { socketModelHeightMmOf } from '@/data/switchGeometry';
import { modesForBoard } from '@/components/viewport/sculpted/sculptedEdits';
import { type FaceplateKeys, type FaceplatePart } from '@/components/viewport/mountToWall/mountToWall.faceplate';
import { hasOneBody, mergedPartSeats } from '@/components/viewport/mountToWall/mountToWall.seat';
import { fileSeatOf, partHandOf } from '@/stores/keyboardStore/keyboardStore.partSeat';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import { engineSeatsOf } from '@/stores/keyboardStore/keyboardStore.partSeatMap';
import type { LykillSide } from '@/types/lykillBoard.side';
import { welledFaceplateOf } from '@/components/viewport/mountToWall/mountToWall.faceplateSocket';
import { partAnchorNow } from '@/components/viewport/mountToWall/mountToWall.hook';
import type { AnchorMatrix } from '@/components/viewport/mountToWall/mountToWall.anchor';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import type { BaseHoleFrame } from '@/components/viewport/holes/holes.frames';

export interface PlateCheckHalfInput {
  mf: ManifoldToplevel;
  board: LykillBoard;
  side: 'left' | 'right';
  body: LykillSide;
  /** The app's initial state; the parent's switch type and socket are set over it. */
  state: InitialStateFields;
  parent: PlateCheckParentId;
  /** Another socket of the parent's standard (the sweep); absent: the parent itself. */
  variant?: SocketVariant;
  /** Reads a file under the repository root by the app's URL path (`/assets/...`). */
  readAsset: (urlPath: string) => Uint8Array;
  /** The board's parts as the check builds with them; the ones set in the faceplate are sockets of the plate. Absent:
   * none in the faceplate. */
  parts?: readonly PartInstance[];
  /** The half's base as a build of it left it, which a standing part stands on (`mountToWall.faceplateBase.ts`); absent:
   * none built yet. */
  base?: BaseHoleFrame | null;
}

const bufferOf = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

/** What a half's build reads, derived as `useSculptedShell` derives it (shared with `scripts/plateCheck`). */
export interface PlateCheckHalfDerived {
  st: InitialStateFields;
  boardHeightMm: number;
  switchType: SwitchType;
  socketUrl: string;
  socketVariant: SocketVariant;
  socketDepthMm: number;
  /** The half's key nodes, lifted by the board height (`scripts/plateCheck` reads the collisions off them). */
  nodes: KeyNode[];
  /** The keys' sockets, then the sockets of the parts set in the faceplate (`welledFaceplateOf`). */
  sockets: ReturnType<typeof computeSocketCriticalPoints>[];
  /** The parts set in the faceplate, as resolved. */
  faceplate: FaceplatePart[];
  /** The anchor's frames and the keys the parts in the faceplate are read on, as the engine publishes them (`publishFaceplateKeys`). */
  faceplateKeys: FaceplateKeys;
  /** The half's anchor (`partAnchorNow`), which the parts on its walls are read on too (`plateCheckMounts`). */
  anchor: AnchorMatrix;
  flange: SculptedShellFlange;
  edits: ReturnType<typeof sculptedHalfInputParts>['edits'];
  baseplate: ReturnType<typeof sculptedHalfInputParts>['baseplate'];
}

export function derivePlateCheckHalfInputs(input: PlateCheckHalfInput): PlateCheckHalfDerived {
  const { board, side, parent } = input;
  const parentSocket = PLATE_CHECK_PARENTS[parent];
  // The profile follows the switch family, as the store's switch change has it: the state's own when the parent
  // is its switch, the parent's family default otherwise.
  const keycapProfile = parentSocket.switchType === input.state.switchType ? input.state.defaultKeycapProfile : defaultKeycapProfileOf(parentSocket.switchType);
  const st: InitialStateFields = { ...input.state, ...parentSocket, socketVariant: input.variant ?? parentSocket.socketVariant, defaultKeycapProfile: keycapProfile };

  // ---- the inputs, as `useSculptedShell` derives them
  // The board height the canvas lifts the nodes by, and the walls read, on the reach a build of the board reported.
  const boardHeightMm = sculptedBoardHeightOf(st, board, welledLeastOf(board.id));
  // The keys posed as the canvas poses them: from the loaded file (the load's held neither places are kept by it, and a
  // render board carries none), the render board `board` laid on it; a board the store has not loaded is its own file.
  const loaded = useBoardStore.getState().activeBoard;
  const fileBoard = loaded?.id === board.id ? loaded : board;
  const nodes = buildShownHalfNodes(side, input.body, { ...st, isFlatBoard: false, boardHeightMm } as unknown as Parameters<typeof buildShownHalfNodes>[2], fileBoard, board);
  const { switchType, socketVariant } = st;
  const socketUrl = resolveSocketModelPath(socketVariant, switchType, side, st.ledOrientation || 'auto_hand');
  const socketDepthMm = socketModelHeightMmOf(socketVariant, switchType);
  // The case's nodes as `CaseMeshRenderer` hands them to the shell: the half's own (each finger key's matrix cell is on it).
  const keySockets = nodes.map((n) => computeSocketCriticalPoints(n, { switchType, socketVariant, keycapProfile: st.defaultKeycapProfile }, SCULPTED_SOCKET_DATUM_Z));
  // The parts set in the faceplate, as the hook resolves them: each a socket on the half's anchor, read as the hook reads it.
  const anchor = partAnchorNow(st as unknown as KeyboardState, fileBoard, side, 'welled');
  const project = engineSeatsOf(input.state.partSeatsByBoard, board.id, 'welled');
  const faceplate = welledFaceplateOf({
    parts: input.parts ?? [], hand: partHandOf(board.topology.bodies, side), oneBody: hasOneBody(board.topology.bodies), keys: keySockets,
    seatsOf: (id) => mergedPartSeats(fileSeatOf(board, id, 'welled'), project?.[id]),
    insertBoreToleranceMm: st.insertBoreToleranceMm,
    base: input.base ?? null,
  }, { switchType, socketVariant, side, ledOrientation: st.ledOrientation || 'auto_hand' }, anchor);
  // The sockets the plate takes: a part left out (`FaceplatePart.leftOut`) and a bored part have none.
  const sockets = [...keySockets, ...faceplate.sockets];
  const flange: SculptedShellFlange = {
    enabled: st.flangeEnabled, heightMm: st.flangeDropMm, widthMm: st.flangeWidthMm, thicknessMm: st.flangeThicknessMm, holeCount: st.flangeScrewCount,
  };
  // The edits and the baseplate: the one derivation the hook calls too (`sculptedHalfInputParts`).
  const { edits, baseplate } = sculptedHalfInputParts({
    edits: {
      thicknessMm: st.sculptedWallThicknessMm,
      shoulderRadiusMm: st.sculptedShoulderRadiusMm,
      glideDeg: st.sculptedGlideDeg,
      departureDisparity: st.sculptedDepartureDisparity,
      relaxPasses: st.sculptedWallSmoothingPasses,
      footerSmoothingMm: st.sculptedFloorSmoothingMm,
      cavityDepthMm: st.sculptedCavityDepthMm,
      boardHeightMm,
      squareTop: st.sculptedSquareTop && !isSculptedBoard(board), squareEase: st.sculptedSquareEase / 100, squareBarPitchDeg: st.sculptedSquareBarPitchDeg, squarePocketSlopeDeg: st.sculptedSquarePocketSlopeDeg >= 90 ? null : st.sculptedSquarePocketSlopeDeg, squareFine: st.sculptedSquareFine,
      notchMap: modesForBoard(side === 'right' ? st.sculptedNotchMapRight : st.sculptedNotchMapLeft, board.id),
    },
    flangeEnabled: st.flangeEnabled,
    // The sculpted plate is the case top, its screws the baseplate joint's (as the hook reads them).
    standoffScrewSize: st.baseplateScrewSize,
    baseplateThicknessMm: st.baseplateThicknessMm,
    screwHeadStyle: st.baseplateScrewHeadStyle,
    feet: feetSettingsOf(st),
    placedFeet: side === 'right' ? st.placedFeetRight : st.placedFeetLeft,
    mountLegAt: side === 'right' ? st.mountLegAtRight : st.mountLegAtLeft,
    fastenerMinCount: st.fastenerMinCount,
    // Read as the hook reads them (the initial state is screws).
    fastenerMode: st.fastenerMode,
    magnetSize: st.magnetSize,
    insertBoreToleranceMm: st.insertBoreToleranceMm,
    magnetSeatToleranceMm: st.magnetSeatToleranceMm,
  });
  return { st, boardHeightMm, switchType, socketUrl, socketVariant, socketDepthMm, nodes, sockets, faceplate: faceplate.parts, faceplateKeys: faceplate.frames, anchor, flange, edits, baseplate };
}

/** The half's socket template (the placeholders' board, and every socket file the keys mount,
 * whole, for the full case) from the socket GLBs' bytes; the caller disposes it. */
export function makePlateCheckSocket(input: PlateCheckHalfInput, d: PlateCheckHalfDerived): SculptedSocketTemplate {
  const { mf, side } = input;
  const { st, socketVariant, socketDepthMm, switchType, sockets } = d;
  const ledOrientation = st.ledOrientation || 'auto_hand';
  const { paths, unresolved } = socketBodyPaths(sockets, { switchType, socketVariant, side, ledOrientation });
  if (unresolved.length) throw new Error(`the socket of ${unresolved.map((u) => u.keyId).join(', ')} resolves no scanned band: ${unresolved[0].reason}`);
  const bodies = new Map(paths.map((path) => [
    socketFileKey(path), parseSocketGlb(bufferOf(input.readAsset(path)), mf, socketDepthMm, path),
  ]));
  return sculptedSocketTemplate(
    side,
    switchType,
    { socketVariant, ledOrientation },
    bodies,
  );
}
