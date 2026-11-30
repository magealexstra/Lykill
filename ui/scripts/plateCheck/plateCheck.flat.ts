/**
 * plateCheck.flat.ts -- `plate:check --flat`: a flat-engine half as the app's viewport builds it, for
 * any board the flat engine takes (a hand-wired or PCB board in Flat mode), through `buildFlatPlate`.
 *
 * The app's store is posed as the viewport has it (`poseBoard`: the board, Flat mode, every
 * default), and the params are assembled as `useEnclosureGeometries.hook.ts` and `useEnclosureGeometries.plate.ts`
 * assemble them: the half's nodes (`buildShownHalfNodes`), its sockets, the derived outline, the screws solved by
 * the pre-build read (`readHalf`; the outline grown for them by the larger need of the board's two halves), the plate's fasteners
 * and PCB columns. Two builds, as the app makes them: the SLAB (the slab with the band holes, no socket bodies) and the
 * FULL build (each key's whole socket GLB unioned in, the checks run). The assembly is mirrored here, not shared: the hook
 * is React. A key that takes its own socket (an encoder, another standard's switch) is built as the app builds it
 * (`plateCheck.keySockets.ts`): its body's footprint the plate's hole, its keep-out box the floor's and the bosses'; a PCB
 * board's encoder records (`--encoder`) are such keys, each its rotary part's PCB socket, 1 mm over the PCB.
 *
 * The two halves of a board are read first, each on its own, and a `halves:` line reads their needs
 * (`useEnclosureGeometries.halfLift.ts`): a half whose need is more than 1 mm under the other's is met at the other's
 * need (`meetHalf`). Each half's screws are then solved on its own outline against its own keep-outs on its met floor
 * (`planMetHalf`, `boardAnswers`, the `screws:` line), the same call the app makes. Each half's side is then built
 * once on its answer (`buildSideEnclosure`), the `read:` line printing what the read decided, and every line after it
 * reads that build.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { HoleRecord } from '@/types/keyboardTypes.holes';
import { holesOn, planHoleCuts } from '@/components/viewport/holes/holes.cut';
import { askedHoleRecords, holeStagesLines, holesLine } from './plateCheck.holes';
import { flatWallHoleFrame } from '@/components/viewport/holes/holes.flatFrame';
import { boreHolesOf } from '@/components/viewport/holes/holes.frames';
import type { ManifoldToplevel } from 'manifold-3d';
import type { LykillBoard } from '@/types/lykillBoard';
import { pcbThicknessMmFor } from '@/types/lykillBoard';
import type { KeyNode } from '@/types/keyboardTypes';
import { useKeyboardStore, selectIsPcbRendered } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { resolveRenderBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { isPcbTierBoard } from '@/data/boardLoader';
import { openBoardInStore } from './plateCheck.open';
import { magnetJointFor, resolveInsertHardware, resolveScrewHardware } from '@/data/hardwareCatalog';
import { socketModelHeightMmOf, socketPlateHeightMmOf, switchGeometrySpecOf } from '@/data/switchGeometry';
import { buildShownHalfNodes } from '@/components/viewport/KeyboardCanvas/KeyboardCanvas.keyNodes';
import { selectHalfEngine } from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.halfEngine';
import { flatPlaneRefusal } from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.flatTest';
import {
  buildSideEnclosure, meetHalf, outlineGrowthNeedFor, planKeepOutRaise, planMetHalf, readHalf, readLine,
  type HalfMeet, type HalfRead, type PlanKeepOutRaise, type SideEnclosureInput, type SideEnclosureResult,
} from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.sideBuilder';
import { resolveHalfScrewFrame } from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.sideBuilder/useEnclosureGeometries.sideBuilder.fasteners';
import { isWellPosedBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import { screwEncodersOf } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.mounting';
import { resolvePlateTopDatumZ, resolveSwitchSocketSharedDatumZ } from '@/components/viewport/shell/socketSolid';
import {
  extractPcbBoundary, screwsOnLegs, withBuiltHoles, resolveCaseFloorDatumZ, resolveFlatWallTopZ, resolveRenderedPcbDatum, screwHeadDiameterMm,
} from '@/components/viewport/enclosure';
import { headRecessProfile } from '@/components/viewport/shell/shellHeadRecess';
import { insertHoleProfile } from '@/components/viewport/shell/shellCavity';
import { halfKeepOutPrisms, keyBoxBottomZs } from '@/components/viewport/shell/shellKeepOut';
import { keyCapFloorsOf } from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.sideBuilder/useEnclosureGeometries.sideBuilder.capRule';
import {
  computeSocketCriticalPoints, parseSocketGlb, socketBandRectOf, socketBodyFootprint, socketPlanLoopAt,
} from '@/components/viewport/shell/socketSolid';
import { parseKeySocketBodies, type KeySocketGlb } from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.keySockets';
import { checkTopology } from '@/components/viewport/shell/shellChecks';
import { exportTripwireOf, weldedManifoldOf } from '@/components/viewport/shell/shellExport';
import { deriveFlatOutline, type FlatOutline } from '@/components/viewport/flat/flatOutline';
import { growFlatOutline } from '@/components/viewport/flat/flatEdits/flatEdits.outlineGrowth';
import { resampleLoopDots, type LoopEdits } from '@/components/viewport/shell/shellEdits';
import { resolveEditedPlateOutline } from '@/components/viewport/flat/flatEdits/flatEdits.outline';
import { pcbMountedToFaceplate, underPcbClearanceMinFor, wallHeightMinFor } from '@/components/viewport/flat/flatEdits/flatEdits.caseStack';
import { wallStepsSignature } from '@/components/viewport/flat/flatEdits/flatEdits.wallSteps';
import { partsUnderPcbOf } from '@/components/viewport/flat/flatEdits/flatEdits.partsUnderPcb';
import {
  buildFlatPlate, faceplateHeadPadFor, flatPlateHeadSeat, resolveFlatPlateFasteners, resolveFlatPlateRimMm, socketOffTopLine, type FlatPlatePcbMount,
} from '@/components/viewport/flat/flatPlate';
import { bufferGeometryToManifold } from '@/components/viewport/manifold/manifoldBufferGeometry';
import { deepestKeySocketMm } from '@/components/viewport/keyModels/keyModels.keyPart';
import { resolveSocketModelPath } from '@/components/viewport/keyModels/keyModels.socketPaths';
import {
  halfLiftMm, halfNeedMm, remeetLiftMm, remeetLine, remeetNeedMm, remeetShortLines,
} from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.halfLift';
import { deleteSwitches, partClearanceLines, settle, withoutLabel } from './plateCheck.ergonomic';
import { evaluatePairwiseBodyCollisions } from '@/components/viewport/validation/pairwiseBodySolver';
import { partBodiesOf } from '@/components/viewport/mountToWall/mountToWall.box';
import {
  autoAttachedPartLines, exportPartsLine, plateCheckFaceplate, plateCheckFlatPrints, plateCheckMountLines, plateCheckMounts, plateCheckPartList, type PlateCheckParts, type WallEdit,
} from './plateCheck.mount';
import { faceplatePartLine } from '@/components/viewport/mountToWall/mountToWall.faceplate';
import { HALF_ORIGIN } from '@/components/viewport/mountToWall/mountToWall.anchor';
import { encoderFloorDropMm } from '@/components/viewport/flat/flatEdits/flatEdits.caseStack';
import type { MountToWallInput } from '@/components/viewport/mountToWall/mountToWall.types';
import { partsOnLoad } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { plateCheckEncoderNodes, plateCheckKeySockets } from './plateCheck.keySockets';
import { controllerOf } from '@/data/wallPartKinds';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import { keysInPcbBoxCut, pcbCutsOf } from '@/components/viewport/mountToWall/mountToWall.pcbCut';
import { selectIsPcbRendered as pcbRenderedOf } from '@/stores/keyboardStore';
import { selectFlatTentDeg, selectFlatTiltDeg } from '@/stores/keyboardStore/helpers';
import { type StoreState, type FlatHalfInputs, topologyReading, checkBaseplate, checkTent } from './plateCheck.flatBaseplate';
import { plateCheckRest, plateCheckRestPair } from './plateCheck.rest';
import type { LykillSide } from '@/types/lykillBoard.side';

/** Puts the store in the pose the viewport shows `boardId` in at its defaults (Flat mode: the ergonomic pose is
 * `plateCheck.ergonomic.ts`'s) and the switches `without` names deleted as the app deletes a key (`deleteSwitches`). */
async function poseBoard(boardId: string, without: readonly string[]): Promise<{ board: LykillBoard; renderBoard: LykillBoard }> {
  await openBoardInStore(boardId);
  // A hand-wired (layouts-tier) board is shown unlocked by Matrix's Custom levels (no PCB, `useStandardPcb`
  // false); only a PCB-tier board is in PCB mode. The check poses it the same way.
  if (!isPcbTierBoard(boardId)) useKeyboardStore.getState().setCustomErgoUnlocked(true);
  await settle();
  deleteSwitches(boardId, without);
  const board = useBoardStore.getState().activeBoard;
  if (!board || board.id !== boardId) throw new Error(`the store did not load ${boardId}`);
  const renderBoard = resolveRenderBoard(useKeyboardStore.getState(), board);
  return { board, renderBoard };
}

/** The half's inputs, or the reason the flat engine does not build it. */
function flatHalfInputs(
  mf: ManifoldToplevel, s: StoreState, pose: { board: LykillBoard; renderBoard: LykillBoard },
  side: 'left' | 'right', body: LykillSide, socketBody: { halfExtentXMm: number; halfExtentYMm: number },
  readAsset: (urlPath: string) => Uint8Array,
): FlatHalfInputs | string {
  const { board, renderBoard } = pose;
  const { switchType, socketVariant } = s;
  const nodes = buildShownHalfNodes(side, body, { ...s, isFlatBoard: true } as unknown as Parameters<typeof buildShownHalfNodes>[2], board, renderBoard);
  if (nodes.length === 0) return `no keys for the ${side} half`;
  const engine = selectHalfEngine(board, isWellPosedBoard(s, board));
  if (engine !== 'flat') return `not the flat engine's (the ${engine} engine builds this half): use --ergonomic or no flag`;
  const refusal = flatPlaneRefusal(nodes);
  if (refusal) return `the ${side} half's plate fails to build: ${refusal.message}`;

  const isPcbRendered = selectIsPcbRendered(s);
  // The switch's base (the sockets are made at it) and the plate's top (the board socket's top face), as
  // `useEnclosureGeometries.perimeter.hook.ts` reads them.
  const switchBaseZ = resolveSwitchSocketSharedDatumZ(s.useStandardPcb, switchType, s.plateZDelta);
  const socketMountZ = resolvePlateTopDatumZ(s.useStandardPcb, switchType, socketVariant, s.plateZDelta);
  const plateHeightMm = socketPlateHeightMmOf(socketVariant, switchType);
  const rimThicknessMm = resolveFlatPlateRimMm({ plateHeightMm, hasPcb: s.useStandardPcb, storedRimMm: s.rimThicknessMm });
  // The half's keys and a PCB board's encoder records are sockets alike; a key that takes its own socket is redrawn at its body.
  const socketNodes = [...nodes, ...plateCheckEncoderNodes(s, board, side, body, nodes, switchBaseZ)];
  const rawKeySockets = socketNodes.map((n) => computeSocketCriticalPoints(n, { switchType, socketVariant }, switchBaseZ));
  const own = plateCheckKeySockets(mf, s, side, socketNodes, rawKeySockets, readAsset);
  // The parts set in the faceplate, a hand-wired board's: each a socket of the plate at its seat, its top the collar datum.
  const faceplate = isPcbRendered || isPcbTierBoard(board.id)
    ? { parts: [], sockets: [], glbs: new Map<string, KeySocketGlb>(), boxes: new Map() }
    : plateCheckFaceplate(mf, renderBoard, side, s.parts, rawKeySockets, readAsset, socketMountZ);
  const sockets = [...own.sockets, ...faceplate.sockets];
  const ownGlbs = new Map([...own.glbs, ...faceplate.glbs]);
  const keyBoxes = new Map([...own.boxes, ...faceplate.boxes]);
  const pcbBoundary = withBuiltHoles(
    extractPcbBoundary({ side, boardMetadata: board }), s.unbuiltHolesByBoard[board.id]?.[body], s.addedHolesByBoard[board.id]?.[body],
  );
  const contour = pcbBoundary.centeredContour2D;
  const alignedPcbContour = contour.length >= 3 ? contour.map((p) => ({ x: p.x, y: p.y })) : null;
  const outline = deriveFlatOutline(mf, sockets, alignedPcbContour ?? undefined, {
    wallThicknessMm: s.wallThicknessMm, plateRimMm: s.plateRimMm, pcbMarginMm: s.pcbToleranceMarginMm, boardId: board.id, side,
  });
  if (!outline) return `no outline derived for the ${side} half`;

  const faceScrewSize = s.faceplateScrewSize;
  const baseScrewSize = s.baseplateScrewSize;
  const baseHeadStyle = s.baseplateScrewHeadStyle;
  const headRecess = headRecessProfile(resolveScrewHardware(baseScrewSize), baseHeadStyle);
  const pcbMountDestination = pcbMountedToFaceplate({ pcbMountDestination: s.pcbMountDestination, switchType, faceplateScrewSize: faceScrewSize, insertBoreToleranceMm: s.insertBoreToleranceMm })
    ? 'faceplate' as const : 'baseplate' as const;
  const pcbColumnDatum = isPcbRendered ? resolveRenderedPcbDatum(switchType, pcbThicknessMmFor(board, side)) : null;
  // The case floor as `CaseMeshRenderer` resolves it.
  const wallTopZ = resolveFlatWallTopZ({ useStandardPcb: s.useStandardPcb, switchType, plateZDelta: s.plateZDelta, socketVariant, rimThicknessMm: s.rimThicknessMm });
  const wallHeightMinMm = wallHeightMinFor({
    faceplateScrewSize: s.faceplateScrewSize, baseplateScrewSize: s.baseplateScrewSize, insertBoreToleranceMm: s.insertBoreToleranceMm,
    baseplateScrewHeadStyle: s.baseplateScrewHeadStyle, switchType, socketVariant,
    draftAngle: s.draftAngle, pcbMountDestination: s.pcbMountDestination, baseplateFastenerMode: s.fastenerMode,
    hasPcb: isPcbRendered, baseplateThicknessMm: s.baseplateThicknessMm,
    faceplateScrewHeadStyle: s.faceplateScrewHeadStyle, useStandardPcb: s.useStandardPcb, rimThicknessMm: s.rimThicknessMm, hiddenFaceplateScrews: s.hiddenFaceplateScrews,
    hasRubberFeet: s.hasRubberFeet, legsEnabled: s.legsEnabled,
  });
  const caseFloorZ = resolveCaseFloorDatumZ({
    isPcbRendered, nodes, switchType, pcbThicknessMm: pcbThicknessMmFor(board, side), underPcbClearanceMm: s.underPcbClearanceMm,
    baseplateThicknessMm: s.baseplateThicknessMm, minCavityHeightMm: s.minCavityHeightMm, socketVariant, wallHeightMinMm, wallTopZ,
  });
  // A key's own socket and a part set in the faceplate drop the floor under their keep-out box
  // (`useEnclosureGeometries.halfInput.hook.ts`).
  const keyBoxBottoms = keyBoxBottomZs(sockets, keyBoxes);
  const encoderDropMm = encoderFloorDropMm(caseFloorZ + s.baseplateThicknessMm, keyBoxBottoms.filter((z): z is number => z !== null));
  const floorDatumZ = caseFloorZ - encoderDropMm;
  // The Cavity Depth slider over its minimum, as `useEnclosureGeometries.halfInput.hook.ts` reads it.
  const clearanceMinMm = underPcbClearanceMinFor({ ...s, baseplateFastenerMode: s.fastenerMode, hasPcb: isPcbRendered, partsUnderPcb: partsUnderPcbOf(board, s) });
  const halfInput: SideEnclosureInput = {
    side, wallThicknessMm: s.wallThicknessMm, draftAngleDeg: s.draftAngle, switchType, floorDatumZ,
    depthOverMinimumMm: Math.max(0, s.underPcbClearanceMm - clearanceMinMm), boardMetadata: board, socketMountZ,
    faceplateBottomZ: socketMountZ - rimThicknessMm, faceplateTopZ: socketMountZ, baseplateThicknessMm: s.baseplateThicknessMm, pcbBoundary, pcbMountDestination,
    faceplateScrewSize: faceScrewSize, baseplateScrewSize: baseScrewSize, insertBoreToleranceMm: s.insertBoreToleranceMm,
    pcbColumnDatum,
    socketFootprints: sockets.map((sk) => { const box = keyBoxes.get(sk.keyId); return box ? socketPlanLoopAt(box.planLoop, sk) : socketBodyFootprint(socketBody, sk); }),
    socketKeepOutBottomZs: keyBoxes.size ? keyBoxBottoms : null,
    screwEncoders: screwEncodersOf(sockets),
    keepOutPrisms: halfKeepOutPrisms({ sockets, switchType, socketVariant, keyBoxes }),
    capFloors: keyCapFloorsOf(sockets, nodes, { switchType, socketVariant, keycapProfile: s.defaultKeycapProfile }), socketVariant,
    socketDepthMm: deepestKeySocketMm(nodes, { switchType, socketVariant }),
    baseplateRecessMouthRadiusMm: headRecess.mouthRadiusMm,
    baseplateHeadDiameterMm: screwHeadDiameterMm(resolveScrewHardware(baseScrewSize), baseHeadStyle),
    baseplateRecessDepthMm: headRecess.depthMm,
    magnetJoint: magnetJointFor(s.fastenerMode, s.magnetSize, s.magnetSeatToleranceMm), baseplateScrewsOnLegs: screwsOnLegs(s), mf,
    screwPerimeterMode: s.screwPerimeterMode, hiddenFaceplateScrews: s.hiddenFaceplateScrews === true,
    // The pad under each faceplate screw where the plate is too thin to hold the head.
    faceplateHeadPad: faceplateHeadPadFor({ ...s, faceplateScrewSize: faceScrewSize, socketVariant, switchType }),
  };
  return {
    side, nodes, sockets, ownGlbs, faceplate: faceplate.parts, outline, halfInput, socketMountZ, plateTopZMm: socketMountZ, rimThicknessMm, encoderDropMm,
    pcbHoles: pcbDrilledOrMounted(pcbBoundary.mountingHoles), pcbColumnTopZ: pcbColumnDatum?.topZ ?? null,
    socketUrl: resolveSocketModelPath(socketVariant, switchType, side, s.ledOrientation || 'auto_hand'), socketVariant, switchType,
    stackLine: `stack: slab ${rimThicknessMm.toFixed(2)} mm, wall height floor ${wallHeightMinMm.toFixed(1)} mm, under-PCB floor `
      + `${underPcbClearanceMinFor({ ...s, switchType, socketVariant, baseplateFastenerMode: s.fastenerMode, hasPcb: isPcbRendered }).toFixed(1)} mm, clearance ${s.underPcbClearanceMm.toFixed(1)} mm`,
  };
}

function pcbDrilledOrMounted(holes: readonly { x: number; y: number }[] | undefined): { x: number; y: number }[] {
  return (holes ?? []).map((h) => ({ x: h.x, y: h.y }));
}

/** The dot grid of an edited outline, the store's `borderDotCount`. */
const BORDER_DOTS = 32;

/** The record of dragging the grid dot nearest `edit`'s point (the Walls tab's drag) on the loop `derived`. */
function wallEditRecord(derived: Pick<FlatOutline, 'outer' | 'derivationKey'>, edit: WallEdit, side: 'left' | 'right'): LoopEdits {
  const dots = resampleLoopDots(derived.outer, null, BORDER_DOTS, { mirrorX: side === 'right' });
  const near = dots.reduce((a, b) => (Math.hypot(b.x - edit.x, b.y - edit.y) < Math.hypot(a.x - edit.x, a.y - edit.y) ? b : a));
  return { derivationKey: derived.derivationKey, displacements: [{ t: near.t, d: edit.offsetMm, s: edit.tangentMm }] };
}

/** The plate may share this much volume with the walls and bosses, mm3: the mating faces' noise. */
const PLATE_IN_CASE_MAX_MM3 = 0.01;

/** The volume the plate shares with the case's parts under it (0 where they only meet), mm3. */
function plateInCaseMm3(mf: ManifoldToplevel, plate: import('manifold-3d').Manifold, parts: readonly (import('three').BufferGeometry | null | undefined)[]): number {
  let total = 0;
  for (const geometry of parts) {
    if (!geometry || (geometry.getAttribute('position')?.count ?? 0) === 0) continue;
    const part = bufferGeometryToManifold(geometry, mf);
    const shared = plate.intersect(part);
    total += shared.getProperties().volume;
    shared.delete();
    part.delete();
  }
  return total;
}

interface FlatCheckIo {
  read: (relPath: string) => Uint8Array | null;
  log: (line: string) => void;
}

/** A half's pre-build read as the app reads it, and what the check reads beside it. */
interface FlatHalfWalls {
  read: HalfRead;
  mounts: MountToWallInput[];
  /** The parts the mounts were made from. */
  parts: PartInstance[];
  pcbBoard: boolean;
  pcbCut: ReturnType<typeof pcbCutsOf>;
  edited: ReturnType<typeof resolveEditedPlateOutline>;
  /** Whether the half's faceplate screws were placed by the user. */
  userPlaced: boolean;
  bump: boolean;
  /** The Cutter's holes asked (`--hole`), as the half's records, and the side's input with none. */
  holes: HoleRecord[];
  withoutHoles: SideEnclosureInput;
}

/** The parts of one flat half (`--mcu`, `--trrs`, `--switch`, else the store's) and their mounts on the walls (none on a
 * PCB board; `--seat` stands the MCU on the asked seat), as the growth and the walls read them. */
function flatHalfParts(
  mf: ManifoldToplevel, s: StoreState, pose: { board: LykillBoard; renderBoard: LykillBoard }, side: 'left' | 'right', io: FlatCheckIo, parts: PlateCheckParts,
) {
  const pcbBoard = pcbRenderedOf(s) || isPcbTierBoard(pose.board.id);
  const list = plateCheckPartList(pcbBoard ? partsOnLoad(pose.renderBoard, s).parts : s.parts, parts, 'flat');
  const readAsset = (urlPath: string): Uint8Array => {
    const bytes = io.read(urlPath.replace(/^\//, ''));
    if (!bytes) throw new Error(`asset ${urlPath} not found`);
    return bytes;
  };
  const mounts = pcbBoard ? [] : plateCheckMounts(mf, pose.renderBoard, side, list, readAsset, 'flat', HALF_ORIGIN);
  // `--seat`: the MCU named stands on the asked wall seat, in place of its landing point.
  if (parts.seat && !pcbBoard) mounts.forEach((mount, i) => { if (mount.kind === 'mcu') mounts[i] = { ...mount, seat: parts.seat! }; });
  return { pcbBoard, list, controller: controllerOf(list), mounts };
}

/**
 * The pre-build read of one flat half (`useEnclosureGeometries.walls.hook.ts`): the parts on the walls (`--mcu`,
 * `--trrs`, `--switch`, else the store's: each mount joined to the walls on a hand-wired board, or the plate cut over the
 * MCU on a PCB board), the outline grown and edited, the screws, then `readHalf`.
 */
function readFlatHalfWalls(
  mf: ManifoldToplevel, s: StoreState, pose: { board: LykillBoard; renderBoard: LykillBoard }, half: FlatHalfInputs,
  growthMm: number, io: FlatCheckIo, parts: PlateCheckParts,
): FlatHalfWalls {
  const { side } = half;
  const { pcbBoard, list, mounts } = flatHalfParts(mf, s, pose, side, io, parts);
  const pcbCut = pcbCutsOf(pose.renderBoard, side, { parts: list, partSeatsByBoard: s.partSeatsByBoard }, pcbBoard, half.switchType, half.plateTopZMm);
  const { outline: grown, failure: growthFailure } = growthMm > 0 ? growFlatOutline(mf, half.outline, growthMm) : { outline: half.outline, failure: null };
  // Bump at Screws builds the case on the derived outline and chooses the screws on the grown one.
  const bump = s.screwPerimeterMode === 'bump';
  const edited = parts.wallEdit
    ? resolveEditedPlateOutline(bump ? half.outline : grown, wallEditRecord(bump ? half.outline : grown, parts.wallEdit, side), side, BORDER_DOTS)
    : resolveEditedPlateOutline(bump ? half.outline : grown, null, side, 0);
  const plateOutline = edited.outline;
  // The faceplate's one placement is in the left half's frame; a right half takes it mirrored.
  const explicit = (s.fastenerPositions ?? []).map((f) => (side === 'right' ? { ...f, x: -f.x } : f));
  const explicitBase = (side === 'right' ? s.baseplateFastenerPositionsRight : s.baseplateFastenerPositionsLeft) ?? [];
  // `--wall-bottom-edit`: the record is made on the bottom loop a first read publishes, as the dots gizmo seeds its own.
  let bottomEdits: LoopEdits | null = null;
  let wallHoles: HoleRecord[] = [];
  let withoutHoles: SideEnclosureInput | null = null;
  const readWalls = (mounts: MountToWallInput[]) => {
    const input: SideEnclosureInput = {
      ...half.halfInput,
      faceplateContour2D: plateOutline.outer,
      wallBottom: { edits: bottomEdits, plateDerivationKey: plateOutline.derivationKey, dotCount: bottomEdits ? BORDER_DOTS : 0 },
      fasteners: explicit.length > 0 ? explicit.map((f) => ({ x: f.x, y: f.y, style: f.style })) : undefined,
      baseplateFasteners: explicitBase.length > 0 ? explicitBase.map((f) => ({ x: f.x, y: f.y, style: f.style })) : undefined,
      plateEdit: edited.fastenerInput, hardware: true, screwOuter: bump ? grown.outer : null, outlineGrowthFailure: growthFailure,
      mounts, pcbCuts: pcbCut.cuts,
    };
    withoutHoles = input;
    return readHalf(wallHoles.length ? { ...input, wallHoles } : input);
  };
  let read = readWalls(mounts);
  if (parts.wallBottomEdit && read.rings) {
    const { derived, derivationKey } = read.rings.rings.published;
    bottomEdits = wallEditRecord({ outer: derived, derivationKey }, parts.wallBottomEdit, side);
    read = readWalls(mounts);
  }
  // The holes start where the chip starts them, on the walls read with none (a wall hole clear of the parts' keep-outs);
  // each bored part's bore laid on the walls read as the app lays it (`boreHolesOf`).
  const holes = [...askedHoleRecords(parts.holes ?? [], side, plateOutline.outer, half.halfInput.floorDatumZ, half.halfInput.faceplateBottomZ, flatWallHoleFrame(read)),
    ...boreHolesOf(half.faceplate.flatMap((fp) => fp.bore ?? []), { plate: null, wall: flatWallHoleFrame(read), base: null }, side)];
  wallHoles = holesOn(holes, 'wall', side);
  if (wallHoles.length) read = readWalls(mounts);
  return { read, mounts, parts: list, pcbBoard, pcbCut, edited, userPlaced: explicit.length > 0, bump, holes, withoutHoles: withoutHoles! };
}

/** A half as the board answers it: the read its side is built on, how it met the other half (`null` with none), and
 * the `screws:` line. */
interface HalfOnBoard {
  answer: HalfRead;
  meet: { ownNeedMm: number; otherNeedMm: number; liftMm: number | null } | null;
  screwsLine: string;
  /** The red lines of the boss keep-out raise still asked after the meet again (`remeetShortLines`); none: none asked. */
  shortLines: string[];
}

const holesText = (holes: readonly { x: number; y: number }[]): string => holes.map((h) => `(${h.x.toFixed(2)}, ${h.y.toFixed(2)})`).join(' ');

/**
 * ONE ROUND on the halves met at `met`: each half's plan solves its own screws on its own outline against its own
 * keep-outs on its met floor (`planMetHalf`), as the app's `answerStage` does.
 */
function boardRound(met: ReadonlyMap<'left' | 'right', { meet: HalfMeet; info: HalfOnBoard['meet'] }>): Map<'left' | 'right', HalfOnBoard | string> {
  const out = new Map<'left' | 'right', HalfOnBoard | string>();
  for (const [side, { meet, info }] of met) {
    const answer = planMetHalf(meet);
    out.set(side, {
      answer, meet: info, shortLines: [],
      screwsLine: `screws: solved on this half's own outline against ${answer.plan?.keepOuts.length ?? 0} keep-out(s) of its own and `
        + `${answer.input.screwEncoders.length} encoder(s); faceplate ${holesText(answer.plan?.faceHoles ?? [])}; baseplate ${holesText(answer.plan?.baseDefaults ?? [])}`,
    });
  }
  return out;
}

/** The keep-out raise each half's answer asks on its met floor (none for a half that failed or plans no screws). */
function boardShorts(round: ReadonlyMap<'left' | 'right', HalfOnBoard | string>): Map<'left' | 'right', PlanKeepOutRaise> {
  const out = new Map<'left' | 'right', PlanKeepOutRaise>();
  for (const [side, a] of round) {
    if (typeof a !== 'string' && a.answer.plan) out.set(side, planKeepOutRaise(a.answer.input, a.answer.plan));
  }
  return out;
}

const shortText = (shorts: ReadonlyMap<'left' | 'right', PlanKeepOutRaise>): string =>
  (['left', 'right'] as const).filter((s) => shorts.has(s)).map((s) => `${s} ${shorts.get(s)!.raiseMm.toFixed(2)} mm`).join(', ');

/**
 * THE MEET, THE SCREWS AND THE MEET AGAIN, as the app makes them (`useEnclosureGeometries.walls.hook.ts`): each
 * half's screws on the halves met by their asked needs (`boardRound`); their baseplate bosses' keep-out raise read on
 * each met floor (`planKeepOutRaise`); where a half asks any, the halves met again by their met drops and those raises
 * (`remeetNeedMm`, `remeetLiftMm`) and each half's screws solved once more there. A raise still asked then is the half's
 * red line (`shortLines`), never a third meet.
 */
function boardAnswers(
  raw: ReadonlyMap<'left' | 'right', FlatHalfWalls | string>, encoderDropMm: (side: 'left' | 'right') => number,
): Map<'left' | 'right', HalfOnBoard | string> {
  const needOf = (side: 'left' | 'right'): number | null => {
    const walls = raw.get(side);
    return walls === undefined ? null : typeof walls === 'string' ? 0 : halfNeedMm(walls.read.raiseMm, encoderDropMm(side));
  };
  const met = new Map<'left' | 'right', { meet: HalfMeet; info: HalfOnBoard['meet'] }>();
  for (const [side, walls] of raw) {
    if (typeof walls === 'string') continue;
    const ownNeedMm = needOf(side)!;
    const otherNeedMm = needOf(side === 'left' ? 'right' : 'left');
    const liftMm = otherNeedMm === null ? null : halfLiftMm(ownNeedMm, otherNeedMm, encoderDropMm(side));
    met.set(side, { meet: meetHalf(walls.read, liftMm), info: otherNeedMm === null ? null : { ownNeedMm, otherNeedMm, liftMm } });
  }
  const first = boardRound(met);
  const shorts = boardShorts(first);
  const asking = [...shorts.values()].some((s) => s.raiseMm > 0);
  if (!asking) {
    for (const a of first.values()) if (typeof a !== 'string') a.screwsLine += `; keep-out check on the met floors: ${shortText(shorts)}: the plan stands`;
    return first;
  }
  // THE MEET AGAIN: each half's need its met drop and its bosses' raise; each half's screws solved again there.
  const needAgain = new Map<'left' | 'right', number>();
  for (const [side, a] of first) {
    if (typeof a !== 'string') needAgain.set(side, remeetNeedMm(a.answer.raiseMm, shorts.get(side)?.raiseMm ?? 0, encoderDropMm(side)));
  }
  const metAgain = new Map<'left' | 'right', { meet: HalfMeet; info: HalfOnBoard['meet'] }>();
  for (const [side, entry] of met) {
    const own = needAgain.get(side);
    if (own === undefined) continue;
    const other = needAgain.get(side === 'left' ? 'right' : 'left') ?? own;
    const dropMm = remeetLiftMm(own, other, encoderDropMm(side));
    const read = entry.meet.read;
    const meet = Math.abs(dropMm - read.raiseMm) < 1e-9 ? meetHalf(read, null) : meetHalf(read, dropMm, remeetLine(dropMm, shorts.get(side)?.raiseMm ?? 0));
    metAgain.set(side, { meet, info: entry.info });
  }
  const second = boardRound(metAgain);
  const shortsAgain = boardShorts(second);
  const againLine = `keep-out check on the met floors: ${shortText(shorts)}: met again at needs `
    + (['left', 'right'] as const).filter((s) => needAgain.has(s)).map((s) => `${s} ${needAgain.get(s)!.toFixed(2)} mm`).join(', ')
    + `; checked again: ${shortText(shortsAgain)}`;
  for (const [side, a] of second) {
    if (typeof a === 'string') continue;
    a.screwsLine += `; ${againLine}`;
    a.shortLines = remeetShortLines(shortsAgain.get(side));
  }
  return second;
}

/** One flat half built (slab, then full) and checked: its lines are logged; true when it passes. */
async function checkFlatHalf(
  mf: ManifoldToplevel, s: StoreState, pose: { board: LykillBoard; renderBoard: LykillBoard }, half: FlatHalfInputs,
  asked: FlatHalfWalls, onBoard: HalfOnBoard, growthMm: number,
  io: FlatCheckIo, label: string, tent: { tentDeg: number; tiltDeg: number } | null, rest: boolean | 'pair',
): Promise<{ pass: boolean }> {
  const { side } = half;
  // The side is built once on the answer the board made for it (`boardAnswers`): met at the other half's need, its
  // screws the board's.
  const { answer, meet } = onBoard;
  const enclosure: SideEnclosureResult = buildSideEnclosure(answer);
  const { mounts, parts, pcbBoard, pcbCut, edited, userPlaced, bump, holes } = asked;
  if (holes.length) {
    io.log(`  ${holesLine(holes)}`);
    for (const line of holeStagesLines(mf, asked.withoutHoles, asked.read.input)) io.log(`  ${line}`);
  }
  const plateOutline = edited.outline;
  const socketBytes = io.read(half.socketUrl.replace(/^\//, ''));
  if (!socketBytes) throw new Error(`asset ${half.socketUrl} not found`);
  const buffer = socketBytes.buffer.slice(socketBytes.byteOffset, socketBytes.byteOffset + socketBytes.byteLength) as ArrayBuffer;
  const body = parseSocketGlb(buffer, mf, socketModelHeightMmOf(half.socketVariant, half.switchType), half.socketUrl);
  const keyBodies = parseKeySocketBodies(mf, half.ownGlbs);
  try {
    if (meet !== null) {
      const { ownNeedMm, otherNeedMm, liftMm } = meet;
      io.log(`  halves: needs ${side} ${ownNeedMm.toFixed(2)} mm, other ${otherNeedMm.toFixed(2)} mm, difference ${Math.abs(otherNeedMm - ownNeedMm).toFixed(2)} mm; `
        + (liftMm === null ? 'this half not lifted' : `this half lifted by ${(otherNeedMm - ownNeedMm).toFixed(2)} mm, to the other's need (floor z ${(enclosure.floorDatumZ ?? half.halfInput.floorDatumZ).toFixed(2)})`));
    }
    io.log(`  ${onBoard.screwsLine}`);
    // A raise still asked after the meet again is the bar's red line: the half fails.
    for (const line of onBoard.shortLines) io.log(`  screws: SHORT ${line}`);
    io.log(`  read: ${readLine(answer)}`);
    if (pcbBoard) {
      for (const cut of pcbCut.cuts) {
        if (cut.portOnly) { io.log(`  pcb part: ${cut.line}`); continue; }
        const inWindow = keysInPcbBoxCut(cut, half.sockets, half.switchType, half.socketVariant);
        // Where its first port faces in the half's frame (with none, its measured mouth): two mirrored halves face (-x, y) and (x, y).
        const port = cut.openings[0];
        const axis = port?.axis ?? cut.facing ?? null;
        const c = Math.cos(cut.rotationRad), sn = Math.sin(cut.rotationRad);
        const facing = axis ? `, its ${port ? port.name : 'mouth'} facing (${(axis[0] * c - axis[1] * sn).toFixed(3)}, ${(axis[0] * sn + axis[1] * c).toFixed(3)})` : '';
        io.log(`  pcb part: ${cut.name} at (${cut.x.toFixed(3)}, ${cut.y.toFixed(3)})${facing}, its box's top z ${cut.topZ.toFixed(2)}, the plate's top z ${half.plateTopZMm.toFixed(2)}: ${cut.line}; ${inWindow.length ? `the cut takes the socket of ${inWindow.join(', ')} (a collision)` : 'no socket in the cut'}`);
      }
      for (const failure of pcbCut.failures) io.log(`  pcb part: ${failure.message}`);
      if (pcbCut.cuts.length + pcbCut.failures.length === 0) io.log('  pcb part: the file names none for this half, no cut');
      for (const line of enclosure.pcbCutLines ?? []) io.log(`  pcb cut: ${line}`);
      io.log(`  ${exportPartsLine(pose.board, { parts, isSplit: s.isSplit })}`);
    } else {
      for (const line of plateCheckMountLines(enclosure.mounts ?? [], mounts)) io.log(`  ${line}`);
      for (const fp of half.faceplate) io.log(`  ${faceplatePartLine(fp)}`);
      io.log(`  ${exportPartsLine(pose.board, s)}`);
      // The bar's key-against-part lines, as the bar reads the half (`useViewportValidation`).
      const partBodies = partBodiesOf(Object.fromEntries((enclosure.mounts ?? []).map((r) => [r.id, r])), parts, side, 'flat');
      const barOptions = {
        switchType: half.switchType, keycapProfile: s.defaultKeycapProfile, socketVariant: half.socketVariant, isFlatBoard: true,
        columnSpacing: s.columnSpacing, rowSpacing: s.rowSpacing,
        capDatumLiftMm: s.useStandardPcb ? switchGeometrySpecOf(half.switchType).glbModelOriginOffsetZMm : 0,
        fileSwitches: pose.renderBoard.switches, partBodies: { [side]: partBodies },
      };
      for (const line of partClearanceLines(evaluatePairwiseBodyCollisions(half.nodes, side, barOptions.capDatumLiftMm, barOptions).collisions, partBodies)) io.log(`  ${line}`);
    }
    for (const report of enclosure.mounts ?? []) for (const line of report.log) io.log(`  ${line}`);
    // Where the bosses stand (they keep off the MCU mount's body), and the floor the half stands on.
    const at = (fs: readonly { x: number; y: number }[]): string => fs.map((f) => `(${f.x.toFixed(2)}, ${f.y.toFixed(2)})`).join(' ');
    io.log(`  bosses: faceplate ${at(enclosure.faceplateFasteners)}; baseplate ${at(enclosure.fasteners)}; floor z ${(enclosure.floorDatumZ ?? half.halfInput.floorDatumZ).toFixed(2)}`);
    const failures = enclosure.bossFailures;
    io.log(`  boss collisions: ${failures.length}${failures.length ? `: ${failures.map((line) => line.message).join('; ')}` : ''}`);
    // THE CAP RULE, as the walls step reads it.
    const strikes = enclosure.capStrikes ?? [];
    io.log(`  cap rule: ${strikes.length ? strikes.map((k) => `${k.keyId} ${k.depthMm.toFixed(2)} mm`).join('; ') : 'no key strikes the case'}`);
    io.log(`  ${half.stackLine}`);
    // The joints' air gaps, the boss's box on each attachment face, as the build sizes them.
    const gapFrame = resolveHalfScrewFrame(half.halfInput);
    io.log(`  air gaps: the baseplate boss's face ${(gapFrame.baseplateSeatMm - gapFrame.baseplateScrewColumn.heightMm).toFixed(2)} mm over its ${gapFrame.baseplateScrewColumn.kind} column; `
      + `${gapFrame.hidden ? 'the hidden screw\'s stadium' : 'the faceplate boss'} ${(gapFrame.hidden ? gapFrame.hidden.flatZ - gapFrame.hidden.run.topZ - gapFrame.hidden.rule.thicknessMm : gapFrame.topZ - (half.halfInput.faceplateHeadPad?.dropMm ?? 0) - gapFrame.faceBossTopZ).toFixed(2)} mm under ${gapFrame.hidden ? 'the plate\'s insert column' : half.halfInput.faceplateHeadPad ? 'the plate\'s pad' : 'the plate'}`);
    const faceScrewSize = s.faceplateScrewSize;
    const hidden = enclosure.hiddenScrews ?? null;
    const fasteners = resolveFlatPlateFasteners(enclosure.faceplateFasteners, faceScrewSize, userPlaced ? 'user' : 'solved', {
      style: s.faceplateScrewHeadStyle,
      hidden: hidden ? { flatZ: hidden.flatZ, columnRadiusMm: hidden.rule.columnRadiusMm, cavity: hidden.rule.cavity } : null,
    });
    const faceSpec = resolveInsertHardware(faceScrewSize, s.insertBoreToleranceMm);
    const pcbMount: FlatPlatePcbMount | null = half.pcbColumnTopZ !== null && half.halfInput.pcbMountDestination === 'faceplate' && half.pcbHoles.length > 0
      ? { holes: half.pcbHoles, insert: { flatZ: half.pcbColumnTopZ, columnRadiusMm: faceSpec.bossOuterDiameter / 2, cavity: insertHoleProfile(faceSpec) } }
      : null;
    const builtOutline = enclosure.plateOuter
      ? { ...plateOutline, outer: enclosure.plateOuter, derivationKey: `${plateOutline.derivationKey}|step:${wallStepsSignature(enclosure.wallSteps)}` }
      : plateOutline;
    const params = {
      mf, body, keyBodies, bandFootprint: socketBandRectOf(half.socketVariant, half.socketUrl), plateHeightMm: socketPlateHeightMmOf(half.socketVariant, half.switchType),
      sockets: half.sockets, outline: builtOutline, wallThicknessMm: half.halfInput.wallThicknessMm, fasteners, pcbMount, plateTopZMm: half.plateTopZMm, storedRimThicknessMm: s.rimThicknessMm,
      hasPcb: s.useStandardPcb, edgeStyle: s.plateEdgeStyle, switchType: half.switchType, boardId: pose.board.id, side, pcbCuts: pcbCut.cuts,
      holeCuts: planHoleCuts(holesOn(holes, 'plate', side)),
    };

    const slab = buildFlatPlate({ ...params, mode: 'slab' });
    const slabSolid = weldedManifoldOf(mf, slab.geometry);
    let slabLine: string;
    let slabPass: boolean;
    try {
      const topology = checkTopology(mf, slabSolid, slab.expectedGenus);
      slabPass = topology.pass;
      // Each head's seat, the pad where the plate grows one, and the plate against the walls and bosses.
      if (!hidden) {
        const seat = flatPlateHeadSeat(fasteners.recess, slab.slabDepthMm, slab.rimThicknessMm);
        const undersideZ = slab.plateTopZMm - slab.rimThicknessMm;
        const inCaseMm3 = plateInCaseMm3(mf, slabSolid, [enclosure.sidewallGeometry, enclosure.bolsterGeometry]);
        const sound = inCaseMm3 < PLATE_IN_CASE_MAX_MM3;
        slabPass = slabPass && sound;
        io.log(`  head seat: the floor ${seat.floorMm.toFixed(2)} mm under a ${(fasteners.recess.depthMm + seat.deepenMm).toFixed(2)} mm recess; `
          + (seat.padDropMm > 0
            ? `head pad at each of ${slab.fastenerHoleCount} screws: radius ${seat.padRadiusMm.toFixed(2)} mm, ${seat.padDropMm.toFixed(2)} mm under the underside (z ${undersideZ.toFixed(2)}), `
              + `the bosses opening at z ${(undersideZ - seat.padDropMm).toFixed(2)}; the plate's lowest z ${slabSolid.boundingBox().min[2].toFixed(2)}`
            : 'no pad (the plate holds the head)')
          + `; plate inside the walls and bosses ${inCaseMm3.toFixed(3)} mm3${sound ? '' : ' FAIL'}`);
      }
      slabLine = `${label} slab: ${topology.pass ? 'PASS' : 'FAIL'}  ${topologyReading(topology)}, build ${slab.buildMs.toFixed(0)} ms`;
    } finally {
      slabSolid.delete();
      slab.geometry.dispose();
    }
    io.log(slabLine);

    const baseplate = checkBaseplate(mf, s, half, enclosure, label, planHoleCuts(holesOn(holes, 'base', side)));
    io.log(baseplate.line);
    const tentRead = tent === null ? null : checkTent(mf, side, enclosure, baseplate, tent, label);
    if (tentRead) io.log(tentRead.line);
    const restFloorZ = enclosure.floorDatumZ ?? half.halfInput.floorDatumZ;
    const restFrontMm = enclosure.wallTopZ === undefined ? null : enclosure.wallTopZ - restFloorZ;
    const restRead = !rest ? null
      : rest === 'pair' ? plateCheckRestPair(mf, s, enclosure.bottomOuterContour, restFloorZ, restFrontMm, label)
        : plateCheckRest(mf, s, enclosure.bottomOuterContour, restFloorZ, restFrontMm, label, side);
    for (const line of restRead?.lines ?? []) io.log(line);

    const full = buildFlatPlate({ ...params, mode: 'full' });
    try {
      // The export's one reading of the plate (`shell/shellExport`'s tripwire): the bound mesh, one body and genus
      // against the expected count.
      const tripwire = exportTripwireOf(mf, full.geometry, full.expectedGenus);
      const pass = tripwire.pass;
      io.log(`${label} full: ${pass ? 'PASS' : 'FAIL'}  export tripwire ${tripwire.components} bod${tripwire.components === 1 ? 'y' : 'ies'}, genus ${tripwire.genus} / ${tripwire.expectedGenus}`
        + `${pass ? '' : ` (${tripwire.issues.map((i) => i.message).join('; ')})`}, fasteners ${full.fastenerHoleCount}, ${bump ? 'screw line grown' : 'outline grown'} ${growthMm.toFixed(1)} mm, `
        + `build ${full.buildMs.toFixed(0)} ms`);
      // The two prints as the export makes them: each is one body, the walls' with every part set in.
      const prints = plateCheckFlatPrints(mf, full.geometry, [enclosure.sidewallGeometry, enclosure.bolsterGeometry], mounts, enclosure.mounts ?? []);
      for (const line of prints.lines) io.log(`  ${line}`);
      for (const line of full.bandDepths) io.log(`  mounting: ${line}`);
      // The settings the plate was not built as asked, each the bar's `plate_degraded` line (`useEnclosureGeometries.plate.hook.ts`).
      for (const line of full.heldSettings) io.log(`  plate degraded: ${line}`);
      for (const off of full.socketsOffTop) io.log(`  plate degraded: ${socketOffTopLine(off)}`);
      for (const socket of half.sockets) {
        const solid = socket.socketAssetPath ? keyBodies.get(socket.socketAssetPath) : body;
        io.log(`  socket ${socket.keyId}: its whole GLB unioned, ${(socket.socketAssetPath ?? half.socketUrl).replace(/^\//, '')} (genus ${solid?.manifold.genus()})`);
      }
      return { pass: pass && slabPass && baseplate.pass && (tentRead?.pass ?? true) && (restRead?.pass ?? true) && prints.pass && onBoard.shortLines.length === 0 };
    } finally {
      full.geometry.dispose();
    }
  } finally {
    body.manifold.delete();
    for (const keyBody of keyBodies.values()) keyBody.manifold.delete();
  }
}

/** The derived outline's reading: the mode it was built in, vertex count and bounding box. */
function outlineReading(outline: FlatOutline): string {
  const xs = outline.outer.map((p) => p.x);
  const ys = outline.outer.map((p) => p.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  return `built ${outline.mode}, ${outline.outer.length} verts, bbox ${width.toFixed(1)} x ${height.toFixed(1)} mm`;
}

/** `--pose-table`: the hand's pose of the half in plan, one table: each finger column's move off the file (its first
 * key's, the column moves whole) and the primary thumb key's place, the file's and the posed, with its `clearance`
 * stage's reading: the fit test's push off the file's place, then the hand's pull-away (-Y) and slide (X). */
function poseTableLines(nodes: readonly KeyNode[], board: LykillBoard, side: 'left' | 'right'): string[] {
  const fileOf = new Map(board.switches.map((sw) => [sw.id, sw]));
  const columns = new Map<string, string>();
  for (const n of nodes) {
    const sw = fileOf.get(n.keyId);
    if (!n.anatomicalCol || !sw || columns.has(n.anatomicalCol)) continue;
    columns.set(n.anatomicalCol, `${(n.position[0] - sw.x).toFixed(2).padStart(7)} ${(n.position[1] - sw.y).toFixed(2).padStart(7)}`);
  }
  const primaryId = board.assignment?.hands[side]?.primaryThumb;
  const primary = nodes.find((n) => n.keyId === primaryId);
  const file = primaryId ? fileOf.get(primaryId) : undefined;
  const reading = primary?.poseTrace?.clearance?.reading;
  const mm = (key: string): number => { const v = reading?.[key]; return typeof v === 'number' ? v : 0; };
  const ladder = primary?.thumbClearance
    ? `, fit push ${primary.thumbClearance.offsetMm.toFixed(2)}, pull-away ${(-mm('shiftMm')).toFixed(2)}, slide ${mm('slideMm').toFixed(2)}`
    : ', not posed';
  return [
    `pose table: ${'column'.padEnd(20)} ${'dX mm'.padStart(7)} ${'dY mm'.padStart(7)}`,
    ...[...columns].map(([column, move]) => `pose table: ${column.padEnd(20)} ${move}`),
    primary && file
      ? `pose table: primary thumb ${primary.keyId}: file (${file.x.toFixed(2)}, ${file.y.toFixed(2)}), posed (${primary.position[0].toFixed(2)}, ${primary.position[1].toFixed(2)}, ${primary.position[2].toFixed(2)})${ladder}`
      : 'pose table: no primary thumb key',
  ];
}

/**
 * `--flat` with `--board <id>`: each asked half of each board, built and checked (`without`: the switches `--without`
 * names, deleted first). Returns the failures (0: all pass). The
 * board's two halves are both read, whichever is asked, because the outline grows by the larger of their needs, the
 * halves meet on one floor (as the app does).
 */
export async function runFlatCheck(
  mf: ManifoldToplevel, boardIds: string[], halves: (board: LykillBoard) => { side: 'left' | 'right'; body: LykillSide }[],
  io: FlatCheckIo, parts: PlateCheckParts = { mcu: null, trrs: null, powerSwitch: null, encoder: null },
  without: readonly string[] = [], tent: { tentDeg: number; tiltDeg: number } | null = null, cavityMm: number | null = null,
  poseTable = false, handPose = false, legs = false, rest: boolean | 'pair' = false, vault = false, pockets = false,
): Promise<{ checked: number; failed: number }> {
  let checked = 0, failed = 0;
  for (const boardId of boardIds) {
    const pose = await poseBoard(boardId, without);
    // `--hand-pose`: the Flat level's Hand Pose switch, through the write it makes.
    if (handPose) useKeyboardStore.getState().updateParams({ flatHandPose: true });
    // `--legs`: the Desk Interaction card's Legs switch, through the write it makes.
    if (legs) useKeyboardStore.getState().updateParams({ legsEnabled: true });
    // `--vault`: the wrist rest's Vault switch, through the write it makes.
    if (vault) useKeyboardStore.getState().updateParams({ wristRestVaultEnabled: true });
    // `--pockets`: the wrist rest's Weight Pockets switch, through the write it makes.
    if (pockets) useKeyboardStore.getState().updateParams({ wristRestWeightsEnabled: true });
    // `--tent`, `--tilt`: the Tenting Wedge card's switch on and its Tent and Tilt, through the writes the card makes;
    // the tent line reads the angles the flat side acts on (`selectFlatTentDeg`, `selectFlatTiltDeg`).
    if (tent !== null) useKeyboardStore.getState().updateParams({ showTentingWedge: true, tentingAngle: tent.tentDeg, tiltAngle: tent.tiltDeg });
    // The Walls tab's Cavity Depth slider, through the setter it calls.
    if (cavityMm !== null) useKeyboardStore.getState().setUnderPcbClearanceMm(cavityMm);
    // `--mcu`, `--trrs`, `--switch`, `--encoder`: the store's parts, as the part picker sets them.
    // `--mount`: the part's face set by the picker's Apply (`replacePart`), the store's floors held by that write.
    for (const asked of parts.mounts ?? []) {
      const part = useKeyboardStore.getState().parts.find((p) => p.id === asked.id);
      if (part) useKeyboardStore.getState().replacePart(part.id, { kind: part.kind, type: part.type, halves: part.halves, mount: asked.mount, components: asked.components ?? part.components });
    }
    if (parts.mcu || parts.trrs || parts.powerSwitch || parts.part) useKeyboardStore.getState().updateParams({ parts: plateCheckPartList(useKeyboardStore.getState().parts, parts, 'flat') });
    // `--encoder`: the part applied to both halves, as the picker's Apply does.
    if (parts.encoder) {
      const held = useKeyboardStore.getState();
      useKeyboardStore.getState().updateParams({ encoderType: parts.encoder, encoderPlacement: { ...held.encoderPlacement, halves: 'both' } });
    }
    const s = useKeyboardStore.getState();
    const asked = halves(pose.board);
    const all = pose.board.topology.bodies.includes('left') && pose.board.topology.bodies.includes('right')
      ? [{ side: 'left' as const, body: 'left' as LykillSide }, { side: 'right' as const, body: 'right' as LykillSide }]
      : [{ side: 'left' as const, body: (pose.board.topology.bodies as LykillSide[])[0] }];
    const label = (side: string) => `flat-check ${boardId}${withoutLabel(without)} ${side}`;
    // The socket body's footprint extents: the board's socket, the same for every half.
    const probe = await socketExtents(mf, s, io);
    const readAsset = (urlPath: string): Uint8Array => {
      const bytes = io.read(urlPath.replace(/^\//, ''));
      if (!bytes) throw new Error(`asset ${urlPath} not found`);
      return bytes;
    };
    const inputs = new Map<'left' | 'right', FlatHalfInputs>();
    let blocked: string | null = null;
    for (const h of all) {
      const result = flatHalfInputs(mf, s, pose, h.side, h.body, probe, readAsset);
      if (typeof result === 'string') { blocked = `${h.side}: ${result}`; break; }
      inputs.set(h.side, result);
    }
    if (blocked) {
      for (const h of asked) { checked++; failed++; io.log(`${label(h.side)}: FAIL  ${blocked}`); }
      continue;
    }
    // The growth for the screws, in both screw modes (in Bump at Screws it is the screws' line): each half's need with
    // its parts on its walls, as the app solves it, and the board's the larger.
    const growthOf = (named: PlateCheckParts): number => Math.max(0, ...[...inputs.values()].map((h) => {
      const needMm = outlineGrowthNeedFor(mf, { ...h.halfInput, mounts: flatHalfParts(mf, s, pose, h.side, io, named).mounts }, h.outline.outer).growthMm;
      io.log(`${label(h.side)} growth: this half needs ${needMm.toFixed(1)} mm`);
      return needMm;
    }));
    let named = parts;
    let growthMm = growthOf(named);
    // `--auto-attach`: each asked half built with the part where it stands, its parts published as the engine publishes
    // them and the part card's Auto Attach run; the board is then read and built on the seat the store holds.
    if (named.autoAttach) {
      for (const h of asked) {
        const walls = readFlatHalfWalls(mf, s, pose, inputs.get(h.side)!, growthMm, io, named);
        const before = buildSideEnclosure(walls.read);
        for (const line of autoAttachedPartLines(h.side, before.mounts ?? [], before.mountWalls ?? null, walls.mounts, named.autoAttach)) io.log(`${label(h.side)} ${line}`);
      }
      named = { ...named, seat: null, autoAttach: null };
      growthMm = growthOf(named);
    }
    // Every half read first, each on its own, as the app reads them: the need of each is what the halves are compared
    // by. Then the meet and each half's screws on it (`boardAnswers`).
    const raw = new Map<'left' | 'right', FlatHalfWalls | string>();
    for (const h of all) {
      const half = inputs.get(h.side)!;
      try {
        raw.set(h.side, readFlatHalfWalls(mf, s, pose, half, growthMm, io, named));
      } catch (err) {
        raw.set(h.side, err instanceof Error ? err.message : String(err));
      }
    }
    const onBoard = boardAnswers(raw, (side) => inputs.get(side)!.encoderDropMm);
    for (const h of all) {
      const half = inputs.get(h.side)!;
      if (!asked.some((a) => a.side === h.side)) continue;
      io.log(`${label(h.side)} outline: ${outlineReading(half.outline)}`);
      if (poseTable) for (const line of poseTableLines(half.nodes, pose.renderBoard, h.side)) io.log(`  ${line}`);
      const walls = raw.get(h.side)!;
      const answer = onBoard.get(h.side)!;
      try {
        if (typeof walls === 'string') throw new Error(walls);
        if (typeof answer === 'string') throw new Error(answer);
        const result = await checkFlatHalf(mf, s, pose, half, walls, answer, growthMm, io, label(h.side), tent === null ? null : { tentDeg: selectFlatTentDeg(s), tiltDeg: selectFlatTiltDeg(s) }, rest);
        checked++;
        if (!result.pass) failed++;
      } catch (err) {
        checked++;
        failed++;
        io.log(`${label(h.side)}: FAIL  build threw: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
  return { checked, failed };
}

/** The board's socket body's plan half-extents, parsed once for the footprints the screw solve keeps off. */
async function socketExtents(mf: ManifoldToplevel, s: StoreState, io: FlatCheckIo): Promise<{ halfExtentXMm: number; halfExtentYMm: number }> {
  const { switchType, socketVariant } = s;
  const url = resolveSocketModelPath(socketVariant, switchType, 'left', s.ledOrientation || 'auto_hand');
  const bytes = io.read(url.replace(/^\//, ''));
  if (!bytes) throw new Error(`asset ${url} not found`);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const body = parseSocketGlb(buffer, mf, socketModelHeightMmOf(socketVariant, switchType), url);
  try {
    return { halfExtentXMm: body.halfExtentXMm, halfExtentYMm: body.halfExtentYMm };
  } finally {
    body.manifold.delete();
  }
}
