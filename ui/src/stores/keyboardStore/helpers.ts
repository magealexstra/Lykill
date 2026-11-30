/**
 * The keyboard store's state builders and derived facts: the state a shape writes, the facts and the switch a
 * loaded board states about itself, and which halves of the board generate.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { ErgonomicMode, isErgonomicMode } from '@/data/shapePresets';
import { LykillBoard } from '@/types/lykillBoard';
import { FormFactor } from '@/types/keyboardTypes';
import { isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import { isPcbTierBoard } from '@/data/boardLoader';
import { useBoardStore } from '@/stores/boardStore';
import { defaultKeycapProfileOf, switchOnLoad } from '@/data/boardSwitchStandard';
import { mostCommonKeySpec } from '@/data/boardLoader.keySpecs';
import { ALL_SWITCH_TYPES } from '@/data/partCatalog.keyParts';
import { findSocketVariantOption, getDefaultSocketVariant, isSocketVariantCompatible, socketVariantForMode } from '@/data/socketVariants';
import { halfCompressionReferenceHeight } from '@/data/handKinematics/handKinematics.fingerRow';
import type { BoardHalves } from '@/types/keyboardTypes.boardHalves';
import type { KeyboardState } from './types';

/**
 * Ergonomic state for a shape preset.
 *
 * What it does **not** set matters. No board: a shape does not
 * decide which board is loaded. No `rowCount`, `columnCount` or `thumbKeyCount`:
 * those are facts about a board's key field, which the board file states
 * exactly, and a shape carrying them could silently contradict the board it was
 * applied to.
 */
export function buildShapeState(mode: ErgonomicMode): Partial<KeyboardState> {
  const ergonomic = isErgonomicMode(mode);

  // tentingAngle is deliberately absent: tenting tilts the whole assembly on its
  // stand and says nothing about key-well shape, so a switch to flat keeps the
  // user's tenting.
  //
  // Flat says nothing about whether a PCB is rendered: it keeps whichever of
  // PCB / Custom the user is in (`selectIsPcbRendered`).
  if (!ergonomic) {
    return { ergonomicMode: mode };
  }

  return {
    ergonomicMode: mode,
    isCustomErgoUnlocked: true,
    useStandardPcb: false,
  };
}

/**
 * The user's board-halves choice as the form factor lets it stand: a unibody is always
 * Both (the Matrix tab's selector is locked there); every other form factor takes the stored field.
 * What the Matrix tab's selector shows, what the board dropdown's list follows, and what the header's
 * edit scope is held on (`keyboardStore.boardHalves.ts`).
 */
export function selectHalvesChoice(state: Pick<KeyboardState, 'boardHalves' | 'formFactor'>): BoardHalves {
  return state.formFactor === 'unibody' ? 'both' : state.boardHalves;
}

/**
 * The halves in play: which halves of the loaded board generate -- keys, plate, walls,
 * baseplate. The one fact every half-walker reads (`KeyboardCanvas`, the header's clamp). A one-body
 * board (unibody, gamepad, macropad, one-handed: `isSingleBodyBoard`) has no halves to cut and is
 * always Both; a split board takes the choice. No board loaded: the choice.
 */
export function selectHalvesInPlay(
  state: Pick<KeyboardState, 'boardHalves' | 'formFactor'>,
  board: { topology?: { bodies?: readonly unknown[] } } | null | undefined,
): BoardHalves {
  return isSingleBodyBoard(board) ? 'both' : selectHalvesChoice(state);
}

/**
 * The tent a flat half is turned by about its long axis, degrees, signed (positive raises the thumb side): the stored
 * `tentingAngle`, which the store holds at 0 while the tenting wedge is off (`holdTentWithoutWedge`), so a half never
 * stands turned with nothing under it; the wedge's switch sets it when it goes on. The one reading every flat reader
 * takes: the half's transforms, its key nodes, its wedge and the headless check. The welled engine's own tenting
 * (`ergonomicsTentingDeg`) is not this.
 */
export function selectFlatTentDeg(state: Pick<KeyboardState, 'tentingAngle' | 'showTentingWedge'>): number {
  return state.showTentingWedge ? state.tentingAngle : 0;
}

/** The tilt a flat half is turned by about its short axis, degrees, signed (positive raises the far edge): the stored
 * `tiltAngle`, held at 0 with the wedge off as the tent is (`selectFlatTentDeg`). Read by the half's transforms and its
 * wedge. */
export function selectFlatTiltDeg(state: Pick<KeyboardState, 'tiltAngle' | 'showTentingWedge'>): number {
  return state.showTentingWedge ? state.tiltAngle : 0;
}

/** Whether `side` generates under the halves in play. */
export function isHalfInPlay(inPlay: BoardHalves, side: 'left' | 'right'): boolean {
  return inPlay === 'both' || inPlay === side;
}

const BOARD_FORM_FACTORS: readonly FormFactor[] = ['split', 'unibody', 'gamepad', 'macropad'];

/** A board's form factor: its asset-tree category (`listBoards`) when that names one, else by topology. */
function boardFormFactor(isSplit: boolean, category: string | undefined): FormFactor {
  const named = BOARD_FORM_FACTORS.find((ff) => ff === category);
  return named ?? (isSplit ? 'split' : 'unibody');
}

/**
 * The shape half of entering PCB mode: a PCB is flat, so the
 * ergonomic mode is written flat alongside `useStandardPcb: true`. Spread by
 * every setter that turns PCB mode on.
 */
export const PCB_MODE_SHAPE_STATE: Readonly<Pick<KeyboardState, 'ergonomicMode'>> = {
  ergonomicMode: 'flat',
};

/**
 * Derive the facts a loaded board states about itself, from its file, which states all of them exactly.
 *
 * Counts derive from `switches[]` (`keyCountsOf`); a file declares none.
 *
 * The form factor is the board's asset-tree category (`category`,
 * from `listBoards`: split, unibody, gamepad, macropad), so a gamepad picked
 * under the Gamepad form factor keeps it. The board-halves choice is not written
 * here: a board change sets it from the file (`applyBoardFile`).
 */
export function buildBoardFactsState(
  board: LykillBoard,
  context: { category?: string } = {},
): Partial<KeyboardState> {
  const { bodies, isSplit } = board.topology;

  // One body's worth of keys. A split board's halves mirror, so counting both
  // would double every column.
  const primarySide = bodies.includes('left') ? 'left' : bodies[0];
  const sideSwitches = board.switches.filter((sw) => sw.side === primarySide);
  const keys = sideSwitches.length > 0 ? sideSwitches : board.switches;

  // Informational only -- these drive UI badges, never geometry. A loaded board
  // is rendered from its own switch positions, so nothing reconstructs a key
  // field from these numbers.
  //
  // They are derived from col/row, which ingestion assigns by clustering, and
  // that clustering is unreliable on row-staggered boards: reviung61's keys sit
  // 4.76mm apart in X, so a column rule collapses its 61 keys to 3 columns of
  // 41 rows. No generator is fed these counts.
  // The loader refuses a file with no switches (`validateBoardFile`), so a board here has keys; one without would give
  // counts of nothing, and it throws in place of badges for a board that is not there.
  if (keys.length === 0) throw new Error(`Board '${board.id}' has no switches: its key counts cannot be read`);
  const columnCount = Math.max(...keys.map((k) => k.col)) + 1;
  const rowCount = Math.max(...keys.map((k) => k.row)) + 1;
  const thumbKeyCount = keys.filter((k) => k.isThumb).length;

  return {
    isSplit,
    formFactor: boardFormFactor(isSplit, context.category),
    columnCount,
    rowCount,
    thumbKeyCount,
  };
}

/**
 * The switch a loaded board gets, applied once at the load beside the board facts.
 * `switchOnLoad` picks the type (PCB tier: MX when the file lists MX and its key spacing fits MX caps, else the first listed; layout tier:
 * the file's native switch, `nativeSwitchOf`). On a layout-tier board whose keys share a spec (`mostCommonKeySpec`) the
 * board takes that spec's switch, socket and cap profile as its own: the most common spec decides the plate (a spec
 * naming a socket and no part sets the socket on the board's own switch, when the switch takes it). With no shared
 * socket the held one (`current`) stays when it fits the type and the mode (`pcb`: a PCB board in PCB mode) lists it,
 * else the mode's default (the PCB socket in PCB mode; `socketVariantForMode`). At a board change nothing is held
 * (`current` left out): a file naming no socket opens on its switch's default, never the board before's socket.
 * The keycap profile is the file's, else the one table's; `hRef` follows as `updateParams` writes
 * it. Empty for a PCB-tier board whose file lists no standard: it has no switch to take, and in PCB mode it is
 * shown as nothing (`selectIsPcbBoardUnshowable`).
 */
export function buildBoardSwitchState(
  board: LykillBoard,
  context: { pcbTier: boolean; pcb: boolean; current?: Pick<KeyboardState, 'socketVariant'> },
): Partial<KeyboardState> {
  const shared = context.pcbTier ? null : mostCommonKeySpec(board.switches);
  const sharedSwitch = ALL_SWITCH_TYPES.find((type) => type === shared?.part);
  const switchType = sharedSwitch ?? switchOnLoad(board, context.pcbTier);
  if (!switchType) return {};
  const sharedSocket = findSocketVariantOption(shared?.socket)?.id;
  const held = context.current?.socketVariant ?? getDefaultSocketVariant(switchType, { pcb: context.pcb });
  const socketVariant = socketVariantForMode(sharedSocket && isSocketVariantCompatible(sharedSocket, switchType) ? sharedSocket : held, switchType, context.pcb);
  const defaultKeycapProfile = (sharedSwitch && shared?.keycapProfile) || board.keycapProfile || defaultKeycapProfileOf(switchType);
  return {
    switchType,
    socketVariant,
    defaultKeycapProfile,
    hRef: halfCompressionReferenceHeight(switchType, defaultKeycapProfile),
  };
}

/**
 * The same rule at the other two moments a PCB-tier board's switch is settled: a
 * PCB mode entered on a board that is already open (`setTopologyMode('pcb')`,
 * `setCustomErgoUnlocked`, `selectPcbBoard`), and a project restored with a PCB-tier board active
 * (`hydrateState`). `board` is the loaded file of the active board; empty for any other board, a layout-tier
 * board keeping the user's switch. `pcb` is whether the mode is PCB mode: true on an entry, the project's own on a restore.
 */
export function buildPcbBoardSwitchState(
  state: Pick<KeyboardState, 'socketVariant'>,
  board: LykillBoard | null | undefined,
  pcb: boolean = true,
): Partial<KeyboardState> {
  if (!board || board.id !== useBoardStore.getState().activeBoardId || !isPcbTierBoard(board.id)) return {};
  return buildBoardSwitchState(board, { pcbTier: true, pcb, current: state });
}

/**
 * The socket a PCB-tier board holds when its mode changes to `pcb` (PCB mode left: a socket made for the PCB is
 * refused and gives way to the plain default). Empty for any other board, and when the socket stands.
 */
export function buildSocketModeState(
  state: Pick<KeyboardState, 'socketVariant' | 'switchType'>,
  boardId: string | null | undefined,
  pcb: boolean,
): Partial<KeyboardState> {
  if (!isPcbTierBoard(boardId)) return {};
  const socketVariant = socketVariantForMode(state.socketVariant, state.switchType, pcb);
  return socketVariant === state.socketVariant ? {} : { socketVariant };
}
