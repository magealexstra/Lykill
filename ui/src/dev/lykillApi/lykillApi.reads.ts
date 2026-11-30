/**
 * lykillApi.reads.ts -- the channel's reads: the settings, the parts, the case build, the collisions bar, the feet, the
 * keymap, the Marks' zones, the page's layout and the ghosts, from the stores as they are. Reads only; nothing here
 * moves the app. The undo history is `lykillApi.history.ts`'s.
 *
 * The reads show the viewport, not the store alone:
 *   `parts`.`placed`: one row per part and half it stands on, beside the asked seat (the store's over the file's, for
 *     the half): `drawn` {x, y, z, yawDeg, pitchDeg, rollDeg} as the part node draws it (`partSeatPoseNow` then
 *     `drawnPartPose`, the sleeve's stop in), the seat point in the half's frame, mm, z over the half's frame and
 *     `zOverDatumMm` over the floor datum (a wall part); `anglesFrame` `seat` (the seat's own yaw, pitch, roll, as the
 *     stored seat reads) or `mountFrame` (a faceplate part: the drawn frame's turn in the half's frame); `kind` wall,
 *     pcb or faceplate; `answered`: `asked` (the engine answered the asked seat; a PCB part is drawn at its seat), `landing`
 *     (no seat asked: posed at the engine's landing), `standing` (a seat asked the engine has not answered: posed on
 *     the walls it last built), `none` (no pose drawn); `stopMm`, and the engine's report's `landingSeat`, `failure`, `misfit`;
 *     `cut` {canCut, built, why} and `sleeve` {built, stopMm, boreMm, lengthMm, arms, why} (from the half's published report:
 *     the cut and the sleeve are one build; `why` is the reason one is not built: the bar's failure line, the cut flag off,
 *     or the half not yet at the Hardware stage), `openings`, `shownStage` (the stage the half shows) and `mountLog` (the
 *     report's own lines); `barLines` the collisions and held lines that name the part on that half.
 *   `bar`, `collisions` and `case`: every line carries `partId` (null where it names no part) and `side`. `bar`'s
 *     lines and webs carry `accepted` (the user accepted the caution: listed, counted in `totalAccepted` alone), and it
 *     lists the open board's `acceptedCautions` as a Save would write them, each with `holdsLine`. `bar`'s `cards` and
 *     `cardCounts` are the lines as the bar shows them, one card a fault (a mirrored line one card, `barCards.ts`).
 *   `perimeter [left|right] [belowMm]`: a sculpted half's plate perimeter, each point's top, bottom, owner and gap
 *     (`perimeterNow`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { caseBuildStage, caseStageReaches, useGeometryStore, type CaseShown } from '@/stores/geometryStore';
import { boardMcuFit, encoderRecordsOf, isPcbBoardFile, mcuMountingOf } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { controllerOf } from '@/data/wallPartKinds';
import { getDeletedSwitches, getRemovedNativeSwitchIds, loadedBoardOf } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { shownKeymapNow } from '@/stores/keyboardStore/keyboardStore.keymapShown.access';
import * as THREE from 'three';
import { partOnHalf } from '@/data/wallPartKinds';
import { blockingBarFailureCount } from '@/components/viewport/validation/exportRule';
import { cautionIdentityOf, entryAccepts, type CautionLine } from '@/components/viewport/validation/acceptedCautions';
import {
  barCardCounts, cardAccepted, cardFiguresApart, cardMessageOf, cardNamesOf, cardSidesOf, cardsOfReport, lineFigureMm,
} from '@/components/viewport/validation/barCards';
import { isCautionKind, type BarLineCard, type ClearanceValidationReport } from '@/components/viewport/validation/types';
import { shownAcceptedCautions } from '@/components/viewport/validation/acceptedCautions.store';
import { isPcbTierBoard } from '@/data/boardLoader';
import { selectIsPcbRendered } from '@/stores/keyboardStore';
import { partHandOf, shownSeatEngine } from '@/stores/keyboardStore/keyboardStore.partSeat';
import { drawnPartPose, partSeatPoseNow, type PartSeatPose } from '@/components/viewport/mountToWall/mountToWall.hook';
import { answeredBy, partSeatsNow } from '@/components/viewport/mountToWall/mountToWall.standing';
import { hasOneBody, isWallSeat, mountPoseOf, seatForHalf, sideHasBody } from '@/components/viewport/mountToWall/mountToWall.seat';
import { pcbStanceTurnOf } from '@/components/viewport/mountToWall/mountToWall.pcbSeat';
import type { MountToWallReport } from '@/components/viewport/mountToWall/mountToWall.types';
import type { LykillBoard } from '@/types/lykillBoard';
import type { PcbZone } from '@/components/viewport/pcb/pcbZones.types';
import { loadBoardNjosn } from '@/data/boardLoader';
import { useViewportZoom } from '@/components/shell/shell.viewportZoom';
import { collidingPartIdsOf, craftGroupIdsOf, useCraftStore } from '@/stores/craftStore';
import { craftPartPlaceOf } from '@/components/viewport/CraftCanvas/craftPanel.corner';
import { engineNameOf } from '@/components/viewport/validation/poseReadout';
import { craftPartOf, panelOf } from '@/components/studio/craft/craftPartEdits';
import { evaluateSelectionAdds, pickSelectionAddState, explainSelectionAdds } from '@/components/viewport/AdjacencyOverlay.freeDirections';
import type { LykillSide } from '@/types/lykillBoard.side';
import type { CommandOutcome } from './lykillApi.types';

const SIDES = ['left', 'right'] as const;
const round3 = (n: number): number => Math.round(n * 1000) / 1000;

/** `seated` as the node draws it: the seat point in the half's frame and the turn as seat angles. A wall part's turn
 * has the mount's own base turn taken out (the pose of a zero seat), a PCB part's its stance's; a faceplate part's
 * seated frame is not undone, so its angles are the drawn frame's own (`anglesFrame` `mountFrame`). */
function drawnRowOf(seated: PartSeatPose, drawn: THREE.Matrix4, datumZ: number | null): Record<string, unknown> {
  const { box } = seated;
  const wall = !seated.pcb && !seated.faceplate;
  const anchor = wall ? new THREE.Vector3(box.pointMm[0], box.min[1], box.pointMm[2]) : new THREE.Vector3(...box.pointMm);
  const at = anchor.applyMatrix4(drawn);
  const turn = new THREE.Quaternion().setFromRotationMatrix(drawn);
  let seatTurn = turn;
  if (wall) {
    seatTurn = turn.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(mountPoseOf({ x: 0, y: 0, z: 0, yawDeg: 0 }, box, 0)).invert());
  } else if (seated.pcb) {
    seatTurn = turn.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(pcbStanceTurnOf(seated.pcb.stance)).invert());
  }
  const e = new THREE.Euler().setFromQuaternion(seatTurn, 'ZXY');
  const deg = (r: number): number => round3(THREE.MathUtils.radToDeg(r));
  return {
    x: round3(at.x), y: round3(at.y), z: round3(at.z), yawDeg: deg(e.z), pitchDeg: deg(e.x), rollDeg: deg(e.y),
    zOverDatumMm: wall && datumZ !== null ? round3(at.z - datumZ) : null,
    anglesFrame: seated.faceplate ? 'mountFrame' : 'seat',
  };
}

/** Whether a part's wall cut and sleeve were built on a half, and why not, from what the half's engine published for it
 * (its report in the geometry store, the sleeve held in from the build that answered the same seat) and the stage the half
 * shows. The cut and the sleeve are one build (`sleevedWallsOf` cuts each opening and joins the sleeve), so `cut.built` and
 * `sleeve.built` agree; `cut.canCut` is the live check's verdict before the sleeve stage. A sleeve the stage refused
 * reads as `canCut` false with the refusal as `failure`: the report does not say which of the two refused beyond the
 * words, so `log` carries the report's own lines. */
function cutReadOf(built: MountToWallReport | null, shown: CaseShown | null): Record<string, unknown> {
  if (!built) {
    const why = 'no report: the half published none for this part (it does not stand on this half, or the half is not built)';
    return { cut: { canCut: null, built: false, why }, sleeve: { built: false, why }, shownStage: shown?.stage ?? null };
  }
  const { canCut, sleeve, failure } = built;
  const hardware = !!shown && caseStageReaches(shown.stage, 'hardware');
  let why: string | null = null;
  if (failure) why = failure;
  else if (!canCut) why = "the part's cut is off: the wall is not cut and the part is not set in";
  else if (!sleeve) {
    why = hardware
      ? 'the check says it can be cut, but the half published no sleeve for it (a live frame, or the sleeve stage did not run)'
      : `the half shows ${shown?.stage ?? 'no stage'}: cuts and sleeves are built from the Hardware stage on`;
  }
  return {
    cut: { canCut, built: canCut && !!sleeve, why },
    sleeve: sleeve ? { built: true, ...sleeve, arms: built.arms.length, why: null } : { built: false, why },
    openings: built.openings.map((o) => o.name),
    shownStage: shown?.stage ?? null,
    mountLog: built.log,
  };
}

/** One row per part and half it stands on: the asked seat, the pose the node draws it at, whether the engine answered
 * that seat, the engine's own words for it and the bar's lines that name it. */
function placedPartsNow(): Record<string, unknown>[] {
  const k = useKeyboardStore.getState();
  const g = useGeometryStore.getState();
  const { activeBoard: board, activeBoardId } = useBoardStore.getState();
  const pcbBoard = selectIsPcbRendered(k) || (!!activeBoardId && isPcbTierBoard(activeBoardId));
  const lines = [
    ...(g.validationReport?.collisions ?? []).map((c) => ({ where: 'collisions', c })),
    ...(g.validationReport?.held ?? []).map((c) => ({ where: 'held', c })),
  ];
  const rows: Record<string, unknown>[] = [];
  for (const part of k.parts) {
    for (const side of SIDES) {
      // A one-body board's absent slot lists no row.
      if (!sideHasBody(board?.topology.bodies, side)) continue;
      const seated = partSeatPoseNow(part.id, side);
      const hand = partHandOf(board?.topology.bodies, side);
      if (!seated && (pcbBoard || !partOnHalf(part, hand))) continue;
      const built = (side === 'right' ? g.wallMountsRight : g.wallMountsLeft)[part.id] ?? null;
      const asked = board ? seatForHalf(partSeatsNow(part.id, board, k.partSeatsByBoard, shownSeatEngine(k)), hand, hasOneBody(board.topology.bodies)) : null;
      const drawn = seated ? drawnPartPose(seated) : null;
      const kind = seated?.pcb ? 'pcb' : seated?.faceplate ? 'faceplate' : 'wall';
      let answered: 'asked' | 'landing' | 'standing' | 'none' = 'none';
      if (seated && drawn) {
        if (kind === 'pcb') answered = 'asked';
        else if (kind === 'faceplate') answered = !asked || isWallSeat(asked) || asked.anchor === undefined ? 'landing' : 'asked';
        else if (!asked) answered = 'landing';
        else answered = built && answeredBy(asked, built) ? 'asked' : 'standing';
      }
      rows.push({
        id: part.id, side, kind, answered, asked,
        drawn: seated && drawn ? drawnRowOf(seated, drawn, built?.datumZ ?? null) : null,
        stopMm: seated?.stopMm ?? null,
        landingSeat: built?.landed ?? null, failure: built?.failure ?? null, misfit: built?.misfit ?? null, proud: built?.proud ?? null,
        ...cutReadOf(built, side === 'right' ? g.caseShownRight : g.caseShownLeft),
        barLines: lines.filter(({ c }) => c.partId === part.id && c.side === side).map(({ where, c }) => ({ where, kind: c.collisionType, message: c.message })),
      });
    }
  }
  return rows;
}

/** The parts the project holds: the board's list (each instance's id, kind, type, halves, mount, face and cut), the
 * controller's id and its mounting per body, the encoder's pick; on a PCB board its bays and the MCUs that fit, and its
 * encoder records; `placed`, the drawn pose of each part per half (`placedPartsNow`). */
export function partsNow(): CommandOutcome {
  const k = useKeyboardStore.getState();
  const board = useBoardStore.getState().activeBoard;
  const fit = boardMcuFit(board);
  const bodies = board?.topology.bodies ?? [];
  const controller = controllerOf(k.parts);
  return {
    pcbBoard: isPcbBoardFile(board),
    parts: k.parts,
    controller: controller
      ? { id: controller.id, mounting: Object.fromEntries(bodies.map((body) => [body, mcuMountingOf(board, body, controller)])) }
      : null,
    encoder: { type: k.encoderType, socket: k.encoderSocket, picked: k.encoderPicked, ...k.encoderPlacement },
    // The project's own seats of the open board's parts, by engine, then instance id, then half (over the file's seats).
    seats: board ? k.partSeatsByBoard[board.id] ?? {} : {},
    placed: placedPartsNow(),
    bays: fit ? fit.bays.map((b) => ({ side: b.side, x: b.x, y: b.y, rotationDeg: b.rotationDeg, face: b.face, rows: b.bay.rows, rowSpacingMm: b.bay.rowSpacingMm, overlaps: b.overlaps ?? [] })) : [],
    fitting: fit ? fit.fitting.map((o) => o.value) : null,
    encoderRecords: encoderRecordsOf(board).map((r) => ({ id: r.id, side: r.side, x: r.x, y: r.y, rotationDeg: r.rotationDeg, part: r.part ?? null, overlaps: r.overlaps ?? [] })),
  };
}

/** The case build as it stands: the stage the pills ask for, and per half what is on screen, what failed, and the
 * failures the collisions bar carries for it. */
export function caseNow(): CommandOutcome {
  const g = useGeometryStore.getState();
  const half = (side: 'left' | 'right') => {
    const shown = side === 'left' ? g.caseShownLeft : g.caseShownRight;
    const failures = side === 'left' ? g.caseFailuresLeft : g.caseFailuresRight;
    return {
      // `absent`: the board has no body on this side, so `shown` is null for good, not "not yet built".
      absent: !sideHasBody(useBoardStore.getState().activeBoard?.topology.bodies, side),
      shown: shown ? { engine: shown.engine, stage: shown.stage, building: shown.building, failed: shown.failed } : null,
      failures: failures.map((f) => ({ kind: f.kind, message: f.message, keyIds: f.keyIds, partId: f.partId ?? null, depthMm: f.depthMm ?? null })),
    };
  };
  return {
    stageAsked: caseBuildStage(g),
    live: g.caseLive,
    left: half('left'),
    right: half('right'),
  };
}

/** The bar's cards as it shows them: each one's kind, halves, bodies named once, figures (one, or both read apart),
 * whether it is accepted or blocks the export, and its words. */
function cardsNow(report: ClearanceValidationReport): object[] {
  const cards = cardsOfReport(report);
  const one = (card: BarLineCard<CautionLine>, kind: string, blocks: boolean) => ({
    kind, sides: cardSidesOf(card), names: cardNamesOf(card),
    figuresMm: cardFiguresApart(card) ?? [lineFigureMm(card.lines[0])],
    accepted: cardAccepted(card), blocks, split: card.twin !== undefined, message: cardMessageOf(card),
  });
  return [
    ...cards.collisions.map((card) => one(card, card.lines[0].collisionType, !isCautionKind(card.lines[0].collisionType))),
    ...cards.thinWebs.map((card) => one(card, 'thin_web', false)),
  ];
}

/** `bar`: the collisions bar's lines as the viewport's validation left them in the geometry store: each key or
 * case line with its kind, the keys it names, its words; the thin webs; the bar's counts; and `exportBlock`, each
 * half's count of blocking lines as the export's gate reads them (`exportRule.ts`). */
export function barNow(): CommandOutcome {
  const { validationReport: report, boardWarnings } = useGeometryStore.getState();
  const exportBlock = { left: blockingBarFailureCount(['left']), right: blockingBarFailureCount(['right']) };
  if (!report) return { ok: true, report: null, exportBlock, boardWarnings };
  return {
    ok: true,
    exportBlock,
    // The bar's board warnings beside the report: a load error, a half with no keymap, missing mounting holes.
    boardWarnings,
    isValid: report.isValid,
    totalErrors: report.totalErrors,
    totalDeficits: report.totalDeficits,
    totalWarnings: report.totalWarnings,
    // The cautions the user accepted, each line and web once: counted here and nowhere above.
    totalAccepted: report.totalAccepted ?? 0,
    // The cards as the bar shows them (`barCards.ts`), one a fault: a mirrored line one card on both halves, its bodies
    // named once without the side, both figures where they read apart; `split` a pair in two caution states (its twin a
    // card of its own). `counts` are the bar's figures, cards counted. Each half's lines stay readable in `lines` and
    // `thinWebs` below, and `exportBlock` reads the halves.
    cards: cardsNow(report),
    cardCounts: barCardCounts(cardsOfReport(report)),
    lines: report.collisions.map((c) => ({
      kind: c.collisionType, side: c.side, partId: c.partId ?? null, keyIds: [c.keyIdA, c.keyIdB].filter((id) => id !== ''), labels: [c.labelA, c.labelB],
      clearanceMm: c.clearanceMm, message: c.message, recommendation: c.recommendation, accepted: c.accepted === true,
      figureMm: c.figure?.mm ?? null,
    })),
    // The moves the stop held short, while they stand (`SelectionGizmo.stopLines.ts`): listed apart, counted in nothing.
    held: (report.held ?? []).map((c) => ({
      side: c.side, partId: c.partId ?? null, keyIds: [c.keyIdA, c.keyIdB].filter((id) => id !== ''), labels: [c.labelA, c.labelB],
      clearanceMm: c.clearanceMm, message: c.message, recommendation: c.recommendation,
    })),
    thinWebs: report.thinWebs.map((w) => ({ keyIds: [w.keyIdA, w.keyIdB], side: w.side, throatMm: w.throatThicknessMm, message: w.message, accepted: w.accepted === true })),
    // The open board's accepted cautions as the session holds them (what a Save writes), each with whether it holds a
    // line standing now: one that holds none is inert (its caution is gone, read worse, or its keys changed).
    acceptedCautions: shownAcceptedCautions().map((entry) => ({
      ...entry,
      holdsLine: [...report.collisions, ...report.thinWebs].some((line) => {
        const identity = cautionIdentityOf(line);
        return identity !== null && entryAccepts(identity, entry);
      }),
    })),
    collidingKeyIds: [...report.collidingKeyIds],
    deficitKeyIds: [...report.deficitKeyIds],
    // The pose's own lines the bar shows beside the collisions (a thumb cluster at its search limit, an extended column
    // at its turn limit).
    poseNotes: report.poseNotes ?? [],
  };
}

/** The ghost view as it stands: whether it is shown, the ghost picked, the open board's removed default switches, and
 * each ghost's place as the viewport draws it (the half frame, mm: where a restore puts the switch). */
export function ghostsNow(): CommandOutcome {
  const k = useKeyboardStore.getState();
  const board = loadedBoardOf(useBoardStore.getState());
  return {
    shown: k.removedGhostsShown,
    picked: k.selectedGhostId,
    removed: board ? getRemovedNativeSwitchIds(k, board.id) : [],
    ghosts: board
      ? getDeletedSwitches(k, board, false).map((sw) => ({ id: sw.id, side: sw.side, x: sw.x, y: sw.y, rotationDeg: sw.rotationDeg }))
      : [],
  };
}

/** The keys named, as the viewport draws them now: each one's half and position in the half frame (mm), null when the
 * key is not drawn (removed, or no board drawn). */
export async function keysAtNow(ids: readonly string[]): Promise<CommandOutcome> {
  // The gizmo module's reader, loaded when asked: the channel is installed before the viewport.
  const { readShownKeyPoses } = await import('@/components/viewport/SelectionGizmo');
  const shown = readShownKeyPoses();
  if (!shown) return { error: 'keyAt: the viewport has drawn no board' };
  const nodes = [...shown.leftNodes, ...shown.rightNodes];
  return {
    ok: true,
    keys: Object.fromEntries(ids.map((id) => {
      const node = nodes.find((n) => n.keyId === id);
      return [id, node ? { side: node.side, position: node.position } : null];
    })),
  };
}

/** The open board's keymap as the channel reports it (the shown one: the session's edit over the file's): the layout it
 * names, and its bindings with the legend each cap prints. */
export async function keymapNow(): Promise<CommandOutcome> {
  const board = useBoardStore.getState().activeBoard;
  const keymap = shownKeymapNow();
  if (!board || !keymap) return { boardId: board?.id ?? null, keymap: null };
  // Loaded when asked: the legend and layout modules are the viewport's, and the channel is installed before it.
  const [{ keymapKeycaps }, { legendForBinding }] = await Promise.all([
    import('@/data/layouts'), import('@/components/viewport/keyLegendResolver'),
  ]);
  const characters = keymapKeycaps(keymap)?.characters ?? null;
  const base = keymap.layers[0]?.bindings ?? {};
  // The legend as the cap prints it: the resolver's own reading, in the keymap's language.
  const bindings = Object.fromEntries(Object.entries(base).map(([id, binding]) => [id, { binding, legend: legendForBinding(binding, characters) ?? '' }]));
  return { boardId: board.id, language: keymap.language ?? null, arrangement: keymap.arrangement ?? null, bindings };
}

/** Every mark of `board`'s `body` half, clean and dirty, as the viewport makes them; null for a board with no njosn. */
export async function zonesOfHalf(board: LykillBoard, body: LykillSide): Promise<PcbZone[] | null> {
  const njosn = await loadBoardNjosn(board);
  if (!njosn) return null;
  // The viewport's own zone maker, loaded when asked: the channel is installed before the viewport.
  const { pcbZonesOf } = await import('@/components/viewport/pcb/pcbZones.algorithms');
  const k = useKeyboardStore.getState();
  return pcbZonesOf(njosn, board, body, k.parts, {
    unbuilt: k.unbuiltHolesByBoard[board.id]?.[body] ?? [], added: k.addedHolesByBoard[board.id]?.[body] ?? [],
  }, k.switchType, k.markNamesByBoard[board.id]?.[body] ?? {}, k.partSeatsByBoard);
}

/** A box on the page, CSS px, rounded. */
function rectOf(selector: string): Record<string, number> | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const out = { left: r.left, top: r.top, width: r.width, height: r.height };
  const scroll = el as HTMLElement;
  return Object.fromEntries(Object.entries({ ...out, scrollWidth: scroll.scrollWidth, scrollHeight: scroll.scrollHeight, clientWidth: scroll.clientWidth, clientHeight: scroll.clientHeight }).map(([k, v]) => [k, Math.round(v)]));
}

/** The viewport pane's zoom and the boxes it lays out: the window, the pane's scroll wrapper, the zoomed pane, the
 * canvas and the pad. */
export function zoomLayoutNow(): CommandOutcome {
  const z = useViewportZoom.getState();
  return {
    tap: z.tap, factor: z.factor,
    window: { innerWidth: window.innerWidth, innerHeight: window.innerHeight, dpr: window.devicePixelRatio },
    visual: window.visualViewport ? { width: Math.round(window.visualViewport.width), height: Math.round(window.visualViewport.height), scale: window.visualViewport.scale } : null,
    scrollWrapper: rectOf('[data-viewport-scroll]'),
    pane: rectOf('[data-viewport-pane]'),
    canvas: rectOf('[data-viewport-pane] canvas'),
    pad: rectOf('[data-testid="dpad-zoom-out"]'),
  };
}

/** The store's settings the channel reports (`GET /state` and every setter's answer). */
export function settingsNow(): CommandOutcome {
  const k = useKeyboardStore.getState();
  const c = useCraftStore.getState();
  const file = c.open?.file ?? null;
  const selected = file !== null && c.selectedPartId !== null ? craftPartOf(file, c.selectedPartId) : null;
  const engine = engineNameOf(k, useBoardStore.getState().activeBoard);
  return {
    boardId: useBoardStore.getState().activeBoardId,
    // The board the launch drew at random; null once another board is opened or a project loaded.
    launchBoardId: k.launchBoardId,
    hand: k.handSizePreset,
    // The profile in use (`skraId`): a size's id or a saved profile's; `hand` reads `custom` for a saved one.
    profile: k.skraId,
    // The tent is the welled engine's; a flat board has none (its tenting is a wedge printed apart).
    tentDeg: engine === 'flat' ? null : k.ergonomicsTentingDeg,
    tiltDeg: engine === 'flat' ? null : k.ergonomicsTiltDeg,
    handPose: k.flatHandPose,
    // The texture each piece wears; the wedge's is null while it follows the case's.
    textures: {
      case: k.caseMaterial, plate: k.plateMaterial, baseplate: k.baseplateMaterial, wristRest: k.wristRestMaterial,
      tentingWedge: k.tentingWedgeTexture ?? null,
    },
    selectedKeyIds: k.selectedMembers,
    nudgeFrame: k.nudgeFrame,
    selectionPivot: k.selectionPivot,
    selectionScope: k.selectionScope,
    engine,
    // Matrix's drill-down: its level and, on the Flat and Welled levels, Board or Thumb.
    matrixLevel: k.matrixLevel,
    matrixView: k.matrixLevelTab,
    editMenuOpen: k.editMenuOpen,
    assignOpen: k.assignOpen,
    ergonomicsCardShown: k.ergonomicsCardShown,
    // The board's removed default switches and the ghost view of them.
    removedSwitchIds: Object.values(k.removedNativeSwitchIdsByBoard).flat(),
    // The edit bar's tool: the add and delete sprites draw under Select alone.
    transformTool: k.transformTool,
    ghostsShown: k.removedGhostsShown,
    selectedGhostId: k.selectedGhostId,
    // The Craft tab's level and the open craft: its id, its kind, the loaded file's name (null while it loads or
    // when refused) and the refusal's line.
    craft: {
      level: c.level,
      openId: c.open?.id ?? null,
      kind: c.open?.kind ?? null,
      name: c.open?.file?.name ?? null,
      refusal: c.open?.refusal ?? null,
      boxView: c.boxView,
      stage: c.stage,
      screwHeadStyle: c.open?.file?.kind === 'box' ? c.open.file.screwHeadStyle : null,
      // The panel built from the open file: its size, its holes and its triangles (null: none built), and every line
      // the craft reports to the collisions bar.
      size: c.open?.file?.size ?? null,
      cornerRadiusMm: c.open?.file?.panels.top.outline.shape === 'rectangle' ? c.open.file.panels.top.outline.cornerRadiusMm : null,
      // A Panel's holes; a box's are its joinery's.
      holes: c.open?.file?.kind === 'panel' ? c.open.file.panels.top.holes.length : null,
      // The outline's shape, and for a drawn one the drawing's name and its cut-outs.
      outline: c.open?.file?.panels.top.outline.shape ?? null,
      importedSource: c.open?.file?.panels.top.outline.shape === 'imported' ? c.open.file.panels.top.outline.source : null,
      cutOuts: c.open?.file?.panels.top.outline.shape === 'imported' ? c.open.file.panels.top.outline.holes.length : null,
      builtTriangles: c.builtFaces?.faces.top === undefined ? null : c.builtFaces.faces.top.geometry.getAttribute('position').count / 3,
      failures: Object.values(c.failures).flat().map((line) => line.message),
      // The parts the lines name: the bar lists each as a collision and the scene lights it.
      collidingParts: [...collidingPartIdsOf(c.failures)],
      // The collision check as the viewport last ran it (the pair solver across every panel): its lines and the parts
      // they name; null while none has run.
      checkLines: c.checked?.lines ?? null,
      checkedParts: c.checked?.partIds ?? null,
      // The placing: the panel chosen, its parts, the part selected (null: none) and the history.
      chosenPanel: c.chosenPanel,
      // Each part with `place`, where it stands as drawn: a corner part's x and yaw read off the box.
      chosenParts: file ? panelOf(file, c.chosenPanel).parts.map((p) => ({ ...p, place: craftPartPlaceOf(file, c.chosenPanel, p) })) : null,
      selectedPart: file === null || selected === null ? null : { ...selected.part, place: craftPartPlaceOf(file, selected.face, selected.part) },
      // The selection set the edits act on: the anchor first, then the group or the scope's set.
      selectedSet: craftGroupIdsOf(c),
      chosenHoles: c.open?.file ? panelOf(c.open.file, c.chosenPanel).cutter ?? [] : null,
      selectedHoleId: c.selectedHoleId,
      canUndo: c.history.past.length > 0,
      canRedo: c.history.future.length > 0,
    },
    switchType: k.switchType,
    // The setter swaps a socket the switch standard cannot take for the standard's default; this is what stands.
    socketVariant: k.socketVariant,
  };
}

/** The viewport's collisions bar as it stands: every key pair that penetrates or sits under the clearance, the thin
 * webs, and the case failures the half builds reported; `null` before the viewport has validated once. */
export function collisionsNow(): CommandOutcome {
  const g = useGeometryStore.getState();
  const report = g.validationReport;
  if (!report) return { validated: false };
  return {
    validated: true,
    errors: report.totalErrors,
    deficits: report.totalDeficits,
    warnings: report.totalWarnings,
    // The moves the stop held short, while they stand: listed apart, counted in nothing.
    held: (report.held ?? []).map((c) => ({
      side: c.side, partId: c.partId ?? null, a: c.keyIdA, b: c.keyIdB, labelA: c.labelA, labelB: c.labelB, clearanceMm: c.clearanceMm, message: c.message,
    })),
    // Each line as the bar prints it: its type, the two names and the words.
    collisions: report.collisions.map((c) => ({
      side: c.side, partId: c.partId ?? null, type: c.collisionType, a: c.keyIdA, b: c.keyIdB, labelA: c.labelA, labelB: c.labelB,
      clearanceMm: c.clearanceMm, penetrationMm: c.penetrationDepthMm, message: c.message,
    })),
    thinWebs: report.thinWebs.map((w) => ({ side: w.side, a: w.keyIdA, b: w.keyIdB, throatMm: w.throatThicknessMm, message: w.message })),
  };
}

/** Each half's feet as built, the selected foot, and the feet's store fields. */
export function feetNow(): CommandOutcome {
  const g = useGeometryStore.getState();
  const k = useKeyboardStore.getState();
  return {
    left: g.feetLeft, right: g.feetRight, frameLeft: g.feetFrameLeft, frameRight: g.feetFrameRight,
    selectedFoot: k.selectedFoot,
    settings: {
      hasRubberFeet: k.hasRubberFeet, legsEnabled: k.legsEnabled, legHeightMm: k.legHeightMm ?? null, legWidthMm: k.legWidthMm ?? null,
      placedFeetLeft: k.placedFeetLeft, placedFeetRight: k.placedFeetRight,
      mountLegEnabled: k.mountLegEnabled, mountLegInsert: k.mountLegInsert, mountLegWidthMm: k.mountLegWidthMm ?? null,
      mountLegHeightMm: k.mountLegHeightMm ?? null, mountLegAtLeft: k.mountLegAtLeft, mountLegAtRight: k.mountLegAtRight,
    },
  };
}

/** The add sprites the adjacency overlay would draw for the selection now: the tool, the selected key and scope, and
 * each candidate's side, direction and seat (`evaluateSelectionAdds`, handed what the overlay hands it); `candidates`
 * null where no board is loaded or it has no key to anchor on. */
export function addsNow(): CommandOutcome {
  const k = useKeyboardStore.getState();
  const g = useGeometryStore.getState();
  const state = pickSelectionAddState(k);
  const board = loadedBoardOf(useBoardStore.getState());
  const context = { activeBoard: board };
  const candidates = evaluateSelectionAdds(state, context);
  return {
    tool: k.transformTool,
    selectedKeyId: state.selectedKeyId,
    scope: state.selectionScope,
    engines: { left: g.halfEngineLeft !== null, right: g.halfEngineRight !== null },
    candidates: candidates === null ? null : candidates.map((c) => ({ side: c.side, direction: c.direction, anchors: c.anchorIds, position: c.position })),
    directions: explainSelectionAdds(state, context),
  };
}

const r2 = (v: number): number => Math.round(v * 100) / 100;

/** A sculpted half's plate perimeter as its shell on screen built it (the geometry store's): each point's top and bottom
 * in the half's frame, the socket it stands on, and the gap between them (`gapMm` the straight distance, `dzMm` top z
 * less bottom z). `perimeter [left|right] [belowMm]`: both halves by default; `flagged` the points whose gap is under
 * `belowMm`, `smallest` the eight smallest gaps with their neighbours' owners. */
export function perimeterNow(args: string[]): CommandOutcome {
  const side = args[0] === 'left' || args[0] === 'right' ? args[0] : null;
  const rest = side ? args.slice(1) : args;
  const below = rest.length > 0 ? Number(rest[0]) : null;
  if (rest.length > 1 || (below !== null && !Number.isFinite(below))) return { error: 'perimeter takes [left|right] [belowMm]' };
  const g = useGeometryStore.getState();
  const half = (s: 'left' | 'right') => {
    const per = s === 'left' ? g.sculptedPerimeterLeft : g.sculptedPerimeterRight;
    if (!per) return { points: 0, why: 'no sculpted shell on screen for this half' };
    const rows = per.map((p, i) => {
      const [dx, dy, dz] = [p.top[0] - p.bot[0], p.top[1] - p.bot[1], p.top[2] - p.bot[2]];
      return {
        i, owner: p.owner, gapMm: r2(Math.hypot(dx, dy, dz)), dzMm: r2(dz),
        top: p.top.map(r2), bot: p.bot.map(r2),
        between: [per[(i - 1 + per.length) % per.length].owner, per[(i + 1) % per.length].owner],
      };
    });
    const byGap = [...rows].sort((a, b) => a.gapMm - b.gapMm);
    return {
      points: rows.length,
      smallestGapMm: byGap[0]?.gapMm ?? null,
      ...(below !== null ? { belowMm: below, flagged: rows.filter((r) => r.gapMm < below) } : {}),
      smallest: byGap.slice(0, 8),
    };
  };
  return side ? { [side]: half(side) } : { left: half('left'), right: half('right') };
}
